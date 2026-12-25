import React, { useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Activity,
  Brain,
  Calendar,
  ChevronLeft,
  Clock,
  Droplets,
  FileText,
  HeartPulse,
  MapPin,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Utensils,
  Zap,
  BarChart3,
} from "lucide-react";
import { format } from "date-fns";
import PageTransition from "@/components/layout/PageTransition";
import { useEpisodes } from "@/hooks/useEpisodes";
import { canonArea } from "@/features/insights/insightsAnalytics";
import { TRIGGER_INDEX } from "@/features/insights/insightEngine";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const HDSS_META: Record<
  number,
  {
    badge: string;
    short: string;
    description: string;
    color: string;
    bg: string;
    border: string;
    bar: string;
    glow: string;
  }
> = {
  1: {
    badge: "HDSS 1 · Mild",
    short: "Never noticeable",
    description: "Sweating is never noticeable and never interferes with daily activities.",
    color: "#2DD4BF",
    bg: "rgba(13, 148, 136, 0.16)",
    border: "rgba(45, 212, 191, 0.36)",
    bar: "#2DD4BF",
    glow: "rgba(45, 212, 191, 0.16)",
  },
  2: {
    badge: "HDSS 2 · Moderate",
    short: "Tolerable",
    description: "Sweating is tolerable but sometimes interferes with daily activities.",
    color: "#38BDF8",
    bg: "rgba(2, 132, 199, 0.16)",
    border: "rgba(56, 189, 248, 0.36)",
    bar: "#38BDF8",
    glow: "rgba(56, 189, 248, 0.16)",
  },
  3: {
    badge: "HDSS 3 · Barely Tolerable",
    short: "Barely tolerable",
    description: "Sweating is barely tolerable and frequently interferes with daily tasks.",
    color: "#F59E0B",
    bg: "rgba(217, 119, 6, 0.16)",
    border: "rgba(245, 158, 11, 0.38)",
    bar: "#F59E0B",
    glow: "rgba(245, 158, 11, 0.18)",
  },
  4: {
    badge: "HDSS 4 · Intolerable",
    short: "Intolerable",
    description: "Sweating is intolerable and always interferes with daily activities.",
    color: "#F43F5E",
    bg: "rgba(225, 29, 72, 0.16)",
    border: "rgba(244, 63, 94, 0.38)",
    bar: "#F43F5E",
    glow: "rgba(244, 63, 94, 0.18)",
  },
};

const DRY_META = {
  badge: "Dry Day · Calm Win",
  short: "No flare-up logged",
  description: "Recorded as a calm, sweat-free day with no flare-up activity.",
  color: "#2DD4BF",
  bg: "rgba(13, 148, 136, 0.16)",
  border: "rgba(45, 212, 191, 0.36)",
  bar: "#2DD4BF",
  glow: "rgba(45, 212, 191, 0.18)",
};

const TRIGGER_STYLES: Record<
  string,
  { pill: string; badge: string; label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  environmental: {
    pill: "bg-amber-500/10 border-amber-400/30 text-amber-200",
    badge: "text-amber-400",
    label: "Environmental",
    Icon: Sun,
  },
  emotional: {
    pill: "bg-violet-500/10 border-violet-400/30 text-violet-200",
    badge: "text-violet-400",
    label: "Emotional",
    Icon: Brain,
  },
  dietary: {
    pill: "bg-emerald-500/10 border-emerald-400/30 text-emerald-200",
    badge: "text-emerald-400",
    label: "Dietary",
    Icon: Utensils,
  },
  physical: {
    pill: "bg-sky-500/10 border-sky-400/30 text-sky-200",
    badge: "text-sky-400",
    label: "Physical",
    Icon: Activity,
  },
  medical: {
    pill: "bg-rose-500/10 border-rose-400/30 text-rose-200",
    badge: "text-rose-400",
    label: "Medical",
    Icon: HeartPulse,
  },
  other: {
    pill: "bg-pink-500/10 border-pink-400/30 text-pink-200",
    badge: "text-pink-400",
    label: "Other",
    Icon: Zap,
  },
};

function triggerDisplay(trigger: unknown): { type: string; label: string } {
  if (typeof trigger === "string") {
    const idx = TRIGGER_INDEX[trigger];
    return {
      type: idx?.group || "environmental",
      label:
        idx?.label ||
        trigger.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    };
  }
  const obj = trigger as { type?: string; value?: string; label?: string; id?: string } | null;
  const rawKey = obj?.value || obj?.id || "";
  const idx = rawKey ? TRIGGER_INDEX[rawKey] : undefined;
  const label =
    obj?.label ||
    idx?.label ||
    (rawKey ? rawKey.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Unknown");
  const type = (obj?.type || idx?.group || "environmental").toLowerCase();
  return { type, label };
}

function getTimeOfDayLabel(date: Date): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 17) return "Afternoon";
  if (hour >= 17 && hour < 21) return "Evening";
  return "Night";
}

const EpisodeDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { episodes, loading, deleteEpisode } = useEpisodes();

  const episode = useMemo(
    () => episodes.find((ep) => ep.id === id),
    [episodes, id]
  );

  const baseShellStyle = {
    background:
      "radial-gradient(55% 40% at 50% 0%, rgba(109, 40, 217, 0.14) 0%, transparent 72%), radial-gradient(40% 35% at 90% 80%, rgba(20, 184, 166, 0.08) 0%, transparent 70%), #050A14",
  };

  if (loading) {
    return (
      <PageTransition>
        <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden text-white safe-area-top" style={baseShellStyle}>
          <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 space-y-4">
            <div className="h-10 w-44 animate-pulse rounded-xl bg-[#0B1324] border border-white/[0.06]" />
            <div className="h-44 animate-pulse rounded-2xl bg-[#0B1324] border border-white/[0.06]" />
            <div className="grid grid-cols-3 gap-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#0B1324] border border-white/[0.06]" />
              ))}
            </div>
            <div className="h-32 animate-pulse rounded-2xl bg-[#0B1324] border border-white/[0.06]" />
          </div>
        </div>
      </PageTransition>
    );
  }

  if (!episode) {
    return (
      <PageTransition>
        <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden text-white safe-area-top" style={baseShellStyle}>
          <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20">
            <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-10 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-violet-500/10 border border-violet-400/20 flex items-center justify-center">
                <Search className="w-7 h-7 text-violet-300" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-white">Episode not found</h2>
                <p className="text-sm text-slate-400 max-w-xs mx-auto">
                  This record doesn't exist or has already been removed from your history.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/history")}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#051114] text-sm font-bold transition-colors"
              >
                <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                Back to History
              </button>
            </div>
          </div>
        </div>
      </PageTransition>
    );
  }

  const dt = new Date(episode.datetime);
  const isDry = Boolean(episode.is_dry_day);
  const sev = Math.min(4, Math.max(1, Number(episode.severityLevel || episode.severity || 1)));
  const meta = isDry ? DRY_META : HDSS_META[sev] || HDSS_META[2];
  const timeOfDay = getTimeOfDayLabel(dt);

  const areaLabels = Array.from(
    new Set(
      (episode.bodyAreas || episode.body_areas || [])
        .map((a) => canonArea(a)?.label || String(a))
        .filter(Boolean)
    )
  );

  const formattedTriggers = (episode.triggers || []).map(triggerDisplay);

  const heroShellStyle = {
    background: `radial-gradient(60% 38% at 50% 0%, ${meta.glow} 0%, rgba(109, 40, 217, 0.12) 48%, transparent 78%), radial-gradient(40% 35% at 90% 85%, rgba(20, 184, 166, 0.08) 0%, transparent 70%), #050A14`,
  };

  return (
    <PageTransition>
      <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden text-white safe-area-top" style={heroShellStyle}>
        <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:py-8 space-y-5">

          {/* ── TOP HEADER BAR ──────────────────────────────────────────── */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => navigate("/history")}
                aria-label="Back to History"
                className="w-10 h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-center transition-colors shrink-0"
              >
                <ChevronLeft className="w-5 h-5 text-slate-300" />
              </button>
              <div className="min-w-0">
                <h1 className="text-[19px] lg:text-2xl font-bold tracking-tight text-white leading-tight truncate">
                  {isDry ? "Dry Day Detail" : "Episode Detail"}
                </h1>
                <p className="text-[12px] lg:text-[13px] text-slate-400 leading-snug truncate">
                  Logged entry breakdown
                </p>
              </div>
            </div>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent className="rounded-2xl bg-[#0B1324] border border-white/[0.10] text-white">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-white">Delete this entry?</AlertDialogTitle>
                  <AlertDialogDescription className="text-slate-400">
                    This action cannot be undone. It will permanently remove this record from your history, analytics, and Care Guide.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-xl bg-white/[0.06] border-white/[0.10] text-slate-200 hover:bg-white/[0.10]">
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    className="rounded-xl bg-rose-500 hover:bg-rose-600 text-white"
                    onClick={async () => {
                      if (!id) return;
                      const { error } = await deleteEpisode(id);
                      if (!error) navigate("/history");
                    }}
                  >
                    Delete Permanently
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </header>

          {/* ── COLOURFUL HERO CARD ─────────────────────────────────────── */}
          <section className="relative overflow-hidden rounded-2xl bg-[#0B1324] border border-white/[0.08] p-5 sm:p-6">
            {/* Accent bar */}
            <span
              className="absolute left-0 top-0 bottom-0 w-1.5"
              style={{ background: meta.bar }}
            />
            {/* Ambient corner glow */}
            <div
              className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl opacity-35"
              style={{ background: meta.bar }}
            />

            <div className="relative pl-2 space-y-4">
              {/* Top pill row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.06em] border"
                  style={{ color: meta.color, background: meta.bg, borderColor: meta.border }}
                >
                  {isDry ? <Sparkles className="w-3.5 h-3.5" /> : <Droplets className="w-3.5 h-3.5" />}
                  {meta.badge}
                </span>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/[0.04] border border-white/[0.08] text-slate-300">
                  <Clock className="w-3 h-3 text-violet-300" />
                  {timeOfDay}
                </span>
              </div>

              {/* Date & Time */}
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-snug">
                  {format(dt, "EEEE, MMMM d, yyyy")}
                </h2>
                <p className="inline-flex items-center gap-1.5 text-[13px] text-slate-400 mt-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  Logged at {format(dt, "h:mm a")}
                </p>
              </div>

              {/* Severity Summary & 4-Step Intensity Meter */}
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{meta.short}</span>
                  {!isDry && (
                    <span className="text-xs font-bold tabular-nums" style={{ color: meta.color }}>
                      Level {sev} of 4
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{meta.description}</p>

                {!isDry && (
                  <div className="grid grid-cols-4 gap-1.5 pt-1" aria-label={`Severity ${sev} out of 4`}>
                    {[1, 2, 3, 4].map((step) => {
                      const active = step <= sev;
                      const stepColor = HDSS_META[step].bar;
                      return (
                        <div
                          key={step}
                          className="h-2 rounded-full transition-all"
                          style={{
                            backgroundColor: active ? stepColor : "rgba(255,255,255,0.08)",
                            opacity: active ? 1 : 0.6,
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ── QUICK METRIC STRIP ──────────────────────────────────────── */}
          <section className="grid grid-cols-3 gap-2.5 lg:gap-3.5">
            {isDry ? (
              <>
                <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Status
                  </p>
                  <p className="text-base sm:text-lg font-bold text-teal-300 mt-1 leading-tight">
                    Dry Day
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Factors
                  </p>
                  <p className="text-base sm:text-lg font-bold tabular-nums text-amber-300 mt-1 leading-tight">
                    {formattedTriggers.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Window
                  </p>
                  <p className="text-base sm:text-lg font-bold text-sky-300 mt-1 leading-tight">
                    {timeOfDay}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Body Areas
                  </p>
                  <p className="text-lg sm:text-xl font-bold tabular-nums text-violet-300 mt-1 leading-tight">
                    {areaLabels.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Triggers
                  </p>
                  <p className="text-lg sm:text-xl font-bold tabular-nums text-amber-300 mt-1 leading-tight">
                    {formattedTriggers.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    HDSS
                  </p>
                  <p
                    className="text-lg sm:text-xl font-bold tabular-nums mt-1 leading-tight"
                    style={{ color: meta.color }}
                  >
                    {sev} / 4
                  </p>
                </div>
              </>
            )}
          </section>

          {/* ── AFFECTED BODY AREAS ─────────────────────────────────────── */}
          {(!isDry || areaLabels.length > 0) && (
            <section className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4 text-violet-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white leading-tight">
                    Affected Body Areas
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Regions recorded during this episode
                  </p>
                </div>
              </div>

              {areaLabels.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {areaLabels.map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-violet-500/10 border border-violet-400/30 text-violet-200 text-xs sm:text-[13px] font-semibold"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
                      {label}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  No specific body areas were recorded for this episode.
                </p>
              )}
            </section>
          )}

          {/* ── LOGGED TRIGGERS / FACTORS ──────────────────────────────── */}
          {(!isDry || formattedTriggers.length > 0) && (
            <section className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white leading-tight">
                    {isDry ? "Reported Factors" : "Logged Triggers"}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {isDry ? "Context noted for this dry day" : "Factors linked to this flare-up"}
                  </p>
                </div>
              </div>

              {formattedTriggers.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {formattedTriggers.map((trig, index) => {
                    const style = TRIGGER_STYLES[trig.type] || TRIGGER_STYLES.environmental;
                    const Icon = style.Icon;
                    return (
                      <div
                        key={`${trig.label}-${index}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-semibold ${style.pill}`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${style.badge}`} />
                        <span className="opacity-70">{style.label}</span>
                        <span className="opacity-40">·</span>
                        <span>{trig.label}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  No triggers were recorded for this episode.
                </p>
              )}
            </section>
          )}

          {/* ── ADDITIONAL NOTES ────────────────────────────────────────── */}
          {episode.notes && (
            <section className="rounded-2xl bg-[#0B1324] border border-white/[0.08] p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-sky-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white leading-tight">
                    Additional Notes
                  </h3>
                  <p className="text-[11px] text-slate-400">Personal observations</p>
                </div>
              </div>

              <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-4">
                <p className="text-[13px] sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {episode.notes}
                </p>
              </div>
            </section>
          )}

          {/* ── FOOTER ACTIONS ──────────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => navigate("/history")}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.10] text-slate-200 font-semibold text-sm transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Back to History
            </button>
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#051114] font-bold text-sm transition-colors shadow-[0_8px_24px_rgba(45,212,191,0.16)]"
            >
              <BarChart3 className="w-4 h-4 stroke-[2.25]" />
              View Analytics
            </button>
          </div>
        </div>
      </div>
    </PageTransition>
  );
};

export default EpisodeDetail;
