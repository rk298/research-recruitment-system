import React, { useCallback, useEffect, useState } from 'react';
import { api, errorText, useMessage } from '../api.js';
import '../dev2.css';

export default function Consent() {
  const [msg, show] = useMessage();
  const [studies, setStudies] = useState(null);   // null = still loading
  const [error, setError] = useState('');
  const [consents, setConsents] = useState({});   // study_id -> consent record

  const load = useCallback(async () => {
    const [sOk, sStatus, sData] = await api('/api/studies/');
    const [cOk, , cData] = await api('/api/consents/');
    if (!sOk) { setError(errorText(sStatus, sData)); return; }

    const map = {};
    if (cOk) (cData.results || cData).forEach(c => { map[c.study] = c; });
    setConsents(map);
    setError('');
    setStudies((sData.results || sData).filter(s => s.status === 'open'));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function give(studyId) {
    const [ok, status, data] = await api('/api/consents/', 'POST', { study: studyId });
    if (!ok) { show(errorText(status, data), 'err'); return; }
    show('Consent given.', 'ok');
    load();
  }

  async function withdraw(consentId) {
    const [ok, status, data] = await api('/api/consents/' + consentId + '/withdraw/', 'POST', {});
    if (!ok) { show(errorText(status, data), 'err'); return; }
    show('Consent withdrawn. Any application to this study has been withdrawn too.', 'ok');
    load();
  }

  let list;
  if (error) list = error;
  else if (studies === null) list = 'Loading…';
  else if (!studies.length) list = <p className="muted">No open studies.</p>;
  else list = studies.map(s => {
    const c = consents[s.study_id];
    const active = c && c.is_active;
    return (
      <div className="card" key={s.study_id}>
        <h3>{s.title}{' '}
          <span className="pill">{active ? 'consent given' : (c ? 'withdrawn' : 'not given')}</span></h3>
        <p className="muted">{s.description}</p>
        {active
          ? <button className="secondary" onClick={() => withdraw(c.consent_id)}>Withdraw consent</button>
          : <button onClick={() => give(s.study_id)}>Give consent</button>}
      </div>
    );
  });

  return (
    <div className="dev2">
      <div className={'msg ' + msg.kind}>{msg.text}</div>
      <h2>Consent</h2>
      <p className="muted">Giving consent lets you apply to a study. Withdrawing it also withdraws
        any application you have made to that study.</p>
      <div id="list">{list}</div>
    </div>
  );
}
