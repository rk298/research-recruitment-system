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
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ACCOUNT RECOVERY</p>
          <h1>Forgot password</h1>
          <p className="muted">Request a password reset link for your account.</p>
        </div>
      </div>

      {message && (
        <div className="alert" role="status">
          {message}
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="panel form-panel" style={{ maxWidth: '520px' }}>
        <h2>Reset your password</h2>
        <p className="muted">
          Enter your account email address below and we will send instructions to reset your
          password.
        </p>

        <form onSubmit={handlePasswordResetRequest}>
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

          <button className="btn primary" type="submit">
            Send Reset Link
          </button>
        </form>

        <p className="muted" style={{ marginTop: '14px' }}>
          <Link to="/login">Back to Login</Link>
        </p>
      </div>
    </>
  );
}