import { describe, expect, it } from 'bun:test';
import { isCheckInNotification, isRetiredCheckIn } from './checkInPolicy';
import { isCheckInNotification as serverRejects, isRetiredCheckIn as serverRetired, checkInPayload } from '../../supabase/functions/send-push-notification/deliveryRules';
import { audioAlertPlayer } from '../utils/audioAlertPlayer';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

describe('check-in alerts', () => {
  it('lets the smart check-in through and keeps the eight-hour and missed ones retired', () => {
    expect(isRetiredCheckIn(checkInPayload())).toBe(false);
    expect(serverRetired(checkInPayload())).toBe(false);
    for (const payload of [{ kind: 'missed-checkin' }, { tag: 'logging-reminder-test' },
      { kind: 'reminder', title: '⏰ Time for Your Eight-Hour Check-In' }, { body: 'You missed your 8-hour check-in' }]) {
      expect(isRetiredCheckIn(payload)).toBe(true);
      expect(serverRetired(payload)).toBe(true);
    }
  });
  it('recognises every check-in a caller could supply, in both app and server', () => {
    for (const payload of [{ kind: 'reminder' }, { kind: 'checkin' }, { kind: 'missed-checkin' },
      { tag: 'logging-reminder-test' }, { channel: 'reminder' }, { title: 'Time for Your Eight-Hour Check-In' }]) {
      expect(isCheckInNotification(payload)).toBe(true);
      expect(serverRejects(payload)).toBe(true);
    }
  });
  it('preserves every climate level and ordinary test notifications', () => {
    for (const kind of ['low', 'moderate', 'high', 'extreme', 'system']) {
      const payload = { kind, title: 'HidroAlly Alert' };
      expect(isCheckInNotification(payload)).toBe(false);
      expect(serverRejects(payload)).toBe(false);
    }
  });
  it('plays no voice for any check-in kind', async () => {
    const original = globalThis.Audio;
    let audioCalls = 0;
    const construct = function () { audioCalls++; throw new Error('Retired reminder attempted audio'); };
    Object.defineProperty(globalThis, 'Audio', { configurable: true, value: construct });
    try {
      for (const kind of ['reminder', 'checkin', 'missed-checkin'] as const) await audioAlertPlayer.playAlert(kind);
      expect(audioCalls).toBe(0);
    } finally { Object.defineProperty(globalThis, 'Audio', { configurable: true, value: original }); }
  });
  it('drops retired check-ins, shows the smart check-in with its buttons, and still shows climate push', async () => {
    const handlers: Record<string, Function> = {};
    const shown: unknown[][] = [];
    const showNotification = async (...args: unknown[]) => { shown.push(args); };
    const clients = { matchAll: async () => [], claim: async () => {} };
    runInNewContext(readFileSync('public/sw.js', 'utf8'), {
      self: { addEventListener: (name: string, cb: Function) => { handlers[name] = cb; },
        registration: { showNotification }, clients, navigator: {} }, console,
    });
    for (const old of [{ kind: 'missed-checkin', title: 'Check-in' }, { kind: 'reminder', tag: 'logging-reminder', title: 'Check-in' },
      { kind: 'reminder', title: '⏰ Time for Your Eight-Hour Check-In' }]) {
      let waits = 0;
      const waitUntil = () => { waits++; };
      handlers.push({ data: { json: () => old }, waitUntil });
      const { title, ...options } = old;
      await handlers.message({ data: { type: 'SHOW_NOTIFICATION', title, options } });
      expect(waits).toBe(0);
    }
    expect(shown.length).toBe(0);
    const pending: Promise<unknown>[] = [];
    handlers.push({ data: { json: () => checkInPayload() }, waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
    expect(shown.length).toBe(1);
    expect(shown[0][0]).toBe('How are you feeling today?');
    const options = shown[0][1] as { body: string; actions: { title: string }[]; data: { url: string; actions: { action: string; url: string }[] } };
    expect(options.body).toBe('A quick check-in helps HidroAlly spot your triggers and warn you before tough days ✨');
    expect(options.actions.map(a => a.title)).toEqual(['Quick check-in', 'See weather']);
    let opened = '';
    const openClients = { matchAll: async () => [], openWindow: async (url: string) => { opened = url; } };
    Object.assign(clients, openClients);
    const clicks: Promise<unknown>[] = [];
    handlers.notificationclick({ action: 'climate', notification: { title: '', close() {}, data: options.data }, waitUntil: (p: Promise<unknown>) => clicks.push(p) });
    await Promise.all(clicks);
    expect(opened).toBe('/climate');
    shown.length = 0; pending.length = 0;
    handlers.push({ data: { json: () => ({ kind: 'high', channel: 'climate', title: 'Climate Alert', body: 'High sweat risk' }) },
      waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
    expect(shown.length).toBe(1);
    expect(shown[0][0]).toBe('Climate Alert');
  });
  it('drops an alert that arrives after its 45-minute expiry and shows one that is still current', async () => {
    const handlers: Record<string, Function> = {};
    const shown: unknown[][] = [];
    runInNewContext(readFileSync('public/sw.js', 'utf8'), {
      self: { addEventListener: (name: string, cb: Function) => { handlers[name] = cb; },
        registration: { showNotification: async (...args: unknown[]) => { shown.push(args); } },
        clients: { matchAll: async () => [], claim: async () => {} }, navigator: {} }, console, Date,
    });
    const climate = { title: 'High Sweat Alert', body: 'RealFeel 34.0°C', tag: 'climate-alert', kind: 'high', type: 'high' };
    const pending: Promise<unknown>[] = [];
    const waitUntil = (promise: Promise<unknown>) => pending.push(promise);
    // Sent at 2 PM, reaching the device two hours later.
    handlers.push({ data: { json: () => ({ ...climate, expiresAt: Date.now() - 75 * 60000 }) }, waitUntil });
    await Promise.all(pending);
    expect(shown.length).toBe(0);
    handlers.push({ data: { json: () => ({ ...climate, expiresAt: Date.now() + 40 * 60000 }) }, waitUntil });
    await Promise.all(pending);
    expect(shown.length).toBe(1);
  });
});
