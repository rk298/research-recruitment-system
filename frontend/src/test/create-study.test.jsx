import React from 'react';
import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import {renderApp, STUDIES_KEY} from './renderApp';

async function fillValidStudy(user, title = 'Fictional Navigation Study') {
  await user.type(screen.getByLabelText('Study title'), title);
  await user.type(screen.getByLabelText('Description'), 'A fictional study used only by the automated test suite.');
  await user.type(screen.getByLabelText('Eligibility criteria'), 'Fictional participants aged 18 or over');
  await user.type(screen.getByLabelText('Target participants'), '6');
  await user.clear(screen.getByLabelText('Beginner'));
  await user.type(screen.getByLabelText('Beginner'), '2');
  await user.clear(screen.getByLabelText('Intermediate'));
  await user.type(screen.getByLabelText('Intermediate'), '2');
  await user.clear(screen.getByLabelText('Experienced'));
  await user.type(screen.getByLabelText('Experienced'), '2');
  await user.type(screen.getByLabelText('Session date'), '2099-12-15');
  await user.type(screen.getByLabelText('Start time'), '13:30');
  await user.type(screen.getByLabelText('End time'), '14:30');
  await user.type(screen.getByLabelText('Session capacity'), '6');
}

describe('Create Study', () => {
  it('shows required-field errors and keeps every input accessibly labelled', async () => {
    const user = userEvent.setup();
    renderApp('/studies/new');

    expect(screen.getByLabelText('Study title')).toBeRequired();
    expect(screen.getByLabelText('Description')).toBeRequired();
    expect(screen.getByLabelText('Eligibility criteria')).toBeRequired();
    expect(screen.getByLabelText('Target participants')).toBeRequired();
    expect(screen.getByLabelText('Session date')).toBeRequired();
    expect(screen.getByLabelText('Start time')).toBeRequired();
    expect(screen.getByLabelText('End time')).toBeRequired();
    expect(screen.getByLabelText('Session capacity')).toBeRequired();

    await user.click(screen.getByRole('button', {name: 'Create study'}));

    expect(screen.getByText('Enter a study title.')).toBeVisible();
    expect(screen.getByText('Enter a short study description.')).toBeVisible();
    expect(screen.getByText('Enter the eligibility criteria.')).toBeVisible();
    expect(screen.getByLabelText('Target participants')).toHaveAccessibleDescription('Enter a whole number from 1 to 1000.');
    expect(screen.getByLabelText('Session capacity')).toHaveAccessibleDescription(/Enter a whole number from 1 to 1000\./);
    expect(screen.getByText('Select a session date.')).toBeVisible();
    expect(screen.getByText('Select a start time.')).toBeVisible();
    expect(screen.getByText('Select an end time.')).toBeVisible();
  });

  it('rejects out-of-range values, short text and a past date', async () => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    vi.setSystemTime(new Date('2026-11-07T12:00:00Z'));
    const user = userEvent.setup({advanceTimers: vi.advanceTimersByTime});
    renderApp('/studies/new');

    await user.type(screen.getByLabelText('Study title'), 'No');
    await user.type(screen.getByLabelText('Description'), 'Too short');
    await user.type(screen.getByLabelText('Eligibility criteria'), 'Fictional criteria');
    await user.type(screen.getByLabelText('Target participants'), '1001');
    await user.clear(screen.getByLabelText('Beginner'));
    await user.type(screen.getByLabelText('Beginner'), '-1');
    await user.type(screen.getByLabelText('Session date'), '2026-11-06');
    await user.type(screen.getByLabelText('Start time'), '09:00');
    await user.type(screen.getByLabelText('End time'), '08:30');
    await user.type(screen.getByLabelText('Session capacity'), '0');
    await user.click(screen.getByRole('button', {name: 'Create study'}));

    expect(screen.getByText('Use at least 3 characters for the title.')).toBeVisible();
    expect(screen.getByText('Use at least 10 characters for the description.')).toBeVisible();
    expect(screen.getAllByText('Enter a whole number from 0 to 1000.')).toHaveLength(1);
    expect(screen.getByText('Select today or a future date.')).toBeVisible();
    expect(screen.getByText('The end time must be after the start time.')).toBeVisible();
    expect(screen.getByLabelText('Session capacity')).toHaveAccessibleDescription(/Enter a whole number from 1 to 1000\./);
    vi.useRealTimers();
  });

  it('requires experience-level targets to equal the participant target', async () => {
    const user = userEvent.setup();
    renderApp('/studies/new');
    await user.type(screen.getByLabelText('Study title'), 'Fictional Allocation Study');
    await user.type(screen.getByLabelText('Description'), 'A fictional description for allocation validation.');
    await user.type(screen.getByLabelText('Eligibility criteria'), 'Fictional criteria only');
    await user.type(screen.getByLabelText('Target participants'), '5');
    await user.type(screen.getByLabelText('Session date'), '2099-12-15');
    await user.type(screen.getByLabelText('Start time'), '10:00');
    await user.type(screen.getByLabelText('End time'), '11:00');
    await user.type(screen.getByLabelText('Session capacity'), '5');
    await user.click(screen.getByRole('button', {name: 'Create study'}));

    expect(screen.getByText('Experience-level targets currently total 0; they must total 5.')).toBeVisible();
  });

  it('creates and persists a study, then updates Dashboard and Studies', async () => {
    const user = userEvent.setup();
    renderApp('/studies/new');
    await fillValidStudy(user);
    await user.click(screen.getByRole('button', {name: 'Create study'}));

    expect(await screen.findByRole('heading', {name: 'Fictional Navigation Study'})).toBeVisible();
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(STUDIES_KEY));
      expect(stored[0]).toMatchObject({title: 'Fictional Navigation Study', target: 6, status: 'Draft', sessionTime: '13:30', sessionEndTime: '14:30', capacity: 6});
    });

    await user.click(screen.getByRole('link', {name: 'Dashboard'}));
    expect(screen.getByRole('cell', {name: 'Fictional Navigation Study'})).toBeVisible();
    await user.click(screen.getByRole('link', {name: 'Studies'}));
    expect(screen.getByRole('heading', {name: 'Fictional Navigation Study'})).toBeVisible();
  });
});
