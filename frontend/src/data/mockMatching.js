// Demo-mode stand-in for matchingApi. Responses copy the Django field names from
// docs/matching-api.md. Nothing here performs matching: suggestions, comparisons and
// replacement outcomes are fixed examples, and actions only apply the documented
// status transitions so presentations behave like the real service.
import {ApiError} from '../services/apiErrors';

const session101 = {session_id: 9, starts_at: '2026-11-24T10:00:00Z', ends_at: '2026-11-24T11:00:00Z', max_participants: 30};
const snapshot101 = {
  eligibility_criteria: {adult: true, uses_online_learning: true},
  total_participants: 30,
  experience_target: {beginner: 10, intermediate: 10, expert: 10},
  sessions: [session101]
};

function allocation(id, participant, name, level, status, run, extra = {}) {
  return {
    allocation_id: id, participant_name: name, participant_level: level,
    session_starts_at: session101.starts_at, session_ends_at: session101.ends_at,
    status, study: 101, participant, session: session101.session_id, matching_run: run,
    replaces: null, created_at: '2026-11-14T09:30:00Z', decided_at: null, ...extra
  };
}

const optimizerRun = {
  run_id: 3, algorithm: 'optimizer', study: 101, created_by: 1, created_at: '2026-11-14T09:30:00Z',
  requirement_snapshot: snapshot101,
  result_summary: {
    algorithm: 'optimizer', target: 30, filled: 4, new_suggestions: 3, confirmed_retained: 1,
    filled_by_level: {beginner: 1, intermediate: 2, expert: 1},
    shortfall_by_level: {beginner: 9, intermediate: 8, expert: 9}
  },
  explanations: [
    {code: 'target_unfilled', message: '26 participant place(s) could not be filled.'},
    {code: 'quota_unfilled', level: 'beginner', message: 'Beginner quota is short by 9; 1 eligible and 1 session-compatible candidate(s) were available.'},
    {code: 'quota_unfilled', level: 'intermediate', message: 'Intermediate quota is short by 8; 3 eligible and 3 session-compatible candidate(s) were available.'},
    {code: 'quota_unfilled', level: 'expert', message: 'Expert quota is short by 9; 1 eligible and 1 session-compatible candidate(s) were available.'}
  ]
};

const seed = {
  allocations: [
    allocation(40, 6, 'Applicant A06', 'intermediate', 'replaced', 3, {decided_at: '2026-11-15T14:10:00Z'}),
    allocation(41, 1, 'Applicant A01', 'beginner', 'suggested', 3),
    allocation(42, 2, 'Applicant A02', 'intermediate', 'confirmed', 2, {created_at: '2026-11-12T11:20:00Z', decided_at: '2026-11-13T08:00:00Z'}),
    allocation(43, 3, 'Applicant A03', 'expert', 'suggested', 3),
    allocation(45, 5, 'Applicant A05', 'intermediate', 'suggested', 4, {replaces: 40, created_at: '2026-11-15T14:10:00Z'})
  ],
  runs: {
    101: [
      {run_id: 4, algorithm: 'replacement', study: 101, created_by: 1, created_at: '2026-11-15T14:10:00Z', requirement_snapshot: snapshot101, result_summary: {withdrawn_allocation_id: 40, replacement_found: true}, explanations: []},
      optimizerRun,
      {
        run_id: 2, algorithm: 'optimizer', study: 101, created_by: 1, created_at: '2026-11-12T11:20:00Z',
        requirement_snapshot: {...snapshot101, total_participants: 24, experience_target: {beginner: 8, intermediate: 8, expert: 8}},
        result_summary: {algorithm: 'optimizer', target: 24, filled: 3, new_suggestions: 3, confirmed_retained: 0, filled_by_level: {beginner: 1, intermediate: 1, expert: 1}, shortfall_by_level: {beginner: 7, intermediate: 7, expert: 7}},
        explanations: [{code: 'target_unfilled', message: '21 participant place(s) could not be filled.'}]
      }
    ]
  },
  requirementChanges: {
    101: [{
      change_id: 1, study: 101, changed_by: 1, changed_at: '2026-11-13T10:00:00Z', reason: 'Expanded study after pilot',
      previous_requirements: {...snapshot101, total_participants: 24, experience_target: {beginner: 8, intermediate: 8, expert: 8}},
      new_requirements: snapshot101
    }]
  },
  comparisons: {
    101: {
      optimizer: {
        summary: optimizerRun.result_summary,
        explanations: optimizerRun.explanations,
        assignments: [
          {application_id: 11, participant_id: 1, participant_name: 'Applicant A01', level: 'beginner', session_id: 9, session_starts_at: session101.starts_at},
          {application_id: 15, participant_id: 5, participant_name: 'Applicant A05', level: 'intermediate', session_id: 9, session_starts_at: session101.starts_at},
          {application_id: 13, participant_id: 3, participant_name: 'Applicant A03', level: 'expert', session_id: 9, session_starts_at: session101.starts_at}
        ]
      },
      fcfs: {
        summary: {algorithm: 'fcfs', target: 30, filled: 4, new_suggestions: 3, confirmed_retained: 1, filled_by_level: {beginner: 3, intermediate: 1, expert: 0}, shortfall_by_level: {beginner: 7, intermediate: 9, expert: 10}},
        explanations: [
          {code: 'target_unfilled', message: '26 participant place(s) could not be filled.'},
          {code: 'quota_unfilled', level: 'expert', message: 'Expert quota is short by 10; 1 eligible and 1 session-compatible candidate(s) were available.'}
        ],
        assignments: [
          {application_id: 11, participant_id: 1, participant_name: 'Applicant A01', level: 'beginner', session_id: 9, session_starts_at: session101.starts_at},
          {application_id: 18, participant_id: 8, participant_name: 'Applicant A08', level: 'beginner', session_id: 9, session_starts_at: session101.starts_at},
          {application_id: 19, participant_id: 9, participant_name: 'Applicant A09', level: 'beginner', session_id: 9, session_starts_at: session101.starts_at}
        ]
      }
    }
  },
  // Fixed demo outcomes for withdrawals: allocation id -> replacement participant.
  demoReplacements: {
    41: {participant: 8, participant_name: 'Applicant A08', participant_level: 'beginner'},
    42: {participant: 7, participant_name: 'Applicant A07', participant_level: 'intermediate'}
  }
};

