import { isCheckInNotification, isRetiredCheckIn, checkInPayload, checkInSkipReason, estimatedLocalHour, climateVoiceDelivery, CLIMATE_LIMIT, climatePushCopy, isQuietHour, hasCoordinates, climateCooldownBlocks, PUSH_TTL_SECONDS, pushExpiry, retiredWebSubscriptionIds, newYearGreetingPayload } from './deliveryRules.ts';
import { fcmFailure, type PushResult } from './backgroundTestRules.ts';
import { handleBackgroundTests } from './backgroundTests.ts';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MIN_CRON_SECRET_LENGTH = 32;

// ── Base64url helpers ──
function base64UrlToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from(rawData, c => c.charCodeAt(0));
}

function uint8ArrayToBase64Url(array: Uint8Array): string {
  return btoa(String.fromCharCode(...array))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

// ── VAPID JWT generation using WebCrypto ──
async function generateVapidToken(
  audience: string,
  subject: string,
  publicKeyB64: string,
  privateKeyB64: string
): Promise<string> {
  const header = { typ: 'JWT', alg: 'ES256' };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    aud: audience,
    exp: now + 12 * 3600,
    sub: subject,
  };

  const encode = (obj: object) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

  const signingInput = `${encode(header)}.${encode(payload)}`;

  let cryptoKey: CryptoKey;
  const privateKeyBytes = base64UrlToUint8Array(privateKeyB64);
  if (privateKeyBytes.length > 32) {
    cryptoKey = await crypto.subtle.importKey(
      'pkcs8',
      privateKeyBytes.buffer as ArrayBuffer,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    );
  } else {
    let pubBytes = base64UrlToUint8Array(publicKeyB64);
    if (pubBytes.length === 91) pubBytes = pubBytes.slice(26);
    if (pubBytes.length === 64) {
      const full = new Uint8Array(65);
      full[0] = 0x04;
      full.set(pubBytes, 1);
      pubBytes = full;
    }
    const x = uint8ArrayToBase64Url(pubBytes.slice(1, 33));
    const y = uint8ArrayToBase64Url(pubBytes.slice(33, 65));
    const d = uint8ArrayToBase64Url(privateKeyBytes);
    cryptoKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x, y, d, ext: true, key_ops: ['sign'] },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    );
  }

  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  const sig = uint8ArrayToBase64Url(new Uint8Array(signature));
  return `${signingInput}.${sig}`;
}

// ── Get normalized VAPID public key ──
function getNormalizedPublicKey(publicKeyB64: string): string {
  let pubBytes = base64UrlToUint8Array(publicKeyB64);
  if (pubBytes.length === 91) pubBytes = pubBytes.slice(26);
  if (pubBytes.length === 64) {
    const full = new Uint8Array(65);
    full[0] = 0x04;
    full.set(pubBytes, 1);
    pubBytes = full;
  }
  return uint8ArrayToBase64Url(pubBytes);
}

// ── Native push (FCM HTTP v1) ───────────────────────────────────────────────
// Capacitor Android/iOS builds cannot use Web Push: they register an FCM/APNs
// device token instead, stored in push_subscriptions.device_token. Delivery goes
// through Firebase so notifications arrive while the app is closed.
//
// Required secret: FCM_SERVICE_ACCOUNT_JSON (Firebase service account JSON, also
// accepted as FIREBASE_SERVICE_ACCOUNT_JSON). Without it native rows are skipped
// with `fcm_not_configured` and the web push path is completely unaffected.

type FcmServiceAccount = { projectId: string; clientEmail: string; privateKey: string };

let fcmAccessTokenCache: { token: string; expiresAt: number } | null = null;
let fcmServiceAccountCache: FcmServiceAccount | null | undefined;

function getFcmServiceAccount(): FcmServiceAccount | null {
  if (fcmServiceAccountCache !== undefined) return fcmServiceAccountCache;

  const raw =
    Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') ||
    Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');

  if (!raw) {
    fcmServiceAccountCache = null;
    return null;
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed?.project_id || !parsed?.client_email || !parsed?.private_key) {
      console.error('FCM: service account JSON is missing project_id/client_email/private_key');
      fcmServiceAccountCache = null;
      return null;
    }
    fcmServiceAccountCache = {
      projectId: String(parsed.project_id),
      clientEmail: String(parsed.client_email),
      privateKey: String(parsed.private_key),
    };
    return fcmServiceAccountCache;
  } catch (e) {
    console.error('FCM: FCM_SERVICE_ACCOUNT_JSON is not valid JSON');
    fcmServiceAccountCache = null;
    return null;
  }
}

