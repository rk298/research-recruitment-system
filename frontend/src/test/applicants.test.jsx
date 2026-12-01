import React from 'react';
import {render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import Applicants from '../pages/Applicants';
import {useData} from '../data/store';

vi.mock('../data/store', () => ({useData: vi.fn()}));

const fictionalApplicants = [
  {id: 'fictional-1', name: 'Fictional Applicant One', email: 'one@example.test', experience: 'Beginner', available: '2099-04-12', eligible: true},
  {id: 'fictional-2', name: 'Fictional Applicant Two', experience: 'Experienced', available: '2099-04-13', eligible: false}
];

describe('Applicants', () => {
  beforeEach(() => {
    useData.mockReturnValue({items: fictionalApplicants, busy: false, error: ''});
  });

  it('renders readable applicant information', () => {
    render(<Applicants />);

    expect(screen.getByText('2 applicants')).toBeVisible();
    expect(screen.getByRole('cell', {name: 'Fictional Applicant One'})).toBeVisible();
    expect(screen.getByRole('cell', {name: 'one@example.test'})).toBeVisible();
    expect(screen.getByRole('cell', {name: 'Eligible'})).toBeVisible();
    expect(screen.getByRole('cell', {name: 'Review needed'})).toBeVisible();
    expect(screen.getByRole('cell', {name: 'Not provided'})).toBeVisible();
  });

  it('renders the empty state when no applicants are available', () => {
    useData.mockReturnValue({items: [], busy: false, error: ''});
    render(<Applicants />);

    expect(screen.getByRole('heading', {name: 'No applicants found'})).toBeVisible();
    expect(screen.getByText(/records will appear here/i)).toBeVisible();
  });
});
