import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  clearDirectGoogleSession,
  DIRECT_GOOGLE_AUTH_EVENT,
  getDirectGoogleSession,
  startDirectGoogleOAuth,
  type DirectGoogleSession,
} from '../../services/directGoogleAuth';

export interface AppAuthContextValue {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  userEmail?: string | null;
  getToken: () => Promise<string | null>;
  openSignIn?: (props?: any) => void;
  openSignUp?: (props?: any) => void;
  signOut?: () => Promise<void>;
  signInWithGoogle?: () => Promise<void>;
  signUpWithGoogle?: () => Promise<void>;
  signInWithEmail?: (email: string, password: string) => Promise<{ secondFactorRequired: boolean }>;
  verifyEmailSecondFactor?: (code: string) => Promise<void>;
  signUpWithEmail?: (email: string, password: string) => Promise<{ verificationRequired: boolean }>;
  verifyEmailSignup?: (code: string) => Promise<void>;
}

const defaultAuth: AppAuthContextValue = {
  isLoaded: true,
  isSignedIn: false,
  userId: null,
  getToken: async () => null,
};

export const AppAuthContext = createContext<AppAuthContextValue>(defaultAuth);

/**
 * Provides Direct Google OAuth session state across the app without Clerk.
 */
export function ClerkAuthContextBridge({ children }: { children: ReactNode }) {
  const [directSession, setDirectSession] = useState<DirectGoogleSession | null>(() => getDirectGoogleSession());

  useEffect(() => {
    const syncDirect = () => setDirectSession(getDirectGoogleSession());
    window.addEventListener(DIRECT_GOOGLE_AUTH_EVENT, syncDirect);
    window.addEventListener('storage', syncDirect);
    return () => {
      window.removeEventListener(DIRECT_GOOGLE_AUTH_EVENT, syncDirect);
      window.removeEventListener('storage', syncDirect);
    };
  }, []);

  const isSignedIn = Boolean(directSession);
  const userId = directSession?.user?.id || null;
  const userEmail = directSession?.user?.email || null;

  const getAuthToken = useCallback(async () => {
    return getDirectGoogleSession()?.token || null;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    startDirectGoogleOAuth();
  }, []);

  const signUpWithGoogle = useCallback(async () => {
    startDirectGoogleOAuth();
  }, []);

  const openSignIn = useCallback(() => {
    window.dispatchEvent(new CustomEvent('cahaya:open-auth-modal', { detail: { mode: 'login' } }));
  }, []);

  const openSignUp = useCallback(() => {
    window.dispatchEvent(new CustomEvent('cahaya:open-auth-modal', { detail: { mode: 'register' } }));
  }, []);

  const handleSignOut = useCallback(async () => {
    clearDirectGoogleSession();
  }, []);

  const value = useMemo<AppAuthContextValue>(
    () => ({
      isLoaded: true,
      isSignedIn,
      userId,
      userEmail,
      getToken: getAuthToken,
      openSignIn,
      openSignUp,
      signOut: handleSignOut,
      signInWithGoogle,
      signUpWithGoogle,
    }),
    [getAuthToken, isSignedIn, userId, userEmail, openSignIn, openSignUp, handleSignOut, signInWithGoogle, signUpWithGoogle]
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export function useAppAuth() {
  return useContext(AppAuthContext);
}
