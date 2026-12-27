/**
 * climateHistoryStore.ts
 * Persists daily live weather & sweat-risk snapshots in localStorage so the
 * Climate History screen shows real day-by-day environmental history.
 * Never stores simulated/preview readings.
 */
import type { SweatRiskLevel } from './sweatRiskCalculator';

export interface DailyClimateRecord {
  dateKey: string; // YYYY-MM-DD (local date)
  city: string;
  peakTemp: number;
  minTemp: number;
  peakHumidity: number;
  peakRealFeel: number;
  maxDewPoint: number;
  maxUv: number | null;
  worstRisk: Exclude<SweatRiskLevel, 'safe'>;
  highestScore: number;
  samplesCount: number;
  description: string;
  lastUpdated: number;
}

const STORAGE_KEY = 'hidroally_climate_history_v1';
const MAX_DAYS = 30;

const RISK_RANK: Record<SweatRiskLevel, number> = {
  safe: 0,
  low: 0,
  moderate: 1,
  high: 2,
  extreme: 3,
};

export function toLocalDateKey(input: Date | number | string = new Date()): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadClimateHistory(): DailyClimateRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is DailyClimateRecord => Boolean(r && typeof r.dateKey === 'string'))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  } catch {
    return [];
  }
}

export function recordDailyClimateSnapshot(snapshot: {
  city: string;
  temperature: number;
  humidity: number;
  realFeel: number;
  dewPoint: number;
  uvIndex: number | null;
  riskLevel: SweatRiskLevel;
  score: number;
  description?: string;
  isSimulated?: boolean;
}): void {
  if (snapshot.isSimulated) return;
  if (!Number.isFinite(snapshot.temperature) || !Number.isFinite(snapshot.humidity)) return;

  try {
    const dateKey = toLocalDateKey(new Date());
    const normalizedRisk: Exclude<SweatRiskLevel, 'safe'> =
      snapshot.riskLevel === 'safe' ? 'low' : snapshot.riskLevel;

    const history = loadClimateHistory();
    const idx = history.findIndex((r) => r.dateKey === dateKey);

    if (idx === -1) {
      history.unshift({
        dateKey,
        city: snapshot.city || 'Your location',
        peakTemp: snapshot.temperature,
        minTemp: snapshot.temperature,
        peakHumidity: snapshot.humidity,
        peakRealFeel: snapshot.realFeel,
        maxDewPoint: snapshot.dewPoint,
        maxUv: snapshot.uvIndex,
        worstRisk: normalizedRisk,
        highestScore: snapshot.score,
        samplesCount: 1,
        description: snapshot.description || '',
        lastUpdated: Date.now(),
      });
    } else {
      const existing = history[idx];
      const nextWorst =
        RISK_RANK[normalizedRisk] >= RISK_RANK[existing.worstRisk] ? normalizedRisk : existing.worstRisk;
      history[idx] = {
        ...existing,
        city: snapshot.city || existing.city,
        peakTemp: Math.max(existing.peakTemp, snapshot.temperature),
        minTemp: Math.min(existing.minTemp, snapshot.temperature),
        peakHumidity: Math.max(existing.peakHumidity, snapshot.humidity),
        peakRealFeel: Math.max(existing.peakRealFeel, snapshot.realFeel),
        maxDewPoint: Math.max(existing.maxDewPoint, snapshot.dewPoint),
        maxUv:
          snapshot.uvIndex == null
            ? existing.maxUv
            : existing.maxUv == null
              ? snapshot.uvIndex
              : Math.max(existing.maxUv, snapshot.uvIndex),
        worstRisk: nextWorst,
        highestScore: Math.max(existing.highestScore, snapshot.score),
        samplesCount: existing.samplesCount + 1,
        description: snapshot.description || existing.description,
        lastUpdated: Date.now(),
      };
    }

    const trimmed = history
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, MAX_DAYS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore storage quota errors */
  }
}

export function clearClimateHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Sample climate history shown strictly when ?preview=1 is active on /climate/history.
 */
