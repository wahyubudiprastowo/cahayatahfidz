/** Harga aktif untuk transaksi baru. Histori pembayaran lama tidak diubah. */
export type SubscriptionPlanKey = '1_month' | '3_months' | '1_year' | 'lifetime';

export interface SubscriptionPlanDefinition {
  id: SubscriptionPlanKey;
  name: string;
  durationMonths: number;
  priceIdr: number;
  priceUsd: number;
  originalPriceIdr?: number;
  originalPriceUsd?: number;
  discountPercent?: number;
  monthlyEquivalentIdr: string;
  monthlyEquivalentUsd: string;
  isPopular?: boolean;
}

/** Kuota observasi AI server per akun per hari. Sumber tunggal untuk UI dan API. */
export const AI_DAILY_QUOTAS = {
  free: 1,
  pro: 20,
} as const;

export const SUBSCRIPTION_PLANS: Readonly<Record<SubscriptionPlanKey, SubscriptionPlanDefinition>> = {
  '1_month': { id: '1_month', name: 'Cahaya Tahfiz Premium 1 Bulan', durationMonths: 1, priceIdr: 49000, priceUsd: 3.49, monthlyEquivalentIdr: 'Rp 49.000', monthlyEquivalentUsd: '$3.49' },
  '3_months': { id: '3_months', name: 'Cahaya Tahfiz Premium 3 Bulan', durationMonths: 3, priceIdr: 99000, priceUsd: 6.99, originalPriceIdr: 147000, originalPriceUsd: 10.47, discountPercent: 33, monthlyEquivalentIdr: 'Rp 33.000', monthlyEquivalentUsd: '$2.33' },
  '1_year': { id: '1_year', name: 'Cahaya Tahfiz Premium 1 Tahun', durationMonths: 12, priceIdr: 299000, priceUsd: 19.99, originalPriceIdr: 588000, originalPriceUsd: 41.88, discountPercent: 52, monthlyEquivalentIdr: 'Rp 24.900', monthlyEquivalentUsd: '$1.67', isPopular: true },
  lifetime: { id: 'lifetime', name: 'Cahaya Tahfiz Premium Seumur Hidup', durationMonths: 999, priceIdr: 1199000, priceUsd: 80, originalPriceIdr: 1700000, originalPriceUsd: 114, discountPercent: 30, monthlyEquivalentIdr: 'Sekali bayar', monthlyEquivalentUsd: 'Sekali bayar' },
};

export type PlanPriceRow = {
  plan_key: SubscriptionPlanKey;
  price_idr: number;
  original_price_idr: number | null;
};

export function publishedPlans(rows: ReadonlyArray<PlanPriceRow>): SubscriptionPlanDefinition[] {
  const byKey = new Map(rows.map(row => [row.plan_key, row]));
  return Object.values(SUBSCRIPTION_PLANS).map(base => {
    const row = byKey.get(base.id);
    const candidatePrice = row ? Number(row.price_idr) : base.priceIdr;
    const candidateOriginal = row ? (row.original_price_idr == null ? undefined : Number(row.original_price_idr)) : base.originalPriceIdr;
    const valid = Number.isSafeInteger(candidatePrice) && candidatePrice >= 1000 &&
      (candidateOriginal === undefined || (Number.isSafeInteger(candidateOriginal) && candidateOriginal > candidatePrice));
    const priceIdr = valid ? candidatePrice : base.priceIdr;
    const originalPriceIdr = valid ? candidateOriginal : base.originalPriceIdr;
    return {
      ...base,
      priceIdr,
      originalPriceIdr,
      discountPercent: originalPriceIdr ? Math.round((1 - priceIdr / originalPriceIdr) * 100) : undefined,
      monthlyEquivalentIdr: base.durationMonths >= 999 ? 'Sekali bayar' : `Rp ${Math.round(priceIdr / base.durationMonths).toLocaleString('id-ID')}`,
    };
  });
}
