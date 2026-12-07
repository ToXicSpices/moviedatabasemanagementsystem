import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Demo Admin', email: 'admin@example.com', password: 'Admin123!', role: 'admin' },
  { label: 'Revanth', email: 'revanth@example.com', password: 'User123!', role: 'user' },
  { label: 'Shreyas', email: 'shreyas@example.com', password: 'User123!', role: 'user' },
  { label: 'Kartick', email: 'kartick@example.com', password: 'User123!', role: 'user' },
  { label: 'Rowanth', email: 'rowanth@example.com', password: 'User123!', role: 'user' },
];

export default function LoginPage({ showToast }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password);
        showToast(`Welcome back, ${loggedUser.name}!`);
        navigate(loggedUser.role === 'admin' ? '/admin' : '/');
      } else {
        const newUser = await register(name, email, password);
        showToast(`Account created! Welcome, ${newUser.name}.`);
        navigate('/');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (acct) => {
    setMode('login');
    setEmail(acct.email);
    setPassword(acct.password);
    setError('');
    setSubmitting(true);
    try {
      const loggedUser = await login(acct.email, acct.password);
      showToast(`Signed in as ${loggedUser.name} (${loggedUser.role}).`);
      navigate(loggedUser.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 680, margin: '12px auto' }}>
      <section className="panel">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn${mode === 'login' ? ' active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`tab-btn${mode === 'register' ? ' active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create Account
          </button>
        </div>

        <h1 className="page-title" style={{ fontSize: 20 }}>
          {mode === 'login' ? 'Sign In' : 'Create Account'}
        </h1>
        <p className="page-subtitle" style={{ marginBottom: 14 }}>
          {mode === 'login'
            ? 'Sign in to access your watchlists, ratings, reviews, and recommendations.'
            : 'Register as a user to create watchlists, rate movies, and get recommendations.'}
        </p>

        {error && <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div>}

        <form className="form-grid" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Full Name</label>
              <input
                id="auth-name"
                className="input"
                type="text"
                placeholder="Jane Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email Address</label>
            <input
              id="auth-email"
              className="input"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              className="input"
              type="password"
              placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={mode === 'register' ? 6 : 1}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Register & Sign In'}
          </button>
        </form>
      </section>

      <section className="panel" style={{ marginTop: 20 }}>
        <h2 className="section-title" style={{ fontSize: '1.05rem' }}>
          Demo &amp; Testing Accounts (Seeded in PostgreSQL)
        </h2>
        <p className="section-sub" style={{ marginTop: 4 }}>
          Click any seeded Phase 2 account below to sign in immediately for testing or demonstration.
        </p>

        <div className="demo-grid">
          {DEMO_ACCOUNTS.map((acct) => (
            <button
              key={acct.email}
              type="button"
              className="demo-card"
              onClick={() => quickLogin(acct)}
              disabled={submitting}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{acct.label}</strong>
                <span className={`role-badge ${acct.role}`}>{acct.role}</span>
              </div>
              <div className="muted-text" style={{ marginTop: 3 }}>
                {acct.email}
              </div>
              <div className="muted-text" style={{ marginTop: 2 }}>
                Password: {acct.password}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
