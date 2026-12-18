/**
 * controllers/ratingController.js
 * After a session is marked Completed, participants can rate each other
 * (1-5 stars + optional review). A user cannot rate the same session twice
 * (enforced by both a DB unique constraint and an explicit check here).
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { isValidStars, isNonEmptyString, isPositiveInt } = require('../utils/validators');
// POST /api/ratings
const createRating = asyncHandler(async (req, res) => {
  const raterId = req.user.id;
  const { session_id, stars, review } = req.body;
  if (!isPositiveInt(session_id)) {
  throw new ApiError(400, 'Invalid session ID');
}

  if (!isValidStars(stars)) throw new ApiError(400, 'stars must be an integer from 1 to 5');
  if (review !== undefined && review !== null && review !== '' && !isNonEmptyString(review, 500)) {
    throw new ApiError(400, 'Review is too long');
  }

  const [[session]] = await pool.query('SELECT * FROM sessions WHERE id = ?', [session_id]);
  if (!session) throw new ApiError(404, 'Session not found');
  if (session.status !== 'Completed') throw new ApiError(400, 'You can only rate completed sessions');

  const [[conn]] = await pool.query(
  'SELECT * FROM connections WHERE id = ?',
  [session.connection_id]
);

if (!conn) throw new ApiError(404, 'Connection not found');

if (conn.user_a_id !== raterId && conn.user_b_id !== raterId) {
    throw new ApiError(403, 'You were not part of this session');
  }
  const ratedUserId = conn.user_a_id === raterId ? conn.user_b_id : conn.user_a_id;
  const connection = await pool.getConnection();

try {
  await connection.beginTransaction();

  const [[existing]] = await connection.query(
    'SELECT id FROM ratings WHERE session_id = ? AND rater_id = ?',
    [session_id, raterId]
  );
  if (existing) throw new ApiError(409, 'You have already rated this session');

  await connection.query(
    'INSERT INTO ratings (session_id, rater_id, rated_user_id, stars, review) VALUES (?, ?, ?, ?, ?)',
    [session_id, raterId, ratedUserId, stars, review || null]
  );

  // Recompute the rated user's aggregate rating
  const [[agg]] = await connection.query(
    'SELECT AVG(stars) AS avgStars, COUNT(*) AS cnt FROM ratings WHERE rated_user_id = ?',
    [ratedUserId]
  );
  await connection.query('UPDATE users SET rating_avg = ?, rating_count = ? WHERE id = ?', [
    Number(agg.avgStars).toFixed(2),
    agg.cnt,
    ratedUserId,
  ]);
  await connection.commit();

  res.status(201).json({ success: true, message: 'Rating submitted' });
} catch (err) {
  await connection.rollback();
  throw err;
} finally {
  connection.release();
}
});

// GET /api/ratings/user/:id - ratings received by a user
const listRatingsForUser = asyncHandler(async (req, res) => {
  
if (!/^\d+$/.test(req.params.id) || Number(req.params.id) <= 0) {
  throw new ApiError(400, 'Invalid user ID');
}
  const [rows] = await pool.query(
    `SELECT r.id, r.stars, r.review, r.created_at, u.name AS rater_name
     FROM ratings r JOIN users u ON u.id = r.rater_id
     WHERE r.rated_user_id = ? ORDER BY r.created_at DESC`,
    [req.params.id]
  );
  res.json({ success: true, data: rows });
});

module.exports = { createRating, listRatingsForUser };
