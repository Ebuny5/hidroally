# supabase/functions
- Speech-to-text for HidroAlly voice input and recorded episode transcription goes through `_shared/elevenlabsStt.ts` (ElevenLabs Scribe, `ELEVENLABS_API_KEY`); Gemini stays reasoning-only — the owner chose ElevenLabs for these two paths only.

- Conversational episodes use elevenlabs-conversation-token with the existing server-only ELEVENLABS_API_KEY and fixed published agent; authenticate the caller before issuing ephemeral access — keeps the key private.

- Closed-app climate pushes pick their Android channel and sound through climateVoiceDelivery (send-push-notification/deliveryRules.ts); ids and res/raw names must match ensureNativeChannels and native/android/res/raw — a mismatch falls back silently to the default sound.
