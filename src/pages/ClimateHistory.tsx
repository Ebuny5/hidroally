import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  Clock,
  CloudSun,
  Droplets,
  Sun,
  Thermometer,
  Trash2,
  Smartphone,
  Globe,
  AlertTriangle,
  Activity,
  ExternalLink,
} from 'lucide-react';
import PageTransition from '@/components/layout/PageTransition';
import {
  buildSampleClimateAlertHistory,
  buildSampleClimateHistory,
  clearClimateAlertHistory,
  clearClimateHistory,
  loadClimateHistory,
  markAllClimateAlertsSeen,
  markClimateAlertSeen,
  syncWebPushHistoryFromIDB,
  toLocalDateKey,
  type ClimateAlertRecord,
  type DailyClimateRecord,
} from '@/utils/climateHistoryStore';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type TempUnit = 'C' | 'F';
type FilterMode = 'all' | 'push' | 'missed' | 'seen';

const UNIT_STORAGE_KEY = 'climateTempUnit';
const toF = (c: number) => (c * 9) / 5 + 32;
const fmtTemp = (c: number, unit: TempUnit) =>
  unit === 'F' ? `${Math.round(toF(c))}°F` : `${Math.round(c)}°C`;

const RISK_STYLE: Record<
  'low' | 'moderate' | 'high' | 'extreme',
  { label: string; accent: string; bg: string; border: string; dot: string }
> = {
  low: {
    label: 'Low',
    accent: '#5EEAD4',
    bg: 'rgba(13, 148, 136, 0.14)',
    border: 'rgba(45, 212, 191, 0.32)',
    dot: '#2DD4BF',
  },
  moderate: {
    label: 'Moderate',
    accent: '#FCD34D',
    bg: 'rgba(217, 119, 6, 0.14)',
    border: 'rgba(245, 158, 11, 0.34)',
    dot: '#F59E0B',
  },
  high: {
    label: 'High',
    accent: '#FDBA74',
    bg: 'rgba(234, 88, 12, 0.16)',
    border: 'rgba(251, 146, 60, 0.38)',
    dot: '#FB923C',
  },
  extreme: {
    label: 'Extreme',
    accent: '#FDA4AF',
    bg: 'rgba(225, 29, 72, 0.16)',
    border: 'rgba(244, 63, 94, 0.42)',
    dot: '#F43F5E',
  },
};

