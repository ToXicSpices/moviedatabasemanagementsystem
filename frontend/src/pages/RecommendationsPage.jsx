import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import MovieCard from '../components/MovieCard';
import { useAuth } from '../context/AuthContext';

export default function RecommendationsPage() {
  const { isAuthenticated, user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .getRecommendations(12)
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="empty-state">
        <h2 className="section-title">Personalized Movie Recommendations</h2>
        <p style={{ marginTop: 8 }}>
          Sign in to unlock database-driven recommendations tailored to your ratings, watchlists, favorite genres, and actors.
        </p>
        <Link to="/login" className="btn btn-primary" style={{ marginTop: 16 }}>
          Sign In
        </Link>
      </div>
    );
  }

  if (loading) return <div className="empty-state">Computing SQL-driven recommendations...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  const { taste_profile, recommendations, strategy, excluded_watched_or_rated_count } = data;

  return (
    <div>
      <section className="hero-panel">
        <div className="hero-top">
          <div>
            <h1 className="page-title">Recommended for {user.name}</h1>
            <p className="page-subtitle">
              {strategy === 'personalized'
                ? 'Generated live via PostgreSQL queries matching your preferred genres, actors, and community ratings while excluding movies you have already watched or rated.'
                : 'Rate a few movies or add titles to your watchlists to personalize these results. Showing top community-rated titles for now.'}
            </p>
          </div>
          <div className="stat-box" style={{ minWidth: 180 }}>
            <div className="stat-value">{excluded_watched_or_rated_count}</div>
            <div className="stat-label">Watched / Rated Excluded</div>
          </div>
        </div>

        {(taste_profile.top_genres.length > 0 || taste_profile.top_actors.length > 0) && (
          <div className="form-row" style={{ marginTop: 20 }}>
            <div className="stat-box">
              <div className="stat-label" style={{ marginBottom: 8 }}>
                Your Top Genres (by Affinity)
              </div>
              <div className="genre-pills">
                {taste_profile.top_genres.map((g) => (
                  <span key={g.genre_id} className="tag">
                    {g.genre_name} ({g.affinity_score})
                  </span>
                ))}
              </div>
            </div>

            <div className="stat-box">
              <div className="stat-label" style={{ marginBottom: 8 }}>
                Actors You Enjoy Most
              </div>
              <div className="genre-pills">
                {taste_profile.top_actors.map((a) => (
                  <Link key={a.actor_id} to={`/actors/${a.actor_id}`} className="tag">
                    {a.name}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {recommendations.length === 0 ? (
        <div className="empty-state">
          You have already watched or rated every movie in the catalog! Ask an admin to add more movies.
        </div>
      ) : (
        <div className="movie-grid">
          {recommendations.map((movie) => (
            <MovieCard
              key={movie.movie_id}
              movie={movie}
              footerExtra={
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12,
                      fontWeight: 'bold',
                      marginTop: 4,
                    }}
                  >
                    <span>Match Score: {movie.recommendation_score.toFixed(1)}</span>
                    {movie.in_planned_watchlist && <span className="status-badge planned">Planned</span>}
                  </div>
                  <ul className="reason-list">
                    {movie.reasons.map((reason, i) => (
                      <li key={i}>{reason}</li>
                    ))}
                  </ul>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
