import type { Profile } from '@/types';

export type ClinicalAnswers = {
  onset_bracket: string;
  family_history: string;
  night_sweats: string;
  on_medication: string;
  conditions: string[];
};

export const clinicalAnswersFrom = (profile?: Partial<Profile> | null): ClinicalAnswers => ({
  onset_bracket: profile?.onset_bracket || '',
  family_history: profile?.family_history || '',
  night_sweats: profile?.night_sweats || '',
  on_medication: profile?.on_medication === true ? 'yes' : profile?.on_medication === false ? 'no' : '',
  conditions: profile?.conditions || [],
});

// Blank means unanswered, not a negative clinical answer. An empty list clears an old selection.
export const clinicalAnswersToSave = (answers: ClinicalAnswers) => ({
  onset_bracket: answers.onset_bracket || null,
  family_history: answers.family_history || null,
  night_sweats: answers.night_sweats || null,
  on_medication: answers.on_medication === 'yes' ? true : answers.on_medication === 'no' ? false : null,
  conditions: answers.conditions,
});

export const welcomeForAccount = (profile: Partial<Profile> | null, hasSavedLogs: boolean) =>
  hasSavedLogs || profile?.is_profile_complete || !!(profile?.age && profile?.diagnosis_type && profile?.country)
    ? 'Welcome back to HidroAlly'
    : 'Welcome to HidroAlly';
