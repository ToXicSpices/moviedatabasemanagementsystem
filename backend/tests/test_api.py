"""Automated tests for Movie Recommendation System FastAPI backend."""

from contextlib import contextmanager
from datetime import date
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import ValidationError

# Ensure backend/ is importable
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.dependencies import get_current_user, require_admin
from app.main import app
from app.routers import admin as admin_router
from app.routers import recommendations as rec_router
from app.schemas import CastAssignment, MoviePayload, RatingUpsertRequest, RegisterRequest, WatchlistMovieAddRequest
from app.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


class FakeCursor:
    """Minimal RealDictCursor double for unit-testing FastAPI routes without a live DB."""

    def __init__(self, fetchone_results=None, fetchall_results=None):
        self._fetchone = list(fetchone_results or [])
        self._fetchall = list(fetchall_results or [])
        self.executed = []

    def execute(self, sql, params=None):
        self.executed.append((sql, params))

    def fetchone(self):
        return self._fetchone.pop(0) if self._fetchone else None

    def fetchall(self):
        return self._fetchall.pop(0) if self._fetchall else []


class TestSecurityAndSchemas(unittest.TestCase):
    def test_pbkdf2_password_hashing_and_verification(self):
        hashed = hash_password("MySecret123!")
        self.assertTrue(hashed.startswith("pbkdf2_sha256$600000$"))
        self.assertTrue(verify_password("MySecret123!", hashed))
        self.assertFalse(verify_password("WrongPassword", hashed))

    def test_seeded_demo_hash_verification(self):
        admin_hash = (
            "pbkdf2_sha256$600000$39050d495e68d071152795a2$"
            "34ecddcb06206f8e7d187808f4115c49802b5624d791bfce5e5cfd708adc7891"
        )
        user_hash = (
            "pbkdf2_sha256$600000$69363e7aa53ed33f9f4905fa$"
            "c389b62008105de6fc9273062bfafac69aae73470051e3d73b1059cc605e9508"
        )
        self.assertTrue(verify_password("Admin123!", admin_hash))
        self.assertTrue(verify_password("User123!", user_hash))
        self.assertFalse(verify_password("User123!", admin_hash))

    def test_jwt_create_decode_and_tamper_rejection(self):
        token = create_access_token(user_id=2, role="user")
        payload = decode_access_token(token)
        self.assertIsNotNone(payload)
        self.assertEqual(payload["sub"], "2")
        self.assertEqual(payload["role"], "user")
        self.assertIsNone(decode_access_token(token + "tampered"))

    def test_phase2_schema_constraints(self):
        # Release year must be 1888..2100 (Phase 1 specifically forbids 1776)
        with self.assertRaises(ValidationError):
            MoviePayload(title="Old Film", release_year=1776, runtime=90)
        with self.assertRaises(ValidationError):
            MoviePayload(title="Zero Runtime", release_year=2020, runtime=0)
        with self.assertRaises(ValidationError):
            MoviePayload(title="   ", release_year=2020, runtime=100)

        # Rating must be 1.0..10.0
        with self.assertRaises(ValidationError):
            RatingUpsertRequest(rating_value=0.5)
        with self.assertRaises(ValidationError):
            RatingUpsertRequest(rating_value=10.5)
        valid_rating = RatingUpsertRequest(rating_value=8.66, review_text="  Great! ")
        self.assertEqual(valid_rating.rating_value, 8.7)
        self.assertEqual(valid_rating.review_text, "Great!")

        # Watchlist status must be planned or watched
        with self.assertRaises(ValidationError):
            WatchlistMovieAddRequest(movie_id=1, status="dropped")

        # Register email normalization
        reg = RegisterRequest(name="  Alice ", email=" Alice@Example.COM ", password="Password1!")
        self.assertEqual(reg.name, "Alice")
        self.assertEqual(reg.email, "alice@example.com")

        # CastAssignment accepts either actor_id or actor_name, but not neither
        by_id = CastAssignment(actor_id=3, playing="Lead")
        self.assertEqual(by_id.actor_id, 3)
        by_name = CastAssignment(actor_name="  Cillian Murphy ", playing="  Oppenheimer ")
        self.assertEqual(by_name.actor_name, "Cillian Murphy")
        self.assertEqual(by_name.playing, "Oppenheimer")
        with self.assertRaises(ValidationError):
            CastAssignment(playing="No Actor")


