import { describe, expect, it, mock } from 'bun:test';
const cancelled: number[] = [];
let schedules = 0;
mock.module('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }));
mock.module('@capacitor/local-notifications', () => ({ LocalNotifications: {
  getPending: async () => ({ notifications: [
    { id: 10, title: 'Time for Your Eight-Hour Check-In' },
    { id: 999999, title: 'Test' },
    { id: 20, title: 'Climate Alert', channelId: 'climate' },
  ] }),
  cancel: async ({ notifications }: { notifications: { id: number }[] }) => { cancelled.push(...notifications.map(n => n.id)); },
  schedule: async () => { schedules++; },
} }));
mock.module('@capacitor/push-notifications', () => ({ PushNotifications: {} }));
const { cancelNativeCheckInReminders, scheduleNativeReminder, showNativeNotification } = await import('./NativeNotificationBridge');
describe('native check-in retirement', () => {
  it('cancels queued check-ins and the old test without cancelling climate alerts', async () => {
    await cancelNativeCheckInReminders();
    expect(cancelled).toEqual([10, 999999]);
  });
  it('rejects new check-in scheduling and immediate reminders', async () => {
    expect(await scheduleNativeReminder({ id: 30, at: new Date(Date.now() + 60000), title: 'Check-in', body: '' })).toBe(false);
    expect(await showNativeNotification({ title: 'Check-in', body: '', channelId: 'reminder' })).toBe(false);
    expect(schedules).toBe(0);
  });
  it('keeps immediate native climate alerts available', async () => {
    expect(await showNativeNotification({ title: 'Climate Alert', body: 'High sweat risk', channelId: 'climate' })).toBe(true);
    expect(schedules).toBe(1);
  });
});
