import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const EMPTY_MOVIE_FORM = {
  title: '',
  release_year: 2024,
  runtime: 120,
  description: '',
  genre_ids: [],
  cast: [],
};

export default function AdminPage({ showToast }) {
  const { isAuthenticated, isAdmin, user } = useAuth();
  const [tab, setTab] = useState('movies');

  // Shared catalog data
  const [movies, setMovies] = useState([]);
  const [genres, setGenres] = useState([]);
  const [actors, setActors] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Movie form state
  const [editingMovieId, setEditingMovieId] = useState(null);
  const [movieForm, setMovieForm] = useState(EMPTY_MOVIE_FORM);
  const [castActorName, setCastActorName] = useState('');
  const [castActorDob, setCastActorDob] = useState('');
  const [castPlaying, setCastPlaying] = useState('');

  // Genre form state
  const [editingGenreId, setEditingGenreId] = useState(null);
  const [genreName, setGenreName] = useState('');

  // Actor form state
  const [editingActorId, setEditingActorId] = useState(null);
  const [actorName, setActorName] = useState('');
  const [actorDob, setActorDob] = useState('');

  // User form state
  const [editingUserId, setEditingUserId] = useState(null);
  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'user' });

  const loadAll = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [mData, gData, aData, rData, uData] = await Promise.all([
        api.getMovies({ sort: 'title_asc' }),
        api.getGenres(),
        api.getActors(),
        api.adminGetReviews(),
        api.adminGetUsers(),
      ]);
      setMovies(mData);
      setGenres(gData);
      setActors(aData);
      setReviews(rData);
      setUsers(uData);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!isAuthenticated) {
    return (
      <div className="empty-state">
        <h2 className="section-title">Administrator Panel</h2>
        <p style={{ marginTop: 8 }}>Sign in with an administrator account to manage catalog records and users.</p>
        <Link to="/login" className="btn btn-primary" style={{ marginTop: 16 }}>
          Sign In
        </Link>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="alert alert-error">
        <strong>Access Denied (403):</strong> Administrator privileges are required to view this panel. Your current
        account role is <code>{user?.role}</code>.
      </div>
    );
  }

  // ---------------- Movies CRUD ----------------
  const startEditMovie = async (movieId) => {
    try {
      const detail = await api.getMovieDetail(movieId);
      setEditingMovieId(movieId);
      setMovieForm({
        title: detail.title,
        release_year: detail.release_year,
        runtime: detail.runtime,
        description: detail.description || '',
        genre_ids: detail.genres.map((g) => g.genre_id),
        cast: detail.cast.map((c) => ({
          actor_id: c.actor_id,
          actor_name: c.name,
          date_of_birth: c.date_of_birth || '',
          playing: c.playing || '',
        })),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const resetMovieForm = () => {
    setEditingMovieId(null);
    setMovieForm(EMPTY_MOVIE_FORM);
    setCastActorName('');
    setCastActorDob('');
    setCastPlaying('');
  };

  const toggleMovieGenre = (genreId) => {
    setMovieForm((prev) => {
      const exists = prev.genre_ids.includes(genreId);
      return {
        ...prev,
        genre_ids: exists ? prev.genre_ids.filter((id) => id !== genreId) : [...prev.genre_ids, genreId],
      };
    });
  };

  const addCastRow = () => {
    const cleanedName = castActorName.trim();
    if (!cleanedName) {
      showToast('Please enter an actor name.', 'error');
      return;
    }
    if (movieForm.cast.some((c) => c.actor_name.toLowerCase() === cleanedName.toLowerCase())) {
      showToast('This actor is already added to the cast.', 'error');
      return;
    }
    setMovieForm((prev) => ({
      ...prev,
      cast: [
        ...prev.cast,
        {
          actor_id: null,
          actor_name: cleanedName,
          date_of_birth: castActorDob || '',
          playing: castPlaying.trim(),
        },
      ],
    }));
    setCastActorName('');
    setCastActorDob('');
    setCastPlaying('');
  };

  const removeCastRow = (indexToRemove) => {
    setMovieForm((prev) => ({
      ...prev,
      cast: prev.cast.filter((_, idx) => idx !== indexToRemove),
    }));
  };

  const submitMovie = async (e) => {
    e.preventDefault();
    const castList = [...movieForm.cast];
    const pendingName = castActorName.trim();
    if (
      pendingName &&
      !castList.some((c) => c.actor_name.toLowerCase() === pendingName.toLowerCase())
    ) {
      castList.push({
        actor_id: null,
        actor_name: pendingName,
        date_of_birth: castActorDob || '',
        playing: castPlaying.trim(),
      });
    }

    const payload = {
      title: movieForm.title,
      release_year: Number(movieForm.release_year),
      runtime: Number(movieForm.runtime),
      description: movieForm.description,
      genre_ids: movieForm.genre_ids,
      cast: castList.map((c) => ({
        actor_id: c.actor_id || null,
        actor_name: c.actor_name,
        date_of_birth: c.date_of_birth || null,
        playing: c.playing || null,
      })),
    };

    try {
      if (editingMovieId) {
        await api.adminUpdateMovie(editingMovieId, payload);
        showToast(`Updated movie "${payload.title}".`);
      } else {
        await api.adminCreateMovie(payload);
        showToast(`Created movie "${payload.title}".`);
      }
      resetMovieForm();
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteMovie = async (movie) => {
    if (!window.confirm(`Delete movie "${movie.title}"? This also removes its ratings and watchlist links.`)) return;
    try {
      await api.adminDeleteMovie(movie.movie_id);
      showToast(`Deleted movie "${movie.title}".`);
      if (editingMovieId === movie.movie_id) resetMovieForm();
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ---------------- Genres CRUD ----------------
  const submitGenre = async (e) => {
    e.preventDefault();
    if (!genreName.trim()) return;
    try {
      if (editingGenreId) {
        await api.adminUpdateGenre(editingGenreId, genreName.trim());
        showToast('Genre updated.');
      } else {
        await api.adminCreateGenre(genreName.trim());
        showToast('Genre created.');
      }
      setEditingGenreId(null);
      setGenreName('');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteGenre = async (g) => {
    if (!window.confirm(`Delete genre "${g.genre_name}"?`)) return;
    try {
      await api.adminDeleteGenre(g.genre_id);
      showToast(`Deleted genre "${g.genre_name}".`);
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ---------------- Actors CRUD ----------------
  const submitActor = async (e) => {
    e.preventDefault();
    if (!actorName.trim()) return;
    const payload = { name: actorName.trim(), date_of_birth: actorDob || null };
    try {
      if (editingActorId) {
        await api.adminUpdateActor(editingActorId, payload);
        showToast('Actor updated.');
      } else {
        await api.adminCreateActor(payload);
        showToast('Actor created.');
      }
      setEditingActorId(null);
      setActorName('');
      setActorDob('');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteActor = async (a) => {
    if (!window.confirm(`Delete actor "${a.name}"?`)) return;
    try {
      await api.adminDeleteActor(a.actor_id);
      showToast(`Deleted actor "${a.name}".`);
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ---------------- Reviews Moderation (Delete ONLY) ----------------
  const deleteReview = async (rev) => {
    if (!window.confirm(`Delete ${rev.user_name}'s review of "${rev.movie_title}"?`)) return;
    try {
      await api.adminDeleteReview(rev.user_id, rev.movie_id);
      showToast('User review deleted.');
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ---------------- Users CRUD ----------------
  const submitUser = async (e) => {
    e.preventDefault();
    try {
      if (editingUserId) {
        await api.adminUpdateUser(editingUserId, {
          name: userForm.name,
          email: userForm.email,
          role: userForm.role,
          new_password: userForm.password.trim() ? userForm.password : null,
        });
        showToast(`Updated user "${userForm.email}".`);
      } else {
        await api.adminCreateUser({
          name: userForm.name,
          email: userForm.email,
          password: userForm.password,
          role: userForm.role,
        });
        showToast(`Created user "${userForm.email}".`);
      }
      setEditingUserId(null);
      setUserForm({ name: '', email: '', password: '', role: 'user' });
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteUser = async (u) => {
    if (!window.confirm(`Delete user "${u.name}" (${u.email}) and all their watchlists/ratings?`)) return;
    try {
      await api.adminDeleteUser(u.user_id);
      showToast(`Deleted user "${u.email}".`);
      await loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div>
      <section className="hero-panel">
        <h1 className="page-title">Administrator Control Panel</h1>
        <p className="page-subtitle">
          Role-based management for movies, genres, actors, review moderation (delete-only), and user accounts.
        </p>
      </section>

      <div className="tabs">
        {[
          { key: 'movies', label: `Movies (${movies.length})` },
          { key: 'genres', label: `Genres (${genres.length})` },
          { key: 'actors', label: `Actors (${actors.length})` },
          { key: 'reviews', label: `Review Moderation (${reviews.length})` },
          { key: 'users', label: `Users (${users.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            className={`tab-btn${tab === t.key ? ' active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="empty-state">Loading administrative data...</div>
      ) : null}

      {/* MOVIES TAB */}
      {!loading && tab === 'movies' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <section className="panel">
            <div className="section-header">
              <h2 className="section-title">{editingMovieId ? `Edit Movie #${editingMovieId}` : 'Add New Movie'}</h2>
              {editingMovieId && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={resetMovieForm}>
                  Cancel Edit
                </button>
              )}
            </div>

            <form className="form-grid" onSubmit={submitMovie}>
              <div className="form-row">
                <div className="field" style={{ gridColumn: 'span 2' }}>
                  <label htmlFor="m-title">Title</label>
                  <input
                    id="m-title"
                    className="input"
                    value={movieForm.title}
                    onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="m-year">Release Year (1888–2100)</label>
                  <input
                    id="m-year"
                    className="input"
                    type="number"
                    min="1888"
                    max="2100"
                    value={movieForm.release_year}
                    onChange={(e) => setMovieForm({ ...movieForm, release_year: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="m-runtime">Runtime (minutes)</label>
                  <input
                    id="m-runtime"
                    className="input"
                    type="number"
                    min="1"
                    max="1000"
                    value={movieForm.runtime}
                    onChange={(e) => setMovieForm({ ...movieForm, runtime: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="m-desc">Description</label>
                <textarea
                  id="m-desc"
                  className="textarea"
                  value={movieForm.description}
                  onChange={(e) => setMovieForm({ ...movieForm, description: e.target.value })}
                />
              </div>

              <div className="field">
                <label>Genres</label>
                <div className="checkbox-grid">
                  {genres.map((g) => (
                    <label key={g.genre_id} className="checkbox-pill">
                      <input
                        type="checkbox"
                        checked={movieForm.genre_ids.includes(g.genre_id)}
                        onChange={() => toggleMovieGenre(g.genre_id)}
                      />
                      <span>{g.genre_name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>Featured Cast &amp; Characters (Enter New or Existing Actor Names)</label>
                <div className="form-row" style={{ alignItems: 'end' }}>
                  <input
                    className="input"
                    type="text"
                    placeholder="Actor name (e.g. Cillian Murphy)"
                    value={castActorName}
                    onChange={(e) => setCastActorName(e.target.value)}
                  />
                  <input
                    className="input"
                    type="text"
                    placeholder="Character name (playing)"
                    value={castPlaying}
                    onChange={(e) => setCastPlaying(e.target.value)}
                  />
                  <input
                    className="input"
                    type="date"
                    title="Actor date of birth (optional, for new actors)"
                    value={castActorDob}
                    onChange={(e) => setCastActorDob(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary" onClick={addCastRow}>
                    + Add Cast Member
                  </button>
                </div>

                {movieForm.cast.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {movieForm.cast.map((c, idx) => (
                      <span key={`${c.actor_name}-${idx}`} className="tag" style={{ padding: '4px 8px' }}>
                        <span>
                          <strong>{c.actor_name}</strong>
                          {c.playing ? ` as ${c.playing}` : ''}
                          {c.date_of_birth ? ` (DOB: ${c.date_of_birth})` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeCastRow(idx)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#b91c1c',
                            cursor: 'pointer',
                            fontWeight: 'bold',
                            marginLeft: 6,
                          }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <button type="submit" className="btn btn-primary">
                  {editingMovieId ? 'Save Movie Changes' : '+ Create Movie'}
                </button>
              </div>
            </form>
          </section>

          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              Catalog Movies
            </h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Year</th>
                    <th>Runtime</th>
                    <th>Genres</th>
                    <th>Rating</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {movies.map((m) => (
                    <tr key={m.movie_id}>
                      <td>{m.movie_id}</td>
                      <td>
                        <Link to={`/movies/${m.movie_id}`} style={{ fontWeight: 700 }}>
                          {m.title}
                        </Link>
                      </td>
                      <td>{m.release_year}</td>
                      <td>{m.runtime} min</td>
                      <td>{(m.genres || []).map((g) => g.genre_name).join(', ') || '-'}</td>
                      <td>{m.average_rating != null ? `${m.average_rating.toFixed(1)}/10` : 'N/A'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => startEditMovie(m.movie_id)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteMovie(m)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* GENRES TAB */}
      {!loading && tab === 'genres' && (
        <div className="detail-grid">
          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              All Genres
            </h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Genre Name</th>
                    <th>Movies</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {genres.map((g) => (
                    <tr key={g.genre_id}>
                      <td>{g.genre_id}</td>
                      <td style={{ fontWeight: 700 }}>{g.genre_name}</td>
                      <td>{g.movie_count}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingGenreId(g.genre_id);
                              setGenreName(g.genre_name);
                            }}
                          >
                            Edit
                          </button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteGenre(g)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              {editingGenreId ? `Edit Genre #${editingGenreId}` : 'Add New Genre'}
            </h2>
            <form className="form-grid" onSubmit={submitGenre}>
              <div className="field">
                <label htmlFor="g-name">Genre Name</label>
                <input
                  id="g-name"
                  className="input"
                  placeholder="e.g. Mystery, Romance, Horror"
                  value={genreName}
                  onChange={(e) => setGenreName(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary">
                  {editingGenreId ? 'Update Genre' : '+ Add Genre'}
                </button>
                {editingGenreId && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setEditingGenreId(null);
                      setGenreName('');
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ACTORS TAB */}
      {!loading && tab === 'actors' && (
        <div className="detail-grid">
          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              All Actors
            </h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Date of Birth</th>
                    <th>Movies</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {actors.map((a) => (
                    <tr key={a.actor_id}>
                      <td>{a.actor_id}</td>
                      <td style={{ fontWeight: 700 }}>{a.name}</td>
                      <td>{a.date_of_birth || '—'}</td>
                      <td>{a.movie_count}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingActorId(a.actor_id);
                              setActorName(a.name);
                              setActorDob(a.date_of_birth || '');
                            }}
                          >
                            Edit
                          </button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteActor(a)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              {editingActorId ? `Edit Actor #${editingActorId}` : 'Add New Actor'}
            </h2>
            <form className="form-grid" onSubmit={submitActor}>
              <div className="field">
                <label htmlFor="a-name">Actor Name</label>
                <input
                  id="a-name"
                  className="input"
                  placeholder="e.g. Cillian Murphy"
                  value={actorName}
                  onChange={(e) => setActorName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="a-dob">Date of Birth (Optional)</label>
                <input
                  id="a-dob"
                  className="input"
                  type="date"
                  value={actorDob}
                  onChange={(e) => setActorDob(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary">
                  {editingActorId ? 'Update Actor' : '+ Add Actor'}
                </button>
                {editingActorId && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setEditingActorId(null);
                      setActorName('');
                      setActorDob('');
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

      {/* REVIEWS MODERATION TAB */}
      {!loading && tab === 'reviews' && (
        <section className="panel">
          <div className="section-header">
            <div>
              <h2 className="section-title">User Review Moderation</h2>
              <p className="section-sub">
                Policy (Phase 1): Administrators may delete inappropriate user reviews, but cannot edit users&rsquo;
                review content.
              </p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Movie</th>
                  <th>Reviewer</th>
                  <th>Rating</th>
                  <th>Review Text</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((rev) => (
                  <tr key={`${rev.user_id}-${rev.movie_id}`}>
                    <td style={{ fontWeight: 700 }}>{rev.movie_title}</td>
                    <td>
                      <div>{rev.user_name}</div>
                      <div className="muted-text">{rev.user_email}</div>
                    </td>
                    <td>{rev.rating_value.toFixed(1)}/10</td>
                    <td style={{ maxWidth: 320 }}>{rev.review_text || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{rev.rating_date}</td>
                    <td>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteReview(rev)}>
                        Delete Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* USERS TAB */}
      {!loading && tab === 'users' && (
        <div className="detail-grid">
          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              Registered Accounts
            </h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>User</th>
                    <th>Role</th>
                    <th>Activity</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.user_id}>
                      <td>{u.user_id}</td>
                      <td>
                        <div style={{ fontWeight: 'bold' }}>{u.name}</div>
                        <div className="muted-text">{u.email}</div>
                      </td>
                      <td>
                        <span className={`role-badge ${u.role}`}>{u.role}</span>
                      </td>
                      <td className="muted-text">
                        {u.watchlist_count} lists | {u.rating_count} ratings
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingUserId(u.user_id);
                              setUserForm({ name: u.name, email: u.email, password: '', role: u.role });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={u.user_id === user.user_id}
                            onClick={() => deleteUser(u)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              {editingUserId ? `Edit User #${editingUserId}` : 'Create New User'}
            </h2>
            <form className="form-grid" onSubmit={submitUser}>
              <div className="field">
                <label htmlFor="u-name">Name</label>
                <input
                  id="u-name"
                  className="input"
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="u-email">Email</label>
                <input
                  id="u-email"
                  className="input"
                  type="email"
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="u-role">Role</label>
                <select
                  id="u-role"
                  className="select"
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                >
                  <option value="user">Standard User</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="u-pass">
                  {editingUserId ? 'Reset Password (Optional)' : 'Initial Password'}
                </label>
                <input
                  id="u-pass"
                  className="input"
                  type="password"
                  minLength={editingUserId ? 0 : 6}
                  required={!editingUserId}
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary">
                  {editingUserId ? 'Update User' : '+ Create User'}
                </button>
                {editingUserId && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setEditingUserId(null);
                      setUserForm({ name: '', email: '', password: '', role: 'user' });
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
