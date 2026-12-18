/**
 * controllers/sessionController.js
 * Scheduling and managing learning sessions between two connected users.
 * No video calling - this only demonstrates the backend workflow (Section 15).
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { isNonEmptyString } = require('../utils/validators');

async function assertParticipant(connectionId, userId) {
  const [[conn]] = await pool.query('SELECT * FROM connections WHERE id = ?', [connectionId]);
  if (!conn) throw new ApiError(404, 'Connection not found');
  if (conn.user_a_id !== userId && conn.user_b_id !== userId) {
    throw new ApiError(403, 'You are not part of this connection');
  }
  return conn;
}

// POST /api/sessions
const createSession = asyncHandler(async (req, res) => {
  const { connection_id, session_date, session_time, notes } = req.body;
  if (!connection_id) throw new ApiError(400, 'connection_id is required');
  if (!session_date || !session_time) throw new ApiError(400, 'session_date and session_time are required');
  const selectedDateTime = new Date(`${session_date}T${session_time}`);

if (
  Number.isNaN(selectedDateTime.getTime()) ||
  selectedDateTime <= new Date()
) {
  throw new ApiError(400, 'Please select a future date and time');
}

  const conn = await assertParticipant(connection_id, req.user.id);

  const [result] = await pool.query(
    `INSERT INTO sessions (connection_id, skill_id, session_date, session_time, notes, status)
     VALUES (?, ?, ?, ?, ?, 'Scheduled')`,
    [connection_id, conn.skill_id, session_date, session_time, notes || null]
  );

  const partnerId = conn.user_a_id === req.user.id ? conn.user_b_id : conn.user_a_id;
  await pool.query(
    `INSERT INTO notifications (user_id, type, message, related_id) VALUES (?, 'new_session', ?, ?)`,
    [partnerId, 'You have a pending session.', result.insertId]
  );

  res.status(201).json({ success: true, message: 'Session scheduled', data: { id: result.insertId } });
});

// GET /api/sessions
const listSessions = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [rows] = await pool.query(
  `SELECT sess.id, sess.connection_id, sess.skill_id, sk.name AS skill_name,
          sess.session_date, sess.session_time, sess.notes, sess.status, sess.created_at,
          CASE WHEN r.id IS NOT NULL THEN 1 ELSE 0 END AS has_rated
   FROM sessions sess
   JOIN connections c ON c.id = sess.connection_id
   JOIN skills sk ON sk.id = sess.skill_id
   LEFT JOIN ratings r
     ON r.session_id = sess.id AND r.rater_id = ?
   WHERE c.user_a_id = ? OR c.user_b_id = ?
   ORDER BY sess.session_date DESC, sess.session_time DESC`,
  [userId, userId, userId]
);
  res.json({ success: true, data: rows });
});

// PUT /api/sessions/:id  body: { status: 'Completed' | 'Cancelled', notes? }
const updateSession = asyncHandler(async (req, res) => {
  const { status, notes } = req.body;
  const sessionId = Number(req.params.id);

  if (!Number.isInteger(sessionId) || sessionId <= 0) throw new ApiError(400, 'Invalid session id');
  if (status && !['Scheduled', 'Completed', 'Cancelled'].includes(status)) {
    throw new ApiError(400, 'Invalid status');
  }
  if (notes !== undefined && !isNonEmptyString(notes, 500) && notes !== '') {
    throw new ApiError(400, 'Notes are too long');
  }
  if (!status && notes === undefined) throw new ApiError(400, 'Nothing to update');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[session]] = await conn.query('SELECT * FROM sessions WHERE id = ? FOR UPDATE', [sessionId]);
    if (!session) throw new ApiError(404, 'Session not found');

    const [[connection]] = await conn.query('SELECT * FROM connections WHERE id = ?', [session.connection_id]);
    if (!connection) throw new ApiError(404, 'Connection not found');
    if (connection.user_a_id !== req.user.id && connection.user_b_id !== req.user.id) {
      throw new ApiError(403, 'You are not part of this connection');
    }

    if (status && status !== session.status) {
      // Only a scheduled session can be completed or cancelled. A completed or
      // cancelled session cannot be reopened through this endpoint.
      if (session.status !== 'Scheduled') {
        throw new ApiError(400, `A ${session.status.toLowerCase()} session cannot be changed`);
      }
      await conn.query('UPDATE sessions SET status = ? WHERE id = ?', [status, sessionId]);

      if (status === 'Completed') {
        await conn.query(
          'UPDATE users SET sessions_completed = sessions_completed + 1 WHERE id IN (?, ?)',
          [connection.user_a_id, connection.user_b_id]
        );
      }
    }

    if (notes !== undefined) {
      await conn.query('UPDATE sessions SET notes = ? WHERE id = ?', [notes, sessionId]);
    }

    await conn.commit();
    res.json({ success: true, message: 'Session updated' });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = { createSession, listSessions, updateSession };
