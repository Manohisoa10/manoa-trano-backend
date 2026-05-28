const { PropertyDAO } = require('../models');
const { haversine } = require('./haversine');

/**
 * TSP Solver — Planification de tournées agents
 * 
 * Problème : un agent doit visiter N propriétés. Trouver l'ordre optimal
 * qui minimise la distance totale parcourue.
 * 
 * Complexité : 
 *   - Force brute : O(n!) — impossible pour n > 10
 *   - Programmation dynamique (Held-Karp) : O(n²·2ⁿ) — mémoire O(n·2ⁿ)
 *   - Nearest Neighbor (heuristique) : O(n²) — rapide, solution ≈ 20% de l'optimum
 *   - Nearest Neighbor + 2-opt : O(n²·m) où m itérations — solution ≈ 5% de l'optimum
 * 
 * Impossible en SQL : nécessite backtracking, permutations, 
 * et calcul de distances entre paires arbitraires.
 */

/**
 * Construit la matrice des distances entre toutes les paires de propriétés
 * Utilise la formule de Haversine pour les coordonnées GPS
 * Complexité : O(n²) en distance
 */
function buildDistanceMatrix(properties) {
    const n = properties.length;
    const matrix = Array.from({ length: n }, () => Array(n).fill(0));

    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            const a = properties[i], b = properties[j];
            if (a.lat != null && a.lng != null && b.lat != null && b.lng != null && !isNaN(Number(a.lat)) && !isNaN(Number(a.lng)) && !isNaN(Number(b.lat)) && !isNaN(Number(b.lng))) {
                const dist = haversine(a.lat, a.lng, b.lat, b.lng);
                matrix[i][j] = dist;
                matrix[j][i] = dist;
            } else {
                matrix[i][j] = Infinity;
                matrix[j][i] = Infinity;
            }
        }
    }
    return matrix;
}

/**
 * Heuristique du plus proche voisin (Nearest Neighbor)
 * 
 * Principe : à chaque étape, aller à la propriété non visitée la plus proche
 * Complexité : O(n²)
 * Garantie : solution ≤ 2× optimum (dans le pire cas)
 */
function nearestNeighbor(matrix, startIndex) {
    const n = matrix.length;
    if (n === 0) return { route: [], distance: 0 };

    const visited = new Set([startIndex]);
    const route = [startIndex];
    let totalDist = 0;
    let current = startIndex;

    while (visited.size < n) {
        let bestDist = Infinity;
        let bestNext = -1;

        for (let j = 0; j < n; j++) {
            if (!visited.has(j) && matrix[current][j] < bestDist) {
                bestDist = matrix[current][j];
                bestNext = j;
            }
        }

        if (bestNext === -1) break;
        visited.add(bestNext);
        route.push(bestNext);
        totalDist += bestDist;
        current = bestNext;
    }

    // Retour au point de départ
    if (route.length > 1) {
        totalDist += matrix[current][startIndex];
        route.push(startIndex);
    }

    return { route, distance: Math.round(totalDist * 100) / 100 };
}

/**
 * Amélioration 2-opt
 * 
 * Principe : inverser des segments de la route pour éliminer les croisements
 * Complexité : O(n²) par itération
 * Convergence : généralement < 10 itérations pour n < 100
 * 
 * Plus simple à comprendre : si la route A→B→C→D a un croisement,
 * on la remplace par A→C→B→D et on vérifie si la distance totale diminue.
 */
function calcRouteDistance(matrix, route) {
    let total = 0;
    for (let k = 0; k < route.length - 1; k++) {
        total += matrix[route[k]][route[k + 1]];
    }
    return Math.round(total * 100) / 100;
}

function twoOpt(matrix, initialRoute) {
    const n = matrix.length;
    if (n < 4) return { route: [...initialRoute], distance: calcRouteDistance(matrix, initialRoute) };

    let route = [...initialRoute];
    let improved = true;
    let maxIter = 100;

    while (improved && maxIter > 0) {
        improved = false;
        maxIter--;

        for (let i = 0; i < route.length - 2; i++) {
            for (let j = i + 2; j < route.length - 1; j++) {
                const a = route[i], b = route[i + 1];
                const c = route[j], d = route[j + 1];

                // Distance avant : A→B + C→D
                const before = matrix[a][b] + matrix[c][d];
                // Distance après : A→C + B→D
                const after = matrix[a][c] + matrix[b][d];

                if (after < before) {
                    // Inverser le segment i+1 → j
                    const segment = route.slice(i + 1, j + 1).reverse();
                    route.splice(i + 1, j - i, ...segment);
                    improved = true;
                }
            }
        }
    }

    // Recalculer la distance totale
    let totalDist = 0;
    for (let k = 0; k < route.length - 1; k++) {
        totalDist += matrix[route[k]][route[k + 1]];
    }

    return { route, distance: Math.round(totalDist * 100) / 100 };
}

/**
 * Point d'entrée : planifie la tournée optimale d'un agent
 * 
 * @param {number[]} propertyIds - IDs des propriétés à visiter
 * @param {number} [startIndex=0] - Index de départ dans le tableau trié
 * @returns {Object} { route, distance, orderedProperties }
 */
async function planTour(propertyIds, startIndex = 0) {
    if (!propertyIds || propertyIds.length < 2) {
        return { route: [], distance: 0, orderedProperties: [] };
    }

    // Charger les propriétés en parallèle
    const results = await Promise.all(propertyIds.map(id => PropertyDAO.findById(id)));
    const allProperties = results.filter(p => p && p.lat != null && p.lng != null);

    if (allProperties.length < 2) {
        return { route: [], distance: 0, orderedProperties: [] };
    }

    const matrix = buildDistanceMatrix(allProperties);

    // Solution initiale : Nearest Neighbor
    const startIdx = Math.min(startIndex, allProperties.length - 1);
    const nnSolution = nearestNeighbor(matrix, startIdx);

    // Amélioration : 2-opt
    const optimized = twoOpt(matrix, nnSolution.route);

    // Ordonner les propriétés selon la route optimisée
    const orderedProperties = optimized.route.map(idx => allProperties[idx]);

    return {
        route: optimized.route,
        distance: optimized.distance,
        orderedProperties,
        improved: optimized.distance < nnSolution.distance
    };
}

module.exports = { planTour, nearestNeighbor, twoOpt, buildDistanceMatrix };
