import React from 'react';
import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {renderApp, STUDIES_KEY} from './renderApp';

describe('study pages', () => {
  it('renders the selected study details', () => {
    renderApp('/studies/101');

    expect(screen.getByRole('heading', {name: 'Digital Learning Experience'})).toBeVisible();
    expect(screen.getByText('Age 18+, has used online learning platforms')).toBeVisible();
    expect(screen.getByText('Nov 24, 2026 at 10:00')).toBeVisible();
    expect(screen.getByRole('link', {name: 'View matching results'})).toHaveAttribute('href', '/studies/101/results');
  });

  it('shows a useful missing-study state', () => {
    localStorage.setItem(STUDIES_KEY, '[]');
    renderApp('/studies/not-present');

    expect(screen.getByRole('heading', {name: 'Study not found'})).toBeVisible();
    expect(screen.getByText('This study does not exist or is no longer available.')).toBeVisible();
    expect(screen.getByRole('link', {name: 'Back to studies'})).toHaveAttribute('href', '/studies');
  });

  it('shows selected participants and backend-provided filled and unfilled positions', async () => {
    renderApp('/studies/101/results');

    expect(await screen.findByRole('heading', {name: 'Selected participants'})).toBeVisible();
    const summary = screen.getByLabelText('Allocation summary');
    expect(within(summary).getByText('Selected participants').previousElementSibling).toHaveTextContent('4');
    expect(within(summary).getByText('Filled positions').previousElementSibling).toHaveTextContent('4');
    expect(within(summary).getByText('26')).toBeVisible();
    expect(within(summary).getByText('Filled positions')).toBeVisible();
    expect(within(summary).getByText('Unfilled positions')).toBeVisible();
    expect(screen.getByRole('cell', {name: 'Applicant A01'})).toBeVisible();
    const positionSection = screen.getByRole('heading', {name: 'Position summary'}).closest('section');
    expect(within(positionSection).getByRole('cell', {name: 'Beginner'})).toBeVisible();
    expect(screen.getByText(/static and were not produced by a matching algorithm/i)).toBeVisible();
  });

  it('navigates between the main pages', async () => {
    const user = userEvent.setup();
    renderApp('/');

    expect(screen.getByRole('heading', {name: 'Research dashboard'})).toBeVisible();
    await user.click(screen.getByRole('link', {name: 'Studies'}));
    expect(screen.getByRole('heading', {name: 'Studies'})).toBeVisible();
    await user.click(screen.getByRole('link', {name: 'Applicants'}));
    expect(screen.getByRole('heading', {name: 'Applicants'})).toBeVisible();
    await user.click(screen.getByRole('link', {name: 'Accessibility'}));
    expect(screen.getByRole('heading', {name: 'Accessibility'})).toBeVisible();
    expect(screen.getByLabelText('Main navigation')).toBeInTheDocument();
  });
});
