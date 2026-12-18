/**
 * controllers/connectionController.js
 * "My Learning Partners" - list active connections for the logged-in user.
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');

// GET /api/connections
const listConnections = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [rows] = await pool.query(
    `SELECT c.id, c.skill_id, s.name AS skill_name, c.status, c.created_at,
            CASE WHEN c.user_a_id = ? THEN c.user_b_id ELSE c.user_a_id END AS partner_id,
            CASE WHEN c.user_a_id = ? THEN ub.name ELSE ua.name END AS partner_name
     FROM connections c
     JOIN skills s ON s.id = c.skill_id
     JOIN users ua ON ua.id = c.user_a_id
     JOIN users ub ON ub.id = c.user_b_id
     WHERE c.user_a_id = ? OR c.user_b_id = ?
     ORDER BY c.created_at DESC`,
    [userId, userId, userId, userId]
  );
  res.json({ success: true, data: rows });
});

// GET /api/connections/:id
const getConnection = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [[conn]] = await pool.query('SELECT * FROM connections WHERE id = ?', [req.params.id]);
  if (!conn) throw new ApiError(404, 'Connection not found');
  if (conn.user_a_id !== userId && conn.user_b_id !== userId) {
    throw new ApiError(403, 'You do not have access to this connection');
  }
  res.json({ success: true, data: conn });
});

module.exports = { listConnections, getConnection };
