-- Seed data for SkillSwap
-- Demo data for development and testing.
-- Run node db/runSeed.js to generate password hashes.
-- Run node db/runSeed.js instead if you want hashes generated fresh at seed time.

USE skillswap;

-- ---------- Skills ----------
INSERT IGNORE INTO skills (name, category) VALUES
('Java', 'Programming Language'),
('Python', 'Programming Language'),
('C++', 'Programming Language'),
('JavaScript', 'Programming Language'),
('React', 'Frontend'),
('Node.js', 'Backend'),
('Express.js', 'Backend'),
('DSA', 'Computer Science'),
('SQL', 'Database'),
('HTML', 'Frontend'),
('CSS', 'Frontend'),
('Machine Learning', 'AI/ML'),
('Git', 'Tools');

-- ---------- Demo admin user ----------
INSERT IGNORE INTO users (name, email, password_hash, role)
VALUES ('Platform Admin', 'admin@skillswap.dev', '$2a$10$replace.with.real.hash.on.seed.run..........................', 'admin');

-- ---------- Demo students ----------
-- Use `npm run seed` (db/runSeed.js) to insert demo users
-- with generated bcrypt hashes and their skill/availability relationships.
-- This SQL file is kept for reference on schema shape;
-- the Node seed script is the source of truth.