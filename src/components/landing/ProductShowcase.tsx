import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

import screenHome from "@/assets/landing/screen-home.jpg";
import screenLog from "@/assets/landing/screen-log.jpg";
import screenClimate from "@/assets/landing/screen-climate.jpg";
import screenAnalytics from "@/assets/landing/screen-analytics.jpg";
import screenCareGuide from "@/assets/landing/screen-care-guide.jpg";
import screenPlaybook from "@/assets/landing/screen-playbook.jpg";
import screenRadar from "@/assets/landing/screen-radar.jpg";
import screenChat from "@/assets/landing/screen-chat.jpg";
import screenReportP1 from "@/assets/landing/screen-report-p1.jpg";

type ShowcaseSlide = {
  id: string;
  label: string;
  title: string;
  caption: string;
  src: string;
  alt: string;
  frame: "phone" | "sheet" | "report";
  objectPosition?: string;
  glow: string;
  accent: string;
};

const SLIDES: ShowcaseSlide[] = [
  {
    id: "home",
    label: "Home",
    title: "Daily Companion",
    caption: "Live sweat risk, personal stats, and calm guidance tailored to your day.",
    src: screenHome,
    alt: "HidroAlly Home dashboard showing greeting, stats, and today's sweat risk forecast",
    frame: "phone",
    objectPosition: "center top",
    glow: "rgba(139, 92, 246, 0.38)",
    accent: "#a78bfa",
  },
  {
    id: "log",
    label: "Log",
    title: "Clinical HDSS Logging",
    caption: "Record episodes or dry days in seconds using the validated HDSS severity scale.",
    src: screenLog,
    alt: "HidroAlly Log Episode screen with live timestamp clock, Dry Mode toggle, and HDSS scale",
    frame: "phone",
    objectPosition: "center top",
    glow: "rgba(56, 189, 248, 0.32)",
    accent: "#7dd3fc",
  },
  {
    id: "climate",
    label: "Climate",
    title: "Live Flare-Risk Alerts",
    caption: "RealFeel, humidity, dew point, and UV translated into clear sweat-risk guidance.",
    src: screenClimate,
    alt: "HidroAlly Climate Alerts screen showing Sweat Risk Index 62, humidity, and dew point",
    frame: "phone",
    objectPosition: "center top",
    glow: "rgba(245, 158, 11, 0.34)",
    accent: "#fbbf24",
  },
  {
    id: "analytics",
    label: "Analytics",
    title: "Calendar & Trigger Radar",
    caption: "Flip back month by month and see the triggers most tied to your flare-ups.",
    src: screenAnalytics,
    alt: "HidroAlly Analytics screen with monthly desk calendar and pentagon trigger radar",
    frame: "phone",
    objectPosition: "center top",
    glow: "rgba(96, 165, 250, 0.34)",
    accent: "#93c5fd",
  },
  {
    id: "care-guide",
    label: "Care Guide",
    title: "Personalized Pattern Reading",
    caption: "Plain-language clinical evidence and daily routines built from your own logs.",
    src: screenCareGuide,
    alt: "HidroAlly Clinical Care Guide with pattern reading and daily care cards",
    frame: "phone",
    objectPosition: "center top",
    glow: "rgba(168, 85, 247, 0.36)",
    accent: "#d8b4fe",
  },
  {
    id: "playbook",
    label: "Playbook",
    title: "Treatment Discussion Playbook",
    caption: "An interactive leather-bound guide with doctor questions for every affected area.",
    src: screenPlaybook,
    alt: "HidroAlly Treatment Discussion Playbook book cover with PDF report and chat shortcuts",
    frame: "sheet",
    objectPosition: "center center",
    glow: "rgba(217, 155, 67, 0.34)",
    accent: "#f5c26b",
  },
  {
    id: "radar",
    label: "Radar",
    title: "Specialist Radar",
    caption: "Explore matched dermatologists and clinics across your state, country, or region.",
    src: screenRadar,
    alt: "HidroAlly Specialist Radar map locating dermatologists near the user",
    frame: "phone",
    objectPosition: "center top",
    glow: "rgba(45, 212, 191, 0.34)",
    accent: "#5eead4",
  },
  {
    id: "chat",
    label: "AI Chat",
    title: "HidroAlly Companion",
    caption: "Ask questions about your patterns, triggers, and options by text or voice.",
    src: screenChat,
    alt: "HidroAlly AI Chat screen with personalized quick prompts and voice input",
    frame: "phone",
    objectPosition: "center top",
    glow: "rgba(20, 184, 166, 0.34)",
    accent: "#5eead4",
  },
  {
    id: "report",
    label: "Report",
    title: "Doctor-Ready PDF Summary",
    caption: "Export a structured 5-page clinical summary ready for your next consultation.",
    src: screenReportP1,
    alt: "HidroAlly 5-page Confidential Clinical Summary PDF report first page",
    frame: "report",
    objectPosition: "center top",
    glow: "rgba(129, 140, 248, 0.34)",
    accent: "#c4b5fd",
  },
];

