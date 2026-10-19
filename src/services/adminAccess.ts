/** Discoverability control only; real admin authentication must be server-side. */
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
