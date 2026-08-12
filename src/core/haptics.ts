import { getSettings } from './settings';

export type Buzz = 'light' | 'medium' | 'success' | 'error';

const PATTERNS: Record<Buzz, number | number[]> = {
  light: 8,
  medium: 18,
  success: [14, 40, 24],
  error: [30, 50, 30],
};

/**
 * iOS Safari does not implement the Vibration API, so this is a no-op there —
 * the setting stays visible because it does work on Android Chrome, and the
 * guard keeps it from throwing on either platform.
 */
export function buzz(kind: Buzz = 'light') {
  if (!getSettings().haptics) return;
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    /* Some browsers throw when called outside a user gesture. */
  }
}

export const hapticsSupported = () => typeof navigator.vibrate === 'function';
