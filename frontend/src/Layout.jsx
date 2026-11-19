import React, { useCallback, useState } from 'react';

// Shared header + message box used by every logged-in page.
export default function Layout({ username, csrf, logoutUrl, children }) {
  const [msg, setMsg] = useState({ text: '', kind: '' });

  const show = useCallback((text, kind) => {
    setMsg({ text, kind });
    window.scrollTo(0, 0);
  }, []);

  return (
    <>
      <header>
        <a href="/">Browse studies</a>
        <a href="/studies/new/">Create study</a>
        <a href="/consent/">Consent</a>
        <a href="/my-applications/">My applications</a>
        <span style={{ float: 'right' }}>
          {username} &middot;{' '}
          {/* Django 5+ only allows logout via POST */}
          <form method="post" action={logoutUrl} style={{ display: 'inline' }}>
            <input type="hidden" name="csrfmiddlewaretoken" value={csrf} />
            <button type="submit"
                    style={{ background: 'none', border: 0, color: '#fff', padding: 0, margin: 0,
                             textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>
              Log out
            </button>
          </form>
        </span>
      </header>
      <main>
        <div className={'msg ' + msg.kind}>{msg.text}</div>
        {children(show)}
      </main>
    </>
  );
}
