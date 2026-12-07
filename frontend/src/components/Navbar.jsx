import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">
          Movie Recommendation System
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Movies
          </NavLink>
          <NavLink to="/actors" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Actors
          </NavLink>
          <NavLink to="/watchlists" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Watchlists
          </NavLink>
          <NavLink to="/recommendations" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Recommendations
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              Admin
            </NavLink>
          )}
        </nav>

        <div className="nav-user">
          {isAuthenticated ? (
            <>
              <Link to="/profile" className="user-pill" title="View profile and ratings">
                {user.name}
                <span className={`role-badge ${user.role}`}>{user.role}</span>
              </Link>
              <button type="button" className="btn btn-sm" onClick={handleLogout}>
                Sign Out
              </button>
            </>
          ) : (
            <Link to="/login" className="btn btn-primary btn-sm">
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
