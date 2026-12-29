/**
 * Dashboard.tsx  (src/pages/Dashboard.tsx)  The ANALYTICS page, "Lagoon" v2.
 * Same shared calculation as Insights (buildInsightsViewModel). HDSS is always a
 * whole grade. Areas are shown exactly as the patient logged them (no grouping).
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, BookOpen, ChevronLeft, ChevronRight, PlusCircle, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import AppLayout from "@/components/layout/AppLayout";
import { useEpisodes } from "@/hooks/useEpisodes";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { useEngagement } from "@/hooks/useEngagement";
import { buildInsightsViewModel } from "@/features/insights/insightsAnalytics";
import { hdssRound } from "@/features/insights/insightEngine";
import {
  buildBuckets, buildCalendarSpreads, describeRow, summaryItems, timeGrid, timeHighlights, TIME_ROWS, GRADE_COLOR, GRADE_NAME, DRY_COLOR,
  type Bucket, type CalCell, type CalendarSpread, type Period,
} from "@/features/insights/analyticsSeries";
import { Bar, Line, Rectangle, ComposedChart, AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Sector, RadarChart, PolarAngleAxis, PolarRadiusAxis, Radar } from "recharts";
import { buildSamplePreviewEpisodes, selectEpisodeRows } from "@/features/insights/samplePreviewData";

const DISPLAY = "'Fraunces', Georgia, serif";
const BODY = "'DM Sans', system-ui, sans-serif";
const INK = "var(--care-lagoon-ink)", MUTED = "var(--care-lagoon-muted)";
const PIE = ["var(--care-rose-600)", "var(--care-violet-600)", "var(--care-teal-600)", "var(--care-lightBlue-600)", "var(--care-pink-600)", "var(--care-orange-600)", "var(--care-lime-700)", "var(--care-blueGray-500)"];
const TONE: Record<string, string> = { teal: "var(--care-teal-700)", violet: "var(--care-violet-600)", pink: "var(--care-pink-600)", green: "var(--care-green-700)", amber: "var(--care-amber-700)" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const PAGE_BG = "var(--care-page-analytics)";
const pct = (x: number) => `${Math.round(x * 100)}%`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const gradeInk = (g: number) => (g <= 2 ? INK : "var(--care-paper)");
const declaredFrom = (d?: string | null) => (/primary/i.test(d || "") ? "primary" : /secondary/i.test(d || "") ? "secondary" : "unsure") as "primary" | "secondary" | "unsure";

function Panel({ children, className = "", style = {}, entrance = "rise" }: { children: React.ReactNode; className?: string; style?: React.CSSProperties; entrance?: "rise" | "left" | "right" | "drop" | "center" }) {
  const reduced = useReducedMotion();
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        obs.disconnect();
      }
    }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section
      ref={ref}
      className={`rounded-[22px] backdrop-blur-md shadow-[var(--care-tone-35)] p-5 sm:p-6 transition-all duration-700 ease-out ${className}`}
      style={{
        ...style,
        opacity: isVisible || reduced ? 1 : 0,
        transform: isVisible || reduced ? "none" : ({ left: "translateX(-36px)", right: "translateX(36px)", drop: "translateY(-36px)", center: "scale(0.94)", rise: "translateY(36px)" })[entrance],
      }}
    >
      {children}
    </section>
  );
}

/** True once the element has scrolled into view; stays true afterwards. */
function useSeen<T extends Element>(threshold: number) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setSeen(true); obs.disconnect(); }
    }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return [ref, seen] as const;
}

/** Counts up to the real value for show; the last frame is always the exact value. */
function useCountUp(value: number, active: boolean, instant: boolean) {
  const [shown, setShown] = useState(instant ? value : 0);
  useEffect(() => {
    if (instant) { setShown(value); return; }
    if (!active) return;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setShown(t === 1 ? value : Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, active, instant]);
  return shown;
}

function OverviewTile({ label, value, text, format = String, sub, from, delay }: { label: string; value?: number | null; text?: string; format?: (n: number) => string; sub: string; from: { x?: number; y?: number }; delay: number }) {
  const reduced = useReducedMotion();
  const [seen, setSeen] = useState(false);
  const shown = useCountUp(value ?? 0, seen, Boolean(reduced));
  return (
    <motion.div
      data-testid="overview-tile"
      className="analytics-overview-tile rounded-2xl p-3 text-center grid grid-rows-[auto_1fr_auto] gap-1.5 items-center"
      style={{ background: "var(--care-tone-66)", border: "1px solid var(--care-tone-67)" }}
      initial={reduced ? false : { opacity: 0, ...from }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      onViewportEnter={() => setSeen(true)}
      transition={{ duration: 0.65, ease: "easeOut", delay }}
    >
      <p className="analytics-overview-label text-[11px] uppercase tracking-normal font-bold leading-4">{label}</p>
      <p className={`analytics-overview-value font-bold leading-tight ${text != null || label === "Typical Severity" ? "analytics-overview-value-text" : "analytics-overview-value-number"}`}>{text ?? (value == null ? "—" : format(shown))}</p>
      <p className="analytics-overview-label text-[11px] font-medium leading-4 whitespace-normal">{sub}</p>
    </motion.div>
  );
}

/** Slides a small item into place once as it scrolls into view; it always ends untransformed. */
function Enter({ as = "div", from, delay = 0, className, children }: { as?: "div" | "span" | "li"; from: { x?: number; y?: number; scale?: number }; delay?: number; className?: string; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const Tag: any = motion[as];
  return (
    <Tag
      data-enter=""
      className={className}
      initial={reduced ? false : { opacity: 0, ...from }}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, ease: "easeOut", delay }}
    >
      {children}
    </Tag>
  );
}
const LEGEND_FROM = [{ x: -24 }, { x: 24 }, { y: 20 }, { y: -20 }];
const CARD_FROM = [{ x: -28 }, { x: 28 }, { y: 22 }, { y: -22 }];

/** A bar segment that grows from the chart baseline, so stacked segments rise as one column. */
const RisingBar = (props: any) => {
  const base = props.background ? props.background.y + props.background.height : props.y + props.height;
  return <Rectangle {...props} className="bar-rise-rect" style={{ ...props.style, transformOrigin: `0px ${base}px`, animationDelay: `${(props.index ?? 0) * 70}ms` }} />;
};

const Title = ({ children, sub }: { children: React.ReactNode; sub?: string }) => (
  <div className="mb-4 text-center">
    <h3 className="text-xl font-semibold leading-snug" style={{ fontFamily: DISPLAY, color: INK }}>{children}</h3>
    {sub && <p className="text-sm mt-0.5" style={{ color: MUTED }}>{sub}</p>}
  </div>
);
const Tile = ({ bg, fg, label, value, sub }: { bg: string; fg: string; label: string; value: string; sub?: string }) => (
  <div className="rounded-[24px] p-4 shadow-md min-h-[112px] flex flex-col" style={{ background: bg, color: fg }}>
    <p className="text-xs font-semibold opacity-90">{label}</p>
    <p className="text-4xl font-semibold leading-none mt-1" style={{ fontFamily: DISPLAY }}>{value}</p>
    {sub && <p className="text-sm mt-auto pt-2 opacity-95 leading-snug">{sub}</p>}
  </div>
);

function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-5" style={{ background: "var(--care-tone-49)" }} onClick={onClose}>
      <div className="w-full max-w-sm max-h-[80vh] overflow-y-auto rounded-[28px] bg-[var(--care-paper)] p-5 shadow-2xl" style={{ fontFamily: BODY, color: INK }} onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-2">
          <h4 className="text-xl font-semibold leading-snug" style={{ fontFamily: DISPLAY }}>{title}</h4>
          <Button variant="care" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full bg-[var(--care-teal-50)] shrink-0"><X className="h-4 w-4" /></Button>
        </div>
        <div className="text-[15px] leading-relaxed space-y-2.5">{children}</div>
        <Button variant="care" onClick={onClose} className="mt-4 w-full py-3 rounded-2xl text-[color:var(--care-paper)] font-semibold" style={{ background: "var(--care-teal-700)" }}>Got it</Button>
      </div>
    </div>
  );
}

