import React, { Suspense, useEffect, useRef, useState } from 'react';
import { ProgressLoadBoundary } from './ProgressLoadBoundary';
import { lazyWithRetry } from '../common/RouteLoadBoundary';

const Chart = lazyWithRetry(() => import('./DailyDurationBarChart').then(module => ({ default: module.DailyDurationBarChart })));
type Props = React.ComponentProps<typeof import('./DailyDurationBarChart').DailyDurationBarChart>;

export function DeferredDailyDurationChart(props: Props) {
  const [visible, setVisible] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (visible || !container.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { root: container.current.closest('main'), rootMargin: '160px' });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [visible]);
  const placeholder = <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-3xl border border-[#C9E1ED] bg-white p-4 text-center text-[#164C68]">
    <h3 className="text-sm font-bold">{props.title || 'Ritme Belajar Sepekan'}</h3>
    <p className="text-xs text-slate-500">Lihat waktu belajar dan progres sepekanmu.</p>
    <button type="button" disabled={visible} onClick={() => setVisible(true)} className="min-h-11 rounded-xl bg-sky-50 px-4 text-xs font-bold">{visible ? 'Memuat grafik belajar…' : 'Tampilkan grafik belajar'}</button>
  </div>;
  return <div ref={container} data-deferred-learning-chart>
    {visible ? <ProgressLoadBoundary><Suspense fallback={placeholder}><Chart {...props} /></Suspense></ProgressLoadBoundary> : placeholder}
  </div>;
}
