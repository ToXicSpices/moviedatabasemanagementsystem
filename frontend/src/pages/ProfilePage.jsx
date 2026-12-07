import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage({ showToast }) {
  const { user, isAuthenticated, refreshUser } = useAuth();
  const [myRatings, setMyRatings] = useState([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadRatings = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await api.getMyRatings();
      setMyRatings(data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [isAuthenticated, showToast]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
      loadRatings();
    }
  }, [user, loadRatings]);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateMe({
        name,
        email,
        new_password: newPassword.trim() ? newPassword : null,
      });
      setNewPassword('');
      await refreshUser();
      showToast('Profile updated successfully.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRating = async (movieId, movieTitle) => {
    try {
      await api.deleteMyRating(movieId);
      showToast(`Deleted your review for "${movieTitle}".`);
      await Promise.all([loadRatings(), refreshUser()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="empty-state">
        <h2 className="section-title">Account Profile</h2>
        <p style={{ marginTop: 8 }}>Sign in to view your profile and review history.</p>
        <Link to="/login" className="btn btn-primary" style={{ marginTop: 16 }}>
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <section className="hero-panel" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h1 className="page-title">{user.name}</h1>
          <span className={`role-badge ${user.role}`}>{user.role}</span>
        </div>
        <p className="page-subtitle">
          {user.email} • Member since {user.date_joined}
        </p>

        {user.stats && (
          <div className="stats-strip">
            <div className="stat-box">
              <div className="stat-value">{user.stats.watchlist_count}</div>
              <div className="stat-label">Watchlists</div>
            </div>
            <div className="stat-box">
              <div className="stat-value">{user.stats.watched_count}</div>
              <div className="stat-label">Watched Movies</div>
            </div>
            <div className="stat-box">
              <div className="stat-value">{user.stats.planned_count}</div>
              <div className="stat-label">Planned Movies</div>
            </div>
            <div className="stat-box">
              <div className="stat-value">{user.stats.rating_count}</div>
              <div className="stat-label">Ratings &amp; Reviews</div>
            </div>
          </div>
        )}
      </section>

      <div className="detail-grid">
        <section className="panel">
          <div className="section-header">
            <h2 className="section-title">My Ratings &amp; Reviews</h2>
            <span className="section-sub">{myRatings.length} total</span>
          </div>

          {myRatings.length === 0 ? (
            <div className="empty-state">
              You have not rated any movies yet.{' '}
              <Link to="/" style={{ textDecoration: 'underline' }}>
                Explore movies
              </Link>
              .
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {myRatings.map((r) => (
                <article key={r.movie_id} className="review-card">
                  <div className="review-header">
                    <div>
                      <Link to={`/movies/${r.movie_id}`} style={{ fontWeight: 'bold' }}>
                        {r.movie_title} ({r.release_year})
                      </Link>
                      <span className="muted-text" style={{ marginLeft: 8 }}>
                        {r.rating_date}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{r.rating_value.toFixed(1)} / 10</strong>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteRating(r.movie_id, r.movie_title)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <p style={{ margin: 0, color: '#444444' }}>
                    {r.review_text || 'No written review text.'}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <h2 className="section-title" style={{ marginBottom: 14 }}>
            Account Settings
          </h2>
          <form className="form-grid" onSubmit={handleUpdateProfile}>
            <div className="field">
              <label htmlFor="prof-name">Display Name</label>
              <input
                id="prof-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="prof-email">Email</label>
              <input
                id="prof-email"
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="prof-pass">New Password (leave blank to keep current)</label>
              <input
                id="prof-pass"
                className="input"
                type="password"
                minLength={6}
                placeholder="Optional new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
