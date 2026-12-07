"""Watchlist and watchlist_movie CRUD endpoints."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status

from app.db import get_db_cursor
from app.dependencies import get_current_user
from app.schemas import (
    WatchlistMovieAddRequest,
    WatchlistMovieStatusUpdate,
    WatchlistPayload,
)

router = APIRouter(prefix="/api/watchlists", tags=["Watchlists"])


def _assert_watchlist_owner(cur, watchlist_id: int, user_id: int) -> dict[str, Any]:
    cur.execute(
        "SELECT watchlist_id, name, created_date, user_id FROM watchlist WHERE watchlist_id = %s",
        (watchlist_id,),
    )
    wl = cur.fetchone()
    if not wl:
        raise HTTPException(status_code=404, detail="Watchlist not found.")
    if wl["user_id"] != user_id:
        raise HTTPException(status_code=403, detail="You can only modify your own watchlists.")
    return dict(wl)


@router.get("")
def list_my_watchlists(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    user_id = current_user["user_id"]
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT watchlist_id, name, created_date, user_id
            FROM watchlist
            WHERE user_id = %s
            ORDER BY watchlist_id ASC
            """,
            (user_id,),
        )
        watchlists = [dict(r) for r in cur.fetchall()]

        if not watchlists:
            return []

        wl_ids = [w["watchlist_id"] for w in watchlists]
        cur.execute(
            """
            SELECT
                wm.watchlist_id,
                wm.movie_id,
                wm.date_added,
                wm.status,
                m.title,
                m.release_year,
                m.runtime,
                ROUND(AVG(r.rating_value), 1) AS average_rating,
                COALESCE(
                    (
                        SELECT JSON_AGG(g.genre_name ORDER BY g.genre_name)
                        FROM movie_genre mg
                        JOIN genre g ON g.genre_id = mg.genre_id
                        WHERE mg.movie_id = m.movie_id
                    ),
                    '[]'::json
                ) AS genres
            FROM watchlist_movie wm
            JOIN movie m ON m.movie_id = wm.movie_id
            LEFT JOIN rating r ON r.movie_id = m.movie_id
            WHERE wm.watchlist_id = ANY(%s)
            GROUP BY wm.watchlist_id, wm.movie_id, wm.date_added, wm.status,
                     m.movie_id, m.title, m.release_year, m.runtime
            ORDER BY wm.date_added DESC, m.title ASC
            """,
            (wl_ids,),
        )
        items_by_wl: dict[int, list[dict[str, Any]]] = {wid: [] for wid in wl_ids}
        for row in cur.fetchall():
            items_by_wl[row["watchlist_id"]].append(
                {
                    "watchlist_id": row["watchlist_id"],
                    "movie_id": row["movie_id"],
                    "title": row["title"],
                    "release_year": row["release_year"],
                    "runtime": row["runtime"],
                    "average_rating": float(row["average_rating"])
                    if row["average_rating"] is not None
                    else None,
                    "genres": row["genres"] or [],
                    "date_added": row["date_added"].isoformat() if row["date_added"] else None,
                    "status": row["status"],
                }
            )

    result = []
    for w in watchlists:
        movies = items_by_wl.get(w["watchlist_id"], [])
        result.append(
            {
                "watchlist_id": w["watchlist_id"],
                "name": w["name"],
                "created_date": w["created_date"].isoformat() if w["created_date"] else None,
                "user_id": w["user_id"],
                "total_movies": len(movies),
                "watched_count": sum(1 for m in movies if m["status"] == "watched"),
                "planned_count": sum(1 for m in movies if m["status"] == "planned"),
                "movies": movies,
            }
        )
    return result


