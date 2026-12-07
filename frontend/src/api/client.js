const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_STORAGE_KEY = 'mrs_access_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    let message = 'Request failed.';
    if (data?.detail) {
      if (typeof data.detail === 'string') {
        message = data.detail;
      } else if (Array.isArray(data.detail)) {
        message = data.detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
      }
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}

function toQueryString(params) {
  const sp = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  // System
  health: () => request('/api/health'),

  // Auth
  register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/api/auth/me'),
  updateMe: (payload) => request('/api/auth/me', { method: 'PUT', body: JSON.stringify(payload) }),

  // Movies & Catalog
  getStats: () => request('/api/movies/stats'),
  getTopRated: (limit = 5) => request(`/api/movies/top-rated${toQueryString({ limit })}`),
  getMovies: (filters = {}) => request(`/api/movies${toQueryString(filters)}`),
  getMovieDetail: (movieId) => request(`/api/movies/${movieId}`),
  getGenres: () => request('/api/genres'),
  getActors: (q = '') => request(`/api/actors${toQueryString({ q })}`),
  getActorDetail: (actorId) => request(`/api/actors/${actorId}`),

  // Watchlists
  getWatchlists: () => request('/api/watchlists'),
  createWatchlist: (name) => request('/api/watchlists', { method: 'POST', body: JSON.stringify({ name }) }),
  renameWatchlist: (watchlistId, name) =>
    request(`/api/watchlists/${watchlistId}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  deleteWatchlist: (watchlistId) =>
    request(`/api/watchlists/${watchlistId}`, { method: 'DELETE' }),
  addMovieToWatchlist: (watchlistId, movie_id, status = 'planned') =>
    request(`/api/watchlists/${watchlistId}/movies`, {
      method: 'POST',
      body: JSON.stringify({ movie_id, status }),
    }),
  updateWatchlistMovieStatus: (watchlistId, movieId, status) =>
    request(`/api/watchlists/${watchlistId}/movies/${movieId}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  removeMovieFromWatchlist: (watchlistId, movieId) =>
    request(`/api/watchlists/${watchlistId}/movies/${movieId}`, { method: 'DELETE' }),

  // Ratings & Reviews
  getMyRatings: () => request('/api/ratings/me'),
  upsertRating: (movieId, payload) =>
    request(`/api/movies/${movieId}/rating`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteMyRating: (movieId) =>
    request(`/api/movies/${movieId}/rating`, { method: 'DELETE' }),

  // Recommendations
  getRecommendations: (limit = 10) =>
    request(`/api/recommendations${toQueryString({ limit })}`),

  // Admin Operations
  adminCreateMovie: (payload) =>
    request('/api/admin/movies', { method: 'POST', body: JSON.stringify(payload) }),
  adminUpdateMovie: (movieId, payload) =>
    request(`/api/admin/movies/${movieId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  adminDeleteMovie: (movieId) =>
    request(`/api/admin/movies/${movieId}`, { method: 'DELETE' }),

  adminCreateGenre: (genre_name) =>
    request('/api/admin/genres', { method: 'POST', body: JSON.stringify({ genre_name }) }),
  adminUpdateGenre: (genreId, genre_name) =>
    request(`/api/admin/genres/${genreId}`, { method: 'PUT', body: JSON.stringify({ genre_name }) }),
  adminDeleteGenre: (genreId) =>
    request(`/api/admin/genres/${genreId}`, { method: 'DELETE' }),

  adminCreateActor: (payload) =>
    request('/api/admin/actors', { method: 'POST', body: JSON.stringify(payload) }),
  adminUpdateActor: (actorId, payload) =>
    request(`/api/admin/actors/${actorId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  adminDeleteActor: (actorId) =>
    request(`/api/admin/actors/${actorId}`, { method: 'DELETE' }),

  adminGetReviews: () => request('/api/admin/reviews'),
  adminDeleteReview: (userId, movieId) =>
    request(`/api/admin/reviews/${userId}/${movieId}`, { method: 'DELETE' }),

  adminGetUsers: () => request('/api/admin/users'),
  adminCreateUser: (payload) =>
    request('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) }),
  adminUpdateUser: (userId, payload) =>
    request(`/api/admin/users/${userId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  adminDeleteUser: (userId) =>
    request(`/api/admin/users/${userId}`, { method: 'DELETE' }),
};
