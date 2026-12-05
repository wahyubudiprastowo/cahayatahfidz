import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth, useClerk } from '@clerk/react';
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
  isLoaded: false,
  isSignedIn: false,
  userId: null,
  getToken: async () => null,
};

export const AppAuthContext = createContext<AppAuthContextValue>(defaultAuth);

/**
 * Bridges Clerk into the app without making the entire app depend on Clerk.
 * This component must only be rendered inside ClerkProvider.
 */
export function ClerkAuthContextBridge({ children }: { children: ReactNode }) {
  const { getToken: clerkGetToken, isLoaded, isSignedIn, userId } = useAuth();
  const clerk = useClerk();
  const { openSignIn, openSignUp, setActive, signOut } = clerk;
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
  const userEmail = (clerk as any)?.user?.primaryEmailAddress?.emailAddress || directSession?.user?.email || null;
  const effectiveSignedIn = Boolean(isSignedIn || directSession);
  const effectiveUserId = userId || directSession?.user?.id || null;
  const getClient = () => {
    const client = (clerk as any).client;
    if (!client) throw new Error('Clerk belum siap. Muat ulang halaman lalu coba lagi.');
    return client;
  };
  const getAuthToken = useCallback(async () => {
    if (directSession?.token && !isSignedIn) return directSession.token;
    if (!isLoaded || !isSignedIn) return directSession?.token || null;
    for (const delay of [0, 250, 750, 1500]) {
      if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
      const token = await clerkGetToken();
      if (token) return token;
    }
    return directSession?.token || null;
  }, [clerkGetToken, directSession, isLoaded, isSignedIn]);
  const signInWithGoogle = async () => {
    startDirectGoogleOAuth();
  };
  const signUpWithGoogle = async () => {
    startDirectGoogleOAuth();
  };
  const signInWithEmail = async (email: string, password: string) => {
    const result = await getClient().signIn.create({ identifier: email, password });
    if (result.status === 'needs_second_factor') return { secondFactorRequired: true };
    if (result.status !== 'complete' || !result.createdSessionId) {
      throw new Error('Login email belum selesai. Periksa email dan kata sandi.');
    }
    await setActive({ session: result.createdSessionId });
    return { secondFactorRequired: false };
  };
  const verifyEmailSecondFactor = async (code: string) => {
    const result = await getClient().signIn.attemptSecondFactor({ strategy: 'totp', code });
    if (result.status !== 'complete' || !result.createdSessionId) throw new Error('Kode authenticator belum dapat diverifikasi.');
    await setActive({ session: result.createdSessionId });
  };
  const signUpWithEmail = async (email: string, password: string) => {
    const signUp = getClient().signUp;
    const result = await signUp.create({ emailAddress: email, password });
    if (result.status === 'complete' && result.createdSessionId) {
      await setActive({ session: result.createdSessionId });
      return { verificationRequired: false };
    }
    await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
    return { verificationRequired: true };
  };
  const verifyEmailSignup = async (code: string) => {
    const result = await getClient().signUp.attemptEmailAddressVerification({ code });
    if (result.status !== 'complete' || !result.createdSessionId) {
      throw new Error('Kode belum dapat diverifikasi. Pastikan 6 digit kode benar.');
    }
    await setActive({ session: result.createdSessionId });
  };
  const handleSignOut = useCallback(async () => {
    clearDirectGoogleSession();
    if (isSignedIn) await signOut();
  }, [isSignedIn, signOut]);
  const value = useMemo(
    () => ({ isLoaded: isLoaded || Boolean(directSession), isSignedIn: effectiveSignedIn, userId: effectiveUserId, userEmail, getToken: getAuthToken, openSignIn, openSignUp, signOut: handleSignOut, signInWithGoogle, signUpWithGoogle, signInWithEmail, verifyEmailSecondFactor, signUpWithEmail, verifyEmailSignup }),
    [getAuthToken, isLoaded, directSession, effectiveSignedIn, effectiveUserId, userEmail, openSignIn, openSignUp, handleSignOut, clerk, setActive]
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export function useAppAuth() {
  return useContext(AppAuthContext);
}
