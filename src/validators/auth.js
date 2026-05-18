const { body, validationResult } = require('express-validator');

const registerRules = [
  body('name').trim().notEmpty().withMessage('Le nom est requis'),
  body('email').isEmail().withMessage('Email invalide').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Mot de passe (min 6 caractères)'),
  body('userType').isIn(['buyer', 'seller', 'agent', 'student']).withMessage('Type de compte invalide'),
];

const loginRules = [
  body('email').isEmail().withMessage('Email invalide').normalizeEmail(),
  body('password').notEmpty().withMessage('Mot de passe requis'),
];

const otpRules = [
  body('email').isEmail().withMessage('Email invalide'),
  body('name').trim().notEmpty().withMessage('Nom requis'),
];

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }
  next();
}

module.exports = { registerRules, loginRules, otpRules, validate };
