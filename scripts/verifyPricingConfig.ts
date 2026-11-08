import { AI_DAILY_QUOTAS, SUBSCRIPTION_PLANS } from '../src/config/pricing.js';

const expectedQuotas = { free: 1, pro: 20 } as const;
const expectedPrices = {
  '1_month': 49_000,
  '3_months': 99_000,
  '1_year': 299_000,
  lifetime: 1_199_000,
} as const;

for (const tier of Object.keys(expectedQuotas) as Array<keyof typeof expectedQuotas>) {
  if (AI_DAILY_QUOTAS[tier] !== expectedQuotas[tier]) {
    throw new Error(`Kuota AI ${tier} tidak sesuai: ${AI_DAILY_QUOTAS[tier]} !== ${expectedQuotas[tier]}`);
  }
}

for (const plan of Object.keys(expectedPrices) as Array<keyof typeof expectedPrices>) {
  if (SUBSCRIPTION_PLANS[plan].priceIdr !== expectedPrices[plan]) {
    throw new Error(`Harga ${plan} tidak sesuai: ${SUBSCRIPTION_PLANS[plan].priceIdr} !== ${expectedPrices[plan]}`);
  }
}

console.log('Pricing config OK: Free 1, PRO 20 observasi AI/hari; harga aktif sesuai katalog.');
