"""Movie browsing, search, filtering, leaderboard, and detail endpoints."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query

from app.db import get_db_cursor
from app.dependencies import get_optional_user

router = APIRouter(prefix="/api/movies", tags=["Movies"])


def _format_movie_summary(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "movie_id": row["movie_id"],
        "title": row["title"],
        "release_year": row["release_year"],
        "runtime": row["runtime"],
        "description": row["description"],
        "managed_by": row["managed_by"],
        "average_rating": float(row["average_rating"]) if row["average_rating"] is not None else None,
        "total_ratings": int(row["total_ratings"]),
        "genres": row["genres"] or [],
    }


@router.get("/stats")
def get_catalog_stats() -> dict[str, Any]:
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM movie) AS total_movies,
                (SELECT COUNT(*) FROM genre) AS total_genres,
                (SELECT COUNT(*) FROM actor) AS total_actors,
                (SELECT COUNT(*) FROM rating) AS total_ratings,
                (SELECT COUNT(*) FROM app_user) AS total_users,
                (SELECT COUNT(*) FROM watchlist) AS total_watchlists
            """
        )
        row = dict(cur.fetchone())
    return {k: int(v) for k, v in row.items()}


@router.get("/top-rated")
def get_top_rated_movies(
    limit: int = Query(default=5, ge=1, le=20),
) -> list[dict[str, Any]]:
    """Return top-rated movies (directly extends Phase 2 SELECT 2 query)."""
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                m.movie_id,
                m.title,
                m.release_year,
                m.runtime,
                m.description,
                m.managed_by,
                ROUND(AVG(r.rating_value), 1) AS average_rating,
                COUNT(r.rating_value) AS total_ratings,
                COALESCE(
                    (
                        SELECT JSON_AGG(
                            JSON_BUILD_OBJECT('genre_id', g.genre_id, 'genre_name', g.genre_name)
                            ORDER BY g.genre_name
                        )
                        FROM movie_genre mg
                        JOIN genre g ON g.genre_id = mg.genre_id
                        WHERE mg.movie_id = m.movie_id
                    ),
                    '[]'::json
                ) AS genres
            FROM movie m
            JOIN rating r ON m.movie_id = r.movie_id
            GROUP BY m.movie_id
            ORDER BY average_rating DESC, total_ratings DESC, m.title ASC
            LIMIT %s
            """,
            (limit,),
        )
        rows = cur.fetchall()
    return [_format_movie_summary(dict(r)) for r in rows]


@router.get("")
def list_movies(
    q: str | None = Query(default=None, description="Search title, description, or actor name"),
    genre_id: int | None = Query(default=None, ge=1),
    genre_name: str | None = Query(default=None),
    actor_id: int | None = Query(default=None, ge=1),
    min_year: int | None = Query(default=None, ge=1888, le=2100),
    max_year: int | None = Query(default=None, ge=1888, le=2100),
    min_rating: float | None = Query(default=None, ge=1.0, le=10.0),
    sort: str = Query(
        default="rating_desc",
        pattern="^(rating_desc|popular|year_desc|year_asc|title_asc)$",
    ),
) -> list[dict[str, Any]]:
    conditions: list[str] = []
    params: list[Any] = []

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        conditions.append(
            """
            (
                m.title ILIKE %s
                OR COALESCE(m.description, '') ILIKE %s
                OR EXISTS (
                    SELECT 1
                    FROM movie_actor ma
                    JOIN actor a ON a.actor_id = ma.actor_id
                    WHERE ma.movie_id = m.movie_id
                      AND (a.name ILIKE %s OR COALESCE(ma.playing, '') ILIKE %s)
                )
            )
            """
        )
        params.extend([pattern, pattern, pattern, pattern])

    if genre_id is not None:
        conditions.append(
            "EXISTS (SELECT 1 FROM movie_genre mg WHERE mg.movie_id = m.movie_id AND mg.genre_id = %s)"
        )
        params.append(genre_id)

    if genre_name and genre_name.strip():
        conditions.append(
            """
            EXISTS (
                SELECT 1
                FROM movie_genre mg
                JOIN genre g ON g.genre_id = mg.genre_id
                WHERE mg.movie_id = m.movie_id AND LOWER(g.genre_name) = LOWER(%s)
            )
            """
        )
        params.append(genre_name.strip())

    if actor_id is not None:
        conditions.append(
            "EXISTS (SELECT 1 FROM movie_actor ma WHERE ma.movie_id = m.movie_id AND ma.actor_id = %s)"
        )
        params.append(actor_id)

    if min_year is not None:
        conditions.append("m.release_year >= %s")
        params.append(min_year)

    if max_year is not None:
        conditions.append("m.release_year <= %s")
        params.append(max_year)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    having_clause = ""
    if min_rating is not None:
        having_clause = "HAVING COALESCE(ROUND(AVG(r.rating_value), 1), 0) >= %s"
        params.append(min_rating)

    order_map = {
        "rating_desc": "average_rating DESC NULLS LAST, total_ratings DESC, m.title ASC",
        "popular": "total_ratings DESC, average_rating DESC NULLS LAST, m.title ASC",
        "year_desc": "m.release_year DESC, m.title ASC",
        "year_asc": "m.release_year ASC, m.title ASC",
        "title_asc": "m.title ASC",
    }

    sql = f"""
        SELECT
            m.movie_id,
            m.title,
            m.release_year,
            m.runtime,
            m.description,
            m.managed_by,
            ROUND(AVG(r.rating_value), 1) AS average_rating,
            COUNT(r.rating_value) AS total_ratings,
            COALESCE(
                (
                    SELECT JSON_AGG(
                        JSON_BUILD_OBJECT('genre_id', g.genre_id, 'genre_name', g.genre_name)
                        ORDER BY g.genre_name
                    )
                    FROM movie_genre mg
                    JOIN genre g ON g.genre_id = mg.genre_id
                    WHERE mg.movie_id = m.movie_id
                ),
                '[]'::json
            ) AS genres
        FROM movie m
        LEFT JOIN rating r ON r.movie_id = m.movie_id
        {where_clause}
        GROUP BY m.movie_id
        {having_clause}
        ORDER BY {order_map[sort]}
    """

    with get_db_cursor() as cur:
        cur.execute(sql, tuple(params))
        rows = cur.fetchall()

    return [_format_movie_summary(dict(r)) for r in rows]


@router.get("/{movie_id}")
def get_movie_detail(
    movie_id: int,
    current_user: dict[str, Any] | None = Depends(get_optional_user),
) -> dict[str, Any]:
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                m.movie_id,
                m.title,
                m.release_year,
                m.runtime,
                m.description,
                m.managed_by,
                u.name AS managed_by_name,
                ROUND(AVG(r.rating_value), 1) AS average_rating,
                COUNT(r.rating_value) AS total_ratings
            FROM movie m
            LEFT JOIN app_user u ON u.user_id = m.managed_by
            LEFT JOIN rating r ON r.movie_id = m.movie_id
            WHERE m.movie_id = %s
            GROUP BY m.movie_id, u.name
            """,
            (movie_id,),
        )
        movie = cur.fetchone()
        if not movie:
            raise HTTPException(status_code=404, detail="Movie not found.")

        cur.execute(
            """
            SELECT g.genre_id, g.genre_name
            FROM movie_genre mg
            JOIN genre g ON g.genre_id = mg.genre_id
            WHERE mg.movie_id = %s
            ORDER BY g.genre_name
            """,
            (movie_id,),
        )
        genres = [dict(r) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT a.actor_id, a.name, a.date_of_birth, ma.playing
            FROM movie_actor ma
            JOIN actor a ON a.actor_id = ma.actor_id
            WHERE ma.movie_id = %s
            ORDER BY a.actor_id
            """,
            (movie_id,),
        )
        cast = [
            {
                "actor_id": r["actor_id"],
                "name": r["name"],
                "date_of_birth": r["date_of_birth"].isoformat() if r["date_of_birth"] else None,
                "playing": r["playing"],
            }
            for r in cur.fetchall()
        ]

        cur.execute(
            """
            SELECT
                r.user_id,
                u.name AS user_name,
                r.movie_id,
                r.rating_value,
                r.review_text,
                r.rating_date
            FROM rating r
            JOIN app_user u ON u.user_id = r.user_id
            WHERE r.movie_id = %s
            ORDER BY r.rating_date DESC, r.user_id ASC
            """,
            (movie_id,),
        )
        reviews = [
            {
                "user_id": r["user_id"],
                "user_name": r["user_name"],
                "movie_id": r["movie_id"],
                "rating_value": float(r["rating_value"]),
                "review_text": r["review_text"],
                "rating_date": r["rating_date"].isoformat() if r["rating_date"] else None,
            }
            for r in cur.fetchall()
        ]

        user_rating = None
        user_watchlists = []
        if current_user:
            user_id = current_user["user_id"]
            user_rating = next((rev for rev in reviews if rev["user_id"] == user_id), None)
            cur.execute(
                """
                SELECT
                    w.watchlist_id,
                    w.name,
                    wm.status,
                    wm.date_added
                FROM watchlist w
                LEFT JOIN watchlist_movie wm
                  ON wm.watchlist_id = w.watchlist_id AND wm.movie_id = %s
                WHERE w.user_id = %s
                ORDER BY w.watchlist_id ASC
                """,
                (movie_id, user_id),
            )
            user_watchlists = [
                {
                    "watchlist_id": r["watchlist_id"],
                    "name": r["name"],
                    "in_watchlist": r["status"] is not None,
                    "status": r["status"],
                    "date_added": r["date_added"].isoformat() if r["date_added"] else None,
                }
                for r in cur.fetchall()
            ]

    m = dict(movie)
    return {
        "movie_id": m["movie_id"],
        "title": m["title"],
        "release_year": m["release_year"],
        "runtime": m["runtime"],
        "description": m["description"],
        "managed_by": m["managed_by"],
        "managed_by_name": m["managed_by_name"],
        "average_rating": float(m["average_rating"]) if m["average_rating"] is not None else None,
        "total_ratings": int(m["total_ratings"]),
        "genres": genres,
        "cast": cast,
        "reviews": reviews,
        "user_rating": user_rating,
        "user_watchlists": user_watchlists,
    }
