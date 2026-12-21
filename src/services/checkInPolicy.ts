/** The old eight-hour and missed check-in alerts stay retired, whoever queues one. */
export function isRetiredCheckIn(payload: {
  type?: unknown; kind?: unknown; tag?: unknown; title?: unknown; body?: unknown;
} = {}): boolean {
  return [payload.type, payload.kind].some(value => String(value) === 'missed-checkin')
    || /logging-reminder/i.test(String(payload.tag || ''))
    || /missed|eight.hour|8.hour|time\s+to\s+log/i.test(`${payload.title || ''} ${payload.body || ''}`);
}
/** Any check-in, old or new: the server alone sends the smart check-in, and none plays a voice. */
export function isCheckInNotification(payload: {
  channel?: unknown; channelId?: unknown; type?: unknown; kind?: unknown;
  tag?: unknown; title?: unknown; body?: unknown;
} = {}): boolean {
  return [payload.channel, payload.channelId, payload.type, payload.kind]
    .some(value => ['reminder', 'checkin', 'missed-checkin', 'check-in-reminders'].includes(String(value)))
    || /logging-reminder/i.test(String(payload.tag || ''))
    || /check[‑-]?in|eight.hour|8.hour|time\s+to\s+log/i.test(`${payload.title || ''} ${payload.body || ''}`);
}
