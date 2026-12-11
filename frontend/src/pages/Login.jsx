import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

export default function Login() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');

        try {
            const response = await fetch('/api/login/', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ username, password }),
            });

            const data = await response.json().catch(() => ({}));
            const userRole = (data.role || '').toLowerCase();

            if (response.ok) {
                if (data.token) {
                    localStorage.setItem('token', data.token);
                } else {
                    localStorage.removeItem('token');
                }
                localStorage.setItem('role', userRole);
                localStorage.setItem('username', username);
                localStorage.setItem('is_approved', String(Boolean(data.is_approved)));
                window.dispatchEvent(new Event('auth-changed')); 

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
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ACCOUNT ACCESS</p>
          <h1>Login</h1>
          <p className="muted">Sign in to access your workspace.</p>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="panel form-panel" style={{ maxWidth: '520px' }}>
        <h2>Login to Portal</h2>
        <p className="muted">Enter your username and password to continue.</p>

        <form onSubmit={handleLogin}>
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

          <button className="btn primary" type="submit">
            Login
          </button>
        </form>

        <p className="muted" style={{ marginTop: '14px' }}>
          <Link to="/forgot-password">Forgot password?</Link> ·{' '}
          <Link to="/register">Register</Link>
        </p>
      </div>
    </>
  );
}