let state = null;
const copy = (value) => JSON.parse(JSON.stringify(value));
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

function db() {
  if (!state) state = copy(seed);
  return state;
}

export function resetMockMatching() {
  state = null;
}

function findAllocation(id) {
  const found = db().allocations.find((item) => String(item.allocation_id) === String(id));
  if (!found) throw new ApiError('The study or allocation was not found, or it is not visible to your account.', {status: 404, kind: 'not_found'});
  return found;
}

function invalid(message) {
  return new ApiError(message, {status: 400, kind: 'validation'});
}

function runsFor(studyId) {
  const data = db();
  data.runs[studyId] = data.runs[studyId] || [];
  return data.runs[studyId];
}

export const mockMatchingApi = {
  async run() {
    throw invalid('Demo mode cannot run matching. Connect the Django API to create a real matching run.');
  },

  async results(studyId) {
    const runs = runsFor(studyId);
    const allocations = db().allocations.filter((item) => String(item.study) === String(studyId) && ['suggested', 'confirmed'].includes(item.status));
    return copy({study_id: studyId, latest_run: runs[0] || null, allocations});
  },

  async compare(studyId) {
    const comparison = db().comparisons[studyId];
    if (!comparison) throw invalid('At least one study session is required before matching.');
    return copy(comparison);
  },

  async history(studyId) {
    return copy({matching_runs: runsFor(studyId), requirement_changes: db().requirementChanges[studyId] || []});
  },

  async allocations() {
    return copy(db().allocations);
  },

  async confirm(allocationId) {
    const item = findAllocation(allocationId);
    if (item.status !== 'suggested') throw invalid('Only suggested allocations can be confirmed.');
    Object.assign(item, {status: 'confirmed', decided_at: now()});
    return copy(item);
  },

  async reject(allocationId) {
    const item = findAllocation(allocationId);
    if (item.status !== 'suggested') throw invalid('Only suggested allocations can be rejected.');
    Object.assign(item, {status: 'rejected', decided_at: now()});
    return copy(item);
  },

  async withdraw(allocationId) {
    const data = db();
    const item = findAllocation(allocationId);
    if (!['suggested', 'confirmed'].includes(item.status)) throw invalid('Only active allocations can be withdrawn.');
    Object.assign(item, {status: 'withdrawn', decided_at: now()});

    const runs = runsFor(item.study);
    const runId = Math.max(0, ...Object.values(data.runs).flat().map((run) => run.run_id)) + 1;
    const preset = data.demoReplacements[item.allocation_id];
    const explanations = preset ? [] : [{code: 'no_replacement', message: 'No eligible participant at the same experience level is available for this session.'}];
    runs.unshift({
      run_id: runId, algorithm: 'replacement', study: item.study, created_by: 1, created_at: now(),
      requirement_snapshot: snapshot101,
      result_summary: {withdrawn_allocation_id: item.allocation_id, replacement_found: Boolean(preset)},
      explanations
    });

    let replacement = null;
    if (preset) {
      item.status = 'replaced';
      replacement = {
        ...item, ...preset,
        allocation_id: Math.max(...data.allocations.map((entry) => entry.allocation_id)) + 1,
        status: 'suggested', matching_run: runId, replaces: item.allocation_id, created_at: now(), decided_at: null
      };
      data.allocations.push(replacement);
    }
    return copy({withdrawn_allocation: item, replacement, explanations});
  }
};
