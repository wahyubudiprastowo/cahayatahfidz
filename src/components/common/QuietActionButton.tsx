import React, { useEffect, useState } from 'react';

let loadButton: Promise<void> | undefined;
function loadSakugaButton() {
  if (customElements.get('sakuga-button')) return Promise.resolve();
  return loadButton ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vfx/sakuga-button.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); loadButton = undefined; reject(new Error('VFX unavailable')); };
    document.head.appendChild(script);
  });
}

// Progressive enhancement: the native button remains usable if effects fail to load.
export function QuietActionButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  const [enhanced, setEnhanced] = useState(false);
  useEffect(() => {
    let mounted = true;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      if (media.matches) { setEnhanced(false); return; }
      void loadSakugaButton().then(() => { if (mounted && !media.matches) setEnhanced(true); }).catch(() => {});
    };
    update();
    media.addEventListener('change', update);
    return () => { mounted = false; media.removeEventListener('change', update); };
  }, []);
  if (enhanced) return React.createElement('sakuga-button', {
    variant: 'secondary', className: 'quiet-action', onClick,
  }, children);
  return <button type="button" onClick={onClick} className="min-h-12 rounded-xl border border-[#C9E1ED] bg-white px-3 py-2 text-xs font-bold text-[#164C68] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600">{children}</button>;
}
