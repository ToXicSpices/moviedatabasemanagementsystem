import React, { useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import Toast from './components/Toast';
import { AuthProvider } from './context/AuthContext';
import ActorsPage from './pages/ActorsPage';
import AdminPage from './pages/AdminPage';
import DiscoverPage from './pages/DiscoverPage';
import LoginPage from './pages/LoginPage';
import MovieDetailPage from './pages/MovieDetailPage';
import ProfilePage from './pages/ProfilePage';
import RecommendationsPage from './pages/RecommendationsPage';
import WatchlistsPage from './pages/WatchlistsPage';

export default function App() {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="app-shell">
          <Navbar />
          <main className="main-content">
            <Routes>
              <Route path="/" element={<DiscoverPage />} />
              <Route path="/movies/:movieId" element={<MovieDetailPage showToast={showToast} />} />
              <Route path="/actors" element={<ActorsPage />} />
              <Route path="/actors/:actorId" element={<ActorsPage />} />
              <Route path="/watchlists" element={<WatchlistsPage showToast={showToast} />} />
              <Route path="/recommendations" element={<RecommendationsPage />} />
              <Route path="/profile" element={<ProfilePage showToast={showToast} />} />
              <Route path="/admin" element={<AdminPage showToast={showToast} />} />
              <Route path="/login" element={<LoginPage showToast={showToast} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Toast toast={toast} onClose={() => setToast(null)} />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
