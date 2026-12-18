/**
 * db/runSeed.js
 *
 * Populates the database with demo data so matching, requests, connections,
 * sessions, ratings, and the waitlist can all be demonstrated immediately.
 *
 * Usage:  npm run seed
 * (Assumes the schema has already been created via db/schema.sql)
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

const SKILLS = [
  ['Java', 'Programming Language'],
  ['Python', 'Programming Language'],
  ['C++', 'Programming Language'],
  ['JavaScript', 'Programming Language'],
  ['React', 'Frontend'],
  ['Node.js', 'Backend'],
  ['Express.js', 'Backend'],
  ['DSA', 'Computer Science'],
  ['SQL', 'Database'],
  ['HTML', 'Frontend'],
  ['CSS', 'Frontend'],
  ['Machine Learning', 'AI/ML'],
  ['Git', 'Tools'],
];

// name, email, bio, teaches[], learns[], availability[[day,start,end]], rating
const STUDENTS = [
  {
    name: 'Rahul Sharma', email: 'rahul@example.com',
    bio: 'CS undergrad who loves competitive programming.',
    teaches: ['Java', 'DSA'], learns: ['React'],
    availability: [['Monday', '18:00:00', '20:00:00'], ['Saturday', '10:00:00', '13:00:00']],
    rating: 4.7, ratingCount: 12, sessionsCompleted: 9,
  },
  {
    name: 'Priya Verma', email: 'priya@example.com',
    bio: 'Frontend enthusiast, building side projects with React.',
    teaches: ['React', 'CSS'], learns: ['Java'],
    availability: [['Wednesday', '17:00:00', '19:00:00'], ['Saturday', '10:00:00', '12:00:00']],
    rating: 4.9, ratingCount: 20, sessionsCompleted: 15,
  },
  {
    name: 'Amit Kumar', email: 'amit@example.com',
    bio: 'Backend developer exploring data science.',
    teaches: ['Python'], learns: ['JavaScript'],
    availability: [['Tuesday', '19:00:00', '21:00:00']],
    rating: 4.2, ratingCount: 5, sessionsCompleted: 4,
  },
  {
    name: 'Sneha Iyer', email: 'sneha@example.com',
    bio: 'Full-stack learner, JS by day, Python by night.',
    teaches: ['JavaScript', 'HTML'], learns: ['Python'],
    availability: [['Tuesday', '19:00:00', '21:00:00'], ['Sunday', '11:00:00', '13:00:00']],
    rating: 4.5, ratingCount: 8, sessionsCompleted: 6,
  },
  {
    name: 'Vikram Singh', email: 'vikram@example.com',
    bio: 'Wants to break into web dev, no teaching skills yet.',
    teaches: [], learns: ['Java', 'DSA'],
    availability: [['Monday', '18:00:00', '20:00:00']],
    rating: 0, ratingCount: 0, sessionsCompleted: 0,
  },
  {
    name: 'Ananya Gupta', email: 'ananya@example.com',
    bio: 'ML curious, wants a peer teacher since none exist yet.',
    teaches: ['SQL'], learns: ['Machine Learning'],
    availability: [['Friday', '17:00:00', '19:00:00']],
    rating: 4.0, ratingCount: 2, sessionsCompleted: 2,
  },
];

async function run() {
  const conn = await pool.getConnection();
  try {
    console.log('Seeding skills...');
    const skillIdByName = {};
    for (const [name, category] of SKILLS) {
      await conn.query(
        'INSERT IGNORE INTO skills (name, category) VALUES (?, ?)',
        [name, category]
      );
    }
    const [skillRows] = await conn.query('SELECT id, name FROM skills');
    skillRows.forEach((r) => (skillIdByName[r.name] = r.id));

    console.log('Seeding admin...');
    const adminHash = await bcrypt.hash('Admin123', 10);
    await conn.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'admin')
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
      ['Platform Admin', 'admin@skillswap.dev', adminHash]
    );

    console.log('Seeding students...');
    const studentIdByEmail = {};
    const passwordHash = await bcrypt.hash('Password123', 10);

    for (const s of STUDENTS) {
      const [result] = await conn.query(
        `INSERT INTO users (name, email, password_hash, role, bio, rating_avg, rating_count, sessions_completed)
         VALUES (?, ?, ?, 'student', ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE bio = VALUES(bio)`,
        [s.name, s.email, passwordHash, s.bio, s.rating, s.ratingCount, s.sessionsCompleted]
      );
      let userId = result.insertId;
      if (!userId) {
        const [existing] = await conn.query('SELECT id FROM users WHERE email = ?', [s.email]);
        userId = existing[0].id;
      }
      studentIdByEmail[s.email] = userId;

      for (const skillName of s.teaches) {
        await conn.query(
          'INSERT IGNORE INTO user_teaching_skills (user_id, skill_id) VALUES (?, ?)',
          [userId, skillIdByName[skillName]]
        );
      }
      for (const skillName of s.learns) {
        await conn.query(
          'INSERT IGNORE INTO user_learning_skills (user_id, skill_id) VALUES (?, ?)',
          [userId, skillIdByName[skillName]]
        );
      }
      for (const [day, start, end] of s.availability) {
        await conn.query(
          'INSERT INTO availability (user_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)',
          [userId, day, start, end]
        );
      }
    }

    // Vikram wants Java + DSA and Rahul teaches both -> good demo match.
    // Ananya wants Machine Learning but nobody teaches it yet -> put her on the waitlist.
    console.log('Seeding waitlist demo (Machine Learning has no teacher yet)...');
    await conn.query(
      `INSERT IGNORE INTO skill_waitlist (user_id, skill_id, status) VALUES (?, ?, 'Waiting')`,
      [studentIdByEmail['ananya@example.com'], skillIdByName['Machine Learning']]
    );

    console.log('Seed complete.');
    console.log('Demo login -> any student email above with password: Password123');
    console.log('Admin login -> admin@skillswap.dev with password: Admin123');
  } catch (err) {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('Seed failed before completion:', err);
  process.exitCode = 1;
  pool.end().catch((closeErr) => console.error('Could not close database pool:', closeErr));
});
