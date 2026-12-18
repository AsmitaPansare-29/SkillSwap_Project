/**
 * controllers/notificationController.js
 * Simple database-backed in-app notifications (Section 18). No email/SMS.
 */
const pool = require('../config/db');
const { asyncHandler } = require('../middleware/errorMiddleware');

// GET /api/notifications
const listNotifications = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, type, message, is_read, related_id, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
    [req.user.id]
  );
  res.json({ success: true, data: rows });
});

// PUT /api/notifications/:id/read
const markAsRead = asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ success: true, message: 'Notification marked as read' });
});

// PUT /api/notifications/read-all
const markAllAsRead = asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ success: true, message: 'All notifications marked as read' });
});

module.exports = { listNotifications, markAsRead, markAllAsRead };