@router.post("", status_code=status.HTTP_201_CREATED)
def create_watchlist(
    payload: WatchlistPayload,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO watchlist (name, user_id)
            VALUES (%s, %s)
            RETURNING watchlist_id, name, created_date, user_id
            """,
            (payload.name, current_user["user_id"]),
        )
        wl = dict(cur.fetchone())

    return {
        "watchlist_id": wl["watchlist_id"],
        "name": wl["name"],
        "created_date": wl["created_date"].isoformat() if wl["created_date"] else None,
        "user_id": wl["user_id"],
        "total_movies": 0,
        "watched_count": 0,
        "planned_count": 0,
        "movies": [],
    }


@router.put("/{watchlist_id}")
def rename_watchlist(
    watchlist_id: int,
    payload: WatchlistPayload,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        _assert_watchlist_owner(cur, watchlist_id, current_user["user_id"])
        cur.execute(
            """
            UPDATE watchlist
            SET name = %s
            WHERE watchlist_id = %s
            RETURNING watchlist_id, name, created_date, user_id
            """,
            (payload.name, watchlist_id),
        )
        wl = dict(cur.fetchone())

    return {
        "watchlist_id": wl["watchlist_id"],
        "name": wl["name"],
        "created_date": wl["created_date"].isoformat() if wl["created_date"] else None,
        "user_id": wl["user_id"],
    }


@router.delete("/{watchlist_id}")
def delete_watchlist(
    watchlist_id: int,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        _assert_watchlist_owner(cur, watchlist_id, current_user["user_id"])
        cur.execute(
            "DELETE FROM watchlist WHERE watchlist_id = %s RETURNING watchlist_id, name",
            (watchlist_id,),
        )
        deleted = dict(cur.fetchone())
    return {"message": f"Watchlist '{deleted['name']}' deleted.", "watchlist_id": deleted["watchlist_id"]}


@router.post("/{watchlist_id}/movies", status_code=status.HTTP_201_CREATED)
def add_movie_to_watchlist(
    watchlist_id: int,
    payload: WatchlistMovieAddRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """INSERT into watchlist_movie (matches Phase 2 CREATE/INSERT operation)."""
    with get_db_cursor(commit=True) as cur:
        _assert_watchlist_owner(cur, watchlist_id, current_user["user_id"])
        cur.execute("SELECT movie_id, title FROM movie WHERE movie_id = %s", (payload.movie_id,))
        movie = cur.fetchone()
        if not movie:
            raise HTTPException(status_code=404, detail="Movie not found.")

        cur.execute(
            """
            INSERT INTO watchlist_movie (watchlist_id, movie_id, status)
            VALUES (%s, %s, %s)
            RETURNING watchlist_id, movie_id, date_added, status
            """,
            (watchlist_id, payload.movie_id, payload.status),
        )
        entry = dict(cur.fetchone())

    return {
        "watchlist_id": entry["watchlist_id"],
        "movie_id": entry["movie_id"],
        "movie_title": movie["title"],
        "date_added": entry["date_added"].isoformat() if entry["date_added"] else None,
        "status": entry["status"],
    }


@router.put("/{watchlist_id}/movies/{movie_id}")
def update_watchlist_movie_status(
    watchlist_id: int,
    movie_id: int,
    payload: WatchlistMovieStatusUpdate,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """UPDATE status in watchlist_movie (matches Phase 2 UPDATE operation)."""
    with get_db_cursor(commit=True) as cur:
        _assert_watchlist_owner(cur, watchlist_id, current_user["user_id"])
        cur.execute(
            """
            UPDATE watchlist_movie
            SET status = %s
            WHERE watchlist_id = %s AND movie_id = %s
            RETURNING watchlist_id, movie_id, date_added, status
            """,
            (payload.status, watchlist_id, movie_id),
        )
        entry = cur.fetchone()
        if not entry:
            raise HTTPException(status_code=404, detail="Movie is not in this watchlist.")

    return {
        "watchlist_id": entry["watchlist_id"],
        "movie_id": entry["movie_id"],
        "date_added": entry["date_added"].isoformat() if entry["date_added"] else None,
        "status": entry["status"],
    }


@router.delete("/{watchlist_id}/movies/{movie_id}")
def remove_movie_from_watchlist(
    watchlist_id: int,
    movie_id: int,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """DELETE from watchlist_movie (matches Phase 2 DELETE operation)."""
    with get_db_cursor(commit=True) as cur:
        _assert_watchlist_owner(cur, watchlist_id, current_user["user_id"])
        cur.execute(
            """
            DELETE FROM watchlist_movie
            WHERE watchlist_id = %s AND movie_id = %s
            RETURNING watchlist_id, movie_id, date_added, status
            """,
            (watchlist_id, movie_id),
        )
        deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="Movie is not in this watchlist.")

    return {
        "message": "Movie removed from watchlist.",
        "watchlist_id": deleted["watchlist_id"],
        "movie_id": deleted["movie_id"],
        "status": deleted["status"],
    }