const AUTO_ADVANCE_MS = 4800;

export function ProductShowcase() {
  const reduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);

  const count = SLIDES.length;
  const current = SLIDES[activeIndex];
  const prevSlide = SLIDES[(activeIndex - 1 + count) % count];
  const nextSlide = SLIDES[(activeIndex + 1) % count];
  const isPlaying = !paused && !hovered && !reduced;

  const goTo = useCallback(
    (targetIdx: number, dir?: 1 | -1) => {
      const normalized = ((targetIdx % count) + count) % count;
      if (normalized === activeIndex) return;
      if (dir) {
        setDirection(dir);
      } else {
        const forwardDist = (normalized - activeIndex + count) % count;
        setDirection(forwardDist <= count / 2 ? 1 : -1);
      }
      setActiveIndex(normalized);
    },
    [activeIndex, count],
  );

  const stepNext = useCallback(() => goTo(activeIndex + 1, 1), [activeIndex, goTo]);
  const stepPrev = useCallback(() => goTo(activeIndex - 1, -1), [activeIndex, goTo]);

  // Smooth auto-advance sequence; stops on hover, pause, or reduced motion.
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setTimeout(stepNext, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, isPlaying, stepNext]);

  // Keep the active selector button gently scrolled into view inside the horizontal strip.
  useEffect(() => {
    const strip = tabsRef.current;
    if (!strip) return;
    const btn = strip.querySelector<HTMLButtonElement>(`[data-showcase-tab="${current.id}"]`);
    if (!btn) return;
    const left = btn.offsetLeft - strip.clientWidth / 2 + btn.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: reduced ? "auto" : "smooth" });
  }, [current.id, reduced]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
    if (dx < 0) stepNext();
    else stepPrev();
  };

  return (
    <div
      className="relative flex flex-col items-center w-full select-none"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-roledescription="carousel"
      aria-label="HidroAlly app preview showcase"
    >
      {/* Interactive layered stage */}
      <div className="relative flex items-center justify-center w-full h-[470px] sm:h-[520px] lg:h-[540px]">
        {/* Ambient radial light keyed to the active screen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-auto h-[340px] w-[340px] sm:h-[400px] sm:w-[400px] rounded-full blur-[90px] transition-colors duration-700"
          style={{ background: current.glow }}
        />

        {/* Peeking left ghost card (desktop & wide tablets) */}
        <button
          type="button"
          onClick={stepPrev}
          aria-label={`View previous screen: ${prevSlide.title}`}
          className="hidden sm:flex group absolute left-2 lg:left-0 xl:left-4 z-10 w-[160px] lg:w-[178px] aspect-[9/19] rounded-[26px] border border-white/15 bg-[#0f0a1e] p-[6px] shadow-2xl opacity-45 hover:opacity-75 transition-all duration-300 -rotate-6 -translate-y-1 hover:-translate-y-2 hover:-rotate-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 cursor-pointer overflow-hidden"
        >
          <div className="relative w-full h-full rounded-[20px] overflow-hidden bg-slate-950">
            <img
              src={prevSlide.src}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090612]/80 via-[#090612]/25 to-[#090612]/35 group-hover:opacity-60 transition-opacity" />
            <span className="absolute bottom-3 inset-x-2 text-[11px] font-semibold text-white/90 text-center truncate">
              {prevSlide.label}
            </span>
          </div>
        </button>

        {/* Peeking right ghost card (desktop & wide tablets) */}
        <button
          type="button"
          onClick={stepNext}
          aria-label={`View next screen: ${nextSlide.title}`}
          className="hidden sm:flex group absolute right-2 lg:right-0 xl:right-4 z-10 w-[160px] lg:w-[178px] aspect-[9/19] rounded-[26px] border border-white/15 bg-[#0f0a1e] p-[6px] shadow-2xl opacity-45 hover:opacity-75 transition-all duration-300 rotate-6 -translate-y-1 hover:-translate-y-2 hover:rotate-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 cursor-pointer overflow-hidden"
        >
          <div className="relative w-full h-full rounded-[20px] overflow-hidden bg-slate-950">
            <img
              src={nextSlide.src}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090612]/80 via-[#090612]/25 to-[#090612]/35 group-hover:opacity-60 transition-opacity" />
            <span className="absolute bottom-3 inset-x-2 text-[11px] font-semibold text-white/90 text-center truncate">
              {nextSlide.label}
            </span>
          </div>
        </button>

        {/* Dominant center showcase frame */}
        <div className="relative z-20 flex items-center justify-center w-full h-full px-4">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={current.id}
              initial={
                reduced
                  ? false
                  : { opacity: 0, x: direction > 0 ? 34 : -34, scale: 0.96 }
              }
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={
                reduced
                  ? undefined
                  : { opacity: 0, x: direction > 0 ? -34 : 34, scale: 0.96 }
              }
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-center"
            >
              {current.frame === "phone" && (
                <div className="relative w-[228px] sm:w-[246px] lg:w-[258px] aspect-[9/19.2] rounded-[38px] bg-gradient-to-b from-[#2f2842] via-[#171225] to-[#0f0b1a] p-[8px] shadow-[0_28px_70px_-14px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.16)]">
                  {/* Subtle titanium earpiece notch */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[14px] left-1/2 -translate-x-1/2 z-20 h-[5px] w-[52px] rounded-full bg-black/70 ring-1 ring-white/10"
                  />
                  {/* Screen surface */}
                  <div className="relative w-full h-full rounded-[30px] overflow-hidden bg-[#0c0817]">
                    <img
                      src={current.src}
                      alt={current.alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      style={{ objectPosition: current.objectPosition ?? "center top" }}
                    />
                  </div>
                </div>
              )}

              {current.frame === "sheet" && (
                <div className="relative w-[290px] sm:w-[330px] lg:w-[356px] rounded-[24px] bg-[#f8f7f2] p-2.5 shadow-[0_28px_70px_-14px_rgba(0,0,0,0.82),0_0_0_1px_rgba(255,255,255,0.18)]">
                  <div className="w-full overflow-hidden rounded-[16px] bg-white">
                    <img
                      src={current.src}
                      alt={current.alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto block"
                    />
                  </div>
                </div>
              )}

              {current.frame === "report" && (
                <div className="relative w-[286px] sm:w-[322px] lg:w-[346px] rounded-[16px] bg-white p-1.5 shadow-[0_28px_70px_-14px_rgba(0,0,0,0.84),0_0_0_1px_rgba(255,255,255,0.22)]">
                  <div className="relative w-full overflow-hidden rounded-[11px] bg-white">
                    <img
                      src={current.src}
                      alt={current.alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto block"
                    />
                  </div>
                  <div className="mt-1.5 px-2 pb-0.5 flex items-center justify-between text-[10px] font-medium text-slate-500">
                    <span>Clinical Summary PDF</span>
                    <span className="tabular-nums">Page 1 of 5</span>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Caption + step controls */}
      <div className="mt-3 w-full max-w-[460px] px-2 text-center">
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={stepPrev}
            aria-label="Previous screen"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 hover:bg-white/12 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold tracking-tight text-white">
              <span className="tabular-nums mr-1.5" style={{ color: current.accent }}>
                {String(activeIndex + 1).padStart(2, "0")}/{String(count).padStart(2, "0")}
              </span>
              {current.title}
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-violet-100/70">
              {current.caption}
            </p>
          </div>

          <button
            type="button"
            onClick={stepNext}
            aria-label="Next screen"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/85 hover:bg-white/12 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Clean single-row chapter tabs with active progress underline */}
        <div className="mt-3 flex items-center gap-2">
          <div
            ref={tabsRef}
            className="flex flex-1 flex-nowrap items-center gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="Select app screen"
          >
            {SLIDES.map((slide, i) => {
              const active = i === activeIndex;
              return (
                <button
                  key={slide.id}
                  data-showcase-tab={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => goTo(i)}
                  className={`relative shrink-0 whitespace-nowrap rounded-lg px-2.5 py-2 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                    active ? "text-white bg-white/10" : "text-violet-100/60 hover:text-white/90 hover:bg-white/5"
                  }`}
                >
                  {slide.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0.5 left-2 right-2 h-[2px] overflow-hidden rounded-full bg-white/15"
                    >
                      <motion.span
                        key={`${slide.id}-${isPlaying ? "run" : "hold"}`}
                        className="block h-full origin-left rounded-full"
                        style={{ background: slide.accent }}
                        initial={{ scaleX: isPlaying ? 0 : 1 }}
                        animate={{ scaleX: 1 }}
                        transition={
                          isPlaying
                            ? { duration: AUTO_ADVANCE_MS / 1000, ease: "linear" }
                            : { duration: 0.2 }
                        }
                      />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Resume slideshow" : "Pause slideshow"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-violet-100/75 hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ProductShowcase;