function pemToDer(pem: string): Uint8Array {
  const base64 = pem
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(base64);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

async function getFcmAccessToken(sa: FcmServiceAccount): Promise<string> {
  if (fcmAccessTokenCache && fcmAccessTokenCache.expiresAt - 60_000 > Date.now()) {
    return fcmAccessTokenCache.token;
  }

  const now = Math.floor(Date.now() / 1000);
  const encodeJson = (obj: object) =>
    uint8ArrayToBase64Url(new TextEncoder().encode(JSON.stringify(obj)));

  const signingInput = `${encodeJson({ alg: 'RS256', typ: 'JWT' })}.${encodeJson({
    iss: sa.clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(sa.privateKey).buffer as ArrayBuffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput),
  );

  const assertion = `${signingInput}.${uint8ArrayToBase64Url(new Uint8Array(signature))}`;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const json = await response.json();
  if (!response.ok || !json?.access_token) {
    throw Object.assign(new Error('FCM OAuth authentication failed'), { httpStatus: response.status, category: 'google_oauth_failed' });
  }

  fcmAccessTokenCache = {
    token: String(json.access_token),
    expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000,
  };
  return fcmAccessTokenCache.token;
}

/** FCM `data` values must all be strings. */
function toFcmData(payload: Record<string, unknown>): Record<string, string> {
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(payload || {})) {
    if (value === null || value === undefined) continue;
    if (key === 'actions' && Array.isArray(value)) {
      data.actions_json = JSON.stringify(value.slice(0, 2));
      continue;
    }
    if (typeof value === 'object') continue;
    data[key] = String(value);
  }
  return data;
}

async function sendFcmPush(
  token: string,
  payload: any,
  platform?: string | null,
  appVersion?: string | null,
): Promise<PushResult> {
  const sa = getFcmServiceAccount();
  if (!sa) {
    // Native delivery is not configured yet; never fail the whole batch.
    return { success: false, error: Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') || Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON') ? 'fcm_invalid_service_account' : 'fcm_not_configured' };
  }

  try {
    const accessToken = await getFcmAccessToken(sa);

    const title = String(payload?.title || 'HidroAlly');
    const body = String(payload?.body || '');
    const kind = String(payload?.kind || payload?.type || 'reminder');
    const tag = String(payload?.tag || 'hidroally-push');
    const url = String(payload?.url || '/');
    const isClimate =
      /climate|low|moderate|high|extreme/i.test(kind) || /climate/i.test(tag);
    // Spoken climate alerts: channel + sound per risk level (created by the app).
    const { channelId, sound: androidSound } = kind === 'background-test' ? { channelId: 'climate', sound: 'default' } : climateVoiceDelivery(kind, isClimate);

    const defaultActions = isClimate
      ? [
          { action: 'climate', title: 'See weather', url: url || '/climate' },
          { action: 'log', title: 'Log episode', url: '/log-episode' },
        ]
      : tag === 'predictive-checkin'
        ? [
            { action: 'log', title: 'Quick check-in', url: '/log-episode' },
            { action: 'climate', title: 'See weather', url: '/climate' },
          ]
        : [];
    const effectiveActions = Array.isArray(payload?.actions) && payload.actions.length > 0
      ? payload.actions
      : defaultActions;

    const isAndroid = !platform || platform.toLowerCase() === 'android';
    const supportsNativeActions = isAndroid && String(appVersion || '').includes('+actions');
    const fcmData = toFcmData({
      ...payload,
      title,
      body,
      url,
      kind,
      tag,
      channel: isClimate ? 'climate' : 'reminder',
      channel_id: channelId,
      sound: androidSound,
      actions: effectiveActions,
      ...(supportsNativeActions ? { native_actions: '1' } : {}),
    });

    const message = supportsNativeActions
      ? {
          message: {
            token,
            data: fcmData,
            android: {
              priority: 'HIGH',
              ttl: `${PUSH_TTL_SECONDS}s`,
            },
          },
        }
      : {
          message: {
            token,
            notification: { title, body },
            data: fcmData,
            android: {
              priority: 'HIGH',
              ttl: `${PUSH_TTL_SECONDS}s`,
              notification: {
                channel_id: channelId,
                color: '#3A7BD5',
                sound: androidSound,
                // No click_action: a tap then opens the app's own launch screen. A name no
                // screen answers to (the old FCM_PLUGIN_ACTIVITY) made the tap do nothing.
                notification_priority: 'PRIORITY_MAX',
                default_vibrate_timings: true,
              },
            },
            apns: {
              headers: { 'apns-priority': '10', 'apns-expiration': String(Math.floor(Date.now() / 1000) + PUSH_TTL_SECONDS) },
              payload: {
                aps: {
                  alert: { title, body },
                  sound: 'default',
                  'interruption-level': 'time-sensitive',
                },
              },
            },
          },
        };

    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${sa.projectId}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      },
    );

    const json = await response.json().catch(() => ({}));
    if (response.ok) return { success: true, httpStatus: response.status, messageId: typeof json.name === 'string' && /^projects\/[\w-]+\/messages\/[\w:%.-]+$/.test(json.name) ? json.name : undefined };
    if (response.status === 401 || response.status === 403) fcmAccessTokenCache = null;
    const result = fcmFailure(response.status, json);
    console.error('FCM send failed', result);
    return result;
  } catch (error) {
    const e = error as { category?: string; httpStatus?: number };
    const result = { success: false, error: e.category || 'fcm_signing_or_network_failed', httpStatus: e.httpStatus };
    console.error('FCM error', result);
    return result;
  }
}

/** Route a delivery to the right transport for the stored subscription row. */
async function deliverPush(
  sub: any,
  payload: any,
  vapid: { publicKey: string; privateKey: string; subject: string },
): Promise<{ success: boolean; error?: string }> {
  if (isRetiredCheckIn(payload)) return { success: false, error: 'check_in_alerts_disabled' };
  // Stamped so a device that was offline drops the alert instead of showing it late.
  const sentAt = Date.now();
  payload = { ...payload, sentAt, expiresAt: pushExpiry(sentAt) };
  if (sub?.device_token) {
    return sendFcmPush(String(sub.device_token), payload, sub?.platform, sub?.app_version);
  }
  if (sub?.endpoint && sub?.p256dh && sub?.auth) {
    return sendWebPush(
      { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
      payload,
      vapid.publicKey,
      vapid.privateKey,
      vapid.subject,
    );
  }
  return { success: false, error: 'no_transport' };
}

/** Switches off browser registrations that do not belong to hidroally.com and returns the rest. */
async function withoutRetiredWeb(supabase: any, subs: any[]): Promise<any[]> {
  const retired = retiredWebSubscriptionIds(subs);
  if (!retired.size) return subs;
  const { error } = await supabase.from('push_subscriptions').update({ is_active: false }).in('id', [...retired]);
  if (error) console.error('Unable to retire old-address registrations:', error.message);
  else console.log(`Retired ${retired.size} old-address browser registration(s)`);
  return subs.filter(sub => !retired.has(sub.id));
}

// ── Encrypt push message (RFC 8291) ──
async function encryptPayload(
  p256dh: string,
  auth: string,
  payload: string
): Promise<{ ciphertext: ArrayBuffer; salt: Uint8Array; serverPublicKey: Uint8Array }> {
  const clientPublicKey = base64UrlToUint8Array(p256dh);
  const clientAuth = base64UrlToUint8Array(auth);

  const serverKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  const serverPublicKeyRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', serverKeyPair.publicKey)
  );

  const clientKey = await crypto.subtle.importKey(
    'raw',
    clientPublicKey as unknown as ArrayBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedSecret = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: clientKey },
    serverKeyPair.privateKey,
    256
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  const prk = await hkdf(
    new Uint8Array(sharedSecret),
    clientAuth,
    new TextEncoder().encode('Content-Encoding: auth\0'),
    32
  );

  const context = buildContext(clientPublicKey, serverPublicKeyRaw);
  const cekInfo = concat(new TextEncoder().encode('Content-Encoding: aesgcm\0'), context);
  const nonceInfo = concat(new TextEncoder().encode('Content-Encoding: nonce\0'), context);

  const cek = await hkdf(prk, salt, cekInfo, 16);
  const nonce = await hkdf(prk, salt, nonceInfo, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek as unknown as ArrayBuffer, 'AES-GCM', false, ['encrypt']);
  const payloadBytes = new TextEncoder().encode(payload);
  const padded = new Uint8Array(payloadBytes.length + 2);
  padded.set(payloadBytes, 2);

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce as unknown as ArrayBuffer },
    aesKey,
    padded
  );

  return { ciphertext, salt, serverPublicKey: serverPublicKeyRaw };
}

async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm as unknown as ArrayBuffer, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as unknown as ArrayBuffer, info: info as unknown as ArrayBuffer },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) { result.set(arr, offset); offset += arr.length; }
  return result;
}

function buildContext(clientKey: Uint8Array, serverKey: Uint8Array): Uint8Array {
  const label = new TextEncoder().encode('P-256\0');
  const clientLen = new Uint8Array(2);
  new DataView(clientLen.buffer).setUint16(0, clientKey.length, false);
  const serverLen = new Uint8Array(2);
  new DataView(serverLen.buffer).setUint16(0, serverKey.length, false);
  return concat(label, clientLen, clientKey, serverLen, serverKey);
}

// ── Send actual push notification ──
async function sendWebPush(
  subscription: { endpoint: string; p256dh: string; auth: string },
  payload: object,
  vapidPublicKey: string,
  vapidPrivateKey: string,
  vapidSubject: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const payloadStr = JSON.stringify(payload);
    const { ciphertext, salt, serverPublicKey } = await encryptPayload(
      subscription.p256dh,
      subscription.auth,
      payloadStr
    );

    const url = new URL(subscription.endpoint);
    const audience = `${url.protocol}//${url.host}`;
    const token = await generateVapidToken(audience, vapidSubject, vapidPublicKey, vapidPrivateKey);
    const normalizedPublicKey = getNormalizedPublicKey(vapidPublicKey);

    const response = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aesgcm',
        'Authorization': `vapid t=${token},k=${normalizedPublicKey}`,
        'Crypto-Key': `dh=${uint8ArrayToBase64Url(serverPublicKey)}`,
        'Encryption': `salt=${uint8ArrayToBase64Url(salt)}`,
        'TTL': String(PUSH_TTL_SECONDS),
        'Urgency': 'high',
      },
      body: ciphertext,
    });

    if (response.status === 201 || response.status === 200) {
      return { success: true };
    }
    if (response.status === 404 || response.status === 410) {
      return { success: false, error: 'subscription_expired' };
    }
    const body = await response.text();
    console.error('Push failed:', response.status, body);
    // Subscriptions created with an older VAPID key can never be delivered to again.
    if (response.status === 403 || /vapid/i.test(body)) {
      return { success: false, error: 'subscription_expired' };
    }
    return { success: false, error: `HTTP ${response.status}: ${body}` };
  } catch (error) {
    const msg = (error as Error).message || 'unknown';
    console.error('Push error:', msg);
    // Corrupt/legacy key material stored on the subscription row — unusable forever.
    if (/base64|decode|invalid|key/i.test(msg)) {
      return { success: false, error: 'subscription_expired' };
    }
    return { success: false, error: msg };
  }
}

