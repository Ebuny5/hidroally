- Post-login routing goes only through src/utils/onboardingStatus.ts resolvePostLoginRoute; network/profile errors route to /home, never to setup — prevents returning users being forced through onboarding again.
- Android native code lives in native/android/ and is copied into the generated Capacitor android/ project by .github/workflows/build-android.yml — android/ is not committed, so CI regenerates it each build.
- Android CI installs dependencies with npm install --legacy-peer-deps, and package-lock.json must be refreshed after dependency changes — prevents stale npm lockfiles from blocking Android packaging when the editor installs with Bun.
- Episode AI reports and HidroAlly chat call Google Gemini (`gemini-3.5-flash-lite`) directly using the single server-side `GEMINI_API_KEY` secret, with user-scoped history, structured JSON for episode insights, and complete-response SSE with token-limit continuation for chat — unifies AI features on the owner's paid Gemini key.
- Welcome delivery uses a service-only per-account ledger, signup-verification enqueueing, atomic claims and Resend idempotency; login/profile failures cannot create or duplicate welcomes.
- The wearable hub assesses simulated EDA and HR locally without camera fusion; simulated readings remain excluded from real climate-alert severity.
- Scheduled push acknowledges authenticated cron requests before processing them with EdgeRuntime.waitUntil; slow provider calls cannot cause pg_net's default timeout.
- Native push devices register through the register_native_device RPC on first open, signed in or not, and sign-out only unbinds the account via unbind_native_device — closed-app climate alerts must never depend on login.
- Android launcher icons and splash screens live in native/android/res/ and the workflow copies them over Capacitor's defaults — the generated android/ project is not committed.
- Native update banner compares the Play versionCode with latestBuild in public/app-version.json, fetched from the published site with CapacitorHttp — the site sends no CORS headers and versionName is CI-generated.

- Analytics and Insights share read-only guest preview fixtures; signed-in histories always take precedence and samples are never saved — prevents synthetic data from becoming patient records.
- Imported care-page colors and animations use shared global CSS tokens and the care Button variant — preserves the uploaded designs without bypassing the design system.
- Images the pages render are bundled from src/assets as real files, not CDN asset pointers — hidroally.space and the Android bundle are served outside Lovable, where /__l5e asset URLs do not resolve.
- Care-page calendar days use the care-calendar-day class (56px tall, shared width) — seven weekday columns must fit a 360px phone without sideways scrolling.
- Episode saves refresh shared history before advice; history filters accept empty searches and distinguish dry entries from severity ratings — prevents newly saved dry periods disappearing.
- Dry-day guidance uses reported factors and notes without inferring treatments or physiological confirmation — a dry period does not establish its cause.

- Home risk advice cycles every 15 visible seconds through climate-eligible messages in sweatRiskCalculator; resets on climate changes and excludes simulated weather — keeps rotation accurate without changing risk classification or push rules.
- Dry-day totals come from buildInsightsViewModel dry.total, which counts dry-day records (dry.days is distinct dates); charts, the report header and its period table use the same rows — History lists records, so counts must match it.
- The clinical report PDF flows the clinician summary after the discussion guide with a space check, never a forced page break — a forced break left a near-empty page.
- Care Guide paired panels use care-pair-grid/care-pair-card (CSS subgrid rows) and the playbook page turns through turnByTap as well as the buttons — inner cards must match heights on desktop and tap-to-turn is the primary gesture.
- Care Guide entrance motion goes through Reveal and TypewriterTitle in src/components/insights/CareMotion.tsx, ending with no transform and honouring reduced motion — a leftover transform blurs text and breaks the paired-card subgrid.
- public/offline.html is fully self-contained (logo inlined as a data URI, no external files) and public/sw.js CACHE_VERSION is bumped whenever it changes — the service worker caches only that one file, so anything linked would be missing offline.
- The unlocked Warrior badge shows BadgeCelebration (message, then confetti through a body portal) on every mount; the confetti timer lives in a ref, not the show-effect cleanup — the message ends first and would otherwise cancel the confetti removal.
- The Care Guide page lives at /care-guide; /insights only redirects there — old links and saved shortcuts must keep working after the rename.
- The Giftovate Band page lives at /giftovate-band (/palm-scanner redirects with its query string); its readings come from src/features/band/bandSimulation.ts in the browser and are saved as 'simulator' EDA — no server call, and simulated values never count as real wearable data.
- BandViewer3D models only the band's outer shell, lazy-loads three.js and stops the camera at the horizon — internals must not exist in the shipped bundle, and three.js must not weigh on other pages.
- Band console colours are the band-* Tailwind colours backed by --band-* tokens in src/index.css — keeps the imported dark design inside the design system.
- Analytics radar keeps its 0–100 domain with hidden ticks — presentation must not distort patient data.
- Analytics card and chart entrances (bars, waves, radar, calendar, overview count-up) start on visibility and stop under reduced motion; motion is presentation-only and always ends on the true plotted values — animation must never change what the patient reads.
- Trigger web has no corner names, shares chart height with the pie, and uses a width-capped larger radius for pentagon visual balance; fill and dots beam together without moving values — labels once shrank it.
- Small Analytics items (legend pills, Summary, trigger cards, area rows) enter through the Enter helper in Dashboard.tsx with alternating directions, ending untransformed — keeps per-item motion consistent and reduced-motion safe.

- Trigger radar draws three midpoint-to-corner ring paths per vertex in a pointer-transparent SVG over the shared Recharts coordinates; start at 65% chart visibility, then reveal the unchanged data polygon — avoids off-screen completion and preserves the domain and tooltips.
- Login and registration share global auth surface tokens; presentation changes never alter their authentication handlers — keeps both screens consistent without changing account flows.
- Analytics overview peak-time text uses the shared InsightsVM peak and its time-window label, with a neutral fallback; numeric tiles retain count-up motion and text values never pass through numeric formatting — keeps the overview consistent with the clinical report without fabricating patterns.
- Care Guide playbook pages: guide.areas, guide.review, then the checklist, nothing after it, opening at page one (rules in src/features/insights/AGENTS.md) — fixed or leaked pages confused users.
- Pie slice timing ends with the trigger web (WEB_SHAPE_START mirrors the CSS delay) — they finish together.
- Analytics overview values wrap only between whole words (container-query sizes in index.css); a tapped bar or dot reading renders between the chart and its legend — mid-word breaks and readings below the fold confused laptop users.
- "When it happened" covers every timed episode and says so in its tooltip, scope line and timeHighlights cards — counts were read as clock times and as a 14-day view.

- Share clinical helpers; confirm saved rows.
- Welcome uses profile/logs, not age.

- Do not restore retired camera/sensor functions or scanner entrypoints; Band stays local and chat handles attachments.

- App lock rules live in src/native/appLock.ts (no native imports, tested with bun test); the lock screen and Profile both prompt with APP_LOCK_AUTHENTICATORS and check passwords through verifyAccountPassword — a fingerprint-only prompt and a lock re-armed right after sign-in trapped the owner.
