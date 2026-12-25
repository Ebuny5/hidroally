import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { NativeBiometric } from "@capgo/capacitor-native-biometric";
import { Fingerprint, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

const BIOMETRIC_KEY = "app_biometric_unlock";

function isBiometricEnabled(): boolean {
  try {
    return localStorage.getItem(BIOMETRIC_KEY) === "true";
  } catch {
    return false;
  }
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
  const initialChecked = useRef(false);
  const verifyingRef = useRef(false);

  const promptBiometric = useCallback(async () => {
    if (!isNative || verifyingRef.current) return;
    verifyingRef.current = true;
    setVerifying(true);
    setErrorMsg(null);
    try {
      const avail = await NativeBiometric.isAvailable();
      if (!avail.isAvailable) {
        // Device no longer has biometrics configured; don't lock the user out.
        setLocked(false);
        return;
      }
      await NativeBiometric.verifyIdentity({
        reason: "Unlock HidroAlly",
        title: "Unlock HidroAlly",
        subtitle: "Verify your identity to continue",
        description: "Use your fingerprint or face to open the app",
      });
      setLocked(false);
    } catch {
      setErrorMsg("Verification was canceled or did not match. Please try again.");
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

  // Re-lock whenever the app returns from the background.
  useEffect(() => {
    if (!isNative || !user) return;
    let cancelled = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive && isBiometricEnabled()) {
        setLocked(true);
        void promptBiometric();
      }
    }).then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    }).catch(() => {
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
        <img
          src="/sweatsmart-logo.png"
          alt="HidroAlly"
          className="mx-auto h-16 w-16 rounded-2xl object-cover shadow-md"
        />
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