/** True once the published site shows check-ins; older browser workers drop them without showing anything. */
async function webCheckInsReady(): Promise<boolean> {
  try {
    const response = await fetch('https://hidroally.lovable.app/app-version.json', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return false;
    return (await response.json())?.checkIns === true;
  } catch {
    return false;
  }
}

// ── Rate limit helpers ──
async function getNotificationCountToday(supabase: any, subscriptionId: string, notificationType: string): Promise<number> {
  const today = new Date().toISOString().split('T')[0];
  const { count, error } = await supabase
    .from('notification_log')
    .select('*', { count: 'exact', head: true })
    .eq('subscription_id', subscriptionId)
    .eq('notification_type', notificationType)
    .eq('created_date', today);
  if (error) throw new Error('Unable to verify notification limit');
  return count || 0;
}

async function logNotification(supabase: any, subscriptionId: string, userId: string | null, notificationType: string) {
  await supabase.from('notification_log').insert({
    subscription_id: subscriptionId,
    user_id: userId,
    notification_type: notificationType,
    created_date: new Date().toISOString().split('T')[0],
  });
}

function calculateHeatIndex(tempC: number, humidity: number): number {
  const T = (tempC * 9) / 5 + 32;
  const R = Math.max(0, Math.min(100, humidity));

  let hiF = 0.5 * (T + 61.0 + (T - 68.0) * 1.2 + R * 0.094);
  if (hiF >= 80) {
    hiF =
      -42.379 +
      2.04901523 * T +
      10.14333127 * R -
      0.22475541 * T * R -
      0.00683783 * T * T -
      0.05481717 * R * R +
      0.00122874 * T * T * R +
      0.00085282 * T * R * R -
      0.00000199 * T * T * R * R;

    if (R < 13 && T >= 80 && T <= 112) {
      hiF -= ((13 - R) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    } else if (R > 85 && T >= 80 && T <= 87) {
      hiF += ((R - 85) / 10) * ((87 - T) / 5);
    }
  }

  const hiC = ((hiF - 32) * 5) / 9;
  return Math.round(Math.max(tempC, hiC) * 10) / 10;
}

function calculateRealFeel(tempC: number, humidity: number, uvIndex?: number | null): number {
  // Unified RealFeel: NOAA Heat Index + solar load when UV > 6 (same in app, weather API and push)
  let realFeel = calculateHeatIndex(tempC, humidity);
  if (uvIndex != null && !isNaN(uvIndex) && uvIndex > 6) {
    realFeel += (uvIndex - 6) * 0.5;
  }
  return Math.round(realFeel * 10) / 10;
}

// ── Upgraded 4-Tier Sweat Risk Evaluator ──
function calculateSweatRisk(temp: number, humidity: number, uv: number, thresholds: any = {}, weatherId?: number) {
  const realFeel = calculateRealFeel(temp, humidity, uv);
  const uvVal = uv != null && !isNaN(uv) ? uv : 0;

  const isActiveRain = weatherId != null && weatherId >= 200 && weatherId < 700;

  // GATEKEEPER 1: Active Rain & Cool Weather
  if ((isActiveRain && temp <= 27.5 && uvVal < 2.0) || (!isActiveRain && realFeel < 27 && !(temp >= 24 && humidity >= 70))) {
    return 'low';
  }

  // EXTREME RISK: Intense sun + high humidity OR RealFeel >= 35°C (Afternoon Steam Trap)
  if (realFeel >= 35) {
    return 'extreme';
  }

  // HIGH RISK: Daytime evaporative block (Temp >= 24°C AND Humidity >= 85% AND UV >= 2.0) OR RealFeel >= 32°C
  if (realFeel >= 30) {
    return 'high';
  }

  // MODERATE RISK: Warm muggy weather (Temp >= 24°C + Humidity >= 70%) OR RealFeel >= 30°C
  if (realFeel >= 27 || (temp >= 24 && humidity >= 70)) {
    return 'moderate';
  }

  // FALLBACK: Low Risk
  return 'low';
}

// ── Main handler ──
async function handleRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')!;
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')!;
    const vapidSubject = Deno.env.get('VAPID_SUBJECT')!;
    const cronSecret = Deno.env.get('CRON_SECRET');

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    let callerId: string | null = null;
    const body = await req.json();
    const { action, userId, endpoint, notification } = body;

    console.log(`📱 Action: ${action}`);

    // Public: return VAPID public key
    if (action === 'get_vapid_public_key') {
      const normalized = getNormalizedPublicKey(vapidPublicKey);
      return new Response(JSON.stringify({ success: true, publicKey: normalized }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Auth check
    const isBroadcast = action === 'send_broadcast';
    const isCronAction = action === 'send_climate_alerts' || action === 'send_logging_reminders' || action === 'process_background_tests' || action === 'send_new_year_2027';

    if (isBroadcast) {
      // Announcements reach every user, so they are service-role / cron-secret only.
      const authHeader = req.headers.get('authorization') || '';
      const cronHeader = req.headers.get('x-cron-secret') || '';
      const authorized =
        authHeader === `Bearer ${supabaseServiceKey}` ||
        (!!cronSecret && cronSecret.length >= MIN_CRON_SECRET_LENGTH && cronHeader === cronSecret);

      if (!authorized) {
        return new Response(JSON.stringify({ error: 'Unauthorized broadcast request' }), {
          status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    } else if (isCronAction) {
      const authHeader = req.headers.get('authorization');
      const cronHeader = req.headers.get('x-cron-secret');

      const expectedServiceAuth = `Bearer ${supabaseServiceKey}`;

      let isAuthorized = false;
      if (authHeader && authHeader === expectedServiceAuth) {
        isAuthorized = true;
      } else if (cronSecret && cronSecret.length >= MIN_CRON_SECRET_LENGTH && cronHeader === cronSecret) {
        isAuthorized = true;
      }

      // Do not allow bypassing auth. If cronSecret is not set, we require valid authHeader

      if (!isAuthorized) {
        return new Response(JSON.stringify({ error: 'Unauthorized cron request' }), {
          status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    } else {
      const authHeader = req.headers.get('authorization');
      if (!authHeader?.startsWith('Bearer ')) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } }
      });
      const { data: userData, error: userError } = await supabaseAuth.auth.getUser();
      if (userError || !userData?.user?.id) {
        return new Response(JSON.stringify({ error: 'Invalid token' }), {
          status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      callerId = userData.user.id;
    }

    // Only the scheduled sender below may send a check-in; one supplied by a caller is refused.
    if (isCheckInNotification(notification)) {
      return new Response(JSON.stringify({ success: false, disabled: true, error: 'check_in_alerts_disabled' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (isCronAction && body.waitForCompletion !== true && body.dryRun !== true) {
      const backgroundRequest = new Request(req.url, {
        method: 'POST', headers: req.headers,
        body: JSON.stringify({ ...body, waitForCompletion: true }),
      });
      EdgeRuntime.waitUntil(handleRequest(backgroundRequest).then(async response => {
        const summary = await response.json();
        console.log('Scheduled delivery completed', { action, status: response.status, ...summary });
      }).catch(() => console.error('Scheduled delivery failed')));
      return new Response(JSON.stringify({ success: true, accepted: true }), {
        status: 202, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const dryRun = body.dryRun === true && isCronAction;

    if (['background_test_status', 'schedule_background_test', 'confirm_background_test', 'process_background_tests'].includes(action)) {
      const configured = getFcmServiceAccount();
      return handleBackgroundTests(body, supabase, callerId, configured ? 'configured' : (Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') || Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON') ? 'invalid' : 'missing'), sendFcmPush, corsHeaders);
    }

    // send_to_endpoint (Test button and test reminders)
    if (action === 'send_to_endpoint' && endpoint) {
      // Allow passing keys directly to avoid DB lookup delays if available, but fallback to DB
      let target: any = null;

      // Only send to a subscription the signed-in caller owns (keys always come from the DB).
      {
        const { data: sub } = await supabase
          .from('push_subscriptions')
          .select('*')
          .eq('endpoint', endpoint)
          .eq('user_id', callerId)
          .eq('is_active', true)
          .maybeSingle();

        if (!sub) {
          return new Response(JSON.stringify({ success: false, error: 'Subscription not found' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        }
        target = sub;
      }

      // Delay for background testing if requested
      if (body.delayMs && typeof body.delayMs === 'number' && body.delayMs > 0) {
        await new Promise(r => setTimeout(r, body.delayMs));
      }

      const result = await deliverPush(
        target,
        notification || { title: '✅ Test', body: 'Push notifications working!', tag: 'test', url: '/climate' },
        { publicKey: vapidPublicKey, privateKey: vapidPrivateKey, subject: vapidSubject }
      );

      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // send_to_user
    if (action === 'send_to_user' && userId) {
      if (!callerId || userId !== callerId) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
      const { data: subs } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true);

      const results = await Promise.all((subs || []).map(async (sub: any) => {
        const result = await deliverPush(
          sub,
          notification,
          { publicKey: vapidPublicKey, privateKey: vapidPrivateKey, subject: vapidSubject }
        );
        if (!result.success && result.error === 'subscription_expired') {
          await supabase.from('push_subscriptions').delete().eq('id', sub.id);
        }
        return result;
      }));

      return new Response(JSON.stringify({ success: true, results }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // send_broadcast — release / "new version available" announcements to every
    // device (web push + native FCM). Service role or x-cron-secret only.
    if (action === 'send_broadcast') {
      const payload = notification || {
        title: 'HidroAlly update available',
        body: 'A new version of HidroAlly is ready. Open the app to update.',
        tag: 'app-update',
        type: 'system',
        kind: 'system',
        url: '/',
      };

      const platformFilter = typeof body.platform === 'string' ? body.platform : null;
      let query = supabase.from('push_subscriptions').select('*').eq('is_active', true);
      if (platformFilter === 'android' || platformFilter === 'ios' || platformFilter === 'web') {
        query = query.eq('kind', platformFilter);
      }

      const { data: subs, error } = await query;
      if (error) {
        console.error('❌ Broadcast: failed to load subscriptions:', error);
        return new Response(JSON.stringify({ error: 'Failed to load subscriptions' }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      let sent = 0, failed = 0, expired = 0;
      const rows = await withoutRetiredWeb(supabase, subs || []);
      const CHUNK = 20;

      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK);
        const results = await Promise.all(chunk.map(async (sub: any) => {
          const result = await deliverPush(
            sub,
            payload,
            { publicKey: vapidPublicKey, privateKey: vapidPrivateKey, subject: vapidSubject }
          );
          return { sub, result };
        }));

        for (const { sub, result } of results) {
          if (result.success) {
            sent++;
          } else {
            failed++;
            if (result.error === 'subscription_expired') {
              expired++;
              await supabase.from('push_subscriptions').delete().eq('id', sub.id);
            }
          }
        }
      }

      console.log(`Broadcast: sent=${sent}, failed=${failed}, expired=${expired}`);
      return new Response(JSON.stringify({ success: true, sent, failed, expired }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // send_new_year_2027 — one-time community-focused New Year 2027 push across phone app + web,
    // preferring the phone app when an account has both and never sending twice to the same person/device.
    if (action === 'send_new_year_2027') {
      const { data: subs, error: subsError } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('is_active', true);
      if (subsError) {
        return new Response(JSON.stringify({ error: 'Failed to load subscriptions' }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const [{ data: existingLogs }, { data: profiles }] = await Promise.all([
        supabase
          .from('notification_log')
          .select('subscription_id, user_id')
          .eq('notification_type', 'new_year_2027'),
        supabase
          .from('profiles')
          .select('user_id, display_name'),
      ]);

      type NewYearLogRow = { subscription_id?: string | null; user_id?: string | null };
      type ProfileNameRow = { user_id: string; display_name?: string | null };
      type SubRow = { id: string; user_id?: string | null; device_token?: string | null; updated_at?: string | null };

      const sentSubIds = new Set(
        ((existingLogs || []) as NewYearLogRow[]).map((r) => r.subscription_id).filter((v): v is string => !!v),
      );
      const sentUserIds = new Set(
        ((existingLogs || []) as NewYearLogRow[]).map((r) => r.user_id).filter((v): v is string => !!v),
      );
      const namesByUser = new Map<string, string | null>(
        ((profiles || []) as ProfileNameRow[]).map((p) => [p.user_id, p.display_name || null]),
      );

      const ordered = [...((await withoutRetiredWeb(supabase, subs || [])) as SubRow[])].sort((a, b) =>
        Number(!!b.device_token) - Number(!!a.device_token) ||
        String(b.updated_at || '').localeCompare(String(a.updated_at || '')));

      let sent = 0, skipped = 0, failed = 0, expired = 0;

      for (const sub of ordered) {
        if (sentSubIds.has(sub.id) || (sub.user_id && sentUserIds.has(sub.user_id))) {
          skipped++;
          continue;
        }
        if (dryRun) {
          sent++;
          sentSubIds.add(sub.id);
          if (sub.user_id) sentUserIds.add(sub.user_id);
          continue;
        }

        const firstName = sub.user_id ? namesByUser.get(sub.user_id) : null;
        const result = await deliverPush(
          sub,
          newYearGreetingPayload(firstName),
          { publicKey: vapidPublicKey, privateKey: vapidPrivateKey, subject: vapidSubject }
        );

        if (result.success) {
          sent++;
          sentSubIds.add(sub.id);
          if (sub.user_id) sentUserIds.add(sub.user_id);
          await logNotification(supabase, sub.id, sub.user_id ?? null, 'new_year_2027');
        } else {
          failed++;
          if (result.error === 'subscription_expired') {
            expired++;
            await supabase.from('push_subscriptions').delete().eq('id', sub.id);
          }
        }
      }

      console.log(`New Year 2027 push: dryRun=${dryRun}, sent=${sent}, skipped=${skipped}, failed=${failed}, expired=${expired}`);
      return new Response(JSON.stringify({ success: true, dryRun, sent, skipped, failed, expired }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // send_logging_reminders: the smart check-in, at most one per person per run.
    if (action === 'send_logging_reminders') {
      const { data: subs, error: subsError } = await supabase.from('push_subscriptions').select('*').eq('is_active', true);
      if (subsError) {
        return new Response(JSON.stringify({ error: 'Failed to fetch subscriptions' }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      const webReady = await webCheckInsReady();
      const nowMs = Date.now();
      const today = new Date(nowMs).toISOString().split('T')[0];
      // The phone app first, then the most recently used browser, so one person gets one check-in.
      const ordered = [...(await withoutRetiredWeb(supabase, subs || []))].sort((a: any, b: any) =>
        Number(!!b.device_token) - Number(!!a.device_token) ||
        String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
      const settledUsers = new Set<string>();
      let sent = 0, skipped = 0, failed = 0;
      const skipReasons = { establishedLogger: 0, quietHours: 0, dailyLimit: 0, recentReminder: 0, recentLog: 0, otherDevice: 0, siteNotUpdated: 0 };

      for (const sub of ordered) {
        try {
          if (sub.user_id && settledUsers.has(sub.user_id)) { skipped++; skipReasons.otherDevice++; continue; }
          // Browsers on the previous site version silently drop check-ins; wait for the published update.
          if (!sub.device_token && !webReady) { skipped++; skipReasons.siteNotUpdated++; continue; }

          // Limits follow the person across devices; a device with no account is counted on its own.
          const ownerColumn = sub.user_id ? 'user_id' : 'subscription_id';
          const ownerValue = sub.user_id || sub.id;
          const { count: sentToday, error: countError } = await supabase.from('notification_log')
            .select('*', { count: 'exact', head: true })
            .eq(ownerColumn, ownerValue).eq('notification_type', 'logging_reminder').eq('created_date', today);
          if (countError) throw new Error('Unable to verify check-in limit');
          const { data: lastSent, error: lastSentError } = await supabase.from('notification_log')
            .select('sent_at').eq(ownerColumn, ownerValue).eq('notification_type', 'logging_reminder')
            .order('sent_at', { ascending: false }).limit(1).maybeSingle();
          if (lastSentError) throw new Error('Unable to verify last check-in');
          const lastReminderMs = Math.max(
            lastSent?.sent_at ? new Date(lastSent.sent_at).getTime() : 0,
            sub.last_reminder_sent_at ? new Date(sub.last_reminder_sent_at).getTime() : 0);

          let lastLogMs = 0;
          let episodeCount = 0;
          if (sub.user_id) {
            const { data: lastEpisode, count, error: episodeError } = await supabase.from('episodes')
              .select('created_at', { count: 'exact' }).eq('user_id', sub.user_id)
              .order('created_at', { ascending: false }).limit(1).maybeSingle();
            if (episodeError) throw new Error('Unable to verify last log');
            if (count === null) throw new Error('Unable to verify episode count');
            episodeCount = count;
            if (lastEpisode?.created_at) lastLogMs = new Date(lastEpisode.created_at).getTime();
          }

          const reason = checkInSkipReason({
            episodeCount,
            localHour: estimatedLocalHour(new Date(nowMs).getUTCHours(), sub.longitude),
            sentToday: sentToday || 0,
            sinceReminderMs: lastReminderMs ? nowMs - lastReminderMs : null,
            sinceLogMs: lastLogMs ? nowMs - lastLogMs : null,
          });
          if (reason) {
            skipped++; skipReasons[reason]++;
            if (sub.user_id && reason !== 'quietHours') settledUsers.add(sub.user_id);
            continue;
          }

          if (dryRun) { sent++; if (sub.user_id) settledUsers.add(sub.user_id); continue; }

          // Wordings take turns with each check-in this person has already had.
          const { count: sentBefore } = await supabase.from('notification_log')
            .select('*', { count: 'exact', head: true })
            .eq(ownerColumn, ownerValue).eq('notification_type', 'logging_reminder');
          const result = await deliverPush(sub, checkInPayload(sentBefore || 0),
            { publicKey: vapidPublicKey, privateKey: vapidPrivateKey, subject: vapidSubject });
          if (result.success) {
            sent++;
            if (sub.user_id) settledUsers.add(sub.user_id);
            await logNotification(supabase, sub.id, sub.user_id, 'logging_reminder');
            await supabase.from('push_subscriptions')
              .update({ last_reminder_sent_at: new Date().toISOString() }).eq('id', sub.id);
          } else {
            failed++;
            if (result.error === 'subscription_expired') {
              await supabase.from('push_subscriptions').delete().eq('id', sub.id);
            }
          }
        } catch (err) {
          console.error('Check-in error:', sub.id, (err as Error).message);
          failed++;
        }
      }

      console.log(`Check-ins: sent=${sent}, skipped=${skipped}, failed=${failed}`, skipReasons);
      return new Response(JSON.stringify({ success: true, dryRun, sent, skipped, failed, skipReasons }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // send_climate_alerts
    if (action === 'send_climate_alerts') {
      const { data: subs, error: subsError } = await supabase.from('push_subscriptions').select('*').eq('is_active', true);
      if (subsError) throw new Error('Unable to load climate subscriptions');
      const weatherApiKey = Deno.env.get('OPENWEATHER_API_KEY');
      if (!weatherApiKey) {
        return new Response(JSON.stringify({ error: 'OPENWEATHER_API_KEY not set' }), {
          status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }

      let sent = 0, skipped = 0, failed = 0;
      const skipReasons = { missingLocation: 0, outsideDaytime: 0, lowRisk: 0, dailyLimit: 0, cooldown: 0 };

      for (const sub of await withoutRetiredWeb(supabase, subs || [])) {
        if (!hasCoordinates(sub.latitude, sub.longitude)) { skipped++; skipReasons.missingLocation++; continue; }

        try {
          // Timezone resolution via OpenWeatherMap (uses local timezone based on coordinates)
          const weatherRes = await fetch(
            `https://api.openweathermap.org/data/2.5/weather?lat=${sub.latitude}&lon=${sub.longitude}&units=metric&appid=${weatherApiKey}`
          );
          if (!weatherRes.ok) throw new Error('Weather provider unavailable');
          const weather = await weatherRes.json();
          if (!Number.isFinite(weather.main?.temp) || !Number.isFinite(weather.main?.humidity)) throw new Error('Weather reading incomplete');
          const temp = weather.main?.temp || 0;
          const humidity = weather.main?.humidity || 0;
          const clouds = weather.clouds?.all ?? 0;
          const weatherId = weather.weather?.[0]?.id ?? 800;

          const nowUnix = Math.floor(Date.now() / 1000);
          const sunrise = weather.sys?.sunrise || 0;
          const sunset = weather.sys?.sunset || 0;

          // Use OpenWeatherMap's timezone offset (in seconds from UTC)
          // To calculate local hour
          const tzOffset = weather.timezone || 0;
          const localTimeUnix = nowUnix + tzOffset;
          const localDate = new Date(localTimeUnix * 1000);
          const localHour = localDate.getUTCHours(); // Note: getting UTC hours of the shifted timestamp gives us the local hour

          const isNight = nowUnix < sunrise || nowUnix > sunset;

          // Restrict automated climate alerts to daytime (07:00 - 19:00) local time
          if (localHour < 7 || localHour >= 19) {
            skipped++; skipReasons.outsideDaytime++;
            continue;
          }


          let uv = 0;
          if (!isNight) {
            try {
              // Use the live current UV (same source as the in-app card). The legacy /uvi
              // endpoint returns the daily peak, which inflated alerts to UV 11-12.
              const ocRes = await fetch(
                `https://api.openweathermap.org/data/3.0/onecall?lat=${sub.latitude}&lon=${sub.longitude}&exclude=minutely,hourly,daily,alerts&units=metric&appid=${weatherApiKey}`
              );
              if (ocRes.ok) {
                const oc = await ocRes.json();
                uv = typeof oc?.current?.uvi === 'number' ? oc.current.uvi : 0;
              } else {
                uv = 0;
              }

              // WMO-style cloud attenuation: UV_eff = UV * (1 - 0.75 * cloudFraction^3.4)
              const cloudFraction = Math.max(0, Math.min(100, clouds)) / 100;
              const attenuation = 1 - 0.75 * Math.pow(cloudFraction, 3.4);
              uv = uv * attenuation;

              // Precipitation / thunderstorm / heavy cloud codes cut UV further
              if (weatherId >= 200 && weatherId < 800) {
                uv = uv * 0.6;
              }

              uv = Math.round(Math.max(0, uv) * 10) / 10;
            } catch { /* optional */ }
          }


          const risk = calculateSweatRisk(temp, humidity, uv, {}, weatherId);
          // Moderate, High and Extreme alert; Low does not.
          if (risk === 'low') { skipped++; skipReasons.lowRisk++; continue; }

          const notifType = risk === 'extreme' ? 'climate_extreme' : risk === 'high' ? 'climate_high' : 'climate_moderate';

          const totalToday = await getNotificationCountToday(supabase, sub.id, 'climate_high') +
            await getNotificationCountToday(supabase, sub.id, 'climate_extreme') + await getNotificationCountToday(supabase, sub.id, 'climate_moderate');

          if (totalToday >= CLIMATE_LIMIT) { skipped++; skipReasons.dailyLimit++; continue; } // Reduced max to 6 per day to avoid Chrome spam detection

          // One-hour cooldown for repeated alerts; worsening risk can alert sooner.
          const { data: lastNotif } = await supabase
             .from('notification_log')
             .select('sent_at, notification_type')
             .eq('subscription_id', sub.id)
             .in('notification_type', ['climate_extreme', 'climate_high', 'climate_moderate'])
             .order('sent_at', { ascending: false })
             .limit(1)
             .maybeSingle();

          if (lastNotif) {
             const lastSentMs = new Date(lastNotif.sent_at).getTime();
             const nowMs = Date.now();
             if (climateCooldownBlocks(nowMs - lastSentMs, lastNotif.notification_type, notifType)) {
               skipped++; skipReasons.cooldown++; continue;
             }
          }

          const realFeel = calculateRealFeel(temp, humidity, uv);

          // Established and plain-language wording alternate with each alert sent today.
          const { title, body } = climatePushCopy(risk, realFeel, humidity, uv, totalToday);

          if (dryRun) { sent++; continue; }
          const result = await deliverPush(
            sub,
            { title, body, tag: 'climate-alert', type: risk, kind: risk, url: '/climate' },
            { publicKey: vapidPublicKey, privateKey: vapidPrivateKey, subject: vapidSubject }
          );

          if (result.success) {
            sent++;
            await logNotification(supabase, sub.id, sub.user_id, notifType);
          } else {
            failed++;
            if (result.error === 'subscription_expired') {
              await supabase.from('push_subscriptions').delete().eq('id', sub.id);
            }
          }
        } catch (err) {
          console.error('Climate alert error:', sub.id, err);
          failed++;
        }
      }

      console.log(`Climate alerts: sent=${sent}, skipped=${skipped}, failed=${failed}`);
      return new Response(JSON.stringify({ success: true, dryRun, sent, skipped, failed, skipReasons }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Edge function error:', error);
    return new Response(JSON.stringify({ error: 'An error occurred. Please try again.' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
}

serve(handleRequest);
