import { Capacitor } from '@capacitor/core';

export type PermState = 'granted' | 'denied' | 'prompt';

export const SETUP_DONE_KEY = 'hidroally_perm_setup_done';
export const OPEN_SETUP_EVENT = 'hidroally-open-permission-setup';

export const isNativeApp = (): boolean => Capacitor.isNativePlatform();

export const isSetupDone = (): boolean => {
  try {
    return localStorage.getItem(SETUP_DONE_KEY) === '1';
  } catch {
    return false;
  }
};

export const setSetupDone = (done: boolean): void => {
  try {
    if (done) localStorage.setItem(SETUP_DONE_KEY, '1');
    else localStorage.removeItem(SETUP_DONE_KEY);
  } catch {
    /* ignore */
  }
};

const toState = (v?: string): PermState =>
  v === 'granted' ? 'granted' : v === 'denied' ? 'denied' : 'prompt';

export async function checkNotificationPermission(): Promise<PermState> {
  if (!isNativeApp()) return 'prompt';
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const r = await PushNotifications.checkPermissions();
    return toState(r.receive);
  } catch {
    return 'prompt';
  }
}

export async function checkLocationPermission(): Promise<PermState> {
  if (!isNativeApp()) return 'prompt';
  try {
    const { Geolocation } = await import('@capacitor/geolocation');
    const r = await Geolocation.checkPermissions();
    if (r.location === 'granted' || r.coarseLocation === 'granted') return 'granted';
    return toState(r.location);
  } catch {
    return 'prompt';
  }
}

/** Shows Android's own notification prompt, then registers the device for push. */
export async function requestNotificationPermission(): Promise<PermState> {
  if (!isNativeApp()) return 'prompt';
  try {
    const [{ notificationManager }, { requestNativePushPermissionAndRegister }] = await Promise.all([
      import('@/services/NotificationManager'),
      import('@/services/NativePushService'),
    ]);
    const granted = await notificationManager.requestNativePermissionsIfAvailable();
    if (granted) await requestNativePushPermissionAndRegister();
  } catch (e) {
    console.warn('[Permissions] notification request failed:', e);
  }
  return checkNotificationPermission();
}

export async function requestLocationPermission(): Promise<PermState> {
  if (!isNativeApp()) return 'prompt';
  try {
    const { Geolocation } = await import('@capacitor/geolocation');
    await Geolocation.requestPermissions();
    // Refresh the cached position used by closed-app climate alerts.
    const { captureDeviceLocation, syncNativePushContext } = await import('@/services/NativePushService');
    await captureDeviceLocation();
    await syncNativePushContext();
  } catch (e) {
    console.warn('[Permissions] location request failed:', e);
  }
  return checkLocationPermission();
}

/** Opens this app's page in the phone's Settings (Android) or Settings app (iOS). */
export async function openAppSettings(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { NativeSettings, AndroidSettings, IOSSettings } = await import('capacitor-native-settings');
    if (Capacitor.getPlatform() === 'ios') {
      await NativeSettings.openIOS({ option: IOSSettings.App });
    } else {
      await NativeSettings.openAndroid({ option: AndroidSettings.ApplicationDetails });
    }
  } catch (e) {
    console.warn('[Permissions] could not open settings:', e);
  }
}

/**
 * Closed-app alerts need the permission already granted. Until the setup
 * screens have asked the user, never pop a system prompt on app launch.
 */
export async function shouldAutoPrompt(): Promise<boolean> {
  if (!isNativeApp()) return true;
  return (await checkNotificationPermission()) === 'granted';
}
