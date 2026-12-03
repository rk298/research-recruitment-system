import React, { useCallback, useEffect, useState } from 'react';
import { api, errorText, useMessage } from '../api.js';
import '../dev2.css';

export default function BrowseStudies() {
  const [msg, show] = useMessage();
  const [studies, setStudies] = useState(null);   // null = still loading
  const [error, setError] = useState('');
  const [consents, setConsents] = useState({});   // study_id -> consent record
  const [answers, setAnswers] = useState({});     // study_id -> { question: answer }

  const load = useCallback(async () => {
    const [cOk, , cData] = await api('/api/consents/');
    const map = {};
    if (cOk) (cData.results || cData).forEach(c => { map[c.study] = c; });
    setConsents(map);

    const [ok, status, data] = await api('/api/studies/');
    if (!ok) { setError(errorText(status, data)); return; }
    setError('');
    setAnswers({});
    setStudies((data.results || data).filter(s => s.status === 'open'));
  }, []);

  useEffect(() => { load(); }, [load]);

  function setAnswer(studyId, question, value) {
    setAnswers(prev => ({ ...prev, [studyId]: { ...prev[studyId], [question]: value } }));
  }

  async function giveConsent(studyId) {
    const [ok, status, data] = await api('/api/consents/', 'POST', { study: studyId });
    if (!ok) { show(errorText(status, data), 'err'); return; }
    show('Consent given. You can now apply.', 'ok');
    load();
  }

  async function apply(study) {
    const given = answers[study.study_id] || {};
    const payload = {};
    (study.eligibility_criteria || []).forEach(c => { payload[c.question] = given[c.question] || ''; });
    const [ok, status, data] = await api('/api/applications/', 'POST', {
      study: study.study_id, eligibility_answers: payload,
    });
    if (status === 409) { show('You have already applied to this study.', 'err'); return; }
    if (!ok) { show(errorText(status, data), 'err'); return; }
    show('Application submitted.', 'ok');
  }

  let list;
  if (error) list = error;
  else if (studies === null) list = 'Loading…';
  else if (!studies.length) list = <p className="muted">No open studies right now.</p>;
  else list = studies.map(s => {
    const consent = consents[s.study_id];
    const hasConsent = consent && consent.is_active;
    return (
      <div className="card" key={s.study_id}>
        <h3>{s.title} <span className="pill">{s.total_participants} needed</span></h3>
        <p>{s.description}</p>
        <p className="muted">Targets: {Object.entries(s.experience_target || {})
          .map(([k, v]) => k + ' ' + v).join(', ')}</p>
        {hasConsent ? (
          <>
            {(s.eligibility_criteria || []).map((c, i) => (
              <label key={i}>{c.question}
                <input placeholder="your answer"
                       value={(answers[s.study_id] || {})[c.question] || ''}
                       onChange={e => setAnswer(s.study_id, c.question, e.target.value)} />
              </label>
            ))}
            <button onClick={() => apply(s)}>Apply</button>
          </>
        ) : (
          <>
            <p className="muted">Consent not given yet.</p>
            <button className="secondary" onClick={() => giveConsent(s.study_id)}>Give consent</button>
          </>
        )}
      </div>
    );
  });

  return (
    <div className="dev2">
      <div className={'msg ' + msg.kind}>{msg.text}</div>
      <h2>Open studies</h2>
      <p className="muted">You must give consent for a study before you can apply to it.</p>
      <div id="list">{list}</div>
    </div>
  );
}
