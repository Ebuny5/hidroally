# src/features/insights

- buildGuide (treatmentGuide.ts) always returns the HDSS severity remark and one guide per area the patient logged; a possible cause only adds a note and a review page (review/reviewPoints), and unknown areas get a generic guide — a cause flag once replaced both severity and areas.
- The pattern reading keeps where (logged areas) apart from linked/review (triggers whose TRIGGER_INDEX entry has a flag) in InsightsVM.pattern; the Care Guide, treatment guide and PDF read those fields — the area pattern must stay visible when a cause is flagged.
