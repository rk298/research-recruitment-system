import React from 'react';
import {displayValue, formatDateTime} from '../../utils/format';
import {algorithmLabel, LEVELS, levelLabel} from '../../utils/results';
import ApiErrorMessage from '../ApiErrorMessage';

function runSummary(run) {
  const summary = run.result_summary || {};
  if (run.algorithm === 'replacement') {
    return `Withdrawal of allocation #${displayValue(summary.withdrawn_allocation_id, '?')}: ${summary.replacement_found ? 'replacement recommended' : 'no replacement found'}`;
  }
  return `${displayValue(summary.filled, '—')} of ${displayValue(summary.target, '—')} filled · ${displayValue(summary.new_suggestions, 0)} new suggestions · ${displayValue(summary.confirmed_retained, 0)} confirmed retained`;
}

function requirementText(requirements) {
  const targets = requirements?.experience_target || {};
  const quotas = LEVELS.map((level) => `${levelLabel(level)} ${targets[level] ?? 0}`).join(', ');
  return `${displayValue(requirements?.total_participants, '—')} participants (${quotas})`;
}

export default function MatchingHistory({history, error}) {
  const runs = history?.matching_runs || [];
  const changes = history?.requirement_changes || [];

  return <section className="panel" id="history" aria-labelledby="history-heading">
    <h2 id="history-heading">Matching history</h2>
    <ApiErrorMessage error={error} title="History could not be loaded" />
    {!error && <>
      <h3 className="subheading first">Matching runs</h3>
      {runs.length ? <ol className="history-list">{runs.map((run, index) => <li key={run.run_id} className={index === 0 ? 'current' : ''} aria-current={index === 0 ? 'true' : undefined}>
        <div className="history-top">
          <h4>Run #{run.run_id} · {formatDateTime(run.created_at)}</h4>
          <span className="badge badge-neutral">{algorithmLabel(run.algorithm)}</span>
          {index === 0 && <span className="badge badge-confirmed">Latest</span>}
        </div>
        <p className="history-meta">{runSummary(run)}</p>
        {run.explanations?.length > 0 && <ul className="compact-list muted">{run.explanations.map((item, itemIndex) => <li key={`${item.code}-${item.level || itemIndex}`}>{item.message}</li>)}</ul>}
      </li>)}</ol> : <p className="muted">No matching runs have been recorded.</p>}

      <h3 className="subheading">Requirement changes</h3>
      {changes.length ? <ul className="change-list">{changes.map((change) => <li key={change.change_id}>
        <strong>{formatDateTime(change.changed_at)}</strong>
        <span>{requirementText(change.previous_requirements)} → {requirementText(change.new_requirements)}</span>
        <span className="muted">Reason: {change.reason || 'Not given'}</span>
      </li>)}</ul> : <p className="muted">No requirement changes have been recorded.</p>}
    </>}
  </section>;
}
