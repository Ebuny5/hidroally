import { useMemo, useRef, useState, useEffect } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { CalendarDays, Clock, Sparkles, RotateCcw } from "lucide-react";

type PeriodKey = "14d" | "12w" | "12m";

interface ProgressionPoint {
  label: string;
  full: string;
  h1: number;
  h2: number;
  h3: number;
  h4: number;
  dry: number;
  avg: number | null;
}

const GRADE_COLOR = ["#38bdf8", "#f59e0b", "#ec4899", "#dc2626"] as const;
const GRADE_INK = ["#082f49", "#451a03", "#ffffff", "#ffffff"] as const;
const GRADE_NAME = [
  "Never noticeable",
  "Tolerable",
  "Barely tolerable",
  "Intolerable",
] as const;
const HDSS_SHORT = [
  "Noticeable, never interferes with daily activities.",
  "Tolerable, sometimes interferes with daily activities.",
  "Barely tolerable, frequently interferes with daily activities.",
  "Intolerable, always interferes with daily activities.",
] as const;
const DRY_COLOR = "#10b981";
const SEVERITY_COLOR = "#a78bfa";

const PROGRESSION_DATA: Record<PeriodKey, ProgressionPoint[]> = {
  "12m": [
    { label: "Jan", full: "Jan 2026", h1: 1, h2: 2, h3: 1, h4: 0, dry: 1, avg: 2 },
    { label: "Feb", full: "Feb 2026", h1: 1, h2: 2, h3: 3, h4: 0, dry: 1, avg: 2 },
    { label: "Mar", full: "Mar 2026", h1: 0, h2: 2, h3: 4, h4: 1, dry: 0, avg: 3 },
    { label: "Apr", full: "Apr 2026", h1: 0, h2: 3, h3: 5, h4: 1, dry: 0, avg: 3 },
    { label: "May", full: "May 2026", h1: 0, h2: 4, h3: 9, h4: 2, dry: 0, avg: 3 },
    { label: "Jun", full: "Jun 2026", h1: 0, h2: 2, h3: 6, h4: 1, dry: 1, avg: 3 },
    { label: "Jul", full: "Jul 2026", h1: 0, h2: 3, h3: 5, h4: 0, dry: 2, avg: 3 },
    { label: "Aug", full: "Aug 2026", h1: 1, h2: 2, h3: 3, h4: 0, dry: 3, avg: 2 },
    { label: "Sep", full: "Sep 2026", h1: 1, h2: 2, h3: 2, h4: 0, dry: 2, avg: 2 },
    { label: "Oct", full: "Oct 2026", h1: 0, h2: 2, h3: 3, h4: 1, dry: 2, avg: 3 },
    { label: "Nov", full: "Nov 2026", h1: 1, h2: 1, h3: 2, h4: 0, dry: 3, avg: 2 },
    { label: "Dec", full: "Dec 2026", h1: 0, h2: 0, h3: 1, h4: 2, dry: 2, avg: 4 },
  ],
  "12w": [
    { label: "W1", full: "Week 1", h1: 0, h2: 2, h3: 3, h4: 0, dry: 1, avg: 3 },
    { label: "W2", full: "Week 2", h1: 1, h2: 2, h3: 2, h4: 0, dry: 2, avg: 2 },
    { label: "W3", full: "Week 3", h1: 0, h2: 1, h3: 4, h4: 1, dry: 1, avg: 3 },
    { label: "W4", full: "Week 4", h1: 0, h2: 3, h3: 3, h4: 0, dry: 1, avg: 2 },
    { label: "W5", full: "Week 5", h1: 0, h2: 2, h3: 5, h4: 1, dry: 0, avg: 3 },
    { label: "W6", full: "Week 6", h1: 1, h2: 1, h3: 3, h4: 0, dry: 2, avg: 2 },
    { label: "W7", full: "Week 7", h1: 0, h2: 2, h3: 2, h4: 0, dry: 3, avg: 2 },
    { label: "W8", full: "Week 8", h1: 0, h2: 1, h3: 3, h4: 1, dry: 2, avg: 3 },
    { label: "W9", full: "Week 9", h1: 1, h2: 2, h3: 1, h4: 0, dry: 3, avg: 2 },
    { label: "W10", full: "Week 10", h1: 0, h2: 1, h3: 2, h4: 0, dry: 3, avg: 2 },
    { label: "W11", full: "Week 11", h1: 0, h2: 1, h3: 1, h4: 1, dry: 2, avg: 3 },
    { label: "W12", full: "Week 12", h1: 0, h2: 0, h3: 1, h4: 2, dry: 2, avg: 4 },
  ],
  "14d": [
    { label: "15", full: "Dec 15", h1: 0, h2: 1, h3: 0, h4: 0, dry: 0, avg: 2 },
    { label: "16", full: "Dec 16", h1: 0, h2: 0, h3: 1, h4: 0, dry: 0, avg: 3 },
    { label: "17", full: "Dec 17", h1: 0, h2: 0, h3: 0, h4: 0, dry: 1, avg: null },
    { label: "18", full: "Dec 18", h1: 1, h2: 0, h3: 0, h4: 0, dry: 0, avg: 1 },
    { label: "19", full: "Dec 19", h1: 0, h2: 1, h3: 1, h4: 0, dry: 0, avg: 2 },
    { label: "20", full: "Dec 20", h1: 0, h2: 0, h3: 0, h4: 0, dry: 1, avg: null },
    { label: "21", full: "Dec 21", h1: 0, h2: 0, h3: 1, h4: 0, dry: 0, avg: 3 },
    { label: "22", full: "Dec 22", h1: 0, h2: 1, h3: 0, h4: 0, dry: 0, avg: 2 },
    { label: "23", full: "Dec 23", h1: 0, h2: 0, h3: 0, h4: 0, dry: 1, avg: null },
    { label: "24", full: "Dec 24", h1: 0, h2: 0, h3: 1, h4: 0, dry: 0, avg: 3 },
    { label: "25", full: "Dec 25", h1: 0, h2: 0, h3: 0, h4: 0, dry: 1, avg: null },
    { label: "26", full: "Dec 26", h1: 0, h2: 0, h3: 0, h4: 1, dry: 0, avg: 4 },
    { label: "27", full: "Dec 27", h1: 0, h2: 0, h3: 0, h4: 0, dry: 1, avg: null },
    { label: "28", full: "Dec 28", h1: 0, h2: 0, h3: 0, h4: 1, dry: 0, avg: 4 },
  ],
};

