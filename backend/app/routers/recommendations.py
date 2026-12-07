"""Database-driven personalized movie recommendation engine (Phase 1 & 2 SQL)."""

from typing import Any
from fastapi import APIRouter, Depends, Query

from app.db import get_db_cursor
from app.dependencies import get_current_user

router = APIRouter(prefix="/api/recommendations", tags=["Recommendations"])


@router.get("")
def get_recommendations(
    limit: int = Query(default=10, ge=1, le=25),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Generate database-driven movie recommendations based on the user's ratings,
    watched movies, and watchlists, matching genres and actors while excluding
    movies the user has already watched or rated.
    """
    user_id = current_user["user_id"]

    with get_db_cursor() as cur:
        # 1. Inspect user's taste profile (top genres & top actors) and excluded count
        cur.execute(
            """
            WITH user_signals AS (
                SELECT movie_id, GREATEST(rating_value - 5.0, 0.5)::numeric AS weight
                FROM rating
                WHERE user_id = %s
                UNION ALL
                SELECT wm.movie_id,
                       CASE WHEN wm.status = 'watched' THEN 2.5 ELSE 1.5 END::numeric AS weight
                FROM watchlist_movie wm
                JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                WHERE w.user_id = %s
            )
            SELECT g.genre_id, g.genre_name, ROUND(SUM(us.weight), 1) AS affinity_score
            FROM user_signals us
            JOIN movie_genre mg ON mg.movie_id = us.movie_id
            JOIN genre g ON g.genre_id = mg.genre_id
            GROUP BY g.genre_id, g.genre_name
            ORDER BY affinity_score DESC, g.genre_name ASC
            LIMIT 5
            """,
            (user_id, user_id),
        )
        top_genres = [
            {
                "genre_id": r["genre_id"],
                "genre_name": r["genre_name"],
                "affinity_score": float(r["affinity_score"]),
            }
            for r in cur.fetchall()
        ]

        cur.execute(
            """
            WITH user_signals AS (
                SELECT movie_id, GREATEST(rating_value - 5.0, 0.5)::numeric AS weight
                FROM rating
                WHERE user_id = %s
                UNION ALL
                SELECT wm.movie_id,
                       CASE WHEN wm.status = 'watched' THEN 2.5 ELSE 1.5 END::numeric AS weight
                FROM watchlist_movie wm
                JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                WHERE w.user_id = %s
            )
            SELECT a.actor_id, a.name, ROUND(SUM(us.weight), 1) AS affinity_score
            FROM user_signals us
            JOIN movie_actor ma ON ma.movie_id = us.movie_id
            JOIN actor a ON a.actor_id = ma.actor_id
            GROUP BY a.actor_id, a.name
            ORDER BY affinity_score DESC, a.name ASC
            LIMIT 5
            """,
            (user_id, user_id),
        )
        top_actors = [
            {
                "actor_id": r["actor_id"],
                "name": r["name"],
                "affinity_score": float(r["affinity_score"]),
            }
            for r in cur.fetchall()
        ]

        cur.execute(
            """
            SELECT COUNT(DISTINCT movie_id) AS excluded_count
            FROM (
                SELECT movie_id FROM rating WHERE user_id = %s
                UNION
                SELECT wm.movie_id
                FROM watchlist_movie wm
                JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                WHERE w.user_id = %s AND wm.status = 'watched'
            ) seen
            """,
            (user_id, user_id),
        )
        excluded_count = int(cur.fetchone()["excluded_count"])

        # 2. Score and rank unwatched, unrated movies using SQL CTEs
        cur.execute(
            """
            WITH seen_movies AS (
                SELECT movie_id FROM rating WHERE user_id = %s
                UNION
                SELECT wm.movie_id
                FROM watchlist_movie wm
                JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                WHERE w.user_id = %s AND wm.status = 'watched'
            ),
            planned_movies AS (
                SELECT DISTINCT wm.movie_id
                FROM watchlist_movie wm
                JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                WHERE w.user_id = %s AND wm.status = 'planned'
            ),
            user_signals AS (
                SELECT movie_id, GREATEST(rating_value - 5.0, 0.5)::numeric AS weight
                FROM rating
                WHERE user_id = %s
                UNION ALL
                SELECT wm.movie_id,
                       CASE WHEN wm.status = 'watched' THEN 2.5 ELSE 1.5 END::numeric AS weight
                FROM watchlist_movie wm
                JOIN watchlist w ON w.watchlist_id = wm.watchlist_id
                WHERE w.user_id = %s
            ),
            genre_affinity AS (
                SELECT mg.genre_id, g.genre_name, SUM(us.weight) AS score
                FROM user_signals us
                JOIN movie_genre mg ON mg.movie_id = us.movie_id
                JOIN genre g ON g.genre_id = mg.genre_id
                GROUP BY mg.genre_id, g.genre_name
            ),
            actor_affinity AS (
                SELECT ma.actor_id, a.name AS actor_name, SUM(us.weight) AS score
                FROM user_signals us
                JOIN movie_actor ma ON ma.movie_id = us.movie_id
                JOIN actor a ON a.actor_id = ma.actor_id
                GROUP BY ma.actor_id, a.name
            ),
            movie_stats AS (
                SELECT
                    m.movie_id,
                    m.title,
                    m.release_year,
                    m.runtime,
                    m.description,
                    ROUND(AVG(r.rating_value), 1) AS average_rating,
                    COUNT(r.rating_value) AS total_ratings
                FROM movie m
                LEFT JOIN rating r ON r.movie_id = m.movie_id
                WHERE m.movie_id NOT IN (SELECT movie_id FROM seen_movies)
                GROUP BY m.movie_id
            ),
            movie_genre_scores AS (
                SELECT
                    mg.movie_id,
                    COALESCE(SUM(ga.score), 0) AS genre_score,
                    COALESCE(
                        ARRAY_AGG(ga.genre_name ORDER BY ga.score DESC)
                        FILTER (WHERE ga.genre_name IS NOT NULL),
                        ARRAY[]::varchar[]
                    ) AS matched_genres
                FROM movie_genre mg
                LEFT JOIN genre_affinity ga ON ga.genre_id = mg.genre_id
                GROUP BY mg.movie_id
            ),
            movie_actor_scores AS (
                SELECT
                    ma.movie_id,
                    COALESCE(SUM(aa.score), 0) AS actor_score,
                    COALESCE(
                        ARRAY_AGG(aa.actor_name ORDER BY aa.score DESC)
                        FILTER (WHERE aa.actor_name IS NOT NULL),
                        ARRAY[]::varchar[]
                    ) AS matched_actors
                FROM movie_actor ma
                LEFT JOIN actor_affinity aa ON aa.actor_id = ma.actor_id
                GROUP BY ma.movie_id
            )
            SELECT
                ms.movie_id,
                ms.title,
                ms.release_year,
                ms.runtime,
                ms.description,
                ms.average_rating,
                ms.total_ratings,
                (pm.movie_id IS NOT NULL) AS in_planned_watchlist,
                COALESCE(mgs.genre_score, 0) AS genre_score,
                COALESCE(mas.actor_score, 0) AS actor_score,
                COALESCE(mgs.matched_genres, ARRAY[]::varchar[]) AS matched_genres,
                COALESCE(mas.matched_actors, ARRAY[]::varchar[]) AS matched_actors,
                ROUND(
                    (
                        COALESCE(mgs.genre_score, 0) * 1.2
                        + COALESCE(mas.actor_score, 0) * 1.5
                        + COALESCE(ms.average_rating, 7.0) * 1.8
                        + CASE WHEN pm.movie_id IS NOT NULL THEN 2.0 ELSE 0.0 END
                    )::numeric,
                    2
                ) AS recommendation_score,
                COALESCE(
                    (
                        SELECT JSON_AGG(
                            JSON_BUILD_OBJECT('genre_id', g.genre_id, 'genre_name', g.genre_name)
                            ORDER BY g.genre_name
                        )
                        FROM movie_genre mg
                        JOIN genre g ON g.genre_id = mg.genre_id
                        WHERE mg.movie_id = ms.movie_id
                    ),
                    '[]'::json
                ) AS genres
            FROM movie_stats ms
            LEFT JOIN planned_movies pm ON pm.movie_id = ms.movie_id
            LEFT JOIN movie_genre_scores mgs ON mgs.movie_id = ms.movie_id
            LEFT JOIN movie_actor_scores mas ON mas.movie_id = ms.movie_id
            ORDER BY recommendation_score DESC, ms.average_rating DESC NULLS LAST, ms.title ASC
            LIMIT %s
            """,
            (user_id, user_id, user_id, user_id, user_id, limit),
        )
        rows = cur.fetchall()

    strategy = "personalized" if (top_genres or top_actors) else "popular_fallback"
    recommendations = []
    for r in rows:
        matched_genres = list(r["matched_genres"] or [])
        matched_actors = list(r["matched_actors"] or [])
        reasons: list[str] = []
        if matched_genres:
            reasons.append(f"Matches your favorite genres: {', '.join(matched_genres[:3])}")
        if matched_actors:
            reasons.append(f"Features actors you enjoy: {', '.join(matched_actors[:2])}")
        if r["in_planned_watchlist"]:
            reasons.append("Already saved in your planned watchlist")
        if r["average_rating"] is not None:
            reasons.append(f"Highly rated by the community ({float(r['average_rating']):.1f}/10)")
        elif not reasons:
            reasons.append("Fresh pick from the movie catalog")

        recommendations.append(
            {
                "movie_id": r["movie_id"],
                "title": r["title"],
                "release_year": r["release_year"],
                "runtime": r["runtime"],
                "description": r["description"],
                "average_rating": float(r["average_rating"])
                if r["average_rating"] is not None
                else None,
                "total_ratings": int(r["total_ratings"]),
                "genres": r["genres"] or [],
                "in_planned_watchlist": bool(r["in_planned_watchlist"]),
                "matched_genres": matched_genres,
                "matched_actors": matched_actors,
                "recommendation_score": float(r["recommendation_score"]),
                "reasons": reasons,
            }
        )

    return {
        "strategy": strategy,
        "excluded_watched_or_rated_count": excluded_count,
        "taste_profile": {
            "top_genres": top_genres,
            "top_actors": top_actors,
        },
        "recommendations": recommendations,
    }
