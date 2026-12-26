import { describe, expect, it } from "bun:test";
import { entryDecision } from './entryRoute';

describe('entryDecision', () => {
  it('sends the installed app to sign-in when nobody is signed in', () => {
    expect(entryDecision({ native: true, loading: false, signedIn: false })).toBe('/login');
  });
  it('sends a signed-in user to Home on both the app and the website', () => {
    expect(entryDecision({ native: true, loading: false, signedIn: true })).toBe('/home');
    expect(entryDecision({ native: false, loading: false, signedIn: true })).toBe('/home');
  });
  it('never shows the marketing page in the installed app while the session loads', () => {
    expect(entryDecision({ native: true, loading: true, signedIn: false })).toBe('wait');
  });
  it('sends a signed-out website user who has signed in here before to sign-in, not the marketing page', () => {
    expect(entryDecision({ native: false, loading: false, signedIn: false, returning: true })).toBe('/login');
    expect(entryDecision({ native: false, loading: true, signedIn: false, returning: true })).toBe('wait');
  });
  it('keeps the marketing page for first-time website visitors', () => {
    expect(entryDecision({ native: false, loading: false, signedIn: false })).toBe('landing');
    expect(entryDecision({ native: false, loading: true, signedIn: false })).toBe('landing');
  });
  it('routes a signed-in user still needing 2FA verification to /login instead of /home', () => {
    expect(entryDecision({ native: true, loading: false, signedIn: true, mfaRequired: true })).toBe('/login');
    expect(entryDecision({ native: false, loading: false, signedIn: true, mfaRequired: true })).toBe('/login');
  });
});
