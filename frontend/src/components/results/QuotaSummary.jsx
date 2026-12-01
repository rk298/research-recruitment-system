import React from 'react';
import {AlertTriangle, CheckCircle2} from 'lucide-react';
import {displayValue, formatDateTime, percentOf} from '../../utils/format';
import {algorithmLabel, quotaRows} from '../../utils/results';

export function ProgressBar({value, total, variant = ''}) {
  return <span className={`progress ${variant}`} aria-hidden="true"><span className="progress-fill" style={{width: `${percentOf(value, total)}%`}} /></span>;
}

export default function QuotaSummary({activeCount, run, quotas}) {
  const summary = run?.result_summary;
  const target = summary?.target;
  const filled = summary?.filled;
  const unfilled = Number.isFinite(target) && Number.isFinite(filled) ? Math.max(0, target - filled) : undefined;
  const hasShortfall = unfilled > 0;
  const explanations = run?.explanations || [];
  const rows = quotaRows(quotas, summary);

  return <>
    <div className="stats result-stats" aria-label="Allocation summary">
      <div className="stat"><strong>{activeCount}</strong><span>Selected participants</span></div>
      <div className="stat"><strong>{displayValue(filled, '—')}</strong><span>Filled positions</span></div>
      <div className={`stat ${hasShortfall ? 'stat-warning' : ''}`}><strong>{displayValue(unfilled, '—')}</strong><span>Unfilled positions</span></div>
      <div className="stat"><strong>{displayValue(target, '—')}</strong><span>Target participants</span></div>
    </div>

    <section className="panel" id="quota" aria-labelledby="quota-heading">
      <h2 id="quota-heading">Position summary</h2>
      {run ? <>
        <p className="muted small-text">From matching run #{run.run_id} ({algorithmLabel(run.algorithm)}) on {formatDateTime(run.created_at)}. Selected participants shows the allocations currently awaiting review or confirmed.</p>
        <div className="table-scroll" role="region" aria-label="Position summary table" tabIndex="0">
          <table>
            <thead><tr><th scope="col">Experience level</th><th scope="col">Quota</th><th scope="col">Filled</th><th scope="col">Shortfall</th><th scope="col">Quota progress</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.level}>
              <td>{row.label}</td>
              <td>{displayValue(row.target, '—')}</td>
              <td>{displayValue(row.filled, '—')}</td>
              <td>{row.shortfall > 0 ? <span className="text-warning">{row.shortfall}</span> : displayValue(row.shortfall, '—')}</td>
              <td><span className="progress-cell"><ProgressBar value={row.filled} total={row.target} /><span>{row.target ? `${percentOf(row.filled, row.target)}% filled` : 'No quota'}</span></span></td>
            </tr>)}</tbody>
          </table>
        </div>

        {unfilled !== undefined && <div className={`shortfall ${hasShortfall ? 'has-shortfall' : 'no-shortfall'}`}>
          {hasShortfall ? <AlertTriangle size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}
          <div>
            <h3>{hasShortfall ? `Shortfall: ${unfilled} of ${target} positions unfilled` : 'All positions filled'}</h3>
            {explanations.length > 0
              ? <ul>{explanations.map((item, index) => <li key={`${item.code}-${item.level || index}`}>{item.message}</li>)}</ul>
              : hasShortfall && <p>The backend did not explain the shortfall.</p>}
          </div>
        </div>}
      </> : <p className="muted">No matching run has been completed for this study yet.</p>}
    </section>
  </>;
}
