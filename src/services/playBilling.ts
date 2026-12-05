import type { SubscriptionPlanKey } from '../config/pricing';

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
}

export async function purchaseViaGooglePlay(params: PlayBillingPurchasePayload): Promise<{
  ok: boolean;
  pending?: boolean;
  verified?: boolean;
  message: string;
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

  return {
    ok: true,
    verified: true,
    message: payload.message || 'Pembelian Google Play berhasil diverifikasi!',
  };
}
