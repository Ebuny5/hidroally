import { describe, expect, it, mock } from 'bun:test';
let native = true;
let notification = 'prompt';
let location = 'prompt';
let coarseLocation = 'prompt';
let notificationRequests = 0;
let locationRequests = 0;
let registrations = 0;
let captures = 0;
let syncs = 0;
let platform = 'android';
const settings: string[] = [];
const storage = new Map<string, string>();
mock.module('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native, getPlatform: () => platform } }));
mock.module('@capacitor/push-notifications', () => ({ PushNotifications: { checkPermissions: async () => ({ receive: notification }) } }));
mock.module('@capacitor/geolocation', () => ({ Geolocation: {
  checkPermissions: async () => ({ location, coarseLocation }),
  requestPermissions: async () => { locationRequests++; location = 'granted'; },
} }));
mock.module('@/services/NotificationManager', () => ({ notificationManager: {
  requestNativePermissionsIfAvailable: async () => { notificationRequests++; notification = 'granted'; return true; },
} }));
mock.module('@/services/NativePushService', () => ({
  requestNativePushPermissionAndRegister: async () => { registrations++; return true; },
  captureDeviceLocation: async () => { captures++; },
  syncNativePushContext: async () => { syncs++; },
}));
mock.module('capacitor-native-settings', () => ({
  AndroidSettings: { ApplicationDetails: 'application_details' }, IOSSettings: { App: 'app' },
  NativeSettings: {
    openAndroid: async ({ option }: { option: string }) => { settings.push(option); },
    openIOS: async ({ option }: { option: string }) => { settings.push(option); },
  },
}));
const permissions = await import('./NativePermissions');
const reset = () => {
  native = true; notification = location = coarseLocation = 'prompt'; platform = 'android';
  notificationRequests = locationRequests = registrations = captures = syncs = 0;
  settings.length = 0; storage.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  } });
};
describe('explained native alert permissions', () => {
  it('does not request permissions during launch checks', async () => {
    reset();
    expect(await permissions.shouldAutoPrompt()).toBe(false);
    await permissions.checkLocationPermission();
    expect(notificationRequests).toBe(0); expect(locationRequests).toBe(0);
  });
  it('keeps already granted notification access available', async () => {
    reset();
    notification = 'granted';
    expect(await permissions.shouldAutoPrompt()).toBe(true);
    expect(notificationRequests).toBe(0);
  });
  it('requests notifications and registers only on the explicit action', async () => {
    reset();
    expect(await permissions.requestNotificationPermission()).toBe('granted');
    expect(notificationRequests).toBe(1); expect(registrations).toBe(1);
  });
  it('requests location and refreshes closed-app weather context on the explicit action', async () => {
    reset();
    expect(await permissions.requestLocationPermission()).toBe('granted');
    expect(locationRequests).toBe(1); expect(captures).toBe(1); expect(syncs).toBe(1);
  });
  it('accepts approximate location permission', async () => {
    reset();
    coarseLocation = 'granted';
    expect(await permissions.checkLocationPermission()).toBe('granted');
  });
  it('remembers completion or skipping until review is requested', () => {
    reset();
    expect(permissions.isSetupDone()).toBe(false);
    permissions.setSetupDone(true); expect(permissions.isSetupDone()).toBe(true);
    permissions.setSetupDone(false); expect(permissions.isSetupDone()).toBe(false);
  });
  it('opens this Android app’s settings for recovery', async () => {
    reset();
    await permissions.openAppSettings(); expect(settings).toEqual(['application_details']);
  });
  it('does not call native permission APIs on the website', async () => {
    reset();
    native = false;
    await permissions.requestNotificationPermission(); await permissions.requestLocationPermission(); await permissions.openAppSettings();
    expect(notificationRequests + locationRequests + registrations + captures + syncs).toBe(0);
    expect(settings).toEqual([]);
  });
});
