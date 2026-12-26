export type EntryDecision = 'landing' | 'wait' | '/home' | '/login';

const RETURNING_KEY = 'hidroally:has-signed-in';

/** Remember on this device that someone has signed in here before. */
export const markReturningDevice = (): void => {
  try {
    localStorage.setItem(RETURNING_KEY, '1');
  } catch {
    /* private mode: the marketing page simply shows again */
  }
};

export const isReturningDevice = (): boolean => {
  try {
    return localStorage.getItem(RETURNING_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * What the opening address ("/") shows. The marketing page is only for people
 * who have never signed in on this device: the installed app and returning
 * website users go to Home when signed in, otherwise to the sign-in screen.
 */
export const entryDecision = (
  { native, loading, signedIn, returning = false, mfaRequired = false }:
  { native: boolean; loading: boolean; signedIn: boolean; returning?: boolean; mfaRequired?: boolean },
): EntryDecision => {
  if (!loading && signedIn) return mfaRequired ? '/login' : '/home';
  if (!native && !returning) return 'landing';
  return loading ? 'wait' : '/login';
};
