# supabase/functions
- Speech-to-text for HidroAlly voice input and recorded episode transcription goes through `_shared/elevenlabsStt.ts` (ElevenLabs Scribe, `ELEVENLABS_API_KEY`); Gemini stays reasoning-only — the owner chose ElevenLabs for these two paths only.

- Conversational episodes use elevenlabs-conversation-token with the existing server-only ELEVENLABS_API_KEY and fixed published agent; authenticate the caller before issuing ephemeral access — keeps the key private.

- Closed-app climate pushes pick their Android channel and sound through climateVoiceDelivery (send-push-notification/deliveryRules.ts); ids and res/raw names must match ensureNativeChannels and native/android/res/raw — a mismatch falls back silently to the default sound.

- send_logging_reminders sends the smart check-in once per person per run (phone app first) with conditions from checkInSkipReason; browsers are skipped until the published app-version.json has checkIns true — older workers drop check-ins silently.

- Marketing-style emails end with emailFooterHtml and a link signed by `_shared/unsubscribeToken.ts`; email-unsubscribe (no sign-in, signed link only) records the choice in email_unsubscribes, which every update or tip sender must check — an unsubscribe link has to work. Email images are hosted files with absolute hidroally.com URLs; mail apps do not draw inline SVG.

- Welcome and lifecycle templates share _shared/emailLayout.ts; lifecycle sends use a private ledger and authenticated daily callback to prevent duplicate emails and respect unsubscribes.
