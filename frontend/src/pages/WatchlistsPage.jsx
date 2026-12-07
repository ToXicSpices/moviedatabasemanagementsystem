import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function WatchlistsPage({ showToast }) {
  const { isAuthenticated } = useAuth();
  const [watchlists, setWatchlists] = useState([]);
  const [allMovies, setAllMovies] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  // Create & rename forms
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  // Quick-add movie to active watchlist
  const [addMovieId, setAddMovieId] = useState('');
  const [addStatus, setAddStatus] = useState('planned');

  const loadData = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [wlData, moviesData] = await Promise.all([api.getWatchlists(), api.getMovies({ sort: 'title_asc' })]);
      setWatchlists(wlData);
      setAllMovies(moviesData);
      setSelectedId((prev) => {
        if (prev && wlData.some((w) => w.watchlist_id === prev)) return prev;
        return wlData[0]?.watchlist_id ?? null;
      });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeWatchlist = watchlists.find((w) => w.watchlist_id === selectedId) || null;

  useEffect(() => {
    if (!activeWatchlist) return;
    const existingIds = new Set(activeWatchlist.movies.map((m) => m.movie_id));
    const available = allMovies.filter((m) => !existingIds.has(m.movie_id));
    setAddMovieId(available[0] ? String(available[0].movie_id) : '');
    setRenaming(false);
    setRenameValue(activeWatchlist.name);
  }, [activeWatchlist, allMovies]);

  const handleCreateWatchlist = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const created = await api.createWatchlist(newName.trim());
      setNewName('');
      showToast(`Created watchlist "${created.name}".`);
      await loadData();
      setSelectedId(created.watchlist_id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRenameWatchlist = async (e) => {
    e.preventDefault();
    if (!activeWatchlist || !renameValue.trim()) return;
    try {
      await api.renameWatchlist(activeWatchlist.watchlist_id, renameValue.trim());
      showToast('Watchlist renamed.');
      setRenaming(false);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteWatchlist = async () => {
    if (!activeWatchlist) return;
    if (!window.confirm(`Delete watchlist "${activeWatchlist.name}" and all its entries?`)) return;
    try {
      await api.deleteWatchlist(activeWatchlist.watchlist_id);
      showToast(`Deleted watchlist "${activeWatchlist.name}".`);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddMovie = async (e) => {
    e.preventDefault();
    if (!activeWatchlist || !addMovieId) return;
    try {
      await api.addMovieToWatchlist(activeWatchlist.watchlist_id, Number(addMovieId), addStatus);
      showToast('Movie added to watchlist.');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleStatus = async (movie) => {
    const nextStatus = movie.status === 'watched' ? 'planned' : 'watched';
    try {
      await api.updateWatchlistMovieStatus(activeWatchlist.watchlist_id, movie.movie_id, nextStatus);
      showToast(`Updated "${movie.title}" to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRemoveMovie = async (movie) => {
    try {
      await api.removeMovieFromWatchlist(activeWatchlist.watchlist_id, movie.movie_id);
      showToast(`Removed "${movie.title}" from "${activeWatchlist.name}".`);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="empty-state">
        <h2 className="section-title">Personal Watchlists</h2>
        <p style={{ marginTop: 8 }}>Sign in to create multiple watchlists and track planned vs. watched movies.</p>
        <Link to="/login" className="btn btn-primary" style={{ marginTop: 16 }}>
          Sign In
        </Link>
      </div>
    );
  }

  if (loading) return <div className="empty-state">Loading your watchlists...</div>;

  const existingIds = new Set(activeWatchlist ? activeWatchlist.movies.map((m) => m.movie_id) : []);
  const availableToAdd = allMovies.filter((m) => !existingIds.has(m.movie_id));
  const filteredMovies = activeWatchlist
    ? activeWatchlist.movies.filter((m) => statusFilter === 'all' || m.status === statusFilter)
    : [];

  return (
    <div>
      <div className="section-header" style={{ marginBottom: 22 }}>
        <div>
          <h1 className="page-title">My Watchlists</h1>
          <p className="page-subtitle">
            Organize movies into custom watchlists, insert titles, toggle planned/watched status, or remove entries.
          </p>
        </div>
      </div>

      <div className="watchlist-layout">
        {/* Left Sidebar */}
        <aside className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form className="form-grid" onSubmit={handleCreateWatchlist}>
            <div className="field">
              <label htmlFor="new-wl-name">Create New Watchlist</label>
              <input
                id="new-wl-name"
                className="input"
                type="text"
                placeholder="e.g. Friday Night Sci-Fi"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">
              + Create Watchlist
            </button>
          </form>

          <hr />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {watchlists.length === 0 ? (
              <p className="section-sub">No watchlists created yet.</p>
            ) : (
              watchlists.map((wl) => (
                <button
                  key={wl.watchlist_id}
                  type="button"
                  className={`watchlist-sidebar-item${wl.watchlist_id === selectedId ? ' active' : ''}`}
                  onClick={() => setSelectedId(wl.watchlist_id)}
                >
                  <div style={{ fontWeight: 'bold' }}>{wl.name}</div>
                  <div className="muted-text" style={{ marginTop: 2 }}>
                    {wl.total_movies} movies | {wl.watched_count} watched | {wl.planned_count} planned
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Active Watchlist Details */}
        <section className="panel">
          {!activeWatchlist ? (
            <div className="empty-state">Create or select a watchlist on the left to manage movies.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="section-header" style={{ marginBottom: 0 }}>
                {renaming ? (
                  <form onSubmit={handleRenameWatchlist} style={{ display: 'flex', gap: 8, flex: 1 }}>
                    <input
                      className="input"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      required
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRenaming(false)}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div>
                    <h2 className="section-title">{activeWatchlist.name}</h2>
                    <p className="section-sub">
                      Created {activeWatchlist.created_date} • {activeWatchlist.total_movies} movies
                    </p>
                  </div>
                )}

                {!renaming && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRenaming(true)}>
                      Rename
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteWatchlist}>
                      Delete List
                    </button>
                  </div>
                )}
              </div>

              {/* Add Movie Bar */}
              {availableToAdd.length > 0 && (
                <form
                  onSubmit={handleAddMovie}
                  style={{
                    background: '#fafafa',
                    border: '1px solid #cccccc',
                    padding: 10,
                    display: 'grid',
                    gridTemplateColumns: '2fr 1fr auto',
                    gap: 8,
                    alignItems: 'end',
                  }}
                >
                  <div className="field">
                    <label htmlFor="add-movie-select">Add Movie to &ldquo;{activeWatchlist.name}&rdquo;</label>
                    <select
                      id="add-movie-select"
                      className="select"
                      value={addMovieId}
                      onChange={(e) => setAddMovieId(e.target.value)}
                    >
                      {availableToAdd.map((m) => (
                        <option key={m.movie_id} value={m.movie_id}>
                          {m.title} ({m.release_year})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="add-movie-status">Status</label>
                    <select
                      id="add-movie-status"
                      className="select"
                      value={addStatus}
                      onChange={(e) => setAddStatus(e.target.value)}
                    >
                      <option value="planned">Planned</option>
                      <option value="watched">Watched</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary">
                    + Add Movie
                  </button>
                </form>
              )}

              {/* Status Filter Pills */}
              <div className="genre-pills">
                {['all', 'planned', 'watched'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`chip${statusFilter === st ? ' active' : ''}`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st === 'all'
                      ? `All (${activeWatchlist.total_movies})`
                      : st === 'planned'
                        ? `Planned (${activeWatchlist.planned_count})`
                        : `Watched (${activeWatchlist.watched_count})`}
                  </button>
                ))}
              </div>

              {/* Watchlist Movies Table */}
              {filteredMovies.length === 0 ? (
                <div className="empty-state">No movies in this view yet.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Movie</th>
                        <th>Genres</th>
                        <th>Date Added</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMovies.map((m) => (
                        <tr key={m.movie_id}>
                          <td>
                            <Link to={`/movies/${m.movie_id}`} style={{ fontWeight: 'bold' }}>
                              {m.title}
                            </Link>
                            <div className="muted-text">
                              {m.release_year} | {m.runtime} min | Rating:{' '}
                              {m.average_rating != null ? m.average_rating.toFixed(1) : 'N/A'}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                              {(m.genres || []).map((g) => (
                                <span key={g} className="tag">
                                  {g}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>{m.date_added}</td>
                          <td>
                            <span className={`status-badge ${m.status}`}>{m.status}</span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className={`btn btn-sm ${m.status === 'planned' ? 'btn-success' : 'btn-secondary'}`}
                                onClick={() => handleToggleStatus(m)}
                              >
                                {m.status === 'planned' ? 'Mark Watched' : 'Mark Planned'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleRemoveMovie(m)}
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
