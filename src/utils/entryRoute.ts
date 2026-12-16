export type EntryDecision = 'landing' | 'wait' | '/home' | '/login';

/**
 * What the opening address ("/") shows. The marketing page is for website
 * visitors only: the installed app goes to Home when signed in, otherwise
 * to the sign-in screen.
 */
export const entryDecision = (
  { native, loading, signedIn }: { native: boolean; loading: boolean; signedIn: boolean },
): EntryDecision => {
  if (!loading && signedIn) return '/home';
  if (!native) return 'landing';
  return loading ? 'wait' : '/login';
};
