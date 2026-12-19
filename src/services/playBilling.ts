import type { SubscriptionPlanKey } from '../config/pricing';
import { StorageService } from './storageService';

export type GooglePlayProductType = 'subs' | 'inapp';

export interface GooglePlayProductMapping {
  productId: string;
  productType: GooglePlayProductType;
}

export const GOOGLE_PLAY_PLAN_PRODUCTS: Readonly<Record<SubscriptionPlanKey, GooglePlayProductMapping>> = {
  '1_month': { productId: 'cahaya_pro_1_month', productType: 'subs' },
  '3_months': { productId: 'cahaya_pro_3_months', productType: 'subs' },
  '1_year': { productId: 'cahaya_pro_1_year', productType: 'subs' },
  lifetime: { productId: 'cahaya_pro_lifetime', productType: 'inapp' },
};

export function getGooglePlayStarProduct(starPackId: string): GooglePlayProductMapping {
  return {
    productId: `cahaya_stars_${starPackId.replace(/[^a-zA-Z0-9_]/g, '_')}`,
    productType: 'inapp',
  };
}

interface AndroidPlayBillingBridge {
  isAvailable?: () => string | boolean;
  launchPurchase?: (productId: string, productType: GooglePlayProductType) => void;
  completePurchase?: (productId: string, purchaseToken: string) => boolean;
  queryPurchases?: () => void;
}

export function isAndroidPlayBillingAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as Window & { AndroidPlayBilling?: AndroidPlayBillingBridge }).AndroidPlayBilling;
  if (!bridge || typeof bridge.launchPurchase !== 'function') return false;
  if (typeof bridge.isAvailable === 'function') {
    const val = bridge.isAvailable();
    return val === true || val === 'true';
  }
  return true;
}

export interface PlayBillingPurchasePayload {
  planKey?: SubscriptionPlanKey;
  starPackId?: string;
  childId?: string;
  productId: string;
  productType: GooglePlayProductType;
  getToken: () => Promise<string | null>;
}

export interface PlayBillingEventDetail {
  status: 'purchased' | 'pending' | 'cancelled' | 'error';
  productId?: string;
  productType?: GooglePlayProductType;
  purchaseToken?: string;
  orderId?: string;
  message?: string;
  reconciled?: boolean;
}

export async function purchaseViaGooglePlay(params: PlayBillingPurchasePayload): Promise<{
  ok: boolean;
  pending?: boolean;
  verified?: boolean;
  message: string;
  starsBalance?: number | null;
  alreadyProcessed?: boolean;
}> {
  const bridge = (window as Window & { AndroidPlayBilling?: AndroidPlayBillingBridge }).AndroidPlayBilling;
  if (!bridge?.launchPurchase) {
    throw new Error('Google Play Billing hanya tersedia di aplikasi Android resmi.');
  }

  const result = await new Promise<PlayBillingEventDetail>((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener('cahaya:play-billing-result', onResult as EventListener);
      reject(new Error('Waktu tunggu konfirmasi Google Play habis.'));
    }, 180_000);

    const onResult = (event: CustomEvent<PlayBillingEventDetail>) => {
      if (settled) return;
      const detail = event.detail;
      if (detail?.productId && detail.productId !== params.productId) return;
      settled = true;
      window.clearTimeout(timeout);
      window.removeEventListener('cahaya:play-billing-result', onResult as EventListener);
      resolve(detail || { status: 'error', message: 'Respon Google Play tidak dikenal.' });
    };

    window.addEventListener('cahaya:play-billing-result', onResult as EventListener);
    try {
      bridge.launchPurchase!(params.productId, params.productType);
    } catch (err: any) {
      settled = true;
      window.clearTimeout(timeout);
      window.removeEventListener('cahaya:play-billing-result', onResult as EventListener);
      reject(err instanceof Error ? err : new Error('Gagal membuka Google Play Billing.'));
    }
  });

  if (result.status === 'cancelled') {
    throw new Error('Pembelian Google Play dibatalkan.');
  }
  if (result.status === 'error') {
    throw new Error(result.message || 'Pembelian Google Play gagal.');
  }
  if (result.status === 'pending') {
    return {
      ok: true,
      pending: true,
      message: 'Pembayaran Google Play sedang menunggu penyelesaian.',
    };
  }
  if (!result.purchaseToken) {
    throw new Error('Token pembelian Google Play tidak ditemukan.');
  }

  // Star packs credit one learner, and the server rejects a verification
  // without `childId`. Remember the learner per token so a purchase that is
  // verified later (after a crash/offline gap) still reaches the right child.
  rememberPurchaseChild(result.purchaseToken, params.childId);

  const token = await params.getToken();
  if (!token) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu untuk menyinkronkan pembelian.');
  }

  const response = await fetch('/api/payments/google-play/verify', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      purchaseToken: result.purchaseToken,
      productId: result.productId || params.productId,
      productType: result.productType || params.productType,
      orderId: result.orderId || null,
      planKey: params.planKey || null,
      starPackId: params.starPackId || null,
      childId: params.childId || null,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Verifikasi pembelian Google Play gagal.');
  }

  // Do not acknowledge/consume in Android until the server has verified and
  // credited the purchase. If this call cannot be queued, the owned purchase
  // remains discoverable on the next checkout attempt.
  try {
    bridge.completePurchase?.(result.productId || params.productId, result.purchaseToken);
  } catch {
    // The server verification is authoritative; native finalization can retry.
  }

  return {
    ok: true,
    verified: true,
    message: payload.message || 'Pembelian Google Play berhasil diverifikasi!',
    starsBalance: typeof payload.starsBalance === 'number' ? payload.starsBalance : null,
    alreadyProcessed: Boolean(payload.alreadyProcessed),
  };
}

