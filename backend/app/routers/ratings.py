"""User movie rating and review endpoints."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException

from app.db import get_db_cursor
from app.dependencies import get_current_user
from app.schemas import RatingUpsertRequest

router = APIRouter(tags=["Ratings & Reviews"])


@router.get("/api/ratings/me")
def get_my_ratings(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                r.user_id,
                r.movie_id,
                m.title AS movie_title,
                m.release_year,
                r.rating_value,
                r.review_text,
                r.rating_date
            FROM rating r
            JOIN movie m ON m.movie_id = r.movie_id
            WHERE r.user_id = %s
            ORDER BY r.rating_date DESC, m.title ASC
            """,
            (current_user["user_id"],),
        )
        rows = cur.fetchall()

    return [
        {
            "user_id": r["user_id"],
            "movie_id": r["movie_id"],
            "movie_title": r["movie_title"],
            "release_year": r["release_year"],
            "rating_value": float(r["rating_value"]),
            "review_text": r["review_text"],
            "rating_date": r["rating_date"].isoformat() if r["rating_date"] else None,
        }
        for r in rows
    ]


@router.put("/api/movies/{movie_id}/rating")
def upsert_movie_rating(
    movie_id: int,
    payload: RatingUpsertRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Create or update the authenticated user's rating/review for a movie."""
    user_id = current_user["user_id"]
    with get_db_cursor(commit=True) as cur:
        cur.execute("SELECT movie_id FROM movie WHERE movie_id = %s", (movie_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Movie not found.")

        cur.execute(
            """
            INSERT INTO rating (user_id, movie_id, rating_value, review_text, rating_date)
            VALUES (%s, %s, %s, %s, CURRENT_DATE)
            ON CONFLICT (user_id, movie_id)
            DO UPDATE SET
                rating_value = EXCLUDED.rating_value,
                review_text = EXCLUDED.review_text,
                rating_date = CURRENT_DATE
            RETURNING user_id, movie_id, rating_value, review_text, rating_date
            """,
            (user_id, movie_id, payload.rating_value, payload.review_text),
        )
        row = dict(cur.fetchone())

    return {
        "user_id": row["user_id"],
        "user_name": current_user["name"],
        "movie_id": row["movie_id"],
        "rating_value": float(row["rating_value"]),
        "review_text": row["review_text"],
        "rating_date": row["rating_date"].isoformat() if row["rating_date"] else None,
    }


@router.delete("/api/movies/{movie_id}/rating")
def delete_my_rating(
    movie_id: int,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            DELETE FROM rating
            WHERE user_id = %s AND movie_id = %s
            RETURNING user_id, movie_id
            """,
            (current_user["user_id"], movie_id),
        )
        deleted = cur.fetchone()
        if not deleted:
            raise HTTPException(status_code=404, detail="You have not rated this movie.")

    return {"message": "Your rating and review were deleted.", "movie_id": movie_id}
