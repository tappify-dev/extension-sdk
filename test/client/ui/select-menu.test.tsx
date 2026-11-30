import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SelectMenu } from '../../../src/ui';

const options = [
  { value: '7d', label: 'Last 7 days', disabled: true },
  { value: '30d', label: 'Last 30 days', description: 'The default.' },
  { value: '90d', label: 'Last 90 days' },
];

function open(value: string | null = '30d', onChange = vi.fn()) {
  render(
    <SelectMenu
      label="Period"
      onChange={onChange}
      options={options}
      placeholder="Pick a period"
      value={value}
    />,
  );
  const trigger = screen.getByRole('button');
  fireEvent.click(trigger);
  return { onChange, trigger };
}

describe('SelectMenu', () => {
  it('shows the label and the chosen value on a closed button', () => {
    render(
      <SelectMenu
        label="Period"
        onChange={vi.fn()}
        options={options}
        value="30d"
      />,
    );
    const trigger = screen.getByRole('button', {
      name: 'Period: Last 30 days',
    });
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('shows the placeholder when the value matches no option', () => {
    render(
      <SelectMenu
        aria-label="Period"
        onChange={vi.fn()}
        options={options}
        placeholder="Pick a period"
        value={null}
      />,
    );
    expect(screen.getByRole('button', { name: 'Period' })).toHaveTextContent(
      'Pick a period',
    );
  });

  it('opens on the chosen option and marks it selected', () => {
    open();
    const chosen = screen.getByRole('option', { name: /Last 30 days/ });
    expect(screen.getByRole('listbox', { name: 'Period' })).toBeInTheDocument();
    expect(chosen).toHaveFocus();
    expect(chosen).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('The default.')).toBeInTheDocument();
  });

  it('reports a new value, closes, and returns focus to the button', () => {
    const { onChange, trigger } = open();
    fireEvent.click(screen.getByRole('option', { name: 'Last 90 days' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('90d');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('closes without reporting when the chosen option is picked again', () => {
    const { onChange } = open();
    fireEvent.click(screen.getByRole('option', { name: /Last 30 days/ }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('moves with the arrow keys, skipping disabled options and wrapping', () => {
    open();
    const chosen = screen.getByRole('option', { name: /Last 30 days/ });
    const last = screen.getByRole('option', { name: 'Last 90 days' });
    fireEvent.keyDown(chosen, { key: 'ArrowDown' });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: 'ArrowDown' });
    expect(chosen).toHaveFocus();
    fireEvent.keyDown(chosen, { key: 'End' });
    expect(last).toHaveFocus();
  });

  it('closes on Escape and on a press outside', () => {
    const { trigger } = open();
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('stays closed while disabled', () => {
    render(
      <SelectMenu
        disabled
        label="Period"
        onChange={vi.fn()}
        options={options}
        value="30d"
      />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