/** One logged entry, organised: time + grade, then Affected areas, then Triggers as separate chips. */
function EntryCard({ row }: { row: any }) {
  const d = describeRow(row);
  return (
    <li className="rounded-2xl border border-[var(--care-teal-100)] bg-[var(--care-paper)] p-3.5 space-y-2.5 list-none">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[15px]">{d.when}</span>
        {d.dry
          ? <span className="text-xs font-semibold px-2.5 py-1 rounded-full text-[color:var(--care-paper)]" style={{ background: DRY_COLOR }}>Dry day</span>
          : <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ background: GRADE_COLOR[d.grade - 1], color: gradeInk(d.grade) }}>HDSS {d.grade}</span>}
      </div>
      {!d.dry && d.areas.length > 0 && (
        <div><p className="text-xs font-semibold" style={{ color: TONE.teal }}>Affected areas</p>
          <div className="flex flex-wrap gap-1.5 mt-1">{d.areas.map(a => <span key={a} className="text-[13px] px-2.5 py-1 rounded-full bg-[var(--care-teal-50)] font-medium" style={{ color: "var(--care-teal-800)" }}>{a}</span>)}</div></div>)}
      {!d.dry && d.triggers.length > 0 && (
        <div><p className="text-xs font-semibold" style={{ color: TONE.violet }}>Triggers</p>
          <div className="flex flex-wrap gap-1.5 mt-1">{d.triggers.map(t => <span key={t} className="text-[13px] px-2.5 py-1 rounded-full bg-[var(--care-violet-50)] font-medium" style={{ color: "var(--care-violet-800)" }}>{t}</span>)}</div></div>)}
    </li>
  );
}

const HDSS_SHORT_MEANING: Record<number, string> = {
  1: "Noticeable, never interferes with daily activities",
  2: "Tolerable, sometimes interferes with daily activities",
  3: "Barely tolerable, frequently interferes with daily activities",
  4: "Intolerable, always interferes with daily activities",
};

function ChartTooltip({ active, payload, target }: { active?: boolean; payload?: any[]; target: "bars" | "severity" }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  if (target === "severity") {
    const avg = row["Avg Severity"];
    if (avg == null) return null;
    return (
      <div className="rounded-2xl bg-[var(--care-paper)] border border-[var(--care-purple-200)] shadow-xl px-3.5 py-2.5 text-xs" style={{ color: INK }}>
        <p className="font-semibold text-[color:var(--care-purple-900)] mb-1">{cap(row.full || row.name)}</p>
        <div className="flex items-center gap-2 font-semibold text-[color:var(--care-purple-700)]">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--care-purple-600)] shrink-0" />
          <span>Average Severity: HDSS {avg}</span>
        </div>
        <p className="text-[11px] text-[color:var(--care-purple-600)] mt-0.5">{GRADE_NAME[avg - 1]}</p>
      </div>
    );
  }

  const barItems = payload.filter((p) => p.dataKey !== "Avg Severity" && Number(p.value) > 0);
  return (
    <div className="rounded-2xl bg-[var(--care-paper)] border border-[var(--care-teal-100)] shadow-xl px-3.5 py-2.5 text-xs" style={{ color: INK }}>
      <p className="font-semibold mb-1">{cap(row.full || row.name)}</p>
      {barItems.length > 0 ? (
        <div className="space-y-1">
          {barItems.map((it) => (
            <div key={it.dataKey} className="flex items-center justify-between gap-4 font-medium">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: it.color }} />
                {it.name}
              </span>
              <span className="font-bold tabular-nums">{it.value}</span>
            </div>
          ))}
        </div>
      ) : (
        <p style={{ color: MUTED }}>No entries logged</p>
      )}
    </div>
  );
}

