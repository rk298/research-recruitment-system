import React from 'react';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import MatchingResults from '../pages/MatchingResults';
import {useData} from '../data/store';
import {ApiError} from '../services/apiErrors';

vi.mock('../data/store', () => ({useData: vi.fn()}));

const djangoStudy = {id: 7, study_id: 7, title: 'Fictional API Study', status: 'Open', experience_target: {beginner: 1, intermediate: 1, expert: 1}};

const run = {
  run_id: 12, algorithm: 'optimizer', created_at: '2026-11-16T13:00:00Z',
  requirement_snapshot: {total_participants: 3, experience_target: {beginner: 1, intermediate: 1, expert: 1}},
  result_summary: {algorithm: 'optimizer', target: 3, filled: 2, new_suggestions: 2, confirmed_retained: 0, filled_by_level: {beginner: 1, intermediate: 1, expert: 0}, shortfall_by_level: {beginner: 0, intermediate: 0, expert: 1}},
  explanations: [{code: 'quota_unfilled', level: 'expert', message: 'Expert quota is short by 1; 0 eligible and 0 session-compatible candidate(s) were available.'}]
};

const allocation = {
  allocation_id: 41, participant_name: 'Fictional Alex', participant_level: 'beginner',
  session_starts_at: '2026-11-20T10:00:00Z', session_ends_at: '2026-11-20T11:00:00Z',
  status: 'suggested', study: 7, participant: 18, session: 9, matching_run: 12, replaces: null,
  created_at: '2026-11-16T13:00:00Z', decided_at: null
};

function fakeMatching(overrides = {}) {
  return {
    run: vi.fn().mockResolvedValue(run),
    results: vi.fn().mockResolvedValue({study_id: 7, latest_run: run, allocations: [allocation]}),
    compare: vi.fn(),
    history: vi.fn().mockResolvedValue({matching_runs: [run], requirement_changes: []}),
    allocations: vi.fn().mockResolvedValue([allocation]),
    confirm: vi.fn().mockResolvedValue({...allocation, status: 'confirmed'}),
    reject: vi.fn(),
    withdraw: vi.fn(),
    ...overrides
  };
}

function renderPage(matching) {
  useData.mockReturnValue({studies: [djangoStudy], matching, mock: false});
  render(<MemoryRouter initialEntries={['/studies/7/results']}><Routes><Route path="/studies/:id/results" element={<MatchingResults />} /></Routes></MemoryRouter>);
}

describe('Matching results connected to the Django API', () => {
  beforeEach(() => {
    useData.mockReset();
  });

  it('requests results, history and allocations for the study and maps Django fields', async () => {
    const matching = fakeMatching();
    renderPage(matching);

    expect(await screen.findByRole('cell', {name: 'Fictional Alex'})).toBeVisible();
    expect(matching.results).toHaveBeenCalledWith('7');
    expect(matching.history).toHaveBeenCalledWith('7');
    expect(matching.allocations).toHaveBeenCalled();
    expect(screen.getByRole('heading', {name: 'Shortfall: 1 of 3 positions unfilled'})).toBeVisible();
    expect(within(screen.getByRole('heading', {name: 'Position summary'}).closest('section')).getByText(/Expert quota is short by 1/)).toBeVisible();
    expect(screen.queryByText(/Demonstration data/)).not.toBeInTheDocument();
  });

  it('explains a missing Django sign-in and allows a retry', async () => {
    const user = userEvent.setup();
    const signInError = new ApiError('You are not signed in to Django. Sign in as the study researcher and try again.', {status: 403, kind: 'auth'});
    const matching = fakeMatching({results: vi.fn().mockRejectedValue(signInError)});
    renderPage(matching);

    expect(await screen.findByRole('heading', {name: 'Matching results unavailable'})).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('You are not signed in to Django');
    expect(screen.getByRole('alert')).toHaveTextContent('does not yet provide a login endpoint');

    await user.click(screen.getByRole('button', {name: 'Try again'}));
    expect(matching.results).toHaveBeenCalledTimes(2);
  });

  it('shows ownership and network failures from the API', async () => {
    renderPage(fakeMatching({results: vi.fn().mockRejectedValue(new ApiError('Only the study researcher can review matching results.', {status: 403, kind: 'forbidden'}))}));
    expect(await screen.findByText(/Only the study researcher can review matching results/)).toBeVisible();
  });

  it('keeps results visible when only history fails to load', async () => {
    renderPage(fakeMatching({history: vi.fn().mockRejectedValue(new ApiError('Could not reach the Django API.', {kind: 'network'}))}));

    expect(await screen.findByRole('cell', {name: 'Fictional Alex'})).toBeVisible();
    const history = screen.getByRole('heading', {name: 'Matching history'}).closest('section');
    expect(within(history).getByRole('alert')).toHaveTextContent('History could not be loaded: Could not reach the Django API.');
  });

  it('sends confirm to the allocation endpoint and reloads the results', async () => {
    const user = userEvent.setup();
    const matching = fakeMatching();
    renderPage(matching);

    await user.click(await screen.findByRole('button', {name: 'Confirm Fictional Alex'}));

    expect(matching.confirm).toHaveBeenCalledWith(41);
    expect(await screen.findByText('Fictional Alex confirmed.')).toBeVisible();
    expect(matching.results).toHaveBeenCalledTimes(2);
  });

  it('shows a backend validation error for an invalid allocation transition', async () => {
    const user = userEvent.setup();
    const matching = fakeMatching({confirm: vi.fn().mockRejectedValue(new ApiError('Only suggested allocations can be confirmed.', {status: 400, kind: 'validation'}))});
    renderPage(matching);

    await user.click(await screen.findByRole('button', {name: 'Confirm Fictional Alex'}));

    expect(await screen.findByText(/Only suggested allocations can be confirmed/)).toBeVisible();
  });

  it('runs matching with the chosen algorithm and reports validation errors', async () => {
    const user = userEvent.setup();
    const matching = fakeMatching({
      run: vi.fn()
        .mockRejectedValueOnce(new ApiError('Experience quotas must add up to total_participants.', {status: 400, kind: 'validation'}))
        .mockResolvedValueOnce(run)
    });
    renderPage(matching);
    await screen.findByRole('cell', {name: 'Fictional Alex'});

    await user.selectOptions(screen.getByLabelText('Algorithm'), 'fcfs');
    await user.click(screen.getByRole('button', {name: 'Run matching'}));
    expect(matching.run).toHaveBeenCalledWith('7', 'fcfs');
    expect(await screen.findByText(/Experience quotas must add up to total_participants/)).toBeVisible();

    await user.click(screen.getByRole('button', {name: 'Run matching'}));
    expect(await screen.findByText(/Matching run #12 .* created 2 new suggestion/)).toBeVisible();
  });
});
