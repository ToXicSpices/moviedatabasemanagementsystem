import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';

export default function ActorsPage() {
  const { actorId } = useParams();
  const [actors, setActors] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedActor, setSelectedActor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .getActors(search)
        .then((res) => setActors(res))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!actorId) {
      setSelectedActor(null);
      return;
    }
    api
      .getActorDetail(actorId)
      .then((res) => setSelectedActor(res))
      .catch((err) => setError(err.message));
  }, [actorId]);

  return (
    <div>
      <div className="section-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 className="page-title">Actors &amp; Filmography</h1>
          <p className="page-subtitle">
            Explore featured actors in the database and see the characters they play across movies.
          </p>
        </div>
        {selectedActor && (
          <Link to="/actors" className="btn btn-secondary btn-sm">
            ← All Actors
          </Link>
        )}
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      {selectedActor ? (
        <section className="panel">
          <h2 className="section-title">{selectedActor.name}</h2>
          <p className="section-sub" style={{ marginTop: 4, marginBottom: 18 }}>
            {selectedActor.date_of_birth
              ? `Date of Birth: ${selectedActor.date_of_birth}`
              : 'Date of Birth: Not specified'}{' '}
            • {selectedActor.filmography.length}{' '}
            {selectedActor.filmography.length === 1 ? 'movie' : 'movies'}
          </p>

          {selectedActor.filmography.length === 0 ? (
            <div className="empty-state">No movies linked to this actor yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Movie</th>
                    <th>Role / Character</th>
                    <th>Year</th>
                    <th>Runtime</th>
                    <th>Avg Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedActor.filmography.map((film) => (
                    <tr key={film.movie_id}>
                      <td>
                        <Link to={`/movies/${film.movie_id}`} style={{ fontWeight: 'bold' }}>
                          {film.title}
                        </Link>
                      </td>
                      <td>{film.playing || '-'}</td>
                      <td>{film.release_year}</td>
                      <td>{film.runtime} min</td>
                      <td>{film.average_rating != null ? `${film.average_rating.toFixed(1)}/10` : 'N/A'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="filter-bar">
            <div className="field">
              <label htmlFor="actor-search">Search Actors</label>
              <input
                id="actor-search"
                className="input"
                type="text"
                placeholder="Search by actor name (e.g. Michael Caine, Anne Hathaway, Tom Hanks)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="empty-state">Loading actors...</div>
          ) : actors.length === 0 ? (
            <div className="empty-state">No actors found matching &ldquo;{search}&rdquo;.</div>
          ) : (
            <div className="cast-grid">
              {actors.map((a) => (
                <Link key={a.actor_id} to={`/actors/${a.actor_id}`} className="cast-card">
                  <div className="cast-actor">{a.name}</div>
                  <div className="muted-text" style={{ marginTop: 3 }}>
                    {a.movie_count} {a.movie_count === 1 ? 'movie' : 'movies'}
                  </div>
                  {a.date_of_birth && (
                    <div className="muted-text" style={{ marginTop: 2 }}>
                      DOB: {a.date_of_birth}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
