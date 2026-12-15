import type { Settings } from '../db';

const TIMER_STORAGE_KEY = 'masar.timer.v1';

/** Persist only the small timer state; all study records remain in IndexedDB. */
export function persistTimerState(timer: TimerState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // Storage may be unavailable or full; the in-memory timer still works.
  }
}

export function restoreTimerState(settings: Pick<Settings, 'focusMin' | 'shortMin' | 'longMin'>): TimerState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const candidate = value as Partial<TimerState>;
    if (!['focus', 'short', 'long'].includes(candidate.mode ?? '') ||
        typeof candidate.running !== 'boolean' ||
        (candidate.endAt !== null && typeof candidate.endAt !== 'number') ||
        typeof candidate.remainingMs !== 'number' || !Number.isFinite(candidate.remainingMs) ||
        candidate.remainingMs < 0 ||
        (candidate.subjectId !== null && typeof candidate.subjectId !== 'number') ||
        typeof candidate.cycles !== 'number' || !Number.isInteger(candidate.cycles) || candidate.cycles < 0) {
      return null;
    }
    const mode = candidate.mode as TimerMode;
    const running = candidate.running && typeof candidate.endAt === 'number';
    const remainingMs = running
      ? Math.max(0, candidate.endAt! - Date.now())
      : Math.min(candidate.remainingMs, modeMs(mode, settings));
    return {
      mode,
      running,
      endAt: running ? candidate.endAt! : null,
      remainingMs,
      subjectId: candidate.subjectId ?? null,
      cycles: candidate.cycles,
    };
  } catch {
    return null;
  }
}

export type TimerMode = 'focus' | 'short' | 'long';

export interface TimerState {
  mode: TimerMode;
  running: boolean;
  endAt: number | null;
  remainingMs: number;
  subjectId: number | null;
  cycles: number;
}

export const MODE_LABEL: Record<TimerMode, string> = {
  focus: 'تركيز',
  short: 'استراحة قصيرة',
  long: 'استراحة طويلة',
};

export function modeMs(
  mode: TimerMode,
  s: Pick<Settings, 'focusMin' | 'shortMin' | 'longMin'>,
): number {
  const min = mode === 'focus' ? s.focusMin : mode === 'short' ? s.shortMin : s.longMin;
  return min * 60_000;
}
