import React from 'react';
import {Link} from 'react-router-dom';
import {BookOpen, ClipboardList, Plus, Users} from 'lucide-react';
import {useData} from '../data/store';
import {formatDate} from '../utils/format';

export default function Dashboard() {
  const {studies, items, busy, error, applicantsError} = useData();
  // Demo statuses (Active, Recruiting) and Django statuses (open, allocated) that mean a study is running.
  const currentStudies = studies.filter((study) => ['active', 'recruiting', 'open', 'allocated'].includes(String(study.status).toLowerCase()));

  return <>
    <div className="page-heading"><div><p className="eyebrow">OVERVIEW</p><h1>Research dashboard</h1><p className="muted">Manage studies and review applicant information.</p></div><Link className="btn primary" to="/studies/new"><Plus size={17} aria-hidden="true" /> Create study</Link></div>
    {error && <div role="alert" className="alert">{error}</div>}
    {busy ? <p className="loading" role="status">Loading dashboard…</p> : <>
      <div className="stats" aria-label="Dashboard summary">
        <div className="stat"><BookOpen aria-hidden="true" /><strong>{studies.length}</strong><span>Total studies</span></div>
        <div className="stat"><ClipboardList aria-hidden="true" /><strong>{currentStudies.length}</strong><span>Active or recruiting</span></div>
        <div className="stat"><Users aria-hidden="true" /><strong>{applicantsError ? '—' : items.length}</strong><span>{applicantsError?.kind === 'auth' ? 'Applicants (sign in to view)' : 'Applicants'}</span></div>
      </div>
      <section className="panel">
        <div className="section-top"><h2>Recent studies</h2><Link to="/studies">View all studies</Link></div>
        {studies.length === 0 ? <div className="empty-state"><h3>No studies yet</h3><p>Create your first study to begin defining participant requirements.</p><Link className="btn secondary" to="/studies/new">Create study</Link></div> : <div className="table-scroll"><table><thead><tr><th scope="col">Study</th><th scope="col">Status</th><th scope="col">Session</th><th scope="col">Target</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{studies.slice(0, 5).map((study) => <tr key={study.id}><td>{study.title}</td><td><span className="tag">{study.status || 'Not set'}</span></td><td>{formatDate(study.sessionDate)}</td><td>{study.target ?? '—'}</td><td><Link to={`/studies/${study.id}`} aria-label={`View details for ${study.title}`}>View details</Link></td></tr>)}</tbody></table></div>}
      </section>
    </>}
  </>;
}
