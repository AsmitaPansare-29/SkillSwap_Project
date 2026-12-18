/**
 * controllers/matchController.js
 * "Find Learning Partners" - GET /api/matches
 *
 * Loads the current user's teaching/learning skills + availability, loads
 * candidate users (optionally filtered by skill/availability/rating), scores
 * each candidate with matchingService.scoreMatch, sorts by score, and paginates.
 *
 * If the caller searches for a specific skill and literally nobody teaches it,
 * we return a clear "no_teacher_available" flag instead of a generic empty list
 * (Section 2, Case 2 / Section 17).
 */
const pool = require('../config/db');
const { asyncHandler, ApiError } = require('../middleware/errorMiddleware');
const { scoreMatch } = require('../services/matchingService');
const { isPositiveInt } = require('../utils/validators');

async function loadSkillIds(table, userId) {
  const [rows] = await pool.query(`SELECT skill_id FROM ${table} WHERE user_id = ?`, [userId]);
  return rows.map((r) => r.skill_id);
}

async function loadAvailability(userId) {
  const [rows] = await pool.query('SELECT day_of_week, start_time, end_time FROM availability WHERE user_id = ?', [userId]);
  return rows;
}

// GET /api/matches?skill=<id>&minRating=<n>&availableDay=<day>&page=&limit=
const findMatches = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { skill, minRating, availableDay } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);

  const myTeaches = await loadSkillIds('user_teaching_skills', userId);
  const myWants = await loadSkillIds('user_learning_skills', userId);
  const myAvailability = await loadAvailability(userId);

  // Build candidate pool: any other student who teaches something I want to
  // learn, OR who wants something I teach (covers one-way and mutual cases).
  const relevantSkillIds = [...new Set([...myWants, ...myTeaches])];

  if (skill) {
    if (!isPositiveInt(skill)) throw new ApiError(400, 'skill must be a valid skill id');

    const [teachers] = await pool.query(
      `SELECT DISTINCT u.id FROM users u
       JOIN user_teaching_skills uts ON uts.user_id = u.id
       WHERE uts.skill_id = ? AND u.id != ? AND u.is_banned = 0`,
      [skill, userId]
    );

    if (teachers.length === 0) {
      return res.json({
        success: true,
        no_teacher_available: true,
        message: 'No peer is currently available to teach this skill. You can join the waiting list and receive a notification when someone becomes available.',
        data: [],
      });
    }
  }

  if (relevantSkillIds.length === 0 && !skill) {
    return res.json({
      success: true,
      message: 'Add skills you teach or want to learn to see recommended matches.',
      data: [],
      pagination: { page, limit, total: 0, totalPages: 0 },
    });
  }

  let candidateQuery = `
    SELECT DISTINCT u.id, u.name, u.bio, u.rating_avg, u.rating_count, u.sessions_completed
    FROM users u
    WHERE u.id != ? AND u.role = 'student' AND u.is_banned = 0
    AND (
      u.id IN (SELECT user_id FROM user_teaching_skills WHERE skill_id IN (?))
      OR u.id IN (SELECT user_id FROM user_learning_skills WHERE skill_id IN (?))
    )`;
  const params = [userId, relevantSkillIds.length ? relevantSkillIds : [0], relevantSkillIds.length ? relevantSkillIds : [0]];

  if (skill) {
    candidateQuery = `
      SELECT DISTINCT u.id, u.name, u.bio, u.rating_avg, u.rating_count, u.sessions_completed
      FROM users u
      JOIN user_teaching_skills uts ON uts.user_id = u.id
      WHERE u.id != ? AND u.role = 'student' AND u.is_banned = 0 AND uts.skill_id = ?`;
    params.length = 0;
    params.push(userId, skill);
  }

  if (minRating) {
    candidateQuery += ' AND u.rating_avg >= ?';
    params.push(Number(minRating));
  }

  const [candidates] = await pool.query(candidateQuery, params);

  // Score every candidate
  const scored = [];
  for (const c of candidates) {
    const teaches = await loadSkillIds('user_teaching_skills', c.id);
    const wants = await loadSkillIds('user_learning_skills', c.id);
    const availability = await loadAvailability(c.id);

    if (availableDay && !availability.some((a) => a.day_of_week === availableDay)) {
      continue;
    }

    const result = scoreMatch(myTeaches, myWants, myAvailability, {
      userId: c.id,
      teaches,
      wants,
      availability,
      ratingAvg: c.rating_avg,
      ratingCount: c.rating_count,
    });

    if (result.score <= 0) continue; // not actually relevant

    scored.push({
      user: {
        id: c.id,
        name: c.name,
        bio: c.bio,
        rating_avg: c.rating_avg,
        rating_count: c.rating_count,
        sessions_completed: c.sessions_completed,
      },
      match_score: result.score,
      is_mutual_exchange: result.isMutualExchange,
      reasons: result.reasons,
    });
  }

  scored.sort((a, b) => b.match_score - a.match_score);

  const total = scored.length;
  const start = (page - 1) * limit;
  const pageItems = scored.slice(start, start + limit);

  res.json({
    success: true,
    data: pageItems,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

// GET /api/matches/:userId - detailed match breakdown against one candidate
const getMatchDetails = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const otherId = Number(req.params.userId);
  if (!isPositiveInt(otherId) || otherId === userId) throw new ApiError(400, 'Invalid user id');

  const [[other]] = await pool.query(
    `SELECT id, name, bio, rating_avg, rating_count, sessions_completed FROM users WHERE id = ? AND role='student'`,
    [otherId]
  );
  if (!other) throw new ApiError(404, 'User not found');

  const myTeaches = await loadSkillIds('user_teaching_skills', userId);
  const myWants = await loadSkillIds('user_learning_skills', userId);
  const myAvailability = await loadAvailability(userId);

  const theirTeaches = await loadSkillIds('user_teaching_skills', otherId);
  const theirWants = await loadSkillIds('user_learning_skills', otherId);
  const theirAvailability = await loadAvailability(otherId);

  const result = scoreMatch(myTeaches, myWants, myAvailability, {
    userId: otherId,
    teaches: theirTeaches,
    wants: theirWants,
    availability: theirAvailability,
    ratingAvg: other.rating_avg,
    ratingCount: other.rating_count,
  });

  const [skillRows] = await pool.query(
    'SELECT id, name FROM skills WHERE id IN (?)',
    [[...result.theyTeachYouWant, ...result.youTeachTheyWant, 0]]
  );
  const nameOf = (id) => skillRows.find((s) => s.id === id)?.name;

  res.json({
    success: true,
    data: {
      user: other,
      match_score: result.score,
      is_mutual_exchange: result.isMutualExchange,
      reasons: result.reasons,
      // Keep names for display and IDs for actions such as sending a request.
      they_can_teach_you: result.theyTeachYouWant.map(nameOf),
      they_can_teach_you_ids: result.theyTeachYouWant,
      you_can_teach_them: result.youTeachTheyWant.map(nameOf),
    },
  });
});

module.exports = { findMatches, getMatchDetails };
