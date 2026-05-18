const { body, validationResult } = require('express-validator');

const createRules = [
  body('title').trim().notEmpty().withMessage('Le titre est requis'),
  body('price').isFloat({ min: 1 }).withMessage('Prix invalide'),
  body('location').trim().notEmpty().withMessage('La localisation est requise'),
  body('type').trim().notEmpty().withMessage('Le type est requis'),
  body('area').isFloat({ min: 1 }).withMessage('La surface est requise'),
];

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }
  next();
}

module.exports = { createRules, validate };
