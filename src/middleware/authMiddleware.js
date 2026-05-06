const { verifyToken } = require('../utils/jwt');

const auth = (req, res, next) => {
  const header = req.headers['authorization'];
  if (!header) return res.status(401).json({ error: 'Token manquant' });
  const token = header.replace('Bearer ', '');
  const user = verifyToken(token);
  if (!user) return res.status(401).json({ error: 'Token invalide' });
  req.user = user;
  next();
};

const optionalAuth = (req, res, next) => {
  const header = req.headers['authorization'];
  if (header) {
    const user = verifyToken(header.replace('Bearer ', ''));
    if (user) req.user = user;
  }
  next();
};

module.exports = { auth, optionalAuth };
