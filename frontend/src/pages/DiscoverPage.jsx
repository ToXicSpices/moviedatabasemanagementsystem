import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import MovieCard from '../components/MovieCard';
import { useAuth } from '../context/AuthContext';

export default function DiscoverPage() {
  const { isAuthenticated } = useAuth();
  const [stats, setStats] = useState(null);
  const [topRated, setTopRated] = useState([]);
  const [genres, setGenres] = useState([]);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    q: '',
    genre_id: '',
    min_year: '',
    max_year: '',
    min_rating: '',
    sort: 'rating_desc',
  });

  const loadInitial = useCallback(async () => {
    try {
      const [statsRes, topRes, genresRes] = await Promise.all([
        api.getStats(),
        api.getTopRated(5),
        api.getGenres(),
      ]);
      setStats(statsRes);
      setTopRated(topRes);
      setGenres(genresRes);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadMovies = useCallback(async (activeFilters) => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getMovies(activeFilters);
      setMovies(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMovies(filters);
    }, 180);
    return () => clearTimeout(timer);
  }, [filters, loadMovies]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setFilters({
      q: '',
      genre_id: '',
      min_year: '',
      max_year: '',
      min_rating: '',
      sort: 'rating_desc',
    });
  };

  return (
    <div>
      <section className="hero-panel">
        <div className="hero-top">
          <div>
            <h1 className="page-title">Movie Catalog</h1>
            <p className="page-subtitle">
              Browse movies, filter by genre, year, or cast, manage watchlists, write reviews, and view
              recommendations.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isAuthenticated ? (
              <>
                <Link to="/recommendations" className="btn btn-primary">
                  My Recommendations
                </Link>
                <Link to="/watchlists" className="btn btn-secondary">
                  My Watchlists
                </Link>
              </>
            ) : (
              <Link to="/login" className="btn btn-primary">
                Sign In / Register
              </Link>
            )}
          </div>
        </div>

        {stats && (
          <div className="stats-strip">
            <div className="stat-box">
              <div className="stat-value">{stats.total_movies}</div>
              <div className="stat-label">Movies</div>
            </div>
            <div className="stat-box">
              <div className="stat-value">{stats.total_genres}</div>
              <div className="stat-label">Genres</div>
            </div>
            <div className="stat-box">
              <div className="stat-value">{stats.total_actors}</div>
              <div className="stat-label">Actors</div>
            </div>
            <div className="stat-box">
              <div className="stat-value">{stats.total_ratings}</div>
              <div className="stat-label">Ratings &amp; Reviews</div>
            </div>
            <div className="stat-box">
              <div className="stat-value">{stats.total_watchlists}</div>
              <div className="stat-label">Watchlists</div>
            </div>
          </div>
        )}
      </section>

      {topRated.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <div className="section-header">
            <div>
              <h2 className="section-title">Top 5 Highest-Rated Movies</h2>
              <p className="section-sub">Based on user ratings</p>
            </div>
          </div>
          <div className="top-rated-strip">
            {topRated.map((movie, idx) => (
              <Link key={movie.movie_id} to={`/movies/${movie.movie_id}`} className="top-rated-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span className="muted-text">#{idx + 1}</span>
                  <strong>{movie.average_rating?.toFixed(1)}/10</strong>
                </div>
                <div style={{ fontWeight: 'bold', color: '#0056b3' }}>{movie.title}</div>
                <div className="muted-text" style={{ marginTop: 3 }}>
                  {movie.release_year} | {movie.total_ratings}{' '}
                  {movie.total_ratings === 1 ? 'rating' : 'ratings'}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="filter-bar" aria-label="Movie search and filters">
        <div className="form-row">
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label htmlFor="movie-search">Search Title, Description, Actor, or Character</label>
            <input
              id="movie-search"
              className="input"
              type="text"
              placeholder="e.g. Interstellar, Batman, Tom Hanks, Sci-Fi..."
              value={filters.q}
              onChange={(e) => updateFilter('q', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="sort-select">Sort By</label>
            <select
              id="sort-select"
              className="select"
              value={filters.sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
            >
              <option value="rating_desc">Highest Rated</option>
              <option value="popular">Most Reviewed</option>
              <option value="year_desc">Newest Release</option>
              <option value="year_asc">Oldest Release</option>
              <option value="title_asc">Title (A–Z)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="min-rating">Min Rating</label>
            <select
              id="min-rating"
              className="select"
              value={filters.min_rating}
              onChange={(e) => updateFilter('min_rating', e.target.value)}
            >
              <option value="">Any Rating</option>
              <option value="9">9.0+</option>
              <option value="8.5">8.5+</option>
              <option value="8">8.0+</option>
              <option value="7">7.0+</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="min-year">Year From</label>
            <input
              id="min-year"
              className="input"
              type="number"
              min="1888"
              max="2100"
              placeholder="1990"
              value={filters.min_year}
              onChange={(e) => updateFilter('min_year', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="max-year">Year To</label>
            <input
              id="max-year"
              className="input"
              type="number"
              min="1888"
              max="2100"
              placeholder="2026"
              value={filters.max_year}
              onChange={(e) => updateFilter('max_year', e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
          <div className="genre-pills">
            <button
              type="button"
              className={`chip${filters.genre_id === '' ? ' active' : ''}`}
              onClick={() => updateFilter('genre_id', '')}
            >
              All Genres
            </button>
            {genres.map((g) => (
              <button
                key={g.genre_id}
                type="button"
                className={`chip${String(filters.genre_id) === String(g.genre_id) ? ' active' : ''}`}
                onClick={() =>
                  updateFilter('genre_id', String(filters.genre_id) === String(g.genre_id) ? '' : String(g.genre_id))
                }
              >
                {g.genre_name} ({g.movie_count})
              </button>
            ))}
          </div>

          <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>
      </section>

      {error && <div className="alert alert-error" style={{ marginBottom: 18 }}>{error}</div>}

      <div className="section-header">
        <h2 className="section-title">
          Movie Catalog {!loading && <span className="section-sub">({movies.length} results)</span>}
        </h2>
      </div>

      {loading ? (
        <div className="empty-state">Loading movies from PostgreSQL...</div>
      ) : movies.length === 0 ? (
        <div className="empty-state">
          <p>No movies matched your search criteria.</p>
          <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }} onClick={resetFilters}>
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="movie-grid">
          {movies.map((movie) => (
            <MovieCard key={movie.movie_id} movie={movie} />
          ))}
        </div>
      )}
    </div>
  );
}
