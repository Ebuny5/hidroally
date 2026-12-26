
import React, { createContext, useContext, useEffect, useState } from 'react';
import { markReturningDevice } from '@/utils/entryRoute';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  mfaRequired: boolean;
  mfaChecking: boolean;
  refreshMfaStatus: () => Promise<boolean>;
  signOut: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  mfaRequired: false,
  mfaChecking: false,
  refreshMfaStatus: async () => false,
  signOut: async () => false,
});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaChecking, setMfaChecking] = useState(false);

  const refreshMfaStatus = React.useCallback(async (): Promise<boolean> => {
    try {
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error || !data) {
        setMfaRequired(false);
        return false;
      }
      const needed = data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
      setMfaRequired(needed);
      return needed;
    } catch (err) {
      console.error('Error checking MFA assurance level:', err);
      setMfaRequired(false);
      return false;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const finishLoading = () => {
      if (mounted) setLoading(false);
    };

    const authSafetyTimer = window.setTimeout(() => {
      console.warn('Auth initialization timed out; showing login/app shell instead of blocking.');
      finishLoading();
    }, 6000);

    // Clear any old project storage keys on initialization
    const clearOldProjectData = () => {
      const oldProjectKeys = [
        'sb-legjisflxarazydqnztr-auth-token',
        'supabase.auth.token'
      ];
      
      oldProjectKeys.forEach(key => {
        try {
          if (localStorage.getItem(key)) {
            localStorage.removeItem(key);
            console.log('Cleared old project storage:', key);
          }
        } catch (error) {
          console.warn('Unable to clear legacy auth storage:', error);
        }
      });
    };
    
    clearOldProjectData();

    // CRITICAL: Set up auth state listener FIRST before getting session
    // This ensures OAuth callback tokens in URL hash are processed correctly
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;

        console.log('Auth state changed:', event, session?.user?.id);
        // Returning users skip the marketing page next time, even after signing out.
        if (session?.user) markReturningDevice();
        
        // For OAuth callbacks (SIGNED_IN with session), ensure we update state
        if (event === 'SIGNED_IN' && session) {
          console.log('OAuth/Login detected, setting session');
          setMfaChecking(true);
          setSession(session);
          setUser(session.user);
          finishLoading();
          return;
        }
        
        if (event === 'SIGNED_OUT') {
          console.log('User signed out');
          setSession(null);
          setUser(null);
          setMfaRequired(false);
          setMfaChecking(false);
          finishLoading();
          return;
        }
        
        if (event === 'TOKEN_REFRESHED' && session) {
          console.log('Token refreshed');
          setSession(session);
          setUser(session.user);
          return;
        }
        
        // For INITIAL_SESSION, let getInitialSession handle it
        if (event === 'INITIAL_SESSION') {
          setSession(session);
          setUser(session?.user ?? null);
          finishLoading();
        }
      }
    );

    const getInitialSession = async () => {
      try {
        // Check if there's a hash fragment (OAuth callback)
        const hasOAuthHash = window.location.hash.includes('access_token') || 
                            window.location.hash.includes('refresh_token');
        
        if (hasOAuthHash) {
          console.log('OAuth hash detected, waiting for auth state change...');
          window.setTimeout(async () => {
            if (!mounted) return;
            try {
              const { data: { session } } = await supabase.auth.getSession();
              if (!mounted) return;
              setSession(session);
              setUser(session?.user ?? null);
            } catch (error) {
              console.error('OAuth fallback session check failed:', error);
            } finally {
              finishLoading();
            }
          }, 1500);
          return;
        }
        
        const sessionPromise = supabase.auth.getSession();
        const timeoutPromise = new Promise<never>((_, reject) => {
          window.setTimeout(() => reject(new Error('Session restore timed out')), 5000);
        });

        const { data: { session }, error } = await Promise.race([sessionPromise, timeoutPromise]);

        if (!mounted) return;
        
        if (error) {
          console.error('Error getting initial session:', error);
          setSession(null);
          setUser(null);
          finishLoading();
        } else if (session) {
          console.log('Initial session found:', session.user.id);
          setSession(session);
          setUser(session.user);
          finishLoading();
        } else {
          console.log('No initial session');
          finishLoading();
        }
      } catch (error) {
        console.error('Error in getInitialSession:', error);
        if (!mounted) return;
        setSession(null);
        setUser(null);
        finishLoading();
      }
    };

    getInitialSession();

    return () => {
      mounted = false;
      window.clearTimeout(authSafetyTimer);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setMfaRequired(false);
      setMfaChecking(false);
      return;
    }
    let active = true;
    setMfaChecking(true);
    refreshMfaStatus().finally(() => {
      if (active) setMfaChecking(false);
    });
    return () => {
      active = false;
    };
  }, [session?.access_token, session?.user, refreshMfaStatus]);

  const signOut = async (): Promise<boolean> => {
    try {
      // Remove the device's native push token binding while the session is still
      // valid, so the next account on this phone cannot inherit these reminders.
      const { clearNativePushBinding } = await import('@/services/NativePushService');
      await clearNativePushBinding();
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Error signing out:', error);
        return false;
      }
      setMfaRequired(false);
      setMfaChecking(false);
      // Clear all auth-related storage
      localStorage.removeItem('sb-ujbcolxawpzfjkjviwqw-auth-token');
      return true;
    } catch (error) {
      console.error('Error signing out:', error);
      return false;
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, mfaRequired, mfaChecking, refreshMfaStatus, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