export function buildSampleClimateHistory(now = new Date()): DailyClimateRecord[] {
  const dayMs = 86400000;
  const rows: Array<Omit<DailyClimateRecord, 'dateKey' | 'lastUpdated'>> = [
    { city: 'Ibadan', peakTemp: 33.4, minTemp: 24.1, peakHumidity: 38, peakRealFeel: 35.1, maxDewPoint: 16.4, maxUv: 7.4, worstRisk: 'extreme', highestScore: 84, samplesCount: 8, description: 'sunny & hot' },
    { city: 'Ibadan', peakTemp: 31.8, minTemp: 23.6, peakHumidity: 74, peakRealFeel: 34.4, maxDewPoint: 23.8, maxUv: 6.2, worstRisk: 'high', highestScore: 88, samplesCount: 6, description: 'partly cloudy' },
    { city: 'Ibadan', peakTemp: 27.9, minTemp: 22.8, peakHumidity: 84, peakRealFeel: 29.3, maxDewPoint: 21.9, maxUv: 4.1, worstRisk: 'moderate', highestScore: 68, samplesCount: 5, description: 'humid breeze' },
    { city: 'Ibadan', peakTemp: 24.6, minTemp: 21.5, peakHumidity: 92, peakRealFeel: 25.0, maxDewPoint: 22.4, maxUv: 1.2, worstRisk: 'low', highestScore: 54, samplesCount: 7, description: 'light rain' },
    { city: 'Ibadan', peakTemp: 30.2, minTemp: 23.0, peakHumidity: 62, peakRealFeel: 32.0, maxDewPoint: 20.5, maxUv: 6.8, worstRisk: 'high', highestScore: 76, samplesCount: 4, description: 'scattered clouds' },
    { city: 'Ibadan', peakTemp: 26.8, minTemp: 21.9, peakHumidity: 58, peakRealFeel: 27.4, maxDewPoint: 17.2, maxUv: 5.0, worstRisk: 'moderate', highestScore: 49, samplesCount: 6, description: 'partly sunny' },
    { city: 'Ibadan', peakTemp: 23.8, minTemp: 20.2, peakHumidity: 52, peakRealFeel: 23.8, maxDewPoint: 13.4, maxUv: 3.1, worstRisk: 'low', highestScore: 28, samplesCount: 5, description: 'clear & mild' },
  ];

  return rows.map((row, idx) => {
    const dt = new Date(now.getTime() - idx * dayMs);
    return {
      ...row,
      dateKey: toLocalDateKey(dt),
      lastUpdated: dt.getTime(),
    };
  });
}

// ── Climate Notification History (Background Push & In-App Alerts) ──

export type ClimateAlertHistorySource = 'push' | 'in_app';
export type ClimateAlertHistoryRisk = 'low' | 'moderate' | 'high' | 'extreme';

export interface ClimateAlertRecord {
  id: string;
  dateKey: string; // YYYY-MM-DD (local date)
  timestamp: number;
  title: string;
  body: string;
  riskLevel: ClimateAlertHistoryRisk;
  source: ClimateAlertHistorySource;
  platform: 'web' | 'native';
  seen: boolean;
  seenAt: number | null;
  url: string;
}

const ALERT_HISTORY_KEY = 'hidroally_climate_alert_history_v1';
const MAX_ALERT_RECORDS = 200;
const PUSH_IDB_NAME = 'hidroally-push-history';
const PUSH_IDB_STORE = 'alerts';

function normalizeRiskLevel(value: unknown): ClimateAlertHistoryRisk {
  const s = String(value || '').toLowerCase();
  if (s === 'extreme' || s === 'high' || s === 'moderate' || s === 'low') return s;
  if (/extreme/i.test(s)) return 'extreme';
  if (/high|scorching|sun/i.test(s)) return 'high';
  if (/moderate|warm/i.test(s)) return 'moderate';
  return 'low';
}

export function inferRiskFromText(title: string, body: string, fallback?: string): ClimateAlertHistoryRisk {
  if (fallback && ['low', 'moderate', 'high', 'extreme'].includes(fallback.toLowerCase())) {
    return fallback.toLowerCase() as ClimateAlertHistoryRisk;
  }
  const text = `${title} ${body}`;
  if (/extreme|intense (dry )?heat|very hot & sticky/i.test(text)) return 'extreme';
  if (/high sweat|high heat|scorching sun|strong sun|warm & humid flare/i.test(text)) return 'high';
  if (/moderate|warm & sticky|mildly warm|warm weather/i.test(text)) return 'moderate';
  return 'low';
}

