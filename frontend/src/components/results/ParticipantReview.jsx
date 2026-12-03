import React, {useState} from 'react';
import {Check, UserMinus, X} from 'lucide-react';
import {formatDateTime} from '../../utils/format';
import {findAllocation, levelLabel, STATUS_LABELS} from '../../utils/results';

export function StatusBadge({status}) {
  return <span className={`badge badge-${status}`}>{STATUS_LABELS[status] || status}</span>;
}

const confirmText = {
  reject: (name) => `Reject ${name}? Their application will also be rejected.`,
  withdraw: (name) => `Withdraw ${name}? Django will look for a same-level replacement for this session.`
};

function ReviewActions({allocation, saving, onAction}) {
  const [pending, setPending] = useState(null);
  const name = allocation.participant_name || `Participant ${allocation.participant}`;

  if (pending) {
    return <div className="confirm-box" role="group" aria-label={`Confirm ${pending} for ${name}`}>
      <p>{confirmText[pending](name)}</p>
      <div className="row-actions">
        <button type="button" className="btn small reject" disabled={saving} onClick={() => { setPending(null); onAction(allocation, pending); }}>
          {pending === 'reject' ? `Yes, reject ${name}` : `Yes, withdraw ${name}`}
        </button>
        {/* Focus moves to Cancel so an accidental keypress does not complete the action. */}
        <button type="button" className="btn small secondary" autoFocus onClick={() => setPending(null)}>Cancel</button>
      </div>
    </div>;
  }

  return <div className="row-actions">
    {allocation.status === 'suggested' && <>
      <button type="button" className="btn small confirm" disabled={saving} onClick={() => onAction(allocation, 'confirm')} aria-label={`Confirm ${name}`}><Check size={15} aria-hidden="true" />Confirm</button>
      <button type="button" className="btn small reject" disabled={saving} onClick={() => setPending('reject')} aria-label={`Reject ${name}`}><X size={15} aria-hidden="true" />Reject</button>
    </>}
    {['suggested', 'confirmed'].includes(allocation.status) && <button type="button" className="btn small secondary" disabled={saving} onClick={() => setPending('withdraw')} aria-label={`Withdraw ${name}`}><UserMinus size={15} aria-hidden="true" />Withdraw</button>}
  </div>;
}

function matchingInfo(allocation, studyAllocations) {
  const parts = [allocation.matching_run ? `Suggested by run #${allocation.matching_run}` : 'Not linked to a matching run'];
  if (allocation.replaces) {
    const replaced = findAllocation(studyAllocations, allocation.replaces);
    parts.push(`replacement for ${replaced?.participant_name || `allocation #${allocation.replaces}`}`);
  }
  if (allocation.status === 'confirmed' && allocation.decided_at) parts.push(`confirmed ${formatDateTime(allocation.decided_at)}`);
  return parts.join(' · ');
}

export default function ParticipantReview({allocations, studyAllocations, savingId, onAction}) {
  const counts = allocations.reduce((totals, item) => ({...totals, [item.status]: (totals[item.status] || 0) + 1}), {});

  return <section className="panel" id="participants" aria-labelledby="participants-heading">
    <div className="section-top review-top">
      <h2 id="participants-heading">Selected participants</h2>
      {allocations.length > 0 && <ul className="review-counts" aria-label="Review progress">
        {Object.keys(STATUS_LABELS).filter((key) => counts[key]).map((key) => <li key={key}><StatusBadge status={key} /> {counts[key]}</li>)}
      </ul>}
    </div>
    {allocations.length ? <>
      <p className="muted small-text">Each suggestion has passed the study's eligibility criteria and the participant is available for the whole session, as checked by the Django matching service.</p>
      <div className="table-scroll" role="region" aria-label="Selected participants table" tabIndex="0">
        <table className="review-table">
          <thead><tr><th scope="col">Applicant</th><th scope="col">Review</th><th scope="col">Experience</th><th scope="col">Session</th><th scope="col">Matching information</th></tr></thead>
          <tbody>{allocations.map((allocation) => <tr key={allocation.allocation_id} className={`review-row row-${allocation.status}`}>
            <td className="name-cell"><strong>{allocation.participant_name || `Participant ${allocation.participant}`}</strong></td>
            <td className="review-cell">
              <StatusBadge status={allocation.status} />
              <ReviewActions allocation={allocation} saving={savingId !== null} onAction={onAction} />
            </td>
            <td>{levelLabel(allocation.participant_level)}</td>
            <td><span>{formatDateTime(allocation.session_starts_at)}</span>{allocation.session_ends_at && <span className="cell-note">until {formatDateTime(allocation.session_ends_at)}</span>}</td>
            <td className="cell-wide">{matchingInfo(allocation, studyAllocations)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </> : <div className="empty-state compact"><h3>No participants selected</h3><p>There are no suggested or confirmed allocations for this study.</p></div>}
  </section>;
}
