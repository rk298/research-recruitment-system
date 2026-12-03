import React, { useEffect, useState } from 'react';
import { api, errorText, useMessage } from '../api.js';
import '../dev2.css';

export default function MyApplications() {
  const [msg, show] = useMessage();
  const [apps, setApps] = useState(null);   // null = still loading
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const [ok, status, data] = await api('/api/applications/');
      if (!ok) { setError(errorText(status, data)); return; }
      setApps(data.results || data);
    })();
  }, []);

  let list;
  if (error) list = error;
  else if (apps === null) list = 'Loading…';
  else if (!apps.length) list = <p className="muted">You have not applied to any studies yet.</p>;
  else list = apps.map(a => {
    const answers = Object.entries(a.eligibility_answers || {});
    return (
      <div className="card" key={a.application_id}>
        <h3>{a.study_title} <span className="pill">{a.status}</span></h3>
        <p className="muted">Applied {new Date(a.applied_at).toLocaleDateString()}</p>
        <p className="muted">Your answers: {answers.length
          ? answers.map(([q, ans], i) => (
              <React.Fragment key={i}>{i > 0 && <br />}{q} &rarr; {String(ans)}</React.Fragment>))
          : '—'}</p>
      </div>
    );
  });

  return (
    <div className="dev2">
      <div className={'msg ' + msg.kind}>{msg.text}</div>
      <h2>My applications</h2>
      <div id="list">{list}</div>
    </div>
  );
}
