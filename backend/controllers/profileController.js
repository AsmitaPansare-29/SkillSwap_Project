/**
 * controllers/profileController.js
 * Get / update the logged-in user's profile, including teaching/learning
 * skills and availability (read-only summary here; skills & availability are
 * mutated through skillController and their own sub-routes).
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { isNonEmptyString } = require('../utils/validators');

async function fetchFullProfile(userId) {
  const [[user]] = await pool.query(
    `SELECT id, name, email, bio, profile_image, rating_avg, rating_count, sessions_completed, created_at
     FROM users WHERE id = ?`,
    [userId]
  );
  if (!user) return null;

  const [teaching] = await pool.query(
    `SELECT s.id, s.name, uts.proficiency
     FROM user_teaching_skills uts JOIN skills s ON s.id = uts.skill_id
     WHERE uts.user_id = ?`,
    [userId]
  );
  const [learning] = await pool.query(
    `SELECT s.id, s.name, uls.priority
     FROM user_learning_skills uls JOIN skills s ON s.id = uls.skill_id
     WHERE uls.user_id = ?`,
    [userId]
  );
  const [availability] = await pool.query(
    `SELECT id, day_of_week, start_time, end_time FROM availability WHERE user_id = ?
     ORDER BY FIELD(day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'), start_time`,
    [userId]
  );

  return { ...user, teaching_skills: teaching, learning_skills: learning, availability };
}

// GET /api/profile
const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await fetchFullProfile(req.user.id);
  if (!profile) throw new ApiError(404, 'Profile not found');
  res.json({ success: true, data: profile });
});

// GET /api/profile/:id - view another user's public profile
const getUserProfile = asyncHandler(async (req, res) => {
  const profile = await fetchFullProfile(Number(req.params.id));
  if (!profile) throw new ApiError(404, 'User not found');
  // Don't leak email of other users to non-owners
  const { email, ...publicProfile } = profile;
  res.json({ success: true, data: publicProfile });
});

// PUT /api/profile
const updateMyProfile = asyncHandler(async (req, res) => {
  const { name, bio, profile_image } = req.body;

  if (name !== undefined && !isNonEmptyString(name, 100)) {
    throw new ApiError(400, 'Name cannot be empty');
  }
  if (bio !== undefined && typeof bio === 'string' && bio.length > 1000) {
    throw new ApiError(400, 'Bio is too long (max 1000 characters)');
  }

  const fields = [];
  const values = [];
  if (name !== undefined) { fields.push('name = ?'); values.push(name.trim()); }
  if (bio !== undefined) { fields.push('bio = ?'); values.push(bio); }
  if (profile_image !== undefined) { fields.push('profile_image = ?'); values.push(profile_image); }

  if (fields.length === 0) {
    throw new ApiError(400, 'No fields to update');
  }

  values.push(req.user.id);
  await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);

  const profile = await fetchFullProfile(req.user.id);
  res.json({ success: true, message: 'Profile updated', data: profile });
});

module.exports = { getMyProfile, getUserProfile, updateMyProfile, fetchFullProfile };
