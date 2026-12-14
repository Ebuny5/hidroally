# src/components/profile

- Every country field is CountryPicker, which saves the country's English name from src/lib/countries.ts; findCountry maps older hand-typed answers onto the list — the Care Guide and doctor's report read that name, so the stored format must not change.
- Flags come from country-flag-icons as separate bundled files through CountryFlag (no emoji, no CDN) — flag emoji show as letters on Windows, and the app is also served outside Lovable.
