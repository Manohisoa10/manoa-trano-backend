const { PropertyDAO } = require('../models');

/**
 * Cosine Similarity — mesure la similarité entre deux vecteurs
 * Formule : cos(θ) = (A·B) / (||A|| × ||B||)
 * Complexité : O(n) par paire, O(n²) pour toutes les paires
 */
function cosineSimilarity(a, b) {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function minMax(v, min, max) {
    if (max === min) return 0.5;
    return (v - min) / (max - min);
}

function buildFeatureVector(p, priceStats, areaStats) {
    const types = ['villa', 'maison', 'appartement', 'terrain', 'bureau'];
    return [
        minMax(Number(p.price) || 0, priceStats.min, priceStats.max),
        minMax(Number(p.area) || 0, areaStats.min, areaStats.max),
        Math.min((Number(p.bedrooms) || 0) / 10, 1),
        ...types.map(t => p.type === t ? 1 : 0)
    ];
}

/**
 * Recommandation par similarité cosinus — O(n²) dans le pire cas
 * Ne peut PAS être fait avec une simple requête SQL (pas de cosinus dans MySQL)
 */
async function getRecommendations(targetId, limit = 5) {
    const all = await PropertyDAO.findAllWithOwner({ status: 'active', limit: 1000 });
    const target = all.find(p => p.id === Number(targetId));
    if (!target) return [];

    const prices = all.map(p => Number(p.price) || 0);
    const areas = all.map(p => Number(p.area) || 0);
    const priceStats = { min: Math.min(...prices), max: Math.max(...prices) };
    const areaStats = { min: Math.min(...areas), max: Math.max(...areas) };

    const targetVec = buildFeatureVector(target, priceStats, areaStats);

    return all
        .filter(p => p.id !== Number(targetId) && p.status === 'active')
        .map(p => ({
            property: p,
            similarity: cosineSimilarity(targetVec, buildFeatureVector(p, priceStats, areaStats))
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit)
        .map(r => ({ ...r, similarity: Math.round(r.similarity * 10000) / 10000 }));
}

/**
 * Détection d'anomalies de prix via l'écart interquartile (IQR)
 * Formule : Q1 - 1.5×IQR < normal < Q3 + 1.5×IQR
 * Complexité : O(n log n) due au tri par groupe
 */
async function getPriceAnomalies(threshold = 1.5) {
    const all = await PropertyDAO.findAllWithOwner({ status: 'active', limit: 2000 });
    const grouped = {};

    for (const p of all) {
        const area = Number(p.area) || 0;
        if (area <= 0) continue;
        const ppM2 = (Number(p.price) || 0) / area;
        const key = p.type || 'unknown';
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push({ ...p, pricePerM2: ppM2 });
    }

    function percentile(sorted, pct) {
        const idx = (pct / 100) * (sorted.length - 1);
        const lo = Math.floor(idx), hi = Math.ceil(idx);
        if (lo === hi) return sorted[lo];
        return sorted[lo] + (idx - lo) * (sorted[hi] - sorted[lo]);
    }

    function median(arr) {
        const s = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(s.length / 2);
        return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
    }

    const results = [];
    for (const [, group] of Object.entries(grouped)) {
        const values = group.map(g => g.pricePerM2).sort((a, b) => a - b);
        if (values.length < 4) continue;
        const q1 = percentile(values, 25);
        const q3 = percentile(values, 75);
        const iqr = q3 - q1;
        const lower = q1 - threshold * iqr;
        const upper = q3 + threshold * iqr;
        const med = median(values);

        for (const p of group) {
            if (p.pricePerM2 < lower || p.pricePerM2 > upper) {
                results.push({
                    property: p,
                    anomalyType: p.pricePerM2 < lower ? 'undervalued' : 'overpriced',
                    pricePerM2: Math.round(p.pricePerM2),
                    medianPricePerM2: Math.round(med),
                    iqr
                });
            }
        }
    }

    return results.sort((a, b) => Math.abs(b.pricePerM2 - b.medianPricePerM2) - Math.abs(a.pricePerM2 - a.medianPricePerM2)).slice(0, 50);
}

module.exports = { getRecommendations, getPriceAnomalies, cosineSimilarity };
