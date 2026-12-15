import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { persistTimerState, restoreTimerState, type PersistedTimerState } from './timer';

const settings = { focusMin: 25, shortMin: 5, longMin: 15 };

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-16T00:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('timer persistence', () => {
  it('restores a running timer using the absolute end time after reload', () => {
    const timer: PersistedTimerState = {
      mode: 'focus',
      running: true,
      endAt: Date.now() + 120_000,
      remainingMs: 120_000,
      subjectId: 7,
      cycles: 2,
    };

    persistTimerState(timer);
    vi.setSystemTime(new Date(Date.now() + 30_000));

    expect(restoreTimerState(settings)).toEqual({
      ...timer,
      remainingMs: 90_000,
    });
  });

  it('restores a paused timer without restarting it', () => {
    const timer: PersistedTimerState = {
      mode: 'short',
      running: false,
      endAt: null,
      remainingMs: 75_000,
      subjectId: null,
      cycles: 1,
    };

    persistTimerState(timer);

    expect(restoreTimerState(settings)).toEqual(timer);
  });

  it('keeps an expired running timer at zero for the normal completion tick', () => {
    persistTimerState({ mode: 'focus', running: true, endAt: Date.now() - 1, remainingMs: 1, subjectId: null, cycles: 0 });
    expect(restoreTimerState(settings)).toMatchObject({ running: true, remainingMs: 0, endAt: Date.now() - 1 });
  });

  it('rejects malformed persisted data safely', () => {
    localStorage.setItem('masar.timer.v1', JSON.stringify({
      mode: 'unknown',
      running: true,
      endAt: Date.now() + 1000,
      remainingMs: 1000,
      subjectId: null,
      cycles: 0,
    }));

    expect(restoreTimerState(settings)).toBeNull();
  });
});
