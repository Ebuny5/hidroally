/** Check-in delivery stays disabled until the owner requests a replacement. */
export function isCheckInNotification(payload: {
  channel?: unknown; channelId?: unknown; type?: unknown; kind?: unknown;
  tag?: unknown; title?: unknown; body?: unknown;
} = {}): boolean {
  return [payload.channel, payload.channelId, payload.type, payload.kind]
    .some(value => ['reminder', 'checkin', 'missed-checkin', 'check-in-reminders'].includes(String(value)))
    || /logging-reminder/i.test(String(payload.tag || ''))
    || /check[‑-]?in|eight.hour|8.hour|time\s+to\s+log/i.test(`${payload.title || ''} ${payload.body || ''}`);
}
