import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Star,
  Home,
  Sparkles,
  BookOpen,
  Compass,
  User,
  Crown,
  Moon,
  ChevronDown,
  Calendar,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { ChildProfile, NavigationTab, UserAccount } from '../../types';
import { StorageService } from '../../services/storageService';
import { ChildMenuModal } from './ChildMenuModal';
import { ParentMenuModal } from './ParentMenuModal';
import { ClerkAuthControls } from '../auth/ClerkAuthControls';

interface HeaderProps {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  activeChild?: ChildProfile;
  childrenList?: ChildProfile[];
  onSwitchChild?: (childId: string) => void;
  onOpenAddChild?: () => void;
  rightAction?: React.ReactNode;
  userAccount?: UserAccount;
  onOpenAuth?: (mode: 'login' | 'register' | 'switch') => void;
  onOpenPlanModal?: () => void;
  onOpenParentDashboard?: () => void;
  onOpenTeacherDashboard?: () => void;
  onOpenAiTokens?: () => void;
  activeTab?: NavigationTab;
  onTabChange?: (tab: NavigationTab) => void;
  murojaahDueCount?: number;
  onOpenIbadahModal?: (tab?: 'jadwal' | 'adab' | 'doa' | 'tasbih' | 'notifikasi') => void;
  onOpenStarShop?: () => void;
  onOpenChildSwitcher?: () => void;
  onAccountUpdated?: (account: UserAccount) => void;
  onOpenCalendar?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onBack,
  activeChild,
  childrenList = [],
  onSwitchChild,
  onOpenAddChild,
  rightAction,
  userAccount,
  onOpenAuth,
  onOpenPlanModal,
  onOpenParentDashboard,
  onOpenTeacherDashboard,
  onOpenAiTokens,
  activeTab,
  onTabChange,
  murojaahDueCount = 0,
  onOpenStarShop,
  onOpenChildSwitcher,
  onAccountUpdated,
  onOpenCalendar,
}) => {
  const [showChildMenu, setShowChildMenu] = useState<boolean>(false);
  const [showParentMenu, setShowParentMenu] = useState<boolean>(false);
  const [showHeaderActions, setShowHeaderActions] = useState(false);
  useEffect(() => { setShowHeaderActions(false); }, [activeTab, title]);
  useEffect(() => {
    if (!showHeaderActions && !showChildMenu && !showParentMenu) return;
    const close = (event: Event) => {
      if (event.defaultPrevented || (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Escape')) return;
      const dialog = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter(d => d.getBoundingClientRect().width > 0).at(-1);
      // Let a player or another modal above the header handle its own Back action.
      if (dialog && !['Ruang Profil Santri', 'Menu Orang Tua dan Wali'].includes(dialog.ariaLabel || '')) return;
      event.preventDefault();
      if (dialog?.ariaLabel === 'Menu Orang Tua dan Wali') setShowParentMenu(false);
      else if (dialog?.ariaLabel === 'Ruang Profil Santri') setShowChildMenu(false);
      else setShowHeaderActions(false);
    };
    window.addEventListener('cahaya:android-back', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('cahaya:android-back', close);
      window.removeEventListener('keydown', close);
    };
  }, [showHeaderActions, showChildMenu, showParentMenu]);
  const registeredChildren = childrenList.filter((child) => child.id !== 'guest-child');

  // 5 Clean Core Learning Navigation Tabs on Desktop (Anti-clutter)
  const desktopTabs = [
    { id: 'beranda' as NavigationTab, label: 'Beranda', icon: Home },
    {
      id: 'tahfiz' as NavigationTab,
      label: 'Tahfiz',
      icon: Sparkles,
      badge: murojaahDueCount > 0 ? murojaahDueCount : undefined,
    },
    { id: 'alquran' as NavigationTab, label: "Al-Qur'an", icon: BookOpen },
    { id: 'ibadah' as NavigationTab, label: 'Ibadah & Adab', icon: Moon },
    { id: 'game' as NavigationTab, label: 'Dunia Game', icon: Compass },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#EEF8FF]/95 backdrop-blur-md px-3 sm:px-5 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 border-b border-[#C9E1ED]/60 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 min-h-[58px] min-w-0">
        {/* Zone 1: Left Brand or Back Button */}
        <div className="flex items-center gap-2.5 shrink-0">
          {onBack ? (
            <button
              onClick={onBack}
              aria-label="Kembali"
              className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#C9E1ED] text-[#164C68] hover:bg-[#EEF8FF] active:scale-95 transition-all shadow-xs cursor-pointer text-xs font-bold"
            >
              <ArrowLeft size={16} strokeWidth={2.5} />
              <span className="hidden sm:inline">Kembali</span>
            </button>
          ) : (
            <div
              onClick={() => onTabChange && onTabChange('beranda')}
              className="flex items-center gap-2 cursor-pointer group"
              title="Cahaya Tahfiz - Beranda"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#08B9EF] to-teal-400 text-white flex items-center justify-center font-black text-sm shadow-xs group-hover:scale-105 transition-transform shrink-0">
                ✨
              </div>
              <div className="hidden sm:block">
                <span className="text-sm font-black text-[#164C68] font-heading tracking-tight block leading-none">
                  Cahaya Tahfiz
                </span>
                <span className="text-[10px] text-[#8C9BA7] font-bold block leading-none mt-0.5">
                  Santri AI & Qur'an
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Zone 2: Center Primary Navigation (Desktop) or Title (Mobile) */}
        <div className="flex-1 px-1 sm:px-2 flex justify-center min-w-0 overflow-hidden">
          {/* Mobile Center Title */}
          <div className={`text-center overflow-hidden px-1`}>
            <h1 className="text-sm font-bold text-[#164C68] truncate font-heading tracking-tight">
              {title || 'Cahaya Tahfiz'}
            </h1>
            {subtitle && (
              <p className="text-[11px] text-[#8C9BA7] font-medium truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Zone 3: Right Unified Stats & Clearly Separated Child vs Parent Triggers */}
        <button type="button" aria-label="Menu akun dan kalender" aria-expanded={showHeaderActions} aria-controls="header-actions" onClick={() => setShowHeaderActions(value => !value)} className="md:hidden min-h-12 shrink-0 rounded-xl border border-[#C9E1ED] bg-white px-3 text-sm font-semibold text-[#164C68]">{showHeaderActions ? 'Tutup' : 'Menu'}</button>
        <div id="header-actions" onClickCapture={event => { if ((event.target as HTMLElement).closest('[aria-label="Buka Kalender & Evaluasi Santri"],[aria-label^="Profil Santri:"],[aria-label="Menu Orang Tua & Dasbor Wali"]')) setShowHeaderActions(false); }} className={`${showHeaderActions ? 'flex' : 'hidden'} absolute top-full inset-x-3 mt-1 z-40 min-w-0 flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#C9E1ED] bg-white p-3 shadow-lg md:relative md:inset-auto md:mt-0 md:flex md:w-auto md:shrink-0 md:flex-nowrap md:border-0 md:bg-transparent md:p-0 md:shadow-none xl:gap-2`}>
          {import.meta.env.VITE_CLERK_PUBLISHABLE_KEY && <ClerkAuthControls />}
          {rightAction ? (
            rightAction
          ) : activeChild ? (
            <div className="flex items-center gap-1 sm:gap-1.5">
              {/* Gamification Counters: Streak & Stars */}
              <div className="hidden lg:flex items-center gap-1 px-2 py-1 rounded-full bg-orange-50 border border-orange-200/80 text-orange-600 text-xs font-bold shadow-2xs">
                <Flame size={13} className="fill-orange-500 text-orange-500 shrink-0" />
                <span className="font-mono">{activeChild.streakDays}</span>
              </div>

              <button
                type="button"
                onClick={onOpenStarShop}
                className="hidden xs:flex items-center gap-1 px-2 py-1 rounded-full bg-yellow-50 hover:bg-yellow-100 border border-yellow-200/80 text-amber-700 text-xs font-bold shadow-2xs cursor-pointer active:scale-95 transition-all"
                title="Beli Bintang & Camilan Pet"
              >
                <Star size={13} className="fill-yellow-400 text-yellow-500 shrink-0" />
                <span className="font-mono">{activeChild.totalStars}</span>
                <span className="text-[10px] font-black text-amber-600 ml-0.5">+</span>
              </button>

              {/* TOMBOL KALENDER SANTRI (Daily Adab, Rekap Kronologis & Ujian) */}
              {onOpenCalendar && (
                <button
                  type="button"
                  onClick={onOpenCalendar}
                  aria-label="Buka Kalender & Evaluasi Santri"
                    className="flex min-h-11 min-w-11 items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-2xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 active:scale-95 transition-all shadow-2xs cursor-pointer group whitespace-nowrap"
                  title="Kalender Progres Santri (Daily Task Adab, Rekap Kronologis & Ujian Hafalan)"
                >
                  <Calendar size={13} className="text-teal-700 shrink-0" />
                  <span className="hidden sm:inline text-xs font-black">
                    Kalender
                  </span>
                </button>
              )}

              {/* 1. TOMBOL SANTRI (Menu Khusus Anak & Ganti Santri) */}
              <button
                type="button"
                onClick={() => setShowChildMenu(true)}
                aria-label={`Profil Santri: ${activeChild.name}`}
                className="flex min-h-11 min-w-11 items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-2xl bg-white border border-[#C9E1ED] hover:border-[#08B9EF] active:scale-95 transition-all shadow-xs cursor-pointer group whitespace-nowrap"
                title={`Profil Santri: ${activeChild.name} (Klik untuk Capaian, Bintang & Ganti Santri)`}
              >
                <span className="text-base sm:text-lg leading-none shrink-0" role="img" aria-label="Avatar Santri">
                  {activeChild.avatar}
                </span>

                <span className="text-xs font-black text-[#164C68] max-w-[60px] sm:max-w-[85px] truncate">
                  {activeChild.name}
                </span>

                <ChevronDown size={12} className="text-[#8C9BA7] group-hover:text-[#164C68] transition-colors shrink-0" />
              </button>

              {/* 2. TOMBOL RUANG GURU */}
              {userAccount?.role === 'guru' && onOpenTeacherDashboard && (
                <button
                  type="button"
                  onClick={onOpenTeacherDashboard}
                  className="flex items-center gap-1 rounded-2xl border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-black text-indigo-800 shadow-xs transition-all hover:border-indigo-400 active:scale-95"
                  title="Buka Ruang Guru"
                >
                  <GraduationCap size={15} />
                  <span className="hidden sm:inline">Guru</span>
                </button>
              )}

              {/* 3. TOMBOL MENU ORANG TUA (Parent Dashboard, Jenjang Akses & Akun) */}
              <button
                type="button"
                onClick={() => setShowParentMenu(true)}
                aria-label="Menu Orang Tua & Dasbor Wali"
                className="flex min-h-11 min-w-11 items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-2xl bg-gradient-to-r from-slate-50 to-cyan-50/80 border border-[#C9E1ED] hover:border-[#164C68] active:scale-95 transition-all shadow-xs cursor-pointer group whitespace-nowrap"
                title={`Menu Orang Tua (${StorageService.getAccountTier(userAccount).toUpperCase()}) - Dasbor Wali, Jenjang & Pengaturan`}
              >
                <ShieldCheck size={17} className="shrink-0 text-[#164C68]" aria-hidden="true" />

                <span className="hidden sm:inline text-xs font-black text-[#164C68]">
                  Orang Tua
                </span>

                {(() => {
                  const tier = StorageService.getAccountTier(userAccount);
                  return (
                    <span
                      className={`hidden sm:inline text-[9px] font-black px-1.5 py-0.2 rounded-md uppercase shrink-0 ${
                        tier === 'pro'
                          ? 'bg-amber-400 text-amber-950 font-bold shadow-2xs'
                          : tier === 'free'
                          ? 'bg-emerald-100 text-emerald-800 font-bold border border-emerald-300'
                          : 'bg-amber-100 text-amber-900 font-bold border border-amber-300'
                      }`}
                    >
                      {tier === 'pro' ? 'PRO 👑' : tier === 'free' ? 'FREE' : 'TAMU'}
                    </span>
                  );
                })()}
              </button>
            </div>
          ) : (
            <div className="w-8" />
          )}
        </div>
        <div className="hidden xl:block w-full basis-full" aria-label="Navigasi desktop" data-desktop-navigation>
          {activeTab && onTabChange ? (
            <div className="hidden xl:flex w-full items-center justify-center gap-1 bg-white/90 border border-[#C9E1ED] p-1 rounded-2xl shadow-xs">
              {desktopTabs.map((t) => {
                const Icon = t.icon;
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onTabChange(t.id)}
                    className={`flex min-w-0 flex-1 justify-center min-h-11 items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-xl text-sm font-bold transition-all cursor-pointer relative whitespace-nowrap ${
                      isActive
                        ? 'bg-[#08B9EF] text-white shadow-xs'
                        : 'text-[#8C9BA7] hover:text-[#164C68] hover:bg-slate-100/70'
                    }`}
                  >
                    <Icon size={14} strokeWidth={isActive ? 2.5 : 2} />
                    <span>{t.label}</span>
                    {t.badge ? (
                      <span title={`${t.badge} ayat ditandai untuk diulang; bukan kuota AI atau nilai bacaan`} className="bg-[#FF946F] text-white text-[9px] font-black px-1.5 py-0.2 rounded-full border border-white">
                        {t.badge} ulang
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}

        </div>
      </header>

      {/* 1. Modal Menu Santri (Khusus Anak: Bintang, Ganti Santri, Pet) */}
      {activeChild && userAccount && (
        <ChildMenuModal
          isOpen={showChildMenu}
          onClose={() => setShowChildMenu(false)}
          activeChild={activeChild}
          childrenList={registeredChildren.length > 0 ? registeredChildren : [activeChild]}
          userAccount={userAccount}
          onSwitchChild={(childId) => {
            if (onSwitchChild) onSwitchChild(childId);
          }}
          onOpenAddChild={() => {
            if (onOpenAddChild) onOpenAddChild();
          }}
          onOpenStarShop={onOpenStarShop}
          onOpenCompanionRoom={() => {
            if (onTabChange) onTabChange('game');
          }}
        />
      )}

      {/* 2. Modal Menu Orang Tua (Khusus Wali: Jenjang Akun Guest/Free/Pro, Dasbor Wali, Token AI, PIN) */}
      {activeChild && userAccount && (
        <ParentMenuModal
          isOpen={showParentMenu}
          onClose={() => setShowParentMenu(false)}
          userAccount={userAccount}
          activeChild={activeChild}
          childrenList={registeredChildren.length > 0 ? registeredChildren : [activeChild]}
          onOpenAuth={(mode) => {
            if (onOpenAuth) onOpenAuth(mode);
          }}
          onOpenPlanModal={() => {
            if (onOpenPlanModal) onOpenPlanModal();
          }}
          onOpenParentDashboard={() => {
            if (onOpenParentDashboard) {
              onOpenParentDashboard();
            } else if (onTabChange) {
              onTabChange('akun');
            }
          }}
          onOpenAiTokens={onOpenAiTokens}
          onOpenChildManager={() => {
            if (onOpenChildSwitcher) {
              onOpenChildSwitcher();
            } else {
              setShowChildMenu(true);
            }
          }}
          onNavigateToAkunTab={() => {
            if (onTabChange) onTabChange('akun');
          }}
          onAccountUpdated={(updatedAcc) => {
            if (onAccountUpdated) onAccountUpdated(updatedAcc);
          }}
          onOpenCalendar={onOpenCalendar}
        />
      )}
    </>
  );
};
