import React from 'react';
import { Link } from 'react-router-dom';

export default function MovieCard({ movie, footerExtra = null }) {
  const genres = movie.genres || [];
  const genreNames = genres.map((g) => (typeof g === 'string' ? g : g.genre_name));

  return (
    <article className="movie-card">
      <div>
        <Link to={`/movies/${movie.movie_id}`} className="movie-card-title">
          {movie.title}
        </Link>{' '}
        <span className="muted-text">({movie.release_year})</span>
      </div>

      <div className="movie-card-meta">
        Rating: <strong>{movie.average_rating != null ? movie.average_rating.toFixed(1) : 'N/A'}</strong>/10
        {' | '}
        {movie.runtime} min
      </div>

      {movie.description && <p className="movie-card-desc">{movie.description}</p>}

      {genreNames.length > 0 && (
        <div className="genre-pills">
          {genreNames.map((label) => (
            <span key={label} className="tag">
              {label}
            </span>
          ))}
        </div>
      )}

      {footerExtra}

      <div className="movie-card-footer">
        <span>
          {movie.total_ratings} {movie.total_ratings === 1 ? 'review' : 'reviews'}
        </span>
        <Link to={`/movies/${movie.movie_id}`}>View Details</Link>
      </div>
    </article>
  );
}
