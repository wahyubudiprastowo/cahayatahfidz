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
  const params = new URLSearchParams({
    client_id: DIRECT_GOOGLE_CLIENT_ID,
    redirect_uri: `${origin}/`,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    state: isAndroidApk ? 'apk' : 'web',
    prompt: 'select_account',
  });
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

let pendingCallbackPromise: Promise<boolean> | null = null;

export function consumeDirectGoogleHashCallback(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const searchParams = new URLSearchParams(window.location.search || '');
  const hash = window.location.hash || '';
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const code = searchParams.get('code') || hashParams.get('code');
  const idToken = hashParams.get('id_token') || searchParams.get('id_token');
  const state = searchParams.get('state') || hashParams.get('state');

  if (!code && !idToken) return pendingCallbackPromise || Promise.resolve(false);

  // If Google OAuth was initiated from the Android WebView APK and returned in Chrome,
  // hand the code/id_token back to the APK via custom scheme deep link.
  if (state === 'apk' && !(window as any).AndroidCahayaTahfidz) {
    const param = code ? `code=${encodeURIComponent(code)}` : `id_token=${encodeURIComponent(idToken!)}`;
    window.location.replace(`cahayatahfidz://auth-callback?${param}`);
    return Promise.resolve(false);
  }

  // Immediately restore clean URL before app router reads it
  let returnHash = '#/beranda';
  try {
    returnHash = sessionStorage.getItem(RETURN_HASH_KEY) || '#/beranda';
    sessionStorage.removeItem(RETURN_HASH_KEY);
  } catch {
    returnHash = '#/beranda';
  }
  window.history.replaceState(null, '', `${window.location.pathname}${returnHash}`);

  pendingCallbackPromise = exchangeGoogleCredential(
    code ? { code, redirectUri: `${window.location.origin}/` } : { idToken: idToken! }
  );

  return pendingCallbackPromise;
}

/** Swaps a Google authorization code or ID token for a Cahaya session. */
async function exchangeGoogleCredential(payload: { code?: string; idToken?: string; redirectUri?: string }): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/google/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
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
  } catch {
    return false;
  }
}

const NATIVE_EVENT = 'cahaya:native-google-auth';

export interface NativeGoogleSignInResult {
  ok: boolean;
  cancelled?: boolean;
  reason?: string;
}

/** True when the Android wrapper exposes native Credential Manager sign-in. */
export function hasNativeGoogleSignIn(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as any).AndroidGoogleAuth;
  return typeof bridge?.signIn === 'function';
}

/**
 * Signs in with the Google account already connected on the Android device.
 * Uses the native bridge, then verifies the returned ID token on the server.
 */
export function startNativeGoogleSignIn(timeoutMs = 60000): Promise<NativeGoogleSignInResult> {
  if (typeof window === 'undefined' || !hasNativeGoogleSignIn()) {
    return Promise.resolve({ ok: false, reason: 'unavailable' });
  }
  return new Promise<NativeGoogleSignInResult>((resolve) => {
    let settled = false;
    let timer: number | undefined;
    const finish = (result: NativeGoogleSignInResult) => {
      if (settled) return;
      settled = true;
      window.removeEventListener(NATIVE_EVENT, onNativeEvent);
      if (timer) window.clearTimeout(timer);
      resolve(result);
    };
    const onNativeEvent = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      let payload: any = detail;
      if (typeof detail === 'string') {
        try { payload = JSON.parse(detail); } catch { payload = {}; }
      }
      const status = String(payload?.status || '');
      if (status === 'started') {
        return;
      }
      if (status === 'success' && payload?.idToken) {
        void exchangeGoogleCredential({ idToken: String(payload.idToken) }).then((ok) => {
          finish(ok ? { ok: true } : { ok: false, reason: 'session_exchange_failed' });
        });
        return;
      }
      finish({
        ok: false,
        cancelled: status === 'cancelled',
        reason: status || 'unknown',
      });
    };
    window.addEventListener(NATIVE_EVENT, onNativeEvent);
    timer = window.setTimeout(() => finish({ ok: false, reason: 'timeout' }), timeoutMs);
    try {
      window.dispatchEvent(new CustomEvent(NATIVE_EVENT, { detail: { status: 'started' } }));
      (window as any).AndroidGoogleAuth.signIn(DIRECT_GOOGLE_CLIENT_ID);
    } catch {
      finish({ ok: false, reason: 'bridge_error' });
    }
  });
}
