import React from 'react';
import {useData} from '../data/store';
import ApiErrorMessage from '../components/ApiErrorMessage';
import {applicantName, displayValue, formatDate} from '../utils/format';

function eligibilityLabel(applicant) {
  if (typeof applicant.eligible === 'boolean') return applicant.eligible ? 'Eligible' : 'Review needed';
  return applicant.eligibilityStatus || applicant.eligibility_status || 'Not assessed';
}

export default function Applicants() {
  const {items, busy, applicantsError} = useData();
  return <>
    <div className="page-heading"><div><p className="eyebrow">PARTICIPANT POOL</p><h1>Applicants</h1><p className="muted">Review eligibility, experience and availability.</p></div></div>
    <ApiErrorMessage error={applicantsError} title="Applicants could not be loaded" />
    <section className="panel">
      {busy ? <p className="loading" role="status">Loading applicants…</p> : applicantsError ? <p className="muted">Applicant records are unavailable until the problem above is resolved.</p> : items.length ? <><p className="record-count">{items.length} {items.length === 1 ? 'applicant' : 'applicants'}</p><div className="table-scroll"><table><thead><tr><th scope="col">Applicant</th><th scope="col">Contact</th><th scope="col">Experience</th><th scope="col">Available date</th><th scope="col">Eligibility</th></tr></thead><tbody>{items.map((applicant) => <tr key={applicant.id}><td><strong>{applicantName(applicant)}</strong></td><td>{displayValue(applicant.email, 'Not provided')}</td><td>{displayValue(applicant.experience)}</td><td>{formatDate(applicant.available || applicant.availableDate || applicant.available_date)}</td><td><span className="tag">{eligibilityLabel(applicant)}</span></td></tr>)}</tbody></table></div></> : <div className="empty-state"><h2>No applicants found</h2><p>Applicant records will appear here when they are supplied by the participant data source.</p></div>}
    </section>
  </>;
}
