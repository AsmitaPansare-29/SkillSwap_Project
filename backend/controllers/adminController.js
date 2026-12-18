/**
 * controllers/adminController.js
 * Simple admin capabilities: view users, view reports, manage skills,
 * ban/remove users, basic platform statistics (Section 4 admin role).
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');

// GET /api/admin/users?page=&limit=
const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
  const offset = (page - 1) * limit;

  const [rows] = await pool.query(
    `SELECT id, name, email, role, is_banned, rating_avg, rating_count, sessions_completed, created_at
     FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [limit, offset]
  );
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM users');

  res.json({ success: true, data: rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

// PUT /api/admin/users/:id/ban
const banUser = asyncHandler(async (req, res) => {
  const [[user]] = await pool.query('SELECT id, role FROM users WHERE id = ?', [req.params.id]);
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'admin') throw new ApiError(400, 'Cannot ban an admin account');

  await pool.query('UPDATE users SET is_banned = 1 WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'User has been banned' });
});

// PUT /api/admin/users/:id/unban
const unbanUser = asyncHandler(async (req, res) => {
  await pool.query('UPDATE users SET is_banned = 0 WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'User has been unbanned' });
});

// GET /api/admin/reports
const listReports = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT r.id, r.reason, r.details, r.status, r.created_at,
            reporter.name AS reporter_name, reported.name AS reported_name, reported.id AS reported_user_id
     FROM reports r
     JOIN users reporter ON reporter.id = r.reporter_id
     JOIN users reported ON reported.id = r.reported_user_id
     ORDER BY r.created_at DESC`
  );
  res.json({ success: true, data: rows });
});

// POST /api/admin/reports (any authenticated user can file a report)
const createReport = asyncHandler(async (req, res) => {
  const { reported_user_id, reason, details } = req.body;
  if (!reported_user_id || !reason) throw new ApiError(400, 'reported_user_id and reason are required');
  if (Number(reported_user_id) === req.user.id) throw new ApiError(400, 'You cannot report yourself');

  await pool.query(
    'INSERT INTO reports (reporter_id, reported_user_id, reason, details) VALUES (?, ?, ?, ?)',
    [req.user.id, reported_user_id, reason, details || null]
  );
  res.status(201).json({ success: true, message: 'Report submitted' });
});

// PUT /api/admin/reports/:id
const updateReportStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['Open', 'Reviewed', 'Dismissed', 'ActionTaken'].includes(status)) {
    throw new ApiError(400, 'Invalid status');
  }
  await pool.query('UPDATE reports SET status = ? WHERE id = ?', [status, req.params.id]);
  res.json({ success: true, message: 'Report updated' });
});

// GET /api/admin/stats
const getStats = asyncHandler(async (req, res) => {
  const [[users]] = await pool.query(`SELECT COUNT(*) AS total, SUM(role='student') AS students FROM users`);
  const [[skills]] = await pool.query('SELECT COUNT(*) AS total FROM skills');
  const [[requests]] = await pool.query('SELECT COUNT(*) AS total, SUM(status="Pending") AS pending FROM learning_requests');
  const [[connections]] = await pool.query('SELECT COUNT(*) AS total FROM connections');
  const [[sessions]] = await pool.query('SELECT COUNT(*) AS total, SUM(status="Completed") AS completed FROM sessions');
  const [[waitlist]] = await pool.query(`SELECT COUNT(*) AS total FROM skill_waitlist WHERE status='Waiting'`);
  const [[reports]] = await pool.query(`SELECT COUNT(*) AS total FROM reports WHERE status='Open'`);

  res.json({
    success: true,
    data: {
      total_users: users.total,
      total_students: users.students,
      total_skills: skills.total,
      total_requests: requests.total,
      pending_requests: requests.pending,
      total_connections: connections.total,
      total_sessions: sessions.total,
      completed_sessions: sessions.completed,
      users_waiting_for_a_skill: waitlist.total,
      open_reports: reports.total,
    },
  });
});

module.exports = { listUsers, banUser, unbanUser, listReports, createReport, updateReportStatus, getStats };
