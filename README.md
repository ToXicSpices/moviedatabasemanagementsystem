#  Movie Recommendation System (CSE 412 Phase 3)

**Team Members:** Sai Revanth Gopi Bottu, Shreyas Talluri, Kartick Mamgain, Rowanth Selvakumaran  
**Course:** CSE 412 — Database Management (Arizona State University)

Movie Recommendation System  is a full-stack web application backed by the 9-table PostgreSQL relational database designed in Phases 1 and 2. Users can browse and search movies, explore cast filmographies, organize multiple personal watchlists (`planned` vs. `watched`), submit and update ratings/reviews (1.0–10.0), and receive database-driven personalized movie recommendations. Administrators gain role-based access to manage movies, genres, actors, user accounts, and review moderation.

---

## Project Structure

```text
Phase 3/
├── database/
│   ├── setup_and_seed.sql      # Complete 9-table Phase 2 DDL + seed records + sequence sync
│   └── phase2_queries.sql      # Reference Phase 2 SELECT, INSERT, UPDATE, DELETE queries
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI application, CORS, health check, router registration
│   │   ├── config.py           # Environment configuration (.env)
│   │   ├── db.py               # psycopg2 ThreadedConnectionPool + constraint error mapping
│   │   ├── security.py         # PBKDF2-SHA256 hashing & HS256 JWT token utilities
│   │   ├── dependencies.py     # Authentication & role-based authorization dependencies
│   │   ├── schemas.py          # Pydantic v2 validation aligned with Phase 2 SQL constraints
│   │   └── routers/            # auth, movies, catalog, watchlists, ratings, recommendations, admin
│   ├── tests/test_api.py       # Unit and optional live-DB integration tests
│   ├── init_db.py              # One-command PostgreSQL schema & seed loader
│   ├── requirements.txt        # Python dependencies
│   └── .env.example            # Backend environment template
├── frontend/
│   ├── src/
│   │   ├── api/client.js       # REST API fetch client with Bearer auth
│   │   ├── context/            # AuthContext (JWT session + role state)
│   │   ├── components/         # Navbar, MovieCard, Toast
│   │   ├── pages/              # Discover, MovieDetail, Watchlists, Recommendations, Actors, Profile, Login, Admin
│   │   └── styles/global.css   # Responsive CSS design system
│   ├── package.json
│   └── vite.config.js          # Dev server + /api proxy to FastAPI
└── docs/
    └── PHASE3_REPORT_GUIDE.md  # Updated Technology Stack & Phase 3 Application Manual guide
```

---

## Technology Stack

- **Frontend:** React.js 18, React Router v6, Vite, Custom Responsive CSS
- **Backend:** Python 3.12, FastAPI, Uvicorn, Pydantic v2, `psycopg2-binary`
- **Database:** PostgreSQL (17 / 18), pgAdmin 4, parameterized SQL across all 9 relational tables
- **Security & APIs:** RESTful JSON API, PBKDF2-SHA256 password hashing (600,000 iterations), HS256 JWT Bearer authentication, role-based access control (`user` vs. `admin`)

---

## Database Schema (9 Tables)

1. `app_user` (`user_id`, `name`, `email`, `password_hash`, `date_joined`, `role`)
2. `movie` (`movie_id`, `title`, `release_year`, `runtime`, `description`, `managed_by`)
3. `watchlist` (`watchlist_id`, `name`, `created_date`, `user_id`)
4. `genre` (`genre_id`, `genre_name`)
5. `actor` (`actor_id`, `name`, `date_of_birth`)
6. `watchlist_movie` (`watchlist_id`, `movie_id`, `date_added`, `status`)
7. `rating` (`user_id`, `movie_id`, `rating_value`, `review_text`, `rating_date`)
8. `movie_genre` (`movie_id`, `genre_id`)
9. `movie_actor` (`movie_id`, `actor_id`, `playing`)

---

## Setup Instructions

### Prerequisites
- **PostgreSQL 17 or 18** (with `psql` or **pgAdmin 4**)
- **Python 3.10+**
- **Node.js 18+** and **npm**

### 1. Create and Seed the PostgreSQL Database

Create a database named `movie_recommendation_db` in pgAdmin 4 (or via `psql`):

```sql
CREATE DATABASE movie_recommendation_db;
```

Then populate all 9 tables and sample records using **either** option:

- **Option A — pgAdmin 4 / psql:** Open `database/setup_and_seed.sql` in pgAdmin 4 Query Tool connected to `movie_recommendation_db` and run it (or run `psql -U postgres -d movie_recommendation_db -f database/setup_and_seed.sql`).
- **Option B — Python helper script:** After configuring `backend/.env` below, run:
  ```powershell
  cd backend
  python init_db.py
  ```

### 2. Configure and Start the FastAPI Backend

```powershell
cd backend
copy .env.example .env
# Edit backend/.env to set your PostgreSQL username/password in DATABASE_URL
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Verify the backend and database connection:
- Health check: `http://localhost:8000/api/health`
- Interactive OpenAPI / Swagger UI: `http://localhost:8000/docs`

### 3. Install Dependencies and Start the React Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser. Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.

---

## Authentication & Demo Credentials

All seeded accounts use PBKDF2-SHA256 (`600,000` iterations). You can also register a new standard user account directly on the Sign In page.

| Account Name | Role    | Email                 | Password    |
| ------------ | ------- | --------------------- | ----------- |
| Demo Admin   | `admin` | `admin@example.com`   | `Admin123!` |
| Revanth      | `user`  | `revanth@example.com` | `User123!`  |
| Shreyas      | `user`  | `shreyas@example.com` | `User123!`  |
| Kartick      | `user`  | `kartick@example.com` | `User123!`  |
| Rowanth      | `user`  | `rowanth@example.com` | `User123!`  |

---

## Running Automated Tests

```powershell
# Unit & RBAC tests (no live database required)
python -m unittest backend/tests/test_api.py -v

# Optional: include live PostgreSQL end-to-end CRUD tests (after seeding DB)
$env:RUN_LIVE_DB_TESTS="1"
python -m unittest backend/tests/test_api.py -v
```
