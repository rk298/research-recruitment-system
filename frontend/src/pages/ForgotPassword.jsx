import React, { useState } from 'react';
import { Link } from 'react-router-dom';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const handlePasswordResetRequest = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');

        try {
            const response= await fetch('http://127.0.0.1:8000/api/passwod-reset/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ email })
            });

            const data = await response.json().catch(() => ({}));

            if (response.ok) {
                setMessage('Password reset instrucions have been sent to youe email.');
            } else {
                setError(data.detail || 'Failed to send password reset request.');
            }
        } catch {
            setError('Connection error during password reset request.');
        }
    };

    return (
    <div>
      <header className="app-header">
        <div>
          <h1>Research Participant App</h1>
          <p>Account recovery – request a password reset link.</p>
        </div>
      </header>

      <main className="app-main">
        <h2>Forgot password</h2>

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
          <h3>Reset your password</h3>
          <p className="small-note">
            Enter your account email address below and we will send instructions to reset your
            password.
          </p>

          <form onSubmit={handlePasswordResetRequest}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="resetEmail">Email address</label>
                <input
                  id="resetEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <button className="btn primary" type="submit">
              Send Reset Link
            </button>
          </form>

          <p className="small-note" style={{ marginTop: '14px' }}>
            <Link to="/login">Back to Login</Link>
          </p>
        </div>
      </main>

      <footer className="app-footer">
        Research recruitment portal – account recovery.
      </footer>
    </div>
  );
}