const PERIOD_LABELS: [PeriodKey, string][] = [
  ["14d", "14 days"],
  ["12w", "12 weeks"],
  ["12m", "12 months"],
];

interface TimeSeriesDef {
  id: "morning" | "afternoon" | "evening" | "night";
  label: string;
  color: string;
  textColor: string;
  values: number[];
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const WEEKDAY_FULL = [
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
  "Sundays",
] as const;

const TIME_SERIES: TimeSeriesDef[] = [
  { id: "morning", label: "Morning", color: "#38bdf8", textColor: "#38bdf8", values: [1, 3, 1, 1, 1, 0, 3] },
  { id: "afternoon", label: "Afternoon", color: "#fbbf24", textColor: "#fbbf24", values: [10, 6, 3, 0, 4, 0, 4] },
  { id: "evening", label: "Evening", color: "#a78bfa", textColor: "#c4b5fd", values: [5, 1, 0, 3, 3, 3, 4] },
  { id: "night", label: "Night", color: "#fb7185", textColor: "#fb7185", values: [0, 2, 1, 5, 0, 0, 1] },
];

/** Monotone cubic curve (similar to Recharts type="monotone") that never overshoots below zero. */
function monotonePath(pts: Array<{ x: number; y: number }>, yFloor: number): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  const n = pts.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    dy.push(pts[i + 1].y - pts[i].y);
    m.push(dy[i] / (dx[i] || 1));
  }
  const tangents = new Array<number>(n).fill(0);
  tangents[0] = m[0];
  tangents[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (m[i - 1] + m[i]) / 2;
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        tangents[i] = t * a * m[i];
        tangents[i + 1] = t * b * m[i];
      }
    }
  }
  const clampY = (y: number) => Math.min(yFloor, y);
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const c1x = pts[i].x + h;
    const c1y = clampY(pts[i].y + tangents[i] * h);
    const c2x = pts[i + 1].x - h;
    const c2y = clampY(pts[i + 1].y - tangents[i + 1] * h);
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function ProgressionShowcaseCard() {
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const inView = useInView(cardRef, { once: true, amount: 0.25 });

  const [period, setPeriod] = useState<PeriodKey>("12m");
  const [replayKey, setReplayKey] = useState(0);
  const [activeIdx, setActiveIdx] = useState(11);
  const [paused, setPaused] = useState(false);

  const data = PROGRESSION_DATA[period];

  const stats = useMemo(() => {
    const totalEp = data.reduce((s, d) => s + d.h1 + d.h2 + d.h3 + d.h4, 0);
    const totalDry = data.reduce((s, d) => s + d.dry, 0);
    let peak = data[0];
    for (const d of data) {
      const c = d.h1 + d.h2 + d.h3 + d.h4;
      if (c > peak.h1 + peak.h2 + peak.h3 + peak.h4) peak = d;
    }
    const peakCount = peak.h1 + peak.h2 + peak.h3 + peak.h4;
    const maxStack = Math.max(
      4,
      ...data.map((d) => Math.max(d.h1 + d.h2 + d.h3 + d.h4, d.dry)),
    );
    return { totalEp, totalDry, peak, peakCount, maxStack };
  }, [data]);

  // Gently cycle spotlight through active points after the bars rise together
  useEffect(() => {
    if (!inView || paused || reduced) return;
    const interesting = data
      .map((d, i) => ({ i, active: d.h1 + d.h2 + d.h3 + d.h4 > 0 }))
      .filter((x) => x.active)
      .map((x) => x.i);
    if (interesting.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => {
        const pos = interesting.indexOf(prev);
        return interesting[(pos + 1) % interesting.length];
      });
    }, 3600);
    return () => window.clearInterval(timer);
  }, [data, inView, paused, reduced]);

  const handlePeriodChange = (p: PeriodKey) => {
    setPeriod(p);
    setReplayKey((k) => k + 1);
    const list = PROGRESSION_DATA[p];
    const lastActive = [...list].map((d, i) => ({ d, i })).reverse().find((x) => x.d.avg !== null)?.i ?? list.length - 1;
    setActiveIdx(lastActive);
  };

  // Chart geometry
  const W = 420;
  const H = 228;
  const padL = 34;
  const padR = 30;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baseY = padT + plotH;
  const slotW = plotW / data.length;
  const epBarW = Math.min(18, Math.max(7, slotW * 0.44));
  const dryBarW = Math.min(11, Math.max(5, slotW * 0.24));
  const yScaleMax = Math.ceil(stats.maxStack / 4) * 4;
  const yForCount = (v: number) => baseY - (v / yScaleMax) * plotH;
  const yForSev = (s: number) => baseY - ((s - 0.5) / 3.85) * plotH;

  const sevPoints = data
    .map((d, i) =>
      d.avg == null ? null : { i, x: padL + slotW * i + slotW * 0.42, y: yForSev(d.avg), avg: d.avg },
    )
    .filter((p): p is { i: number; x: number; y: number; avg: number } => p !== null);

  const sevLinePath = useMemo(() => monotonePath(sevPoints, baseY), [sevPoints, baseY]);
  const activePoint = data[Math.min(activeIdx, data.length - 1)];
  const activeEpCount = activePoint.h1 + activePoint.h2 + activePoint.h3 + activePoint.h4;
  const activeCenterX = padL + slotW * Math.min(activeIdx, data.length - 1) + slotW * 0.42;
  const countTicks = [0, Math.round(yScaleMax * 0.33), Math.round(yScaleMax * 0.66), yScaleMax];

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="flex flex-col rounded-[28px] border border-white/12 bg-[#0c0818] p-5 sm:p-6 text-slate-100 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/[0.04]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3
            className="text-[24px] sm:text-[26px] font-bold tracking-tight text-white leading-tight"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            Your progression
          </h3>
          <p className="mt-1 text-[13px] leading-snug text-slate-400">
            Tap any bar for episode counts, or a purple dot for average severity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReplayKey((k) => k + 1)}
          aria-label="Replay bar animation"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-teal-300 hover:bg-white/[0.12] transition-colors"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Period selector */}
      <div className="mt-4 flex rounded-2xl border border-white/10 bg-white/[0.05] p-1 gap-1">
        {PERIOD_LABELS.map(([key, label]) => {
          const isActive = period === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handlePeriodChange(key)}
              className={`flex-1 rounded-xl py-2 text-[13px] font-semibold transition-all ${
                isActive
                  ? "bg-[#0f766e] text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Animated Chart SVG */}
      <div className="mt-4 w-full" key={replayKey}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none overflow-visible"
          role="img"
          aria-label={`Stacked episode progression chart over ${period}`}
        >
          {/* Soft horizontal guides */}
          {countTicks.map((t) => (
            <g key={t}>
              <line
                x1={padL}
                x2={W - padR}
                y1={yForCount(t)}
                y2={yForCount(t)}
                stroke={t === 0 ? "#475569" : "#334155"}
                strokeWidth={t === 0 ? 1 : 0.7}
                strokeDasharray={t === 0 ? undefined : "3 4"}
                opacity={t === 0 ? 0.85 : 0.55}
              />
              <text
                x={padL - 7}
                y={yForCount(t) + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#94a3b8"
              >
                {t}
              </text>
            </g>
          ))}

          {/* Right severity axis labels */}
          {[1, 2, 3, 4].map((s) => (
            <text
              key={s}
              x={W - padR + 8}
              y={yForSev(s) + 3.5}
              textAnchor="start"
              fontSize="10"
              fontWeight="600"
              fill={SEVERITY_COLOR}
            >
              {s}
            </text>
          ))}

          {/* Axis micro captions */}
          <text
            x={9}
            y={padT + plotH / 2}
            fontSize="9.5"
            fill="#94a3b8"
            textAnchor="middle"
            transform={`rotate(-90 9 ${padT + plotH / 2})`}
          >
            Count
          </text>
          <text
            x={W - 6}
            y={padT + plotH / 2}
            fontSize="9.5"
            fill={SEVERITY_COLOR}
            textAnchor="middle"
            transform={`rotate(90 ${W - 6} ${padT + plotH / 2})`}
          >
            Severity
          </text>

          {/* Subtle vertical spotlight guide */}
          {inView && (
            <motion.line
              x1={activeCenterX}
              x2={activeCenterX}
              y1={padT}
              y2={baseY}
              stroke={SEVERITY_COLOR}
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity={0.35}
              initial={false}
              animate={{ x1: activeCenterX, x2: activeCenterX }}
              transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
            />
          )}

          {/* Stacked episode bars + dry day bars, rising steadily one by one */}
          {data.map((d, i) => {
            const xCenter = padL + slotW * i + slotW * 0.42;
            const epX = xCenter - epBarW / 2;
            const dryX = xCenter + epBarW / 2 + 2;
            const segments = [
              { val: d.h1, color: GRADE_COLOR[0] },
              { val: d.h2, color: GRADE_COLOR[1] },
              { val: d.h3, color: GRADE_COLOR[2] },
              { val: d.h4, color: GRADE_COLOR[3] },
            ].filter((s) => s.val > 0);
            const isSelected = i === activeIdx;
            const barDelay = reduced ? 0 : i * 0.075;

            let runningVal = 0;
            return (
              <g
                key={d.label}
                className="cursor-pointer"
                onClick={() => {
                  setPaused(true);
                  setActiveIdx(i);
                }}
              >
                {/* Invisible hit column for easy mobile tapping */}
                <rect
                  x={padL + slotW * i}
                  y={padT}
                  width={slotW}
                  height={plotH + 26}
                  fill="transparent"
                />

                {/* Stacked HDSS episode bar group animated upward from baseline */}
                <motion.g
                  style={{ transformBox: "view-box", transformOrigin: `${xCenter}px ${baseY}px` }}
                  initial={reduced ? { scaleY: 1, opacity: 1 } : { scaleY: 0, opacity: 0.25 }}
                  animate={inView ? { scaleY: 1, opacity: isSelected ? 1 : 0.9 } : { scaleY: 0, opacity: 0.25 }}
                  transition={{
                    duration: reduced ? 0 : 0.65,
                    delay: barDelay,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {segments.map((seg, si) => {
                    const yTop = yForCount(runningVal + seg.val);
                    const yBot = yForCount(runningVal);
                    const segH = Math.max(2, yBot - yTop);
                    const isTop = si === segments.length - 1;
                    runningVal += seg.val;
                    return (
                      <rect
                        key={si}
                        x={epX}
                        y={yTop}
                        width={epBarW}
                        height={segH}
                        rx={isTop ? Math.min(4, epBarW / 2) : 0}
                        fill={seg.color}
                      />
                    );
                  })}
                </motion.g>

                {/* Dry day bar (emerald) */}
                {d.dry > 0 && (
                  <motion.rect
                    x={Math.min(W - padR - dryBarW, dryX)}
                    y={yForCount(d.dry)}
                    width={dryBarW}
                    height={Math.max(4, baseY - yForCount(d.dry))}
                    rx={dryBarW / 2}
                    fill={DRY_COLOR}
                    style={{ transformBox: "view-box", transformOrigin: `${dryX + dryBarW / 2}px ${baseY}px` }}
                    initial={reduced ? { scaleY: 1, opacity: 1 } : { scaleY: 0, opacity: 0.2 }}
                    animate={inView ? { scaleY: 1, opacity: 1 } : { scaleY: 0, opacity: 0.2 }}
                    transition={{
                      duration: reduced ? 0 : 0.6,
                      delay: barDelay + 0.14,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                )}

                {/* X-axis tick label */}
                <text
                  x={xCenter}
                  y={baseY + 18}
                  textAnchor="middle"
                  fontSize={period === "14d" ? "9.2" : "10"}
                  fontWeight={isSelected ? "700" : "500"}
                  fill={isSelected ? "#ffffff" : "#94a3b8"}
                >
                  {d.label}
                </text>
              </g>
            );
          })}

          {/* Average severity line drawing steadily across after bars rise */}
          <motion.path
            d={sevLinePath}
            fill="none"
            stroke={SEVERITY_COLOR}
            strokeWidth="2.4"
            strokeLinecap="round"
            initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
            animate={inView ? { pathLength: 1 } : { pathLength: 0 }}
            transition={{
              duration: reduced ? 0 : 1.05,
              delay: reduced ? 0 : 0.72,
              ease: [0.25, 1, 0.5, 1],
            }}
          />

          {/* Severity dots popping into place along the line */}
          {sevPoints.map((pt, idx) => {
            const isSelected = pt.i === activeIdx;
            return (
              <g
                key={pt.i}
                className="cursor-pointer"
                onClick={() => {
                  setPaused(true);
                  setActiveIdx(pt.i);
                }}
              >
                {isSelected && (
                  <motion.circle
                    cx={pt.x}
                    cy={pt.y}
                    r={10}
                    fill={SEVERITY_COLOR}
                    initial={{ scale: 0.6, opacity: 0.3 }}
                    animate={{ scale: [0.95, 1.3, 0.95], opacity: [0.28, 0.08, 0.28] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                  />
                )}
                <motion.circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 5.6 : 3.8}
                  fill={isSelected ? SEVERITY_COLOR : "#0c0818"}
                  stroke={SEVERITY_COLOR}
                  strokeWidth={isSelected ? 2.5 : 2}
                  initial={reduced ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
                  animate={inView ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 22,
                    delay: reduced ? 0 : 0.8 + idx * 0.06,
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Non-overlapping live reading card cleanly BELOW the chart */}
      <div className="mt-3 rounded-2xl border border-violet-400/20 bg-violet-950/35 px-4 py-3.5 min-h-[104px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${period}-${activePoint.label}`}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-violet-300">
                  Average severity reading
                </p>
                <p className="text-[17px] font-bold text-white" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
                  {activePoint.full}
                </p>
              </div>
              {activePoint.avg ? (
                <span
                  className="inline-flex items-center rounded-full px-3 py-1 text-[11.5px] font-bold"
                  style={{
                    background: GRADE_COLOR[activePoint.avg - 1],
                    color: GRADE_INK[activePoint.avg - 1],
                  }}
                >
                  HDSS {activePoint.avg} · {GRADE_NAME[activePoint.avg - 1]}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-emerald-600 px-3 py-1 text-[11.5px] font-bold text-white">
                  {activePoint.dry > 0 ? "Dry day logged" : "No episodes"}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[12.5px] leading-snug text-slate-300">
              {activePoint.avg
                ? `${HDSS_SHORT[activePoint.avg - 1]} Across ${plural(activeEpCount, "episode")}${activePoint.dry ? ` and ${plural(activePoint.dry, "dry day")}` : ""} in this period.`
                : activePoint.dry > 0
                  ? `${plural(activePoint.dry, "dry day")} recorded with zero flare-up episodes.`
                  : "No episodes logged during this period."}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Compact legend pills */}
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
        {GRADE_NAME.map((label, i) => (
          <div
            key={label}
            className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-slate-300"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: GRADE_COLOR[i] }} />
            <span className="truncate font-semibold text-white">HDSS {i + 1}</span>
          </div>
        ))}
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-slate-300">
          <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: DRY_COLOR }} />
          <span className="truncate">Dry days</span>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-violet-200">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-violet-400" />
          <span className="truncate">Avg severity</span>
        </div>
      </div>

      {/* Mini clinical summary strip */}
      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-[12px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-teal-300">
          <Sparkles className="h-3.5 w-3.5" />
          Peak: {stats.peak.full}
        </span>
        <span className="text-slate-300 tabular-nums">
          {stats.totalEp} episodes · {stats.totalDry} dry days
        </span>
      </div>
    </div>
  );
}

