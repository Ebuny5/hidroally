// Signs the unsubscribe link in HidroAlly emails, so only the person who received
// the email can change that account's email choice. No sign-in is needed to use it.
const encoder = new TextEncoder();

async function sign(userId: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`email-unsubscribe:${userId.toLowerCase()}`)));
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function unsubscribeToken(userId: string, secret: string): Promise<string> {
  return base64Url(await sign(userId, secret));
}

export async function validUnsubscribeToken(userId: string, token: string, secret: string): Promise<boolean> {
  if (!secret) return false;
  const expected = await unsubscribeToken(userId, secret);
  if (expected.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

/** The page on the website where the person confirms their choice. */
export function unsubscribePageUrl(userId: string, token: string): string {
  return `https://www.hidroally.com/unsubscribe?u=${userId}&t=${token}`;
}
