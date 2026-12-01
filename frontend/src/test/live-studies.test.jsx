import React from 'react';
import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {renderApp, STUDIES_KEY} from './renderApp';
import {studyApi} from '../services/api';
import {ApiError} from '../services/apiErrors';
import {localToIso} from '../utils/studies';

// Live mode: the real store and pages talk to a mocked Django client.
vi.mock('../services/api', () => ({
  USE_MOCK: false,
  API_BASE_URL: '/api',
  studyApi: {list: vi.fn(), get: vi.fn(), create: vi.fn(), sessions: vi.fn(), createSession: vi.fn(), applicants: vi.fn()},
  matchingApi: {run: vi.fn(), results: vi.fn(), compare: vi.fn(), history: vi.fn(), allocations: vi.fn(), confirm: vi.fn(), reject: vi.fn(), withdraw: vi.fn()}
}));

const signedOut = new ApiError('You are not signed in to Django. Sign in as the study researcher and try again.', {status: 403, kind: 'auth'});

const djangoStudy = {
  study_id: 7, researcher: 1, title: 'Fictional Live Study', description: 'A fictional study returned by Django.',
  eligibility_criteria: [{id: 'adult', question: 'I am 18 or older', required_answer: true}],
  total_participants: 4, experience_target: {beginner: 2, intermediate: 1, expert: 1}, status: 'open', created_at: '2026-11-16T09:00:00Z'
};

const djangoSession = {session_id: 3, study: 7, starts_at: localToIso('2099-12-15', '13:30'), ends_at: localToIso('2099-12-15', '14:30'), max_participants: 4};

async function fillStudyForm(user) {
  await user.type(screen.getByLabelText('Study title'), 'Fictional Created Study');
  await user.type(screen.getByLabelText('Description'), 'A fictional study created by the test suite.');
  await user.type(screen.getByLabelText('Eligibility criteria'), 'I am 18 or older');
  await user.type(screen.getByLabelText('Target participants'), '4');
  for (const [label, value] of [['Beginner', '2'], ['Intermediate', '1'], ['Experienced', '1']]) {
    await user.clear(screen.getByLabelText(label));
    await user.type(screen.getByLabelText(label), value);
  }
  await user.type(screen.getByLabelText('Session date'), '2099-12-15');
  await user.type(screen.getByLabelText('Start time'), '13:30');
  await user.type(screen.getByLabelText('End time'), '14:30');
  await user.type(screen.getByLabelText('Session capacity'), '4');
}

