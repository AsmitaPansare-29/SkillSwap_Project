# SkillSwap — Interview Preparation

## 30-Second Explanation

"SkillSwap is a peer-to-peer skill exchange platform for students. Instead
of watching pre-recorded courses, students list skills they can teach and
skills they want to learn — both optional and independent — and a
rule-based matching algorithm recommends compatible learning partners,
scoring mutual exchanges (I teach you Java, you teach me React) higher than
one-way matches. It's a full-stack app: vanilla JS frontend, Express/Node
backend, MySQL with proper normalization, JWT auth, and a simple explainable
scoring system instead of ML."

## Architecture

```
Frontend (HTML/CSS/JS)
   │  fetch() → JSON
   ▼
Express Routes
   │
   ▼
Middleware (authMiddleware → roleMiddleware where needed)
   │
   ▼
Controller (validates input, orchestrates queries)
   │
   ▼
MySQL (parameterized queries via mysql2)
```

`services/matchingService.js` is deliberately separate from the controller
that calls it — it's a pure function of already-loaded data (skill lists,
availability, rating), which makes it trivial to unit test and to explain
without touching SQL at all.

## Database — Table by Table

- **users** — one row per person (student or admin). Stores the bcrypt
  password hash, never the plaintext password, plus a denormalized
  `rating_avg`/`rating_count`/`sessions_completed` for fast profile reads
  (recomputed whenever a new rating comes in).
- **skills** — a single centralized catalog so "Java" is never duplicated
  as "java", "JAVA", "Java " across different users' free-text entries.
- **user_teaching_skills / user_learning_skills** — two separate
  many-to-many join tables between users and skills. They're separate
  (not one table with a "type" column) because a user's teach-list and
  learn-list are conceptually independent: a user can have 0 of one and 5
  of the other, and queries that need "who teaches Java" or "who wants
  Java" read more clearly against two dedicated tables.
- **availability** — one row per (user, day, start, end) — a user can have
  many slots across the week.
- **learning_requests** — sender, receiver, skill, message, status
  (Pending/Accepted/Rejected/Cancelled). This is the audit trail of every
  request ever made, even after it's resolved.
- **connections** — created only when a request is Accepted. This is the
  "we are now learning partners" relationship.
- **sessions** — belongs to a connection; tracks one scheduled meetup with
  a date/time/status. No video-call integration — it only demonstrates the
  scheduling workflow.
- **ratings** — one row per (session, rater); a unique constraint on that
  pair prevents rating the same session twice.
- **skill_waitlist** — (user, skill) pairs where the user wants a skill
  nobody currently teaches. Unique constraint per (user, skill).
- **notifications** — simple in-app feed, one row per event.
- **reports** — user-filed reports for admin moderation.

## Backend Concepts

- **Node.js** — chosen for a JS-everywhere stack (same language as the
  frontend), non-blocking I/O suits an API with lots of small DB queries,
  and it has the largest ecosystem for this kind of CRUD-heavy app.
- **Express.js** — minimal, unopinionated routing/middleware framework;
  keeps the "routes → middleware → controller" pipeline explicit and easy
  to reason about, versus a heavier framework's implicit magic.
- **Routes vs. Controllers** — routes only wire an HTTP method + path to a
  middleware chain; controllers hold the actual validation and business
  logic. This separation means you can see every endpoint at a glance in
  the `routes/` folder without reading implementation details.
- **Middleware** — a function that runs before the final handler and can
  inspect/modify the request, short-circuit with an error, or call
  `next()` to continue. `authMiddleware` verifies the JWT and attaches
  `req.user`; `roleMiddleware('admin')` then checks `req.user.role`;
  `errorMiddleware` catches everything thrown or passed to `next(err)` and
  formats one consistent JSON error shape.
- **REST API** — resources (users, skills, requests...) are nouns exposed
  as URLs, and HTTP methods express the action: GET (read), POST (create),
  PUT (update), DELETE (remove). Status codes carry meaning
  (200 OK, 201 Created, 400 bad input, 401 not authenticated,
  403 not authorized, 404 not found, 409 conflict/duplicate, 500 server
  error) so the client can react without parsing English text.
- **Why POST for sending a request / accepting, etc.?** POST creates a new
  resource (a new `learning_requests` row) and isn't idempotent — calling
  it twice creates two requests, which is the correct semantic. Accepting/
  rejecting an *existing* request is a state change on that resource, so
  it's a PUT to `/api/requests/:id`.
