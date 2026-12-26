import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { NativeBiometric } from "@capgo/capacitor-native-biometric";
import { Fingerprint, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import {
  isBiometricPromptSuppressed,
  markBiometricPromptState,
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
 * Real biometric app-lock gate for native Android/iOS builds only.
 * Does nothing in a normal web browser.
 */
const BiometricLockManager = () => {
  const { user, loading, signOut } = useAuth();
  const isNative = Capacitor.isNativePlatform();
  const [locked, setLocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const initialChecked = useRef(false);
  const verifyingRef = useRef(false);
  const wasBackgroundedRef = useRef(false);

  const promptBiometric = useCallback(async () => {
    if (!isNative || verifyingRef.current) return;
    verifyingRef.current = true;
    wasBackgroundedRef.current = false;
    setVerifying(true);
    setErrorMsg(null);
    try {
      const avail = await NativeBiometric.isAvailable();
      if (!avail.isAvailable) {
        // Device no longer has biometrics configured; don't lock the user out.
        setLocked(false);
        return;
      }
      await withTimeout(
        NativeBiometric.verifyIdentity({
          reason: "Unlock HidroAlly",
          title: "Unlock HidroAlly",
          subtitle: "Verify your identity to continue",
          description: "Use your fingerprint or face to open the app",
          negativeButtonText: "Cancel",
          maxAttempts: 5,
        }),
        VERIFY_TIMEOUT_MS,
        "Biometric verification timed out",
      );
      markBiometricPromptState(false);
      wasBackgroundedRef.current = false;
      setLocked(false);
    } catch {
      markBiometricPromptState(false);
      wasBackgroundedRef.current = false;
      setErrorMsg("Verification did not complete. Tap below to try your fingerprint again.");
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  }, [isNative]);

  // Lock once on initial native launch if the user enabled App unlock.
  useEffect(() => {
    if (!isNative || loading || !user || initialChecked.current) return;
    initialChecked.current = true;
    if (isBiometricEnabled()) {
      setLocked(true);
      void promptBiometric();
    }
  }, [isNative, loading, user, promptBiometric]);

  // Re-lock only when the app genuinely leaves to the background and comes back,
  // never when MainActivity resumes from our own AuthActivity biometric dialog.
  useEffect(() => {
    if (!isNative || !user) return;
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
  }, [isNative, user, promptBiometric]);

  if (!isNative || !user || !locked) return null;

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
          Verify with your biometrics to continue.
        </p>
        {errorMsg && (
          <p className="mt-3 text-xs font-medium text-red-600">{errorMsg}</p>
        )}
        <Button
          type="button"
          onClick={() => void promptBiometric()}
          disabled={verifying}
          className="mt-6 h-12 w-full rounded-xl bg-violet-600 text-white hover:bg-violet-700"
        >
          <Fingerprint className="mr-2 h-5 w-5" />
          {verifying ? "Verifying..." : "Unlock with Biometrics"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setLocked(false);
            void signOut();
          }}
          className="mt-2 h-10 w-full rounded-xl text-gray-600 hover:text-gray-900"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Sign out
        </Button>
      </div>
    </div>
  );
};

export default BiometricLockManager;
