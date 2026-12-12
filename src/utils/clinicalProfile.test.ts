import { describe, expect, it } from 'bun:test';
import { clinicalAnswersFrom, clinicalAnswersToSave, welcomeForAccount } from './clinicalProfile';

describe('clinical profile saving', () => {
  it('keeps a negative medicine answer rather than treating it as missing', () => {
    const answers = clinicalAnswersFrom({ on_medication: false, family_history: 'No', night_sweats: 'Never' });
    expect(answers.on_medication).toBe('no');
    expect(clinicalAnswersToSave(answers).on_medication).toBe(false);
    expect(clinicalAnswersToSave(answers).night_sweats).toBe('Never');
  });
  it('preserves every clinical answer through save and reload', () => {
    const answers = { onset_bracket: 'Teens 13-19', family_history: 'Yes', night_sweats: 'Sometimes', on_medication: 'yes', conditions: ['Diabetes'] };
    expect(JSON.stringify(clinicalAnswersFrom(clinicalAnswersToSave(answers)))).toBe(JSON.stringify(answers));
  });
  it('lets users clear old answers without inventing a clinical no', () => {
    const saved = clinicalAnswersToSave(clinicalAnswersFrom(null));
    expect(saved.on_medication).toBe(null);
    expect(saved.onset_bracket).toBe(null);
    expect(saved.conditions.length).toBe(0);
  });
});

describe('account-aware welcome', () => {
  it('welcomes a new signup without saying back', () => {
    expect(welcomeForAccount(null, false)).toBe('Welcome to HidroAlly');
  });
  it('welcomes an account with previously saved logs back even with an incomplete profile', () => {
    expect(welcomeForAccount({ is_profile_complete: false }, true)).toBe('Welcome back to HidroAlly');
  });
  it('welcomes an existing completed account back even without logs', () => {
    expect(welcomeForAccount({ is_profile_complete: true }, false)).toBe('Welcome back to HidroAlly');
  });
});
