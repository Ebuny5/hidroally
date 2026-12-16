import { describe, expect, it } from 'bun:test';
import { isCheckInNotification } from './checkInPolicy';
import { isCheckInNotification as serverRejects } from '../../supabase/functions/send-push-notification/deliveryRules';
import { audioAlertPlayer } from '../utils/audioAlertPlayer';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

describe('retired check-in alerts', () => {
  it('rejects due, missed and legacy check-ins in both app and server', () => {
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
  it('plays no audio for retired reminder kinds', async () => {
    const original = globalThis.Audio;
    let audioCalls = 0;
    const construct = function () { audioCalls++; throw new Error('Retired reminder attempted audio'); };
    Object.defineProperty(globalThis, 'Audio', { configurable: true, value: construct });
    try {
      for (const kind of ['reminder', 'checkin', 'missed-checkin'] as const) await audioAlertPlayer.playAlert(kind);
      expect(audioCalls).toBe(0);
    } finally { Object.defineProperty(globalThis, 'Audio', { configurable: true, value: original }); }
  });
  it('drops old push and message check-ins but still displays climate push', async () => {
    const handlers: Record<string, Function> = {};
    const shown: unknown[][] = [];
    const showNotification = async (...args: unknown[]) => { shown.push(args); };
    const clients = { matchAll: async () => [], claim: async () => {} };
    runInNewContext(readFileSync('public/sw.js', 'utf8'), {
      self: { addEventListener: (name: string, cb: Function) => { handlers[name] = cb; },
        registration: { showNotification }, clients, navigator: {} }, console,
    });
    for (const kind of ['reminder', 'checkin', 'missed-checkin']) {
      let waits = 0;
      const waitUntil = () => { waits++; };
      handlers.push({ data: { json: () => ({ kind, title: 'Check-in' }) }, waitUntil });
      await handlers.message({ data: { type: 'SHOW_NOTIFICATION', title: 'Check-in', options: { kind } } });
      expect(waits).toBe(0);
    }
    expect(shown.length).toBe(0);
    const pending: Promise<unknown>[] = [];
    handlers.push({ data: { json: () => ({ kind: 'high', channel: 'climate', title: 'Climate Alert', body: 'High sweat risk' }) },
      waitUntil: (promise: Promise<unknown>) => pending.push(promise) });
    await Promise.all(pending);
    expect(shown.length).toBe(1);
    expect(shown[0][0]).toBe('Climate Alert');
  });
});