- **JWT authentication** — on login, the server signs a small payload
  (`{ id, role }`) with a secret key and an expiry. The client stores that
  token and sends it as `Authorization: Bearer <token>` on every
  subsequent request. The server never has to keep session state — it just
  re-verifies the signature each time, which makes the API stateless and
  easy to scale horizontally.
- **bcrypt** — hashes passwords with a random salt and a deliberately slow
  algorithm, so even if the database leaks, attackers can't feasibly
  reverse the hashes or use precomputed rainbow tables. `bcrypt.compare`
  on login re-hashes the submitted password with the stored salt and
  compares.
- **MySQL connection** — a single connection pool (`mysql2/promise`) is
  created once in `config/db.js` and reused by every controller via
  `await pool.query(...)`, avoiding the overhead of opening a new TCP
  connection per request.
- **Parameterized queries** — every query uses `?` placeholders with a
  separate values array (`pool.query('...WHERE id = ?', [id])`) so
  user-supplied values are never concatenated into the SQL string, which
  is what prevents SQL injection.
- **Error handling** — controllers either throw an `ApiError(status,
  message)` or let `asyncHandler` forward a thrown/rejected error to
  `next(err)`. The final `errorHandler` middleware logs the full error
  server-side but only ever sends the client a safe `{ success: false,
  message }` — raw stack traces and DB error codes never reach the client.

## Matching Algorithm — Step by Step

1. Load the current user's teaching skill IDs, learning skill IDs, and
   availability slots.
2. Build a candidate pool: any other student who teaches a skill this user
   wants, or wants a skill this user teaches (so both one-way directions
   are covered), optionally narrowed to one specific skill if the user
   searched for it.
3. For each candidate, compute:
   - `theyTeachYouWant` = intersection of candidate's teach-list and my
     want-list → **+50** if non-empty
   - `youTeachTheyWant` = intersection of my teach-list and candidate's
     want-list → **+30** if non-empty
   - if both are non-empty → flagged as a **mutual exchange**
   - **+10** if any of my availability windows overlaps any of theirs on
     the same day (interval overlap check: `aStart < bEnd && bStart < aEnd`)
   - **+10** if the candidate's average rating is ≥ 4.0 with at least one
     rating on file
   - total capped at 100
4. Sort candidates by score descending, paginate, and return each with a
   human-readable `reasons` array so the score is never a mystery number.

## What Happens If Nobody Teaches the Requested Skill?

The `/api/matches` endpoint checks, before scoring anything, whether *any*
student teaches the searched skill. If none do, it returns
`no_teacher_available: true` with an explanatory message instead of an
empty array. The frontend then shows a "Join Waiting List" button, which
calls `POST /api/waitlist`. That row stays `Waiting` until a student adds
that skill via `POST /api/skills/teaching` — at which point
`skillController.addTeachingSkill` looks up everyone `Waiting` for that
skill, flips them to `Notified`, and inserts a notification for each of
them.

## How Do You Prevent Duplicate Requests?

Before inserting a new `learning_requests` row, `requestController.sendRequest`
checks for an existing row with the same `(sender_id, receiver_id,
skill_id)` and `status = 'Pending'`. If found, it returns `409 Conflict`.
Once a request is resolved (accepted/rejected/cancelled), a new request for
the same pair+skill is allowed again. Self-requests are blocked with a
direct `sender_id === receiver_id` check, and a request is only accepted
if the receiver actually has that skill in their teaching list.

## How Do You Protect APIs?

- Every route that touches personal data requires `authMiddleware` (valid,
  unexpired JWT).
- Admin-only routes additionally require `roleMiddleware('admin')`.
- Ownership checks happen in controllers, e.g. only the request's sender
  can cancel it, only the receiver can accept/reject, only session
  participants can update a session, only the connection's two members can
  view it.
- All SQL uses parameterized queries.
- Input is validated in `utils/validators.js` before it ever reaches a
  query (email format, password strength, positive integer IDs, valid
  enum values for day/status/stars, string length caps).

## What Happens When a User Logs Out?

