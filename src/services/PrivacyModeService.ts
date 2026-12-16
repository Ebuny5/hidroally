import { Capacitor } from '@capacitor/core';

const KEY = 'hidroally_privacy_mode';
export const PRIVACY_MODE_EVENT = 'hidroally-privacy-mode-changed';

let sessionFallback = false;
let protectionQueue: Promise<void> = Promise.resolve();

/** Screenshots can only be blocked inside the native app, never in a browser. */
export const canBlockScreenshots = (): boolean => Capacitor.isNativePlatform();

export const isPrivacyModeEnabled = (): boolean => {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === null ? sessionFallback : saved === '1';
  } catch {
    return sessionFallback;
  }
};

export const setPrivacyModeEnabled = (enabled: boolean): void => {
  sessionFallback = enabled;
  try {
    localStorage.setItem(KEY, enabled ? '1' : '0');
  } catch {
    // Storage is unavailable; the in-memory choice still applies this session.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PRIVACY_MODE_EVENT));
};

const ALWAYS_PROTECTED = [
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/auth',
];

/** Authentication screens are always protected; all other screens follow Privacy Mode. */
export const shouldProtectScreenshots = (pathname: string, privacyMode: boolean): boolean =>
  privacyMode || ALWAYS_PROTECTED.some((path) => pathname === path || pathname.startsWith(`${path}/`));

/** Turn Android FLAG_SECURE / iOS privacy screen on or off. No-op on the web. */
export const applyScreenProtection = (protect: boolean): Promise<void> => {
  if (!canBlockScreenshots()) return Promise.resolve();

  // Serialize route changes so an older request cannot override the latest screen.
  protectionQueue = protectionQueue.then(async () => {
    try {
      const { PrivacyScreen } = await import('@capacitor-community/privacy-screen');
      if (protect) await PrivacyScreen.enable();
      else await PrivacyScreen.disable();
    } catch (error) {
      console.warn('PrivacyScreen unavailable:', error);
    }
  });
  return protectionQueue;
};
