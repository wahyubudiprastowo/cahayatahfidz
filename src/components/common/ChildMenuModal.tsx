import React from 'react';
import {
  X,
  Star,
  Flame,
  Sparkles,
  ShoppingBag,
  Home,
  Award,
  PlusCircle,
  Check,
  ChevronRight,
} from 'lucide-react';
import { ChildProfile, UserAccount } from '../../types';
import { getLevelForXp } from '../../data/levelsAndAchievements';
import { StorageService } from '../../services/storageService';

interface ChildMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeChild: ChildProfile;
  childrenList: ChildProfile[];
  userAccount: UserAccount;
  onSwitchChild: (childId: string) => void;
  onOpenAddChild: () => void;
  onOpenStarShop?: () => void;
  onOpenCompanionRoom?: () => void;
  onOpenAchievements?: () => void;
}

export const ChildMenuModal: React.FC<ChildMenuModalProps> = ({
  isOpen,
  onClose,
  activeChild,
  childrenList,
  userAccount,
  onSwitchChild,
  onOpenAddChild,
  onOpenStarShop,
  onOpenCompanionRoom,
  onOpenAchievements,
}) => {
  if (!isOpen) return null;

  const levelInfo = getLevelForXp(activeChild.totalXp);
  const registeredChildren = childrenList.filter((child) => child.id !== 'guest-child');
  const isPro = StorageService.isProAccount(userAccount);
  const isParentProfile =
    activeChild.avatar === '🧑' ||
    activeChild.avatar === '🧕' ||
    activeChild.avatar === '🧔' ||
    activeChild.avatar === '👩' ||
    activeChild.avatar === '👨' ||
    activeChild.avatar === '🧓' ||
    activeChild.avatar === '🕌' ||
    activeChild.name.toLowerCase().includes('ayah') ||
    activeChild.name.toLowerCase().includes('bunda') ||
    activeChild.name.toLowerCase().includes('umi') ||
    activeChild.name.toLowerCase().includes('abi') ||
    activeChild.name.toLowerCase().includes('orang tua') ||
    activeChild.name.toLowerCase().includes('wali');

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-5 sm:pt-[calc(1.25rem+env(safe-area-inset-top))] sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] bg-slate-950/45 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isParentProfile ? 'Ruang Profil Orang Tua / Wali' : 'Ruang Profil Santri'}
        className={`w-full max-w-sm sm:max-w-md rounded-3xl border-2 shadow-2xl overflow-hidden mt-12 sm:mt-14 max-h-[calc(100dvh-5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] sm:max-h-[calc(100dvh-7rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex flex-col text-left font-sans animate-in slide-in-from-top-3 duration-200 ${
          isParentProfile
            ? 'bg-slate-900/90 text-white border-cyan-400/40 backdrop-blur-2xl ring-1 ring-white/10'
            : 'bg-white text-slate-800 border-[#C9E1ED]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Child/Parent Header */}
        <div
          className={`p-4 text-white flex items-center justify-between shadow-sm ${
            isParentProfile
              ? 'bg-gradient-to-r from-slate-950 via-[#0d2e40] to-teal-900 border-b border-cyan-500/30'
              : 'bg-gradient-to-r from-[#08B9EF] via-cyan-500 to-teal-500'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{isParentProfile ? '🛡️' : '🎒'}</span>
            <div>
              <h3 className="text-sm font-black font-heading tracking-tight">
                {isParentProfile ? 'Ruang Profil Orang Tua / Wali' : 'Ruang Profil Santri'}
              </h3>
              <p className={`text-[10px] font-medium ${isParentProfile ? 'text-cyan-200' : 'text-cyan-100'}`}>
                {isParentProfile
                  ? 'Pusat capaian, bintang, & kelola profil belajar keluarga'
                  : 'Pusat capaian, bintang, dan ganti profil belajar anak'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-11 min-h-11 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* 1. Main Active Child/Parent Card */}
          <div
            className={`rounded-3xl p-4 shadow-xs space-y-3 ${
              isParentProfile
                ? 'bg-gradient-to-br from-slate-800/80 via-[#10354a]/85 to-slate-800/80 border border-cyan-400/40 text-white'
                : 'bg-gradient-to-br from-cyan-50 via-sky-50 to-emerald-50 border-2 border-cyan-200'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div
                className={`w-16 h-16 rounded-3xl flex items-center justify-center text-4xl shadow-xs shrink-0 ${
                  isParentProfile
                    ? 'bg-slate-900/80 border-2 border-cyan-400/50 shadow-cyan-500/20'
                    : 'bg-white border-2 border-cyan-300'
                }`}
              >
                {activeChild.avatar}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className={`text-base font-black truncate ${isParentProfile ? 'text-white' : 'text-[#164C68]'}`}>
                    {activeChild.name}
                  </h4>
                  {isParentProfile && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-teal-400 text-slate-950 uppercase shadow-xs">
                      Wali
                    </span>
                  )}
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase border ${
                    isParentProfile
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                      : 'bg-cyan-100 text-[#164C68] border-cyan-300'
                  }`}>
                    {activeChild.learningLevel}
                  </span>
                </div>
                <p className={`text-xs font-bold mt-0.5 ${isParentProfile ? 'text-slate-300' : 'text-slate-600'}`}>
                  {levelInfo.badge} Level {levelInfo.level} ({levelInfo.title})
                </p>
              </div>
            </div>

            {/* Gamification Stats: Stars, XP, Streak */}
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className={`p-2 rounded-2xl shadow-2xs ${isParentProfile ? 'bg-white/10 border border-white/10' : 'bg-white/90 border border-amber-200'}`}>
                <div className="flex items-center justify-center gap-1 text-amber-400 font-black text-sm">
                  <Star size={14} className="fill-amber-400 text-amber-500" />
                  <span>{activeChild.totalStars}</span>
                </div>
                <span className={`text-[9px] font-bold block mt-0.5 ${isParentProfile ? 'text-slate-300' : 'text-slate-500'}`}>
                  Bintang
                </span>
              </div>

              <div className={`p-2 rounded-2xl shadow-2xs ${isParentProfile ? 'bg-white/10 border border-white/10' : 'bg-white/90 border border-purple-200'}`}>
                <div className="flex items-center justify-center gap-1 text-cyan-300 font-black text-sm">
                  <Sparkles size={14} />
                  <span>{activeChild.totalXp}</span>
                </div>
                <span className={`text-[9px] font-bold block mt-0.5 ${isParentProfile ? 'text-slate-300' : 'text-slate-500'}`}>
                  Total XP
                </span>
              </div>

              <div className={`p-2 rounded-2xl shadow-2xs ${isParentProfile ? 'bg-white/10 border border-white/10' : 'bg-white/90 border border-orange-200'}`}>
                <div className="flex items-center justify-center gap-1 text-orange-400 font-black text-sm">
                  <Flame size={14} className="fill-orange-500 text-orange-500" />
                  <span>{activeChild.streakDays}</span>
                </div>
                <span className={`text-[9px] font-bold block mt-0.5 ${isParentProfile ? 'text-slate-300' : 'text-slate-500'}`}>
                  Hari Rajin
                </span>
              </div>
            </div>

            {/* Medali Digital Bar */}
            {(() => {
              const badges = StorageService.getChildBadges(activeChild.id);
              const sessions = StorageService.getFullSessionsCount(activeChild.id);
              return (
                <div
                  className={`p-2.5 rounded-2xl flex items-center justify-between shadow-2xs ${
                    isParentProfile
                      ? 'bg-white/10 border border-white/10 text-white'
                      : 'bg-white/90 border border-amber-300 text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🏅</span>
                    <div>
                      <span
                        className={`text-[9px] font-black uppercase block ${
                          isParentProfile ? 'text-amber-300' : 'text-amber-900'
                        }`}
                      >
                        Medali Digital Sesi Hafalan
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          isParentProfile ? 'text-slate-200' : 'text-slate-800'
                        }`}
                      >
                        {badges.length > 0 ? `${badges.length} Medali Terbuka` : 'Menuju Medali Pertama'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isParentProfile
                        ? 'text-amber-200 bg-amber-500/20 border-amber-400/40'
                        : 'text-amber-900 bg-amber-100 border-amber-300'
                    }`}
                  >
                    {sessions} Sesi Selesai
                  </span>
                </div>
              );
            })()}
          </div>

          {/* 2. Switch Child Profile List */}
          <div
            className={`rounded-2xl p-3 space-y-2 border-2 ${
              isParentProfile
                ? 'bg-slate-800/80 border-white/10'
                : 'bg-white border-[#C9E1ED]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[10px] font-black uppercase tracking-wider ${
                  isParentProfile ? 'text-cyan-300' : 'text-[#8C9BA7]'
                }`}
              >
                PILIH PROFIL LAIN ({registeredChildren.length} TERDAFTAR)
              </span>
              <button
                onClick={() => {
                  onClose();
                  onOpenAddChild();
                }}
                className={`text-[11px] font-bold flex items-center gap-1 cursor-pointer min-h-11 ${
                  isParentProfile ? 'text-cyan-400 hover:text-cyan-300' : 'text-[#08B9EF] hover:underline'
                }`}
              >
                <PlusCircle size={13} />
                <span>Tambah Profil {isPro ? '👑' : ''}</span>
              </button>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
              {registeredChildren.map((c) => {
                const isSelected = c.id === activeChild.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      if (!isSelected) {
                        onSwitchChild(c.id);
                      }
                      onClose();
                    }}
                    className={`w-full p-2.5 rounded-xl flex items-center justify-between text-left transition-all cursor-pointer min-h-11 ${
                      isSelected
                        ? isParentProfile
                          ? 'bg-gradient-to-r from-cyan-400 to-teal-400 text-slate-950 font-black shadow-md ring-2 ring-cyan-300/50'
                          : 'bg-cyan-500 text-white font-bold shadow-xs'
                        : isParentProfile
                        ? 'bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200'
                        : 'bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#164C68]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xl shrink-0">{c.avatar}</span>
                      <div className="min-w-0">
                        <span className="text-xs font-bold truncate block">
                          {c.name}
                        </span>
                        <span
                          className={`text-[10px] block ${
                            isSelected
                              ? isParentProfile
                                ? 'text-slate-800'
                                : 'text-cyan-100'
                              : isParentProfile
                              ? 'text-slate-400'
                              : 'text-slate-500'
                          }`}
                        >
                          ⭐ {c.totalStars} Bintang • {c.learningLevel}
                        </span>
                      </div>
                    </div>

                    {isSelected ? (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                          isParentProfile
                            ? 'bg-slate-950 text-cyan-300'
                            : 'bg-white text-cyan-700'
                        }`}
                      >
                        Aktif
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-bold ${
                          isParentProfile ? 'text-slate-400' : 'text-slate-400'
                        }`}
                      >
                        Pilih
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Shortcuts (Star Shop, Room, Badges) */}
          <div className="space-y-2">
            <span
              className={`text-[10px] font-black uppercase tracking-wider block px-1 ${
                isParentProfile ? 'text-cyan-300' : 'text-[#8C9BA7]'
              }`}
            >
              {isParentProfile ? 'AKTIVITAS & RUANG PENDAMPING' : 'AKTIVITAS & PRESTASI SANTRI'}
            </span>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  onClose();
                  if (onOpenStarShop) onOpenStarShop();
                }}
                className={`p-3 rounded-2xl text-left transition-all cursor-pointer shadow-2xs group flex items-start gap-2.5 min-h-12 ${
                  isParentProfile
                    ? 'bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 text-white'
                    : 'bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-slate-800'
                }`}
              >
                <div className="w-8 h-8 rounded-xl bg-amber-400 text-amber-950 flex items-center justify-center shrink-0 shadow-2xs font-bold text-sm">
                  🛍️
                </div>
                <div className="min-w-0">
                  <span
                    className={`text-xs font-black block truncate ${
                      isParentProfile ? 'text-amber-200' : 'text-amber-950'
                    }`}
                  >
                    Toko Bintang
                  </span>
                  <span
                    className={`text-[10px] font-medium block truncate ${
                      isParentProfile ? 'text-slate-300' : 'text-amber-700'
                    }`}
                  >
                    Camilan & Hadiah
                  </span>
                </div>
              </button>

              <button
                onClick={() => {
                  onClose();
                  if (onOpenCompanionRoom) onOpenCompanionRoom();
                }}
                className={`p-3 rounded-2xl text-left transition-all cursor-pointer shadow-2xs group flex items-start gap-2.5 min-h-12 ${
                  isParentProfile
                    ? 'bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/30 text-white'
                    : 'bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-slate-800'
                }`}
              >
                <div className="w-8 h-8 rounded-xl bg-emerald-400 text-emerald-950 flex items-center justify-center shrink-0 shadow-2xs font-bold text-sm">
                  🏡
                </div>
                <div className="min-w-0">
                  <span
                    className={`text-xs font-black block truncate ${
                      isParentProfile ? 'text-emerald-200' : 'text-emerald-950'
                    }`}
                  >
                    Sahabat Belajar
                  </span>
                  <span
                    className={`text-[10px] font-medium block truncate ${
                      isParentProfile ? 'text-slate-300' : 'text-emerald-700'
                    }`}
                  >
                    Kamar Maskot Pet
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer Note */}
        <div
          className={`p-3 border-t text-center ${
            isParentProfile
              ? 'bg-slate-950/90 border-white/10 text-slate-300'
              : 'bg-slate-50 border-slate-100 text-slate-500'
          }`}
        >
          <p className="text-[11px] font-medium">
            💡 Untuk kontrol orang tua & langganan, gunakan tombol <strong>"Orang Tua"</strong> di samping.
          </p>
        </div>
      </div>
    </div>
  );
};
