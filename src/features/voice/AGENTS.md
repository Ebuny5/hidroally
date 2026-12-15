# Episode voice logging
- Keep episodeChoices shared with LogEpisode; map only recognised names to form IDs, preserving custom names and notes — voice and manual records must agree.
- The page-scoped ConversationProvider owns audio lifecycle; use the authenticated token endpoint and existing save/report routine, never expose the provider key — preserves patient access and save side effects.
- The tool requires a real HDSS 1–4 and affected area; allow only one successful save per session and never report success after rejected saves — prevents fabricated or duplicate records.
- Voice selection resolves the user's saved country (Africa, UK/Ireland, else American) and profile gender into `overrides.tts.voiceId` on session start — keeps one shared agent while matching regional accents and gender.
