import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { BiometryType, NativeBiometric } from "@capgo/capacitor-native-biometric";
import { ArrowLeft, Fingerprint, KeyRound, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import {
  isBiometricPromptSuppressed,
  markBiometricPromptState,
  setAppLockActive,
  verifyAccountPassword,
} from "@/native/biometricPromptState";

const BIOMETRIC_KEY = "app_biometric_unlock";
const VERIFY_TIMEOUT_MS = 30000;

function isBiometricEnabled(): boolean {
  try {
    return localStorage.getItem(BIOMETRIC_KEY) === "true";
  } catch {
    return false;
  }
}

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

/**
 * Biometric + device PIN + HidroAlly password app-lock gate for native Android/iOS builds.
 * Does nothing in a normal web browser.
 */
const BiometricLockManager = () => {
  const { user, loading, mfaRequired, mfaChecking, signOut } = useAuth();
  const isNative = Capacitor.isNativePlatform();
  const [locked, setLocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [passwordMode, setPasswordMode] = useState(false);
  const [password, setPassword] = useState("");
  const [checkingPassword, setCheckingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const initialChecked = useRef(false);
  const wasSignedOutRef = useRef(false);
  const verifyingRef = useRef(false);
  const wasBackgroundedRef = useRef(false);

  const hasEmailPasswordAuth = Boolean(
    user?.email &&
      (user.app_metadata?.provider === "email" ||
        (Array.isArray(user.app_metadata?.providers) &&
          user.app_metadata.providers.includes("email")) ||
        user.identities?.some((id) => id.provider === "email")),
  );

  const resetLockUi = useCallback(() => {
    setPasswordMode(false);
    setPassword("");
    setErrorMsg(null);
    setCheckingPassword(false);
    setSigningOut(false);
  }, []);

  const promptBiometric = useCallback(async () => {
    if (!isNative || verifyingRef.current) return;
    verifyingRef.current = true;
    wasBackgroundedRef.current = false;
    setVerifying(true);
    setErrorMsg(null);
    markBiometricPromptState(true);
    try {
      const avail = await NativeBiometric.isAvailable({ useFallback: true });
      if (!avail.isAvailable) {
        // Device no longer has biometrics or PIN configured; don't lock the user out.
        setLocked(false);
        resetLockUi();
        return;
      }
      await withTimeout(
        NativeBiometric.verifyIdentity({
          reason: "Unlock HidroAlly",
          title: "Unlock HidroAlly",
          subtitle: "Verify your identity to continue",
          description: "Use your fingerprint, face, or phone PIN to open the app",
          negativeButtonText: "Cancel",
          useFallback: true,
          maxAttempts: 5,
          allowedBiometryTypes: [
            BiometryType.FINGERPRINT,
            BiometryType.FACE_AUTHENTICATION,
            BiometryType.DEVICE_CREDENTIAL,
          ],
        }),
        VERIFY_TIMEOUT_MS,
        "Biometric verification timed out",
      );
      wasBackgroundedRef.current = false;
      setLocked(false);
      resetLockUi();
    } catch {
      wasBackgroundedRef.current = false;
      setErrorMsg("Verification was cancelled or did not match. Try again, use your password, or sign out.");
    } finally {
      markBiometricPromptState(false);
      verifyingRef.current = false;
      setVerifying(false);
    }
  }, [isNative, resetLockUi]);

  // Keep shared lock state synced so onboarding/permission modals wait until unlocked.
  useEffect(() => {
    const active = isNative && Boolean(user) && !mfaRequired && locked;
    setAppLockActive(active);
    return () => {
      setAppLockActive(false);
    };
  }, [isNative, user, mfaRequired, locked]);

  // Reset on sign-out, wait for any 2FA verification to finish, and lock on cold start
  // when reopening an already signed-in session.
  useEffect(() => {
    if (!isNative || loading) return;

    if (!user) {
      wasSignedOutRef.current = true;
      initialChecked.current = false;
      wasBackgroundedRef.current = false;
      setLocked(false);
      resetLockUi();
      return;
    }

    if (mfaChecking) return;

    if (mfaRequired) {
      // Never show biometric lock on top of the 2FA code screen.
      wasSignedOutRef.current = true;
      wasBackgroundedRef.current = false;
      setLocked(false);
      resetLockUi();
      return;
    }

    if (initialChecked.current) return;
    initialChecked.current = true;

    if (wasSignedOutRef.current) {
      // User just completed interactive login (password/Google + any 2FA);
      // keep App Unlock enabled, and lock on subsequent background returns or app reopens.
      wasSignedOutRef.current = false;
      return;
    }

    if (isBiometricEnabled()) {
      setLocked(true);
      void promptBiometric();
    }
  }, [isNative, loading, mfaChecking, mfaRequired, user, promptBiometric, resetLockUi]);

  // Re-lock only when the app genuinely leaves to the background and comes back,
  // never when MainActivity resumes from our own AuthActivity biometric dialog.
  useEffect(() => {
    if (!isNative || !user || mfaChecking || mfaRequired) return;
    let cancelled = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      if (!isBiometricEnabled()) {
        wasBackgroundedRef.current = false;
        return;
      }

      if (!isActive) {
        // Ignore the Activity pause caused by launching AuthActivity itself.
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
  }, [isNative, user, mfaChecking, mfaRequired, promptBiometric]);

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email || !password) {
      setErrorMsg("Please enter your HidroAlly password.");
      return;
    }

    setCheckingPassword(true);
    setErrorMsg(null);
    const result = await verifyAccountPassword(user.email, password);
    setCheckingPassword(false);

    if (result.ok === false) {
      setErrorMsg(
        result.reason === "invalid"
          ? "Incorrect password. Please try again."
          : "Could not verify password. Check your connection and try again.",
      );
      return;
    }

    wasBackgroundedRef.current = false;
    setLocked(false);
    resetLockUi();
  };

  const handleLockSignOut = async () => {
    if (signingOut || verifying || checkingPassword) return;
    setSigningOut(true);
    setErrorMsg(null);
    const ok = await signOut();
    if (!ok) {
      setSigningOut(false);
      setErrorMsg("Could not sign out. Check your connection and try again.");
      return;
    }
    setLocked(false);
    resetLockUi();
  };

  if (!isNative || !user || mfaRequired || !locked) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="HidroAlly App Lock"
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-gradient-to-br from-violet-600 via-purple-600 to-pink-500 px-6 text-white"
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
          {passwordMode
            ? "Enter your HidroAlly account password to unlock."
            : "Verify with your fingerprint, face, or phone PIN to continue."}
        </p>
        {errorMsg && (
          <p className="mt-3 text-xs font-medium text-red-600">{errorMsg}</p>
        )}

        {passwordMode ? (
          <form onSubmit={(e) => void handlePasswordUnlock(e)} className="mt-5 space-y-3 text-left">
            <div className="space-y-1.5">
              <Label htmlFor="lock-password" className="text-xs font-semibold text-gray-700">
                HidroAlly password
              </Label>
              <PasswordInput
                id="lock-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoFocus
                disabled={checkingPassword || signingOut}
              />
            </div>
            <Button
              type="submit"
              disabled={checkingPassword || signingOut || !password}
              className="h-12 w-full rounded-xl bg-violet-600 text-white hover:bg-violet-700"
            >
              <KeyRound className="mr-2 h-4 w-4" />
              {checkingPassword ? "Checking password..." : "Unlock"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={checkingPassword || signingOut}
              onClick={() => {
                setPasswordMode(false);
                setPassword("");
                setErrorMsg(null);
              }}
              className="h-11 w-full rounded-xl"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to fingerprint or PIN
            </Button>
          </form>
        ) : (
          <div className="mt-6 space-y-2">
            <Button
              type="button"
              onClick={() => void promptBiometric()}
              disabled={verifying || signingOut}
              className="h-12 w-full rounded-xl bg-violet-600 text-white hover:bg-violet-700"
            >
              <Fingerprint className="mr-2 h-5 w-5" />
              {verifying ? "Verifying..." : "Unlock with Fingerprint or PIN"}
            </Button>

            {hasEmailPasswordAuth && (
              <Button
                type="button"
                variant="outline"
                disabled={verifying || signingOut}
                onClick={() => {
                  setErrorMsg(null);
                  setPasswordMode(true);
                }}
                className="h-11 w-full rounded-xl border-gray-200 text-gray-800 hover:bg-gray-50"
              >
                <KeyRound className="mr-2 h-4 w-4" />
                Use HidroAlly password
              </Button>
            )}
          </div>
        )}

        <Button
          type="button"
          variant="ghost"
          disabled={verifying || checkingPassword || signingOut}
          onClick={() => void handleLockSignOut()}
          className="mt-2 h-10 w-full rounded-xl text-gray-600 hover:text-gray-900"
        >
          <LogOut className="mr-2 h-4 w-4" />
          {signingOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </div>
  );
};

export default BiometricLockManager;