function WhenItHappenedShowcaseCard() {
  const reduced = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const inView = useInView(cardRef, { once: true, amount: 0.25 });

  const [selectedDay, setSelectedDay] = useState(6); // Start on Sundays to mirror the user's screenshot cleanly
  const [focusSeries, setFocusSeries] = useState<TimeSeriesDef["id"] | null>(null);
  const [paused, setPaused] = useState(false);

  // Cycle spotlight gently across weekdays without covering any wave
  useEffect(() => {
    if (!inView || paused || reduced) return;
    const timer = window.setInterval(() => {
      setSelectedDay((d) => (d + 1) % 7);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [inView, paused, reduced]);

  // Chart geometry
  const W = 420;
  const H = 228;
  const padL = 32;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baseY = padT + plotH;
  const maxVal = 12;

  const xForDay = (i: number) => padL + (plotW / (WEEKDAYS.length - 1)) * i;
  const yForVal = (v: number) => baseY - (v / maxVal) * plotH;

  const paths = useMemo(() => {
    const xPos = (i: number) => padL + (plotW / (WEEKDAYS.length - 1)) * i;
    const yPos = (v: number) => baseY - (v / maxVal) * plotH;
    return TIME_SERIES.map((s) => {
      const pts = s.values.map((v, i) => ({ x: xPos(i), y: yPos(v), v }));
      const line = monotonePath(pts, baseY);
      const area = `${line} L ${pts[pts.length - 1].x.toFixed(2)} ${baseY.toFixed(2)} L ${pts[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`;
      return { ...s, pts, line, area };
    });
  }, [baseY, maxVal, padL, plotH, plotW]);

  const dayTotals = WEEKDAYS.map((_, di) =>
    TIME_SERIES.reduce((sum, s) => sum + s.values[di], 0),
  );
  const busiestIdx = dayTotals.indexOf(Math.max(...dayTotals));
  const slotTotals = TIME_SERIES.map((s) => ({
    label: s.label,
    total: s.values.reduce((a, b) => a + b, 0),
    color: s.color,
  }));
  const topSlot = slotTotals.reduce((a, b) => (b.total > a.total ? b : a));

  const guideX = xForDay(selectedDay);

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="flex flex-col rounded-[28px] border border-white/12 bg-[#0c0818] p-5 sm:p-6 text-slate-100 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/[0.04]"
    >
      {/* Header */}
      <div>
        <h3
          className="text-[24px] sm:text-[26px] font-bold tracking-tight text-white leading-tight"
          style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
        >
          When it happened
        </h3>
        <p className="mt-1 text-[13px] leading-snug text-slate-400">
          All-time pattern · 65 timed episodes, grouped by weekday and time of day.
        </p>
      </div>

      {/* Interactive animated wavy area chart — zero popup clutter on the waves! */}
      <div className="mt-5 w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none overflow-visible"
          role="img"
          aria-label="Smooth wavy chart showing episodes by weekday and time of day"
        >
          <defs>
            {paths.map((s) => (
              <linearGradient key={s.id} id={`wave-grad-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.38" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
              </linearGradient>
            ))}
            {/* Smooth horizontal clip-path reveal mirroring the live app's wave draw-in */}
            <clipPath id="wave-reveal-clip">
              <motion.rect
                x={padL - 4}
                y={0}
                height={H}
                initial={reduced ? { width: plotW + 16 } : { width: 0 }}
                animate={inView ? { width: plotW + 16 } : { width: 0 }}
                transition={{ duration: reduced ? 0 : 1.45, ease: [0.22, 1, 0.36, 1] }}
              />
            </clipPath>
          </defs>

          {/* Clean grid ticks */}
          {[0, 3, 6, 9, 12].map((t) => (
            <g key={t}>
              <line
                x1={padL}
                x2={W - padR}
                y1={yForVal(t)}
                y2={yForVal(t)}
                stroke={t === 0 ? "#475569" : "#334155"}
                strokeWidth={t === 0 ? 1 : 0.7}
                strokeDasharray={t === 0 ? undefined : "3 4"}
                opacity={t === 0 ? 0.85 : 0.55}
              />
              <text
                x={padL - 8}
                y={yForVal(t) + 3.5}
                textAnchor="end"
                fontSize="10.5"
                fill="#94a3b8"
              >
                {t}
              </text>
            </g>
          ))}

          {/* Left Y-axis spine */}
          <line x1={padL} x2={padL} y1={padT} y2={baseY} stroke="#475569" strokeWidth="1" opacity="0.75" />

          {/* Clean vertical active-day guide line behind dots */}
          <motion.line
            x1={guideX}
            x2={guideX}
            y1={padT}
            y2={baseY}
            stroke="#2dd4bf"
            strokeWidth="1.25"
            strokeDasharray="3 3"
            opacity={0.55}
            initial={false}
            animate={{ x1: guideX, x2: guideX }}
            transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
          />

          {/* Smooth clipped waves drawing in left-to-right */}
          <g clipPath="url(#wave-reveal-clip)">
            {paths.map((s) => {
              const dimmed = focusSeries && focusSeries !== s.id;
              return (
                <g
                  key={s.id}
                  style={{
                    opacity: dimmed ? 0.14 : 1,
                    transition: "opacity 0.25s ease",
                  }}
                >
                  <path d={s.area} fill={`url(#wave-grad-${s.id})`} />
                  <path
                    d={s.line}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={focusSeries === s.id ? 3.2 : 2.5}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </g>

          {/* Active weekday glowing point markers — crisp, never obstructing the curves */}
          {paths.map((s) => {
            const pt = s.pts[selectedDay];
            const dimmed = focusSeries && focusSeries !== s.id;
            return (
              <motion.circle
                key={`${s.id}-dot`}
                cx={pt.x}
                cy={pt.y}
                r={focusSeries === s.id ? 5.5 : 4.2}
                fill={s.color}
                stroke="#0c0818"
                strokeWidth="2"
                initial={false}
                animate={{
                  cx: pt.x,
                  cy: pt.y,
                  opacity: inView ? (dimmed ? 0.2 : 1) : 0,
                  scale: inView ? 1 : 0,
                }}
                transition={{ duration: reduced ? 0 : 0.32, ease: "easeOut" }}
              />
            );
          })}

          {/* Weekday hit zones + labels */}
          {WEEKDAYS.map((day, i) => {
            const x = xForDay(i);
            const active = i === selectedDay;
            return (
              <g
                key={day}
                className="cursor-pointer"
                onClick={() => {
                  setPaused(true);
                  setSelectedDay(i);
                }}
              >
                <rect
                  x={x - plotW / 14}
                  y={padT}
                  width={plotW / 7}
                  height={plotH + 30}
                  fill="transparent"
                />
                <text
                  x={x}
                  y={baseY + 20}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={active ? "700" : "500"}
                  fill={active ? "#ffffff" : "#94a3b8"}
                >
                  {day}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Non-overlapping weekday reading card cleanly BELOW the waves! */}
      <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={selectedDay}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13.5px] font-bold text-white">
                {WEEKDAY_FULL[selectedDay]}{" "}
                <span className="font-normal text-slate-400">· all your logs</span>
              </p>
              <span className="rounded-full border border-teal-400/25 bg-teal-500/15 px-2.5 py-0.5 text-[11px] font-bold text-teal-300 tabular-nums">
                {plural(dayTotals[selectedDay], "episode")}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {TIME_SERIES.map((s) => {
                const v = s.values[selectedDay];
                return (
                  <div
                    key={s.id}
                    className="rounded-xl bg-white/[0.05] px-2.5 py-1.5 text-center border border-white/10"
                  >
                    <p className="text-[10.5px] font-semibold" style={{ color: s.textColor }}>
                      {s.label}
                    </p>
                    <p className="text-[14px] font-bold text-white tabular-nums leading-tight">
                      {v}
                    </p>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Interactive legend toggles (tap to spotlight a single wave) */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {TIME_SERIES.map((s) => {
          const isFocused = focusSeries === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setFocusSeries((curr) => (curr === s.id ? null : s.id))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-all ${
                isFocused
                  ? "border-white/40 bg-white text-slate-950 shadow-sm"
                  : "border-white/12 bg-white/[0.05] text-slate-200 hover:border-white/25 hover:bg-white/[0.09]"
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Highlights row */}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-center">
          <p className="inline-flex items-center gap-1 text-[10.5px] font-bold text-violet-300">
            <CalendarDays className="h-3 w-3" />
            Busiest day
          </p>
          <p className="mt-0.5 text-[15px] font-bold text-white">
            {WEEKDAY_FULL[busiestIdx].replace(/s$/, "")}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {dayTotals[busiestIdx]} episodes
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-center">
          <p className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-300">
            <Clock className="h-3 w-3" />
            Most common time
          </p>
          <p className="mt-0.5 text-[15px] font-bold text-white">{topSlot.label}</p>
          <p className="text-[11px] text-slate-400 tabular-nums">{topSlot.total} episodes</p>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsShowcase() {
  const yearData = PROGRESSION_DATA["12m"];
  const totalEp = yearData.reduce((s, d) => s + d.h1 + d.h2 + d.h3 + d.h4, 0);
  const totalDry = yearData.reduce((s, d) => s + d.dry, 0);
  const timedTotal = TIME_SERIES.reduce(
    (s, series) => s + series.values.reduce((a, b) => a + b, 0),
    0,
  );

  return (
    <div className="w-full max-w-[1280px] mx-auto">
      {/* Top centered headline + stats + CTA */}
      <div className="flex flex-col items-center text-center mb-10">
        <h2
          className="text-[36px] sm:text-[48px] lg:text-[54px] font-bold italic tracking-tight leading-[1.08] bg-gradient-to-r from-violet-200 via-fuchsia-200 to-purple-300 bg-clip-text text-transparent"
          style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
        >
          Live Clinical Analytics
        </h2>
        <p
          className="mt-3 max-w-2xl text-[21px] sm:text-[26px] lg:text-[30px] font-semibold tracking-tight text-white leading-[1.24]"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        >
          Patterns that were invisible become crystal clear.
        </p>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-violet-100/70">
          Explore interactive previews of your progression and time-of-day waves. Tap any
          month, weekday, or legend pill, just like inside HidroAlly.
        </p>

        <div className="mt-6 flex flex-col items-center gap-5 w-full">
          <div className="grid grid-cols-3 divide-x divide-white/10 w-full max-w-[420px] rounded-2xl border border-white/10 bg-white/[0.04] py-3.5 backdrop-blur-md">
            <div className="px-2 sm:px-4 text-center">
              <p className="text-[20px] sm:text-[24px] font-extrabold leading-none text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-fuchsia-400 tabular-nums">
                {totalEp}
              </p>
              <p className="mt-1.5 text-[10px] sm:text-[11px] leading-tight text-violet-100/65">
                Episodes ({timedTotal} timed)
              </p>
            </div>
            <div className="px-2 sm:px-4 text-center">
              <p className="text-[20px] sm:text-[24px] font-extrabold leading-none text-emerald-400 tabular-nums">
                {totalDry}
              </p>
              <p className="mt-1.5 text-[10px] sm:text-[11px] leading-tight text-violet-100/65">
                Dry days
              </p>
            </div>
            <div className="px-2 sm:px-4 text-center">
              <p className="text-[20px] sm:text-[24px] font-extrabold leading-none text-white tabular-nums whitespace-nowrap">
                HDSS 3
              </p>
              <p className="mt-1.5 text-[10px] sm:text-[11px] leading-tight text-violet-100/65">
                Typical
              </p>
            </div>
          </div>

          <a
            href="/register"
            className="btn-primary-lg"
            style={{
              fontSize: 15,
              padding: "14px 36px",
              width: "auto",
              minWidth: 220,
              maxWidth: 264,
              whiteSpace: "nowrap",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            Start tracking
          </a>
        </div>
      </div>

      {/* Dual real-app animated charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <ProgressionShowcaseCard />
        <WhenItHappenedShowcaseCard />
      </div>
    </div>
  );
}

export default AnalyticsShowcase;
