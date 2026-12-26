import { describe, expect, it } from "bun:test";
import {
  APP_LOCK_AUTHENTICATORS,
  hasAccountPassword,
  isAppLockEnabled,
  noteSignedOut,
  setAppLockEnabled,
  shouldLockForSession,
} from "./appLock";

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("app lock", () => {
  it("locks when the app is reopened on a kept session with the lock on", () => {
    const store = memoryStore();
    setAppLockEnabled(true, store);
    expect(shouldLockForSession(store)).toBe(true);
  });

  it("never locks when the lock is off", () => {
    const store = memoryStore();
    setAppLockEnabled(false, store);
    expect(shouldLockForSession(store)).toBe(false);
  });

  it("lets someone straight in after signing out and signing back in, then locks on the next reopen", () => {
    const store = memoryStore();
    setAppLockEnabled(true, store);
    noteSignedOut(store);
    expect(shouldLockForSession(store)).toBe(false);
    expect(isAppLockEnabled(store)).toBe(true);
    expect(shouldLockForSession(store)).toBe(true);
  });

  it("accepts the phone PIN, pattern or password as well as fingerprint and face", () => {
    expect(APP_LOCK_AUTHENTICATORS).toEqual([3, 4, 7]);
  });

  it("offers the HidroAlly password only to accounts that have one", () => {
    expect(hasAccountPassword({ email: "a@b.com", app_metadata: { provider: "email" } })).toBe(true);
    expect(hasAccountPassword({ email: "a@b.com", app_metadata: { provider: "google", providers: ["google"] }, identities: [{ provider: "google" }] })).toBe(false);
    expect(hasAccountPassword(null)).toBe(false);
  });
});
