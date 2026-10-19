import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from '@clerk/react';

export interface AppAuthContextValue {
  isSignedIn: boolean;
  getToken: () => Promise<string | null>;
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
  const value = useMemo(() => ({ isSignedIn: Boolean(isSignedIn), getToken }), [getToken, isSignedIn]);

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export function useAppAuth() {
  return useContext(AppAuthContext);
}
