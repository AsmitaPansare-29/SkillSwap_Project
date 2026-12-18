# SkillSwap — Peer-to-Peer Skill Learning & Exchange Platform

## 1. Problem Statement

Most "learning platforms" (YouTube, Udemy, Coursera) are one-way: an expert
publishes a course, and everyone else consumes it. Students often have
skills of their own worth sharing, but no easy way to find a peer who wants
to learn what they know — or who already knows what *they* want to learn.

A naive peer-learning platform breaks down quickly with one question:
**what if everyone only wants to learn and nobody wants to teach?**

## 2. Solution

SkillSwap is a peer-to-peer platform where a student can be a **learner
only**, a **teacher only**, or **both** — teaching skills are always
optional. The platform:

- Lets students list skills they can teach and skills they want to learn, independently.
- Recommends learning partners using a simple, **explainable, rule-based**
  matching algorithm (no ML/AI black box).
- Detects and rewards **mutual skill exchanges** (A teaches B what B wants,
  and B teaches A what A wants) with a higher match score.
- Puts a student on a **waiting list** for a skill nobody currently teaches,
  and notifies them the moment a peer adds that skill.
- Manages the full lifecycle: request → accept → connection → scheduled
  session → completed session → rating.

SkillSwap does **not** guarantee every learner gets a teacher — it
facilitates discovery, matching, and communication between willing peers.

## 3. Key Features

- JWT authentication with bcrypt-hashed passwords
- Student profiles with bio, teaching skills, learning skills, availability
- Centralized, normalized skills catalog (no comma-separated skill strings)
- Explainable match scoring (capped at 100%) with a human-readable
  breakdown ("✓ You can teach each other", "✓ Availability overlaps"...)
- Search / filter (skill, availability, minimum rating) / sort by match score
- Learning requests with duplicate/self-request prevention
- Connections, scheduled sessions (no video calling — backend workflow only)
- Post-session 1–5 star ratings that feed back into match scoring
- Skill waiting list + in-app notifications
- Simple admin panel: users, bans, reports, platform stats
- Pagination on list endpoints
- Centralized error handling with consistent JSON responses

## 4. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (`fetch`) |
| Backend | Node.js, Express.js |
| Database | MySQL (via `mysql2`, parameterized queries) |
| Auth | JWT (`jsonwebtoken`) + `bcryptjs` |
| Testing | Postman collection (`docs/skillswap.postman_collection.json`) |

## 5. Architecture

```
Frontend (HTML/CSS/JS, fetch())
        │  JSON over HTTP
        ▼
Express Routes  →  Middleware (auth, role, error)  →  Controllers  →  MySQL
                                                             │
                                                     services/matchingService.js
                                                     (pure, explainable scoring)
```

Backend folder structure:

```
backend/
├── server.js            # starts the HTTP listener
├── app.js                # Express app: middleware + route mounting
├── config/db.js          # MySQL connection pool
├── db/
│   ├── schema.sql        # full normalized schema
│   ├── seed.sql           # reference-only seed shape
│   └── runSeed.js        # real seed script (bcrypt hashes + relationships)
├── routes/                # one file per resource
├── controllers/           # business logic + SQL queries
├── middleware/             # authMiddleware, roleMiddleware, errorMiddleware
├── services/matchingService.js
└── utils/validators.js
```

## 6. Database Schema

See `backend/db/schema.sql` for the full DDL. Summary of tables:

| Table | Purpose |
|---|---|
| `users` | Students + admins, hashed passwords, aggregate rating |
| `skills` | Centralized skill catalog |
| `user_teaching_skills` | M:N — skills a user can teach |
| `user_learning_skills` | M:N — skills a user wants to learn |
| `availability` | Weekly time windows per user |
| `learning_requests` | Sender → receiver requests with status |
| `connections` | Created when a request is accepted |
| `sessions` | Scheduled/completed/cancelled sessions per connection |
| `ratings` | 1–5 star + review, one per (session, rater) |
| `skill_waitlist` | Users waiting for a skill nobody teaches yet |
| `notifications` | In-app notifications |
| `reports` | User-filed reports for admin moderation |

Teaching and learning skills are **separate** many-to-many relationships —
never comma-separated strings — because a user's teach-list and learn-list
have independent lifecycles and different optional cardinality (zero or many
on each side, completely independently).

### ER Diagram (text form)

```
USERS ──< user_teaching_skills >── SKILLS
USERS ──< user_learning_skills >── SKILLS
USERS ──< availability
USERS ──< learning_requests >── USERS (sender/receiver)
USERS ──< skill_waitlist >── SKILLS
USERS ──< notifications
USERS ──< reports >── USERS (reporter/reported)
learning_requests ──< connections
connections ──< sessions
sessions ──< ratings >── USERS (rater/rated)
```

