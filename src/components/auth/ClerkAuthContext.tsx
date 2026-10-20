import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth, useClerk } from '@clerk/react';

export interface AppAuthContextValue {
  isSignedIn: boolean;
  getToken: () => Promise<string | null>;
  openSignIn?: (props?: any) => void;
  openSignUp?: (props?: any) => void;
  signInWithGoogle?: () => Promise<void>;
  signUpWithGoogle?: () => Promise<void>;
}

const defaultAuth: AppAuthContextValue = {
  isSignedIn: false,
  getToken: async () => null,
};

const AppAuthContext = createContext<AppAuthContextValue>(defaultAuth);

/**
 * Bridges Clerk into the app without making the entire app depend on Clerk.
 * This component must only be rendered inside ClerkProvider.
 */
export function ClerkAuthContextBridge({ children }: { children: ReactNode }) {
  const { getToken, isSignedIn } = useAuth();
  const clerk = useClerk();
  const { openSignIn, openSignUp } = clerk;
  const signInWithGoogle = async () => {
    const origin = window.location.origin;
    await clerk.client?.signIn.authenticateWithRedirect({ strategy: 'oauth_google', redirectUrl: `${origin}/sso-callback`, redirectUrlComplete: origin });
  };
  const signUpWithGoogle = async () => {
    const origin = window.location.origin;
    await clerk.client?.signUp.authenticateWithRedirect({ strategy: 'oauth_google', redirectUrl: `${origin}/sso-callback`, redirectUrlComplete: origin });
  };
  const value = useMemo(
    () => ({ isSignedIn: Boolean(isSignedIn), getToken, openSignIn, openSignUp, signInWithGoogle, signUpWithGoogle }),
    [getToken, isSignedIn, openSignIn, openSignUp, clerk]
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export function useAppAuth() {
  return useContext(AppAuthContext);
}
