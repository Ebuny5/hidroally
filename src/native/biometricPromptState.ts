const PROMPT_RESUME_GRACE_MS = 2500;

let externalPromptActive = false;
let suppressResumeUntil = 0;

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
