import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { welcomeEmailHtml } from './template.ts';

const LINK = 'https://www.hidroally.com/unsubscribe?u=abc&t=def';
const html = welcomeEmailHtml(LINK, 2026);
const text = html.replace(/<[^>]+>/g, ' ');

Deno.test('the welcome email carries the owner’s wording', () => {
  assert(text.includes('HidroAlly is more than an app, it is an end-to-end medical ecosystem'));
  assert(text.includes('Clinical Care Guide:'));
  assert(text.includes('interactive trigger web'));
  assertEquals(text.includes('Clinical Intelligence'), false);
});

Deno.test('no sentence in the welcome email uses a dash', () => {
  assertEquals(/[—–]|\s-\s/.test(text), false);
});

Deno.test('the footer has the company line, every social page and a working unsubscribe link', () => {
  assert(text.includes('2026 HidroAlly'));
  assert(text.includes('Powered by Giftovate Therapeutics Ltd. All rights reserved.'));
  for (const page of ['facebook.com/giftovatetherapeutics', 'instagram.com/giftovatetherapeutics', 'linkedin.com/company/giftovate-therapeutics-ltd', 'x.com/giftovatethera']) assert(html.includes(page));
  assert(html.includes(`href="${LINK}"`));
  assert(html.includes('support@hidroally.com'));
});
