/**
 * controllers/waitlistController.js
 * Lets a student join the waiting list for a skill nobody currently teaches
 * (Section 17). When a teacher later adds that skill, skillController's
 * addTeachingSkill notifies everyone waiting.
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { isPositiveInt } = require('../utils/validators');

// POST /api/waitlist
const joinWaitlist = asyncHandler(async (req, res) => {
  const { skill_id } = req.body;
  if (!isPositiveInt(skill_id)) throw new ApiError(400, 'A valid skill_id is required');

  const [[skill]] = await pool.query('SELECT id FROM skills WHERE id = ?', [skill_id]);
  if (!skill) throw new ApiError(404, 'Skill not found');

  const [[anyTeacher]] = await pool.query(
    'SELECT 1 AS ok FROM user_teaching_skills WHERE skill_id = ? LIMIT 1',
    [skill_id]
  );
  if (anyTeacher) {
    throw new ApiError(400, 'A peer teacher is already available for this skill - search for matches instead');
  }

  await pool.query(
    `INSERT INTO skill_waitlist (user_id, skill_id, status)
     VALUES (?, ?, 'Waiting')
     ON DUPLICATE KEY UPDATE status = 'Waiting'`,
    [req.user.id, skill_id]
  );

  res.status(201).json({ success: true, message: 'You have been added to the waiting list for this skill' });
});

// GET /api/waitlist - my waitlist entries
const myWaitlist = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT w.id, w.skill_id, s.name AS skill_name, w.status, w.created_at
     FROM skill_waitlist w JOIN skills s ON s.id = w.skill_id
     WHERE w.user_id = ? ORDER BY w.created_at DESC`,
    [req.user.id]
  );
  res.json({ success: true, data: rows });
});

// DELETE /api/waitlist/:id
const leaveWaitlist = asyncHandler(async (req, res) => {
  await pool.query('DELETE FROM skill_waitlist WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ success: true, message: 'Removed from waiting list' });
});

module.exports = { joinWaitlist, myWaitlist, leaveWaitlist };
