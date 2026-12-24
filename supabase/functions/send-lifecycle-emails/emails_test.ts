import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { messageEmailHtml } from '../_shared/emailLayout.ts';
import { LIFECYCLE_EMAILS } from './emails.ts';
import { EMAIL_KINDS } from './rules.ts';

const LINK = 'https://www.hidroally.com/unsubscribe?u=abc&t=def';
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ');

Deno.test('every automated email has wording, a button and the footer with a working unsubscribe link', () => {
  for (const kind of EMAIL_KINDS) {
    const html = messageEmailHtml({ ...LIFECYCLE_EMAILS[kind], firstName: 'Ada' }, LINK, 2027);
    assert(html.includes(`href="${LINK}"`), kind);
    assert(html.includes(`href="${LIFECYCLE_EMAILS[kind].button.href}"`), kind);
    assert(textOf(html).includes('Hi Ada,'), kind);
    assert(textOf(html).includes('2027 HidroAlly'), kind);
  }
});

Deno.test('no automated email uses a dash in a sentence or a subject', () => {
  for (const kind of EMAIL_KINDS) {
    const content = LIFECYCLE_EMAILS[kind];
    const words = [content.subject, content.heading, content.button.label, ...content.paragraphs].join(' ');
    assertEquals(/[—–]|\s-\s/.test(words), false, kind);
  }
});

Deno.test('the report email uses the owner’s wording, the agreed name and no page count', () => {
  const words = LIFECYCLE_EMAILS.report_milestone.paragraphs.join(' ');
  assert(words.includes('Congratulations on reaching 10 logs! You have built clinical evidence of your condition.'));
  assert(words.includes('Your Clinical Referral Report translates your logs into objective dermatological data (HDSS scores, trigger frequencies, and regional maps) for your next consultation.'));
  assertEquals(/doctor report|\bpages?\b/i.test(words + LIFECYCLE_EMAILS.report_milestone.subject), false);
});

Deno.test('the band spotlight button is the one the owner chose', () => {
  assertEquals(LIFECYCLE_EMAILS.spotlight_band.button.label, 'Try Giftovate Band Simulator now');
});

Deno.test('a name is never able to add markup to the email', () => {
  const html = messageEmailHtml({ ...LIFECYCLE_EMAILS.meet_chat, firstName: '<b>x</b>' }, LINK, 2027);
  assertEquals(html.includes('<b>x</b>'), false);
});
