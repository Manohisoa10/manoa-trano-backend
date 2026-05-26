const { PropertyDAO, FavoriteDAO } = require('../models');

/**
 * SVD Matrix Factorization — Filtrage collaboratif
 * 
 * Principe : factoriser la matrice utilisateurs × biens (R ≈ P × Qᵀ)
 * pour prédire les notes (likes) des biens non encore vus par l'utilisateur.
 * 
 * Complexité : O(k·n·m) par itération, où k = facteurs latents, n = utilisateurs, m = biens
 * Nécessite tout l'historique des favoris en mémoire — impossible en SQL.
 * 
 * Usage : recommander des biens à un utilisateur en fonction des goûts
 * d'utilisateurs similaires (collaboration implicite).
 */

const DEFAULT_CONFIG = {
    factors: 8,        // k — nombre de facteurs latents
    learningRate: 0.005,
    regularization: 0.02,
    iterations: 50,
    minRating: 0,
    maxRating: 1
};

/**
 * Construit la matrice utilisateurs × biens à partir des favoris
 * Retourne { userIds, propertyIds, matrix, userIndex, itemIndex }
 */
function buildMatrix(favorites, allProperties) {
    const userIds = [...new Set(favorites.map(f => String(f.user_id || f.userId)))];
    const propertyIds = allProperties.map(p => String(p.id));
    const userIndex = {};
    const itemIndex = {};
    userIds.forEach((uid, i) => userIndex[uid] = i);
    propertyIds.forEach((pid, i) => itemIndex[pid] = i);

    const matrix = Array.from({ length: userIds.length }, () =>
        Array(propertyIds.length).fill(0)
    );

    for (const f of favorites) {
        const u = userIndex[String(f.user_id || f.userId)];
        const i = itemIndex[String(f.property_id || f.propertyId)];
        if (u != null && i != null) matrix[u][i] = 1;
    }

    return { userIds, propertyIds, matrix, userIndex, itemIndex };
}

/**
 * Initialise les matrices latentes P (utilisateurs × k) et Q (biens × k)
 * avec de petites valeurs aléatoires
 */
function initializeMatrices(numUsers, numItems, k) {
    const P = Array.from({ length: numUsers }, () =>
        Array.from({ length: k }, () => (Math.random() - 0.5) * 0.1)
    );
    const Q = Array.from({ length: numItems }, () =>
        Array.from({ length: k }, () => (Math.random() - 0.5) * 0.1)
    );
    return { P, Q };
}

/**
 * Descente de gradient stochastique pour apprendre P et Q
 * Minimise l'erreur quadratique entre R et P×Qᵀ
 */
function train(R, P, Q, config) {
    const { learningRate, regularization, iterations } = config;
    const numUsers = R.length;
    const numItems = R[0].length;
    const k = P[0].length;

    for (let iter = 0; iter < iterations; iter++) {
        let totalError = 0;
        let count = 0;

        for (let u = 0; u < numUsers; u++) {
            for (let i = 0; i < numItems; i++) {
                if (R[u][i] === 0) continue; // seulement les interactions connues

                // Prédiction : produit scalaire Pu · Qi
                let pred = 0;
                for (let f = 0; f < k; f++) pred += P[u][f] * Q[i][f];

                const err = R[u][i] - pred;
                totalError += err * err;
                count++;

                // Mise à jour SGD
                for (let f = 0; f < k; f++) {
                    const gradP = -2 * err * Q[i][f] + 2 * regularization * P[u][f];
                    const gradQ = -2 * err * P[u][f] + 2 * regularization * Q[i][f];
                    P[u][f] -= learningRate * gradP;
                    Q[i][f] -= learningRate * gradQ;
                }
            }
        }

        // Early stop si convergence
        if (count > 0 && totalError / count < 0.001) break;
    }
}

/**
 * Prédit la note d'un utilisateur pour tous les biens,
 * et retourne les top-N biens non encore favoris
 * 
 * Complexité : O(n·m·k) où n utilisateurs, m biens, k facteurs
 */
function predict(userId, userIds, propertyIds, userIndex, itemIndex, R, P, Q, limit) {
    const u = userIndex[String(userId)];
    if (u == null) return [];

    const scores = [];
    for (let i = 0; i < propertyIds.length; i++) {
        if (R[u][i] > 0) continue; // déjà favori, pas besoin de recommander

        let pred = 0;
        for (let f = 0; f < P[0].length; f++) pred += P[u][f] * Q[i][f];
        if (pred > 0) scores.push({ propertyId: propertyIds[i], score: pred });
    }

    return scores
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}

/**
 * Cache SVD — ré-entraîné uniquement quand les données changent
 */
let _svdCache = {
    favoritesHash: null,
    propertiesHash: null,
    userIds: null,
    propertyIds: null,
    matrix: null,
    userIndex: null,
    itemIndex: null,
    P: null,
    Q: null,
    config: null
};

/**
 * Calcule un hash simple pour détecter les changements
 */
function hashData(favorites, properties) {
    const fLen = favorites.length;
    const pLen = properties.length;
    const fLatest = fLen > 0 ? (favorites[fLen - 1].id ?? favorites[fLen - 1].favorite_id ?? favorites[fLen - 1].property_id ?? favorites[fLen - 1].created_at ?? '') : '';
    const pLatest = pLen > 0 ? properties[pLen - 1].id || '' : '';
    return `${fLen}_${pLen}_${fLatest}_${pLatest}`;
}

/**
 * Point d'entrée : recommande des biens à un utilisateur
 * via filtrage collaboratif (SVD) — avec cache
 */
async function getCollaborativeRecommendations(userId, limit = 5) {
    const config = { ...DEFAULT_CONFIG };

    // Charger les favoris de tous les utilisateurs
    const allFavorites = await FavoriteDAO.findAll();
    const allProperties = await PropertyDAO.findAllWithOwner({ status: 'active', limit: 2000 });

    if (!allFavorites.length || !allProperties.length) return [];

    const newHash = hashData(allFavorites, allProperties);

    // Ré-entraîner seulement si les données ont changé
    if (newHash !== _svdCache.favoritesHash || newHash !== _svdCache.propertiesHash ||
        !_svdCache.P || !_svdCache.Q) {

        const { userIds, propertyIds, matrix, userIndex, itemIndex } =
            buildMatrix(allFavorites, allProperties);

        if (userIds.length < 2) return [];

        const { P, Q } = initializeMatrices(userIds.length, propertyIds.length, config.factors);
        train(matrix, P, Q, config);

        _svdCache = {
            favoritesHash: newHash,
            propertiesHash: newHash,
            userIds,
            propertyIds,
            matrix,
            userIndex,
            itemIndex,
            P,
            Q,
            config
        };
    }

    const predictions = predict(userId, _svdCache.userIds, _svdCache.propertyIds,
        _svdCache.userIndex, _svdCache.itemIndex, _svdCache.matrix, _svdCache.P, _svdCache.Q, limit);

    // Enrichir avec les données des propriétés
    return predictions.map(p => {
        const prop = allProperties.find(pr => String(pr.id) === p.propertyId);
        return {
            property: prop || { id: p.propertyId },
            score: Math.round(p.score * 10000) / 10000
        };
    }).filter(p => p.property && p.property.id);
}

module.exports = { getCollaborativeRecommendations, train, predict, buildMatrix };
