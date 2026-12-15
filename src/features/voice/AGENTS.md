# Episode voice logging
- Keep episodeChoices shared with LogEpisode; map only recognised names to form IDs, preserving custom names and notes — voice and manual records must agree.
- The page-scoped ConversationProvider owns audio lifecycle; use the authenticated token endpoint and existing save/report routine, never expose the provider key — preserves patient access and save side effects.
- The tool requires a real HDSS 1–4 and affected area; allow only one successful save per session and never report success after rejected saves — prevents fabricated or duplicate records.
- Voice selection resolves the user's saved country (Africa, UK/Ireland, else American) and profile gender into `overrides.tts.voiceId` on session start — keeps one shared agent while matching regional accents and gender.
- When a session with a regional voice errors before the agent's first message, useVoiceLogging retries once with the agent's own voice — ElevenLabs ends the whole session when it refuses a voice (e.g. live moderation), instead of falling back.
