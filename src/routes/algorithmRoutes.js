const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/algorithmController');
const { optionalAuth } = require('../middleware/authMiddleware');

const { param, body, validationResult } = require('express-validator');

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }
  next();
}

router.get('/recommendations/:id', optionalAuth, [param('id').isInt().withMessage('ID propriété invalide')], validate, ctrl.recommendations);
router.get('/anomalies', optionalAuth, ctrl.anomalies);
router.get('/collaborative/:userId', optionalAuth, [param('userId').isInt().withMessage('ID utilisateur invalide')], validate, ctrl.collaborative);
router.post('/plan-tour', optionalAuth, [
  body('propertyIds').isArray({ min: 2 }).withMessage('Au moins 2 propriétés requises'),
  body('propertyIds.*').isInt().withMessage('IDs des propriétés invalides')
], validate, ctrl.planTour);

module.exports = router;
