import playbookCover from "@/assets/treatment-discussion-playbook.jpg";
/**
 * Insights.tsx (Care Guide)
 * Redesigned with uppercase styled Cormorant Garamond headers, deep purple hero banner,
 * light ash background for pattern reading and clinical evidence cards (side-by-side 2-column grid),
 * and dynamic log-driven personalization.
 */
import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText, HeartPulse, MessageCircle, Download, Clock, Sparkles
} from "lucide-react";
import { Button } from "@/components/ui/button";
import AppLayout from "@/components/layout/AppLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useEngagement } from "@/hooks/useEngagement";
import { useEpisodes } from "@/hooks/useEpisodes";
import { TRIGGER_INDEX, type UserProfileInput } from "@/features/insights/insightEngine";
import {
  buildInsightsViewModel, plain, type UserProfileInput as AnalyticsProfile,
} from "@/features/insights/insightsAnalytics";
import { downloadClinicalReport, patientFromProfile } from "@/features/insights/clinicalReportPdf";
import { buildGuide, GUIDE_SOURCES, TELL_YOUR_DERMATOLOGIST } from "@/features/insights/treatmentGuide";
import { AREA_CARE, AREA_CARE_DEFAULT } from "@/features/insights/areaCare";
import { buildSamplePreviewEpisodes, selectEpisodeRows } from "@/features/insights/samplePreviewData";

const DISPLAY = "'Fraunces', Georgia, serif";
const EDITORIAL = "'Cormorant Garamond', Georgia, serif";
const BODY = "'DM Sans', system-ui, sans-serif";
const INK = "var(--care-lagoon-ink)";

