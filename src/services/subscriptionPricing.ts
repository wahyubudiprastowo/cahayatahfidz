import { useEffect, useState } from 'react';
import { publishedPlans, type SubscriptionPlanDefinition } from '../config/pricing';

export type PublishedSubscriptionPlan = SubscriptionPlanDefinition;

export function usePublishedSubscriptionPlans(active: boolean) {
  const [plans, setPlans] = useState<PublishedSubscriptionPlan[]>(() => publishedPlans([]));
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setStatus('loading');
    fetch('/api/pricing/plans', { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Harga paket belum dapat dimuat.');
        const payload = await response.json();
        if (!Array.isArray(payload.plans) || payload.plans.length !== 4) throw new Error('Daftar harga paket tidak lengkap.');
        return payload.plans as PublishedSubscriptionPlan[];
      })
      .then(next => { if (!controller.signal.aborted) { setPlans(next); setStatus('ready'); } })
      .catch(() => { if (!controller.signal.aborted) setStatus('error'); });
    return () => controller.abort();
  }, [active]);

  return { plans, status };
}
