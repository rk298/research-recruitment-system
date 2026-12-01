import React from 'react';
import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {renderApp} from './renderApp';

async function openResults(path = '/studies/101/results') {
  renderApp(path);
  return screen.findByRole('heading', {name: 'Selected participants'});
}

function participantRow(name) {
  return screen.getByRole('cell', {name}).closest('tr');
}

function section(heading) {
  return screen.getByRole('heading', {name: heading}).closest('section');
}

describe('Matching results in demo mode', () => {
  it('shows allocations, quotas and backend shortfall explanations', async () => {
    await openResults();
    const row = participantRow('Applicant A01');

    expect(within(row).getByText('Beginner')).toBeVisible();
    expect(within(row).getByText('Awaiting review')).toBeVisible();
    expect(within(row).getByText(/Suggested by run #3/)).toBeVisible();
    expect(within(participantRow('Applicant A05')).getByText(/replacement for Applicant A06/)).toBeVisible();

    expect(screen.getByRole('heading', {name: 'Shortfall: 26 of 30 positions unfilled'})).toBeVisible();
    expect(within(section('Position summary')).getByText(/Expert quota is short by 9/)).toBeVisible();
    expect(within(section('Position summary')).getByText(/From matching run #3/)).toBeVisible();
    expect(within(section('Position summary')).getByRole('cell', {name: 'Expert'})).toBeVisible();
  });

  it('confirms a suggested allocation', async () => {
    const user = userEvent.setup();
    await openResults();

    await user.click(screen.getByRole('button', {name: 'Confirm Applicant A01'}));

    expect(await screen.findByText('Applicant A01 confirmed.')).toBeVisible();
    expect(await within(participantRow('Applicant A01')).findByText('Confirmed')).toBeVisible();
    expect(screen.queryByRole('button', {name: 'Confirm Applicant A01'})).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Withdraw Applicant A01'})).toBeVisible();
  });

  it('asks before rejecting and removes the rejected allocation', async () => {
    const user = userEvent.setup();
    await openResults();

    await user.click(screen.getByRole('button', {name: 'Reject Applicant A03'}));
    expect(screen.getByText(/Their application will also be rejected/)).toBeVisible();
    expect(screen.getByRole('button', {name: 'Cancel'})).toHaveFocus();
    await user.click(screen.getByRole('button', {name: 'Cancel'}));
    expect(screen.getByRole('button', {name: 'Reject Applicant A03'})).toBeVisible();

    await user.click(screen.getByRole('button', {name: 'Reject Applicant A03'}));
    await user.click(screen.getByRole('button', {name: 'Yes, reject Applicant A03'}));

    expect(await screen.findByText('Applicant A03 rejected.')).toBeVisible();
    expect(screen.queryByRole('cell', {name: 'Applicant A03'})).not.toBeInTheDocument();
  });

  it('withdraws a confirmed participant and shows the recommended replacement', async () => {
    const user = userEvent.setup();
    await openResults();

    await user.click(screen.getByRole('button', {name: 'Withdraw Applicant A02'}));
    await user.click(screen.getByRole('button', {name: 'Yes, withdraw Applicant A02'}));

    expect(await screen.findByText(/Applicant A07 is recommended as a replacement and is awaiting review/, {selector: '.status-banner'})).toBeVisible();
    const replacementRow = await screen.findByRole('cell', {name: 'Applicant A07'});
    expect(within(replacementRow.closest('tr')).getByText(/replacement for Applicant A02/)).toBeVisible();
    expect(within(section('Withdrawals and replacements')).getByRole('heading', {name: 'Latest withdrawal: Applicant A02'})).toBeVisible();
    expect(within(section('Withdrawals and replacements')).getByRole('heading', {name: 'Applicant A02'})).toBeVisible();
  });

  it('explains when no replacement is available', async () => {
    const user = userEvent.setup();
    await openResults();

    await user.click(screen.getByRole('button', {name: 'Withdraw Applicant A03'}));
    await user.click(screen.getByRole('button', {name: 'Yes, withdraw Applicant A03'}));

    expect(await screen.findByText(/Applicant A03 withdrawn. No eligible participant at the same experience level/, {selector: '.status-banner'})).toBeVisible();
  });

  it('lists earlier withdrawals with their replacement', async () => {
    await openResults();
    const withdrawals = section('Withdrawals and replacements');

    expect(within(withdrawals).getByRole('heading', {name: 'Applicant A06'})).toBeVisible();
    expect(within(withdrawals).getByRole('heading', {name: 'Applicant A05'})).toBeVisible();
  });

  it('loads the FCFS comparison on request', async () => {
    const user = userEvent.setup();
    await openResults();
    const comparison = section('FCFS comparison');

    expect(within(comparison).queryByRole('table')).not.toBeInTheDocument();
    await user.click(within(comparison).getByRole('button', {name: 'Compare with FCFS'}));

    const expertRow = (await within(comparison).findByRole('cell', {name: 'Expert'})).closest('tr');
    expect(within(expertRow).getByText('1 of 10')).toBeVisible();
    expect(within(expertRow).getByText('0 of 10')).toBeVisible();
    expect(within(comparison).getByText(/Expert quota is short by 10/)).toBeVisible();
  });

  it('shows matching runs and requirement changes', async () => {
    await openResults();
    const history = section('Matching history');
    const runs = within(history).getAllByRole('listitem').filter((item) => item.parentElement.classList.contains('history-list'));

    expect(runs).toHaveLength(3);
    expect(runs[0]).toHaveAttribute('aria-current', 'true');
    expect(within(runs[0]).getByText(/Withdrawal of allocation #40: replacement recommended/)).toBeVisible();
    expect(within(history).getByText(/24 participants .* → 30 participants/)).toBeVisible();
    expect(within(history).getByText('Reason: Expanded study after pilot')).toBeVisible();
  });

  it('keeps the run button disabled in demo mode', async () => {
    await openResults();

    expect(screen.getByRole('button', {name: 'Run matching'})).toBeDisabled();
    expect(screen.getByText(/Demo mode cannot run matching/)).toBeVisible();
  });

  it('shows empty states and comparison validation errors for a study without runs', async () => {
    const user = userEvent.setup();
    await openResults('/studies/102/results');

    expect(screen.getByRole('heading', {name: 'No participants selected'})).toBeVisible();
    expect(screen.getByText('No matching run has been completed for this study yet.')).toBeVisible();
    expect(screen.getByText('No withdrawals have been recorded for this study.')).toBeVisible();
    expect(screen.getByText('No matching runs have been recorded.')).toBeVisible();

    await user.click(screen.getByRole('button', {name: 'Compare with FCFS'}));
    expect(await screen.findByText('At least one study session is required before matching.')).toBeVisible();
  });
});
