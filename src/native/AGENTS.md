# src/native

- App lock rules live in src/native/appLock.ts (no native imports, tested with bun test); the lock screen and Profile both prompt with APP_LOCK_AUTHENTICATORS and check passwords through verifyAccountPassword — a fingerprint-only prompt and a lock re-armed right after sign-in trapped the owner.
