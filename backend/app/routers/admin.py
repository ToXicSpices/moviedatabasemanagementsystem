"""Administrator-only CRUD and moderation endpoints (role='admin')."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status

from app.db import get_db_cursor
from app.dependencies import require_admin
from app.schemas import (
    ActorPayload,
    AdminUserCreateRequest,
    AdminUserUpdateRequest,
    GenrePayload,
    MoviePayload,
)
from app.security import hash_password

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin Operations"],
    dependencies=[Depends(require_admin)],
)


# ---------------------------------------------------------------------------
# Movies CRUD
# ---------------------------------------------------------------------------

def _sync_movie_relations(cur, movie_id: int, payload: MoviePayload) -> None:
    cur.execute("DELETE FROM movie_genre WHERE movie_id = %s", (movie_id,))
    for genre_id in sorted(set(payload.genre_ids)):
        cur.execute(
            "INSERT INTO movie_genre (movie_id, genre_id) VALUES (%s, %s)",
            (movie_id, genre_id),
        )

    cur.execute("DELETE FROM movie_actor WHERE movie_id = %s", (movie_id,))
    seen_actors: set[int] = set()
    for assignment in payload.cast:
        actor_id = assignment.actor_id
        if actor_id is None:
            cur.execute(
                "SELECT actor_id FROM actor WHERE LOWER(name) = LOWER(%s) ORDER BY actor_id ASC LIMIT 1",
                (assignment.actor_name,),
            )
            existing_actor = cur.fetchone()
            if existing_actor:
                actor_id = existing_actor["actor_id"]
            else:
                cur.execute(
                    """
                    INSERT INTO actor (name, date_of_birth)
                    VALUES (%s, %s)
                    RETURNING actor_id
                    """,
                    (assignment.actor_name, assignment.date_of_birth),
                )
                actor_id = cur.fetchone()["actor_id"]

        if actor_id in seen_actors:
            continue
        seen_actors.add(actor_id)
        cur.execute(
            "INSERT INTO movie_actor (movie_id, actor_id, playing) VALUES (%s, %s, %s)",
            (movie_id, actor_id, assignment.playing),
        )


@router.post("/movies", status_code=status.HTTP_201_CREATED)
def admin_create_movie(
    payload: MoviePayload,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO movie (title, release_year, runtime, description, managed_by)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING movie_id, title, release_year, runtime, description, managed_by
            """,
            (
                payload.title,
                payload.release_year,
                payload.runtime,
                payload.description,
                admin_user["user_id"],
            ),
        )
        movie = dict(cur.fetchone())
        _sync_movie_relations(cur, movie["movie_id"], payload)

    return movie


@router.put("/movies/{movie_id}")
def admin_update_movie(
    movie_id: int,
    payload: MoviePayload,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE movie
            SET title = %s,
                release_year = %s,
                runtime = %s,
                description = %s,
                managed_by = %s
            WHERE movie_id = %s
            RETURNING movie_id, title, release_year, runtime, description, managed_by
            """,
            (
                payload.title,
                payload.release_year,
                payload.runtime,
                payload.description,
                admin_user["user_id"],
                movie_id,
            ),
        )
        movie = cur.fetchone()
        if not movie:
            raise HTTPException(status_code=404, detail="Movie not found.")

        _sync_movie_relations(cur, movie_id, payload)

    return dict(movie)


@router.delete("/movies/{movie_id}")
def admin_delete_movie(movie_id: int) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM movie WHERE movie_id = %s RETURNING movie_id, title",
            (movie_id,),
        )
        deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="Movie not found.")
    return {"message": f"Movie '{deleted['title']}' deleted.", "movie_id": deleted["movie_id"]}


# ---------------------------------------------------------------------------
# Genres CRUD
# ---------------------------------------------------------------------------

@router.post("/genres", status_code=status.HTTP_201_CREATED)
def admin_create_genre(payload: GenrePayload) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "INSERT INTO genre (genre_name) VALUES (%s) RETURNING genre_id, genre_name",
            (payload.genre_name,),
        )
        return dict(cur.fetchone())


@router.put("/genres/{genre_id}")
def admin_update_genre(genre_id: int, payload: GenrePayload) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE genre
            SET genre_name = %s
            WHERE genre_id = %s
            RETURNING genre_id, genre_name
            """,
            (payload.genre_name, genre_id),
        )
        updated = cur.fetchone()
        if not updated:
            raise HTTPException(status_code=404, detail="Genre not found.")
        return dict(updated)


@router.delete("/genres/{genre_id}")
def admin_delete_genre(genre_id: int) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM genre WHERE genre_id = %s RETURNING genre_id, genre_name",
            (genre_id,),
        )
        deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="Genre not found.")
    return {"message": f"Genre '{deleted['genre_name']}' deleted.", "genre_id": deleted["genre_id"]}


# ---------------------------------------------------------------------------
# Actors CRUD
# ---------------------------------------------------------------------------

@router.post("/actors", status_code=status.HTTP_201_CREATED)
def admin_create_actor(payload: ActorPayload) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO actor (name, date_of_birth)
            VALUES (%s, %s)
            RETURNING actor_id, name, date_of_birth
            """,
            (payload.name, payload.date_of_birth),
        )
        actor = dict(cur.fetchone())
    return {
        "actor_id": actor["actor_id"],
        "name": actor["name"],
        "date_of_birth": actor["date_of_birth"].isoformat() if actor["date_of_birth"] else None,
    }


@router.put("/actors/{actor_id}")
def admin_update_actor(actor_id: int, payload: ActorPayload) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE actor
            SET name = %s, date_of_birth = %s
            WHERE actor_id = %s
            RETURNING actor_id, name, date_of_birth
            """,
            (payload.name, payload.date_of_birth, actor_id),
        )
        actor = cur.fetchone()
        if not actor:
            raise HTTPException(status_code=404, detail="Actor not found.")
    return {
        "actor_id": actor["actor_id"],
        "name": actor["name"],
        "date_of_birth": actor["date_of_birth"].isoformat() if actor["date_of_birth"] else None,
    }


