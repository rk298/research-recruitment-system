import React, {useEffect, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {useData} from '../data/store';
import {formatDateTime} from '../utils/format';
import {algorithmLabel, allocationsForStudy, latestMatchingRun, withdrawalsFrom} from '../utils/results';
import ApiErrorMessage from '../components/ApiErrorMessage';
import FcfsComparison from '../components/results/FcfsComparison';
import MatchingHistory from '../components/results/MatchingHistory';
import ParticipantReview from '../components/results/ParticipantReview';
import QuotaSummary from '../components/results/QuotaSummary';
import RunMatching from '../components/results/RunMatching';
import WithdrawalReplacement from '../components/results/WithdrawalReplacement';

const sections = [
  ['quota', 'Quotas'],
  ['participants', 'Participants'],
  ['withdrawals', 'Withdrawals'],
  ['comparison', 'FCFS comparison'],
  ['history', 'History']
];

const emptyData = {results: null, history: null, allocations: null};

const doneMessages = {
  confirm: (name) => `${name} confirmed.`,
  reject: (name) => `${name} rejected.`
};

function withdrawMessage(name, response) {
  if (response?.replacement) return `${name} withdrawn. ${response.replacement.participant_name} is recommended as a replacement and is awaiting review.`;
  const reason = (response?.explanations || []).map((item) => item.message).join(' ');
  return `${name} withdrawn. ${reason || 'No replacement was recommended.'}`;
}

export default function MatchingResults() {
  const {id} = useParams();
  const {studies, matching, mock} = useData();
  const study = studies.find((item) => String(item.id) === String(id));

  const [data, setData] = useState(emptyData);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [reloadCount, setReloadCount] = useState(0);
  const [savingId, setSavingId] = useState(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [latestOutcome, setLatestOutcome] = useState(null);

  // A new study starts from a clean page.
  useEffect(() => {
    setData(emptyData);
    setErrors({});
    setStatusMessage('');
    setActionError(null);
    setRunError(null);
    setLatestOutcome(null);
  }, [id]);

  // Results are required; history and allocation records are loaded alongside and may fail separately.
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([matching.results(id), matching.history(id), matching.allocations()]).then(([results, history, allocations]) => {
      if (!active) return;
      const value = (result) => (result.status === 'fulfilled' ? result.value : null);
      const reason = (result) => (result.status === 'rejected' ? result.reason : null);
      setData({results: value(results), history: value(history), allocations: value(allocations)});
      setErrors({results: reason(results), history: reason(history), allocations: reason(allocations)});
      setLoading(false);
    });
    return () => { active = false; };
  }, [id, reloadCount, matching]);

  const refresh = () => setReloadCount((count) => count + 1);

  async function handleAction(allocation, action) {
    const name = allocation.participant_name || `Participant ${allocation.participant}`;
    setSavingId(allocation.allocation_id);
    setActionError(null);
    setStatusMessage('');
    try {
      const response = await matching[action](allocation.allocation_id);
      if (action === 'withdraw') {
        setLatestOutcome(response);
        setStatusMessage(withdrawMessage(name, response));
      } else {
        setStatusMessage(doneMessages[action](name));
      }
      refresh();
    } catch (requestError) {
      setActionError(requestError);
      // The allocation may have changed elsewhere (e.g. a 400 for an invalid transition), so reload.
      if (requestError.kind === 'validation') refresh();
    } finally {
      setSavingId(null);
    }
  }

  async function handleRun(algorithm) {
    setRunning(true);
    setRunError(null);
    setStatusMessage('');
    try {
      const run = await matching.run(id, algorithm);
      const summary = run?.result_summary || {};
      setStatusMessage(`Matching run #${run?.run_id} (${algorithmLabel(algorithm)}) created ${summary.new_suggestions ?? 0} new suggestion(s); ${summary.filled ?? 0} of ${summary.target ?? '—'} places filled.`);
      setLatestOutcome(null);
      refresh();
    } catch (requestError) {
      setRunError(requestError);
    } finally {
      setRunning(false);
    }
  }

  const {results, history, allocations} = data;
  const run = latestMatchingRun(results, history);
  // Quotas the run was made against, falling back to the study's current targets.
  const quotas = run?.requirement_snapshot?.experience_target || study?.experience_target || null;
  const studyAllocations = allocationsForStudy(allocations, id);
  // Results already contain the active allocations; the full list adds withdrawn/replaced records.
  const active = results?.allocations || [];
  const lookup = studyAllocations.length ? studyAllocations : active;
  const firstLoad = loading && !results && !errors.results;

  return <>
    <div className="page-heading"><div><p className="eyebrow">MATCHING RESULTS</p><h1>{study?.title || 'Study results'}</h1><p className="muted">Allocation results returned by the Django matching service.</p></div><Link to={`/studies/${id}`}>Back to study</Link></div>
    {mock && <div className="notice" role="note"><strong>Demonstration data:</strong> these examples are static and were not produced by a matching algorithm. Review actions only change this demo until the page is reloaded.</div>}
    <p className={statusMessage ? 'status-banner' : 'sr-only'} role="status">{statusMessage}</p>
    <ApiErrorMessage error={actionError} title="Action not completed" />

    {firstLoad ? <p className="loading" role="status">Loading matching results…</p> : errors.results ? <section className="panel">
      <h2>Matching results unavailable</h2>
      <ApiErrorMessage error={errors.results} />
      <button type="button" className="btn secondary" onClick={refresh} disabled={loading}>{loading ? 'Retrying…' : 'Try again'}</button>
    </section> : <>
      <div className="result-meta">
        {study?.status && <span className="tag">{study.status}</span>}
        {run && <span className="muted">Latest run #{run.run_id} · {formatDateTime(run.created_at)}</span>}
        {loading && <span className="muted" role="status">Refreshing…</span>}
      </div>
      <nav className="section-nav" aria-label="Results sections">{sections.map(([anchor, label]) => <a key={anchor} href={`#${anchor}`}>{label}</a>)}</nav>
      <RunMatching mock={mock} running={running} error={runError} onRun={handleRun} />
      <QuotaSummary activeCount={active.length} run={run} quotas={quotas} />
      <ParticipantReview allocations={active} studyAllocations={lookup} savingId={savingId} onAction={handleAction} />
      <WithdrawalReplacement withdrawals={withdrawalsFrom(studyAllocations, history)} latestOutcome={latestOutcome} error={errors.allocations} />
      <FcfsComparison key={id} quotas={quotas} onLoad={() => matching.compare(id)} />
      <MatchingHistory history={history} error={errors.history} />
    </>}
  </>;
}
