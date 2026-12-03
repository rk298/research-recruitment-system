import React from 'react';
import {UserMinus, UserPlus} from 'lucide-react';
import {formatDateTime} from '../../utils/format';
import {levelLabel} from '../../utils/results';
import ApiErrorMessage from '../ApiErrorMessage';
import {StatusBadge} from './ParticipantReview';

const nameOf = (allocation) => allocation?.participant_name || `Participant ${allocation?.participant}`;

function WithdrawalCard({allocation, replacement, explanations}) {
  return <article className="withdrawal-card">
    <div className="withdrawal-side">
      <p className="card-label"><UserMinus size={16} aria-hidden="true" /> Withdrawn</p>
      <h3>{nameOf(allocation)}</h3>
      <dl className="mini-details">
        <div><dt>Level</dt><dd>{levelLabel(allocation.participant_level)}</dd></div>
        <div><dt>Session</dt><dd>{formatDateTime(allocation.session_starts_at)}</dd></div>
        <div><dt>Withdrawn</dt><dd>{formatDateTime(allocation.decided_at)}</dd></div>
      </dl>
    </div>
    <span className="withdrawal-arrow" aria-hidden="true">→</span>
    <div className="withdrawal-side replacement-side">
      <p className="card-label"><UserPlus size={16} aria-hidden="true" /> Replacement recommendation</p>
      {replacement ? <>
        <h3>{nameOf(replacement)}</h3>
        <StatusBadge status={replacement.status} />
        {replacement.status === 'suggested' && <p className="muted">Review this recommendation in Selected participants.</p>}
      </> : <>
        <p className="muted">{explanations.length ? explanations.map((item) => item.message).join(' ') : 'No replacement was recommended.'}</p>
        <StatusBadge status={allocation.status} />
      </>}
    </div>
  </article>;
}

export default function WithdrawalReplacement({withdrawals, latestOutcome, error}) {
  const outcomeReplacement = latestOutcome?.replacement;
  return <section className="panel" id="withdrawals" aria-labelledby="withdrawals-heading">
    <h2 id="withdrawals-heading">Withdrawals and replacements</h2>
    <p className="muted small-text">When a participant is withdrawn, Django automatically recommends a same-level participant who is eligible and available for that session, in application order.</p>

    {latestOutcome && <div className={`shortfall ${outcomeReplacement ? 'no-shortfall' : 'has-shortfall'}`}>
      {outcomeReplacement ? <UserPlus size={20} aria-hidden="true" /> : <UserMinus size={20} aria-hidden="true" />}
      <div>
        <h3>Latest withdrawal: {nameOf(latestOutcome.withdrawn_allocation)}</h3>
        <p>{outcomeReplacement
          ? `${nameOf(outcomeReplacement)} is recommended as a replacement and is awaiting your review.`
          : (latestOutcome.explanations || []).map((item) => item.message).join(' ') || 'No replacement was recommended.'}</p>
      </div>
    </div>}

    <ApiErrorMessage error={error} title="Withdrawal records could not be loaded" />
    {!error && (withdrawals.length
      ? <div className="withdrawal-list">{withdrawals.map((item) => <WithdrawalCard key={item.allocation.allocation_id} {...item} />)}</div>
      : <p className="muted">No withdrawals have been recorded for this study.</p>)}
  </section>;
}
