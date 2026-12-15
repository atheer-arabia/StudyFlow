import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../seed';
import type { TimerState } from '../store';
import { modeMs, persistTimerState, restoreTimerState } from './timer';

afterEach(() => localStorage.clear());

describe('timer persistence', () => {
  it('restores a paused timer with its remaining time and cycle count', () => {
    const timer: TimerState = { mode: 'short', running: false, endAt: null, remainingMs: 120_000, subjectId: 7, cycles: 3 };
    persistTimerState(timer);
    expect(restoreTimerState(DEFAULT_SETTINGS)).toEqual(timer);
  });

  it('recalculates remaining time for an active timer after reload', () => {
    const timer: TimerState = { mode: 'focus', running: true, endAt: Date.now() + 90_000, remainingMs: 100_000, subjectId: null, cycles: 1 };
    persistTimerState(timer);
    const restored = restoreTimerState(DEFAULT_SETTINGS);
    expect(restored?.running).toBe(true);
    expect(restored?.endAt).toBe(timer.endAt);
    expect(restored?.remainingMs).toBeGreaterThan(0);
    expect(restored?.remainingMs).toBeLessThanOrEqual(90_000);
  });

  it('keeps an expired active timer at zero for the normal completion tick', () => {
    persistTimerState({ mode: 'focus', running: true, endAt: Date.now() - 1, remainingMs: 1, subjectId: null, cycles: 0 });
    const restored = restoreTimerState(DEFAULT_SETTINGS);
    expect(restored?.running).toBe(true);
    expect(restored?.remainingMs).toBe(0);
  });

  it('rejects malformed storage', () => {
    localStorage.setItem('masar.timer.v1', '{broken');
    expect(restoreTimerState(DEFAULT_SETTINGS)).toBeNull();
    expect(modeMs('focus', DEFAULT_SETTINGS)).toBe(25 * 60_000);
  });
});
