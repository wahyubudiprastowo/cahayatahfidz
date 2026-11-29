import React, { Component, useEffect, useState, type ReactNode } from 'react';

export function RouteLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setSlow(true), 12000); return () => clearTimeout(timer); }, []);
  return <section role="status" className="rounded-2xl border border-cyan-200 bg-white p-4 text-sm text-[#164C68]">
    <p className="font-bold">Menyiapkan halaman…</p>
    {slow && <><p className="mt-2 text-xs leading-5">Memuat lebih lama dari biasanya. Periksa koneksi atau buka versi terbaru.</p><button onClick={() => location.reload()} className="mt-3 min-h-11 rounded-xl bg-[#164C68] px-4 text-xs font-bold text-white">Muat versi terbaru</button></>}
  </section>;
}
export class RouteLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error('Cahaya route loading failed', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section role="alert" data-route-load-error className="rounded-2xl border border-amber-200 bg-white p-4 text-[#164C68]">
      <h2 className="text-base font-bold">Bagian ini belum dapat dimuat</h2>
      <p className="mt-2 text-sm leading-6">Koneksi terputus atau versi halaman sudah berubah. Menu lain tetap dapat dibuka.</p>
      <button onClick={() => location.reload()} className="mt-3 min-h-11 rounded-xl bg-[#164C68] px-4 text-sm font-bold text-white">Muat versi terbaru</button>
    </section>;
  }
}
