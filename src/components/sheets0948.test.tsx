/// <reference types="node" />
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ActionSheet from './ActionSheet';
import ConfirmSheet from './ConfirmSheet';
import ExercisePicker from './ExercisePicker';
import BodyEntrySheet from './BodyEntrySheet';
import DotsHelpSheet from '../ranking/DotsHelpSheet';
import { S } from '../i18n';
import { readFileSync } from 'node:fs';
import { useSheetFocus } from '../hooks/useSheetFocus';

const sheet = readFileSync('src/components/Sheet.css', 'utf8');
const tokens = readFileSync('src/theme/tokens.css', 'utf8');

afterEach(cleanup);

it('wraps Tab, closes only the top and restores focus', () => {
  const cancel = vi.fn();
  const opener = render(<button />).getByRole('button');
  opener.focus();
  const outer = render(<ActionSheet title="A" actions={[]} onCancel={cancel} />);
  const dialog = screen.getByRole('dialog');
  expect(document.activeElement).toBe(dialog);
  const close = vi.fn();
  const inner = render(<ConfirmSheet title="B" onCancel={close} onConfirm={vi.fn()} />);
  const [first, last] = Array.from(inner.container.querySelectorAll('button'));
  last.focus();
  fireEvent.keyDown(last, { key: 'Tab' });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(last);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
  expect(cancel).not.toHaveBeenCalled();
  inner.unmount();
  expect(document.activeElement).toBe(dialog);
  outer.unmount();
  expect(document.activeElement).toBe(opener);
});

it('returns from the nested exercise form to its button', () => {
  const close = vi.fn();
  const { container } = render(<ExercisePicker existingIds={[]} onDone={vi.fn()} onClose={close} />);
  const create = container.querySelector<HTMLButtonElement>('.picker__create')!;
  create.focus();
  fireEvent.click(create);
  expect(screen.getAllByRole('dialog')[1].contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.activeElement).toBe(create);
  expect(close).not.toHaveBeenCalled();
});

it('uses graphite on red', () => {
  expect(tokens).toMatch(/--on-danger:\s*#0e1015/);
  expect(sheet).toMatch(/btn--danger\s*\{[^}]*color: var\(--on-danger\)/);
});

it('uses the English decimal point for weight and DOTS', () => {
  const dates = S.history.dates;
  const original = dates.decimal;
  try {
    dates.decimal = '.';
    render(<BodyEntrySheet entry={{ id: 'a', date: '2026-01-01', weightKg: 82.5, measurements: {} }} onClose={vi.fn()} />);
    render(<DotsHelpSheet onClose={vi.fn()} />);
    expect.soft(screen.queryByDisplayValue('82.5')).toBeTruthy();
    expect(screen.queryByText(/69\.0/)).toBeTruthy();
  } finally {
    dates.decimal = original;
  }
});

it('preserves autofocus and returns to the opener without scrolling', () => {
  function Form() {
    const ref = useSheetFocus(vi.fn());
    return <div ref={ref} tabIndex={-1}><input autoFocus /></div>;
  }
  const opener = render(<button />).getByRole('button');
  opener.focus();
  const focus = vi.spyOn(opener, 'focus');
  const form = render(<Form />);
  expect(document.activeElement).toBe(screen.getByRole('textbox'));
  form.unmount();
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
});
