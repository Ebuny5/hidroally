import { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { useEpisodes } from "@/hooks/useEpisodes";
import { useClimateData } from "@/hooks/useClimateData";
import { riskBannerTip } from "@/utils/sweatRiskCalculator";
import { gaugeHDSS } from "@/utils/hdssGauger";
import { CURRENT_HDSS_KEY, LAST_LOG_TIME_KEY } from "@/services/LoggingReminderService";
import { Thermometer, Droplets, Sun, Wind, RefreshCw, ChevronRight, AlertTriangle, Shield, Loader2, Activity, Heart } from "lucide-react";
import WarriorBadge from "@/components/dashboard/WarriorBadge";
import { dailyLogLimitReached, DAILY_LIMIT_TITLE, DAILY_LIMIT_MESSAGE } from "@/utils/warriorEligibility";
import { edaManager } from "@/utils/edaManager";
import { getWarriorInsight } from "@/utils/warriorLogic";
import { useEngagement } from "@/hooks/useEngagement";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import SeveritySelector from "@/components/episode/SeveritySelector";
import { SeverityLevel } from "@/types";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { nameFromAuth } from "@/utils/onboardingStatus";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return { text: "Good Morning",   emoji: "☀️" };
  if (h < 17) return { text: "Good Afternoon", emoji: "🌤️" };
  return             { text: "Good Evening",   emoji: "🌙" };
};

