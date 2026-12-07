"""Public catalog endpoints for genres and actors."""

from typing import Any
from fastapi import APIRouter, HTTPException, Query

from app.db import get_db_cursor

router = APIRouter(prefix="/api", tags=["Catalog"])


@router.get("/genres")
def list_genres() -> list[dict[str, Any]]:
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                g.genre_id,
                g.genre_name,
                COUNT(mg.movie_id) AS movie_count
            FROM genre g
            LEFT JOIN movie_genre mg ON mg.genre_id = g.genre_id
            GROUP BY g.genre_id, g.genre_name
            ORDER BY g.genre_name ASC
            """
        )
        rows = cur.fetchall()
    return [
        {
            "genre_id": r["genre_id"],
            "genre_name": r["genre_name"],
            "movie_count": int(r["movie_count"]),
        }
        for r in rows
    ]


@router.get("/actors")
def list_actors(q: str | None = Query(default=None)) -> list[dict[str, Any]]:
    params: tuple[Any, ...] = ()
    where_clause = ""
    if q and q.strip():
        where_clause = "WHERE a.name ILIKE %s"
        params = (f"%{q.strip()}%",)

    with get_db_cursor() as cur:
        cur.execute(
            f"""
            SELECT
                a.actor_id,
                a.name,
                a.date_of_birth,
                COUNT(ma.movie_id) AS movie_count
            FROM actor a
            LEFT JOIN movie_actor ma ON ma.actor_id = a.actor_id
            {where_clause}
            GROUP BY a.actor_id, a.name, a.date_of_birth
            ORDER BY a.name ASC
            """,
            params,
        )
        rows = cur.fetchall()

    return [
        {
            "actor_id": r["actor_id"],
            "name": r["name"],
            "date_of_birth": r["date_of_birth"].isoformat() if r["date_of_birth"] else None,
            "movie_count": int(r["movie_count"]),
        }
        for r in rows
    ]


@router.get("/actors/{actor_id}")
def get_actor_detail(actor_id: int) -> dict[str, Any]:
    with get_db_cursor() as cur:
        cur.execute(
            "SELECT actor_id, name, date_of_birth FROM actor WHERE actor_id = %s",
            (actor_id,),
        )
        actor = cur.fetchone()
        if not actor:
            raise HTTPException(status_code=404, detail="Actor not found.")

        cur.execute(
            """
            SELECT
                m.movie_id,
                m.title,
                m.release_year,
                m.runtime,
                ma.playing,
                ROUND(AVG(r.rating_value), 1) AS average_rating
            FROM movie_actor ma
            JOIN movie m ON m.movie_id = ma.movie_id
            LEFT JOIN rating r ON r.movie_id = m.movie_id
            WHERE ma.actor_id = %s
            GROUP BY m.movie_id, m.title, m.release_year, m.runtime, ma.playing
            ORDER BY m.release_year DESC, m.title ASC
            """,
            (actor_id,),
        )
        filmography = [
            {
                "movie_id": r["movie_id"],
                "title": r["title"],
                "release_year": r["release_year"],
                "runtime": r["runtime"],
                "playing": r["playing"],
                "average_rating": float(r["average_rating"])
                if r["average_rating"] is not None
                else None,
            }
            for r in cur.fetchall()
        ]

    return {
        "actor_id": actor["actor_id"],
        "name": actor["name"],
        "date_of_birth": actor["date_of_birth"].isoformat() if actor["date_of_birth"] else None,
        "filmography": filmography,
    }
