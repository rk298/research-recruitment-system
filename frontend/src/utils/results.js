// Display helpers for Django matching responses (docs/matching-api.md).
// They only label, look up and group backend values; no allocation decisions are made here.

export const LEVELS = ['beginner', 'intermediate', 'expert'];

export const LEVEL_LABELS = {beginner: 'Beginner', intermediate: 'Intermediate', expert: 'Expert'};

export const STATUS_LABELS = {
  suggested: 'Awaiting review',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  replaced: 'Replaced'
};

export const ALGORITHM_LABELS = {
  optimizer: 'Optimiser (OR-Tools)',
  fcfs: 'First come, first served',
  replacement: 'Withdrawal replacement'
};

export function levelLabel(level) {
  return LEVEL_LABELS[level] || (level ? String(level) : 'Not provided');
}

export function algorithmLabel(algorithm) {
  return ALGORITHM_LABELS[algorithm] || (algorithm ? String(algorithm) : 'Not provided');
}

const sameId = (a, b) => a !== null && a !== undefined && String(a) === String(b);

// Replacement runs only record a withdrawal, so quota figures come from the newest optimiser/FCFS run.
export function latestMatchingRun(results, history) {
  const runs = history?.matching_runs || [];
  const fromHistory = runs.find((run) => run.algorithm !== 'replacement');
  if (fromHistory) return fromHistory;
  const latest = results?.latest_run;
  return latest && latest.algorithm !== 'replacement' ? latest : null;
}

export function quotaRows(quotas, summary) {
  return LEVELS.map((level) => ({
    level,
    label: levelLabel(level),
    target: quotas?.[level] ?? null,
    filled: summary?.filled_by_level?.[level] ?? null,
    shortfall: summary?.shortfall_by_level?.[level] ?? null
  }));
}

export function allocationsForStudy(allocations, studyId) {
  return (allocations || []).filter((item) => sameId(item.study, studyId));
}

export function findAllocation(allocations, allocationId) {
  return (allocations || []).find((item) => sameId(item.allocation_id, allocationId)) || null;
}

// Pairs each withdrawn/replaced allocation with its replacement and the backend's explanation.
export function withdrawalsFrom(studyAllocations, history) {
  const runs = history?.matching_runs || [];
  return studyAllocations
    .filter((item) => item.status === 'withdrawn' || item.status === 'replaced')
    .map((item) => ({
      allocation: item,
      replacement: studyAllocations.find((other) => sameId(other.replaces, item.allocation_id)) || null,
      explanations: runs.find((run) => run.algorithm === 'replacement' && sameId(run.result_summary?.withdrawn_allocation_id, item.allocation_id))?.explanations || []
    }))
    .sort((a, b) => String(b.allocation.decided_at || '').localeCompare(String(a.allocation.decided_at || '')));
}
