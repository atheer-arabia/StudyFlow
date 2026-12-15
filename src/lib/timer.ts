import type { Settings } from '../db';

const TIMER_STORAGE_KEY = 'masar.timer.v1';
export interface PersistedTimerState { mode: TimerMode; running: boolean; endAt: number | null; remainingMs: number; subjectId: number | null; cycles: number; }
export function persistTimerState(timer: PersistedTimerState): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer)); } catch { /* storage unavailable */ }
}
export function restoreTimerState(settings: Pick<Settings, 'focusMin' | 'shortMin' | 'longMin'>): PersistedTimerState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY); if (!raw) return null;
    const v: unknown = JSON.parse(raw); if (!v || typeof v !== 'object') return null;
    const s = v as Partial<PersistedTimerState>;
    if (!['focus','short','long'].includes(s.mode ?? '') || typeof s.running !== 'boolean' ||
      (s.endAt !== null && typeof s.endAt !== 'number') || (typeof s.endAt === 'number' && !Number.isFinite(s.endAt)) ||
      typeof s.remainingMs !== 'number' || !Number.isFinite(s.remainingMs) || s.remainingMs < 0 ||
      (s.subjectId !== null && typeof s.subjectId !== 'number') || (typeof s.subjectId === 'number' && !Number.isFinite(s.subjectId)) ||
      typeof s.cycles !== 'number' || !Number.isInteger(s.cycles) || s.cycles < 0) return null;
    const mode = s.mode as TimerMode, running = s.running && typeof s.endAt === 'number';
    return { mode, running, endAt: running ? s.endAt! : null,
      remainingMs: running ? Math.max(0, s.endAt! - Date.now()) : Math.min(s.remainingMs, modeMs(mode, settings)),
      subjectId: s.subjectId ?? null, cycles: s.cycles };
  } catch { return null; }
}

export type TimerMode = 'focus' | 'short' | 'long';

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
