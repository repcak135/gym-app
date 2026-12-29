import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { updateSettings } from '../data/settings';
import { addExercises, startWorkout } from '../data/workouts';
import PushPrompt from '../push/PushPrompt';
import WorkoutPage from './WorkoutPage';

vi.mock('../components/workout/ExercisePanel', () => ({ default: () => null }));
vi.mock('../push/client', () => ({ standalone: () => true, pushSupport: () => 'ok' }));

beforeEach(async () => {
  await db.delete();
  await db.open();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('skips the active workout query when push was answered', async () => {
  await updateSettings({ pushPromptDone: true });
  const settings = vi.spyOn(db.settings, 'get');
  const workouts = vi.spyOn(db.workouts, 'orderBy');
  render(<MemoryRouter><PushPrompt /></MemoryRouter>);
  await waitFor(() => expect(settings).toHaveBeenCalled());
  expect(workouts).not.toHaveBeenCalled();
});

it('loads history once per exercise for both hints and previous sets', async () => {
  const w = await startWorkout();
  await addExercises(w.id, ['a', 'b']);
  const reads = vi.spyOn(db.sets, 'where');
  const scroll = HTMLElement.prototype.scrollTo;
  HTMLElement.prototype.scrollTo = vi.fn();
  try {
    render(<MemoryRouter><WorkoutPage /></MemoryRouter>);
    const count = () => reads.mock.calls.filter(([key]) => String(key) === 'exerciseId').length;
    await waitFor(() => expect(count()).toBeGreaterThan(0));
    expect(count()).toBe(2);
  } finally {
    HTMLElement.prototype.scrollTo = scroll;
  }
});
