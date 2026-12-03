import React from 'react';
import {Link} from 'react-router-dom';
import {Plus} from 'lucide-react';
import {useData} from '../data/store';
import {formatDate} from '../utils/format';

export default function Studies() {
  const {studies, busy, error} = useData();
  return <>
    <div className="page-heading"><div><p className="eyebrow">STUDY MANAGEMENT</p><h1>Studies</h1><p className="muted">Browse research studies and their participant targets.</p></div><Link className="btn primary" to="/studies/new"><Plus size={17} aria-hidden="true" /> Create study</Link></div>
    {error && <div className="alert" role="alert">{error}</div>}
    {busy ? <p className="loading" role="status">Loading studies…</p> : studies.length ? <section className="card-grid" aria-label="Studies">{studies.map((study) => <article className="study-card" key={study.id}><div className="section-top"><span className="tag">{study.status || 'Not set'}</span><span className="muted">Target: {study.target ?? '—'}</span></div><h2>{study.title}</h2><p className="muted">{study.description || 'No description provided.'}</p><p><strong>Session:</strong> {formatDate(study.sessionDate)}{study.sessionTime ? ` at ${study.sessionTime}` : ''}{study.sessions?.length > 1 ? ` (+${study.sessions.length - 1} more)` : ''}</p><Link to={`/studies/${study.id}`} aria-label={`View details for ${study.title}`}>View study details <span aria-hidden="true">→</span></Link></article>)}</section> : <section className="panel empty-state"><h2>No studies available</h2><p>Create a study to define the session and participant targets.</p><Link className="btn secondary" to="/studies/new">Create study</Link></section>}
  </>;
}
