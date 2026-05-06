const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'manoa-secret';

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, userType: user.user_type, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

module.exports = { generateToken, verifyToken, JWT_SECRET };
