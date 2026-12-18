/**
 * controllers/skillController.js
 * Manages the centralized skills catalog, a user's teaching/learning skills,
 * and their weekly availability. Adding a teaching skill also checks the
 * waitlist so anyone waiting for that skill can be notified (Section 17/18).
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { isNonEmptyString, isPositiveInt, isValidDay, isValidTime } = require('../utils/validators');

// GET /api/skills - list full catalog (optionally filtered by ?q=)
const listSkills = asyncHandler(async (req, res) => {
  const { q } = req.query;
  let rows;
  if (q) {
    [rows] = await pool.query('SELECT id, name, category FROM skills WHERE name LIKE ? ORDER BY name', [`%${q}%`]);
  } else {
    [rows] = await pool.query('SELECT id, name, category FROM skills ORDER BY name');
  }
  res.json({ success: true, data: rows });
});

// POST /api/skills - admin can add a new skill to the catalog
const createSkill = asyncHandler(async (req, res) => {
  const { name, category } = req.body;
  if (!isNonEmptyString(name, 100)) throw new ApiError(400, 'Skill name is required');

  const [result] = await pool.query('INSERT INTO skills (name, category) VALUES (?, ?)', [name.trim(), category || null]);
  res.status(201).json({ success: true, data: { id: result.insertId, name: name.trim(), category: category || null } });
});

// POST /api/skills/teaching - add a skill I can teach
const addTeachingSkill = asyncHandler(async (req, res) => {
  const { skill_id, proficiency } = req.body;
  if (!isPositiveInt(skill_id)) throw new ApiError(400, 'A valid skill_id is required');

  const [[skill]] = await pool.query('SELECT id FROM skills WHERE id = ?', [skill_id]);
  if (!skill) throw new ApiError(404, 'Skill not found');

  await pool.query(
    'INSERT IGNORE INTO user_teaching_skills (user_id, skill_id, proficiency) VALUES (?, ?, ?)',
    [req.user.id, skill_id, proficiency || 'intermediate']
  );

  // If anyone is waiting for this skill, mark them as ready to be notified.
  const [waiters] = await pool.query(
    `SELECT id, user_id FROM skill_waitlist WHERE skill_id = ? AND status = 'Waiting'`,
    [skill_id]
  );
  if (waiters.length > 0) {
    const [[skillRow]] = await pool.query('SELECT name FROM skills WHERE id = ?', [skill_id]);
    for (const waiter of waiters) {
      await pool.query(`UPDATE skill_waitlist SET status = 'Notified' WHERE id = ?`, [waiter.id]);
      await pool.query(
        `INSERT INTO notifications (user_id, type, message, related_id) VALUES (?, 'waitlist_available', ?, ?)`,
        [waiter.user_id, `A student matching your requested skill "${skillRow.name}" is now available.`, skill_id]
      );
    }
  }

  res.status(201).json({ success: true, message: 'Teaching skill added' });
});

// DELETE /api/skills/teaching/:skillId
const removeTeachingSkill = asyncHandler(async (req, res) => {
  await pool.query('DELETE FROM user_teaching_skills WHERE user_id = ? AND skill_id = ?', [req.user.id, req.params.skillId]);
  res.json({ success: true, message: 'Teaching skill removed' });
});

// POST /api/skills/learning - add a skill I want to learn
const addLearningSkill = asyncHandler(async (req, res) => {
  const { skill_id, priority } = req.body;
  if (!isPositiveInt(skill_id)) throw new ApiError(400, 'A valid skill_id is required');

  const [[skill]] = await pool.query('SELECT id FROM skills WHERE id = ?', [skill_id]);
  if (!skill) throw new ApiError(404, 'Skill not found');

  await pool.query(
    'INSERT IGNORE INTO user_learning_skills (user_id, skill_id, priority) VALUES (?, ?, ?)',
    [req.user.id, skill_id, priority || 'medium']
  );

  res.status(201).json({ success: true, message: 'Learning skill added' });
});

// DELETE /api/skills/learning/:skillId
const removeLearningSkill = asyncHandler(async (req, res) => {
  await pool.query('DELETE FROM user_learning_skills WHERE user_id = ? AND skill_id = ?', [req.user.id, req.params.skillId]);
  res.json({ success: true, message: 'Learning skill removed' });
});

// POST /api/skills/availability
const addAvailability = asyncHandler(async (req, res) => {
  const { day_of_week, start_time, end_time } = req.body;
  if (!isValidDay(day_of_week)) throw new ApiError(400, 'A valid day_of_week is required');
  if (!isValidTime(start_time) || !isValidTime(end_time)) throw new ApiError(400, 'start_time/end_time must be HH:MM (24h)');
  if (start_time >= end_time) throw new ApiError(400, 'start_time must be before end_time');

  const [result] = await pool.query(
    'INSERT INTO availability (user_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)',
    [req.user.id, day_of_week, start_time, end_time]
  );
  res.status(201).json({ success: true, data: { id: result.insertId, day_of_week, start_time, end_time } });
});

// DELETE /api/skills/availability/:id
const removeAvailability = asyncHandler(async (req, res) => {
  await pool.query('DELETE FROM availability WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ success: true, message: 'Availability slot removed' });
});

module.exports = {
  listSkills,
  createSkill,
  addTeachingSkill,
  removeTeachingSkill,
  addLearningSkill,
  removeLearningSkill,
  addAvailability,
  removeAvailability,
};
