import React, { Component, useEffect, useState, type ComponentType, type ReactNode } from 'react';

const RETRY_DELAYS_MS = [400, 1200];

export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): React.ComponentType<React.ComponentProps<T>> {
  let resolvedComponent: T | null = null;

  const RetryableLazy: React.FC<React.ComponentProps<T>> = (props) => {
    const [Comp, setComp] = useState<T | null>(() => resolvedComponent);
    const [error, setError] = useState<unknown>(null);

    useEffect(() => {
      if (resolvedComponent) {
        if (Comp !== resolvedComponent) setComp(() => resolvedComponent);
        return;
      }
      let cancelled = false;
      void (async () => {
        let lastError: unknown;
        for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
          try {
            const mod = await factory();
            resolvedComponent = mod.default;
            if (!cancelled) setComp(() => mod.default);
            return;
          } catch (err) {
            lastError = err;
            if (attempt < RETRY_DELAYS_MS.length) {
              await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
            }
          }
        }
        if (!cancelled) setError(lastError);
      })();
      return () => {
        cancelled = true;
      };
    }, []);

    if (error) throw error;
    if (!Comp) return <RouteLoading />;
    return <Comp {...props} />;
  };

  return RetryableLazy;
}

export function RouteLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setSlow(true), 12000); return () => clearTimeout(timer); }, []);
  return <section role="status" className="rounded-2xl border border-cyan-200 bg-white p-4 text-sm text-[#164C68]">
    <p className="font-bold">Menyiapkan halaman…</p>
    {slow && <><p className="mt-2 text-xs leading-5">Memuat lebih lama dari biasanya. Periksa koneksi atau buka versi terbaru.</p><button onClick={() => location.reload()} className="mt-3 min-h-11 rounded-xl bg-[#164C68] px-4 text-xs font-bold text-white">Muat versi terbaru</button></>}
  </section>;
}

export class RouteLoadBoundary extends Component<
  { children: ReactNode; resetKey?: string },
  { failed: boolean; retryNonce: number }
> {
  state = { failed: false, retryNonce: 0 };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error('Cahaya route loading failed', error); }
  componentDidUpdate(prevProps: Readonly<{ children: ReactNode; resetKey?: string }>) {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }
  render() {
    if (!this.state.failed) {
      return <React.Fragment key={this.state.retryNonce}>{this.props.children}</React.Fragment>;
    }
    return <section role="alert" data-route-load-error className="rounded-2xl border border-amber-200 bg-white p-4 text-[#164C68]">
      <h2 className="text-base font-bold">Bagian ini belum dapat dimuat</h2>
      <p className="mt-2 text-sm leading-6">Koneksi terputus atau versi halaman sudah berubah. Menu lain tetap dapat dibuka.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => this.setState((prev) => ({ failed: false, retryNonce: prev.retryNonce + 1 }))}
          className="min-h-11 rounded-xl bg-[#08B9EF] px-4 text-sm font-bold text-white cursor-pointer"
        >
          Coba lagi
        </button>
        <button
          type="button"
          onClick={() => location.reload()}
          className="min-h-11 rounded-xl bg-[#164C68] px-4 text-sm font-bold text-white cursor-pointer"
        >
          Muat versi terbaru
        </button>
      </div>
    </section>;
  }
}
