import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { NativeBiometric } from "@capgo/capacitor-native-biometric";
import { Fingerprint, KeyRound, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import {
  isBiometricPromptSuppressed,
  markBiometricPromptState,
} from "@/native/biometricPromptState";
import {
  APP_LOCK_AUTHENTICATORS,
  hasAccountPassword,
  isAppLockEnabled,
  noteSignedOut,
  setAppLockShowing,
  shouldLockForSession,
  unlockFailureMessage,
} from "@/native/appLock";
import { verifyAccountPassword } from "@/native/verifyAccountPassword";

// Long enough to type a phone PIN; only guards against a sheet that never answers.
const VERIFY_TIMEOUT_MS = 120000;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** True while a saved session is still on the phone, even if it has not loaded yet. */
function hasStoredSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) ?? "")) return true;
    }
  } catch {
    // Treat unreadable storage as "no saved session".
  }
  return false;
}

/**
 * App lock for the native Android/iOS builds only; does nothing in a browser.
 * The phone's own sheet takes fingerprint, face or the phone PIN, and the
 * HidroAlly password is always offered as a second way in.
 */
const BiometricLockManager = () => {
  const { user, loading, signOut } = useAuth();
  const isNative = Capacitor.isNativePlatform();
  const [locked, setLocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [checkingPassword, setCheckingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const sessionHandled = useRef(false);
  const verifyingRef = useRef(false);
  const wasBackgroundedRef = useRef(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const userId = user?.id ?? null;
  const canUsePassword = hasAccountPassword(user);

  const unlock = useCallback(() => {
    wasBackgroundedRef.current = false;
    setLocked(false);
    setErrorMsg(null);
    setShowPassword(false);
    setPassword("");
    setPasswordError(null);
  }, []);

  const promptBiometric = useCallback(async () => {
    if (!isNative || verifyingRef.current) return;
    verifyingRef.current = true;
    wasBackgroundedRef.current = false;
    setVerifying(true);
    setErrorMsg(null);
    try {
      const avail = await NativeBiometric.isAvailable({ useFallback: true });
      if (!avail.isAvailable) {
        // The phone has no screen lock at all any more; don't lock the person out.
        unlock();
        return;
      }
      await withTimeout(
        NativeBiometric.verifyIdentity({
          reason: "Unlock HidroAlly",
          title: "Unlock HidroAlly",
          subtitle: "Confirm it is you to continue",
          description: "Use your fingerprint, face or phone PIN",
          useFallback: true,
          maxAttempts: 5,
          allowedBiometryTypes: APP_LOCK_AUTHENTICATORS,
        }),
        VERIFY_TIMEOUT_MS,
        "App unlock timed out",
      );
      markBiometricPromptState(false);
      unlock();
    } catch (error) {
      markBiometricPromptState(false);
      wasBackgroundedRef.current = false;
      setErrorMsg(unlockFailureMessage(error));
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  }, [isNative, unlock]);

  // Decide once per signed-in session whether the lock goes up. A fresh sign-in
  // (email and password just typed) goes straight in; reopening the app locks.
  useEffect(() => {
    if (!isNative || loading) return;
    if (!userId) {
      sessionHandled.current = false;
      if (!hasStoredSession()) noteSignedOut();
      unlock();
      return;
    }
    if (sessionHandled.current) return;
    sessionHandled.current = true;
    wasBackgroundedRef.current = false;
    if (shouldLockForSession()) {
      setLocked(true);
      void promptBiometric();
    }
  }, [isNative, loading, userId, promptBiometric, unlock]);

  // Re-lock only when the app genuinely leaves to the background and comes back,
  // never when MainActivity resumes from our own unlock sheet.
  useEffect(() => {
    if (!isNative || !userId) return;
    let cancelled = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      if (!isAppLockEnabled()) {
        wasBackgroundedRef.current = false;
        return;
      }

      if (!isActive) {
        // Ignore the Activity pause caused by launching the unlock sheet itself.
        if (!verifyingRef.current && !isBiometricPromptSuppressed()) {
          wasBackgroundedRef.current = true;
        }
        return;
      }

      // App returned to foreground.
      if (verifyingRef.current || isBiometricPromptSuppressed()) {
        wasBackgroundedRef.current = false;
        return;
      }

      if (wasBackgroundedRef.current) {
        wasBackgroundedRef.current = false;
        setLocked(true);
        void promptBiometric();
      }
    })
      .then((handle) => {
        if (cancelled) {
          void handle.remove();
        } else {
          listenerHandle = handle;
        }
      })
      .catch(() => {
        // ignore listener setup issues on unsupported platforms
      });

    return () => {
      cancelled = true;
      if (listenerHandle) void listenerHandle.remove();
    };
  }, [isNative, userId, promptBiometric]);

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email || !password || checkingPassword) return;
    setCheckingPassword(true);
    setPasswordError(null);
    try {
      if (await verifyAccountPassword(user.email, password)) {
        unlock();
      } else {
        setPasswordError("That password is not right. Please try again.");
      }
    } catch {
      setPasswordError("Could not check your password. Check your connection and try again.");
    } finally {
      setCheckingPassword(false);
    }
  };

  // The lock stays up until the person is really signed out: the session effect
  // above takes it down, and records the sign-out, once nobody is signed in.
  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setErrorMsg(null);
    try {
      await signOut();
      // Only still on screen if the sign-out did not go through (no signal, for example).
      setErrorMsg("Could not sign out. Check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const showing = isNative && Boolean(user) && locked;

  // Pop-ups that were open underneath wait until the app is unlocked.
  useEffect(() => {
    setAppLockShowing(showing);
    return () => setAppLockShowing(false);
  }, [showing]);

  // A pop-up left open underneath would otherwise pull the cursor out of the
  // password box and treat taps here as taps outside itself.
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!showing || !overlay) return;
    const keepInside = (event: Event) => event.stopPropagation();
    const events = ["focusin", "focusout", "pointerdown"] as const;
    events.forEach((name) => overlay.addEventListener(name, keepInside));
    return () => events.forEach((name) => overlay.removeEventListener(name, keepInside));
  }, [showing]);

  if (!showing) return null;

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="HidroAlly App Lock"
      className="fixed inset-0 z-[200] pointer-events-auto flex flex-col items-center justify-center overflow-y-auto bg-gradient-to-br from-violet-600 via-purple-600 to-pink-500 px-6 py-8 text-white"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white/95 p-8 text-center text-gray-900 shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 p-2 shadow-md">
          {logoFailed ? (
            <Fingerprint className="h-9 w-9 text-white" />
          ) : (
            <img
              src="/sweatsmart-logo.png"
              alt="HidroAlly"
              onError={() => setLogoFailed(true)}
              className="h-full w-full rounded-xl object-contain"
            />
          )}
        </div>
        <h2 className="mt-4 text-xl font-bold">HidroAlly is locked</h2>
        <p className="mt-1 text-sm text-gray-500">
          Use your fingerprint, face or phone PIN to continue.
        </p>
        {errorMsg && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-600">{errorMsg}</p>
        )}
        <Button
          type="button"
          onClick={() => void promptBiometric()}
          disabled={verifying}
          className="mt-6 h-14 w-full rounded-xl bg-violet-600 text-white hover:bg-violet-700"
        >
          <Fingerprint className="mr-2 h-5 w-5" />
          {verifying ? "Waiting for your phone..." : "Unlock with fingerprint or PIN"}
        </Button>

        {canUsePassword && !showPassword && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowPassword(true)}
            className="mt-3 h-14 w-full rounded-xl border-violet-200 bg-white text-violet-700 hover:bg-violet-50 hover:text-violet-800"
          >
            <KeyRound className="mr-2 h-5 w-5" />
            Use HidroAlly password
          </Button>
        )}

        {canUsePassword && showPassword && (
          <form onSubmit={handlePasswordUnlock} className="mt-4 space-y-3 text-left">
            <Label htmlFor="app-lock-password" className="text-sm font-semibold text-gray-800">
              HidroAlly password
            </Label>
            <Input
              id="app-lock-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(null);
              }}
              className="h-14 rounded-xl bg-white text-gray-900"
            />
            {passwordError && (
              <p role="alert" className="text-xs font-medium text-red-600">{passwordError}</p>
            )}
            <Button
              type="submit"
              disabled={checkingPassword || !password}
              className="h-14 w-full rounded-xl bg-violet-600 text-white hover:bg-violet-700"
            >
              {checkingPassword ? "Checking..." : "Unlock with password"}
            </Button>
          </form>
        )}

        <Button
          type="button"
          variant="ghost"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="mt-3 h-14 w-full rounded-xl text-gray-600 hover:text-gray-900"
        >
          <LogOut className="mr-2 h-4 w-4" />
          {signingOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </div>
  );
};

export default BiometricLockManager;
