import React, {useState} from 'react';
import {Play} from 'lucide-react';
import ApiErrorMessage from '../ApiErrorMessage';

export default function RunMatching({mock, running, error, onRun}) {
  const [algorithm, setAlgorithm] = useState('optimizer');

  function submit(event) {
    event.preventDefault();
    onRun(algorithm);
  }

  return <section className="panel run-panel" aria-labelledby="run-heading">
    <h2 id="run-heading">Run matching</h2>
    <form className="run-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="algorithm">Algorithm</label>
        <select id="algorithm" value={algorithm} onChange={(event) => setAlgorithm(event.target.value)} disabled={mock || running} aria-describedby="run-hint">
          <option value="optimizer">Optimiser (OR-Tools)</option>
          <option value="fcfs">First come, first served</option>
        </select>
      </div>
      <button type="submit" className="btn primary" disabled={mock || running}><Play size={16} aria-hidden="true" />{running ? 'Running…' : 'Run matching'}</button>
    </form>
    <p id="run-hint" className="hint">
      {mock
        ? 'Demo mode cannot run matching. Connect the Django API to create a real run.'
        : 'Matching runs on the Django server. A new run rejects earlier unconfirmed suggestions and keeps confirmed allocations.'}
    </p>
    <ApiErrorMessage error={error} title="Matching was not run" />
  </section>;
}
