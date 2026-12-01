import React, {useState} from 'react';
import {GitCompare} from 'lucide-react';
import {displayValue} from '../../utils/format';
import {LEVELS, levelLabel} from '../../utils/results';
import ApiErrorMessage from '../ApiErrorMessage';
import {ProgressBar} from './QuotaSummary';

const sides = [['optimizer', 'Optimiser (OR-Tools)', ''], ['fcfs', 'First come, first served', 'fcfs']];

function FilledCell({value, total, variant}) {
  return <td><span className="progress-cell"><ProgressBar value={value} total={total} variant={variant} /><span>{displayValue(value, '—')} of {displayValue(total, '—')}</span></span></td>;
}

function SideDetails({label, side}) {
  const explanations = side?.explanations || [];
  const assignments = side?.assignments || [];
  return <div className="compare-side">
    <h3>{label}</h3>
    {explanations.length ? <ul className="compact-list">{explanations.map((item, index) => <li key={`${item.code}-${item.level || index}`}>{item.message}</li>)}</ul> : <p className="muted">No shortfall explanations.</p>}
    <details>
      <summary>{assignments.length} proposed new {assignments.length === 1 ? 'assignment' : 'assignments'}</summary>
      {assignments.length ? <ul className="compact-list">{assignments.map((item) => <li key={item.application_id}>{item.participant_name} · {levelLabel(item.level)}</li>)}</ul> : <p className="muted">None.</p>}
    </details>
  </div>;
}

export default function FcfsComparison({quotas, onLoad}) {
  const [comparison, setComparison] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setComparison(await onLoad());
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }

  const total = (key, field) => comparison?.[key]?.summary?.[field];

  return <section className="panel" id="comparison" aria-labelledby="comparison-heading">
    <div className="section-top">
      <h2 id="comparison-heading">FCFS comparison</h2>
      <button type="button" className="btn secondary small" onClick={load} disabled={loading}><GitCompare size={15} aria-hidden="true" />{loading ? 'Comparing…' : comparison ? 'Refresh comparison' : 'Compare with FCFS'}</button>
    </div>
    <p className="muted small-text">A dry run on the Django server comparing the optimiser with first come, first served. It does not create runs or change allocations.</p>
    {loading && <p className="loading" role="status">Loading comparison…</p>}
    <ApiErrorMessage error={error} title="Comparison unavailable" />
    {comparison && <>
      <div className="table-scroll" role="region" aria-label="FCFS comparison table" tabIndex="0">
        <table className="compare-table">
          <thead><tr><th scope="col">Experience level</th>{sides.map(([key, label]) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
          <tbody>
            {LEVELS.map((level) => <tr key={level}>
              <td>{levelLabel(level)}</td>
              {sides.map(([key, , variant]) => <FilledCell key={key} value={comparison[key]?.summary?.filled_by_level?.[level]} total={quotas?.[level]} variant={variant} />)}
            </tr>)}
            <tr className="total-row">
              <td>Total</td>
              {sides.map(([key, , variant]) => <FilledCell key={key} value={total(key, 'filled')} total={total(key, 'target')} variant={variant} />)}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="compare-grid">{sides.map(([key, label]) => <SideDetails key={key} label={label} side={comparison[key]} />)}</div>
    </>}
  </section>;
}
