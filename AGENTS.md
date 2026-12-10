- Post-login routing goes only through src/utils/onboardingStatus.ts resolvePostLoginRoute; network/profile errors route to /home, never to setup — prevents returning users being forced through onboarding again.
- Android native code lives in native/android/ and is copied into the generated Capacitor android/ project by .github/workflows/build-android.yml — android/ is not committed, so CI regenerates it each build.
- Android CI installs dependencies with npm install --legacy-peer-deps, and package-lock.json must be refreshed after dependency changes — prevents stale npm lockfiles from blocking Android packaging when the editor installs with Bun.
- Episode AI reports call Google Gemini directly in generate-episode-insights using server-only Google credentials; history is user-scoped and Knowledge Base retrieval must not depend on the AI Gateway, so workspace key changes cannot break this path.
- HidroAlly chat calls the Lovable AI Gateway SDK (Responses surface) with complete-response SSE output and token-limit continuation; episode reports stay on their own Google key so chat usage cannot exhaust them.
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