const PLAN_BY_PRODUCT_ID: Record<string, SubscriptionPlanKey> = {
  cahaya_pro_1_month: '1_month',
  cahaya_pro_3_months: '3_months',
  cahaya_pro_1_year: '1_year',
  cahaya_pro_lifetime: 'lifetime',
};

const PENDING_CHILD_KEY = 'cahaya:gp-purchase-child';

/** Remembers which learner a Play purchase token belongs to across app restarts. */
function rememberPurchaseChild(purchaseToken: string, childId?: string | null): void {
  if (!purchaseToken || !childId) return;
  try {
    const raw = localStorage.getItem(PENDING_CHILD_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[purchaseToken] = childId;
    localStorage.setItem(PENDING_CHILD_KEY, JSON.stringify(map));
  } catch {
    // Storage pressure must not block the checkout flow.
  }
}

function readPurchaseChild(purchaseToken: string): string | null {
  try {
    const raw = localStorage.getItem(PENDING_CHILD_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[purchaseToken] || null;
  } catch {
    return null;
  }
}

function forgetPurchaseChild(purchaseToken: string): void {
  try {
    const raw = localStorage.getItem(PENDING_CHILD_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    delete map[purchaseToken];
    localStorage.setItem(PENDING_CHILD_KEY, JSON.stringify(map));
  } catch {
    // Leaving a stale mapping only repeats an idempotent verification.
  }
}

export interface ReconciledPlayPurchase {
  planKey: SubscriptionPlanKey | null;
  starPackId: string | null;
  childId: string | null;
  starsBalance: number | null;
}

/** Reconciles unacknowledged/unconsumed Play purchases emitted on app resume. */
export function installPlayBillingReconciler(
  getToken: () => Promise<string | null>,
  onPurchaseReconciled?: (result: ReconciledPlayPurchase) => void,
): () => void {
  if (typeof window === 'undefined' || !isAndroidPlayBillingAvailable()) return () => {};
  const inflight = new Set<string>();
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<PlayBillingEventDetail>).detail;
    if (!detail?.reconciled || detail.status !== 'purchased' || !detail.purchaseToken || !detail.productId) return;
    const tokenKey = detail.purchaseToken;
    if (inflight.has(tokenKey)) return;
    inflight.add(tokenKey);
    void (async () => {
      try {
        const authToken = await getToken();
        if (!authToken) return;
        const planKey = PLAN_BY_PRODUCT_ID[detail.productId!] || null;
        const starPackId = detail.productId!.startsWith('cahaya_stars_') ? detail.productId!.replace('cahaya_stars_', '') : null;
        // Star packs must name their learner or the server rejects the replay.
        const childId = starPackId
          ? readPurchaseChild(tokenKey) || StorageService.getActiveChildId()
          : null;
        const res = await fetch('/api/payments/google-play/verify', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            purchaseToken: detail.purchaseToken,
            productId: detail.productId,
            productType: detail.productType || (starPackId || planKey === 'lifetime' ? 'inapp' : 'subs'),
            orderId: detail.orderId || null,
            planKey,
            starPackId,
            childId,
          }),
        });
        if (res.ok) {
          const payload = await res.json().catch(() => ({})) as { starsBalance?: number | null };
          const bridge = (window as Window & { AndroidPlayBilling?: AndroidPlayBillingBridge }).AndroidPlayBilling;
          bridge?.completePurchase?.(detail.productId!, detail.purchaseToken!);
          forgetPurchaseChild(tokenKey);
          const starsBalance = typeof payload.starsBalance === 'number' ? payload.starsBalance : null;
          if (starPackId && childId && starsBalance !== null && starsBalance >= 0) {
            StorageService.applyServerStarBalance(childId, starsBalance);
          }
          onPurchaseReconciled?.({ planKey, starPackId, childId, starsBalance });
        }
      } finally {
        inflight.delete(tokenKey);
      }
    })();
  };
  window.addEventListener('cahaya:play-billing-result', handler);
  // Events emitted by the native layer before this listener existed are lost,
  // so ask the bridge for its owned purchases as soon as JS is ready.
  try {
    (window as Window & { AndroidPlayBilling?: AndroidPlayBillingBridge }).AndroidPlayBilling?.queryPurchases?.();
  } catch {
    // The next resume retries reconciliation.
  }
  return () => window.removeEventListener('cahaya:play-billing-result', handler);
}
