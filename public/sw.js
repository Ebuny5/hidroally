// Professional Service Worker for SweatSmart App - FIXED FOR ANDROID
// NOW INCLUDES: High-priority push notifications + Android support
// Version control for cache busting
const CACHE_VERSION = 'v2.10.2-clean-climate-alerts';
const CACHE_NAME = `sweatsmart-${CACHE_VERSION}`;

const PUSH_IDB_NAME = 'hidroally-push-history';
const PUSH_IDB_STORE = 'alerts';

function openPushHistoryDB() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(PUSH_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PUSH_IDB_STORE)) {
          db.createObjectStore(PUSH_IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

async function savePushHistoryEntry(entry) {
  const db = await openPushHistoryDB();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(PUSH_IDB_STORE, 'readwrite');
      tx.objectStore(PUSH_IDB_STORE).put(entry);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    } catch (e) {
      db.close();
      resolve();
    }
  });
}

async function markPushHistorySeen(id) {
  if (!id) return;
  const db = await openPushHistoryDB();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(PUSH_IDB_STORE, 'readwrite');
      const store = tx.objectStore(PUSH_IDB_STORE);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        if (getReq.result) {
          store.put({ ...getReq.result, seen: true, seenAt: Date.now() });
        }
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    } catch (e) {
      db.close();
      resolve();
    }
  });
}

const OFFLINE_FALLBACK_URL = '/offline.html';
// Reject the retired eight-hour and missed check-ins even when an old sender still queues one.
// The smart check-in ("How are you feeling today?") is shown. Keep in sync with checkInPolicy.ts.
function isRetiredCheckIn(payload = {}) {
  return [payload.type, payload.kind].some(value => String(value) === 'missed-checkin')
    || /logging-reminder/i.test(String(payload.tag || ''))
    || /missed|eight.hour|8.hour|time\s+to\s+log/i.test(`${payload.title || ''} ${payload.body || ''}`);
}

// An alert describes the weather now. One that reaches the device after its expiry
// (the device was offline) is dropped rather than shown late.
function isExpiredPush(payload = {}) {
  const at = Number(payload.expiresAt);
  return Number.isFinite(at) && at > 0 && Date.now() > at;
}
// Alerts belong to hidroally.com. A copy of this worker still running on the old
// hidroally.space address stops its own alerts and sends taps to the official site.
const OFFICIAL_SITE = 'https://www.hidroally.com';
const ON_OLD_ADDRESS = /(^|\.)hidroally\.space$/i.test((self.location && self.location.hostname) || '');
async function retireOldAddress() {
  try {
    const subscription = await self.registration.pushManager.getSubscription();
    if (subscription) await subscription.unsubscribe();
  } catch (e) { /* nothing to retire */ }
}

// ============= INSTALL & ACTIVATE =============
self.addEventListener('install', (event) => {
  console.log('📱 SweatSmart Service Worker installed - version:', CACHE_VERSION);
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll([OFFLINE_FALLBACK_URL]);
      } catch (e) {
        console.warn('📱 SW: Failed to cache offline fallback:', e);
      }
    })()
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('📱 SweatSmart Service Worker activated - version:', CACHE_VERSION);
  event.waitUntil(
    Promise.all([
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name.startsWith('sweatsmart-') && name !== CACHE_NAME)
            .map((name) => {
              console.log('📱 Deleting old cache:', name);
              return caches.delete(name);
            })
        );
      }),
      self.clients.claim(),
      ON_OLD_ADDRESS ? retireOldAddress() : Promise.resolve()
    ])
  );
});

// ============= MESSAGE HANDLER =============
self.addEventListener('message', async (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'GET_VERSION') event.ports[0].postMessage({ version: CACHE_VERSION });

  if (event.data && event.data.type === 'SET_BADGE') {
    if ('setAppBadge' in self.navigator) self.navigator.setAppBadge(event.data.count || 1);
  }
  if (event.data && event.data.type === 'CLEAR_BADGE') {
    if ('clearAppBadge' in self.navigator) self.navigator.clearAppBadge();
  }

  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const payload = { title: event.data.title, ...(event.data.options || {}) };
    if (isRetiredCheckIn(payload)) return;
    await self.registration.showNotification(payload.title, {
      icon: '/sweatsmart-logo.png',
      badge: '/favicon.ico',
      actions: [{ action: 'open', title: 'Open App' }],
      ...payload,
      // ANDROID FIX: Always mark as user visible
      silent: payload.kind === 'missed-checkin',
      requireInteraction: payload?.requireInteraction !== false,
    });
  }
});

// ============= NOTIFICATION CLICK HANDLER =============
self.addEventListener('notificationclick', (event) => {
  console.log('📱 Notification clicked:', event.notification.title);
  event.notification.close();
  const notifData = event.notification.data || {};
  const buttons = Array.isArray(notifData.actions) ? notifData.actions : [];
  const button = event.action ? buttons.find((a) => a && a.action === event.action) : null;
  const path = (button && button.url) || notifData.url || '/';
  const urlToOpen = ON_OLD_ADDRESS && path.startsWith('/') ? OFFICIAL_SITE + path : path;

  event.waitUntil(
    Promise.all([
      markPushHistorySeen(notifData.historyId),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(urlToOpen) && 'focus' in client) {
          client.focus();
          client.postMessage({ type: 'NAVIGATE', url: urlToOpen });
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(urlToOpen);
    }),
    ])
  );
});

// ============= NOTIFICATION CLOSE HANDLER =============
self.addEventListener('notificationclose', (event) => {
  console.log('📱 Notification dismissed:', event.notification.title);
  // Optional: Track dismissals
});

