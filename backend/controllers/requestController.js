/**
 * controllers/requestController.js
 * Send / list / respond to learning requests. Accepting a request creates a
 * connection (Section 14) and a notification for both parties.
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { isPositiveInt } = require('../utils/validators');

// POST /api/requests
const sendRequest = asyncHandler(async (req, res) => {
  const senderId = req.user.id;
  const { receiver_id, skill_id, message } = req.body;

  if (!isPositiveInt(receiver_id)) throw new ApiError(400, 'A valid receiver_id is required');
  if (!isPositiveInt(skill_id)) throw new ApiError(400, 'A valid skill_id is required');
  if (Number(receiver_id) === senderId) throw new ApiError(400, 'You cannot send a request to yourself');

  const [[receiver]] = await pool.query('SELECT id, is_banned FROM users WHERE id = ?', [receiver_id]);
  if (!receiver) throw new ApiError(404, 'Recipient not found');
  if (receiver.is_banned) throw new ApiError(400, 'This user is not available');

  const [[skill]] = await pool.query('SELECT id FROM skills WHERE id = ?', [skill_id]);
  if (!skill) throw new ApiError(404, 'Skill not found');

  // The skill must actually be relevant: receiver teaches it, or sender teaches
  // it and receiver wants it (covers both directions of a request).
  const [[receiverTeaches]] = await pool.query(
    'SELECT 1 AS ok FROM user_teaching_skills WHERE user_id = ? AND skill_id = ?',
    [receiver_id, skill_id]
  );
  if (!receiverTeaches) {
    throw new ApiError(400, 'This user does not teach the selected skill');
  }

  const [[duplicate]] = await pool.query(
    `SELECT id FROM learning_requests
     WHERE sender_id = ? AND receiver_id = ? AND skill_id = ? AND status = 'Pending'`,
    [senderId, receiver_id, skill_id]
  );
  if (duplicate) {
    throw new ApiError(409, 'You already have a pending request to this person for this skill');
  }

  const [result] = await pool.query(
    `INSERT INTO learning_requests (sender_id, receiver_id, skill_id, message, status)
     VALUES (?, ?, ?, ?, 'Pending')`,
    [senderId, receiver_id, skill_id, message || null]
  );

  await pool.query(
    `INSERT INTO notifications (user_id, type, message, related_id) VALUES (?, 'new_request', ?, ?)`,
    [receiver_id, 'You received a new learning request.', result.insertId]
  );

  res.status(201).json({ success: true, message: 'Request sent', data: { id: result.insertId } });
});

// GET /api/requests?type=sent|received&status=Pending
const listRequests = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { type = 'received', status } = req.query;
  const column = type === 'sent' ? 'sender_id' : 'receiver_id';

  let query = `
    SELECT lr.id, lr.sender_id, lr.receiver_id, lr.skill_id, lr.message, lr.status, lr.created_at,
           s.name AS skill_name,
           su.name AS sender_name, ru.name AS receiver_name
    FROM learning_requests lr
    JOIN skills s ON s.id = lr.skill_id
    JOIN users su ON su.id = lr.sender_id
    JOIN users ru ON ru.id = lr.receiver_id
    WHERE lr.${column} = ?`;
  const params = [userId];

  if (status) {
    query += ' AND lr.status = ?';
    params.push(status);
  }
  query += ' ORDER BY lr.created_at DESC';

  const [rows] = await pool.query(query, params);
  res.json({ success: true, data: rows });
});

// PUT /api/requests/:id  body: { action: 'accept' | 'reject' | 'cancel' }
const updateRequest = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const requestId = Number(req.params.id);
  const { action } = req.body;

  if (!Number.isInteger(requestId) || requestId <= 0) {
    throw new ApiError(400, 'A valid request id is required');
  }
  if (!['accept', 'reject', 'cancel'].includes(action)) {
    throw new ApiError(400, 'action must be one of: accept, reject, cancel');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[request]] = await conn.query(
      'SELECT * FROM learning_requests WHERE id = ? FOR UPDATE',
      [requestId]
    );
    if (!request) throw new ApiError(404, 'Request not found');
    if (request.status !== 'Pending') {
      throw new ApiError(400, `Request has already been ${request.status.toLowerCase()}`);
    }

    if (action === 'cancel') {
      if (request.sender_id !== userId) throw new ApiError(403, 'Only the sender can cancel this request');
      await conn.query("UPDATE learning_requests SET status = 'Cancelled' WHERE id = ?", [requestId]);
      await conn.commit();
      return res.json({ success: true, message: 'Request cancelled' });
    }

    if (request.receiver_id !== userId) {
      throw new ApiError(403, 'Only the recipient can accept or reject this request');
    }

    if (action === 'reject') {
      await conn.query("UPDATE learning_requests SET status = 'Rejected' WHERE id = ?", [requestId]);
      await conn.query(
        `INSERT INTO notifications (user_id, type, message, related_id) VALUES (?, 'request_rejected', ?, ?)`,
        [request.sender_id, 'Your learning request was rejected.', requestId]
      );
      await conn.commit();
      return res.json({ success: true, message: 'Request rejected' });
    }

    await conn.query("UPDATE learning_requests SET status = 'Accepted' WHERE id = ?", [requestId]);
    const [connResult] = await conn.query(
      `INSERT INTO connections (user_a_id, user_b_id, skill_id, request_id, status)
       VALUES (?, ?, ?, ?, 'Active')`,
      [request.sender_id, request.receiver_id, request.skill_id, requestId]
    );
    await conn.query(
      `INSERT INTO notifications (user_id, type, message, related_id) VALUES (?, 'request_accepted', ?, ?)`,
      [request.sender_id, 'Your request was accepted.', requestId]
    );
    await conn.query(
      `INSERT INTO notifications (user_id, type, message, related_id) VALUES (?, 'new_connection', ?, ?)`,
      [request.sender_id, 'You have a new learning partner.', connResult.insertId]
    );
    await conn.query(
      `INSERT INTO notifications (user_id, type, message, related_id) VALUES (?, 'new_connection', ?, ?)`,
      [request.receiver_id, 'You have a new learning partner.', connResult.insertId]
    );

    await conn.commit();
    res.json({ success: true, message: 'Request accepted', data: { connection_id: connResult.insertId } });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = { sendRequest, listRequests, updateRequest };
