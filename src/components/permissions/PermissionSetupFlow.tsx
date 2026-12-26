import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { isAppLockActive, subscribeAppLock } from '@/native/biometricPromptState';
import {
  OPEN_SETUP_EVENT,
  checkLocationPermission,
  checkNotificationPermission,
  isNativeApp,
  isSetupDone,
  openAppSettings,
  requestLocationPermission,
  requestNotificationPermission,
  setSetupDone,
  type PermState,
} from '@/services/NativePermissions';
import { ArtImage, BellArt, PinArt, ReadyArt, SettingsArt } from './PermissionArt';

type Step = 'notifications' | 'location' | 'ready';

const ORDER: Step[] = ['notifications', 'location', 'ready'];

const COPY = {
  notifications: {
    title: 'Get warned before it starts',
    body: 'Allow notifications so HidroAlly can alert you about heat and humidity, even when the app is closed.',
    allow: 'Allow notifications',
    where: 'Notifications',
  },
  location: {
    title: 'Weather where you are',
    body: 'Allow location so we can check the local weather. It is only used to calculate your sweat risk.',
    allow: 'Allow location',
    where: 'Permissions, then Location',
  },
} as const;

/**
 * First-run setup for the installed Android/iOS app: explains why, asks for
 * each permission in turn, and if the phone blocks it, sends the user to the
 * right Settings page and re-checks when they come back.
 */
