-- ============================================================================
-- Phase 2 Reference SQL Queries & CRUD Operations
-- Useful for pgAdmin 4 verification during Phase 3 demo
-- ============================================================================

-- SELECT 1: Find movies by genre (Sci-Fi)
SELECT m.title, m.release_year, g.genre_name
FROM movie m
JOIN movie_genre mg ON m.movie_id = mg.movie_id
JOIN genre g ON mg.genre_id = g.genre_id
WHERE g.genre_name = 'Sci-Fi'
ORDER BY m.title;

-- SELECT 2: Top 5 highest-rated movies with average rating and rating count
SELECT m.title,
       ROUND(AVG(r.rating_value), 1) AS average_rating,
       COUNT(*) AS total_ratings
FROM movie m
JOIN rating r ON m.movie_id = r.movie_id
GROUP BY m.movie_id, m.title
ORDER BY average_rating DESC, m.title
LIMIT 5;

-- CREATE / INSERT: Add a movie to a user's watchlist
INSERT INTO watchlist_movie (watchlist_id, movie_id, status)
VALUES (1, 3, 'planned')
RETURNING *;

-- UPDATE: Mark a watchlist movie as watched
UPDATE watchlist_movie
SET status = 'watched'
WHERE watchlist_id = 1 AND movie_id = 3
RETURNING *;

-- DELETE: Remove a movie from a watchlist
DELETE FROM watchlist_movie
WHERE watchlist_id = 1 AND movie_id = 3
RETURNING *;
