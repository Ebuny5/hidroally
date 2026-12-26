import { isCheckInNotification, isRetiredCheckIn } from './checkInPolicy';
/**
 * Native notification bridge — uses Capacitor LocalNotifications when running
 * inside the native Android/iOS shell, so reminders + climate alerts fire
 * even when the app is backgrounded or the screen is off.
 *
 * On the web build these calls become no-ops and the existing Web Push /
 * Web Notification path continues to run.
 */

let capCache: {
  isNative: boolean;
  LocalNotifications?: typeof import('@capacitor/local-notifications').LocalNotifications;
  PushNotifications?: typeof import('@capacitor/push-notifications').PushNotifications;
  Capacitor?: any;
} | null = null;

async function loadCapacitor() {
  if (capCache) return capCache;
  try {
    const { Capacitor } = await import('@capacitor/core');
    const isNative = Capacitor.isNativePlatform?.() ?? false;
    if (!isNative) {
      capCache = { isNative: false };
      return capCache;
    }
    const [{ LocalNotifications }, { PushNotifications }] = await Promise.all([
      import('@capacitor/local-notifications'),
      import('@capacitor/push-notifications'),
    ]);
    capCache = { isNative: true, LocalNotifications, PushNotifications, Capacitor };
  } catch {
    capCache = { isNative: false };
  }
  return capCache;
}

export async function isNativeApp(): Promise<boolean> {
  const c = await loadCapacitor();
  return c.isNative;
}

export async function ensureNativeChannels(): Promise<void> {
  const c = await loadCapacitor();
  if (!c.isNative || !c.LocalNotifications || !c.Capacitor) return;

  if (c.Capacitor.getPlatform() === 'android') {
    try {
      await c.LocalNotifications.createChannel({
        id: 'climate',
        name: 'Climate Alerts',
        description: 'Real-time sweat risk alerts',
        importance: 5,
        visibility: 1,
        vibration: true,
      });
      // Smart check-ins sent by the server: the phone's own notification sound, no voice.
      await c.LocalNotifications.createChannel({
        id: 'reminder',
        name: 'Check-in Reminders',
        description: 'Daily sweat tracking reminders',
        importance: 5,
        visibility: 1,
        vibration: true,
      });
      // Spoken climate alerts: a channel's sound is fixed when it is created, so each
      // risk level gets its own channel. Android raw resource names omit ".mp3".
      const voiceChannels: Array<[string, string, string]> = [
        ['climate_voice_low', 'Climate Alerts: Low', 'climate_low'],
        ['climate_voice_moderate', 'Climate Alerts: Moderate', 'climate_moderate'],
        ['climate_voice_high', 'Climate Alerts: High', 'climate_high'],
        ['climate_voice_extreme', 'Climate Alerts: Extreme', 'climate_extreme'],
      ];
      for (const [id, name, sound] of voiceChannels) {
        await c.LocalNotifications.createChannel({
          id,
          name,
          description: 'Spoken HidroAlly climate alert, also when the app is closed',
          importance: 5,
          visibility: 1,
          vibration: true,
          sound,
        });
      }
      if (typeof c.LocalNotifications.registerActionTypes === 'function') {
        await c.LocalNotifications.registerActionTypes({
          types: [
            {
              id: 'CLIMATE_ALERT_ACTIONS',
              actions: [
                { id: 'climate', title: 'See weather' },
                { id: 'log', title: 'Log episode' },
              ],
            },
          ],
        });
      }
      console.log('✅ Native notification channels and actions ensured');
    } catch (e) {
      console.warn('Failed to create native channels:', e);
    }
  }
}

export async function requestNativePermissions(): Promise<boolean> {
  const c = await loadCapacitor();
  if (!c.isNative || !c.LocalNotifications || !c.Capacitor) return false;
  try {
    const local = await c.LocalNotifications.requestPermissions();

    // Ensure high-priority channels exist on Android
    await ensureNativeChannels();

    if (c.PushNotifications) {
      const push = await c.PushNotifications.requestPermissions();
      if (push.receive === 'granted') {
        await c.PushNotifications.register();
      }
    }
    return local.display === 'granted';
  } catch (e) {
    console.warn('Native permission request failed:', e);
    return false;
  }
}

/** Schedule a one-shot local notification at a specific time. */
export async function scheduleNativeReminder(opts: {
  id: number;
  at: Date;
  title: string;
  body: string;
  url?: string;
  channelId?: string;
}): Promise<boolean> {
  // The server sends the check-in; a second one timed on the phone would duplicate it.
  return false;
}

/** Fire an immediate native notification (used for real background push mirroring or explicit tests). */
export async function showNativeNotification(opts: {
  id?: number;
  title: string;
  body: string;
  url?: string;
  channelId?: string;
  historyId?: string;
  sound?: string;
}): Promise<boolean> {
  if (isRetiredCheckIn(opts)) return false;
  const c = await loadCapacitor();
  if (!c.isNative || !c.LocalNotifications) return false;
  try {
    const isClimate = (opts.channelId || '').startsWith('climate');
    const resolvedSound =
      opts.sound ||
      ((opts.channelId || '').startsWith('climate_voice_')
        ? (opts.channelId || '').replace('climate_voice_', 'climate_')
        : undefined);
    await c.LocalNotifications.schedule({
      notifications: [
        {
          id: opts.id ?? Math.floor(Date.now() % 2147483647),
          title: opts.title,
          body: opts.body,
          largeBody: opts.body,
          summaryText: isClimate ? 'Climate Alert' : undefined,
          actionTypeId: isClimate ? 'CLIMATE_ALERT_ACTIONS' : undefined,
          sound: resolvedSound,
          schedule: { at: new Date(Date.now() + 500), allowWhileIdle: true },
          smallIcon: 'ic_stat_icon_config_sample',
          channelId: opts.channelId || 'climate',
          extra: { url: opts.url ?? '/', historyId: opts.historyId },
        },
      ],
    });
    return true;
  } catch (e) {
    console.warn('showNativeNotification failed:', e);
    return false;
  }
}

/** Register a tap handler so tapping a notification or its action button navigates in the SPA. */
export async function attachNativeTapHandler(navigate: (url: string) => void) {
  const c = await loadCapacitor();
  if (!c.isNative || !c.LocalNotifications) return;
  try {
    await c.LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (event) => {
        const extra = (event.notification.extra as Record<string, string | undefined>) || {};
        if (extra.historyId) {
          void import('@/utils/climateHistoryStore').then(({ markClimateAlertSeen }) =>
            markClimateAlertSeen(extra.historyId!),
          );
        }
        if (event.actionId === 'climate') {
          navigate('/climate');
          return;
        }
        if (event.actionId === 'log') {
          navigate('/log-episode');
          return;
        }
        if (extra.url) navigate(extra.url);
      },
    );
  } catch {
    /* ignore */
  }
}

/** Remove old queued check-ins on the first open of the updated native app. */
export async function cancelNativeCheckInReminders(): Promise<void> {
  const c = await loadCapacitor();
  if (!c.isNative || !c.LocalNotifications) return;
  try {
    const { notifications } = await c.LocalNotifications.getPending();
    const retired = notifications.filter(n => n.id === 999999 || isCheckInNotification(n));
    if (retired.length) await c.LocalNotifications.cancel({ notifications: retired.map(n => ({ id: n.id })) });
  } catch (e) { console.warn('Could not clear retired check-in reminders:', e); }
}