const Panel = ({ children, className = "", style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) => (
  <section className={`rounded-[28px] bg-[var(--care-tone-19)] backdrop-blur-md border border-[var(--care-paper)] shadow-[var(--care-tone-113)] p-6 sm:p-8 ${className}`} style={style}>
    {children}
  </section>
);

const Eyebrow = ({ children, light }: { children: React.ReactNode; light?: boolean }) => (
  <p className="text-xs font-semibold tracking-normal uppercase text-center" style={{ color: light ? "var(--care-tone-115)" : "var(--care-teal-700)", fontFamily: BODY }}>{children}</p>
);

const declaredFrom = (d?: string | null): UserProfileInput["declaredType"] =>
  /primary/i.test(d || "") ? "primary" : /secondary/i.test(d || "") ? "secondary" : "unsure";


function MedicalTextbook({ guide }: { guide: any }) {
  const [isOpen, setIsOpen] = useState(false);
  const [page, setPage] = useState(0); // 0 to 4
  // The sheet that is mid-turn: the page being lifted away (next) or laid back down (prev).
  const [turn, setTurn] = useState<{ sheet: number; dir: "next" | "prev" } | null>(null);
  const [opening, setOpening] = useState(false);
  const animating = turn !== null;
  const prefersStill = () =>
    typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const openBook = () => {
    if (opening) return;
    if (prefersStill()) { setIsOpen(true); return; }
    setOpening(true);
    setTimeout(() => { setIsOpen(true); setOpening(false); }, 650);
  };

  const changePage = (nextPage: number) => {
    if (nextPage === page || animating) return;
    if (prefersStill()) { setPage(nextPage); return; }
    if (nextPage > page) {
      setTurn({ sheet: page, dir: "next" });
      setPage(nextPage);
      setTimeout(() => setTurn(null), 700);
    } else {
      setTurn({ sheet: nextPage, dir: "prev" });
      setTimeout(() => { setPage(nextPage); setTurn(null); }, 700);
    }
  };

  const tabs = ["Palms", "Face", "Feet & Soles", "Chest", "Checklist"];

  const renderPage = (p: number) => (
    <>
              {p === 0 && (
                <div className="space-y-5">
                  <div className="border-b border-[var(--care-tone-88)] pb-4">
                    <span className="text-xs uppercase tracking-normal font-bold text-[color:var(--care-amber-800)]">Zone 1 · Palms & Hands</span>
                    <h3 className="text-2xl sm:text-3xl font-bold text-[var(--care-blueGray-900)] mt-1" style={{ fontFamily: DISPLAY, fontSize: 28 }}>Palmar Hyperhidrosis Options</h3>
                    <p className="text-base text-[color:var(--care-coolGray-700)] mt-1 book-text-body">Review these clinical treatment tiers with your dermatologist during your consultation.</p>
                  </div>
                  <div className="space-y-4">
                    {guide.areas.find((a: any) => /palm/i.test(a.cluster) || /hand/i.test(a.cluster))?.options.map((o: any, i: number) => (
                      <div key={o.name} className="p-5 rounded-2xl bg-[var(--care-tone-121)] border border-[var(--care-tone-122)] shadow-sm">
                        <div className="flex items-start gap-4">
                          <span className="w-7 h-7 rounded-full bg-[var(--care-amber-900)] text-[color:var(--care-paper)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-sm">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-[var(--care-blueGray-900)] text-lg">{o.name}</p>
                            <p className="book-text-body mt-1 text-[var(--care-blueGray-800)]">{plain(o.plain)}</p>
                            <p className="text-[14px] font-bold text-[var(--care-amber-800)] mt-2 italic bg-[var(--care-tone-90)] p-2.5 rounded-xl border border-[var(--care-tone-91)] inline-block">
                              Ask your doctor: {o.ask}
                            </p>
                          </div>
                        </div>
                      </div>
                    )) || <p className="book-text-body text-[color:var(--care-coolGray-700)]">Standard palmar protocols apply. Discuss prescription antiperspirants, iontophoresis, and botulinum toxin with your specialist.</p>}
                  </div>
                </div>
              )}

              {p === 1 && (
                <div className="space-y-5">
                  <div className="border-b border-[var(--care-tone-88)] pb-4">
                    <span className="text-xs uppercase tracking-normal font-bold text-[color:var(--care-amber-800)]">Zone 2 · Face & Cranial</span>
                    <h3 className="text-2xl sm:text-3xl font-bold text-[var(--care-blueGray-900)] mt-1" style={{ fontFamily: DISPLAY, fontSize: 28 }}>Facial & Cranial Protocols</h3>
                    <p className="text-base text-[color:var(--care-coolGray-700)] mt-1 book-text-body">Specialized considerations for facial sweating and sensitive skin zones.</p>
                  </div>
                  <div className="space-y-4">
                    {guide.areas.find((a: any) => /face/i.test(a.cluster))?.options.map((o: any, i: number) => (
                      <div key={o.name} className="p-5 rounded-2xl bg-[var(--care-tone-121)] border border-[var(--care-tone-122)] shadow-sm">
                        <div className="flex items-start gap-4">
                          <span className="w-7 h-7 rounded-full bg-[var(--care-amber-900)] text-[color:var(--care-paper)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-sm">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-[var(--care-blueGray-900)] text-lg">{o.name}</p>
                            <p className="book-text-body mt-1 text-[var(--care-blueGray-800)]">{plain(o.plain)}</p>
                            <p className="text-[14px] font-bold text-[var(--care-amber-800)] mt-2 italic bg-[var(--care-tone-90)] p-2.5 rounded-xl border border-[var(--care-tone-91)] inline-block">
                              Ask your doctor: {o.ask}
                            </p>
                          </div>
                        </div>
                      </div>
                    )) || <p className="book-text-body text-[color:var(--care-coolGray-700)]">Discuss topical glycopyrrolate wipes or systemic options suitable for facial hyperhidrosis.</p>}
                  </div>
                </div>
              )}

              {p === 2 && (
                <div className="space-y-5">
                  <div className="border-b border-[var(--care-tone-88)] pb-4">
                    <span className="text-xs uppercase tracking-normal font-bold text-[color:var(--care-amber-800)]">Zone 3 · Feet & Soles</span>
                    <h3 className="text-2xl sm:text-3xl font-bold text-[var(--care-blueGray-900)] mt-1" style={{ fontFamily: DISPLAY, fontSize: 28 }}>Plantar (Feet) Management</h3>
                    <p className="text-base text-[color:var(--care-coolGray-700)] mt-1 book-text-body">Protocols for soles, footwear compatibility, and iontophoresis success.</p>
                  </div>
                  <div className="space-y-4">
                    {guide.areas.find((a: any) => /feet/i.test(a.cluster) || /sole/i.test(a.cluster))?.options.map((o: any, i: number) => (
                      <div key={o.name} className="p-5 rounded-2xl bg-[var(--care-tone-121)] border border-[var(--care-tone-122)] shadow-sm">
                        <div className="flex items-start gap-4">
                          <span className="w-7 h-7 rounded-full bg-[var(--care-amber-900)] text-[color:var(--care-paper)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-sm">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-[var(--care-blueGray-900)] text-lg">{o.name}</p>
                            <p className="book-text-body mt-1 text-[var(--care-blueGray-800)]">{plain(o.plain)}</p>
                            <p className="text-[14px] font-bold text-[var(--care-amber-800)] mt-2 italic bg-[var(--care-tone-90)] p-2.5 rounded-xl border border-[var(--care-tone-91)] inline-block">
                              Ask your doctor: {o.ask}
                            </p>
                          </div>
                        </div>
                      </div>
                    )) || <p className="book-text-body text-[color:var(--care-coolGray-700)]">Plantar hyperhidrosis often responds well to high-strength aluminum chloride or specialized foot iontophoresis trays.</p>}
                  </div>
                </div>
              )}

              {p === 3 && (
                <div className="space-y-5">
                  <div className="border-b border-[var(--care-tone-88)] pb-4">
                    <span className="text-xs uppercase tracking-normal font-bold text-[color:var(--care-amber-800)]">Zone 4 · Chest & Trunk</span>
                    <h3 className="text-2xl sm:text-3xl font-bold text-[var(--care-blueGray-900)] mt-1" style={{ fontFamily: DISPLAY, fontSize: 28 }}>Truncal & Chest Care</h3>
                    <p className="text-base text-[color:var(--care-coolGray-700)] mt-1 book-text-body">Underlying cause checks and specialized topical care protocols.</p>
                  </div>
                  <div className="space-y-4">
                    {guide.areas.find((a: any) => /chest/i.test(a.cluster) || /trunk/i.test(a.cluster))?.options.map((o: any, i: number) => (
                      <div key={o.name} className="p-5 rounded-2xl bg-[var(--care-tone-121)] border border-[var(--care-tone-122)] shadow-sm">
                        <div className="flex items-start gap-4">
                          <span className="w-7 h-7 rounded-full bg-[var(--care-amber-900)] text-[color:var(--care-paper)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-sm">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-[var(--care-blueGray-900)] text-lg">{o.name}</p>
                            <p className="book-text-body mt-1 text-[var(--care-blueGray-800)]">{plain(o.plain)}</p>
                            <p className="text-[14px] font-bold text-[var(--care-amber-800)] mt-2 italic bg-[var(--care-tone-90)] p-2.5 rounded-xl border border-[var(--care-tone-91)] inline-block">
                              Ask your doctor: {o.ask}
                            </p>
                          </div>
                        </div>
                      </div>
                    )) || <p className="book-text-body text-[color:var(--care-coolGray-700)]">Ensure any secondary causes of truncal sweating are evaluated by your physician.</p>}
                  </div>
                </div>
              )}

              {p === 4 && (
                <div className="space-y-5">
                  <div className="border-b border-[var(--care-tone-88)] pb-4">
                    <span className="text-xs uppercase tracking-normal font-bold text-[color:var(--care-amber-800)]">Pre-Visit Checklist</span>
                    <h3 className="text-2xl sm:text-3xl font-bold text-[var(--care-blueGray-900)] mt-1" style={{ fontFamily: DISPLAY, fontSize: 28 }}>Tell Your Dermatologist</h3>
                    <p className="text-base text-[color:var(--care-coolGray-700)] mt-1 book-text-body">Crucial medical history and safety checklist for your dermatologist visit.</p>
                  </div>
                  <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-[var(--care-tone-90)] border border-[var(--care-amber-200)] shadow-sm">
                      <ul className="space-y-3 pl-5 list-disc book-text-body text-[var(--care-blueGray-800)] font-medium">
                        {TELL_YOUR_DERMATOLOGIST.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>
                    {guide.areas.filter((a: any) => !/palm|hand|face|feet|sole|chest|trunk/i.test(a.cluster)).map((a: any) => (
                      <section key={a.cluster} className="py-4 border-t border-border">
                        <h4 className="text-xl font-bold">{a.title}</h4><p>{a.intro}</p>
                        {a.options.map((o: any) => <div key={o.name} className="mt-4"><p className="font-bold">{o.name}</p><p>{plain(o.plain)}</p><p className="mt-2 italic">Ask your doctor: {o.ask}</p></div>)}
                      </section>
                    ))}
                    <p className="text-xs text-[color:var(--care-coolGray-500)] italic mt-6">{GUIDE_SOURCES}</p>
                  </div>
                </div>
              )}
    </>
  );

  return (
    <div className="book-perspective w-full max-w-4xl mx-auto my-8" style={{ fontFamily: BODY }}>


      {!isOpen ? (
        <div className="relative w-full max-w-md mx-auto">
          <div aria-hidden="true" className="care-cover-firstpage absolute inset-0 rounded-2xl" />
        <Button variant="care"
          aria-label="Open Treatment Discussion Playbook"
          aria-expanded={isOpen}
          onClick={openBook}
          className={`relative rounded-2xl overflow-hidden shadow-[var(--care-tone-114)] cursor-pointer transition-transform hover:scale-[1.01] block w-full p-0 border border-[var(--care-tone-81)] group ${opening ? "care-cover-opening" : ""}`}
        >
          <img
            src={playbookCover}
            alt="Treatment Discussion Playbook Cover"
            width={900}
            height={1200}
            className="w-full h-auto aspect-[3/4] object-cover rounded-2xl shadow-2xl"
          />
          <div className={`absolute inset-x-0 bottom-6 flex justify-center pointer-events-none ${opening ? "opacity-0" : ""}`}>
            <span className="px-5 py-2.5 rounded-full bg-[var(--care-amber-500)] text-[color:var(--care-amber-950)] font-bold text-sm shadow-xl animate-bounce border border-[var(--care-amber-300)]">
              📖 Tap Cover to Open Guide
            </span>
          </div>
        </Button>
        </div>
      ) : (
        <div className="hardcover-shell relative care-book-reveal">
          <div className="relative rounded-2xl bg-[var(--care-tone-116)] border border-[var(--care-tone-117)] shadow-2xl overflow-hidden stacked-pages">

            <div className="bg-[var(--care-tone-118)] border-b border-[var(--care-tone-117)] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-[var(--care-amber-900)] text-[color:var(--care-amber-100)] flex items-center justify-center font-bold text-base shadow-sm">📖</span>
                <div>
                  <h4 className="font-bold text-[var(--care-blueGray-900)] text-base" style={{ fontFamily: DISPLAY, fontSize: 20 }}>Treatment Discussion Playbook</h4>
                  <p className="text-xs text-[color:var(--care-coolGray-600)] font-medium">Chapter {page + 1} of 5 · Hardcover Edition</p>
                </div>
              </div>

              <div className="flex w-full flex-wrap items-center gap-6 pb-1 sm:pb-0">
                {tabs.map((tab, idx) => (
                  <Button variant="care"
                    key={tab}
                    onClick={() => changePage(idx)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                      page === idx
                        ? "bg-[var(--care-amber-900)] text-[color:var(--care-amber-50)] shadow-md scale-105"
                        : "bg-[var(--care-tone-119)] text-[color:var(--care-coolGray-700)] hover:bg-[var(--care-tone-120)]"
                    }`}
                  >
                    {tab}
                  </Button>
                ))}
                <Button variant="care"
                  onClick={() => setIsOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--care-coolGray-200)] text-[color:var(--care-coolGray-700)] hover:bg-[var(--care-coolGray-300)] ml-2 shadow-sm"
                >
                  Close Book
                </Button>
              </div>
            </div>

            <div className="relative">
              <div className="p-6 sm:p-10 min-h-[460px]">{renderPage(page)}</div>
              {turn && (
                <div
                  aria-hidden="true"
                  className={`care-page-leaf p-6 sm:p-10 ${turn.dir === "next" ? "care-page-leaf-next" : "care-page-leaf-prev"}`}
                >
                  {renderPage(turn.sheet)}
                </div>
              )}
            </div>

            <div className="bg-[var(--care-tone-118)] border-t border-[var(--care-tone-117)] px-4 sm:px-10 py-5 flex flex-wrap gap-6 items-center justify-between">
              <Button variant="care"
                onClick={() => changePage(Math.max(0, page - 1))}
                disabled={page === 0 || animating}
                className="px-6 py-3 rounded-2xl bg-[var(--care-paper)] border border-[var(--care-tone-117)] text-[color:var(--care-coolGray-900)] text-[15px] font-semibold disabled:opacity-40 shadow-sm hover:bg-[var(--care-coolGray-50)] transition-all active:scale-95"
              >
                ← Previous Page
              </Button>
              <span className="text-xs font-bold text-[color:var(--care-coolGray-700)] uppercase tracking-normal hidden sm:inline">
                {tabs[page]} · Page {page + 1} of 5
              </span>
              <Button variant="care"
                onClick={() => changePage(Math.min(4, page + 1))}
                disabled={page === 4 || animating}
                className="px-6 py-3 rounded-2xl bg-[var(--care-amber-900)] text-[color:var(--care-amber-50)] text-[15px] font-semibold disabled:opacity-40 shadow-md hover:bg-[var(--care-amber-800)] transition-all active:scale-95"
              >
                Next Page →
              </Button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

// ── Bespoke 3D-Style Emblems ──
const HeartPrismEmblem = () => (
  <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 drop-shadow-md">
    <defs>
      <linearGradient id="heartFramePink" x1="10" y1="5" x2="54" y2="59" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-pink-400)" />
        <stop offset="50%" stopColor="var(--care-pink-600)" />
        <stop offset="100%" stopColor="var(--care-pink-800)" />
      </linearGradient>
      <linearGradient id="goldBezel" x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-yellow-200)" />
        <stop offset="50%" stopColor="var(--care-amber-500)" />
        <stop offset="100%" stopColor="var(--care-amber-700)" />
      </linearGradient>
      <linearGradient id="glassInnerPink" x1="20" y1="16" x2="44" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-rose-400)" stopOpacity="0.85" />
        <stop offset="100%" stopColor="var(--care-rose-800)" stopOpacity="0.95" />
      </linearGradient>
      <linearGradient id="prismGold" x1="26" y1="22" x2="38" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-amber-100)" />
        <stop offset="100%" stopColor="var(--care-amber-500)" />
      </linearGradient>
    </defs>
    <path d="M32 54C32 54 54 39 54 25C54 16.5 47.5 10 39 10C33.5 10 28.5 13 32 18C35.5 13 30.5 10 25 10C16.5 10 10 16.5 10 25C10 39 32 54 32 54Z" fill="url(#heartFramePink)" stroke="var(--care-rose-900)" strokeWidth="2" />
    <path d="M32 48C32 48 48 36 48 24C48 18 43 14 37 14C33.5 14 30.5 16 32 20C33.5 16 30.5 14 27 14C21 14 16 18 16 24C16 36 32 48 32 48Z" fill="url(#glassInnerPink)" stroke="url(#goldBezel)" strokeWidth="2.5" />
    <polygon points="32,20 40,38 24,38" fill="url(#prismGold)" opacity="0.95" />
    <polygon points="32,20 40,38 32,34" fill="var(--care-paper)" opacity="0.4" />
    <circle cx="23" cy="28" r="1.5" fill="var(--care-yellow-200)" />
    <circle cx="41" cy="29" r="1.2" fill="var(--care-yellow-200)" />
  </svg>
);

const SparkleEmblem = () => (
  <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 drop-shadow-md">
    <defs>
      <linearGradient id="sparkleRim" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-violet-500)" />
        <stop offset="50%" stopColor="var(--care-violet-600)" />
        <stop offset="100%" stopColor="var(--care-violet-800)" />
      </linearGradient>
      <linearGradient id="sparkleCore" x1="20" y1="20" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-violet-200)" />
        <stop offset="100%" stopColor="var(--care-violet-300)" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="26" fill="url(#sparkleRim)" stroke="var(--care-violet-100)" strokeWidth="2" />
    <circle cx="32" cy="32" r="20" fill="url(#sparkleCore)" stroke="var(--care-violet-700)" strokeWidth="1.5" />
    <path d="M32 20V44M20 32H44M24 24L40 40M40 24L24 40" stroke="var(--care-violet-800)" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const TriggerDialEmblem = () => (
  <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 drop-shadow-md">
    <defs>
      <linearGradient id="dialRimDeepPink" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-rose-400)" />
        <stop offset="50%" stopColor="var(--care-rose-600)" />
        <stop offset="100%" stopColor="var(--care-rose-900)" />
      </linearGradient>
      <linearGradient id="dialFace" x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-rose-50)" />
        <stop offset="100%" stopColor="var(--care-rose-100)" />
      </linearGradient>
      <linearGradient id="wavePink" x1="16" y1="32" x2="48" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-rose-600)" />
        <stop offset="50%" stopColor="var(--care-pink-700)" />
        <stop offset="100%" stopColor="var(--care-pink-800)" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="26" fill="url(#dialRimDeepPink)" stroke="var(--care-rose-300)" strokeWidth="2" />
    <circle cx="32" cy="32" r="21" fill="url(#dialFace)" stroke="var(--care-rose-500)" strokeWidth="1.5" />
    <circle cx="32" cy="32" r="14" stroke="var(--care-rose-300)" strokeWidth="0.8" strokeDasharray="3 3" opacity="0.6" />
    <path d="M16 32H24L28 20L36 44L40 28L44 32H48" stroke="url(#wavePink)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="36" cy="44" r="2.5" fill="var(--care-pink-700)" />
  </svg>
);

const HydroShieldEmblem = () => (
  <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 drop-shadow-md">
    <defs>
      <linearGradient id="shieldRim" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-lightBlue-400)" />
        <stop offset="50%" stopColor="var(--care-lightBlue-600)" />
        <stop offset="100%" stopColor="var(--care-lightBlue-700)" />
      </linearGradient>
      <linearGradient id="shieldBody" x1="14" y1="12" x2="50" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-lightBlue-100)" />
        <stop offset="100%" stopColor="var(--care-lightBlue-200)" />
      </linearGradient>
      <linearGradient id="dropGrad" x1="32" y1="20" x2="32" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="var(--care-lightBlue-300)" />
        <stop offset="50%" stopColor="var(--care-lightBlue-500)" />
        <stop offset="100%" stopColor="var(--care-lightBlue-600)" />
      </linearGradient>
    </defs>
    <path d="M32 8L52 16V30C52 43 43 52 32 58C21 52 12 43 12 30V16L32 8Z" fill="url(#shieldRim)" stroke="var(--care-lightBlue-100)" strokeWidth="2" />
    <path d="M32 12L48 18.5V30C48 40.5 40 48.5 32 53.5C24 48.5 16 40.5 16 30V18.5L32 12Z" fill="url(#shieldBody)" />
    <path d="M32 20C32 20 24 31 24 37C24 41.4 27.6 45 32 45C36.4 45 40 41.4 40 37C40 31 32 20 32 20Z" fill="url(#dropGrad)" />
    <path d="M29 34C29 34 30 32 32 31.5" stroke="var(--care-paper)" strokeWidth="2" strokeLinecap="round" />
  </svg>
);


const Insights = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { trackAction } = useEngagement();
  const { episodes: rawEpisodes, loading: episodesLoading } = useEpisodes();
  const [profile, setProfile] = useState<UserProfileInput>({});
  const [profileRow, setProfileRow] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [samplePreview, setSamplePreview] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "1"
  );

  const rows = useMemo(() => selectEpisodeRows(rawEpisodes, Boolean(user), samplePreview), [rawEpisodes, user, samplePreview]);

  useEffect(() => {
    if (document.getElementById("care-guide-fonts")) return;
    const link = document.createElement("link"); link.id = "care-guide-fonts"; link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:wght@500;600&family=Cormorant+Garamond:wght@600;700&display=swap";
    document.head.appendChild(link);
  }, []);
  useEffect(() => { trackAction("growth_radar_views"); }, [trackAction]);

  useEffect(() => {
    (async () => {
      if (!user) { setLoading(false); return; }
      try {
        const q = (supabase as any).from("profiles").select("*");
        const { data } = await q.eq("user_id", user.id).maybeSingle();
        const p = data || (await (supabase as any).from("profiles").select("*").eq("id", user.id).maybeSingle()).data;
        if (p) { setProfile({ declaredType: declaredFrom(p.diagnosis_type ?? p.diagnosis ?? p.hyperhidrosis_type) }); setProfileRow(p); }
      } catch { /* optional */ }
      setLoading(false);
    })();
  }, [user]);

  const vm = useMemo(() => buildInsightsViewModel(rows, profile as AnalyticsProfile), [rows, profile]);
  const guide = useMemo(() => buildGuide({ areas: vm.areas, grade: vm.typical, lean: vm.pattern.lean }), [vm]);

  const shell = (children: React.ReactNode) => (
    <AppLayout>
      <div className="care-page relative isolate w-full min-h-screen pb-28 py-8 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto" style={{ fontFamily: BODY, color: "var(--care-blueGray-800)", backgroundColor: "var(--care-page)" }}>

        {/* Top Page Title Header (Styled Editorial UPPERCASE "CLINICAL CARE GUIDE" in Cormorant Garamond, no duplicates) */}
        <div className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl break-words font-bold tracking-normal text-[var(--care-blueGray-900)] uppercase" style={{ fontFamily: EDITORIAL }}>
            CLINICAL CARE GUIDE
          </h1>
          <p className="text-[15px] sm:text-[16px] mt-2 max-w-2xl mx-auto font-medium text-[var(--care-blueGray-700)]" style={{ fontFamily: BODY }}>
            Personalized clinical pattern reading and daily care guidance based on your logs.
          </p>
        </div>

        <div className="space-y-6">{!user && samplePreview && <p className="text-sm font-semibold text-muted-foreground" role="status">Sample preview · Not your personal health records</p>}{children}</div>
      </div>
    </AppLayout>
  );

  if (loading || episodesLoading) return shell(<div className="py-20 text-center"><div className="mx-auto w-16 h-16 rounded-full bg-[var(--care-purple-100)] animate-pulse" /></div>);

  if (rows.length === 0) return shell(
    <div className="text-center py-16 space-y-4 bg-[var(--care-tone-96)] rounded-[32px] p-8 shadow-sm">
      <div className="text-5xl">🌸</div>
      <h2 className="text-2xl font-bold" style={{ fontFamily: EDITORIAL, fontSize: 28 }}>Your Care Guide is Waiting</h2>
      <p className="text-base max-w-md mx-auto" style={{ color: "var(--care-lagoon-muted)" }}>
        Log your first episode or dry day to unlock personalized clinical insights, trigger management protocols, and doctor discussion guides.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
        <Button variant="care" onClick={() => navigate("/log-episode")} className="px-6 py-3.5 rounded-2xl text-[color:var(--care-paper)] font-semibold shadow-md" style={{ background: "var(--care-purple-900)" }}>
          Log first episode
        </Button>
        {!user && (
          <Button variant="care" onClick={() => setSamplePreview(true)} className="px-6 py-3.5 rounded-2xl font-semibold border border-[var(--care-purple-200)] bg-[var(--care-paper)] text-[color:var(--care-purple-900)] shadow-sm">
            Preview sample care guide
          </Button>
        )}
      </div>
    </div>
  );

  const topTrigger = vm.leader?.id !== "no_clear_trigger" ? vm.leader : null;
  const topArea = vm.areas[0];
  const areaCare = topArea ? (AREA_CARE[topArea.key] ?? AREA_CARE_DEFAULT) : null;

  return shell(
    <>
      {/* Section A: Clinical Care Brief Hero Banner (Deep Purple Gradient: #2E1065 to #581C87 to #3B0764) */}
      <div className="rounded-[32px] p-6 sm:p-8 text-[color:var(--care-paper)] shadow-xl relative overflow-hidden text-center" style={{ background: "linear-gradient(135deg, var(--care-violet-950) 0%, var(--care-purple-900) 55%, var(--care-purple-950) 100%)", border: "1.5px solid var(--care-tone-147)" }}>
        <Eyebrow light>CLINICAL CARE BRIEF</Eyebrow>

        {/* Styled UPPERCASE Editorial Serif Header Typography inside Hero Banner */}
        <div className="mt-2 mb-3">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-normal text-[color:var(--care-paper)] uppercase" style={{ fontFamily: EDITORIAL }}>
            CLINICAL CARE GUIDE
          </h2>
        </div>

        <p className="text-sm sm:text-base text-[color:var(--care-tone-97)] mt-2 max-w-xl mx-auto" style={{ fontFamily: BODY }}>
          {vm.hero.sub}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-6 border-t border-[var(--care-tone-27)]">
          <div className="bg-[var(--care-tone-98)] rounded-2xl p-4 backdrop-blur-sm">
            <div className="text-2xl sm:text-3xl font-bold text-[color:var(--care-paper)]" style={{ fontFamily: EDITORIAL, fontSize: 28 }}>{vm.n}</div>
            <div className="text-xs text-[color:var(--care-purple-200)] uppercase tracking-normal mt-1 font-medium">Total Episodes</div>
          </div>
          <div className="bg-[var(--care-tone-98)] rounded-2xl p-4 backdrop-blur-sm">
            <div className="text-2xl sm:text-3xl font-bold text-[color:var(--care-paper)]" style={{ fontFamily: EDITORIAL, fontSize: 28 }}>
              {vm.typical ? `HDSS ${vm.typical}` : "N/A"}
            </div>
            <div className="text-xs text-[color:var(--care-purple-200)] uppercase tracking-normal mt-1 font-medium">Typical Severity</div>
          </div>
          <div className="bg-[var(--care-tone-98)] rounded-2xl p-4 backdrop-blur-sm">
            <div className="text-2xl sm:text-3xl font-bold text-[color:var(--care-paper)] whitespace-normal break-words px-2" style={{ fontFamily: EDITORIAL, fontSize: 28 }}>
              {topTrigger ? topTrigger.label : "General"}
            </div>
            <div className="text-xs text-[color:var(--care-purple-200)] uppercase tracking-normal mt-1 font-medium">Primary Trigger</div>
          </div>
        </div>
      </div>

      {/* Sections B1 & B2: HidroAlly Pattern Reading & Clinical Evidence as Two Balanced Cards side-by-side with Light Ash background */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Card 1: HidroAlly Pattern Reading Summary */}
        <Panel style={{ background: "var(--care-tone-148)", border: "1.5px solid var(--care-blueGray-200)" }}>
          <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-4">
            <HeartPrismEmblem />
            <div>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <Eyebrow>HIDROALLY PATTERN READING</Eyebrow>
                {vm.pattern.confidence !== "none" && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--care-pink-100)] font-bold text-[color:var(--care-pink-800)]">
                    {vm.pattern.confidence} confidence
                  </span>
                )}
              </div>
              <h3 className="text-xl sm:text-2xl font-bold mt-1 text-[var(--care-blueGray-900)]" style={{ fontFamily: EDITORIAL, fontSize: 28 }}>
                {vm.pattern.title}
              </h3>
              <p className="text-[15px] sm:text-[16px] leading-relaxed mt-2 text-[var(--care-blueGray-800)]">
                {vm.pattern.body}
              </p>
            </div>
          </div>
        </Panel>

        {/* Card 2: Clinical Evidence & Support */}
        <Panel style={{ background: "var(--care-tone-148)", border: "1.5px solid var(--care-blueGray-200)" }}>
          <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-4">
            <SparkleEmblem />
            <div>
              <Eyebrow>CLINICAL EVIDENCE & SUPPORT</Eyebrow>
              <h3 className="text-xl sm:text-2xl font-bold mt-1 text-[var(--care-blueGray-900)]" style={{ fontFamily: EDITORIAL, fontSize: 28 }}>
                Logged Focal Patterns
              </h3>
              {[...vm.pattern.support, ...vm.pattern.flags].length > 0 ? (
                <ul className="list-disc pl-5 mt-3 space-y-1.5 text-[15px] sm:text-[16px] text-[var(--care-blueGray-800)] text-left">
                  {[...vm.pattern.support, ...vm.pattern.flags].map(x => (
                    <li key={x}>{plain(x)}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[15px] sm:text-[16px] leading-relaxed mt-2 text-[var(--care-blueGray-800)]">
                  Continue logging episodes and dry days to enrich your personal pattern evidence breakdown.
                </p>
              )}
              <p className="text-xs text-[color:var(--care-coolGray-500)] mt-3 italic">
                Generated for educational tracking. Not a formal medical diagnosis.
              </p>
            </div>
          </div>
        </Panel>

      </div>

      {/* Section C: Tailored Daily Care & Prevention Protocol (2-column grid) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Card 1: Managing [Top Trigger] with Light Pink Background & Deep Pink Icon */}
        <Panel style={{ background: "linear-gradient(145deg, var(--care-tone-149) 0%, var(--care-rose-100) 100%)", border: "1.5px solid var(--care-pink-200)" }}>
          <div className="text-center sm:text-left">
            <div className="flex justify-center sm:justify-start mb-3">
              <TriggerDialEmblem />
            </div>
            <h3 className="text-xl font-bold text-[var(--care-blueGray-900)] whitespace-normal break-words uppercase tracking-normal" style={{ fontFamily: EDITORIAL, fontSize: 26 }}>
              {topTrigger ? `MANAGING ${topTrigger.label.toUpperCase()}` : "TRIGGER PREVENTION"}
            </h3>
            <p className="text-sm text-[color:var(--care-tone-102)] mt-0.5 font-bold">
              {topTrigger ? "Your #1 recorded trigger factor" : "General trigger guidance"}
            </p>
            <div className="mt-4 space-y-3 text-[15px] sm:text-[16px] text-[var(--care-blueGray-800)]">
              {topTrigger && TRIGGER_INDEX[topTrigger.id] ? (
                <>
                  <div className="p-4 rounded-2xl bg-[var(--care-tone-19)] border border-[var(--care-pink-200)] shadow-sm">
                    <p className="font-bold text-[color:var(--care-pink-950)] mb-1">What happens:</p>
                    <p className="leading-relaxed">{plain(TRIGGER_INDEX[topTrigger.id].why)}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[var(--care-tone-19)] shadow-sm border border-[var(--care-pink-100)]">
                    <p className="font-bold text-[var(--care-blueGray-900)] mb-1">Pre-emptive steps to try:</p>
                    <ul className="space-y-1.5 pl-4 list-disc text-[var(--care-blueGray-800)]">
                      {TRIGGER_INDEX[topTrigger.id].relief.slice(0, 2).map((r, i) => (
                        <li key={i} className="leading-relaxed">{plain(r)}</li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <p>Log more episodes with specific triggers to unlock tailored pre-emptive care advice.</p>
              )}
            </div>
          </div>
        </Panel>

        {/* Card 2: Caring for Primary Zone */}
        <Panel style={{ background: "var(--care-green-50)", border: "1px solid var(--care-green-200)" }}>
          <div className="text-center sm:text-left">
            <div className="flex justify-center sm:justify-start mb-3">
              <HydroShieldEmblem />
            </div>
            <h3 className="text-xl font-bold text-[var(--care-blueGray-900)] whitespace-normal break-words uppercase tracking-normal" style={{ fontFamily: EDITORIAL, fontSize: 26 }}>
              {topArea ? `CARING FOR ${topArea.label.toUpperCase()}` : "ZONE CARE PROTOCOLS"}
            </h3>
            <p className="text-sm text-[color:var(--care-tone-105)] mt-0.5 font-bold">
              {topArea ? "Primary affected body area" : "General skin barrier care"}
            </p>
            <div className="mt-4 space-y-3 text-[15px] sm:text-[16px] text-[var(--care-blueGray-800)]">
              {areaCare ? (
                <>
                  <div className="p-4 rounded-2xl bg-[var(--care-tone-107)] border border-[var(--care-tone-109)] shadow-sm">
                    <p className="font-bold text-[color:var(--care-emerald-950)] mb-1">Daily Care Routine:</p>
                    <ul className="space-y-1.5 pl-4 list-disc text-[color:var(--care-emerald-950)]">
                      {areaCare.care.slice(0, 2).map((c, i) => (
                        <li key={i} className="leading-relaxed">{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 rounded-2xl bg-[var(--care-paper)] shadow-sm border border-[var(--care-emerald-100)]">
                    <p className="font-bold text-[var(--care-blueGray-900)] mb-1">Before it strikes:</p>
                    <ul className="space-y-1.5 pl-4 list-disc text-[var(--care-blueGray-800)]">
                      {areaCare.prevent.slice(0, 2).map((p, i) => (
                        <li key={i} className="leading-relaxed">{p}</li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <p>Log body areas during episodes to receive tailored zone care protocols.</p>
              )}
            </div>
          </div>
        </Panel>

      </div>

      {/* Section D: Golden-Brown Textbook with User's Exact Cover Image & 850ms 3D Page Turn */}
      <p className="text-base leading-relaxed text-foreground">{guide.tier} These are options to discuss with your dermatologist, not instructions for self-treatment.</p>
      <MedicalTextbook guide={guide} />

      {/* Section E: Clinical Export & Assistant Action Banners */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Button variant="care"
          onClick={() => {
            try {
              downloadClinicalReport({ rows, patient: patientFromProfile(profileRow, user), profile });
              toast({ title: "Report downloaded", description: "Share this clinical export with your dermatologist." });
            } catch (err: any) {
              toast({ title: "Could not create report", description: err?.message || "Please try again.", variant: "destructive" });
            }
          }}
          className="rounded-[28px] p-5 flex items-center gap-4 text-left text-[color:var(--care-paper)] shadow-lg transition-transform active:scale-[.99]"
          style={{ background: "linear-gradient(135deg,var(--care-blueGray-900),var(--care-blueGray-700))" }}
        >
          <FileText className="h-7 w-7 shrink-0 text-[color:var(--care-amber-300)]" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-lg" style={{ fontFamily: EDITORIAL, fontSize: 20 }}>Doctor Report PDF</p>
            <p className="text-sm text-[color:var(--care-blueGray-200)] opacity-90" style={{ fontFamily: BODY }}>Export your structured clinical history for your next visit.</p>
          </div>
          <Download className="h-5 w-5 shrink-0 text-[color:var(--care-amber-300)]" />
        </Button>

        <Button variant="care"
          onClick={() => navigate("/hidro-ally")}
          className="rounded-[28px] p-5 flex items-center gap-4 text-left shadow-lg transition-transform active:scale-[.99]"
          style={{ background: "linear-gradient(135deg,var(--care-amber-100),var(--care-amber-200))", color: INK }}
        >
          <Sparkles className="h-7 w-7 shrink-0 text-[color:var(--care-amber-800)]" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-lg" style={{ fontFamily: EDITORIAL, fontSize: 20 }}>Talk with HidroAlly</p>
            <p className="text-sm text-[color:var(--care-tone-112)]" style={{ fontFamily: BODY }}>Ask questions about your patterns, daily triggers, and care routines.</p>
          </div>
          <MessageCircle className="h-5 w-5 shrink-0 text-[color:var(--care-amber-800)]" />
        </Button>
      </div>

      <p className="text-xs text-center text-[color:var(--care-coolGray-500)] px-4 pt-2 pb-6">
        <Clock className="inline h-3 w-3 mr-1" />
        Care Guide insights are AI-generated from your personal logs for educational support only. Always consult a qualified healthcare professional.
      </p>
    </>
  );
};

export default Insights;
