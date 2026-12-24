import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { nextEmail, type Person, reportUnlocked } from './rules.ts';

const NOW = new Date('2027-03-01T10:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400000).toISOString();
const person = (over: Partial<Person> = {}): Person => ({
  createdAt: daysAgo(4), emailConfirmed: true, unsubscribed: false, episodes: [], sent: [], ...over,
});
const flareUps = (count: number, firstDaysAgo: number) =>
  Array.from({ length: count }, (_, i) => ({ date: daysAgo(firstDaysAgo - i), isDryDay: false }));

Deno.test('nothing is sent in the first two days after signup', () => {
  assertEquals(nextEmail(person({ createdAt: daysAgo(2) }), NOW), null);
});

Deno.test('after three days with no log at all, the first log nudge goes out once', () => {
  assertEquals(nextEmail(person(), NOW), 'first_log_nudge');
  assertEquals(nextEmail(person({ sent: [{ kind: 'first_log_nudge', at: daysAgo(1) }] }), NOW), null);
});

Deno.test('someone who has logged, even a dry day, is never nudged to make a first log', () => {
  assertEquals(nextEmail(person({ episodes: [{ date: daysAgo(2), isDryDay: true }] }), NOW), null);
});

Deno.test('the chat introduction comes after a week', () => {
  const logged = [{ date: daysAgo(5), isDryDay: false }];
  assertEquals(nextEmail(person({ createdAt: daysAgo(6), episodes: logged }), NOW), null);
  assertEquals(nextEmail(person({ createdAt: daysAgo(7), episodes: logged }), NOW), 'meet_chat');
});

Deno.test('never more than one automated email in a week', () => {
  const p = person({ createdAt: daysAgo(9), sent: [{ kind: 'first_log_nudge', at: daysAgo(6) }] });
  assertEquals(nextEmail(p, NOW), null);
  assertEquals(nextEmail({ ...p, sent: [{ kind: 'first_log_nudge', at: daysAgo(7) }] }, NOW), 'meet_chat');
});

Deno.test('the report email needs 10 flare-ups across 2 weeks, and dry days do not count', () => {
  assertEquals(reportUnlocked(flareUps(9, 12)), false);
  assertEquals(reportUnlocked(flareUps(10, 12)), true);
  // Ten in one single week (Monday 22 to Sunday 28 February 2027) is not enough.
  const oneWeek = Array.from({ length: 10 }, (_, i) => ({ date: `2027-02-${22 + (i % 7)}T09:00:00Z`, isDryDay: false }));
  assertEquals(reportUnlocked(oneWeek), false);
  const withDry = [...flareUps(9, 12), { date: daysAgo(20), isDryDay: true }];
  assertEquals(reportUnlocked(withDry), false);
  assertEquals(nextEmail(person({ createdAt: daysAgo(30), episodes: flareUps(10, 12), sent: [{ kind: 'meet_chat', at: daysAgo(20) }] }), NOW), 'report_milestone');
});

Deno.test('the report email is sent once only', () => {
  const p = person({ createdAt: daysAgo(40), episodes: flareUps(12, 30), sent: [{ kind: 'meet_chat', at: daysAgo(30) }, { kind: 'report_milestone', at: daysAgo(15) }] });
  assertEquals(nextEmail(p, NOW), 'spotlight_radar');
});

Deno.test('spotlights wait two weeks after the last email and each is sent once, in order', () => {
  const base = { createdAt: daysAgo(60), episodes: [{ date: daysAgo(30), isDryDay: false }] };
  const sent = [{ kind: 'meet_chat', at: daysAgo(50) }, { kind: 'spotlight_radar', at: daysAgo(13) }];
  assertEquals(nextEmail(person({ ...base, sent }), NOW), null);
  sent[1].at = daysAgo(14);
  assertEquals(nextEmail(person({ ...base, sent }), NOW), 'spotlight_analytics');
  const all = ['meet_chat', 'spotlight_radar', 'spotlight_analytics', 'spotlight_care_guide', 'spotlight_band'].map((kind) => ({ kind, at: daysAgo(40) }));
  assertEquals(nextEmail(person({ ...base, sent: all }), NOW), null);
});

Deno.test('Analytics and Care Guide spotlights wait until the person has a flare-up logged', () => {
  const sent = [{ kind: 'first_log_nudge', at: daysAgo(80) }, { kind: 'meet_chat', at: daysAgo(60) }, { kind: 'spotlight_radar', at: daysAgo(30) }];
  assertEquals(nextEmail(person({ createdAt: daysAgo(90), sent }), NOW, true), 'spotlight_band');
});

Deno.test('someone who logged today is left alone', () => {
  const p = person({ createdAt: daysAgo(10), episodes: [{ date: daysAgo(0.2), isDryDay: false }] });
  assertEquals(nextEmail(p, NOW), null);
});

Deno.test('unsubscribed and unconfirmed accounts get nothing', () => {
  assertEquals(nextEmail(person({ unsubscribed: true }), NOW), null);
  assertEquals(nextEmail(person({ emailConfirmed: false }), NOW), null);
});

Deno.test('accounts from before the launch day are left out unless the owner includes them', () => {
  const early = person({ createdAt: '2026-11-01T00:00:00Z' });
  assertEquals(nextEmail(early, NOW, false), null);
  assertEquals(nextEmail(early, NOW, true), 'first_log_nudge');
});

Deno.test('existing accounts are included by default and evaluated by their logging history', () => {
  assertEquals(nextEmail(person({ createdAt: '2026-11-01T00:00:00Z' }), NOW), 'first_log_nudge');
  assertEquals(
    nextEmail(person({ createdAt: '2026-11-01T00:00:00Z', episodes: flareUps(10, 12) }), NOW),
    'report_milestone',
  );
  assertEquals(
    nextEmail(person({ createdAt: '2026-11-01T00:00:00Z', episodes: [{ date: daysAgo(5), isDryDay: false }] }), NOW),
    'meet_chat',
  );
});