// Recharts Composed Chart: Stacked Severity Bars + Connected Average Severity Line
function GroupedChart({
  buckets,
  period,
  sel,
  selKind,
  onBarSelect,
  onSeveritySelect,
}: {
  buckets: Bucket[];
  period: Period;
  sel: number | null;
  selKind: "bars" | "severity";
  onBarSelect: (i: number) => void;
  onSeveritySelect: (i: number) => void;
}) {
  const [hoverTarget, setHoverTarget] = useState<"bars" | "severity">("bars");
  const lastDotTapRef = useRef<number>(0);
  const reduced = useReducedMotion();
  const [wrapRef, seen] = useSeen<HTMLDivElement>(0.3);
  const show = seen || Boolean(reduced);

  const data = buckets.map((b, i) => {
    const totalEps = (b.byGrade[0] || 0) + (b.byGrade[1] || 0) + (b.byGrade[2] || 0) + (b.byGrade[3] || 0);
    const weightedSum = (b.byGrade[0] || 0) * 1 + (b.byGrade[1] || 0) * 2 + (b.byGrade[2] || 0) * 3 + (b.byGrade[3] || 0) * 4;
    const avgSeverity = totalEps > 0 ? hdssRound(weightedSum / totalEps) : null;
    return {
      name: b.label,
      sub: b.sub,
      full: b.full,
      index: i,
      "HDSS 1": b.byGrade[0] || 0,
      "HDSS 2": b.byGrade[1] || 0,
      "HDSS 3": b.byGrade[2] || 0,
      "HDSS 4": b.byGrade[3] || 0,
      "Dry Days": b.dry || 0,
      "Avg Severity": avgSeverity,
    };
  });

  const maxLeft = Math.max(
    1,
    ...data.map((d) => {
      const epSum = d["HDSS 1"] + d["HDSS 2"] + d["HDSS 3"] + d["HDSS 4"];
      return period === "days" ? epSum + d["Dry Days"] : Math.max(epSum, d["Dry Days"]);
    }),
  );
  const leftTop = maxLeft === 1 ? 2 : maxLeft;
  const leftTicks = Array.from({ length: leftTop + 1 }, (_, i) => i);

  const renderSeverityDot = (isActive: boolean) => (props: any) => {
    const { cx, cy, payload, value, index } = props;
    if (value == null || cx == null || cy == null) return <g key={`empty-dot-${index}`} />;
    const idx = payload?.index ?? index;
    const isSelected = selKind === "severity" && sel === idx;
    const handleDotTap = (e: any) => {
      e?.stopPropagation?.();
      lastDotTapRef.current = Date.now();
      setHoverTarget("severity");
      onSeveritySelect(idx);
    };
    return (
      <g
        key={`sev-dot-${isActive ? "active-" : ""}${idx}`}
        style={{ cursor: "pointer" }}
        onMouseEnter={() => setHoverTarget("severity")}
        onPointerDown={() => {
          lastDotTapRef.current = Date.now();
          setHoverTarget("severity");
        }}
        onClick={handleDotTap}
      >
        <circle cx={cx} cy={cy} r={16} fill="transparent" />
        <circle
          cx={cx}
          cy={cy}
          r={isSelected || isActive ? 7 : 5.5}
          fill="var(--care-violet-600)"
          stroke="var(--care-paper)"
          strokeWidth={2}
        />
      </g>
    );
  };

  return (
    <div ref={wrapRef} data-testid="progress-chart" className={`w-full h-[300px] sm:h-[320px] ${show ? "bars-rise" : "bars-wait"}`}>
      <ResponsiveContainer key={period} width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 14, right: 6, left: 6, bottom: 40 }}
          barCategoryGap={period === "days" ? "14%" : "8%"}
          barGap={period === "days" ? 2 : 0}
          onClick={(e) => {
            if (Date.now() - lastDotTapRef.current < 250) return;
            if (e && e.activeTooltipIndex !== undefined && hoverTarget === "bars") {
              onBarSelect(e.activeTooltipIndex);
            }
          }}
        >
          <XAxis
            dataKey="name"
            stroke={MUTED}
            tick={{ fontSize: 10, fill: MUTED }}
            tickLine={false}
            tickMargin={8}
            interval={period === "months" ? "preserveStartEnd" : 0}
            label={{ value: "Episode days and date", position: "insideBottom", offset: -26, fill: INK, fontSize: 12, fontWeight: 600 }}
          />
          <YAxis
            yAxisId="left"
            width={46}
            stroke={MUTED}
            tick={{ fontSize: 11, fill: MUTED }}
            tickLine={false}
            tickMargin={4}
            domain={[0, leftTop]}
            ticks={leftTicks}
            allowDecimals={false}
            label={{ value: "Count", angle: -90, position: "insideLeft", offset: 2, style: { textAnchor: "middle" }, fill: INK, fontSize: 11, fontWeight: 600 }}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            width={40}
            stroke="var(--care-violet-600)"
            tick={{ fontSize: 11, fill: "var(--care-violet-600)" }}
            domain={[0, 4]}
            ticks={[1, 2, 3, 4]}
            tickLine={false}
            tickMargin={4}
            label={{ value: "Severity", angle: 90, position: "insideRight", offset: 2, style: { textAnchor: "middle" }, fill: "var(--care-violet-600)", fontSize: 11, fontWeight: 600 }}
          />
          <Tooltip content={<ChartTooltip target={hoverTarget} />} />
          <Bar
            yAxisId="left"
            dataKey="HDSS 1"
            fill={GRADE_COLOR[0]}
            stackId="ep"
            maxBarSize={period === "days" ? 28 : 22}
            style={{ cursor: "pointer" }}
            shape={RisingBar}
            isAnimationActive={false}
            onMouseEnter={() => setHoverTarget("bars")}
            onClick={(_d, idx) => { setHoverTarget("bars"); onBarSelect(idx); }}
          />
          <Bar
            yAxisId="left"
            dataKey="HDSS 2"
            fill={GRADE_COLOR[1]}
            stackId="ep"
            maxBarSize={period === "days" ? 28 : 22}
            style={{ cursor: "pointer" }}
            shape={RisingBar}
            isAnimationActive={false}
            onMouseEnter={() => setHoverTarget("bars")}
            onClick={(_d, idx) => { setHoverTarget("bars"); onBarSelect(idx); }}
          />
          <Bar
            yAxisId="left"
            dataKey="HDSS 3"
            fill={GRADE_COLOR[2]}
            stackId="ep"
            maxBarSize={period === "days" ? 28 : 22}
            style={{ cursor: "pointer" }}
            shape={RisingBar}
            isAnimationActive={false}
            onMouseEnter={() => setHoverTarget("bars")}
            onClick={(_d, idx) => { setHoverTarget("bars"); onBarSelect(idx); }}
          />
          <Bar
            yAxisId="left"
            dataKey="HDSS 4"
            fill={GRADE_COLOR[3]}
            stackId="ep"
            maxBarSize={period === "days" ? 28 : 22}
            radius={[6, 6, 0, 0]}
            style={{ cursor: "pointer" }}
            shape={RisingBar}
            isAnimationActive={false}
            onMouseEnter={() => setHoverTarget("bars")}
            onClick={(_d, idx) => { setHoverTarget("bars"); onBarSelect(idx); }}
          />
          <Bar
            yAxisId="left"
            dataKey="Dry Days"
            fill={DRY_COLOR}
            stackId={period === "days" ? "ep" : "dry"}
            maxBarSize={period === "days" ? 28 : 22}
            radius={[6, 6, 0, 0]}
            style={{ cursor: "pointer" }}
            shape={RisingBar}
            isAnimationActive={false}
            onMouseEnter={() => setHoverTarget("bars")}
            onClick={(_d, idx) => { setHoverTarget("bars"); onBarSelect(idx); }}
          />
          {show && (
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="Avg Severity"
              stroke="var(--care-violet-600)"
              strokeWidth={3}
              connectNulls
              dot={renderSeverityDot(false)}
              activeDot={renderSeverityDot(true)}
              isAnimationActive={!reduced}
              animationBegin={data.length * 70 + 500}
              animationDuration={1000}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function Calendar({ spreads, onPick }: { spreads: CalendarSpread[]; onPick: (c: CalCell) => void }) {
  const [pageIdx, setPageIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const reduced = useReducedMotion();
  const [seen, setSeen] = useState(false);
  const ringsIn = seen || Boolean(reduced);

  // Keep page index valid if user switches account / data length changes.
  const safeIdx = Math.min(pageIdx, Math.max(0, spreads.length - 1));
  const spread = spreads[safeIdx];
  const hasOlder = safeIdx < spreads.length - 1;
  const hasNewer = safeIdx > 0;

  const goOlder = () => {
    if (!hasOlder) return;
    setDir(1);
    setPageIdx((i) => Math.min(spreads.length - 1, i + 1));
  };
  const goNewer = () => {
    if (!hasNewer) return;
    setDir(-1);
    setPageIdx((i) => Math.max(0, i - 1));
  };
  const jumpTo = (target: number) => {
    if (target === safeIdx) return;
    setDir(target > safeIdx ? 1 : -1);
    setPageIdx(target);
  };

  if (!spread) return null;

  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-3">
      <motion.div
        data-testid="desk-calendar"
        className="care-desk-calendar max-w-md mx-auto select-none"
        initial={reduced ? false : { opacity: 0, y: -48 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        onViewportEnter={() => setSeen(true)}
        transition={{ duration: 0.9, ease: "easeOut", delay: 0.25 }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          swipeStart.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
          if (dx > 0) goOlder();
          else goNewer();
        }}
      >
        <span className="care-desk-easel" aria-hidden="true" />
        <div className="care-desk-face">
          <div className="care-desk-band">
            <div className="care-desk-rings" aria-hidden="true">
              {Array.from({ length: 9 }, (_, i) => (
                <span
                  key={i}
                  className={`care-desk-ring ${ringsIn ? "care-desk-ring-drop" : "opacity-0"}`}
                  style={{ animationDelay: `${900 + i * 110}ms` }}
                />
              ))}
            </div>
            <div className="flex items-center justify-between gap-1">
              <Button
                variant="care"
                type="button"
                aria-label="Previous month"
                disabled={!hasOlder}
                onClick={goOlder}
                className="care-desk-nav-btn rounded-full flex items-center justify-center p-0 text-[color:var(--care-paper)] bg-white/15 hover:bg-white/25 disabled:opacity-30 transition-colors shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </Button>
              <Button
                variant="care"
                type="button"
                onClick={hasOlder ? goOlder : goNewer}
                aria-label={hasOlder ? `Turn back to ${spreads[safeIdx + 1]?.label}` : "Calendar month heading"}
                className="care-desk-month-btn flex-1 bg-transparent hover:bg-white/10 rounded-xl transition-colors"
              >
                <span className="care-desk-month block leading-tight">{spread.label}</span>
              </Button>
              <Button
                variant="care"
                type="button"
                aria-label="Next month"
                disabled={!hasNewer}
                onClick={goNewer}
                className="care-desk-nav-btn rounded-full flex items-center justify-center p-0 text-[color:var(--care-paper)] bg-white/15 hover:bg-white/25 disabled:opacity-30 transition-colors shrink-0"
              >
                <ChevronRight className="w-5 h-5" />
              </Button>
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={spread.key}
              initial={reduced ? false : { opacity: 0, x: dir > 0 ? -24 : 24, rotateY: dir > 0 ? 8 : -8 }}
              animate={{ opacity: 1, x: 0, rotateY: 0 }}
              exit={reduced ? undefined : { opacity: 0, x: dir > 0 ? 24 : -24, rotateY: dir > 0 ? -6 : 6 }}
              transition={{ duration: 0.24, ease: "easeOut" }}
              className="grid grid-cols-7 gap-1 sm:gap-2 p-2 sm:p-3 pb-8"
            >
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="text-center text-xs font-semibold py-1" style={{ color: MUTED }}>{d}</div>
              ))}
              {spread.weeks.map((week) =>
                week.map((c) => {
                  const inMonth =
                    c.date.getFullYear() === spread.year && c.date.getMonth() === spread.startMonth;
                  if (!inMonth) {
                    return <div key={c.key} className="w-full h-[56px]" aria-hidden="true" />;
                  }
                  const isDry = c.kind === "dry";
                  const isEp = c.kind === "episode";
                  const isFuture = c.kind === "future";
                  const gradeCol = isEp ? GRADE_COLOR[(c.grade || 1) - 1] : isDry ? DRY_COLOR : "var(--care-blueGray-200)";
                  return (
                    <Button
                      variant="care"
                      key={c.key}
                      aria-label={c.key}
                      disabled={isFuture}
                      onClick={() => onPick(c)}
                      className="care-calendar-day w-full rounded-full px-0 py-1 flex flex-col items-center justify-center gap-0.5 transition-transform hover:scale-105 border shadow-sm disabled:opacity-40"
                      style={{
                        background: isEp
                          ? `color-mix(in srgb, ${gradeCol} 22%, var(--care-paper))`
                          : isDry
                            ? "var(--care-green-100)"
                            : "var(--care-blueGray-50)",
                        borderColor: isEp ? gradeCol : isDry ? DRY_COLOR : "var(--care-blueGray-200)",
                        borderWidth: isEp || isDry ? 1.5 : 1,
                      }}
                    >
                      <span className="text-[13px] font-bold leading-none" style={{ color: INK }}>{c.date.getDate()}</span>
                      {isEp && <span className="w-3 h-3 rounded-full" style={{ background: gradeCol }} title={`HDSS ${c.grade}`} />}
                      {isDry && <span className="w-3 h-3 rounded-full bg-[var(--care-emerald-600)]" title="Dry day" />}
                      {!isEp && !isDry && <span className="w-1.5 h-1.5 rounded-full bg-[var(--care-blueGray-300)]" />}
                    </Button>
                  );
                }),
              )}
            </motion.div>
          </AnimatePresence>

          {/* Interactive curled page corner to turn backward just like a desk flip-book */}
          <button
            type="button"
            className="care-desk-curl"
            onClick={goOlder}
            disabled={!hasOlder}
            aria-label={hasOlder ? `Flip to ${spreads[safeIdx + 1]?.label}` : "No earlier months"}
            title={hasOlder ? `Flip to ${spreads[safeIdx + 1]?.label}` : "No earlier months"}
          />
        </div>
      </motion.div>

      {/* Monthly summary */}
      <p className="text-xs text-center font-medium" style={{ color: INK }}>
        {spread.loggedDays > 0
          ? `${spread.label} · ${plural(spread.episodeCount, "episode")} · ${plural(spread.dryCount, "dry day")}`
          : `${spread.label} · No entries logged this month`}
      </p>

      {/* Slim single-row horizontal month jumper (with dots showing where logs live) */}
      <div className="flex flex-nowrap overflow-x-auto items-center justify-start gap-1.5 max-w-md mx-auto pb-1">
        {spreads.map((sp, i) => {
          const active = i === safeIdx;
          const dotColor = sp.worstGrade
            ? GRADE_COLOR[sp.worstGrade - 1]
            : sp.dryCount > 0
              ? DRY_COLOR
              : null;
          const chipText = sp.year === currentYear ? sp.shortLabel : `${sp.shortLabel} '${String(sp.year).slice(-2)}`;
          return (
            <Button
              variant="care"
              key={sp.key}
              type="button"
              onClick={() => jumpTo(i)}
              aria-pressed={active}
              className="care-desk-chip shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors"
              style={{
                background: active ? "var(--care-desk-blue-deep)" : "var(--care-paper)",
                borderColor: active ? "var(--care-desk-blue-deep)" : "var(--care-blueGray-200)",
                color: active ? "var(--care-paper)" : MUTED,
              }}
            >
              {dotColor && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: dotColor }}
                  aria-hidden="true"
                />
              )}
              <span>{chipText}</span>
            </Button>
          );
        })}
      </div>

      <p className="text-xs text-center" style={{ color: MUTED }}>
        Tap the header, corner, or swipe to flip between periods. Tap any date to inspect exact logs.
      </p>
    </div>
  );
}

