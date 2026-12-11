import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** How long the congratulations message covers the badge before it is revealed. */
export const CELEBRATION_MS = 2400;
/** Confetti keeps falling a little after the badge appears. */
const CONFETTI_MS = 5200;
const PIECES = 70;
const SHAPES = ["square", "dot", "triangle"] as const;

type Props = { show: boolean; userName: string };

const BadgeCelebration = ({ show, userName }: Props) => {
  const [confetti, setConfetti] = useState(false);

  const timer = useRef<ReturnType<typeof setTimeout>>();

  // The confetti outlives the message, so its timer must survive `show` turning off.
  useEffect(() => {
    if (!show) return;
    clearTimeout(timer.current);
    setConfetti(true);
    timer.current = setTimeout(() => setConfetti(false), CONFETTI_MS);
  }, [show]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Deterministic spread so pieces do not jump between renders.
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        left: (i * 37) % 100,
        delay: ((i * 53) % 100) / 100 * 1.6,
        duration: 2.4 + ((i * 29) % 100) / 100 * 1.6,
        drift: ((i * 71) % 100) - 50,
        size: 7 + (i % 5),
        tone: (i % 6) + 1,
        shape: SHAPES[i % SHAPES.length],
      })),
    []
  );

  return (
    <>
      {show && (
        <div className="badge-celebration" role="status" data-testid="badge-celebration">
          <span className="badge-celebration-emoji" aria-hidden="true">🎉</span>
          <p className="badge-celebration-title">Congratulations, {userName}!</p>
          <p className="badge-celebration-sub">You earned your Warrior Badge</p>
        </div>
      )}
      {confetti &&
        createPortal(
          <div className="badge-confetti" aria-hidden="true" data-testid="badge-confetti">
            {pieces.map((p, i) => (
              <span
                key={i}
                className={`badge-confetti-piece badge-confetti-${p.shape}`}
                style={{
                  left: `${p.left}%`,
                  width: p.size,
                  height: p.size,
                  background: `var(--confetti-${p.tone})`,
                  animationDelay: `${p.delay}s`,
                  animationDuration: `${p.duration}s`,
                  ["--confetti-drift" as string]: `${p.drift}px`,
                }}
              />
            ))}
          </div>,
          document.body
        )}
    </>
  );
};

export default BadgeCelebration;