describe('Studies in live Django mode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    studyApi.list.mockResolvedValue([djangoStudy]);
    studyApi.sessions.mockResolvedValue([djangoSession]);
    studyApi.applicants.mockRejectedValue(signedOut);
  });

  it('shows Django studies on the Dashboard and Studies list without touching demo storage', async () => {
    const user = userEvent.setup();
    renderApp('/');

    expect(await screen.findByRole('cell', {name: 'Fictional Live Study'})).toBeVisible();
    const summary = screen.getByLabelText('Dashboard summary');
    expect(within(summary).getByText('Active or recruiting').previousElementSibling).toHaveTextContent('1');
    expect(within(summary).getByText('Applicants (sign in to view)')).toBeVisible();
    expect(screen.queryByText('Digital Learning Experience')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', {name: 'Studies'}));
    expect(screen.getByRole('heading', {name: 'Fictional Live Study'})).toBeVisible();
    expect(screen.getByText('Open')).toBeVisible();
    expect(localStorage.getItem(STUDIES_KEY)).toBeNull();
  });

  it('shows Django eligibility criteria and sessions on Study Details', async () => {
    renderApp('/studies/7');

    expect(await screen.findByRole('heading', {name: 'Fictional Live Study'})).toBeVisible();
    expect(screen.getByText('I am 18 or older (required answer: Yes)')).toBeVisible();
    const sessions = screen.getByRole('heading', {name: 'Sessions'}).closest('section');
    expect(within(sessions).getByText('Capacity: 4')).toBeVisible();
    expect(within(sessions).getByText('Ends 14:30')).toBeVisible();
    expect(within(sessions).getByRole('button', {name: 'Add session'})).toBeVisible();
  });

  it('explains when the applicant list needs a Django sign-in', async () => {
    renderApp('/applicants');

    expect(await screen.findByRole('alert')).toHaveTextContent('Applicants could not be loaded: You are not signed in to Django');
    expect(screen.queryByRole('heading', {name: 'No applicants found'})).not.toBeInTheDocument();
  });

  it('creates the study and then its session with Django field names', async () => {
    const user = userEvent.setup();
    studyApi.create.mockResolvedValue({...djangoStudy, study_id: 8, title: 'Fictional Created Study', status: 'draft'});
    studyApi.createSession.mockResolvedValue({...djangoSession, session_id: 5, study: 8});
    renderApp('/studies/new');
    await screen.findByLabelText('Study title');

    await fillStudyForm(user);
    await user.click(screen.getByRole('button', {name: 'Create study'}));

    expect(await screen.findByRole('heading', {name: 'Fictional Created Study'})).toBeVisible();
    expect(studyApi.create).toHaveBeenCalledWith({
      title: 'Fictional Created Study',
      description: 'A fictional study created by the test suite.',
      eligibility_criteria: [{id: 'i-am-18-or-older', question: 'I am 18 or older', required_answer: true}],
      total_participants: 4,
      experience_target: {beginner: 2, intermediate: 1, expert: 1}
    });
    expect(studyApi.createSession).toHaveBeenCalledWith({study: 8, starts_at: djangoSession.starts_at, ends_at: djangoSession.ends_at, max_participants: 4});
    expect(screen.getByText('Capacity: 4')).toBeVisible();
    expect(localStorage.getItem(STUDIES_KEY)).toBeNull();
  });

  it('shows Django validation errors next to the form fields', async () => {
    const user = userEvent.setup();
    studyApi.create.mockRejectedValue(new ApiError('experience target: Quotas must add up to total_participants.', {
      status: 400, kind: 'validation', fieldErrors: {experience_target: 'Quotas must add up to total_participants.', title: 'Ensure this field has no more than 255 characters.'}
    }));
    renderApp('/studies/new');
    await screen.findByLabelText('Study title');

    await fillStudyForm(user);
    await user.click(screen.getByRole('button', {name: 'Create study'}));

    expect(await screen.findByText('Quotas must add up to total_participants.')).toBeVisible();
    expect(screen.getByLabelText('Study title')).toHaveAccessibleDescription(/no more than 255 characters/);
    expect(studyApi.createSession).not.toHaveBeenCalled();
  });

  it('reports a sign-in problem when Django refuses to create the study', async () => {
    const user = userEvent.setup();
    studyApi.create.mockRejectedValue(signedOut);
    renderApp('/studies/new');
    await screen.findByLabelText('Study title');

    await fillStudyForm(user);
    await user.click(screen.getByRole('button', {name: 'Create study'}));

    const alert = await screen.findByText(/Study not created/);
    expect(alert.closest('[role="alert"]')).toHaveTextContent('sign in at /admin/');
  });

  it('keeps a created study when the session fails and lets the researcher add it later', async () => {
    const user = userEvent.setup();
    studyApi.create.mockResolvedValue({...djangoStudy, study_id: 8, title: 'Fictional Created Study'});
    studyApi.createSession
      .mockRejectedValueOnce(new ApiError('Only the study researcher can review matching results.', {status: 403, kind: 'forbidden'}))
      .mockResolvedValueOnce({...djangoSession, session_id: 6, study: 8});
    renderApp('/studies/new');
    await screen.findByLabelText('Study title');

    await fillStudyForm(user);
    await user.click(screen.getByRole('button', {name: 'Create study'}));

    expect(await screen.findByText(/The study was created, but its session was not saved/)).toBeVisible();
    expect(screen.getByText('No sessions yet. Matching needs at least one session.')).toBeVisible();

    const form = screen.getByRole('form', {name: 'Add a session'});
    await user.type(within(form).getByLabelText('Session date'), '2099-12-15');
    await user.type(within(form).getByLabelText('Start time'), '13:30');
    await user.type(within(form).getByLabelText('End time'), '14:30');
    await user.type(within(form).getByLabelText('Session capacity'), '4');
    await user.click(within(form).getByRole('button', {name: 'Add session'}));

    expect(await within(form).findByText('Session added.')).toBeVisible();
    expect(screen.getByText('Capacity: 4')).toBeVisible();
    expect(studyApi.createSession).toHaveBeenLastCalledWith({study: 8, starts_at: djangoSession.starts_at, ends_at: djangoSession.ends_at, max_participants: 4});
  });

  it('validates a new session before sending it', async () => {
    const user = userEvent.setup();
    renderApp('/studies/7');
    const form = await screen.findByRole('form', {name: 'Add a session'});

    await user.type(within(form).getByLabelText('Session date'), '2099-12-15');
    await user.type(within(form).getByLabelText('Start time'), '14:00');
    await user.type(within(form).getByLabelText('End time'), '13:00');
    await user.click(within(form).getByRole('button', {name: 'Add session'}));

    expect(within(form).getByText('The end time must be after the start time.')).toBeVisible();
    expect(within(form).getByText('Enter a whole number from 1 to 1000.')).toBeVisible();
    expect(studyApi.createSession).not.toHaveBeenCalled();
  });
});