## 7. API Overview

All responses follow `{ success: boolean, message?, data?, pagination? }`.

| Resource | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login` |
| Profile | `GET/PUT /api/profile`, `GET /api/profile/:id` |
| Skills | `GET/POST /api/skills`, `POST/DELETE /api/skills/teaching(:skillId)`, `POST/DELETE /api/skills/learning(:skillId)`, `POST/DELETE /api/skills/availability(:id)` |
| Matches | `GET /api/matches`, `GET /api/matches/:userId` |
| Requests | `POST/GET /api/requests`, `PUT /api/requests/:id` |
| Connections | `GET /api/connections`, `GET /api/connections/:id` |
| Sessions | `POST/GET /api/sessions`, `PUT /api/sessions/:id` |
| Ratings | `POST /api/ratings`, `GET /api/ratings/user/:id` |
| Waitlist | `POST/GET /api/waitlist`, `DELETE /api/waitlist/:id` |
| Notifications | `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all` |
| Admin | `GET /api/admin/users`, `PUT /api/admin/users/:id/ban(unban)`, `GET/PUT /api/admin/reports`, `GET /api/admin/stats` |

Full request/response examples are in the Postman collection.

## 8. Matching Algorithm

Implemented in `backend/services/matchingService.js`. Rule-based, **not**
machine learning, so it's fully explainable:

| Rule | Points |
|---|---|
| The other user teaches a skill you want to learn | +50 |
| You teach a skill the other user wants to learn | +30 |
| Your availability overlaps on at least one day/time window | +10 |
| The other user has a good rating (≥ 4.0 average, at least 1 rating) | +10 |

Score is capped at 100. If both the +50 and +30 conditions are true, it's
flagged as a **mutual skill exchange** and shown with a special badge.

If a search for a specific skill returns zero teachers, the API returns
`no_teacher_available: true` with a clear message instead of an empty list,
and the frontend offers a **"Join Waiting List"** button.

## 9. Authentication Flow

1. `POST /api/auth/register` — validates email/password, hashes the
   password with bcrypt (10 rounds), stores only the hash, returns a JWT.
2. `POST /api/auth/login` — looks up the user by email, compares the
   password with `bcrypt.compare`, returns a JWT (`{ id, role }` payload,
   7-day expiry by default).
3. Protected routes use `authMiddleware`, which reads the `Authorization:
   Bearer <token>` header, verifies it with `jsonwebtoken`, and attaches
   `req.user = { id, role }`.
4. Admin-only routes additionally use `roleMiddleware('admin')`.

## 10. Setup Instructions

### Prerequisites
- Node.js 18+
- MySQL 8+ (or MariaDB 10.6+) running locally

### 1. Create the database and schema
```bash
mysql -u root -p < backend/db/schema.sql
```

### 2. Configure environment variables
```bash
cd backend
cp .env.example .env
# edit .env with your DB credentials and a real JWT_SECRET
```

### 3. Install dependencies and seed demo data
```bash
npm install
npm run seed
```
This creates demo students (Rahul, Priya, Amit, Sneha, Vikram, Ananya) with
realistic teach/learn skills, an admin account, and a live demonstration of
the waitlist feature (nobody teaches "Machine Learning" yet). All student
accounts use password `Password123`; the admin uses `Admin123`.

### 4. Start the API
```bash
npm run dev      # nodemon, auto-restart
# or
npm start
```
The API listens on `http://localhost:5000` by default. Health check:
`GET /api/health`.

### 5. Open the frontend
The frontend is static HTML/CSS/JS — no build step. Open
`frontend/index.html` directly in a browser, or serve the folder with any
static file server, e.g.:
```bash
cd frontend
npx serve .
```
`frontend/js/api.js` points at `http://localhost:5000/api` — update
`API_BASE` there if your backend runs elsewhere.

### 6. Test the API
Import `docs/skillswap.postman_collection.json` into Postman. It includes a
`baseUrl` variable and auto-saves the JWT from login/register into a
`token` variable used by subsequent requests.

## 11. Screenshots

_Add screenshots of the running application here before submitting: landing
page, dashboard, find partners with match scores, match details, requests,
connections, sessions, admin dashboard._

## 12. Future Improvements

- Real-time notifications (WebSockets) instead of poll-on-load
- Email/SMS notifications as an opt-in on top of in-app ones
- Skill proficiency verification / peer endorsements
- Group learning sessions (more than 2 participants)
- Calendar-based availability instead of fixed weekly slots
- Search relevance tuning and full-text skill search
- Rate limiting and refresh tokens for the auth flow
- Automated test suite (Jest + Supertest) covering the cases in `docs/skillswap.postman_collection.json`

See `INTERVIEW_PREPARATION.md` for a deeper, interview-oriented walkthrough
of every architectural decision.