const getOrdinalSuffix = (day: number): string => {
  if (day >= 11 && day <= 13) return "th";
  switch (day % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
};

const formatGreetingDate = (date: Date): string => {
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
  const day = date.getDate();
  const month = date.toLocaleDateString("en-GB", { month: "long" });
  return `${weekday}, ${day}${getOrdinalSuffix(day)} ${month}.`;
};

const RISK_CONFIG = {
  safe:     { bg: "bg-teal-50",  border: "border-teal-200",  text: "text-teal-700",  badge: "bg-teal-100",  dot: "bg-teal-400",  label: "Safe"          },
  low:      { bg: "bg-teal-50",  border: "border-teal-200",  text: "text-teal-700",  badge: "bg-teal-100",  dot: "bg-teal-400",  label: "Low Risk"      },
  moderate: { bg: "bg-blue-50",  border: "border-blue-200",  text: "text-blue-700",  badge: "bg-blue-100",  dot: "bg-blue-400",  label: "Moderate Risk" },
  high:     { bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-700", badge: "bg-amber-100", dot: "bg-amber-400", label: "High Risk"     },
  extreme:  { bg: "bg-red-50",   border: "border-red-200",   text: "text-red-700",   badge: "bg-red-100",   dot: "bg-red-500",   label: "Extreme Risk"  },
};

const COMMUNITY_TIPS = [
  { tag: "💬 Trending", text: "Best moisture-wicking fabrics for palm sweat. Warriors share their top picks" },
  { tag: "🔥 Popular",  text: "5-4-3-2-1 grounding exercise helped my anticipatory sweating (community story)" },
  { tag: "💡 Tip",      text: "Applying antiperspirant at night is 3× more effective than morning. Here's why" },
  { tag: "🤝 Support",  text: "Job interview prep with hyperhidrosis. Warriors share confidence strategies" },
  { tag: "🧪 Research", text: "Iontophoresis + CBT shows 40% improvement in 8 weeks in a new study" },
];

const FIRST_TIMER_ONBOARDING_MESSAGES = [
  {
    icon: "🤝",
    text: "Welcome to HidroAlly, {firstName || 'Warrior'}! This is your safe space to track patterns, uncover hidden triggers, and reclaim control. Tap the pink + button whenever you're ready to log your starting baseline."
  },
  {
    icon: "💡",
    text: "Did you know? Logging even a dry day builds your baseline. Recording when you don't sweat is just as clinically valuable as tracking an active flare-up."
  },
  {
    icon: "🛡️",
    text: "Your experiences are real and measurable. Every log you record builds an objective, physician-ready report that proves what treatments your body actually needs."
  },
  {
    icon: "🌱",
    text: "Take it at your own pace. Logging takes less than 30 seconds. Whenever an episode happens, or when you notice an environmental spike, tap + to let the AI map it."
  },
  {
    icon: "🧭",
    text: "From ambient humidity to autonomic stress, our engine correlates your surroundings with sweat gland response. Your first log activates that intelligence engine."
  }
];

const DID_YOU_KNOW_SLIDES = [
  {
    lead: "365 million people",
    body: " worldwide live with hyperhidrosis. You are not alone, and every episode you log builds a better understanding of your condition.",
    textClass: "text-[#5B21B6]",
    dotClass: "bg-[#5B21B6]",
  },
  {
    lead: "",
    body: "Tracking your triggers, such as heat, humidity, and stress, helps identify personal flare-up patterns and makes your clinical consultations far more effective.",
    textClass: "text-[#0F766E]",
    dotClass: "bg-[#0F766E]",
  },
  {
    lead: "",
    body: "Primary hyperhidrosis is driven by overactive sweat gland signals from the nervous system, not poor hygiene. Consistency with your care plan makes a real difference.",
    textClass: "text-[#1E293B]",
    dotClass: "bg-[#1E293B]",
  },
  {
    lead: "",
    body: "Secondary hyperhidrosis is linked to an underlying medical condition or medication and often affects larger areas or occurs during sleep. Share sudden changes with a doctor.",
    textClass: "text-[#BE185D]",
    dotClass: "bg-[#BE185D]",
  },
  {
    lead: "",
    body: "Logging both flare-ups and dry or treatment days gives you an accurate picture of how well your therapy is working over time.",
    textClass: "text-[#4338CA]",
    dotClass: "bg-[#4338CA]",
  },
] as const;

const DidYouKnowCarousel = () => {
  const [current, setCurrent] = useState({ index: 0, key: 0 });
  const [exiting, setExiting] = useState<{ index: number; key: number } | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const resumeTimerRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const nextKeyRef = useRef(1);
  const currentRef = useRef(current);
  currentRef.current = current;

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const handoffMs = reduced ? 40000 : 32000;
    let lastTick = Date.now();

    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (isPaused || document.visibilityState !== "visible") return;
      elapsedRef.current += delta;

      if (elapsedRef.current >= handoffMs) {
        elapsedRef.current = 0;
        const prev = currentRef.current;
        const next = {
          index: (prev.index + 1) % DID_YOU_KNOW_SLIDES.length,
          key: nextKeyRef.current++,
        };
        if (!reduced) {
          setExiting(prev);
        }
        setCurrent(next);
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [isPaused]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const handleTouchStart = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsPaused(true);
  };

  const handleTouchEnd = () => {
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      setIsPaused(false);
    }, 2000);
  };

  const handleDotClick = (idx: number) => {
    elapsedRef.current = 0;
    setExiting(null);
    setCurrent({ index: idx, key: nextKeyRef.current++ });
  };

  const activeSlide = DID_YOU_KNOW_SLIDES[current.index];
  const visibleSlides = exiting
    ? [
        { ...exiting, isExiting: true },
        { ...current, isExiting: false },
      ]
    : [{ ...current, isExiting: false }];

  return (
    <div
      className="mt-3 min-h-[225px] sm:min-h-[245px] flex flex-col justify-between rounded-2xl p-5 sm:p-6 border border-violet-200/75 bg-gradient-to-br from-[#F5F3FF] via-[#FFF1F2] to-[#ECFDF5] shadow-sm overflow-hidden select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      aria-roledescription="carousel"
      aria-label="Hyperhidrosis facts"
    >
      <p className={`text-sm sm:text-base font-black transition-colors duration-500 ${activeSlide.textClass}`}>
        💡 Did you know?
      </p>

      <div className="flex-1 flex items-center overflow-hidden w-full py-3">
        <div className="grid w-full">
          {visibleSlides.map((item) => {
            const slide = DID_YOU_KNOW_SLIDES[item.index];
            return (
              <div
                key={item.key}
                aria-hidden={item.isExiting}
                className="col-start-1 row-start-1 did-you-know-solo"
                data-paused={isPaused ? "true" : "false"}
                onAnimationEnd={
                  item.isExiting
                    ? () => setExiting((ex) => (ex?.key === item.key ? null : ex))
                    : undefined
                }
              >
                <p className={`text-[15px] sm:text-base font-semibold leading-relaxed ${slide.textClass}`}>
                  {slide.lead ? (
                    <>
                      <strong className="font-extrabold">{slide.lead}</strong>
                      {slide.body}
                    </>
                  ) : (
                    slide.body
                  )}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5 pt-2" role="tablist" aria-label="Fact slides">
        {DID_YOU_KNOW_SLIDES.map((slide, idx) => {
          const isCurrent = idx === current.index;
          return (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`Fact ${idx + 1} of ${DID_YOU_KNOW_SLIDES.length}`}
              onClick={() => handleDotClick(idx)}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                isCurrent
                  ? `w-4 ${slide.dotClass}`
                  : "w-1.5 bg-slate-300/80 hover:bg-slate-400"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};


// ─────────────────────────────────────────────────────────────────────────────
// Mini Climate Card — reads from shared hook (same source as ClimateMonitor)
// ─────────────────────────────────────────────────────────────────────────────
const ClimateCard = ({ onNavigate }: { onNavigate: () => void }) => {
  const { weather, sweatRisk, riskDescription, city, fallbackReason, loading, error, lastUpdated, refresh } =
    useClimateData();
  const { episodes } = useEpisodes();
  const navigate = useNavigate();

  const cfg = RISK_CONFIG[sweatRisk ?? "moderate"];

  const getLastUpdatedText = () => {
    if (!lastUpdated) return null;
    const diff = Math.floor((Date.now() - lastUpdated) / 1000);
    if (diff < 60)   return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

  // If we don't have weather data yet, show either error or loading state
  if (!weather && error) {
    if (error) {
      return (
        <div className="rounded-2xl bg-gray-50 border border-gray-200 p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-gray-400 shrink-0" />
          <div className="flex-1">
            <p className="text-xs font-semibold text-gray-600">Climate unavailable</p>
            <p className="text-[10px] text-gray-400">{error || "Enable location for real-time sweat risk"}</p>
          </div>
          <button
            onClick={() => { refresh(); }}
            disabled={loading}
            className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-gray-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      );
    }
  }

  if (!weather) {
    return (
      <div className="rounded-2xl bg-white border border-gray-100 p-4 shadow-sm animate-pulse">
        <div className="h-3 w-28 bg-gray-100 rounded mb-3" />
        <div className="grid grid-cols-2 gap-2">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-14 bg-gray-100 rounded-xl" />)}
        </div>
        <div className="h-3 w-48 bg-gray-100 rounded mt-3" />
      </div>
    );
  }

  const safeUV    = Math.min(11, weather.uvIndex);

  // Gauged HDSS Logic
  const localLogsJson = localStorage.getItem('sweatSmartLogs');
  const localLogs = localLogsJson ? JSON.parse(localLogsJson) : [];

  // Use the gager utility
  const gauged = gaugeHDSS(localLogs, episodes, weather);

  const lastLogTime = parseInt(localStorage.getItem('sweatsmart_last_log_time') || '0', 10);
  const isStale = Date.now() - lastLogTime > 4 * 60 * 60 * 1000;

  return (
    <div className={`rounded-2xl border ${cfg.bg} ${cfg.border} p-4 shadow-sm`}>
      {/* Header row */}
      <div className="flex items-center justify-between mb-3">
        <div>
          {fallbackReason === 'offline' ? (
            <>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">📍 Offline Baseline</p>
              <p className="text-[10px] text-gray-500 mt-0.5">No internet connection. Showing baseline data until reconnected.</p>
            </>
          ) : fallbackReason === 'permission_denied' ? (
            <>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">📍 Standard Baseline</p>
              <p className="text-[10px] text-gray-500 mt-0.5">Location access off. Enable GPS in browser settings for local forecast.</p>
            </>
          ) : fallbackReason === 'timeout' ? (
            <>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">📍 Location Unavailable</p>
              <p className="text-[10px] text-gray-500 mt-0.5">GPS signal timed out. Tap 🔄 to retry.</p>
            </>
          ) : weather.isSimulated ? (
            <>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">📍 Simulated Location</p>
              <p className="text-[10px] text-gray-500 mt-0.5">Showing baseline data. Connect to network or enable GPS for live weather.</p>
            </>
          ) : (
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">📍 {city}</p>
          )}
          <div className="flex items-center gap-2 mt-0.5">
            <div className={`w-2 h-2 rounded-full ${cfg.dot} animate-pulse`} />
            <span className={`text-xs font-black ${cfg.text}`}>{cfg.label}</span>
            {lastUpdated && (
              <span className="text-[10px] text-gray-400">· {getLastUpdatedText()}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { void refresh({ bypassCache: true }); }}
            disabled={loading}
            className={`p-2 rounded-xl ${cfg.badge} hover:opacity-80 transition-all disabled:opacity-50`}
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${cfg.text} ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2×2 stats grid */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        {[
          { Icon: Thermometer, value: `${weather.temperature.toFixed(1)}°C`, label: "Temperature", color: "text-orange-500" },
          { Icon: Droplets,    value: `${weather.humidity.toFixed(0)}%`,      label: "Humidity",    color: "text-blue-500"   },
          { Icon: Sun,         value: `UV ${safeUV.toFixed(1)}`,              label: "UV Index",    color: "text-amber-500"  },
          {
            Icon: Shield,
            value: `HDSS ${gauged.level}`,
            label: gauged.status,
            color: isStale ? "text-red-500" : "text-indigo-600",
            onClick: () => navigate("/log-episode"),
            className: "cursor-pointer hover:bg-white/90 transition-colors animate-pulse"
          },
        ].map(({ Icon, value, label, color, onClick, className }) => (
          <div
            key={label}
            onClick={onClick}
            className={`bg-white/70 rounded-xl p-2.5 flex items-center gap-2 ${className || ""}`}
          >
            <Icon className={`h-4 w-4 ${color} shrink-0`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-gray-800 leading-none">{value}</p>
              <p className="text-[10px] text-gray-400 leading-tight truncate">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Risk summary line */}
      <p className={`text-xs font-semibold ${cfg.text} leading-snug`}>{riskDescription}</p>
      {weather.description && (
        <p className="text-[10px] text-gray-400 mt-0.5 capitalize">{weather.description}</p>
      )}

      {/* "See full alerts" link */}
      <button
        onClick={onNavigate}
        className={`mt-3 w-full flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold transition-all ${cfg.badge} ${cfg.text} hover:opacity-80`}
      >
        Open Climate Alert Centre <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main Welcome Launchpad
// ─────────────────────────────────────────────────────────────────────────────
const WarriorLaunchpad = () => {
  const navigate    = useNavigate();
  const { user }    = useAuth();
  const { profile } = useProfile();
  const { episodes, refetch: refetchEpisodes } = useEpisodes();
  const { sweatRisk, weather: bannerWeather } = useClimateData();
  const { consistencyPercentage: trackingConsistencyPercentage, trackAction } = useEngagement();

  useEffect(() => {
    trackAction("app_opens");
  }, [trackAction]);

  // Wearable EDA data for Dashboard
  const [edaData, setEdaData] = useState<{ value: number; hr?: number; source: "wearable" | "simulator" } | null>(null);

  useEffect(() => {
    const fetchEda = () => {
      const stored = edaManager.getEDA();
      if (stored && edaManager.isFresh()) {
        setEdaData({ value: stored.value, hr: stored.hr, source: stored.source });
      } else {
        // Fallback to simulator resting range if missing or stale
        const simEda = (Math.random() * (5.0 - 2.0) + 2.0).toFixed(1);
        const simHr = Math.floor(Math.random() * (72 - 60 + 1)) + 60;
        setEdaData({ value: parseFloat(simEda), hr: simHr, source: "simulator" });
      }
    };

    fetchEda();
    const interval = setInterval(fetchEda, 3000); // refresh every 3 seconds
    return () => clearInterval(interval);
  }, []);

  const [riskTipStep, setRiskTipStep] = useState(0);
  useEffect(() => {
    setRiskTipStep(0);
    if (!sweatRisk || !bannerWeather || bannerWeather.isSimulated) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setRiskTipStep(step => step + 1);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [sweatRisk, bannerWeather?.isSimulated, bannerWeather?.temperature, bannerWeather?.humidity]);

  const [tipIndex] = useState(() => Math.floor(Math.random() * COMMUNITY_TIPS.length));
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickHDSS, setQuickHDSS] = useState<SeverityLevel | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const displayName = profile?.display_name || (user ? nameFromAuth(user) : null) || "Warrior";
  const firstName   = displayName.split(" ")[0];
  const greeting    = getGreeting();
  const today       = formatGreetingDate(new Date());

  const nonDryEpisodes = useMemo(() => episodes.filter(e => !e.is_dry_day), [episodes]);
  const [showWarriorModal, setShowWarriorModal] = useState(false);

  useEffect(() => {
    if (nonDryEpisodes.length === 1) {
      const hasSeen = localStorage.getItem("has_seen_first_episode_badge");
      if (!hasSeen) {
        setShowWarriorModal(true);
        localStorage.setItem("has_seen_first_episode_badge", "true");
      }
    }
  }, [nonDryEpisodes.length]);

  const rawWarriorInsight = useMemo(() => getWarriorInsight(episodes), [episodes]);

  const dynamicInsight = useMemo(() => {
    const totalEpisodes = episodes.length;
    if (totalEpisodes === 0) {
      const index = Math.floor(Date.now() / (4 * 60 * 60 * 1000)) % FIRST_TIMER_ONBOARDING_MESSAGES.length;
      const msg = FIRST_TIMER_ONBOARDING_MESSAGES[index];
      return { icon: msg.icon, text: msg.text.replace("{firstName || 'Warrior'}", (profile as any)?.first_name || 'Warrior') };
    }
    if (sweatRisk && bannerWeather && !bannerWeather.isSimulated) return riskBannerTip(sweatRisk, bannerWeather?.temperature, bannerWeather?.humidity, riskTipStep, bannerWeather?.uvIndex);
    return { icon: "💡", text: rawWarriorInsight.message };
  }, [riskTipStep, sweatRisk, bannerWeather?.isSimulated, bannerWeather?.temperature, bannerWeather?.humidity, bannerWeather?.uvIndex, rawWarriorInsight.message, episodes.length, (profile as any)?.first_name]);

  const tip = COMMUNITY_TIPS[tipIndex];

  const handleQuickSave = async () => {
    if (!user || quickHDSS === null) return;
    // One flare-up log a day, the same rule as the full Log Episode form.
    if (dailyLogLimitReached(episodes, new Date())) {
      toast(DAILY_LIMIT_TITLE, {
        description: DAILY_LIMIT_MESSAGE,
        action: { label: "Open chat", onClick: () => navigate("/hidro-ally") },
      });
      setQuickLogOpen(false);
      return;
    }
    setIsSaving(true);
    try {
      const now = new Date();
      const isoDate = now.toISOString();

      const { data, error: supabaseError } = await supabase
        .from('episodes')
        .insert({
          user_id: user.id,
          date: isoDate,
          severity: quickHDSS,
          body_areas: [], // HDSS-only capture, no default body areas
          triggers: [],
          notes: "Quick HDSS Capture"
        })
        .select()
        .single();

      if (supabaseError) throw supabaseError;

      // Update local storage for immediate UI sync (HDSS gager etc)
      const existingLogsStr = localStorage.getItem('sweatSmartLogs');
      const existingLogs = existingLogsStr ? JSON.parse(existingLogsStr) : [];
      const newLog = {
        id: data.id,
        datetime: isoDate,
        severityLevel: quickHDSS,
        hdssLevel: quickHDSS,
        bodyAreas: [],
        triggers: [],
        notes: "Quick HDSS Capture"
      };
      localStorage.setItem('sweatSmartLogs', JSON.stringify([newLog, ...existingLogs]));
      localStorage.setItem(LAST_LOG_TIME_KEY, Date.now().toString());
      localStorage.setItem(CURRENT_HDSS_KEY, quickHDSS.toString());

      toast.success("HDSS Level logged successfully!");
      setQuickLogOpen(false);
      refetchEpisodes();
    } catch (error) {
      console.error("Error saving quick log:", error);
      toast.error("Failed to save log. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen pb-24" style={{ backgroundColor: "#f5f4f7" }}>

      {/* ── HERO GREETING ───────────────────────────────────────────── */}
      <div className="px-2 sm:px-5 pt-2 pb-16 rounded-b-[2.5rem] shadow-lg shadow-purple-200" style={{ backgroundColor: "#7c3aed" }}>
        <div className="flex justify-between items-center gap-2 px-2 sm:px-1">
          <h1 className="home-greeting-font italic min-w-0 truncate py-0.5 pr-1 text-[clamp(13.5px,3.8vw,18px)] sm:text-lg font-bold tracking-tight leading-[1.2] bg-gradient-to-r from-amber-200 via-yellow-100 to-amber-300 bg-clip-text text-transparent">
            {greeting.text}, {firstName}.
          </h1>
          <p className="py-0.5 text-white text-[clamp(13.5px,3.8vw,18px)] sm:text-lg font-semibold tracking-tight leading-[1.2] shrink-0 whitespace-nowrap">
            {today}
          </p>
        </div>

        {/* ── STATS CARDS ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-2 mt-4 px-2 sm:px-1">
          {/* Card 1: Episodes Logged */}
          <div className="bg-purple-50 rounded-2xl p-3 flex flex-col items-center justify-center gap-1 shadow-sm border border-purple-100">
            <span className="text-lg">📋</span>
            <span className="text-2xl font-black text-purple-700 leading-none">{episodes.filter(e => !e.is_dry_day).length}</span>
            <span className="text-[9px] font-bold text-purple-600/80 text-center uppercase tracking-wide">Episodes</span>
          </div>

          {/* Card 2: Tracking Consistency */}
          <div className="bg-teal-50 rounded-2xl p-3 flex flex-col items-center justify-center gap-1 shadow-sm border border-teal-100">
            <span className="text-lg">🗓️</span>
            <span className="text-2xl font-black text-teal-700 leading-none">{trackingConsistencyPercentage}%</span>
            <span className="text-[9px] font-bold text-teal-600/80 text-center uppercase tracking-wide">Consistency</span>
          </div>

          {/* Card 3: EDA (Skin Conductance) */}
          <div className="bg-orange-50 rounded-2xl p-3 flex flex-col items-center justify-center gap-1 shadow-sm border border-orange-100">
            <img src="/eda-icon.webp" alt="EDA Icon" className="h-10 w-10 mb-0.5 animate-pulse object-contain" />
            <span className="text-2xl font-black text-orange-700 leading-none">
              {edaData ? edaData.value.toFixed(1) : "—"}
            </span>
            <span className="text-[9px] font-bold text-orange-600/80 text-center uppercase tracking-wide">EDA (µS)</span>
          </div>

          {/* Card 4: Heart Rate */}
          <div className="bg-rose-50 rounded-2xl p-3 flex flex-col items-center justify-center gap-1 shadow-sm border border-rose-100">
            <div className="text-2xl mb-0.5 animate-pulse">🫀</div>
            <span className="text-2xl font-black text-rose-700 leading-none">
              {edaData?.hr || "—"}
            </span>
            <span className="text-[9px] font-bold text-rose-600/80 text-center uppercase tracking-wide">Heart Rate</span>
          </div>
        </div>

        {/* Warrior Status Banner */}
        <div className="mt-4 bg-white/15 backdrop-blur-sm rounded-2xl px-4 py-3 border border-white/20">
          <div className="flex items-start gap-3">
            <span className="text-xl mt-0.5 shrink-0">{dynamicInsight.icon}</span>
            <p className="text-white text-sm font-semibold leading-snug">{dynamicInsight.text}</p>
          </div>
        </div>
      </div>

      {/* ── CONTENT ─────────────────────────────────────────────────── */}
      <div className="space-y-5 px-4 -mt-7">

        {/* Climate card — same data source as Climate Monitor page */}
        <div>
          <div className="flex items-center justify-between mb-2 px-1">
            <p className="text-xs font-black text-gray-600 uppercase tracking-wide">
              🌡️ Today's Sweat Risk
            </p>
            <button
              onClick={() => navigate("/climate")}
              className="flex items-center gap-1 text-[10px] font-bold text-violet-500 hover:text-violet-700"
            >
              Full report <ChevronRight className="h-3 w-3" />
            </button>
          </div>
          <ClimateCard onNavigate={() => navigate("/climate")} />
        </div>

        {/* Action grid */}
        <div>
          <p className="text-xs font-black text-gray-600 uppercase tracking-wide mb-3 px-1">
            ⚡ What would you like to do?
          </p>

          {/* 2×2 grid */}
          <div className="grid grid-cols-2 gap-3 mb-3">
            {[
              { emoji: "💧", title: "Record My Experience", subtitle: "Log sweat or dry day",                     gradient: "from-violet-500 to-purple-600", shadow: "shadow-violet-200", path: "/log-episode" },
              { emoji: "📊", title: "Analytics",            subtitle: "Your progress charts", gradient: "from-pink-400 to-rose-500",     shadow: "shadow-pink-200",   path: "/analytics"   },
              { emoji: "📖", title: "Care Guide",           subtitle: "Treatment playbook",   gradient: "from-amber-400 to-orange-500",  shadow: "shadow-amber-200",  path: "/care-guide"    },
              { emoji: "🤖", title: "HidroAlly",            subtitle: "Your 24/7 companion",  gradient: "from-indigo-400 to-violet-500", shadow: "shadow-indigo-200", path: "/hidro-ally"  },
            ].map(({ emoji, title, subtitle, gradient, shadow, path }) => (
              <button
                key={path}
                onClick={() => navigate(path)}
                className={`bg-gradient-to-br ${gradient} rounded-2xl p-3 flex flex-col items-start gap-2 shadow-md ${shadow} hover:shadow-lg hover:scale-[1.02] transition-all text-left`}
              >
                <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-2xl shadow-inner">
                  {emoji}
                </div>
                <div>
                  <p className="text-white font-black text-xs leading-tight">{title}</p>
                  {subtitle && <p className="text-white/70 text-[10px] leading-tight mt-0.5">{subtitle}</p>}
                </div>
              </button>
            ))}
          </div>

        </div>

        <div>
          <DidYouKnowCarousel />
        </div>


        {/* ── QUICK LOG MODAL ─────────────────────────────────────────── */}
        <Dialog open={quickLogOpen} onOpenChange={setQuickLogOpen}>
          <DialogContent className="w-full max-w-lg rounded-3xl p-6 max-h-[85vh] overflow-y-auto flex flex-col">
            <DialogHeader className="shrink-0">
              <DialogTitle className="text-xl font-black text-gray-800">Quick HDSS Log</DialogTitle>
              <DialogDescription className="text-sm text-gray-500">
                Log your current sweating severity level immediately.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 flex-1 overflow-y-auto">
              <SeveritySelector
                value={quickHDSS}
                onChange={setQuickHDSS}
              />
            </div>

            <DialogFooter className="flex flex-col gap-2 sm:flex-row shrink-0 mt-4">
              <Button
                variant="outline"
                onClick={() => setQuickLogOpen(false)}
                className="rounded-xl font-bold border-gray-200"
              >
                Cancel
              </Button>
              <Button
                onClick={handleQuickSave}
                disabled={isSaving || quickHDSS === null}
                className="rounded-xl font-black bg-gradient-to-r from-violet-500 to-purple-600 text-white shadow-lg shadow-violet-200"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Log Severity Now"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── WARRIOR BADGE (EVENT TRIGGERED) ────────────────────────── */}
        <Dialog open={showWarriorModal} onOpenChange={setShowWarriorModal}>
          <DialogContent className="w-full max-w-lg rounded-3xl p-6 flex flex-col gap-4">
            <DialogHeader className="text-center">
              <DialogTitle className="text-xl font-black text-gray-800 text-center">
                Congratulations! You've logged your first episode 🎉
              </DialogTitle>
            </DialogHeader>
            <div className="py-2">
              <WarriorBadge
                userName={displayName}
                episodeCount={nonDryEpisodes.length}
                episodes={nonDryEpisodes.map(e => ({ datetime: e.datetime }))}
              />
            </div>
            <DialogFooter className="sm:justify-center">
              <Button
                variant="outline"
                onClick={() => setShowWarriorModal(false)}
                className="rounded-xl font-bold border-gray-200"
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      </div>
    </div>
  );
};

export default WarriorLaunchpad;
