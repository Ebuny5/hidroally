import { isCheckInNotification } from '@/services/checkInPolicy';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/components/ui/use-toast';
import { loggingReminderService } from '@/services/LoggingReminderService';
import { notificationManager } from '@/services/NotificationManager';
import { climateAlertService } from '@/services/ClimateAlertService';
import { audioAlertPlayer, type AlertKind } from '@/utils/audioAlertPlayer';
import { shouldAutoPrompt } from '@/services/NativePermissions';
import { attachNativeTapHandler } from '@/services/NativeNotificationBridge';
import {
  captureDeviceLocation,
  initializeNativePush,
  requestNativePushPermissionAndRegister,
  setNativePushNavigationHandler,
  syncNativePushContext,
} from '@/services/NativePushService';
import { useAuth } from '@/contexts/AuthContext';
import { webPushService } from '@/services/WebPushService';
import { recordClimateAlertHistory } from '@/utils/climateHistoryStore';

type InAppNotificationDetail = {
  title: string;
  body: string;
  type: 'info' | 'success' | 'warning' | 'destructive';
};

const NotificationListener = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Installed phone app (Android/iOS): register for background climate alerts on
  // first open, even before sign-in. Closed-app alerts must not depend on login.
  useEffect(() => {
    if (user) return; // the signed-in effect below handles registration
    let cancelled = false;
    setNativePushNavigationHandler((url) => navigate(url));
    void (async () => {
      const ready = await initializeNativePush();
      if (cancelled) return;
      if (!ready) {
        const granted = (await shouldAutoPrompt())
          ? await notificationManager.requestNativePermissionsIfAvailable()
          : false;
        if (cancelled) return;
        if (granted) await requestNativePushPermissionAndRegister();
      }
      if (cancelled) return;
      await captureDeviceLocation();
      if (!cancelled) await syncNativePushContext();
    })().catch((e) => console.warn('Guest native push setup failed:', e));
    void attachNativeTapHandler((url) => navigate(url));

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncNativePushContext().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, navigate]);

  useEffect(() => {
    loggingReminderService.forceCheck(); // Clear old native check-ins even while signed out.
    if (!user) return; // Only initialize background tasks and ask for permissions if logged in

    console.log('🔔 NotificationListener: Initializing global notification services...');

    notificationManager;
    climateAlertService.initialize();
    // On Android/iOS: register the device for real FCM/APNs push so reminders and
    // climate alerts arrive while the app is closed (Web Push cannot do that in a
    // native WebView), then request OS-level permission and wire taps.
    setNativePushNavigationHandler((url) => navigate(url));
    void initializeNativePush();
    void shouldAutoPrompt()
      .then((allowed) => allowed ? notificationManager.requestNativePermissionsIfAvailable() : false)
      .then((granted) => {
      // Once the OS permission is granted, register with FCM/APNs in the same pass
      // so the device token is stored even on first launch.
      if (granted) void requestNativePushPermissionAndRegister();
    });
    void attachNativeTapHandler((url) => navigate(url));

    // Keep the background push subscription linked to this user + location,
    // so closed-app climate alerts work without any setup screen.
    const syncPush = () => {
      webPushService.syncSubscriptionContext().catch((e) => console.warn('Push context sync failed:', e));
      // Keep the native device row bound to this user + location as well.
      syncNativePushContext().catch((e) => console.warn('Native push context sync failed:', e));
    };
    syncPush();
    const syncInterval = setInterval(syncPush, 30 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') syncPush(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('climate:location-ready', syncPush);

    return () => {
      setNativePushNavigationHandler(null);
      loggingReminderService.cleanup();
      climateAlertService.cleanup();
      clearInterval(syncInterval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('climate:location-ready', syncPush);
    };
  }, [user]);

  // Unlock alert audio on the first user interaction so later timer- or push-
  // triggered climate alerts are not silently blocked by browser autoplay rules.
  useEffect(() => {
    const unlock = () => audioAlertPlayer.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  // Listen for Service Worker messages (open-tab Web Push wake-ups) for everyone.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handleSWMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'PUSH_RECEIVED') {
        const payload = event.data.data || {};
        const isClimate =
          payload.channel === 'climate' ||
          String(payload.tag || '').includes('climate') ||
          ['low', 'moderate', 'high', 'extreme'].includes(String(payload.kind || payload.type || ''));
        if (isClimate && payload.title) {
          const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
          recordClimateAlertHistory({
            title: String(payload.title),
            body: String(payload.body || ''),
            riskLevel: String(payload.kind || payload.type || ''),
            source: 'push',
            platform: 'web',
            seen: isVisible,
            url: String(payload.url || '/climate'),
          });
        }
      }
      if (event.data && event.data.type === 'PLAY_NOTIFICATION_SOUND') {
        const supportedKinds: AlertKind[] = ['reminder', 'checkin', 'missed-checkin', 'low', 'moderate', 'high', 'extreme'];
        const candidate = event.data.kind;
        const kind: AlertKind = supportedKinds.includes(candidate) ? candidate : 'reminder';
        if (isCheckInNotification({ kind })) return;
        console.log(`📱 Background Trigger: Playing voice alert for "${kind}"`);
        audioAlertPlayer.playAlert(kind).catch(err => {
          console.warn('📱 Background audio trigger failed (user interaction required?):', err);
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSWMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSWMessage);
    };
  }, []);

  useEffect(() => {
    const handleInAppNotification = (event: Event) => {
      const detail = (event as CustomEvent<InAppNotificationDetail>).detail;
      if (!detail?.title) return;

      toast({
        title: detail.title,
        description: detail.body,
        variant: detail.type === 'destructive' ? 'destructive' : 'default',
      });
    };

    window.addEventListener('sweatsmart-notification', handleInAppNotification as EventListener);
    return () => {
      window.removeEventListener('sweatsmart-notification', handleInAppNotification as EventListener);
    };
  }, []);

  // Route taps from native Android closed-app notification buttons (See weather, Log episode, Quick check-in).
  useEffect(() => {
    const bridge = (window as unknown as { HidroAllyFiles?: { consumePendingNotificationUrl?: () => string } }).HidroAllyFiles;
    const pending = bridge?.consumePendingNotificationUrl?.();
    if (pending && pending.startsWith('/')) {
      navigate(pending);
    }
    const onNativeNav = (event: Event) => {
      const target = (event as CustomEvent<string>).detail;
      if (typeof target === 'string' && target.startsWith('/')) {
        navigate(target);
      }
    };
    window.addEventListener('hidroally-navigate', onNativeNav as EventListener);
    return () => {
      window.removeEventListener('hidroally-navigate', onNativeNav as EventListener);
    };
  }, [navigate]);

  return null;
};

export default NotificationListener;
