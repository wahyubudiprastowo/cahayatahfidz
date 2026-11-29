import React, { Component, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export class ProgressLoadBoundary extends Component<{ children: ReactNode; onClose?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    const message = <div role="alert" className="rounded-2xl border border-sky-200 bg-white p-4 text-center text-[#164C68]">
      <p className="text-sm font-bold">Grafik belum dapat dimuat</p>
      <p className="mt-2 text-xs">Periksa koneksi, lalu muat ulang halaman. Menu belajar lainnya tetap bisa digunakan.</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-xl bg-sky-50 px-3 text-xs font-bold">Muat ulang halaman</button>
        {this.props.onClose && <button type="button" onClick={this.props.onClose} className="min-h-11 rounded-xl bg-sky-50 px-3 text-xs font-bold">Tutup rapor</button>}
      </div>
    </div>;
    return this.props.onClose ? createPortal(<div role="dialog" aria-modal="true" aria-label="Rapor belum dapat dimuat" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">{message}</div>, document.body) : message;
  }
}
