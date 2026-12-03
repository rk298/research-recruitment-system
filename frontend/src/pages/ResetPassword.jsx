import React, { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:8000/api';

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const tokenFromUrl = searchParams.get('token') || '';

    const [token, setToken] = useState(tokenFromUrl);
    const [newPassword, setNewPassword] = useState('');
    const [message, setMessage] = useState('')
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleResetSubmit = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');

        try {
            const response = await fetch('http://127.0.0.1:8000/api/password-reset/confirm/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',  
                },
                body: JSON.stringify({
                    token,
                    new_password: newPassword
                })
            });

            const data = await response.json().catch(() => ({}));

            if (response.ok) {
                setMessage('Password successfully reset! Redirectly to login...');
                setTimeout(() => {
                    navigate('/login');
                }, 2000);
            } else {
                setError(data.detail || 'Failed to reset password. Invalid or expired token.');
            }
        } catch (err) {
            setError('Connection error during password reset.');
        }
    
    };

    return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Account recovery – set a new password using your reset token.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Set new password</h2>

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
          <h3>Reset password</h3>
          <p className="small-note">
            Enter your reset token and choose a new password for your account.
          </p>

          <form onSubmit={handleResetSubmit}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="resetToken">Reset token</label>
                <input
                  id="resetToken"
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste reset token from email"
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="newPassword">New password</label>
                <input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button className="btn primary" type="submit">
              Update Password
            </button>
          </form>

          <p className="small-note" style={{ marginTop: '14px' }}>
            <Link to="/login">Back to Login</Link>
          </p>
        </div>
      </main>

      <footer className="app-footer">
        Research recruitment portal – password reset.
      </footer>
    </div>
  );
}