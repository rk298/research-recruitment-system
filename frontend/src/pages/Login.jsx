import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function Login() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');

        try {
            const response = await fetch('http://127.0.0.1:8000/api/login/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username, password }),
            });

            const data = await response.json().catch(() => ({}));
            const userRole = (data.role || '').toLowerCase();

            if (response.ok) {
                localStorage.setItem('token', data.token);
                localStorage.setItem('role', userRole);
                localStorage.setItem('username', username);
                localStorage.setItem('is_approved', String(Boolean(data.is_approved)));

                if (userRole === 'researcher') {
                    navigate('/researcher-dashboard');
                } else if (userRole === 'participant') {
                    navigate('/participant-dashboard');
                } else if (userRole === 'admin') {
                    navigate('/admin-approvals');
                } else {
                    navigate('/');
                }
            } else {
                setError(data.message || 'Login failed');
            }
        } catch (err) {
            setError('An error occurred during login');
        }
    };

    return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Sign in to access your workspace.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Login</h2>

        {error && (
          <div className="banner bad" role="alert">
            {error}
          </div>
        )}

        <div className="box" style={{ maxWidth: '520px' }}>
          <h3>Login to Portal</h3>
          <p className="small-note">
            Enter your username and password to continue.
          </p>

          <form onSubmit={handleLogin}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="loginUsername">Username</label>
                <input
                  id="loginUsername"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="loginPassword">Password</label>
                <input
                  id="loginPassword"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button className="btn primary" type="submit">
              Login
            </button>
          </form>

          <p className="small-note" style={{ marginTop: '14px' }}>
            <Link to="/forgot-password">Forgot password?</Link>
          </p>
        </div>
      </main>

      <footer className="app-footer">
        Research recruitment portal – sign in.
      </footer>
    </div>
  );
}