class TestAuthRbacAndRoutes(unittest.TestCase):
    def test_missing_or_invalid_token_raises_401(self):
        with self.assertRaises(HTTPException) as ctx:
            get_current_user(None)
        self.assertEqual(ctx.exception.status_code, 401)

        bad_creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials="not.a.valid.token")
        with self.assertRaises(HTTPException) as ctx2:
            get_current_user(bad_creds)
        self.assertEqual(ctx2.exception.status_code, 401)

    def test_require_admin_blocks_standard_user_with_403(self):
        user_token = create_access_token(user_id=2, role="user")
        fake_user = {
            "user_id": 2,
            "name": "Revanth",
            "email": "revanth@example.com",
            "date_joined": date(2026, 11, 4),
            "role": "user",
        }

        @contextmanager
        def fake_cursor(commit=False):
            yield FakeCursor(fetchone_results=[fake_user])

        creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=user_token)
        with patch("app.dependencies.get_db_cursor", fake_cursor):
            resolved = get_current_user(creds)
            self.assertEqual(resolved["role"], "user")
            with self.assertRaises(HTTPException) as ctx:
                require_admin(resolved)
            self.assertEqual(ctx.exception.status_code, 403)

    def test_admin_review_moderation_policy_delete_only(self):
        # Verify OpenAPI schema exposes ONLY DELETE on /api/admin/reviews/{user_id}/{movie_id}
        schema = app.openapi()
        review_path = schema["paths"]["/api/admin/reviews/{user_id}/{movie_id}"]
        self.assertIn("delete", review_path)
        self.assertNotIn("put", review_path)
        self.assertNotIn("patch", review_path)

        fake_reviews = [
            {
                "user_id": 2,
                "user_name": "Revanth",
                "user_email": "revanth@example.com",
                "movie_id": 1,
                "movie_title": "Interstellar",
                "rating_value": 9.5,
                "review_text": "Impressive visuals and an emotional story.",
                "rating_date": date(2026, 11, 4),
            }
        ]

        @contextmanager
        def fake_admin_cursor(commit=False):
            yield FakeCursor(fetchall_results=[fake_reviews])

        with patch("app.routers.admin.get_db_cursor", fake_admin_cursor):
            result = admin_router.admin_list_reviews()
            self.assertEqual(len(result), 1)
            self.assertEqual(result[0]["movie_title"], "Interstellar")
            self.assertEqual(result[0]["rating_value"], 9.5)

    def test_admin_sync_movie_relations_creates_new_actor_by_name(self):
        payload = MoviePayload(
            title="Oppenheimer",
            release_year=2023,
            runtime=180,
            genre_ids=[1],
            cast=[
                CastAssignment(
                    actor_name="Cillian Murphy",
                    date_of_birth=date(1976, 5, 25),
                    playing="J. Robert Oppenheimer",
                ),
                CastAssignment(actor_name="Emily Blunt", playing="Kitty Oppenheimer"),
            ],
        )
        # First actor not found -> inserted as actor_id 41; second actor already exists as actor_id 9
        fake_cur = FakeCursor(
            fetchone_results=[
                None,
                {"actor_id": 41},
                {"actor_id": 9},
            ]
        )
        admin_router._sync_movie_relations(fake_cur, movie_id=50, payload=payload)

        actor_inserts = [q for q in fake_cur.executed if "INSERT INTO actor" in q[0]]
        self.assertEqual(len(actor_inserts), 1)
        self.assertEqual(actor_inserts[0][1], ("Cillian Murphy", date(1976, 5, 25)))

        cast_inserts = [q for q in fake_cur.executed if "INSERT INTO movie_actor" in q[0]]
        self.assertEqual(
            [q[1] for q in cast_inserts],
            [
                (50, 41, "J. Robert Oppenheimer"),
                (50, 9, "Kitty Oppenheimer"),
            ],
        )

    def test_recommendations_formatter_with_mocked_sql(self):
        fake_top_genres = [{"genre_id": 1, "genre_name": "Sci-Fi", "affinity_score": 12.0}]
        fake_top_actors = [{"actor_id": 19, "name": "Jessica Chastain", "affinity_score": 4.5}]
        fake_excluded = {"excluded_count": 5}
        fake_recs = [
            {
                "movie_id": 4,
                "title": "The Martian",
                "release_year": 2015,
                "runtime": 144,
                "description": "A stranded astronaut works to survive on Mars.",
                "average_rating": 8.0,
                "total_ratings": 1,
                "in_planned_watchlist": False,
                "genre_score": 12.0,
                "actor_score": 4.5,
                "matched_genres": ["Sci-Fi"],
                "matched_actors": ["Jessica Chastain"],
                "recommendation_score": 35.55,
                "genres": [{"genre_id": 1, "genre_name": "Sci-Fi"}],
            }
        ]

        @contextmanager
        def fake_rec_cursor(commit=False):
            yield FakeCursor(
                fetchone_results=[fake_excluded],
                fetchall_results=[fake_top_genres, fake_top_actors, fake_recs],
            )

        with patch("app.routers.recommendations.get_db_cursor", fake_rec_cursor):
            res = rec_router.get_recommendations(limit=10, current_user={"user_id": 2, "role": "user"})
            self.assertEqual(res["strategy"], "personalized")
            self.assertEqual(res["excluded_watched_or_rated_count"], 5)
            self.assertEqual(len(res["recommendations"]), 1)
            self.assertEqual(res["recommendations"][0]["title"], "The Martian")
            self.assertTrue(any("Sci-Fi" in r for r in res["recommendations"][0]["reasons"]))
            self.assertTrue(any("Jessica Chastain" in r for r in res["recommendations"][0]["reasons"]))


class TestLivePostgresIntegration(unittest.TestCase):
    """Runs against a real PostgreSQL instance when RUN_LIVE_DB_TESTS=1."""

    @unittest.skipUnless(os.getenv("RUN_LIVE_DB_TESTS") == "1", "Set RUN_LIVE_DB_TESTS=1 to run live DB tests.")
    def test_end_to_end_crud_with_postgres(self):
        from fastapi.testclient import TestClient

        client = TestClient(app)

        health = client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

        scifi = client.get("/api/movies", params={"genre_name": "Sci-Fi"})
        self.assertEqual(scifi.status_code, 200)
        self.assertGreaterEqual(len(scifi.json()), 6)

        login = client.post(
            "/api/auth/login",
            json={"email": "revanth@example.com", "password": "User123!"},
        )
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        recs = client.get("/api/recommendations", headers=headers)
        self.assertEqual(recs.status_code, 200)
        self.assertEqual(recs.json()["strategy"], "personalized")

        ins = client.post(
            "/api/watchlists/1/movies",
            json={"movie_id": 3, "status": "planned"},
            headers=headers,
        )
        self.assertEqual(ins.status_code, 201)

        upd = client.put(
            "/api/watchlists/1/movies/3",
            json={"status": "watched"},
            headers=headers,
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["status"], "watched")

        rem = client.delete("/api/watchlists/1/movies/3", headers=headers)
        self.assertEqual(rem.status_code, 200)


if __name__ == "__main__":
    unittest.main()
