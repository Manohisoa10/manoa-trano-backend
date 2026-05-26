const { getRecommendations, getPriceAnomalies } = require('../utils/recommendationEngine');
const { getCollaborativeRecommendations } = require('../utils/collaborativeFiltering');
const { planTour } = require('../utils/tspSolver');

exports.recommendations = async (req, res) => {
    try {
        const { id } = req.params;
        const limit = Math.min(Number(req.query.limit) || 5, 20);
        const results = await getRecommendations(id, limit);
        res.json({ recommendations: results });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.anomalies = async (req, res) => {
    try {
        const threshold = Number(req.query.threshold) || 1.5;
        const results = await getPriceAnomalies(threshold);
        res.json({ anomalies: results });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.collaborative = async (req, res) => {
    try {
        const { userId } = req.params;
        const limit = Math.min(Number(req.query.limit) || 5, 20);
        const results = await getCollaborativeRecommendations(userId, limit);
        res.json({ recommendations: results });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.planTour = async (req, res) => {
    try {
        const { propertyIds, startIndex } = req.body;
        if (!propertyIds || !Array.isArray(propertyIds) || propertyIds.length < 2) {
            return res.status(400).json({ error: 'Au moins 2 propriétés requises' });
        }
        const result = await planTour(propertyIds, startIndex || 0);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
