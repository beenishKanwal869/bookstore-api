'use strict';
const jwt = require('jsonwebtoken');

const JWT_SECRET=<redacted>
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

const signToken = (username) => jwt.sign({ username }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

/** Requires "Authorization: Bearer <token>" and sets req.user. */
function requireAuth(req, res, next) {
  const header = req.get('Authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Authentication required. Send "Authorization: Bearer <token>".' });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token.' });
  }
}

module.exports = { requireAuth, signToken };
