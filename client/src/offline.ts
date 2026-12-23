import { MatchState } from './types';

const CACHE_KEY_PREFIX = 'krikbuzz_offline_state_';
const AUTH_KEY = 'krikbuzz_auth_session';
let lastOfflineSaveAt = 0;

export function saveOfflineMatchState(matchId: string, state: MatchState, force = false): void {
  const now = Date.now();
  if (!force && now - lastOfflineSaveAt < 10_000) {
    return;
  }
  lastOfflineSaveAt = now;

  const persist = () => {
    try {
      localStorage.setItem(
        `${CACHE_KEY_PREFIX}${matchId}`,
        JSON.stringify({ savedAt: new Date().toISOString(), state })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (window as unknown as { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(persist);
  } else {
    persist();
  }
}

export function loadOfflineMatchState(
  matchId: string
): { savedAt: string; state: MatchState } | null {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${matchId}`);
    if (!raw) return null;
    return JSON.parse(raw) as { savedAt: string; state: MatchState };
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, user: unknown): void {
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify({ token, user }));
  } catch {
    // Ignore
  }
}

export function loadAuthSession<T>(): { token: string; user: T } | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { token: string; user: T };
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(AUTH_KEY);
  } catch {
    // Ignore
  }
}
