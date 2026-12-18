/**
 * controllers/authController.js
 * Handles registration and login. Passwords are always hashed with bcrypt
 * before being stored - the plain-text password never touches the database.
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { isValidEmail, isValidPassword, isNonEmptyString } = require('../utils/validators');

function generateToken(user) {
  if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not configured');
}
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!isNonEmptyString(name, 100)) {
    throw new ApiError(400, 'Name is required');
  }
  if (!isValidEmail(email)) {
    throw new ApiError(400, 'A valid email is required');
  }
  if (!isValidPassword(password)) {
    throw new ApiError(400, 'Password must be at least 6 characters and include a letter and a number');
  }

  const normalizedEmail = email.trim().toLowerCase();

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
  if (existing.length > 0) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const [result] = await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [name.trim(), normalizedEmail, passwordHash, 'student']
  );

  const user = { id: result.insertId, name: name.trim(), email: normalizedEmail, role: 'student' };
  const token = generateToken(user);

  res.status(201).json({ success: true, message: 'Registration successful', data: { user, token } });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, 'Email and password are required');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const [rows] = await pool.query(
    'SELECT id, name, email, password_hash, role, is_banned FROM users WHERE email = ?',
    [normalizedEmail]
  );

  if (rows.length === 0) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const user = rows[0];

  if (user.is_banned) {
    throw new ApiError(403, 'This account has been suspended. Contact support.');
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const token = generateToken(user);

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      token,
    },
  });
});

module.exports = { register, login };
