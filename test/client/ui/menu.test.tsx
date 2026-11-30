import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Menu } from '../../../src/ui';

const items = [
  { id: 'pptx', label: 'PowerPoint (.pptx)', description: 'Editable text.' },
  { id: 'keynote', label: 'Keynote', disabled: true },
  { id: 'pdf', label: 'PDF' },
];

function open(onSelect = vi.fn()) {
  render(
    <Menu items={items} onSelect={onSelect}>
      Download
    </Menu>,
  );
  const trigger = screen.getByRole('button', { name: 'Download' });
  fireEvent.click(trigger);
  return { onSelect, trigger };
}

describe('Menu', () => {
  it('stays closed until the button is pressed', () => {
    render(
      <Menu items={items} onSelect={vi.fn()}>
        Download
      </Menu>,
    );
    const trigger = screen.getByRole('button', { name: 'Download' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens with the first item focused and shows descriptions', () => {
    const { trigger } = open();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: /PowerPoint/ })).toHaveFocus();
    expect(screen.getByText('Editable text.')).toBeInTheDocument();
  });

  it('reports the chosen id, closes, and returns focus to the button', () => {
    const { onSelect, trigger } = open();
    fireEvent.click(screen.getByRole('menuitem', { name: 'PDF' }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('pdf');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('moves with the arrow keys, skipping disabled items and wrapping', () => {
    open();
    const first = screen.getByRole('menuitem', { name: /PowerPoint/ });
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    const pdf = screen.getByRole('menuitem', { name: 'PDF' });
    expect(pdf).toHaveFocus();
    fireEvent.keyDown(pdf, { key: 'ArrowDown' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'End' });
    expect(pdf).toHaveFocus();
  });

  it('closes on Escape and on a press outside', () => {
    const { trigger } = open();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('does not open while loading', () => {
    render(
      <Menu items={items} loading onSelect={vi.fn()}>
        Download
      </Menu>,
    );
    const trigger = screen.getByRole('button', { name: 'Download' });
    expect(trigger).toBeDisabled();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
