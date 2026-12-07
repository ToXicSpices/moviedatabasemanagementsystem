SELECT m.title, m.release_year, g.genre_name
FROM movie m
JOIN movie_genre mg ON m.movie_id = mg.movie_id
JOIN genre g ON mg.genre_id = g.genre_id
WHERE g.genre_name = 'Sci-Fi'
ORDER BY m.title;

SELECT m.title,
       ROUND(AVG(r.rating_value), 1) AS average_rating,
       COUNT(*) AS total_ratings
FROM movie m
JOIN rating r ON m.movie_id = r.movie_id
GROUP BY m.movie_id, m.title
ORDER BY average_rating DESC, m.title
LIMIT 5;

INSERT INTO watchlist_movie (watchlist_id, movie_id, status)
VALUES (1, 3, 'planned')
RETURNING *;

UPDATE watchlist_movie
SET status = 'watched'
WHERE watchlist_id = 1 AND movie_id = 3
RETURNING *;

DELETE FROM watchlist_movie
WHERE watchlist_id = 1 AND movie_id = 3
RETURNING *;
