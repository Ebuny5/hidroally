import { afterEach, describe, expect, it, mock } from 'bun:test';
import type { ProcessedEpisode } from '../types';

mock.module('../services/LoggingReminderService', () => ({
  LAST_LOG_TIME_KEY: 'sweatsmart_last_log_time',
  ONBOARDING_TIME_KEY: 'sweatsmart_onboarding_time',
  CURRENT_HDSS_KEY: 'sweatsmart_current_hdss',
}));
const { getWarriorInsight } = await import('./warriorLogic');
const originalStorage = globalThis.localStorage;

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: originalStorage });
});

describe('home message eligibility', () => {
  it('an eight-hour-old check-in does not override today’s logged progress', () => {
    const now = new Date();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => String(now.getTime() - 8 * 60 * 60 * 1000) },
    });
    const episode: ProcessedEpisode = {
      id: 'today', date: now.toISOString(), datetime: now,
      severity: 2, severityLevel: 2, body_areas: [], bodyAreas: [], triggers: [],
      created_at: now.toISOString(), createdAt: now, updated_at: now.toISOString(), userId: 'test',
    };
    expect(getWarriorInsight([episode]).variant).toBe('success');
  });
});