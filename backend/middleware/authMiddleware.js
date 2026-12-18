/**
 * middleware/authMiddleware.js
 * Verifies the JWT and checks the current account status in MySQL so a banned
 * user cannot continue using an older, still-valid token.
 */
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authentication token missing' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) return res.status(401).json({ success: false, message: 'Authentication token missing' });

  try {
    if (!process.env.JWT_SECRET) {
  return res.status(500).json({
    success: false,
    message: 'Server authentication configuration error'
  });
}
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [[user]] = await pool.query('SELECT id, role, is_banned FROM users WHERE id = ?', [decoded.id]);

    if (!user) return res.status(401).json({ success: false, message: 'Account no longer exists' });
    if (user.is_banned) return res.status(403).json({ success: false, message: 'This account has been suspended. Contact support.' });

    // Use the current role from the database, not a potentially stale JWT claim.
    req.user = { id: user.id, role: user.role };
    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError' || err.name === 'NotBeforeError') {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
    return next(err);
  }
}

module.exports = authMiddleware;