function formatDayHeading(dateKey: string): string {
  const todayKey = toLocalDateKey(new Date());
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterdayKey = toLocalDateKey(y);
  if (dateKey === todayKey) return 'Today';
  if (dateKey === yesterdayKey) return 'Yesterday';
  const [yr, mo, dy] = dateKey.split('-').map(Number);
  if (!yr || !mo || !dy) return dateKey;
  return new Date(yr, mo - 1, dy).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export default function ClimateHistory() {
  const navigate = useNavigate();
  const location = useLocation();
  const cameFromClimate = (location.state as { from?: string } | null)?.from === '/climate';

  const isPreview = useMemo(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1',
    [],
  );

  const backToClimate = () => {
    if (cameFromClimate) {
      navigate(-1);
    } else {
      navigate(isPreview ? '/climate?preview=1' : '/climate', { replace: true });
    }
  };

  const [unit, setUnit] = useState<TempUnit>(() => {
    try {
      const saved = localStorage.getItem(UNIT_STORAGE_KEY);
      if (saved === 'C' || saved === 'F') return saved;
      return /en-US/i.test(navigator.language || '') ? 'F' : 'C';
    } catch {
      return 'C';
    }
  });

  const [snapshots, setSnapshots] = useState<DailyClimateRecord[]>([]);
  const [alerts, setAlerts] = useState<ClimateAlertRecord[]>([]);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [clearOpen, setClearOpen] = useState(false);

  useEffect(() => {
    if (isPreview) {
      setSnapshots(buildSampleClimateHistory());
      setAlerts(buildSampleClimateAlertHistory());
      return;
    }
    setSnapshots(loadClimateHistory());
    void syncWebPushHistoryFromIDB().then((merged) => setAlerts(merged));
  }, [isPreview]);

  const toggleUnit = (next: TempUnit) => {
    setUnit(next);
    try {
      localStorage.setItem(UNIT_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const stats = useMemo(() => {
    const pushCount = alerts.filter((a) => a.source === 'push').length;
    const missedCount = alerts.filter((a) => !a.seen).length;
    const seenCount = alerts.filter((a) => a.seen).length;
    return { total: alerts.length, pushCount, missedCount, seenCount };
  }, [alerts]);

  const allDateKeys = useMemo(() => {
    const set = new Set<string>();
    snapshots.forEach((s) => set.add(s.dateKey));
    alerts.forEach((a) => set.add(a.dateKey));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [snapshots, alerts]);

  const snapshotByDate = useMemo(() => {
    const map = new Map<string, DailyClimateRecord>();
    snapshots.forEach((s) => map.set(s.dateKey, s));
    return map;
  }, [snapshots]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (selectedDate !== 'all' && a.dateKey !== selectedDate) return false;
      if (filter === 'push') return a.source === 'push';
      if (filter === 'missed') return !a.seen;
      if (filter === 'seen') return a.seen;
      return true;
    });
  }, [alerts, filter, selectedDate]);

  const visibleDays = useMemo(() => {
    const candidateDates =
      selectedDate === 'all' ? allDateKeys : allDateKeys.filter((d) => d === selectedDate);
    if (filter === 'all') return candidateDates;
    const alertDates = new Set(filteredAlerts.map((a) => a.dateKey));
    return candidateDates.filter((d) => alertDates.has(d));
  }, [allDateKeys, selectedDate, filter, filteredAlerts]);

  const alertsByDate = useMemo(() => {
    const map = new Map<string, ClimateAlertRecord[]>();
    filteredAlerts.forEach((a) => {
      const list = map.get(a.dateKey) || [];
      list.push(a);
      map.set(a.dateKey, list);
    });
    return map;
  }, [filteredAlerts]);

  const handleMarkSeen = (alert: ClimateAlertRecord) => {
    if (alert.seen) return;
    if (isPreview) {
      setAlerts((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, seen: true, seenAt: Date.now() } : a)),
      );
      return;
    }
    markClimateAlertSeen(alert.id);
    setAlerts((prev) =>
      prev.map((a) => (a.id === alert.id ? { ...a, seen: true, seenAt: Date.now() } : a)),
    );
  };

  const handleMarkAllSeen = () => {
    const scopeDate = selectedDate === 'all' ? undefined : selectedDate;
    if (!isPreview) markAllClimateAlertsSeen(scopeDate);
    setAlerts((prev) =>
      prev.map((a) =>
        !a.seen && (!scopeDate || a.dateKey === scopeDate)
          ? { ...a, seen: true, seenAt: Date.now() }
          : a,
      ),
    );
  };

  const handleClearAll = () => {
    if (!isPreview) {
      clearClimateHistory();
      clearClimateAlertHistory();
    }
    setSnapshots([]);
    setAlerts([]);
    setSelectedDate('all');
    setClearOpen(false);
  };

  const hasAnyData = snapshots.length > 0 || alerts.length > 0;

  return (
    <PageTransition>
      <div className="min-h-screen bg-[#060B18] text-slate-100 pb-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 safe-area-top">
          {/* Header matching Climate Monitor */}
          <header className="pt-5 pb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={backToClimate}
                aria-label="Back to Climate Monitor"
                className="w-10 h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-center transition-colors shrink-0"
              >
                <ChevronLeft className="w-5 h-5 text-slate-200" />
              </button>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                  Climate History
                </h1>
                <p className="text-xs sm:text-[13px] text-slate-400 truncate">
                  Daily weather &amp; background push alerts
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className="flex items-center rounded-xl bg-white/[0.04] border border-white/[0.08] p-0.5"
                role="group"
                aria-label="Temperature unit"
              >
                {(['C', 'F'] as TempUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => toggleUnit(u)}
                    className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-semibold transition-all ${
                      unit === u
                        ? 'bg-teal-400/20 text-teal-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    °{u}
                  </button>
                ))}
              </div>
              {hasAnyData && (
                <button
                  type="button"
                  onClick={() => setClearOpen(true)}
                  aria-label="Clear climate history"
                  className="w-10 h-10 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/30 flex items-center justify-center transition-colors text-slate-300 hover:text-rose-300"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </header>

          {isPreview && (
            <div className="mb-4 rounded-xl bg-teal-500/10 border border-teal-400/25 px-3.5 py-2 text-xs text-teal-200 flex items-center gap-2">
              <CloudSun className="w-4 h-4 shrink-0 text-teal-300" />
              <span>Preview mode: showing sample daily readings and push alerts.</span>
            </div>
          )}

          {/* Summary strip */}
          {hasAnyData && (
            <section className="grid grid-cols-3 gap-2.5 sm:gap-3 mb-5">
              <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Bell className="w-3.5 h-3.5 text-teal-300" />
                  Push Alerts
                </div>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
                  {stats.pushCount}
                </p>
              </div>
              <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <BellOff className="w-3.5 h-3.5 text-amber-300" />
                  Missed
                </div>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-amber-300">
                  {stats.missedCount}
                </p>
              </div>
              <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-300" />
                  Seen
                </div>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-teal-300">
                  {stats.seenCount}
                </p>
              </div>
            </section>
          )}

          {/* Filters & day picker */}
          {hasAnyData && (
            <div className="space-y-3 mb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0B1324] border border-white/[0.08]">
                  {(
                    [
                      ['all', 'All'],
                      ['push', 'Push'],
                      ['missed', `Missed (${stats.missedCount})`],
                      ['seen', 'Seen'],
                    ] as Array<[FilterMode, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        filter === id
                          ? 'bg-teal-400/20 text-teal-200 border border-teal-400/30'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {stats.missedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllSeen}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] text-xs font-semibold text-teal-300 transition-colors"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all seen
                  </button>
                )}
              </div>

              {allDateKeys.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedDate('all')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                      selectedDate === 'all'
                        ? 'bg-white text-slate-950 border-white'
                        : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/[0.08]'
                    }`}
                  >
                    All days
                  </button>
                  {allDateKeys.map((dk) => (
                    <button
                      key={dk}
                      type="button"
                      onClick={() => setSelectedDate(dk)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                        selectedDate === dk
                          ? 'bg-teal-400/20 text-teal-200 border-teal-400/40'
                          : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/[0.08]'
                      }`}
                    >
                      {formatDayHeading(dk)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Content */}
          {!hasAnyData ? (
            <div className="rounded-3xl bg-[#0B1324] border border-white/[0.08] p-10 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-teal-500/10 border border-teal-400/25 flex items-center justify-center">
                <CloudSun className="w-8 h-8 text-teal-300" />
              </div>
              <div className="space-y-1.5 max-w-sm mx-auto">
                <h2 className="text-lg font-bold text-white">No climate history yet</h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Daily weather snapshots and background push alerts (both seen and missed) will appear here automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={backToClimate}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-[#051114] text-sm font-semibold transition-colors"
              >
                Open Climate Monitor
              </button>
            </div>
          ) : visibleDays.length === 0 ? (
            <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-white">No alerts match this filter</p>
              <p className="text-xs text-slate-400">Try switching back to All to see every recorded day.</p>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSelectedDate('all');
                }}
                className="mt-2 inline-flex px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-slate-100 transition-colors"
              >
                Show all days
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {visibleDays.map((dateKey) => {
                const snap = snapshotByDate.get(dateKey);
                const dayAlerts = alertsByDate.get(dateKey) || [];
                const snapTheme = snap ? RISK_STYLE[snap.worstRisk] : null;

                return (
                  <section
                    key={dateKey}
                    className="rounded-3xl bg-[#0B1324] border border-white/[0.08] overflow-hidden"
                  >
                    {/* Day header + daily climate snapshot strip */}
                    <div className="p-4 sm:p-5 border-b border-white/[0.06] bg-white/[0.02]">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="text-base font-bold text-white">
                            {formatDayHeading(dateKey)}
                          </h2>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {snap?.city ? `${snap.city} · ` : ''}
                            {dayAlerts.length === 1
                              ? '1 alert recorded'
                              : `${dayAlerts.length} alerts recorded`}
                          </p>
                        </div>

                        {snap && snapTheme && (
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider shrink-0"
                            style={{
                              color: snapTheme.accent,
                              background: snapTheme.bg,
                              border: `1px solid ${snapTheme.border}`,
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ background: snapTheme.dot }}
                            />
                            Peak: {snapTheme.label}
                          </span>
                        )}
                      </div>

                      {snap && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                          <div className="rounded-xl bg-[#060B18]/80 border border-white/[0.06] px-3 py-2">
                            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                              <Thermometer className="w-3 h-3 text-amber-300" />
                              Feels like
                            </div>
                            <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                              {fmtTemp(snap.peakRealFeel, unit)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#060B18]/80 border border-white/[0.06] px-3 py-2">
                            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                              <Droplets className="w-3 h-3 text-sky-300" />
                              Humidity
                            </div>
                            <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                              {Math.round(snap.peakHumidity)}%
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#060B18]/80 border border-white/[0.06] px-3 py-2">
                            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                              <Sun className="w-3 h-3 text-yellow-300" />
                              Peak UV
                            </div>
                            <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                              {snap.maxUv == null ? 'N/A' : snap.maxUv.toFixed(1)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#060B18]/80 border border-white/[0.06] px-3 py-2">
                            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                              <Activity className="w-3 h-3 text-teal-300" />
                              Risk Score
                            </div>
                            <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                              {snap.highestScore}/100
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Day's alerts (push + in-app) */}
                    <div className="divide-y divide-white/[0.06]">
                      {dayAlerts.length === 0 ? (
                        <div className="px-5 py-4 text-xs text-slate-400 flex items-center gap-2">
                          <Bell className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          No push alerts triggered on this day.
                        </div>
                      ) : (
                        dayAlerts.map((alert) => {
                          const theme = RISK_STYLE[alert.riskLevel];
                          return (
                            <div
                              key={alert.id}
                              onClick={() => handleMarkSeen(alert)}
                              className={`p-4 sm:p-5 transition-colors cursor-pointer ${
                                alert.seen ? 'hover:bg-white/[0.02]' : 'bg-amber-500/[0.04] hover:bg-amber-500/[0.07]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3 min-w-0">
                                  <div
                                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                                    style={{
                                      background: theme.bg,
                                      border: `1px solid ${theme.border}`,
                                      color: theme.accent,
                                    }}
                                  >
                                    <AlertTriangle className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="text-sm font-semibold text-white leading-snug">
                                        {alert.title}
                                      </p>
                                    </div>
                                    <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                                      {alert.body}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-400">
                                      <span className="inline-flex items-center gap-1 tabular-nums">
                                        <Clock className="w-3 h-3" />
                                        {formatTime(alert.timestamp)}
                                      </span>
                                      <span className="text-white/15">·</span>
                                      <span className="inline-flex items-center gap-1">
                                        {alert.platform === 'native' ? (
                                          <Smartphone className="w-3 h-3" />
                                        ) : (
                                          <Globe className="w-3 h-3" />
                                        )}
                                        {alert.source === 'push' ? 'Push notification' : 'In-app alert'}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2 pt-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMarkSeen(alert);
                                          backToClimate();
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] text-[11px] font-semibold text-teal-300 transition-colors"
                                      >
                                        See weather
                                        <ExternalLink className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleMarkSeen(alert);
                                          navigate('/log-episode');
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] text-[11px] font-semibold text-slate-200 transition-colors"
                                      >
                                        Log episode
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
                                    alert.seen
                                      ? 'bg-teal-500/15 text-teal-300 border border-teal-400/25'
                                      : 'bg-amber-500/15 text-amber-300 border border-amber-400/35'
                                  }`}
                                >
                                  {alert.seen ? (
                                    <>
                                      <CheckCircle2 className="w-3 h-3" />
                                      Seen
                                    </>
                                  ) : (
                                    <>
                                      <BellOff className="w-3 h-3" />
                                      Missed
                                    </>
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
          <AlertDialogContent className="bg-[#0B1324] border-white/[0.10] text-slate-100">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-white">Clear climate history?</AlertDialogTitle>
              <AlertDialogDescription className="text-slate-400">
                This removes all saved daily weather snapshots and notification history from this device. Your logged episodes are not affected.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-white/[0.06] border-white/[0.10] text-slate-100 hover:bg-white/[0.12]">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleClearAll}
                className="bg-rose-600 hover:bg-rose-500 text-white"
              >
                Clear history
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PageTransition>
  );
}