// ── Recharts Solid Pie Chart for affected areas ──
function Donut({ items, onPick }: { items: { label: string; count: number; color: string }[]; onPick: (i: number) => void }) {
  const reduced = useReducedMotion();
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        obs.disconnect();
      }
    }, { threshold: 0.65, rootMargin: "0px 0px -8% 0px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const data = items.map((it, i) => ({ name: it.label, value: it.count, color: it.color, index: i }));
  // Same slow pace as the trigger web beside it: slices arrive one by one and the last settles as the web's shape does.
  const sliceGap = data.length > 1 ? (WEB_SHAPE_START - PIE_FIRST_SLICE) / (data.length - 1) : 0;
  return (
    <div ref={ref} data-testid="areas-pie" className="w-full flex items-center justify-center" style={{ height: CHART_HEIGHT }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          {(isVisible || reduced) && <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={0}
            outerRadius={CHART_RADIUS}
            paddingAngle={2}
            isAnimationActive={false}
            activeIndex={data.map((_, index) => index)}
            activeShape={(props: any) => (
              <motion.g
                data-slice-index={props.index}
                initial={reduced ? false : { opacity: 0, scale: 0, rotate: -12 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                transition={{ duration: WEB_SHAPE_DURATION, delay: reduced ? 0 : PIE_FIRST_SLICE + props.index * sliceGap, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: `${props.cx}px ${props.cy}px` }}
              >
                <Sector {...props} />
              </motion.g>
            )}
            onClick={(entry) => {
              if (entry && entry.index !== undefined) {
                onPick(entry.index);
              }
            }}
            style={{ cursor: "pointer" }}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} stroke="var(--care-paper)" strokeWidth={2} />
            ))}
          </Pie>}
          <Tooltip contentStyle={{ background: "var(--care-paper)", borderRadius: "16px", border: "1px solid var(--care-teal-100)", boxShadow: "0 12px 32px var(--care-tone-54)", padding: "10px 14px" }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

const TRIGGER_COLORS = ["var(--care-amber-500)", "var(--care-tone-55)", "var(--care-tone-56)", "var(--care-tone-57)", "var(--care-tone-58)"];

function RadarTooltip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="rounded-2xl bg-[var(--care-paper)] border border-[var(--care-amber-200)] shadow-xl px-3.5 py-2.5 text-xs" style={{ color: INK }}>
      <p className="font-semibold text-[color:var(--care-blueGray-900)] mb-1">{d.subject}</p>
      <div className="flex items-center gap-2 font-bold text-[color:var(--care-amber-700)]">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--care-amber-500)] shrink-0" />
        <span>Frequency: {d.value}% ({plural(d.count, "episode")})</span>
      </div>
      <p className="text-[11px] text-[color:var(--care-blueGray-500)] mt-0.5">Typical severity: HDSS {d.typical || 1}</p>
    </div>
  );
}


// The web has a slightly larger radius for comparable pentagon/circle visual presence; trigger names live in the
// cards below and in the tap/hover reading, so nothing is written at the corners.
const CHART_RADIUS = 115, CHART_HEIGHT = 280;
// Seconds. The web's data shape starts growing at WEB_SHAPE_START (index.css .trigger-radar-enter .recharts-radar)
// and the pie's last slice starts with it, so both charts finish together.
const PIE_FIRST_SLICE = 0.35, WEB_SHAPE_START = 6.6, WEB_SHAPE_DURATION = 1.4;
const radarRadius = (width: number) => Math.max(48, Math.min(128, (width - 24) / 2));

const renderRadarDot = (props: any) => {
  const { cx, cy, index } = props;
  if (cx == null || cy == null) return <g key={`empty-dot-${index}`} />;
  const col = TRIGGER_COLORS[index % TRIGGER_COLORS.length];
  return (
    <g key={`radar-dot-${index}`}>
      {/* The beam is a halo only; the dot itself stays on its plotted value. */}
      <circle className="radar-dot-beam" cx={cx} cy={cy} r={6.5} fill={col} />
      <circle className="radar-dot-core" cx={cx} cy={cy} r={6.5} fill={col} stroke="var(--care-paper)" strokeWidth={2} style={{ color: col }} />
    </g>
  );
};

const RADAR_SECTION_COLORS = [
  "var(--care-tone-57)",   // Pink
  "var(--care-tone-55)",   // Purple
  "var(--care-tone-56)",   // Blue
  "var(--care-amber-500)", // Amber
  "var(--care-tone-58)",   // Coral Red
];

