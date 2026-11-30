import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function RegisterPage() {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('participant');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const navigate = useNavigate();

    const handleRegister = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');

        try {
            const response = await fetch('http://127.0.0.1:8000/api/register/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    username,
                    email,
                    password,
                    role
                })
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('Registration successful! Redirecting to login...');
                setTimeout(() => {
                    navigate('/login');
                }, 2000);
            } else {
                const errString = typeof data === 'object'
                    ? Object.entries(data).map(([k, v]) => `${k}: ${v}`).join(' | ')
                    : 'Registration failed.';
                setError(errString);
            }
        } catch (err) {
            setError('Connection error during registration.');
        }
    };
    
    return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Create an account – register as a participant or researcher.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Create an account</h2>

        {message && (
          <div className="banner good" role="status">
            {message}
          </div>
        )}
        {error && (
          <div className="banner bad" role="alert">
            {error}
          </div>
        )}

        <div className="box" style={{ maxWidth: '520px' }}>
          <h3>Account registration</h3>
          <p className="small-note">
            Complete the details below. Researcher accounts may require admin approval before full access.
          </p>

          <form onSubmit={handleRegister}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="registerUsername">Username</label>
                <input
                  id="registerUsername"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="registerEmail">Email address</label>
                <input
                  id="registerEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="registerPassword">Password</label>
                <input
                  id="registerPassword"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="registerRole">Account role</label>
                <select
                  id="registerRole"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="participant">Participant</option>
                  <option value="researcher">Researcher</option>
                </select>
              </div>
            </div>

            <button className="btn primary" type="submit">
              Register
            </button>
          </form>

          <p className="small-note" style={{ marginTop: '14px' }}>
            Already have an account? <Link to="/login">Log in here</Link>
          </p>
        </div>
      </main>

      <footer className="app-footer">
        Research recruitment portal – account registration.
      </footer>
    </div>
  );
}