@router.delete("/actors/{actor_id}")
def admin_delete_actor(actor_id: int) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM actor WHERE actor_id = %s RETURNING actor_id, name",
            (actor_id,),
        )
        deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="Actor not found.")
    return {"message": f"Actor '{deleted['name']}' deleted.", "actor_id": deleted["actor_id"]}


# ---------------------------------------------------------------------------
# Review Moderation (Delete ONLY — Phase 1: admins can delete user reviews, not edit them)
# ---------------------------------------------------------------------------

@router.get("/reviews")
def admin_list_reviews() -> list[dict[str, Any]]:
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                r.user_id,
                u.name AS user_name,
                u.email AS user_email,
                r.movie_id,
                m.title AS movie_title,
                r.rating_value,
                r.review_text,
                r.rating_date
            FROM rating r
            JOIN app_user u ON u.user_id = r.user_id
            JOIN movie m ON m.movie_id = r.movie_id
            ORDER BY r.rating_date DESC, m.title ASC, u.name ASC
            """
        )
        rows = cur.fetchall()
    return [
        {
            "user_id": r["user_id"],
            "user_name": r["user_name"],
            "user_email": r["user_email"],
            "movie_id": r["movie_id"],
            "movie_title": r["movie_title"],
            "rating_value": float(r["rating_value"]),
            "review_text": r["review_text"],
            "rating_date": r["rating_date"].isoformat() if r["rating_date"] else None,
        }
        for r in rows
    ]


@router.delete("/reviews/{user_id}/{movie_id}")
def admin_delete_review(user_id: int, movie_id: int) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            DELETE FROM rating
            WHERE user_id = %s AND movie_id = %s
            RETURNING user_id, movie_id
            """,
            (user_id, movie_id),
        )
        deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="Review not found.")
    return {"message": "User review deleted.", "user_id": user_id, "movie_id": movie_id}


# ---------------------------------------------------------------------------
# User Account Management CRUD
# ---------------------------------------------------------------------------

@router.get("/users")
def admin_list_users() -> list[dict[str, Any]]:
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                u.user_id,
                u.name,
                u.email,
                u.date_joined,
                u.role,
                (SELECT COUNT(*) FROM watchlist w WHERE w.user_id = u.user_id) AS watchlist_count,
                (SELECT COUNT(*) FROM rating r WHERE r.user_id = u.user_id) AS rating_count
            FROM app_user u
            ORDER BY u.user_id ASC
            """
        )
        rows = cur.fetchall()
    return [
        {
            "user_id": r["user_id"],
            "name": r["name"],
            "email": r["email"],
            "date_joined": r["date_joined"].isoformat() if r["date_joined"] else None,
            "role": r["role"],
            "watchlist_count": int(r["watchlist_count"]),
            "rating_count": int(r["rating_count"]),
        }
        for r in rows
    ]


@router.post("/users", status_code=status.HTTP_201_CREATED)
def admin_create_user(payload: AdminUserCreateRequest) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO app_user (name, email, password_hash, role)
            VALUES (%s, %s, %s, %s)
            RETURNING user_id, name, email, date_joined, role
            """,
            (payload.name, payload.email, hash_password(payload.password), payload.role),
        )
        user = dict(cur.fetchone())
    return {
        "user_id": user["user_id"],
        "name": user["name"],
        "email": user["email"],
        "date_joined": user["date_joined"].isoformat() if user["date_joined"] else None,
        "role": user["role"],
    }


@router.put("/users/{user_id}")
def admin_update_user(
    user_id: int,
    payload: AdminUserUpdateRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    if user_id == admin_user["user_id"] and payload.role != "admin":
        raise HTTPException(
            status_code=400,
            detail="You cannot revoke your own administrator privileges.",
        )

    with get_db_cursor(commit=True) as cur:
        if payload.new_password:
            cur.execute(
                """
                UPDATE app_user
                SET name = %s, email = %s, role = %s, password_hash = %s
                WHERE user_id = %s
                RETURNING user_id, name, email, date_joined, role
                """,
                (
                    payload.name,
                    payload.email,
                    payload.role,
                    hash_password(payload.new_password),
                    user_id,
                ),
            )
        else:
            cur.execute(
                """
                UPDATE app_user
                SET name = %s, email = %s, role = %s
                WHERE user_id = %s
                RETURNING user_id, name, email, date_joined, role
                """,
                (payload.name, payload.email, payload.role, user_id),
            )
        user = cur.fetchone()
        if not user:
            raise HTTPException(status_code=404, detail="User not found.")

    return {
        "user_id": user["user_id"],
        "name": user["name"],
        "email": user["email"],
        "date_joined": user["date_joined"].isoformat() if user["date_joined"] else None,
        "role": user["role"],
    }


@router.delete("/users/{user_id}")
def admin_delete_user(
    user_id: int,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    if user_id == admin_user["user_id"]:
        raise HTTPException(status_code=400, detail="You cannot delete your own active admin account.")

    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM app_user WHERE user_id = %s RETURNING user_id, email",
            (user_id,),
        )
        deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="User not found.")

    return {"message": f"User '{deleted['email']}' deleted.", "user_id": deleted["user_id"]}
