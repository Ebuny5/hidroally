import React, { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion, type TargetAndTransition } from "framer-motion";

/** Entrance styles for Care Guide cards; each plays once as the card scrolls into view. */
export type RevealKind = "drop" | "rise" | "fromRight" | "fromLeft" | "zoom" | "unfold" | "swing";

const HIDDEN: Record<RevealKind, TargetAndTransition> = {
  drop: { opacity: 0, y: -40 },
  rise: { opacity: 0, y: 56 },
  fromRight: { opacity: 0, x: 48 },
  fromLeft: { opacity: 0, x: -48 },
  zoom: { opacity: 0, scale: 0.82 },
  unfold: { opacity: 0, scaleY: 0.5, y: -14 },
  swing: { opacity: 0, rotate: -5, y: -36, scale: 0.92 },
};

const SHOWN: TargetAndTransition = { opacity: 1, x: 0, y: 0, scale: 1, scaleY: 1, rotate: 0 };

type RevealProps = {
  kind: RevealKind;
  delay?: number;
  bounce?: boolean;
  as?: "div" | "section" | "p";
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
};

export const Reveal = ({ kind, delay = 0, bounce = false, as = "div", className, style, children }: RevealProps) => {
  const reduced = useReducedMotion();
  const Tag = as === "section" ? motion.section : as === "p" ? motion.p : motion.div;
  return (
    <Tag
      className={className}
      style={kind === "unfold" ? { transformOrigin: "top center", ...style } : style}
      initial={reduced ? false : HIDDEN[kind]}
      whileInView={SHOWN}
      viewport={{ once: true, amount: 0.2 }}
      transition={bounce
        ? { type: "spring", stiffness: 170, damping: 13, delay }
        : { duration: 0.7, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </Tag>
  );
};

/** Types the lines out one letter at a time when scrolled into view; space is reserved so nothing shifts. */
export const TypewriterTitle = ({ lines, lineClassNames, className, style, speed = 85 }: {
  lines: string[]; lineClassNames: string[]; className?: string; style?: React.CSSProperties; speed?: number;
}) => {
  const ref = useRef<HTMLHeadingElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduced = useReducedMotion();
  const total = lines.reduce((sum, line) => sum + line.length, 0);
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    if (!inView || reduced) return;
    const id = window.setInterval(() => {
      setTyped(n => {
        if (n + 1 >= total) window.clearInterval(id);
        return Math.min(n + 1, total);
      });
    }, speed);
    return () => window.clearInterval(id);
  }, [inView, reduced, total, speed]);

  const shown = reduced ? total : typed;
  let before = 0;
  return (
    <h1 ref={ref} className={className} style={style} aria-label={lines.join(" ")} data-typed={shown >= total ? "done" : "typing"}>
      {lines.map((line, i) => {
        const count = Math.max(0, Math.min(line.length, shown - before));
        const caretHere = shown < total && shown >= before && shown < before + line.length;
        before += line.length;
        return (
          <span key={line} className={lineClassNames[i]} aria-hidden="true">
            {line.slice(0, count)}
            {caretHere && <span className="care-type-caret" />}
            <span style={{ visibility: "hidden" }}>{line.slice(count)}</span>
          </span>
        );
      })}
    </h1>
  );
};
