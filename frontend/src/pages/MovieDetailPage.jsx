import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function MovieDetailPage({ showToast }) {
  const { movieId } = useParams();
  const { isAuthenticated, user } = useAuth();

  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Rating form state
  const [ratingValue, setRatingValue] = useState(8.5);
  const [reviewText, setReviewText] = useState('');
  const [savingRating, setSavingRating] = useState(false);

  // Add to watchlist form state
  const [selectedWatchlistId, setSelectedWatchlistId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('planned');
  const [savingWatchlist, setSavingWatchlist] = useState(false);

  const loadMovie = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getMovieDetail(movieId);
      setMovie(data);
      if (data.user_rating) {
        setRatingValue(data.user_rating.rating_value);
        setReviewText(data.user_rating.review_text || '');
      } else {
        setRatingValue(8.5);
        setReviewText('');
      }
      const available = (data.user_watchlists || []).filter((w) => !w.in_watchlist);
      setSelectedWatchlistId(available[0] ? String(available[0].watchlist_id) : '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [movieId]);

  useEffect(() => {
    loadMovie();
  }, [loadMovie]);

  const handleSaveRating = async (e) => {
    e.preventDefault();
    setSavingRating(true);
    try {
      await api.upsertRating(movie.movie_id, {
        rating_value: Number(ratingValue),
        review_text: reviewText,
      });
      showToast(movie.user_rating ? 'Your rating and review were updated.' : 'Your rating and review were saved!');
      await loadMovie();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingRating(false);
    }
  };

  const handleDeleteRating = async () => {
    setSavingRating(true);
    try {
      await api.deleteMyRating(movie.movie_id);
      showToast('Your rating was deleted.');
      await loadMovie();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingRating(false);
    }
  };

  const handleAddToWatchlist = async (e) => {
    e.preventDefault();
    if (!selectedWatchlistId) return;
    setSavingWatchlist(true);
    try {
      await api.addMovieToWatchlist(Number(selectedWatchlistId), movie.movie_id, selectedStatus);
      showToast(`Added "${movie.title}" to watchlist (${selectedStatus}).`);
      await loadMovie();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingWatchlist(false);
    }
  };

  const handleToggleWatchlistStatus = async (wl) => {
    const nextStatus = wl.status === 'watched' ? 'planned' : 'watched';
    try {
      await api.updateWatchlistMovieStatus(wl.watchlist_id, movie.movie_id, nextStatus);
      showToast(`Updated "${movie.title}" in "${wl.name}" to ${nextStatus}.`);
      await loadMovie();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRemoveFromWatchlist = async (wl) => {
    try {
      await api.removeMovieFromWatchlist(wl.watchlist_id, movie.movie_id);
      showToast(`Removed "${movie.title}" from "${wl.name}".`);
      await loadMovie();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) return <div className="empty-state">Loading movie details...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!movie) return null;

  const availableWatchlists = (movie.user_watchlists || []).filter((w) => !w.in_watchlist);
  const memberWatchlists = (movie.user_watchlists || []).filter((w) => w.in_watchlist);

  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <Link to="/" className="btn btn-ghost btn-sm">
          &larr; Back to Movies
        </Link>
      </div>

      <section className="hero-panel">
        <div className="hero-top">
          <div style={{ flex: 1 }}>
            <h1 className="page-title">{movie.title}</h1>
            <div className="muted-text" style={{ marginBottom: 8 }}>
              Year: {movie.release_year} | Runtime: {movie.runtime} minutes
            </div>
            <div className="genre-pills" style={{ marginBottom: 10 }}>
              {movie.genres.map((g) => (
                <span key={g.genre_id} className="tag">
                  {g.genre_name}
                </span>
              ))}
            </div>
            <p style={{ margin: '0 0 8px 0' }}>
              {movie.description || 'No synopsis available for this title.'}
            </p>
            {movie.managed_by_name && (
              <p className="muted-text" style={{ margin: 0 }}>
                Catalog entry managed by: {movie.managed_by_name}
              </p>
            )}
          </div>

          <div className="stat-box" style={{ minWidth: 140, textAlign: 'center' }}>
            <div className="stat-value">
              {movie.average_rating != null ? `${movie.average_rating.toFixed(1)} / 10` : 'N/A'}
            </div>
            <div className="stat-label">
              {movie.total_ratings} {movie.total_ratings === 1 ? 'Rating' : 'Ratings'}
            </div>
          </div>
        </div>
      </section>

      <div className="detail-grid">
        {/* Left column: Cast & Reviews */}
        <div>
          <section className="panel">
            <div className="section-header">
              <h2 className="section-title">Cast &amp; Characters</h2>
              <span className="section-sub">{movie.cast.length} featured actors</span>
            </div>
            {movie.cast.length === 0 ? (
              <p className="section-sub">No cast members linked to this movie yet.</p>
            ) : (
              <div className="cast-grid">
                {movie.cast.map((member) => (
                  <Link key={member.actor_id} to={`/actors/${member.actor_id}`} className="cast-card">
                    <div className="cast-actor">{member.name}</div>
                    <div className="cast-role">as {member.playing || 'Featured Role'}</div>
                    {member.date_of_birth && (
                      <div className="muted-text" style={{ marginTop: 3 }}>
                        Born {member.date_of_birth}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="section-header">
              <h2 className="section-title">Community Ratings &amp; Reviews</h2>
              <span className="section-sub">{movie.reviews.length} total</span>
            </div>

            {movie.reviews.length === 0 ? (
              <p className="section-sub">No reviews yet. Be the first to rate this movie!</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {movie.reviews.map((rev) => (
                  <article key={`${rev.user_id}-${rev.movie_id}`} className="review-card">
                    <div className="review-header">
                      <div>
                        <strong>{rev.user_name}</strong>
                        {user && rev.user_id === user.user_id && <span className="role-badge">You</span>}
                        <span className="muted-text" style={{ marginLeft: 8 }}>{rev.rating_date}</span>
                      </div>
                      <strong>{rev.rating_value.toFixed(1)} / 10</strong>
                    </div>
                    <p style={{ margin: 0, color: rev.review_text ? '#222222' : '#666666' }}>
                      {rev.review_text || 'Rated without a written review.'}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column: Watchlist & Rating Actions */}
        <div>
          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 10 }}>
              Watchlist Actions
            </h2>

            {!isAuthenticated ? (
              <div className="alert alert-info">
                <Link to="/login" style={{ textDecoration: 'underline' }}>
                  Sign in
                </Link>{' '}
                to add this movie to your personal watchlists.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {memberWatchlists.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ fontSize: 13, fontWeight: 'bold' }}>
                      Saved in your watchlists:
                    </div>
                    {memberWatchlists.map((wl) => (
                      <div key={wl.watchlist_id} className="watchlist-item-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>{wl.name}</strong>
                          <span className={`status-badge ${wl.status}`}>{wl.status}</span>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleWatchlistStatus(wl)}
                          >
                            Mark {wl.status === 'watched' ? 'Planned' : 'Watched'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleRemoveFromWatchlist(wl)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {movie.user_watchlists.length === 0 ? (
                  <div className="alert alert-info">
                    You have no watchlists yet.{' '}
                    <Link to="/watchlists" style={{ textDecoration: 'underline' }}>
                      Create one first
                    </Link>
                    .
                  </div>
                ) : availableWatchlists.length > 0 ? (
                  <form className="form-grid" onSubmit={handleAddToWatchlist}>
                    <div className="field">
                      <label htmlFor="wl-select">Add to Watchlist</label>
                      <select
                        id="wl-select"
                        className="select"
                        value={selectedWatchlistId}
                        onChange={(e) => setSelectedWatchlistId(e.target.value)}
                      >
                        {availableWatchlists.map((wl) => (
                          <option key={wl.watchlist_id} value={wl.watchlist_id}>
                            {wl.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="wl-status">Status</label>
                      <select
                        id="wl-status"
                        className="select"
                        value={selectedStatus}
                        onChange={(e) => setSelectedStatus(e.target.value)}
                      >
                        <option value="planned">Planned to Watch</option>
                        <option value="watched">Already Watched</option>
                      </select>
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={savingWatchlist}>
                      {savingWatchlist ? 'Adding...' : 'Add to Watchlist'}
                    </button>
                  </form>
                ) : (
                  <p className="section-sub">This movie is in all of your watchlists.</p>
                )}
              </div>
            )}
          </section>

          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 10 }}>
              {movie.user_rating ? 'Update Your Rating' : 'Rate & Review This Movie'}
            </h2>

            {!isAuthenticated ? (
              <div className="alert alert-info">
                <Link to="/login" style={{ textDecoration: 'underline' }}>
                  Sign in
                </Link>{' '}
                to rate and review movies (1.0 - 10.0).
              </div>
            ) : (
              <form className="form-grid" onSubmit={handleSaveRating}>
                <div className="field">
                  <label htmlFor="rating-slider">
                    Rating Value: {Number(ratingValue).toFixed(1)} / 10.0
                  </label>
                  <input
                    id="rating-slider"
                    type="range"
                    min="1.0"
                    max="10.0"
                    step="0.5"
                    value={ratingValue}
                    onChange={(e) => setRatingValue(parseFloat(e.target.value))}
                  />
                  <input
                    type="number"
                    className="input"
                    min="1.0"
                    max="10.0"
                    step="0.1"
                    value={ratingValue}
                    onChange={(e) => setRatingValue(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="review-text">Written Review (Optional)</label>
                  <textarea
                    id="review-text"
                    className="textarea"
                    placeholder="Write your review here..."
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn-primary" disabled={savingRating}>
                    {savingRating ? 'Saving...' : movie.user_rating ? 'Update Review' : 'Submit Rating'}
                  </button>
                  {movie.user_rating && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={savingRating}
                      onClick={handleDeleteRating}
                    >
                      Delete Rating
                    </button>
                  )}
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
