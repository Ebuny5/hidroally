# Analytics: bring the charts themselves to life

Five changes on the Analytics page. No numbers, counts or date ranges change — only how things appear.

## 1. Bars rise when you reach "Your progression"
- The bars currently play their animation the moment the page opens, so it is already over by the time you scroll down.
- The chart will wait until its card is on screen, then each bar grows upward from the baseline, one after another from left to right, followed by the severity line drawing across.

## 2. Wavy lines keep moving in "When it happened"
- Today the waves are revealed once and then sit still.
- When you reach the section the four curves draw in one after another (Morning, Afternoon, Evening, Night), then keep a slow, gentle swell so the chart feels alive.
- The swell is visual only: the tooltip and the heights you tap still show the true values.

## 3. Trigger web: labels at the edges, assembled piece by piece
- "Crowded Space" and "Temperature Shift" move outward past their corners (left label reads leftwards, right label reads rightwards) so the lines no longer run through the words. The web is narrowed slightly so both labels fit a phone screen.
- The single spin is replaced by an assembly like the pie chart: rings appear from the centre outward, the spokes draw out one by one, then the coloured shape grows out to its points and the labels fade in.

## 4. Calendar drops into place
- The calendar slides down from the top when you reach it.
- The nine rings on top then drop in one by one from left to right.

## 5. Health Overview cards arrive from different sides
- Episodes from the left, Typical Severity from below, Dry Days from below, Consistency from the right, each slightly after the previous.
- The four numbers count up to their real value as the cards settle.

## Kept as is
- All card entrances already added, the pie chart sequence, colours and layout.
- People who have "reduce motion" switched on see everything in place straight away, with no movement.

## Technical details
- All work is in `src/pages/Dashboard.tsx` and `src/index.css`.
- `GroupedChart`: add an in-view flag (IntersectionObserver, once); mount the `Bar`/`Line` series only when visible, with `animationBegin` staggered per series and `animationDuration` ~900ms; replay on period switch is unchanged.
- `TimeAreaChart`: keep the existing visibility observer; replace the one-shot `area-curtain-reveal` with staggered `Area` draw-in (`animationBegin` per series) plus a continuous CSS swell (`transform: scaleY` oscillation, bottom origin, a few percent, phase-shifted per `.recharts-area`), disabled under reduced motion. This supersedes the AGENTS.md rule that TimeAreaChart motion stays untouched; the rule is rewritten to "wave motion is presentation-only and never alters plotted values".
- `renderPolarTick`: choose `textAnchor` from the tick's x relative to the centre (`end` left, `start` right, `middle` top/bottom) and offset outward along the spoke; reduce `outerRadius` cap to ~102 and widen side margins to ~40px; keep the 0–100 domain with hidden ticks.
- Radar assembly: replace `radarEntranceSpin` with staggered CSS on `.recharts-polar-grid-concentric-polygon` (scale from centre), `.recharts-polar-grid-angle line` (stroke-dashoffset draw, per-nth delay) and `.recharts-radar` (scale from centre), all ending with no transform.
- Calendar: wrap in a `motion.div` (y −40 → 0) and give each `.care-desk-ring` an `animation-delay` from its index, triggered by an in-view class.
- Overview tiles: four `motion.div`s with per-tile initial offsets and delays; a small `useCountUp(value, active)` hook (requestAnimationFrame, ~900ms, final frame is the exact value; renders the real value immediately under reduced motion).
- Verification: Playwright at 360px and 1280px, normal and reduced motion — bars/areas absent before scroll and settled after, radar labels not overlapping spokes, final numbers equal to the view model, no sideways scrolling; existing tests re-run.
