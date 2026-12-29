import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { S } from '../../i18n';
import { endRest, updateSet } from '../../data/workouts';
import SetEditSheet from '../SetEditSheet';
import RestBar from './RestBar';

vi.mock('../../data/workouts', () => ({ endRest: vi.fn(), updateSet: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('completes once on return even if the hidden timer already hit zero', () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const onEnd = vi.fn();
  const end = Date.now() + 1000;
  render(<RestBar workoutId="w" restEndsAt={end} ticks={false} preset="silent" vibration={false} onEnd={onEnd} />);
  act(() => vi.advanceTimersByTime(6000));
  expect(onEnd).not.toHaveBeenCalled();
  visibility.mockReturnValue('visible');
  fireEvent(document, new Event('visibilitychange'));
  fireEvent(document, new Event('visibilitychange'));
  expect(onEnd).toHaveBeenCalledTimes(1);
  expect(onEnd).toHaveBeenCalledWith(5000);
  expect(endRest).toHaveBeenCalledWith('w', end);
});

const set = { id: 's', workoutId: 'w', exerciseId: 'e', reps: 0, weight: 0, warmup: false, setOrder: 0, exerciseOrder: 0 };
it('offers missing cardio fields', () => {
  render(<SetEditSheet set={set} measure="timeDistance" showRir={false} onClose={vi.fn()} />);
  expect(screen.getByLabelText(S.workout.panel.distanceM)).toBeTruthy();
  expect(screen.getByLabelText(S.workout.panel.time)).toBeTruthy();
});

it.each([['0', 'x', null, 50], ['?', '0', 20, null]])('zero clears and invalid input keeps values (%s, %s)', async (time, dist, durationSec, distanceM) => {
  render(<SetEditSheet set={{ ...set, durationSec: 20, distanceM: 50 }} measure="reps" showRir={false} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(S.workout.panel.time), { target: { value: time } });
  fireEvent.change(screen.getByLabelText(S.workout.panel.distanceM), { target: { value: dist } });
  fireEvent.click(screen.getByText(S.workout.setEdit.save));
  await waitFor(() => expect(updateSet).toHaveBeenCalledWith('s', expect.objectContaining({ durationSec, distanceM })));
});
