export const DIRECT_GOOGLE_CLIENT_ID =
  (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID ||
  '264188871735-5tos4u0ooj6g8kvdvkmki7a7vkqb6kr3.apps.googleusercontent.com';

const SESSION_KEY = 'cahaya_direct_google_session';
const RETURN_HASH_KEY = 'cahaya_google_return_hash';
export const DIRECT_GOOGLE_AUTH_EVENT = 'cahaya:direct-google-auth';

export interface DirectGoogleUser {
  id: string;
  email: string;
  displayName?: string | null;
  role?: string;
  tier?: string;
}

export interface DirectGoogleSession {
  token: string;
  user: DirectGoogleUser;
  createdAt: number;
}

export function getDirectGoogleSession(): DirectGoogleSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DirectGoogleSession;
    if (!parsed?.token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDirectGoogleSession(session: DirectGoogleSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DIRECT_GOOGLE_AUTH_EVENT));
  }
}

export function clearDirectGoogleSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DIRECT_GOOGLE_AUTH_EVENT));
  }
}

export function startDirectGoogleOAuth(): void {
  if (typeof window === 'undefined') return;
  const origin = window.location.origin;
  const currentHash = window.location.hash && !window.location.hash.includes('id_token=')
    ? window.location.hash
    : '#/beranda';
  try {
    sessionStorage.setItem(RETURN_HASH_KEY, currentHash);
  } catch {
    // Ignore
  }
  const isAndroidApk = Boolean((window as any).AndroidCahayaTahfidz);
  const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const params = new URLSearchParams({
    client_id: DIRECT_GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/`,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    state: isAndroidApk ? 'apk' : 'web',
    prompt: 'select_account',
  });
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

let pendingCallbackPromise: Promise<boolean> | null = null;

export function consumeDirectGoogleHashCallback(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const hash = window.location.hash || '';
  if (!hash.includes('id_token=')) return pendingCallbackPromise || Promise.resolve(false);

  const rawParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const idToken = rawParams.get('id_token');
  if (!idToken) return Promise.resolve(false);

  // If Google OAuth was initiated from the Android WebView APK and returned in Chrome,
  // hand the id_token back to the APK via custom scheme deep link.
  if (rawParams.get('state') === 'apk' && !(window as any).AndroidCahayaTahfidz) {
    window.location.replace(`cahayatahfidz://auth-callback?id_token=${encodeURIComponent(idToken)}`);
    return Promise.resolve(false);
  }

  // Immediately restore clean hash before app router reads it
  let returnHash = '#/beranda';
  try {
    returnHash = sessionStorage.getItem(RETURN_HASH_KEY) || '#/beranda';
    sessionStorage.removeItem(RETURN_HASH_KEY);
  } catch {
    returnHash = '#/beranda';
  }
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${returnHash}`);

  pendingCallbackPromise = fetch('/api/auth/google/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  })
    .then(async (res) => {
      if (!res.ok) return false;
      const data = await res.json();
      if (data?.sessionToken && data?.user?.id) {
        saveDirectGoogleSession({
          token: data.sessionToken,
          user: data.user,
          createdAt: Date.now(),
        });
        return true;
      }
      return false;
    })
    .catch(() => false);

  return pendingCallbackPromise;
}
