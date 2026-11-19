import React from 'react';

// Plain form POST to Django's LoginView (same URL), exactly like the old template.
export default function Login({ csrf, hasError, username }) {
  return (
    <div className="box">
      <h2>Log in</h2>
      {hasError && <p className="err">Wrong username or password.</p>}
      <form method="post">
        <input type="hidden" name="csrfmiddlewaretoken" value={csrf} />
        <label htmlFor="id_username">Username</label>
        <input type="text" name="username" id="id_username" defaultValue={username} autoFocus autoCapitalize="none"
               autoComplete="username" maxLength={150} required />
        <label htmlFor="id_password">Password</label>
        <input type="password" name="password" id="id_password"
               autoComplete="current-password" required />
        <button type="submit">Log in</button>
      </form>
    </div>
  );
}
