import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import Accessibility from '../pages/Accessibility';

describe('Accessibility preferences', () => {
  it('applies and persists text, contrast and reduced-motion preferences', async () => {
    const user = userEvent.setup();
    render(<Accessibility />);

    fireEvent.change(screen.getByLabelText('Text size'), {target: {value: '120'}});
    await user.click(screen.getByLabelText('High contrast mode'));
    await user.click(screen.getByLabelText('Reduce interface motion'));

    await waitFor(() => {
      expect(document.documentElement).toHaveStyle({fontSize: '120%'});
      expect(document.documentElement).toHaveClass('high-contrast', 'reduced-motion');
      expect(localStorage.getItem('kv-font')).toBe('120');
      expect(localStorage.getItem('kv-contrast')).toBe('true');
      expect(localStorage.getItem('kv-reduced-motion')).toBe('true');
    });
  });

  it('loads saved preferences and can reset them', async () => {
    localStorage.setItem('kv-font', '130');
    localStorage.setItem('kv-contrast', 'true');
    localStorage.setItem('kv-reduced-motion', 'true');
    const user = userEvent.setup();
    render(<Accessibility />);

    expect(screen.getByLabelText('Text size')).toHaveValue('130');
    expect(screen.getByLabelText('High contrast mode')).toBeChecked();
    expect(screen.getByLabelText('Reduce interface motion')).toBeChecked();
    await user.click(screen.getByRole('button', {name: 'Reset preferences'}));

    expect(screen.getByLabelText('Text size')).toHaveValue('100');
    expect(screen.getByLabelText('High contrast mode')).not.toBeChecked();
    expect(screen.getByLabelText('Reduce interface motion')).not.toBeChecked();
    const resetMessage = screen.getByText('Accessibility preferences reset.');
    expect(resetMessage).toHaveAttribute('role', 'status');
  });
});
