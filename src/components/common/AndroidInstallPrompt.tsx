import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const DISMISSED_KEY = 'cahaya_android_install_prompt_v1';

function isAndroidMobile() {
  if (typeof window === 'undefined') return false;
  return /Android/i.test(navigator.userAgent) && window.matchMedia('(max-width: 900px)').matches;
}

function isStandalone() {
  return typeof window !== 'undefined' && (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function AndroidInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isAndroidMobile() || isStandalone() || localStorage.getItem(DISMISSED_KEY)) return;

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      localStorage.setItem(DISMISSED_KEY, 'installed');
      setVisible(false);
      setInstallEvent(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!visible || !installEvent) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, 'dismissed');
    setVisible(false);
    setInstallEvent(null);
  };

  const install = async () => {
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    localStorage.setItem(DISMISSED_KEY, choice.outcome === 'accepted' ? 'installed' : 'dismissed');
    setVisible(false);
    setInstallEvent(null);
  };

  return (
    <div className="fixed inset-x-3 bottom-4 z-[120] md:hidden rounded-2xl border border-cyan-200 bg-white/95 p-3 shadow-2xl backdrop-blur-md">
      <div className="flex items-start gap-3">
        <img
          src="/icons/cahaya-tahfidz-logo.png"
          alt="Logo Cahaya Tahfidz"
          className="h-10 w-10 shrink-0 rounded-xl bg-white p-0.5 object-contain border border-cyan-100 shadow-2xs"
        />
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-black text-[#164C68]">Pasang Cahaya Tahfidz</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">Akses lebih nyaman dan notifikasi murojaah tetap berjalan di Android.</p>
          <div className="mt-2 flex gap-2">
            <button onClick={install} className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-black text-white">Pasang sekarang</button>
            <button onClick={dismiss} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">Nanti</button>
          </div>
        </div>
        <button onClick={dismiss} aria-label="Tutup tawaran instalasi" className="rounded-lg p-1 text-slate-400"><X size={16} /></button>
      </div>
    </div>
  );
}
