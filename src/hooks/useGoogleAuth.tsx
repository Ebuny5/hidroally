import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { supabase, AUTH_REDIRECT_TO } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

let socialLoginReady: Promise<void> | null = null;

/** One-time native Google initialisation (Android Credential Manager). */
const initNativeGoogle = (): Promise<void> => {
  if (!socialLoginReady) {
    socialLoginReady = (async () => {
      const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined;
      if (!webClientId) throw new Error('MISSING_WEB_CLIENT_ID');

      const { SocialLogin } = await import('@capgo/capacitor-social-login');
      await SocialLogin.initialize({
        google: {
          webClientId,
          mode: 'online',
          // Only the ID token is needed; avoids a hang on the stock BridgeActivity.
          skipAuthOnlyAuthorizationAfterSignIn: true,
        },
      });
    })().catch((error) => {
      socialLoginReady = null;
      throw error;
    });
  }
  return socialLoginReady;
};

export const useGoogleAuth = () => {
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  /** Native Android/iOS: system account sheet -> Supabase session, no browser. */
  const signInNative = async () => {
    await initNativeGoogle();
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    const response = await SocialLogin.login({ provider: 'google', options: {} });
    const result = response.result as { idToken?: string | null } | undefined;
    const idToken = result?.idToken;
    if (!idToken) throw new Error('NO_ID_TOKEN');

    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    if (error) throw error;

    // Reuse the existing callback's post-login and onboarding routing.
    navigate('/auth/callback', { replace: true });
  };

  /** Web: preserve the existing redirect flow. */
  const signInWeb = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: AUTH_REDIRECT_TO },
    });
    if (error) throw error;
  };

  const signInWithGoogle = async () => {
    setIsLoading(true);
    try {
      if (Capacitor.isNativePlatform()) await signInNative();
      else await signInWeb();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error ?? '');
      const cancelled = /cancel|dismiss|closed|aborted|user (denied|rejected)/i.test(message);
      if (!cancelled) {
        console.error('Google sign-in error:', error);
        toast({
          title: 'Google sign-in failed',
          description: message === 'MISSING_WEB_CLIENT_ID'
            ? 'Google sign-in is not configured in this build.'
            : 'Please try again, or use email and password.',
          variant: 'destructive',
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return { signInWithGoogle, isLoading };
};