/** Each corner owns three V-shaped ring pieces; neighbours meet at each edge midpoint. */
function RadarCornerWeb({ count, radius, width }: { count: number; radius: number; width: number }) {
  const cy = CHART_HEIGHT / 2;
  const point = (i: number, scale: number) => {
    const angle = 2 * Math.PI * i / count;
    return [width / 2 + radius * scale * Math.sin(angle), cy - radius * scale * Math.cos(angle)];
  };
  const cornerOrder = [1, count - 1, 2, count - 2, 0].filter((v, i, arr) => v >= 0 && v < count && arr.indexOf(v) === i);
  return (
    <svg className="radar-corner-web absolute inset-0 pointer-events-none" width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${width} ${CHART_HEIGHT}`} aria-hidden="true">
      {Array.from({ length: count }, (_, corner) => {
        const order = cornerOrder.indexOf(corner);
        const tip = point(corner, 1);
        const sectionColor = RADAR_SECTION_COLORS[corner % RADAR_SECTION_COLORS.length];
        return <g key={corner} data-radar-corner={corner}>
          {[1 / 3, 2 / 3, 1].map((scale, ring) => {
            const prev = point(corner - 1, scale), here = point(corner, scale), next = point(corner + 1, scale);
            const start = [(prev[0] + here[0]) / 2, (prev[1] + here[1]) / 2];
            const end = [(next[0] + here[0]) / 2, (next[1] + here[1]) / 2];
            return <path key={ring} data-radar-piece={ring} className="radar-corner-piece" pathLength={1}
              d={`M ${start.join(' ')} L ${here.join(' ')} L ${end.join(' ')}`}
              style={{
                stroke: sectionColor,
                strokeOpacity: 0.9,
                strokeWidth: 2,
                animationDelay: `${350 + order * 1050 + ring * 200}ms`,
              }} />;
          })}
          <path className="radar-corner-piece" pathLength={1} d={`M ${width / 2} ${cy} L ${tip.join(' ')}`}
            style={{
              stroke: sectionColor,
              strokeOpacity: 0.7,
              strokeWidth: 1.75,
              animationDelay: `${650 + order * 1050}ms`,
            }} />
        </g>;
      })}
    </svg>
  );
}

// ── Recharts Radar (Spider) Chart for Triggers ──
function TriggerRadar({ triggers, onPick }: { triggers: any[]; onPick: (t: any) => void }) {
  const reduced = useReducedMotion();
  const [chartWidth, setChartWidth] = useState(300);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.65, rootMargin: "0px 0px -8% 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const data = triggers.slice(0, 5).map(t => {
    let lbl = t.label;
    if (/^high\s+umidity$/i.test(lbl) || lbl === "High umidity") lbl = "High Humidity";
    return {
      subject: lbl,
      value: Math.round(t.share * 100),
      count: t.count,
      typical: t.typical,
      trigger: t,
    };
  });

  const radius = radarRadius(chartWidth);

  return (
    <div className="space-y-4 mt-2 mb-3 lg:flex-1 lg:flex lg:flex-col">

      <svg style={{ height: 0, width: 0, position: "absolute" }}>
        <defs>
          <linearGradient id="radarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--care-amber-500)" stopOpacity={0.55} />
            <stop offset="100%" stopColor="var(--care-tone-55)" stopOpacity={0.55} />
          </linearGradient>
        </defs>
      </svg>
      <div
        ref={containerRef}
        data-testid="trigger-radar"
        role="img"
        aria-label={`Trigger web: ${data.map(d => `${d.subject} ${d.value}%`).join(", ")}`}
        className={`relative h-[280px] shrink-0 ${isVisible ? "trigger-radar-enter" : reduced ? "" : "opacity-0"}`}
      >
        <RadarCornerWeb count={data.length} radius={radius} width={chartWidth} />
        <ResponsiveContainer width="100%" height="100%" onResize={(width) => setChartWidth(width)}>
          <RadarChart cx="50%" cy="50%" outerRadius={radius} data={data} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <PolarAngleAxis dataKey="subject" tick={false} axisLine={false} />
            <PolarRadiusAxis angle={30} domain={[0, 100]} tickCount={5} tick={false} axisLine={false} />
            <Radar
              name="Triggers"
              dataKey="value"
              stroke="var(--care-amber-600)"
              strokeWidth={3.5}
              fill="url(#radarGrad)"
              dot={renderRadarDot}
              isAnimationActive={false}
            />
            <Tooltip content={<RadarTooltip />} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <div data-testid="trigger-cards" className="grid grid-cols-2 gap-3 pt-1 lg:flex-1 lg:auto-rows-fr">
        {triggers.slice(0, 5).map((t, idx, all) => {
          const col = TRIGGER_COLORS[idx % TRIGGER_COLORS.length];
          const sharePct = Math.round(t.share * 100);
          let lbl = t.label;
          if (/^high\s+umidity$/i.test(lbl) || lbl === "High umidity") lbl = "High Humidity";
          return (
            <Enter key={t.id} from={CARD_FROM[idx % 4]} delay={0.1 + idx * 0.08} className={`flex ${all.length % 2 === 1 && idx === all.length - 1 ? "col-span-2" : ""}`}>
            <Button variant="care"
              onClick={() => onPick(t)}
              className="w-full text-left px-4 py-3 rounded-2xl border border-[var(--care-teal-100)] bg-[var(--care-tone-17)] hover:bg-[var(--care-tone-18)] transition-all shadow-sm flex items-center gap-3 cursor-pointer"
            >
              <span className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs" style={{ background: col }} />
              <div className="min-w-0 flex-1">
                <p className="text-xs lg:text-[15px] font-bold whitespace-normal leading-tight" style={{ color: INK, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>{lbl}</p>
                <p className="text-[11px] lg:text-sm mt-0.5 lg:mt-1" style={{ color: MUTED }}>{plural(t.count, "episode")} · {sharePct}%</p>
              </div>
            </Button>
            </Enter>
          );
        })}
      </div>
    </div>
  );
}

// ── Recharts Multi-layered Smooth Area Chart for Time of Day & Weekdays ──
function TimeAreaChart({ grid, last14, onDetail }: { grid: any; last14: number; onDetail: (detail: NonNullable<Pop>) => void }) {
  const highlights = timeHighlights(grid);
  const named = (h: { names: string[]; count: number }) => (h.names.length === 1 ? h.names[0] : h.names.length === 2 ? h.names.join(" and ") : "No single one stands out");
  const facts = [
    { label: "Busiest day", value: named(highlights.day), sub: plural(highlights.day.count, "episode") + (highlights.day.names.length === 2 ? " each" : "") },
    { label: "Most common time of day", value: named(highlights.part), sub: `${plural(highlights.part.count, "episode")}${highlights.part.names.length === 2 ? " each" : ""} · ${pct(highlights.part.count / Math.max(1, grid.timed))} of timed episodes` },
    { label: "Busiest single slot", value: named(highlights.slot), sub: plural(highlights.slot.count, "episode") + (highlights.slot.names.length === 2 ? " each" : "") },
  ];
  const explainFact = (i: number) => {
    const highlight = [highlights.day, highlights.part, highlights.slot][i];
    const descriptions = [
      "This compares weekdays across all your timed episodes, adding together morning, afternoon, evening and night for each weekday.",
      "This compares the four time-of-day windows across all weekdays in your timed episode history.",
      "This compares every weekday and time-of-day combination across all your timed episodes.",
    ];
    onDetail({ title: facts[i].label, body: <>
      <p>{highlight.count ? <><b>{highlight.names.join(" and ")}</b> {highlight.names.length > 1 ? "are tied for the highest count" : "has the highest count"}: <b>{plural(highlight.count, "episode")}</b>{highlight.names.length > 1 ? " each" : ""}.</> : "No timed episodes have been logged yet."}</p>
      <p>{descriptions[i]}</p>
    </> });
  };
  const explainPart = (i: number) => {
    const counts = grid.grid[i] as number[];
    const count = counts.reduce((sum, n) => sum + n, 0);
    const highest = Math.max(0, ...counts);
    const days = WEEKDAYS.filter((_, day) => counts[day] === highest);
    const windows = ["5 AM to 12 PM", "12 PM to 5 PM", "5 PM to 9 PM", "9 PM to 5 AM"];
    onDetail({ title: TIME_ROWS[i], body: <>
      <p>{windows[i]} · All your timed logs.</p>
      <p><b>{plural(count, "episode")}</b> · {pct(count / Math.max(1, grid.timed))} of timed episodes.</p>
      <p>{highest ? <>Busiest {days.length > 1 ? "weekdays" : "weekday"}: <b>{days.join(" and ")}</b>, with {plural(highest, "episode")}{days.length > 1 ? " each" : ""} in this window.</> : "No episodes logged in this window."}</p>
    </> });
  };
  const reduced = useReducedMotion();
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        obs.disconnect();
      }
    }, { threshold: 0.25 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const data = weekdays.map((dayName, ci) => ({
    day: dayName,
    "Morning": grid.grid[0][ci],
    "Afternoon": grid.grid[1][ci],
    "Evening": grid.grid[2][ci],
    "Night": grid.grid[3][ci],
  }));

  const TIME_COLORS = [
    { key: "Morning", color: "var(--care-lightBlue-600)", label: "Morning" },
    { key: "Afternoon", color: "var(--care-amber-500)", label: "Afternoon" },
    { key: "Evening", color: "var(--care-violet-600)", label: "Evening" },
    { key: "Night", color: "var(--care-pink-600)", label: "Night" },
  ];

  return (
    <div ref={ref} className="space-y-3">
      <svg style={{ height: 0, width: 0, position: "absolute" }}>
        <defs>
          {TIME_COLORS.map(t => (
            <linearGradient key={t.key} id={`areaGrad-${t.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={t.color} stopOpacity={0.5} />
              <stop offset="95%" stopColor={t.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
      </svg>
      <div data-testid="time-waves" className={`w-full h-[250px] transition-opacity duration-700 ${isVisible || reduced ? "opacity-100 area-wave-live" : "opacity-0"}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <XAxis dataKey="day" stroke={MUTED} tick={{ fontSize: 11, fill: MUTED }} tickLine={false} />
            <YAxis stroke={MUTED} tick={{ fontSize: 11, fill: MUTED }} tickLine={false} allowDecimals={false} />
            <Tooltip
              labelFormatter={(day) => `${WEEKDAYS[weekdays.indexOf(String(day))] ?? day}s · all your logs`}
              formatter={(value, name) => [plural(Number(value), "episode"), name]}
              contentStyle={{ background: "var(--care-paper)", borderRadius: "16px", border: "1px solid var(--care-blueGray-200)", boxShadow: "0 10px 25px var(--care-tone-61)", padding: "10px 14px" }}
            />
            {(isVisible || reduced) && TIME_COLORS.map((t, i) => (
              <Area
                key={t.key}
                className={`area-wave area-wave-${i}`}
                type="monotone"
                dataKey={t.key}
                stroke={t.color}
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#areaGrad-${t.key})`}
                isAnimationActive={!reduced}
                animationBegin={i * 380}
                animationDuration={1300}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        {TIME_COLORS.map((t, i) => (
          <Button variant="care" key={t.key} onClick={() => explainPart(i)} className="flex items-center gap-1.5 min-h-14 text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--care-tone-19)] border border-[var(--care-blueGray-200)]">
            <span className="w-3 h-3 rounded-full" style={{ background: t.color }} />
            <span style={{ color: INK }}>{t.label}</span>
          </Button>
        ))}
      </div>
      <div data-testid="time-facts" className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        {facts.map((f, i) => (
          <Enter key={f.label} from={CARD_FROM[i % 4]} delay={i * 0.1} className="flex">
          <Button variant="care" onClick={() => explainFact(i)} aria-label={f.label} className="w-full h-auto min-h-14 flex flex-col rounded-2xl bg-[var(--care-tone-19)] border border-[var(--care-blueGray-200)] p-4 text-center whitespace-normal">
            <p className="text-xs font-semibold" style={{ color: TONE.violet }}>{f.label}</p>
            <p className="text-[17px] font-semibold leading-snug mt-1" style={{ color: INK }}>{f.value}</p>
            <p className="text-xs mt-1" style={{ color: MUTED }}>{f.sub}</p>
          </Button>
          </Enter>
        ))}
      </div>
      <p data-testid="time-recent" className="text-sm text-center" style={{ color: MUTED }}>
        {last14 > 0
          ? `${plural(last14, "episode")} in the last 14 days. They are shown here together with all your earlier logs.`
          : "No episodes in the last 14 days. This chart still shows the pattern from your earlier logs."}
      </p>
    </div>
  );
}

type Pop = { title: string; body: React.ReactNode } | null;

const Dashboard = () => {
  const reducedMotion = useReducedMotion();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile } = useProfile();
  const { episodes: rawEpisodes, loading: isLoading, error, refetch } = useEpisodes();
  const { trackAction } = useEngagement();
  const [period, setPeriod] = useState<Period>("days");
  const [sel, setSel] = useState<number | null>(null);
  const [selKind, setSelKind] = useState<"bars" | "severity">("bars");
  const [pop, setPop] = useState<Pop>(null);
  const [samplePreview, setSamplePreview] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "1"
  );

  useEffect(() => { trackAction("sweat_journey_views"); }, [trackAction]);
  useEffect(() => { if (user) { const t = setTimeout(() => { refetch(); }, 500); return () => clearTimeout(t); } }, [user?.id, refetch]);
  useEffect(() => {
    if (document.getElementById("lagoon-fonts")) return;
    const l = document.createElement("link"); l.id = "lagoon-fonts"; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Plus+Jakarta+Sans:wght@700;800&display=swap";
    document.head.appendChild(l);
  }, []);

  const rows = useMemo(() => selectEpisodeRows(rawEpisodes, Boolean(user), samplePreview), [rawEpisodes, user, samplePreview]);
  const diagnosis = (profile as any)?.diagnosis_type ?? (profile as any)?.diagnosis;
  const vm = useMemo(() => buildInsightsViewModel(rows, { declaredType: declaredFrom(diagnosis) }), [rows, diagnosis]);
  const buckets = useMemo(() => buildBuckets(rows, period), [rows, period]);
  const calendarSpreads = useMemo(() => buildCalendarSpreads(rows), [rows]);
  const grid = useMemo(() => timeGrid(rows), [rows]);
  useEffect(() => { setSel(null); }, [period]);
  const readingRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sel === null) return;
    readingRef.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
  }, [sel, selKind, reducedMotion]);

  const firstName = String((profile as any)?.display_name || user?.email?.split("@")[0] || "Warrior").split(" ")[0];
  const shell = (children: React.ReactNode) => (
    <AppLayout>
      <div className="care-page relative isolate w-full min-h-screen" style={{ fontFamily: BODY, color: INK, background: PAGE_BG }}>
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-6 pb-28">{!user && samplePreview && <p className="mb-6 text-sm font-semibold text-muted-foreground" role="status">Sample preview · Not your personal health records</p>}{children}</div>
        {pop && <Popup title={pop.title} onClose={() => setPop(null)}>{pop.body}</Popup>}
      </div>
    </AppLayout>
  );

  if (isLoading) return shell(<div className="space-y-4 pt-6">{[1, 2, 3].map(i => <div key={i} className="h-40 rounded-[22px] bg-[var(--care-tone-21)] animate-pulse" />)}</div>);
  if (error) return shell(
    <div className="text-center pt-16 space-y-4"><div className="text-5xl">⚠️</div>
      <h2 className="text-2xl font-semibold" style={{ fontFamily: DISPLAY }}>Unable to load your analytics</h2>
      <p className="text-base" style={{ color: MUTED }}>{String(error)}</p>
      <Button variant="care" onClick={refetch} className="px-6 py-3.5 rounded-2xl text-[color:var(--care-paper)] font-semibold" style={{ background: "var(--care-teal-700)" }}>Try again</Button></div>);
  if (rows.length === 0) return shell(
    <div className="text-center pt-12 space-y-4">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[var(--care-paper)] shadow-sm" aria-hidden="true"><BarChart3 className="h-10 w-10 text-[color:var(--care-teal-700)]" /></div>
      <h1 className="text-3xl font-semibold" style={{ fontFamily: DISPLAY }}>Welcome, {firstName}</h1>
      <p className="text-base max-w-sm mx-auto" style={{ color: MUTED }}>Log your first episode or dry day and your charts, triggers and patterns will appear here.</p>
      <Button variant="care" onClick={() => navigate("/log-episode")} className="w-full py-4 rounded-2xl text-[color:var(--care-paper)] font-semibold flex items-center justify-center gap-2" style={{ background: "var(--care-teal-700)" }}><PlusCircle className="h-5 w-5" />Log your first episode</Button>
      {!user && (
        <div className="pt-2 space-y-2">
          <Button variant="care" onClick={() => setSamplePreview(true)} className="w-full py-3.5 rounded-2xl font-semibold border border-[var(--care-teal-200)] bg-[var(--care-tone-19)] text-[color:var(--care-teal-900)]">
            Preview sample analytics charts
          </Button>
          <Button variant="care" onClick={() => navigate("/login")} className="w-full py-2.5 text-sm font-medium text-[color:var(--care-teal-800)] underline">
            Sign in to view your own logs
          </Button>
        </div>
      )}
    </div>);

  // ── popups ──
  const openEp = (i: number) => { const b = buckets[i]; setSel(i); if (!b.count) return;
    setPop({ title: cap(b.full), body: (<>
      <p><b>{plural(b.count, "episode")}</b> logged{b.typical ? `, typically HDSS ${b.typical}` : ""}.</p>
      {b.byGrade.map((c, g) => c > 0 && (
        <div key={g} className="flex items-center justify-between rounded-xl px-3 py-2 bg-[var(--care-teal-50)]">
          <span className="flex items-center gap-2"><span className="w-3.5 h-3.5 rounded-sm" style={{ background: GRADE_COLOR[g] }} />HDSS {g + 1} · {GRADE_NAME[g]}</span><b>{c}</b>
        </div>))}
    </>) }); };
  const openDry = (i: number) => { const b = buckets[i]; setSel(i);
    setPop({ title: cap(b.full), body: <p><b>{plural(b.dry, "dry day")}</b> logged. A dry day is a day you logged no sweating.</p> }); };
  const openCal = (c: CalCell) => {
    const d = c.date;
    const yr = d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`;
    const label = `${WEEKDAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS[d.getMonth()]}${yr}`;
    const eps = c.rows.filter((r: any) => !r.is_dry_day);
    setPop({ title: label, body: c.kind === "none" ? <p>No entry this day. You did not log an episode or a dry day.</p> : (<>
      <p>{c.kind === "dry" ? "Dry day: you logged no sweating." : `${plural(eps.length, "episode")} logged. The worst was HDSS ${c.grade} (${GRADE_NAME[(c.grade || 1) - 1].toLowerCase()}).`}</p>
      <ul className="space-y-2 p-0">{c.rows.map((r: any, i: number) => <EntryCard key={i} row={r} />)}</ul></>) });
  };
  const openTrigger = (t: (typeof vm.triggers)[number]) => setPop({ title: t.label, body: (<>
    <p>You selected <b>{t.label}</b> in <b>{t.count} of your {vm.n} episodes</b> ({pct(t.share)}).</p>
    <p>Typically HDSS {t.typical}.</p>
    {(t.topArea || t.topWindow) && <p>{t.topArea ? `Most often with sweating on your ${t.topArea.toLowerCase()}. ` : ""}{t.topWindow ? `Usually in the ${t.topWindow.toLowerCase()}.` : ""}</p>}
  </>) });
  const pieItems = (() => {
    const top = vm.areas.slice(0, 7).map((a, i) => ({ label: a.label, count: a.count, color: PIE[i] }));
    const rest = vm.areas.slice(7).reduce((s, a) => s + a.count, 0);
    return rest ? [...top, { label: "Other areas", count: rest, color: PIE[7] }] : top;
  })();
  const openArea = (i: number) => { const it = pieItems[i];
    setPop({ title: it.label, body: <p>Logged in <b>{it.count} of your {vm.n} episodes</b> ({pct(it.count / Math.max(1, vm.n))}). Ranked <b>#{i + 1}</b> of {pieItems.length} {pieItems.length === 1 ? "area" : "areas"}.</p> }); };
  const openCell = (ri: number, ci: number) => { const c = grid.grid[ri][ci];
    setPop({ title: `${TIME_ROWS[ri]} on ${WEEKDAYS[ci]}s`, body: <p>{c ? `${plural(c, "episode")} logged at this time.` : "No episodes logged at this time."}</p> }); };

  const selB = sel !== null ? buckets[sel] : null;
  const maxTrig = Math.max(1, ...vm.triggers.slice(0, 6).map(t => t.count));
  const range = vm.range && vm.range[0] !== vm.range[1] ? `ranged ${vm.range[0]} to ${vm.range[1]}` : undefined;
  const PERIODS: [Period, string][] = [["days", "14 days"], ["weeks", "12 weeks"], ["months", "12 months"]];
  const items = summaryItems(buckets, period);

  return shell(
    <div className="space-y-6 overflow-x-clip">
      {/* Executive Health Summary Banner (Full Width - Centered) */}
      <motion.div initial={reducedMotion ? false : { opacity: 0, scale: 0.94 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, amount: 0.1 }} transition={{ duration: 0.7, ease: "easeOut" }}>
      <div className="col-span-full rounded-[26px] p-6 text-[color:var(--care-paper)] shadow-xl relative overflow-hidden text-center flex flex-col items-center justify-center" style={{ background: "linear-gradient(135deg, var(--care-indigo-950) 0%, var(--care-blue-900) 55%, var(--care-teal-700) 100%)" }}>
        <div className="relative z-10 mb-4 flex flex-col items-center text-center">
          <h1 className="clinical-analytics-title text-2xl sm:text-[32px] font-extrabold uppercase leading-tight">Clinical Analytics</h1>
          <span className="analytics-overview-title-rule mt-3 mb-2 h-0.5 w-12 rounded-full" aria-hidden="true" />
          <h2 className="analytics-overview-label text-lg sm:text-xl font-bold leading-snug">{firstName}&apos;s Health Overview</h2>
          <p className="analytics-overview-value text-sm font-bold mt-2 leading-5">Based on {vm.n} logged episodes and {vm.dry.total} dry days.</p>
        </div>
        <div className="w-full grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[var(--care-tone-27)] relative z-10">
          <OverviewTile label="Episodes" value={vm.n} format={String} sub="Logged so far" from={{ x: -40 }} delay={0.35} />
          <OverviewTile label="Typical Severity" value={vm.typical || null} format={(n) => `HDSS\u00A0${n}`} sub={range ?? (vm.typical ? GRADE_NAME[vm.typical - 1] : "Not rated")} from={{ y: 36 }} delay={0.5} />
          <OverviewTile label="Peak Time" text={vm.peak?.short ?? "Not yet clear"} sub={vm.peak ? vm.peak.label.replace(`${vm.peak.short} (`, "").replace(")", "") : "No clear time pattern"} from={{ y: 36 }} delay={0.65} />
          <OverviewTile label="Dry Days" value={vm.dry.total} format={String} sub={vm.dry.streak > 0 ? `${vm.dry.streak}-day streak` : "No streak"} from={{ x: 40 }} delay={0.8} />
        </div>
      </div>
      </motion.div>

      {/* Desktop 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Row 1 Left: Your progression */}
        <Panel entrance="drop" style={{ background: "var(--care-tone-68)", border: "1px solid var(--care-tone-69)" }}>
          <Title sub="Tap a bar for episode or dry day logs, or tap a purple dot for average severity.">Your progression</Title>
          <div className="flex bg-[var(--care-tone-28)] rounded-2xl p-1 gap-1 mb-3">
            {PERIODS.map(([p, label]) => (
              <Button variant="care" key={p} onClick={() => setPeriod(p)} className="flex-1 py-2.5 rounded-xl text-[15px] font-semibold transition-all" style={period === p ? { background: "var(--care-teal-700)", color: "var(--care-paper)" } : { color: MUTED }}>{label}</Button>))}
          </div>
          <GroupedChart
            buckets={buckets}
            period={period}
            sel={sel}
            selKind={selKind}
            onBarSelect={(i) => {
              if (sel === i && selKind === "bars") setSel(null);
              else { setSel(i); setSelKind("bars"); }
            }}
            onSeveritySelect={(i) => {
              if (sel === i && selKind === "severity") setSel(null);
              else { setSel(i); setSelKind("severity"); }
            }}
          />
          {/* The reading for a tapped bar or dot opens right under the chart, where the tap happened. */}
          {selB && selKind === "severity" && (
            <div ref={readingRef} data-testid="chart-reading" className="mt-3 scroll-mt-24 rounded-2xl bg-[var(--care-tone-30)] border border-[var(--care-purple-200)] p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-normal text-[color:var(--care-purple-700)]">Average severity reading</p>
                  <p className="font-semibold text-lg" style={{ fontFamily: DISPLAY }}>{cap(selB.full)}</p>
                </div>
                <Button variant="care" onClick={() => setSel(null)} aria-label="Close" className="p-1.5 rounded-full bg-[var(--care-paper)] shrink-0"><X className="h-4 w-4" /></Button>
              </div>
              {selB.typical ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: GRADE_COLOR[selB.typical - 1], color: gradeInk(selB.typical) }}>
                      HDSS {selB.typical} · {GRADE_NAME[selB.typical - 1]}
                    </span>
                  </div>
                  <p className="text-sm text-[color:var(--care-purple-950)]">{HDSS_SHORT_MEANING[selB.typical]}.</p>
                  <p className="text-xs text-[color:var(--care-purple-800)]">Whole-number HDSS average across {plural(selB.count, "episode")} in this period.</p>
                </div>
              ) : (
                <p className="text-sm text-[color:var(--care-purple-900)]">No episodes with severity logged in this period.</p>
              )}
            </div>
          )}

          {selB && selKind === "bars" && (
            <div ref={readingRef} data-testid="chart-reading" className="mt-3 scroll-mt-24 rounded-2xl bg-[var(--care-tone-28)] p-3.5">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div><p className="font-semibold text-lg" style={{ fontFamily: DISPLAY }}>{cap(selB.full)}</p>
                  <p className="text-sm" style={{ color: MUTED }}>{plural(selB.count, "episode")}{selB.dry ? ` · ${plural(selB.dry, "dry day")}` : ""}</p></div>
                <Button variant="care" onClick={() => setSel(null)} aria-label="Close" className="p-1.5 rounded-full bg-[var(--care-paper)] shrink-0"><X className="h-4 w-4" /></Button>
              </div>
              <ul className="space-y-2.5 p-0">
                {selB.rows.slice(0, 8).map((r, i) => <EntryCard key={i} row={r} />)}
                {selB.rows.length === 0 && <li className="text-[15px] list-none" style={{ color: MUTED }}>No entries in this period.</li>}
              </ul>
              {selB.rows.length > 8 && <p className="text-sm mt-2" style={{ color: MUTED }}>Showing the first 8 of {selB.rows.length} entries.</p>}
            </div>)}

          <div className="grid grid-cols-2 gap-2 mt-3">
            {GRADE_NAME.map((n, i) => (
              <Enter as="span" key={n} from={LEGEND_FROM[i % 4]} delay={i * 0.1} className="grid min-w-0 min-h-[72px] grid-cols-[12px_minmax(0,1fr)] grid-rows-[16px_32px] content-center gap-x-2 gap-y-1 text-xs font-medium px-3 py-2 rounded-full bg-[var(--care-tone-19)] border border-[var(--care-teal-100)]">
                <span className="col-start-1 row-start-2 w-3 h-3 self-end mb-0.5 rounded-sm" style={{ background: GRADE_COLOR[i] }} />
                <span className="col-start-2 row-start-1 font-semibold whitespace-nowrap leading-4">HDSS {i + 1}</span>
                <span className="col-start-2 row-start-2 flex items-end leading-4">{n}</span>
              </Enter>
            ))}
            <Enter as="span" from={{ x: -24 }} delay={0.4} className="flex min-w-0 items-center gap-1.5 text-xs font-medium px-2.5 py-2 rounded-full bg-[var(--care-tone-19)] border border-[var(--care-teal-100)]"><span className="w-3 h-3 shrink-0 rounded-sm" style={{ background: DRY_COLOR }} /><span>Dry days</span></Enter>
            <Enter as="span" from={{ x: 24 }} delay={0.5} className="flex min-w-0 items-center gap-1.5 text-xs font-medium px-2.5 py-2 rounded-full bg-[var(--care-tone-30)] border border-[var(--care-purple-200)] text-[color:var(--care-purple-900)]"><span className="w-3 h-3 shrink-0 rounded-full bg-[var(--care-purple-600)]" /><span>Avg severity line</span></Enter>
          </div>

          <Enter from={{ y: 28, scale: 0.96 }} delay={0.15} className="mt-4 rounded-2xl bg-[var(--care-tone-19)] border border-[var(--care-teal-100)] p-4 text-center">
            <p className="flex items-center justify-center gap-2 text-xs font-semibold mb-2" style={{ color: "var(--care-teal-700)" }}><Sparkles className="h-4 w-4" />Summary</p>
            <dl className="space-y-2">
              {items.map(it => (
                <div key={it.label}><dt className="text-xs font-semibold" style={{ color: TONE[it.tone] }}>{it.label}</dt><dd className="text-[16px] font-semibold leading-snug">{it.value}</dd></div>))}
            </dl>
          </Enter>
        </Panel>

        {/* Row 1 Right: Your calendar */}
        <Panel entrance="right" className="lg:flex lg:flex-col" style={{ background: "var(--care-tone-70)", border: "1px solid var(--care-tone-71)" }}>
          <Title sub="Flip back through your logged months just like a desk calendar. Tap any date to inspect logs.">Your calendar</Title>
          <Calendar spreads={calendarSpreads} onPick={openCal} />
          {/* On a laptop the key is a vertical list that fills the card down to the bottom of the chart card beside it. */}
          <ul data-testid="calendar-key" className="calendar-key flex flex-wrap gap-x-3 gap-y-1.5 mt-4 p-0 text-xs lg:flex-1 lg:grid lg:grid-cols-1 lg:auto-rows-fr lg:gap-3 lg:text-sm" style={{ color: MUTED }}>
            {GRADE_NAME.map((n, i) => (
              <li key={n} className="calendar-key-row inline-flex items-center gap-1.5 list-none">
                <span className="calendar-key-swatch w-3 h-3 shrink-0 rounded-[3px]" style={{ background: GRADE_COLOR[i] }} />
                <span className="font-semibold lg:text-[color:var(--care-blueGray-900)]">HDSS {i + 1}</span>
                <span className="hidden lg:inline lg:ml-auto">{n}</span>
              </li>
            ))}
            <li className="calendar-key-row inline-flex items-center gap-1.5 list-none">
              <span className="calendar-key-swatch w-3 h-3 shrink-0 rounded-full" style={{ background: DRY_COLOR }} />
              <span className="font-semibold lg:text-[color:var(--care-blueGray-900)]">Dry day</span>
              <span className="hidden lg:inline lg:ml-auto">No sweating logged</span>
            </li>
          </ul>
        </Panel>

        {/* Row 2 Left: Your triggers */}
        <Panel entrance="left" className="lg:flex lg:flex-col" style={{ background: "var(--care-tone-72)", border: "1px solid var(--care-tone-73)" }}>
          <Title sub={vm.leader ? `${vm.leader.label} is your most consistent trigger. Tap a dot / card for details.` : "No single trigger clearly leads yet. Tap a dot / card for details."}>Your triggers</Title>
          <TriggerRadar triggers={vm.triggers} onPick={openTrigger} />
          {vm.n < 10 && <p className="text-sm mt-3" style={{ color: MUTED }}>Log {10 - vm.n} more episodes to unlock deeper trigger insights.</p>}
        </Panel>

        {/* Row 2 Right: Affected areas */}
        <Panel style={{ background: "var(--care-tone-74)", border: "1px solid var(--care-tone-75)" }}>
          <Title sub="How often each area appears in your logs. Tap a slice / area for details.">Affected areas</Title>
          <Donut items={pieItems} onPick={openArea} />
          <ul className="mt-3 space-y-1.5 p-0">
            {pieItems.map((it, i) => (
              <Enter as="li" key={it.label} from={{ x: i % 2 === 0 ? -26 : 26 }} delay={i * 0.06} className="list-none"><Button variant="care" onClick={() => openArea(i)} className="w-full flex items-center gap-3 text-left py-1">
                <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ background: it.color }} />
                <span className="flex-1 text-[15px] font-medium">{it.label}</span>
                <span className="text-sm font-semibold">{plural(it.count, "episode")}</span>
              </Button></Enter>))}
          </ul>
          <p className="text-xs mt-2" style={{ color: MUTED }}>An episode can involve several areas, so the counts add up to more than your episode total.</p>
        </Panel>
      </div>

      {/* Row 3 Full Width: When it happened */}
      <Panel className="col-span-full" style={{ background: "var(--care-tone-76)", border: "1px solid var(--care-tone-77)" }}>
        <Title sub={grid.timed >= 10 ? `All-time pattern · ${plural(grid.timed, "timed episode")}, grouped by weekday and time of day.` : `Unlocks at 10 episodes with a time (you have ${grid.timed})`}>When it happened</Title>
        {grid.timed >= 10 ? (
          <TimeAreaChart grid={grid} last14={vm.trend.last14} onDetail={setPop} />
        ) : <div className="h-20 rounded-2xl bg-[var(--care-tone-34)] flex items-center justify-center text-[15px]" style={{ color: MUTED }}>Log the time of your episodes to see this.</div>}
      </Panel>

      {/* Bottom Action Banners (2-column row) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <motion.div className="flex" initial={reducedMotion ? false : { opacity: 0, x: -36 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.7, ease: "easeOut" }}>
        <Button variant="care" onClick={() => navigate("/care-guide")} className="w-full rounded-[22px] p-4 flex items-center gap-3 text-left text-[color:var(--care-paper)] shadow-lg" style={{ background: "linear-gradient(135deg,var(--care-teal-700),var(--care-cyan-600))" }}>
          <BookOpen className="h-6 w-6 shrink-0" />
          <div className="flex-1"><p className="font-semibold text-base">Open your Care Guide</p><p className="text-sm opacity-90">Personalized clinical pattern reading and daily care guidance.</p></div>
          <ChevronRight className="h-5 w-5" />
        </Button>
        </motion.div>
        <motion.div className="flex" initial={reducedMotion ? false : { opacity: 0, x: 36 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.7, ease: "easeOut" }}>
        <Button variant="care" onClick={() => navigate("/hidro-ally?from=dashboard_cta")} className="w-full rounded-[22px] p-4 flex items-center gap-3 text-left shadow-lg" style={{ background: "linear-gradient(135deg,var(--care-amber-200),var(--care-pink-200))", color: INK }}>
          <Sparkles className="h-6 w-6 shrink-0" />
          <div className="flex-1"><p className="font-semibold text-base">Ask HidroAlly</p><p className="text-sm">Not sure what a chart means? Ask your companion.</p></div>
          <ChevronRight className="h-5 w-5" />
        </Button>
        </motion.div>
      </div>
    </div>
  );
};

export default Dashboard;
