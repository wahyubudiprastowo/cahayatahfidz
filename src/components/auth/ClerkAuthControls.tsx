import { Show, UserButton } from '@clerk/react';
import { useAppAuth } from './ClerkAuthContext';

export function ClerkAuthControls() {
  const { isSignedIn, userEmail, signOut } = useAppAuth();

  const openModal = (mode: 'login' | 'register') => {
    window.dispatchEvent(new CustomEvent('cahaya:open-auth-modal', { detail: { mode } }));
  };

  if (isSignedIn) {
    return (
      <div className="flex items-center gap-1.5">
        <Show when="signed-in">
          <UserButton />
        </Show>
        <Show when="signed-out">
          <button
            type="button"
            onClick={() => void signOut?.()}
            title={userEmail || 'Keluar akun Google'}
            className="inline-flex min-h-11 items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-black hover:bg-emerald-100 cursor-pointer"
          >
            <span className="max-w-[110px] truncate">{userEmail || 'Google Aktif'}</span>
            <span className="text-[10px] text-rose-700">Keluar</span>
          </button>
        </Show>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => openModal('login')}
        className="inline-flex min-h-11 items-center px-2.5 py-1.5 rounded-xl border border-[#C9E1ED] bg-white text-[#164C68] text-xs font-black hover:border-[#08B9EF] cursor-pointer"
      >
        Masuk
      </button>
      <button
        type="button"
        onClick={() => openModal('register')}
        className="hidden sm:inline-flex min-h-11 items-center px-2.5 py-1.5 rounded-xl bg-[#08B9EF] text-white text-xs font-black hover:bg-cyan-600 cursor-pointer"
      >
        Daftar
      </button>
    </div>
  );
}