export function loadClimateAlertHistory(): ClimateAlertRecord[] {
  try {
    const raw = localStorage.getItem(ALERT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is ClimateAlertRecord => Boolean(r && typeof r.id === 'string' && typeof r.title === 'string'))
      .sort((a, b) => b.timestamp - a.timestamp);
  } catch {
    return [];
  }
}

function saveClimateAlertHistory(records: ClimateAlertRecord[]): void {
  try {
    const trimmed = records
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_ALERT_RECORDS);
    localStorage.setItem(ALERT_HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore quota errors */
  }
}

export function recordClimateAlertHistory(input: {
  id?: string;
  timestamp?: number;
  title: string;
  body: string;
  riskLevel?: string;
  source: ClimateAlertHistorySource;
  platform: 'web' | 'native';
  seen: boolean;
  url?: string;
}): ClimateAlertRecord | null {
  if (!input.title?.trim()) return null;
  const timestamp = input.timestamp && Number.isFinite(input.timestamp) ? input.timestamp : Date.now();
  const dateKey = toLocalDateKey(timestamp);
  if (!dateKey) return null;

  const riskLevel = input.riskLevel
    ? normalizeRiskLevel(input.riskLevel)
    : inferRiskFromText(input.title, input.body);

  const id = input.id || `${input.source}:${dateKey}:${timestamp}`;
  const current = loadClimateAlertHistory();

  // Deduplicate exact id OR same title+source within 90 seconds
  const existingIdx = current.findIndex(
    (r) =>
      r.id === id ||
      (r.source === input.source &&
        r.title === input.title &&
        Math.abs(r.timestamp - timestamp) < 90_000),
  );

  if (existingIdx !== -1) {
    const existing = current[existingIdx];
    const next: ClimateAlertRecord = {
      ...existing,
      seen: existing.seen || input.seen,
      seenAt: existing.seen ? existing.seenAt : input.seen ? Date.now() : null,
    };
    current[existingIdx] = next;
    saveClimateAlertHistory(current);
    return next;
  }

  const record: ClimateAlertRecord = {
    id,
    dateKey,
    timestamp,
    title: input.title,
    body: input.body || '',
    riskLevel,
    source: input.source,
    platform: input.platform,
    seen: input.seen,
    seenAt: input.seen ? Date.now() : null,
    url: input.url || '/climate',
  };

  saveClimateAlertHistory([record, ...current]);
  return record;
}

export function markClimateAlertSeen(id: string): void {
  const current = loadClimateAlertHistory();
  let changed = false;
  const updated = current.map((r) => {
    if (r.id === id && !r.seen) {
      changed = true;
      return { ...r, seen: true, seenAt: Date.now() };
    }
    return r;
  });
  if (changed) saveClimateAlertHistory(updated);
  void updateIDBAlertSeen(id);
}

export function markAllClimateAlertsSeen(dateKey?: string): void {
  const current = loadClimateAlertHistory();
  const now = Date.now();
  const ids: string[] = [];
  const updated = current.map((r) => {
    if (!r.seen && (!dateKey || r.dateKey === dateKey)) {
      ids.push(r.id);
      return { ...r, seen: true, seenAt: now };
    }
    return r;
  });
  if (ids.length) {
    saveClimateAlertHistory(updated);
    ids.forEach((id) => void updateIDBAlertSeen(id));
  }
}

export function clearClimateAlertHistory(): void {
  try {
    localStorage.removeItem(ALERT_HISTORY_KEY);
  } catch {
    /* ignore */
  }
  void clearIDBAlertHistory();
}

function openPushHistoryIDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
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
    } catch {
      resolve(null);
    }
  });
}

