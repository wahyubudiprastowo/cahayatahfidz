import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth, useClerk } from '@clerk/react';

export interface AppAuthContextValue {
  isSignedIn: boolean;
  getToken: () => Promise<string | null>;
  openSignIn?: () => void;
  openSignUp?: () => void;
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
  const { openSignIn, openSignUp } = useClerk();
  const value = useMemo(
    () => ({ isSignedIn: Boolean(isSignedIn), getToken, openSignIn, openSignUp }),
    [getToken, isSignedIn, openSignIn, openSignUp]
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export function useAppAuth() {
  return useContext(AppAuthContext);
}