The frontend deletes the JWT and user object from `localStorage` and
redirects to the login page. Because JWTs are stateless and not stored
server-side, "logout" is purely a client-side action — the token would
still technically verify if replayed, which is why `JWT_EXPIRES_IN` is
kept relatively short (7 days by default) and a production version could
add a server-side denylist or move to shorter-lived tokens plus refresh
tokens.

## How Would You Scale This Application?

- Add proper indexes for the query patterns that matter most (already
  present on `learning_requests(receiver_id, status)`,
  `notifications(user_id, is_read)`, and both skill join tables).
- Move matching computation to SQL-side aggregation (or a materialized
  "candidate score" table refreshed periodically) instead of scoring in
  application code once the user base gets large — right now it's O(candidates)
  which is fine for a classroom-scale demo but not for millions of users.
- Add Redis caching for hot reads like the skills catalog and a user's own
  profile.
- Split read-heavy endpoints (matches, requests list) behind a read
  replica.
- Add a job queue for notification fan-out instead of synchronous inserts
  inside the request path.
- Horizontally scale the stateless Express API behind a load balancer —
  JWT auth makes this straightforward since there's no server-side session
  to share.

## Common Interview Questions & Short Answers

**Why did you choose Node.js?**
Same language on the frontend and backend, non-blocking I/O fits an
API that's mostly small, frequent database queries, and a huge ecosystem
of well-understood packages (Express, mysql2, jsonwebtoken, bcryptjs).

**Why Express.js?**
Minimal and unopinionated — the routing/middleware/controller pipeline
stays explicit, which matters for a project meant to be fully explainable.

**Why MySQL?**
The data is inherently relational (users, skills, and several many-to-many
and one-to-many relationships between them); a relational database with
foreign keys and constraints enforces data integrity that a
document/NoSQL store would leave to application code.

**What is REST?**
An architectural style where resources are exposed as URLs and HTTP
methods express the action taken on them (GET/POST/PUT/DELETE), using
status codes to communicate outcome.

**Why use POST for this request?**
POST is for creating a new resource / non-idempotent actions (like sending
a new learning request); PUT is used here for state transitions on an
existing resource (accepting/rejecting a request, updating a session).

**How does frontend communicate with backend?**
Vanilla JS `fetch()` calls hit the Express REST API, sending the JWT in
an `Authorization: Bearer` header and parsing the JSON response.

**How does JWT authentication work?**
Login verifies credentials and signs a token containing the user id and
role; the client stores and resends that token on every request; the
server verifies its signature (no DB lookup needed) to authenticate.

**What is middleware?**
A function with access to `req`, `res`, and `next()` that runs before the
route handler — used here for authentication, authorization, and
centralized error handling.

**Why hash passwords?**
So that a database breach doesn't expose usable plaintext passwords;
bcrypt's salting and slow hashing make brute-forcing infeasible at scale.

**How does the database schema work?**
Normalized relational tables connected by foreign keys — see the
table-by-table breakdown above.

**Why are teaching and learning skills separate relationships?**
Because they're logically independent lists per user (a user can teach
nothing and want to learn 5 things, or the reverse), and keeping them in
separate join tables makes "who teaches X" / "who wants X" queries direct
instead of requiring a filter on a type column everywhere.

**What is a many-to-many relationship?**
A relationship where each row on one side can relate to many rows on the
other side and vice versa — implemented with a join table holding foreign
keys to both sides (e.g. `user_teaching_skills` links many users to many
skills).

**How does your matching algorithm work?**
See "Matching Algorithm — Step by Step" above — rule-based scoring capped
at 100, with clear, additive point values and human-readable reasons.

**What happens if nobody teaches the requested skill?**
See "What Happens If Nobody Teaches the Requested Skill?" above — a
waitlist entry is created and the user is notified when a teacher appears.

**How do you prevent duplicate requests?**
A pending-request existence check on `(sender, receiver, skill)` before
insert — see above.

**How do you protect APIs?**
JWT auth middleware, role middleware for admin routes, per-resource
ownership checks in controllers, and parameterized SQL — see above.

**What happens when a user logs out?**
Client-side token removal; JWTs are stateless so there's no server-side
session to invalidate in this version.

**How do you handle errors?**
`asyncHandler` forwards thrown errors to a centralized `errorHandler`
middleware that logs full details server-side and returns a safe, generic
JSON error to the client, with specific handling for MySQL duplicate-key
and foreign-key errors.

**How would you scale this application?**
See "How Would You Scale This Application?" above.
