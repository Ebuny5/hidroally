- [x] Replace SweatSmart with HidroAlly in GitHub documentation and credit Giftovate Therapeutics; preserve license terms and app compatibility identifiers.
- [x] Repair Android dependency installation and refresh the npm lockfile; clean installation passed (777 packages), lockfile validation passed, and preview build OK. AAB generation still requires a new GitHub run in the synced fork.
- [x] Stop welcome emails on returning logins; send once after signup verification with a protected delivery ledger and existing-user backfill.
- [x] Remove camera scanning while preserving Resting, Active, and Trigger wearable simulations and shared EDA.
- [ ] Restore live chatbot replies: dedicated-key integration is deployed, but Google returns 403 because this key's project has no free-tier access; replacement-key form was declined.
- [x] Synchronize scheduler authentication and verify climate and eight-hour check-in processing; preserve hourly cadence and notification limits.
- [ ] Verify phone delivery: needs the user's device subscription with saved coordinates and an eligible alert; no injectable signed-in session is available for external Supabase.
- [x] Connect episode reports directly to Gemini 2.5 Flash with selected details, private history and Knowledge Base context.
- [x] Remove report engine/training labels and make all report text clear with distinct section colours.
- [x] Run focused checks, deploy the analysis function and document any unverified live flow.

Verification: four server tests passed; direct Google request returned 200 with all synthetic areas/triggers and nine relief strategies. Real Gemini response rendered at 360px and 1280px with opaque surfaces, distinct whole-section colours and no horizontal overflow. Function deployed and CORS preflight returned 200. Authenticated save-to-report verification remains unavailable because this external Supabase project has no injectable test session; no records were added to real users' histories.

Current verification: 11 Edge Function tests and 7 sensor/climate tests passed; preview build OK. Wearable phases ran at 360px and 1280px without camera controls or horizontal overflow. Welcome ledger contains 55 existing accounts marked sent. Scheduler-authenticated calls returned 202 and completion logs returned 200 with zero failures. All three protected endpoints reject unauthenticated requests with 401. Fifteen of twenty active web subscriptions have no coordinates; four located devices were outside daytime hours and one had Low risk. Reminder calls were correctly skipped by quiet hours or recent-reminder cooldown. Real climate GPS now triggers immediate push-context resync. New-account inbox delivery and real-phone receipt remain unverified.
- [x] Replace Analytics and Insights with uploaded designs and connect the exact book cover; four preview-separation tests passed. Chart filters, all five playbook chapters, and PDF export passed at 360px and 1280px with no runtime errors or horizontal overflow. Signed-in history verification is unavailable because this external Supabase project cannot provide an injectable session.
- [x] Fix dry-day history refresh/filtering and context-grounded guidance; 13 focused regression tests passed and preview build OK.
- [ ] Verify dry-day save-to-history in the user's account; blocked because this external Supabase project cannot supply a signed-in testing session.

- [x] Apply final home subtitle and climate-eligible rotating risk advice; 11 tests passed, preview build OK, and subtitle verified at 360px. Signed-in banner rotation remains unverified because the external Supabase project has no injectable session.
- [x] Correct weekly/monthly banner wording and singular grammar without changing counts; 12 existing tests passed, and a 71-record fixture with one weekly entry reads “1 episode logged this week”.
- [x] Apply approved HDSS guidance typography/colours and distinct, visible navigation icons; phone/desktop sample guidance and isolated navigation checked, no overflow or runtime errors, preview build OK. Signed-in Home/Care Guide checks remain unavailable because this external Supabase project cannot mint a testing session.