export const PermissionSetupFlow = () => {
  const { pathname } = useLocation();
  const { mfaRequired, mfaChecking } = useAuth();
  const [appLocked, setAppLocked] = useState(() => isAppLockActive());
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('notifications');
  const [notif, setNotif] = useState<PermState>('prompt');
  const [loc, setLoc] = useState<PermState>('prompt');
  const [blocked, setBlocked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAppLocked(isAppLockActive());
    return subscribeAppLock(() => {
      setAppLocked(isAppLockActive());
    });
  }, []);

  const refresh = useCallback(async () => {
    const [n, l] = await Promise.all([checkNotificationPermission(), checkLocationPermission()]);
    setNotif(n);
    setLoc(l);
    return { n, l };
  }, []);

  const firstOpenStep = (n: PermState, l: PermState): Step =>
    n !== 'granted' ? 'notifications' : l !== 'granted' ? 'location' : 'ready';

  // Wait until the app is unlocked (and any 2FA verification is finished) before opening.
  useEffect(() => {
    if (appLocked || mfaChecking || mfaRequired) {
      setOpen(false);
      return;
    }
    if (!isNativeApp() || isSetupDone() || pathname !== '/home') return;
    let cancelled = false;
    void refresh().then(({ n, l }) => {
      if (cancelled || isAppLockActive()) return;
      if (n === 'granted' && l === 'granted') {
        setSetupDone(true);
        return;
      }
      setStep(firstOpenStep(n, l));
      setOpen(true);
    });
    return () => { cancelled = true; };
  }, [appLocked, mfaChecking, mfaRequired, refresh, pathname]);

  // Let Settings reopen the flow.
  useEffect(() => {
    const reopen = () => {
      if (!isNativeApp()) return;
      setSetupDone(false);
      setBlocked({});
      void refresh().then(({ n, l }) => {
        setStep(firstOpenStep(n, l));
        setOpen(true);
      });
    };
    window.addEventListener(OPEN_SETUP_EVENT, reopen);
    return () => window.removeEventListener(OPEN_SETUP_EVENT, reopen);
  }, [refresh]);

  // When the user comes back from phone Settings, re-check and move on.
  useEffect(() => {
    if (!open || !isNativeApp()) return;
    let remove: (() => void) | undefined;
    let disposed = false;
    void import('@capacitor/app').then(async ({ App }) => {
      const h = await App.addListener('appStateChange', async ({ isActive }) => {
        if (!isActive) return;
        const { n, l } = await refresh();
        setStep((cur) => {
          if (cur === 'notifications' && n === 'granted') return 'location';
          if (cur === 'location' && l === 'granted') return 'ready';
          return cur;
        });
        setBlocked((b) => ({ ...b, ...(n === 'granted' ? { notifications: false } : {}), ...(l === 'granted' ? { location: false } : {}) }));
      });
      if (disposed) void h.remove();
      else remove = () => void h.remove();
    });
    return () => { disposed = true; remove?.(); };
  }, [open, refresh]);

  const next = () => setStep((cur) => ORDER[Math.min(ORDER.indexOf(cur) + 1, ORDER.length - 1)]);

  const allow = async () => {
    if (step === 'ready') return;
    setBusy(true);
    try {
      const result = step === 'notifications' ? await requestNotificationPermission() : await requestLocationPermission();
      if (step === 'notifications') setNotif(result);
      else setLoc(result);
      if (result === 'granted') {
        setBlocked((b) => ({ ...b, [step]: false }));
        next();
      } else {
        setBlocked((b) => ({ ...b, [step]: true }));
      }
    } catch {
      setBlocked((b) => ({ ...b, [step]: true }));
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    setSetupDone(true);
    setOpen(false);
  };

  if (!open || appLocked || mfaRequired) return null;

  const isReady = step === 'ready';
  const isBlocked = !isReady && blocked[step];
  const copy = !isReady ? COPY[step] : null;
  const platformName = Capacitor.getPlatform() === 'ios' ? 'iPhone Settings' : 'phone settings';

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) finish(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-3xl border-border bg-background p-6 text-foreground shadow-2xl [&>button]:min-h-14 [&>button]:min-w-14">
        <DialogTitle className="sr-only">Set up your alerts</DialogTitle>
        <DialogDescription className="sr-only">Choose notification and location access for local climate alerts.</DialogDescription>
        <div className="mb-4 flex justify-center gap-2" aria-hidden="true">
          {ORDER.map((s) => (
            <span
              key={s}
              className={`h-1.5 rounded-full transition-all ${s === step ? 'w-8 bg-primary' : 'w-3 bg-muted'}`}
            />
          ))}
        </div>

        <div className="flex justify-center">
          {isReady ? (
            <ArtImage name="ready" fallback={<ReadyArt />} />
          ) : isBlocked ? (
            <ArtImage name="settings" fallback={<SettingsArt />} />
          ) : step === 'notifications' ? (
            <ArtImage name="notifications" fallback={<BellArt />} />
          ) : (
            <ArtImage name="location" fallback={<PinArt />} />
          )}
        </div>

        {isReady ? (
          <>
            <h2 className="mt-2 text-center text-2xl font-black text-foreground">Setup complete</h2>
            <ul className="mt-5 space-y-3">
              {[
                ['Alerts', notif],
                ['Local weather', loc],
              ].map(([label, state]) => (
                <li key={label as string} className="flex items-center gap-3 rounded-2xl bg-muted/70 px-4 py-3">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full ${state === 'granted' ? 'bg-primary' : 'bg-muted'}`}
                  >
                    {state === 'granted' ? <Check className="h-4 w-4 text-foreground" /> : <span className="text-xs text-foreground">-</span>}
                  </span>
                  <div className="flex-1 text-sm font-bold text-foreground">{label as string}</div>
                  <div className="text-xs text-muted-foreground">{state === 'granted' ? 'On' : 'Off, turn on later in Settings'}</div>
                </li>
              ))}
            </ul>
            <Button className="mt-6 min-h-14 w-full rounded-2xl text-base font-bold" onClick={finish}>
              Start using HidroAlly
            </Button>
          </>
        ) : isBlocked ? (
          <>
            <h2 className="mt-2 text-center text-2xl font-black text-foreground">One quick step in settings</h2>
            <p className="mt-2 text-center text-sm text-muted-foreground">
              Access is not enabled. You can change it in your phone settings:
            </p>
            <ol className="mt-4 space-y-2 text-sm text-foreground">
              <li className="rounded-xl bg-muted/70 px-4 py-2">1. Tap <b>Open {platformName}</b> below</li>
              <li className="rounded-xl bg-muted/70 px-4 py-2">2. Tap <b>{copy!.where}</b></li>
              <li className="rounded-xl bg-muted/70 px-4 py-2">3. Switch it on, then come back to HidroAlly</li>
            </ol>
            <Button className="mt-5 min-h-14 w-full rounded-2xl text-base font-bold" onClick={() => void openAppSettings()}>
              Open {platformName}
            </Button>
            <button className="mt-6 min-h-14 w-full rounded-2xl text-sm font-semibold text-muted-foreground hover:text-foreground" onClick={next}>
              Skip for now
            </button>
          </>
        ) : (
          <>
            <h2 className="mt-2 text-center text-2xl font-black text-foreground">{copy!.title}</h2>
            <p className="mt-2 text-center text-sm text-muted-foreground">{copy!.body}</p>
            <Button className="mt-6 min-h-14 w-full rounded-2xl text-base font-bold" onClick={() => void allow()} disabled={busy}>
              {busy ? 'Waiting...' : copy!.allow}
              {!busy && <ChevronRight className="ml-1 h-4 w-4" />}
            </Button>
            <button className="mt-6 min-h-14 w-full rounded-2xl text-sm font-semibold text-muted-foreground hover:text-foreground" onClick={next}>
              Not now
            </button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PermissionSetupFlow;
