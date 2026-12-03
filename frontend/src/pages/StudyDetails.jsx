import React from 'react';
import {Link, useLocation, useParams} from 'react-router-dom';
import {useData} from '../data/store';
import SessionForm from '../components/SessionForm';
import {displayValue, formatDate} from '../utils/format';
import {describeSession, sessionsOf} from '../utils/studies';

function SessionList({sessions}) {
  if (!sessions.length) return <p className="muted">No sessions yet. Matching needs at least one session.</p>;
  return <ul className="session-list">{sessions.map((session) => <li key={session.id}>
    <strong>{describeSession(session)}</strong>
    {session.end && <span className="muted">Ends {session.endDate && session.endDate !== session.date ? `${formatDate(session.endDate)} ` : ''}{session.end}</span>}
    {session.capacity !== undefined && session.capacity !== null && session.capacity !== '' && <span className="muted">Capacity: {session.capacity}</span>}
  </li>)}</ul>;
}

export default function StudyDetails() {
  const {id} = useParams();
  const {state} = useLocation();
  const {studies, busy, error, addSession} = useData();
  const study = studies.find((item) => String(item.id) === String(id));

  if (busy) return <p className="loading" role="status">Loading study…</p>;
  if (!study) return <section className="panel empty-state"><h1>Study not found</h1><p>{error || 'This study does not exist or is no longer available.'}</p><Link className="btn secondary" to="/studies">Back to studies</Link></section>;

  return <>
    <div className="page-heading"><div><p className="eyebrow">STUDY DETAILS</p><h1>{study.title}</h1><p className="muted">{study.description || 'No description provided.'}</p></div><span className="tag">{study.status || 'Not set'}</span></div>
    {state?.sessionError && <div className="alert" role="alert"><strong>The study was created, but its session was not saved:</strong> {state.sessionError} Add the session below before running matching.</div>}
    <div className="detail-grid">
      <section className="panel"><h2>Study requirements</h2><dl className="details"><div><dt>Eligibility</dt><dd>{displayValue(study.eligibility)}</dd></div><div><dt>Target participants</dt><dd>{displayValue(study.target)}</dd></div></dl></section>
      <section className="panel"><h2>Experience-level targets</h2><dl className="details"><div><dt>Beginner</dt><dd>{displayValue(study.beginner)}</dd></div><div><dt>Intermediate</dt><dd>{displayValue(study.intermediate)}</dd></div><div><dt>Experienced</dt><dd>{displayValue(study.experienced)}</dd></div></dl></section>
    </div>
    <section className="panel" aria-labelledby="sessions-heading">
      <h2 id="sessions-heading">Sessions</h2>
      <SessionList sessions={sessionsOf(study)} />
      {addSession && <SessionForm onAdd={(values) => addSession(study.id, values)} />}
    </section>
    <div className="actions page-actions"><Link className="btn secondary" to="/studies">Back to studies</Link><Link className="btn primary" to={`/studies/${study.id}/results`}>View matching results</Link></div>
  </>;
}
