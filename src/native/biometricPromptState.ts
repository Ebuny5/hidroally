import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const PROMPT_RESUME_GRACE_MS = 2500;

let externalPromptActive = false;
let suppressResumeUntil = 0;
let appLockActive = false;
const appLockListeners = new Set<() => void>();

/**
 * Tracks whether our own native biometric prompt Activity is active (or just closed)
 * so Android returning focus to MainActivity is never mistaken for coming back from
 * another app and triggering an immediate re-lock loop.
 */
export function markBiometricPromptState(active: boolean) {
  externalPromptActive = active;
  if (!active) {
    suppressResumeUntil = Date.now() + PROMPT_RESUME_GRACE_MS;
  }
}

export function isBiometricPromptSuppressed(): boolean {
  return externalPromptActive || Date.now() <= suppressResumeUntil;
}

export function setAppLockActive(active: boolean) {
  if (appLockActive === active) return;
  appLockActive = active;
  appLockListeners.forEach((listener) => listener());
}

export function isAppLockActive(): boolean {
  return appLockActive;
}

export function subscribeAppLock(listener: () => void): () => void {
  appLockListeners.add(listener);
  return () => {
    appLockListeners.delete(listener);
  };
}

export async function verifyAccountPassword(
  email: string,
  password: string,
): Promise<{ ok: true } | { ok: false; reason: "invalid" | "network" }> {
  // Use a non-persisting client so checking the password never downgrades an active aal2 MFA session.
  const internal = supabase as unknown as { supabaseUrl?: string; supabaseKey?: string };
  const url = internal.supabaseUrl || import.meta.env.VITE_SUPABASE_URL;
  const key = internal.supabaseKey || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return { ok: false, reason: "network" };
  }

  try {
    const verifyClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error } = await verifyClient.auth.signInWithPassword({
      email,
      password,
    });
    if (!error) return { ok: true };
    if (/invalid login credentials|invalid.*password|email not confirmed/i.test(error.message)) {
      return { ok: false, reason: "invalid" };
    }
    return { ok: false, reason: "network" };
  } catch {
    return { ok: false, reason: "network" };
  }
}
