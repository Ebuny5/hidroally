/**
 * App lock rules shared by the lock screen and the Profile switch.
 * Kept free of native imports so the rules can be tested on their own.
 */

export const APP_LOCK_KEY = "app_biometric_unlock";
/** Set while nobody is signed in, so the next sign-in is not asked to unlock again. */
export const APP_LOCK_SIGNED_OUT_KEY = "app_lock_signed_out";

// BiometryType values of @capgo/capacitor-native-biometric.
const FINGERPRINT = 3;
const FACE_AUTHENTICATION = 4;
const DEVICE_CREDENTIAL = 7;

/**
 * What the phone's own unlock sheet accepts: fingerprint, face, or the phone's
 * PIN, pattern or password. Including the device credential is what makes Android
 * show its "Use PIN" option, so a missed fingerprint never leaves the person stuck.
 */
export const APP_LOCK_AUTHENTICATORS: number[] = [FINGERPRINT, FACE_AUTHENTICATION, DEVICE_CREDENTIAL];

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function read(store: Store | undefined, key: string): string | null {
  try {
    return (store ?? localStorage).getItem(key);
  } catch {
    return null;
  }
}

function write(store: Store | undefined, key: string, value: string | null) {
  try {
    const target = store ?? localStorage;
    if (value === null) target.removeItem(key);
    else target.setItem(key, value);
  } catch {
    // Storage can be unavailable; the lock then simply stays off.
  }
}

export function isAppLockEnabled(store?: Store): boolean {
  return read(store, APP_LOCK_KEY) === "true";
}

export function setAppLockEnabled(enabled: boolean, store?: Store) {
  write(store, APP_LOCK_KEY, enabled ? "true" : "false");
}

/** Call whenever the app sees that nobody is signed in. */
export function noteSignedOut(store?: Store) {
  write(store, APP_LOCK_SIGNED_OUT_KEY, "true");
}

/**
 * Decides whether the lock screen goes up when a signed-in person first appears.
 * Someone who has just typed their email and password has proved who they are,
 * so they go straight in; only reopening the app on a kept session locks.
 */
export function shouldLockForSession(store?: Store): boolean {
  const justSignedIn = read(store, APP_LOCK_SIGNED_OUT_KEY) === "true";
  if (justSignedIn) {
    write(store, APP_LOCK_SIGNED_OUT_KEY, null);
    return false;
  }
  return isAppLockEnabled(store);
}

interface AccountLike {
  email?: string | null;
  app_metadata?: { provider?: string; providers?: string[] } | null;
  identities?: Array<{ provider?: string }> | null;
}

/** True when the account has a HidroAlly password (not Google-only). */
export function hasAccountPassword(user: AccountLike | null | undefined): boolean {
  if (!user?.email) return false;
  return Boolean(
    user.app_metadata?.provider === "email" ||
      (Array.isArray(user.app_metadata?.providers) && user.app_metadata.providers.includes("email")) ||
      user.identities?.some((id) => id.provider === "email"),
  );
}

/** Plain words for why the phone's unlock sheet closed without unlocking. */
export function unlockFailureMessage(error: unknown): string {
  const code = String((error as { code?: unknown } | null)?.code ?? "");
  if (code === "15" || code === "16") {
    return "Unlock was cancelled. Try again, or use your HidroAlly password below.";
  }
  if (code === "2" || code === "4") {
    return "Too many tries. Use your phone PIN, or your HidroAlly password below.";
  }
  return "That did not unlock the app. Try again, or use your HidroAlly password below.";
}

// Whether the lock screen is on show, so pop-ups underneath can wait for it.
let lockShowing = false;
const lockListeners = new Set<() => void>();

export function setAppLockShowing(showing: boolean) {
  if (lockShowing === showing) return;
  lockShowing = showing;
  lockListeners.forEach((listener) => listener());
}

export function isAppLockShowing(): boolean {
  return lockShowing;
}

export function subscribeAppLockShowing(listener: () => void): () => void {
  lockListeners.add(listener);
  return () => void lockListeners.delete(listener);
}