async function updateIDBAlertSeen(id: string): Promise<void> {
  const db = await openPushHistoryIDB();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PUSH_IDB_STORE, 'readwrite');
      const store = tx.objectStore(PUSH_IDB_STORE);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const val = getReq.result as ClimateAlertRecord | undefined;
        if (val) store.put({ ...val, seen: true, seenAt: Date.now() });
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function clearIDBAlertHistory(): Promise<void> {
  const db = await openPushHistoryIDB();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PUSH_IDB_STORE, 'readwrite');
      tx.objectStore(PUSH_IDB_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Pulls background Web Push alerts persisted by public/sw.js (even while the
 * tab/browser was closed) and merges them into local Climate Alert History.
 */
export async function syncWebPushHistoryFromIDB(): Promise<ClimateAlertRecord[]> {
  // Also drain any closed-app Android push alerts saved by HidroAllyMessagingService.
  try {
    const bridge = typeof window !== 'undefined'
      ? (window as unknown as { HidroAllyFiles?: { drainNativePushHistory?: () => string } }).HidroAllyFiles
      : undefined;
    const rawNative = bridge?.drainNativePushHistory?.();
    if (rawNative) {
      const nativeRows = JSON.parse(rawNative);
      if (Array.isArray(nativeRows)) {
        for (const row of nativeRows) {
          if (!row?.title) continue;
          recordClimateAlertHistory({
            id: row.id,
            timestamp: Number(row.timestamp) || Date.now(),
            title: String(row.title),
            body: String(row.body || ''),
            riskLevel: String(row.riskLevel || ''),
            source: 'push',
            platform: 'native',
            seen: Boolean(row.seen),
            url: String(row.url || '/climate'),
          });
        }
      }
    }
  } catch {
    /* ignore native bridge errors */
  }

  const db = await openPushHistoryIDB();
  if (!db) return loadClimateAlertHistory();
  const rows = await new Promise<ClimateAlertRecord[]>((resolve) => {
    try {
      const tx = db.transaction(PUSH_IDB_STORE, 'readonly');
      const req = tx.objectStore(PUSH_IDB_STORE).getAll();
      req.onsuccess = () => {
        resolve(Array.isArray(req.result) ? (req.result as ClimateAlertRecord[]) : []);
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });

  if (rows.length > 0) {
    for (const row of rows) {
      if (!row?.title) continue;
      recordClimateAlertHistory({
        id: row.id,
        timestamp: row.timestamp,
        title: row.title,
        body: row.body || '',
        riskLevel: row.riskLevel,
        source: 'push',
        platform: 'web',
        seen: Boolean(row.seen),
        url: row.url || '/climate',
      });
    }
  }
  return loadClimateAlertHistory();
}

export function buildSampleClimateAlertHistory(now = new Date()): ClimateAlertRecord[] {
  const hourMs = 3_600_000;
  const dayMs = 86_400_000;
  const items: Array<{ offsetMs: number; title: string; body: string; riskLevel: ClimateAlertHistoryRisk; source: ClimateAlertHistorySource; seen: boolean }> = [
    {
      offsetMs: hourMs * 1,
      title: 'HidroAlly Alert: Intense dry heat',
      body: 'Feels like 39°C, Humidity 23%, UV 3.8. Rest somewhere cool or shaded.',
      riskLevel: 'extreme',
      source: 'push',
      seen: false,
    },
    {
      offsetMs: hourMs * 4,
      title: 'Hot, dry air today 🌡️',
      body: 'Feels like 34°C, Humidity 28% (dry air). Drink cold water.',
      riskLevel: 'high',
      source: 'push',
      seen: true,
    },
    {
      offsetMs: dayMs + hourMs * 2,
      title: 'Warm & humid flare risk 💧',
      body: 'Feels like 32°C, Humidity 78%. Stay near a fan or AC.',
      riskLevel: 'high',
      source: 'push',
      seen: false,
    },
    {
      offsetMs: dayMs + hourMs * 6,
      title: 'HidroAlly Alert: Moderate Sweat Risk',
      body: 'Feels like 28°C, Humidity 74%. Stay hydrated and monitor symptoms.',
      riskLevel: 'moderate',
      source: 'in_app',
      seen: true,
    },
    {
      offsetMs: dayMs * 2 + hourMs * 3,
      title: 'Warm weather heads-up 🌤️',
      body: 'Feels like 27°C, Humidity 82%. Light layers and airflow help keep skin comfortable.',
      riskLevel: 'moderate',
      source: 'push',
      seen: true,
    },
  ];
  return items.map((item, idx) => {
    const timestamp = now.getTime() - item.offsetMs;
    return {
      id: `sample-${idx}`,
      dateKey: toLocalDateKey(timestamp),
      timestamp,
      title: item.title,
      body: item.body,
      riskLevel: item.riskLevel,
      source: item.source,
      platform: 'web',
      seen: item.seen,
      seenAt: item.seen ? timestamp + 120_000 : null,
      url: '/climate',
    };
  });
}
