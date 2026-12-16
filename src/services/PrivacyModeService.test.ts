import { describe, expect, it } from 'bun:test';
import {
  isPrivacyModeEnabled,
  setPrivacyModeEnabled,
  shouldProtectScreenshots,
} from './PrivacyModeService';

const values = new Map<string, string>();

const resetStorage = () => {
  values.clear();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  setPrivacyModeEnabled(false);
};

describe('native screenshot privacy rules', () => {
  it('allows screenshots on ordinary screens by default', () => {
    resetStorage();
    expect(isPrivacyModeEnabled()).toBe(false);
    expect(shouldProtectScreenshots('/home', false)).toBe(false);
    expect(shouldProtectScreenshots('/settings', false)).toBe(false);
    expect(shouldProtectScreenshots('/analytics', false)).toBe(false);
  });

  it('always protects every sign-in and password screen', () => {
    resetStorage();
    for (const path of ['/login', '/register', '/verify-email', '/forgot-password', '/reset-password', '/auth/callback']) {
      expect(shouldProtectScreenshots(path, false)).toBe(true);
    }
  });

  it('protects ordinary screens only when the user enables Privacy Mode', () => {
    resetStorage();
    expect(shouldProtectScreenshots('/home', true)).toBe(true);
    expect(shouldProtectScreenshots('/analytics', true)).toBe(true);
  });

  it('stores the user choice on the device', () => {
    resetStorage();
    setPrivacyModeEnabled(true);
    expect(values.get('hidroally_privacy_mode')).toBe('1');
    expect(isPrivacyModeEnabled()).toBe(true);
    setPrivacyModeEnabled(false);
    expect(values.get('hidroally_privacy_mode')).toBe('0');
    expect(isPrivacyModeEnabled()).toBe(false);
  });
});
