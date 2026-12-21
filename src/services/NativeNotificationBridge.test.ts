import { describe, expect, it, mock } from 'bun:test';
const cancelled: number[] = [];
const channels: { id: string; sound?: string }[] = [];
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
  createChannel: async (channel: { id: string; sound?: string }) => { channels.push(channel); },
} }));
mock.module('@capacitor/push-notifications', () => ({ PushNotifications: {} }));
const { ensureNativeChannels, cancelNativeCheckInReminders, scheduleNativeReminder, showNativeNotification } = await import('./NativeNotificationBridge');
describe('native check-in retirement', () => {
  it('cancels queued check-ins and the old test without cancelling climate alerts', async () => {
    await cancelNativeCheckInReminders();
    expect(cancelled).toEqual([10, 999999]);
  });
  it('never times a check-in on the phone and rejects the retired ones', async () => {
    expect(await scheduleNativeReminder({ id: 30, at: new Date(Date.now() + 60000), title: 'How are you feeling today?', body: '' })).toBe(false);
    expect(await showNativeNotification({ title: '⏰ Missed Check-In', body: 'You missed your 8-hour check-in', channelId: 'reminder' })).toBe(false);
    expect(schedules).toBe(0);
  });
  it('shows a smart check-in received while the app is open, and climate alerts', async () => {
    expect(await showNativeNotification({ title: 'How are you feeling today?', body: 'A quick check-in helps HidroAlly spot your triggers and warn you before tough days ✨', channelId: 'reminder' })).toBe(true);
    expect(await showNativeNotification({ title: 'Climate Alert', body: 'High sweat risk', channelId: 'climate' })).toBe(true);
    expect(schedules).toBe(2);
  });
});
describe('spoken climate alert channels', () => {
  it('creates one channel per risk level with its own recording and a voiceless check-in channel', async () => {
    await ensureNativeChannels();
    expect(channels.map(c => [c.id, c.sound])).toEqual([
      ['climate', undefined],
      ['reminder', undefined],
      ['climate_voice_low', 'climate_low.mp3'],
      ['climate_voice_moderate', 'climate_moderate.mp3'],
      ['climate_voice_high', 'climate_high.mp3'],
      ['climate_voice_extreme', 'climate_extreme.mp3'],
    ]);
  });
});