// ============= PUSH NOTIFICATIONS (CRITICAL FIX FOR ANDROID) =============
self.addEventListener('push', (event) => {
  console.log('📱 [SW] Push event received!');

  // Resolve payload OUTSIDE the try so a later failure still shows real text.
  let data = {};
  try {
    if (event.data) {
      try {
        data = event.data.json();
      } catch (e) {
        data = { title: 'HidroAlly', body: event.data.text() };
      }
    }
  } catch (e) {
    data = {};
  }

  if (isRetiredCheckIn(data)) return;
  if (isExpiredPush(data)) { console.log('📱 [SW] Late alert dropped'); return; }
  if (ON_OLD_ADDRESS) { event.waitUntil(retireOldAddress()); return; }
  const isClimate = data.tag?.includes('climate') || data.channel === 'climate' || ['climate', 'low', 'moderate', 'high', 'extreme'].includes(data.type);
  const title = data.title || 'HidroAlly Alert';
  // Buttons sent with the alert (the check-in's "Quick check-in" / "See weather"), each with its own page.
  const buttons = (Array.isArray(data.actions) ? data.actions : [])
    .filter((a) => a && a.action && a.title).slice(0, 2);
  const tag = data.tag || 'sweatsmart-push';
  const url = data.url || '/';

  event.waitUntil(
    (async () => {
      try {
        // ANDROID FIX: Set proper notification options and channels
        const channelId = (data.channel === 'climate' || data.type === 'climate' || String(data.tag || '').includes('climate'))
          ? 'climate-alerts'
          : 'system';

        const defaultClimateActions = isClimate
          ? [
              { action: 'climate', title: 'See weather', url: url || '/climate' },
              { action: 'log', title: 'Log episode', url: '/log-episode' },
            ]
          : [{ action: 'open', title: 'Open App', url: url || '/' }];
        const effectiveActions = buttons.length ? buttons : defaultClimateActions;

        const nowTs = Date.now();
        const historyId = `push:web:${nowTs}`;
        const localDate = new Date(nowTs);
        const dateKey = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
        const riskLevel = ['low', 'moderate', 'high', 'extreme'].includes(String(data.kind || data.type || '').toLowerCase())
          ? String(data.kind || data.type).toLowerCase()
          : /extreme|intense/i.test(title) ? 'extreme' : /high|scorching|strong sun/i.test(title) ? 'high' : /moderate|warm/i.test(title) ? 'moderate' : 'low';

        const notificationOptions = {
          body: data.body || '',
          icon: '/sweatsmart-logo.png',
          badge: '/favicon.ico',
          tag: tag,
          data: { url, historyId, actions: effectiveActions, timestamp: nowTs },
          // CRITICAL FOR ANDROID:
          silent: data.kind === 'missed-checkin',
          requireInteraction: true,
          vibrate: [200, 100, 200],
          // ANDROID CHANNEL SUPPORT
          channelId: channelId,
          actions: effectiveActions.map((a) => ({ action: a.action, title: a.title }))
        };

        if (channelId === 'climate-alerts') {
          notificationOptions.tag = 'sweatsmart-climate-alert';
          console.log('🌡️ High-priority climate alert');
        }

        await self.registration.showNotification(title, notificationOptions);
        console.log('✅ Notification shown:', title);

        if (isClimate) {
          await savePushHistoryEntry({
            id: historyId,
            dateKey,
            timestamp: nowTs,
            title,
            body: data.body || '',
            riskLevel,
            source: 'push',
            platform: 'web',
            seen: false,
            seenAt: null,
            url: url || '/climate',
          });
        }

        // Notify open clients for audio playback (only if app is open)
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const supportedKinds = ['low', 'moderate', 'high', 'extreme'];
        const candidateKind = data.kind || data.type;
        const kind = supportedKinds.includes(candidateKind) ? candidateKind : null;
        for (const client of clients) {

          client.postMessage({ type: 'PUSH_RECEIVED', data });
          // A missed check-in is informational; never play the due-now voice for it.
          if (kind) {
            client.postMessage({
              type: 'PLAY_NOTIFICATION_SOUND',
              kind,
            });
          }
        }

      } catch (error) {
        console.error('📱 [SW] Push error:', error);
        // Fallback still carries the real message text.
        try {
          await self.registration.showNotification(title, {
            body: data.body || '',
            icon: '/sweatsmart-logo.png',
            badge: '/favicon.ico',
            tag: tag,
            data: { url },
            silent: false,
            requireInteraction: true,
            vibrate: [200, 100, 200],
            actions: [{ action: 'open', title: 'Open App' }],
          });
        } catch (e) {
          console.error('📱 [SW] Fallback notification also failed:', e);
        }
      }
    })()
  );
});


// ============= BACKGROUND SYNC (For offline reminders) =============
self.addEventListener('sync', (event) => {
  console.log('📱 [SW] Background sync triggered:', event.tag);
  
  if (event.tag === 'sweatsmart-reminder-sync') {
    event.waitUntil(
      (async () => {
        try {
          // Sync pending reminders when connection restored
          const clients = await self.clients.matchAll();
          for (const client of clients) {

            client.postMessage({
              type: 'SYNC_REMINDERS',
            });
          }
        } catch (error) {
          console.error('📱 [SW] Sync error:', error);
        }
      })()
    );
  }
});

// ============= FETCH HANDLER =============
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(event.request);
        } catch (error) {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(OFFLINE_FALLBACK_URL);
          return cached || new Response('Offline', { status: 503, statusText: 'Offline' });
        }
      })()
    );
  }
});

console.log('📱 SweatSmart Unified Service Worker loaded - version:', CACHE_VERSION);
console.log('✅ Android notification support enabled');
