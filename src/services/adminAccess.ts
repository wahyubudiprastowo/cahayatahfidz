/** Discoverability control only; real admin authentication must be server-side. */
const ADMIN_RETURN_STORAGE_KEY = 'cahaya_admin_oauth_return';
const ADMIN_RETURN_TTL_MS = 10 * 60 * 1000;

const normalizeRoute = (value: string): string =>
  value.trim().replace(/^#?\/?/, '').replace(/\/$/, '').toLowerCase();

export const getAdminRoute = (): string =>
  normalizeRoute(import.meta.env.VITE_ADMIN_ROUTE || '');

export const getAdminHash = (): string => `#/${getAdminRoute()}`;

export const isAdminRoute = (): boolean => {
  const route = getAdminRoute();
  if (!route || typeof window === 'undefined') return false;
  return normalizeRoute(window.location.hash) === route;
};

/** Preserve the admin hash across external Clerk OAuth redirects that strip URL fragments. */
export const markPendingAdminSignIn = (): void => {
  if (typeof window === 'undefined' || !getAdminRoute()) return;
  try {
    sessionStorage.setItem(ADMIN_RETURN_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage unavailability in restricted contexts.
  }
};

export const consumePendingAdminSignIn = (): boolean => {
  if (typeof window === 'undefined' || !getAdminRoute()) return false;
  try {
    const raw = sessionStorage.getItem(ADMIN_RETURN_STORAGE_KEY);
    if (!raw) return false;
    sessionStorage.removeItem(ADMIN_RETURN_STORAGE_KEY);
    const createdAt = Number(raw);
    return Number.isFinite(createdAt) && Date.now() - createdAt <= ADMIN_RETURN_TTL_MS;
  } catch {
    return false;
  }
};
