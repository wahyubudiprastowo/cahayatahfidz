import React, { useState, useEffect } from 'react';
import { useClerk, useUser } from '@clerk/react';
import {
  User,
  Shield,
  Star,
  Sparkles,
  Flame,
  Award,
  Settings,
  ChevronRight,
  PlusCircle,
  Clock,
  LogOut,
  BarChart3,
  Coins,
  Lock,
  ShieldCheck,
  Gift,
  Copy,
  Check,
  Share2,
  MessageCircle,
  Send,
  Crown,
  Smartphone,
  KeyRound,
  Printer,
  Trophy,
} from 'lucide-react';
import { ChildProfile, UserAccount, PointsLedgerEntry } from '../../types';
import { StorageService } from '../../services/storageService';
import {
  getLevelForXp,
  ACHIEVEMENTS_CATALOG,
  SESSION_MEDALS_CATALOG,
  getNextMedalMilestone,
  SessionMedalDefinition,
} from '../../data/levelsAndAchievements';
import { Button } from '../common/Button';
import { ParentDashboardModal } from './ParentDashboardModal';
import { ChildProfileModal } from './ChildProfileModal';
import { WeeklyProgressModal } from '../progress/WeeklyProgressModal';
import { ProVsFreeModal } from '../subscription/ProVsFreeModal';
import { PaymentCheckoutModal } from '../subscription/PaymentCheckoutModal';
import { AiTokenTopupModal } from '../subscription/AiTokenTopupModal';
import { AffiliateDashboardModal } from '../affiliate/AffiliateDashboardModal';
import { AuthModal } from '../auth/AuthModal';
import { useAppAuth } from '../auth/ClerkAuthContext';
import { NotificationService } from '../../services/notificationService';

type ActiveSubscription = { plan_key: string; provider: string; starts_at: string | null; ends_at: string | null; status: string; is_current: boolean };
const subscriptionDate = (value: string | null) => value ? new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : 'Tanpa batas waktu';

interface AkunHomeProps {
  parentDashboardRequest?: number;
  onParentDashboardOpened?: () => void;
  userAccount: UserAccount;
  activeChild: ChildProfile;
  childrenList: ChildProfile[];
  onSwitchChild: (childId: string) => void;
  onRefreshData: () => void;
  onOpenCalendar?: () => void;
  onOpenTilawahAyah?: (surahNumber: number, ayahNumber: number) => void;
}

export const AkunHome: React.FC<AkunHomeProps> = ({
  parentDashboardRequest = 0,
  onParentDashboardOpened,
  userAccount,
  activeChild,
  childrenList,
  onSwitchChild,
  onRefreshData,
  onOpenCalendar,
  onOpenTilawahAyah,
}) => {
  const clerk = useClerk();
  const { user: clerkUser, isLoaded: clerkUserLoaded } = useUser();
  const { getToken } = useAppAuth();
  const [activeSubscription, setActiveSubscription] = useState<ActiveSubscription | null>(null);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  useEffect(() => { void NotificationService.hasServerSubscription().then(setPushEnabled).catch(() => setPushEnabled(false)); }, [clerkUser?.id]);
  const toggleWebPush = async () => {
    setPushBusy(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Masuk dengan akun Clerk terlebih dahulu.');
      if (!pushEnabled && !(await NotificationService.requestPermission())) throw new Error('Izin notifikasi belum diberikan di browser.');
      const success = pushEnabled ? await NotificationService.unregisterServerSubscription(token) : await NotificationService.registerServerSubscription(token);
      if (!success) throw new Error('Perangkat belum berhasil dihubungkan. Coba lagi setelah memastikan notifikasi diizinkan.');
      setPushEnabled(!pushEnabled);
      setPushMessage(pushEnabled ? 'Notifikasi perangkat dimatikan.' : 'Notifikasi perangkat aktif untuk pengumuman yang Anda pilih.');
    } catch (error: any) { setPushMessage(error.message || 'Pengaturan notifikasi gagal.'); }
    finally { setPushBusy(false); }
  };
  useEffect(() => {
    if (!clerkUser) { setActiveSubscription(null); return; }
    let cancelled = false;
    setSubscriptionLoading(true);
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const response = await fetch('/api/me/entitlements', { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) throw new Error('Status langganan belum dapat dimuat.');
        const payload = await response.json();
        if (!cancelled) setActiveSubscription(payload.subscription || null);
      } catch { if (!cancelled) setActiveSubscription(null); }
      finally { if (!cancelled) setSubscriptionLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [clerkUser?.id, userAccount.serverTier, getToken]);
  const twoFactorEnabled = clerkUser?.twoFactorEnabled === true;
  const openSecuritySettings = () => {
    if (clerkUser) clerk.openUserProfile();
    else setShowAuthModal(true);
  };
  const realChildrenCount = childrenList.filter((child) => child.id !== 'guest-child').length;
  const [showParentModal, setShowParentModal] = useState<boolean>(false);
  useEffect(() => {
    if (parentDashboardRequest > 0) {
      setShowParentModal(true);
      onParentDashboardOpened?.();
    }
  }, [parentDashboardRequest]);
  const [showAddChildModal, setShowAddChildModal] = useState<boolean>(false);
  const [showWeeklyReportModal, setShowWeeklyReportModal] = useState<boolean>(false);
  const [showPlanModal, setShowPlanModal] = useState<boolean>(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState<boolean>(false);
  const [showAiTokenModal, setShowAiTokenModal] = useState<boolean>(false);
  const [showAffiliateModal, setShowAffiliateModal] = useState<boolean>(false);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string>('1_year');
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [copiedAffiliate, setCopiedAffiliate] = useState<boolean>(false);
  const [selectedMedalDetail, setSelectedMedalDetail] = useState<SessionMedalDefinition | null>(null);
  const affiliateCode = userAccount.affiliateCode || StorageService.generateAffiliateCode(userAccount);

  const childBadges = StorageService.getChildBadges(activeChild.id);
  const fullSessionsCount = StorageService.getFullSessionsCount(activeChild.id);
  const milestoneProgress = getNextMedalMilestone(fullSessionsCount);

  const handleCopyAffiliateCode = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(affiliateCode);
    setCopiedAffiliate(true);
    setTimeout(() => setCopiedAffiliate(false), 2500);
  };

  const handleShareAffiliateWhatsApp = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const shareUrl = `https://cahayatahfiz.id/daftar?ref=${affiliateCode}`;
    const text = `Assalamu'alaikum! Yuk temani anak belajar & menghafal Al-Qur'an dengan aplikasi cerdas Cahaya Tahfiz. Belajar jadi seru dengan Coach bacaan, arena game interaktif, dan laporan progres belajar! Dapatkan akses khusus dengan kode rujukan saya: *${affiliateCode}* di link ini: ${shareUrl}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleShareAffiliateTelegram = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const shareUrl = `https://cahayatahfiz.id/daftar?ref=${affiliateCode}`;
    const text = `Assalamu'alaikum! Yuk temani anak belajar & menghafal Al-Qur'an dengan aplikasi cerdas Cahaya Tahfiz. Belajar jadi seru dengan Coach bacaan, arena game interaktif, dan laporan progres belajar! Dapatkan akses khusus dengan kode rujukan saya: *${affiliateCode}* di link ini: ${shareUrl}`;
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`, '_blank');
  };

  const [ledgerEntries] = useState<PointsLedgerEntry[]>(() =>
    StorageService.getLedger(activeChild.id)
  );

  const levelInfo = getLevelForXp(activeChild.totalXp);

  return (
    <div className="space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200">
      {/* Title & Introduction */}
      <div className="pt-1 pb-1">
        <h1 className="text-xl sm:text-2xl font-black font-heading text-[#164C68] tracking-tight">
          Pusat Akun & Sistem
        </h1>
        <p className="text-xs text-[#8C9BA7] font-medium mt-0.5">
          Kelola profil santri, akun orang tua, langganan PRO, dan dasbor wali
        </p>
      </div>

      {/* 01. PROFIL SANTRI AKTIF & MULTI-ANAK */}
      <div className="space-y-2.5">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          01. PROFIL SANTRI & MULTI-ANAK
        </span>

        {/* Active Child Profile Card */}
        <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-5 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-3xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-4xl shadow-xs shrink-0">
              {activeChild.avatar}
            </div>
            <div>
              <h2 className="text-xl font-black text-[#164C68] font-heading">
                {activeChild.name}
              </h2>
              <div className="flex items-center gap-2 text-xs font-bold text-[#8C9BA7] mt-0.5">
                <span>{levelInfo.badge} Level {levelInfo.level}</span>
                <span>•</span>
                <span className="text-amber-600 flex items-center gap-0.5">
                  <Star size={12} className="fill-amber-400 text-amber-500" />
                  {activeChild.totalStars} Bintang
                </span>
              </div>
              <span className="inline-block mt-1 text-[10px] font-bold text-cyan-800 bg-cyan-100 px-2 py-0.2 rounded-full uppercase">
                Tingkat: {activeChild.learningLevel}
              </span>
            </div>
          </div>
        </div>

        {/* Switch Child Profile Horizontal Bar */}
        <div className="bg-white border border-[#C9E1ED] rounded-3xl p-4 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-[#647585]">
            <span className="uppercase tracking-wider">Profil Belajar (Santri & Orang Tua)</span>
            <button
              onClick={() => {
                const isPro = StorageService.isProAccount(userAccount);
                if (!isPro && realChildrenCount >= 1) {
                  setShowPlanModal(true);
                  return;
                }
                setShowAddChildModal(true);
              }}
              className="min-h-11 rounded-xl px-2 text-[#08779c] hover:underline flex items-center gap-1 cursor-pointer font-bold"
            >
              <PlusCircle size={14} />
              <span>
                {StorageService.isProAccount(userAccount) || realChildrenCount < 1
                  ? 'Tambah Profil'
                  : 'Tambah Profil (PRO 👑)'}
              </span>
            </button>
          </div>

          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {childrenList.map((c) => {
              const isSelected = c.id === activeChild.id;
              const isParent =
                c.avatar === '🧑' ||
                c.avatar === '🧕' ||
                c.avatar === '🧔' ||
                c.avatar === '👩' ||
                c.avatar === '👨' ||
                c.avatar === '🧓' ||
                c.avatar === '🕌' ||
                c.name.toLowerCase().includes('ayah') ||
                c.name.toLowerCase().includes('bunda') ||
                c.name.toLowerCase().includes('umi') ||
                c.name.toLowerCase().includes('abi') ||
                c.name.toLowerCase().includes('orang tua') ||
                c.name.toLowerCase().includes('wali');

              return (
                <button
                  key={c.id}
                  onClick={() => onSwitchChild(c.id)}
                  className={`min-h-11 flex items-center gap-2 py-2 px-3.5 rounded-2xl border-2 transition-all cursor-pointer whitespace-nowrap ${
                    isParent
                      ? isSelected
                        ? 'border-cyan-400 bg-gradient-to-r from-slate-900 via-[#0d2e40] to-slate-900 text-white shadow-md ring-2 ring-cyan-400/30'
                        : 'border-cyan-500/30 bg-slate-900/70 text-slate-200 hover:border-cyan-400/60'
                      : isSelected
                      ? 'border-[#08B9EF] bg-cyan-50/40 shadow-xs'
                      : 'border-[#C9E1ED] hover:border-slate-300'
                  }`}
                >
                  <span className="text-xl">{c.avatar}</span>
                  <div className="text-left">
                    <div className="flex items-center gap-1">
                      <span className={`text-xs font-bold ${isParent ? (isSelected ? 'text-white' : 'text-slate-100') : 'text-[#164C68]'}`}>
                        {c.name}
                      </span>
                      {isParent && (
                        <span className="text-[9px] font-black px-1.5 py-0.2 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-400/30">
                          Wali
                        </span>
                      )}
                    </div>
                    <div className={`text-[10px] ${isParent ? 'text-slate-400' : 'text-[#8C9BA7]'}`}>
                      ⭐ {c.totalStars} • {c.learningLevel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 02. STATUS JENJANG AKUN: GUEST, FREE LOGIN, PRO LOGIN */}
      <div className="space-y-2.5">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          02. STATUS JENJANG AKUN (GUEST, FREE LOGIN, PRO LOGIN)
        </span>

        <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-2xl shrink-0">
                {StorageService.getAccountTier(userAccount) === 'pro'
                  ? '👑'
                  : StorageService.getAccountTier(userAccount) === 'free'
                  ? '🟢'
                  : '⚪'}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-[#164C68] font-heading">
                    {StorageService.getAccountTier(userAccount) === 'pro'
                      ? 'Paket PRO Hafiz (Aktif)'
                      : StorageService.getAccountTier(userAccount) === 'free'
                      ? `Akun Terdaftar: ${userAccount.parentName}`
                      : 'Mode Tamu · Coba Langsung'}
                  </h3>
                  <span
                    className={`text-xs font-black px-2 py-1 rounded-full uppercase ${
                      StorageService.getAccountTier(userAccount) === 'pro'
                        ? 'bg-amber-400 text-amber-950'
                        : StorageService.getAccountTier(userAccount) === 'free'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-amber-100 text-amber-900 border border-amber-300'
                    }`}
                  >
                    {StorageService.getAccountTier(userAccount).toUpperCase()}
                  </span>
                </div>
                <p className="text-sm text-[#647585] font-medium mt-0.5">
                  {StorageService.getAccountTier(userAccount) === 'pro'
                    ? 'Akses 30 Juz penuh, 20 observasi bacaan AI/hari, & Rapor Progres Detail'
                    : StorageService.getAccountTier(userAccount) === 'free'
                    ? (userAccount.email || 'Cloud Aktif • 22 Surah Juz 30 & Iqra 1 Penuh')
                    : 'Fitur terbatas (3 surah & uji suara). Progres belum tersimpan di cloud.'}
                </p>
              </div>
            </div>

          </div>

          {/* If Guest: Guidance & Direct Registration CTAs */}
          {StorageService.getAccountTier(userAccount) === 'guest' && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <span className="text-xl shrink-0">💡</span>
                <div className="text-xs text-amber-950 leading-relaxed">
                  <p className="font-bold">Arahkan Akun: Daftar Gratis & Simpan Progres Santri</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Mode Tamu hanya untuk mencoba beberapa fitur awal. Daftarkan akun keluarga gratis untuk membuka seluruh 37 surah Juz 30 dan menyimpan poin bintang santri.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => setShowAuthModal(true)}
                  className="min-h-11 p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer active:scale-98"
                >
                  <span className="font-bold text-red-500">G</span>
                  <span>Daftar Cepat via Google (Gmail)</span>
                </button>
                <button
                  onClick={() => setShowAuthModal(true)}
                  className="min-h-11 p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer active:scale-98"
                >
                  <span>💬</span>
                  <span>Daftar via WhatsApp (OTP)</span>
                </button>
              </div>
            </div>
          )}

          {/* If Free: Upgrade CTA */}
          {StorageService.getAccountTier(userAccount) === 'free' && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-500 font-medium">
                Ingin membuka 30 Juz penuh & kuota observasi bacaan AI lebih besar?
              </span>
              <button
                onClick={() => setShowPlanModal(true)}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-white text-xs font-black shadow-xs hover:shadow-sm cursor-pointer transition-all active:scale-95 flex items-center gap-1.5"
              >
                <Crown size={14} className="text-amber-200" />
                <span>Lihat Fitur PRO 👑</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 03. LAYANAN & LANGGANAN PRO */}
      <div className="space-y-2.5">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          03. LAYANAN & LANGGANAN PRO
        </span>

        {/* Subscription expiry comes from the signed-in account, not the sales comparison. */}
        {!StorageService.isProAccount(userAccount) && (
        <div
          onClick={() => setShowPlanModal(true)}
          className="bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] text-white rounded-3xl p-5 shadow-lg shadow-slate-950/20 border border-slate-700/80 flex items-center justify-between cursor-pointer active:scale-[0.99] transition-all group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/30 flex items-center justify-center text-amber-400 text-2xl shrink-0">
              👑
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black font-heading">
                  Klasifikasi Fitur PRO & FREE
                </h3>
                <span
                  className={`text-[10px] font-black px-2 py-0.2 rounded-full border ${
                    StorageService.isProAccount(userAccount)
                      ? 'bg-amber-400 text-amber-950 border-amber-300'
                      : 'bg-[#22C55E]/20 text-[#22C55E] border-[#22C55E]/40'
                  }`}
                >
                  {StorageService.isProAccount(userAccount) ? 'PRO AKTIF' : 'PAKET FREE'}
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium mt-0.5">
                    Bandingkan hak akses 30 Juz, 20x observasi bacaan/hari, 8 arena game, & 5 karakter Sahabat Belajar
              </p>
            </div>
          </div>

          <ChevronRight size={22} className="text-amber-400 group-hover:translate-x-1 transition-transform" />
        </div>
        )}
        {StorageService.isProAccount(userAccount) && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5 text-[#164C68]">
            <div className="flex items-center gap-2 font-black"><Crown size={20} className="text-amber-600" /> Langganan keluarga aktif</div>
            <p className="mt-2 text-sm">{subscriptionLoading ? 'Memeriksa masa aktif…' : activeSubscription?.is_current ? `Aktif sampai ${subscriptionDate(activeSubscription.ends_at)}.` : activeSubscription ? `Paket terakhir berakhir ${subscriptionDate(activeSubscription.ends_at)}. Hubungi bantuan bila akses PRO masih aktif.` : 'Masa aktif belum tercatat di riwayat langganan server.'}</p>
            {activeSubscription && <p className="mt-1 text-xs text-slate-600">Paket: {activeSubscription.plan_key.replaceAll('_', ' ')}.</p>}
          </div>
        )}

        {/* Top-Up Token AI Guru Card */}
        <div
          onClick={() => setShowAiTokenModal(true)}
          className="bg-gradient-to-r from-sky-50 via-cyan-50 to-blue-50 border-2 border-[#08B9EF]/40 text-[#164C68] rounded-3xl p-5 shadow-xs flex items-center justify-between cursor-pointer hover:border-[#08B9EF] active:scale-[0.99] transition-all group"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#08B9EF] text-white flex items-center justify-center text-xl shrink-0 shadow-xs">
              <Coins size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black font-heading">
                  Saldo & Token Koreksi AI Guru
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white border border-[#08B9EF]/30 text-[#164C68]">
                  {userAccount.aiTokensBalance || 0} Token Tersedia
                </span>
              </div>
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                Beli kuota observasi kecocokan bacaan tambahan tanpa langganan penuh
              </p>
            </div>
          </div>

          <ChevronRight size={22} className="text-[#08B9EF] group-hover:translate-x-1 transition-transform" />
        </div>
      </div>

      {/* 04. DASBOR WALI SANTRI (PIN & LAPORAN) */}
      <div className="space-y-2.5">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          04. DASBOR WALI SANTRI (KONTROL PIN & GRAFIK)
        </span>

        {/* Dasbor Wali Card */}
        <button
          type="button"
          onClick={() => setShowParentModal(true)}
          className="w-full text-left bg-gradient-to-r from-[#164C68] via-[#11405a] to-[#0f3447] text-white rounded-3xl p-5 shadow-lg shadow-slate-950/20 border border-cyan-800/60 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-all group"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center text-cyan-300 shrink-0 shadow-inner">
              <ShieldCheck size={26} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black font-heading">
                  Dasbor Wali & Laporan Progres Anak
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-300/30 flex items-center gap-1">
                  <Lock size={10} />
                  <span>PIN Perangkat</span>
                </span>
              </div>
              <p className="text-xs text-cyan-100 font-medium mt-0.5">
                Grafik mingguan lengkap, audit rekaman suara anak, catatan review, & atur PIN keamanan
              </p>
            </div>
          </div>

          <ChevronRight size={22} className="shrink-0 text-cyan-200 group-hover:translate-x-1 transition-transform" />
        </button>
      </div>

      {/* 04A. KALENDER & EVALUASI KRONOLOGIS SANTRI */}
      <div className="space-y-2.5">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          04A. KALENDER & EVALUASI KRONOLOGIS SANTRI (DAILY ADAB & UJIAN)
        </span>

        <button
          type="button"
          onClick={onOpenCalendar}
          className="w-full text-left bg-gradient-to-r from-teal-800 via-[#164C68] to-slate-900 text-white rounded-3xl p-5 shadow-lg shadow-teal-950/20 border border-teal-600/50 flex items-center justify-between cursor-pointer active:scale-[0.99] transition-all group hover:border-amber-400"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 text-2xl shrink-0 shadow-inner">
              📅
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-black font-heading text-white">
                  Kalender Progres & Agenda Santri
                </h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
                  Daily Adab • Ujian • Rekap
                </span>
              </div>
              <p className="text-xs text-teal-100 font-medium mt-0.5">
                Pantau kronologis murojaah santri, daily task adab harian, target custom keluarga, dan jadwal ujian hafalan
              </p>
            </div>
          </div>

          <ChevronRight size={22} className="text-amber-300 group-hover:translate-x-1 transition-transform" />
        </button>
      </div>

      {/* 04B. KEAMANAN AKUN & 2FA (OTENTIKASI DUA FAKTOR TOTP) */}
      <div className="space-y-2.5">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          04B. KEAMANAN AKUN & 2FA (OTENTIKASI DUA FAKTOR)
        </span>

        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-5 shadow-lg shadow-indigo-950/20 border border-indigo-800/40 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 shadow-inner ${
                twoFactorEnabled
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              }`}>
                {twoFactorEnabled ? <ShieldCheck size={26} /> : <Smartphone size={24} />}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black font-heading">
                    Otentikasi 2 Langkah (2FA TOTP)
                  </h3>
                  <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                    twoFactorEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                  }`}>
                    {!clerkUserLoaded ? 'MEMERIKSA AKUN…' : twoFactorEnabled ? 'AKTIF DI CLERK' : 'BELUM AKTIF'}
                  </span>
                </div>
                <p className="text-xs text-indigo-200/90 font-medium mt-1">
                  Pengaturan 2FA dikelola oleh Clerk dan berlaku saat masuk akun. Buka profil keamanan untuk memasang aplikasi authenticator dan kode pemulihan.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1 text-indigo-100/90">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white">Metode Terpasang:</span>
                <span className="text-indigo-200">
                  {twoFactorEnabled ? 'Metode terdaftar di akun Clerk' : 'Belum dipasang'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-indigo-300/80">
                <span>Kode Cadangan Darurat:</span>
                <span className="font-mono text-emerald-300 font-bold">{twoFactorEnabled ? 'Lihat di pengaturan keamanan Clerk' : 'Belum dibuat'}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={openSecuritySettings}
                disabled={!clerkUserLoaded}
                className="min-h-11 w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <ShieldCheck size={14} />
                <span>{twoFactorEnabled ? 'Kelola 2FA di Profil' : 'Buka Pengaturan 2FA'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 05. PROGRAM SAHABAT SYIAR & AFILIASI */}
      <section className="rounded-3xl border border-sky-200 bg-sky-50 p-5 space-y-3">
        <h3 className="font-black text-sky-950">Notifikasi perangkat</h3>
        <p className="text-sm text-sky-800">Terima pengumuman dan penyemangat saat aplikasi tertutup. Anda dapat mematikannya kapan saja.</p>
        <button type="button" onClick={() => void toggleWebPush()} disabled={pushBusy || !clerkUser} className="min-h-11 rounded-xl bg-sky-700 px-4 py-2 font-bold text-white disabled:opacity-50">
          {pushBusy ? 'Menyimpan…' : pushEnabled ? 'Matikan notifikasi' : 'Aktifkan notifikasi'}
        </button>
        {pushMessage && <p role="status" className="text-sm text-sky-900">{pushMessage}</p>}
      </section>
      <div className="space-y-2.5">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          05. PROGRAM SAHABAT SYIAR (AFILIASI 10%)
        </span>

        {/* Program Kemitraan Card */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white rounded-3xl p-5 shadow-md shadow-emerald-700/20 space-y-3.5 border border-emerald-500/50">
          <div
            onClick={() => setShowAffiliateModal(true)}
            className="flex items-center justify-between cursor-pointer group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center text-white backdrop-blur-xs text-2xl shadow-xs shrink-0">
                🤝
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black font-heading">
                    Program Sahabat Syiar & Afiliasi
                  </h3>
                  <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 shadow-2xs">
                    KOMISI 10% RECURRENT
                  </span>
                  <span className={`text-[9px] font-bold px-2 py-0.2 rounded-full border ${
                    userAccount.affiliateEnabled
                      ? 'bg-emerald-200 text-emerald-950 border-emerald-300'
                      : 'bg-white/20 text-white border-white/30'
                  }`}>
                    {userAccount.affiliateEnabled ? '🟢 AKTIF' : '⚪ BISA DIAKTIFKAN'}
                  </span>
                </div>
                <p className="text-xs text-emerald-50 font-medium mt-0.5">
                  Dapatkan komisi 10% setiap santri baru mendaftar PRO & <strong>setiap kali perpanjangan (renewal)</strong>!
                </p>
              </div>
            </div>

            <ChevronRight size={22} className="text-emerald-100 group-hover:translate-x-1 transition-transform shrink-0" />
          </div>

          {/* Kode Referral Box & Share Buttons */}
          <div className="bg-black/15 backdrop-blur-xs p-3.5 rounded-2xl border border-white/20 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold text-emerald-200 block uppercase tracking-wider">
                  Kode Afiliasi Akun Anda:
                </span>
                <span className="text-base sm:text-lg font-black font-mono tracking-wider text-amber-300">
                  {affiliateCode}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopyAffiliateCode}
                className="min-h-11 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-[#164C68] font-bold text-sm shadow-xs cursor-pointer flex items-center gap-1.5 transition-all active:scale-95 shrink-0"
              >
                {copiedAffiliate ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                <span>{copiedAffiliate ? 'Tersalin!' : 'Salin Kode'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1 border-t border-white/10 flex-wrap sm:flex-nowrap">
              <button
                type="button"
                onClick={handleShareAffiliateWhatsApp}
                className="flex-1 min-h-11 min-w-[100px] py-1.5 px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95"
              >
                <MessageCircle size={14} />
                <span>Bagi ke WA</span>
              </button>

              <button
                type="button"
                onClick={handleShareAffiliateTelegram}
                className="flex-1 min-h-11 min-w-[100px] py-1.5 px-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95"
              >
                <Send size={13} />
                <span>Telegram</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAffiliateModal(true)}
                className="min-h-11 w-full sm:w-auto py-1.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-black text-sm cursor-pointer shadow-xs transition-all active:scale-95 text-center"
              >
                Dasbor & Tarik Dana →
              </button>
            </div>
          </div>
        </div>
      </div>



      {/* ======================================================== */}
      {/* SISTEM BADGE & MEDALI DIGITAL PENCAPAIAN HAFALAN SANTRI   */}
      {/* ======================================================== */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="text-lg">🏅</span>
            <div>
              <h3 className="text-xs font-black text-[#164C68] uppercase tracking-wider font-heading">
                MEDALI DIGITAL PENCAPAIAN
              </h3>
              <p className="text-[10px] text-[#8C9BA7] font-medium">
                Diberikan setiap 5 sesi latihan hafalan penuh yang dituntaskan
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
            {childBadges.length} Medali Terbuka
          </span>
        </div>

        {/* Milestone Progress Card */}
        <div className="p-3.5 bg-gradient-to-r from-amber-50 via-sky-50 to-blue-50 border-2 border-amber-200 rounded-3xl shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <span className="text-lg">{milestoneProgress.nextMedal.icon}</span>
              <span>Menuju Medali: <strong className="text-[#164C68] font-black">{milestoneProgress.nextMedal.title}</strong></span>
            </span>
            <span className="font-black text-[#08B9EF] font-mono text-[11px] bg-white px-2 py-0.5 rounded-lg border border-cyan-200">
              {fullSessionsCount} / {milestoneProgress.nextMedal.sessionsMilestone} Sesi
            </span>
          </div>

          <div className="w-full h-2.5 bg-white/80 border border-slate-200 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-orange-400 to-yellow-500 rounded-full transition-all duration-500 shadow-xs"
              style={{ width: `${milestoneProgress.progressPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-600 font-semibold pt-0.5">
            <span>Tingkat: <strong className="capitalize">{milestoneProgress.nextMedal.tier}</strong></span>
            <span className="text-amber-800 font-black">
              {milestoneProgress.remaining > 0
                ? `Kurang ${milestoneProgress.remaining} sesi lagi untuk membuka!`
                : 'Siap diklaim!'}
            </span>
          </div>
        </div>

        {/* Grid of Digital Medals */}
        <div className="grid grid-cols-2 gap-2.5">
          {SESSION_MEDALS_CATALOG.slice(0, 6).map((medal) => {
            const isUnlocked =
              childBadges.some((b) => b.sessionsMilestone === medal.sessionsMilestone) ||
              fullSessionsCount >= medal.sessionsMilestone;

            return (
              <button
                key={medal.id}
                onClick={() => setSelectedMedalDetail(medal)}
                className={`p-3.5 rounded-3xl border text-left transition-all cursor-pointer relative overflow-hidden group ${
                  isUnlocked
                    ? 'bg-gradient-to-br from-white via-amber-50/40 to-yellow-50 border-amber-300 shadow-xs hover:border-amber-400 hover:shadow-md'
                    : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100 opacity-80'
                }`}
              >
                {/* Top Badge Tag */}
                <div className="flex items-center justify-between mb-2">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-2xl shadow-xs shrink-0 ${
                    isUnlocked
                      ? 'bg-gradient-to-tr from-amber-400 to-yellow-300 border-2 border-white'
                      : 'bg-slate-200 text-slate-400 border border-slate-300'
                  }`}>
                    {medal.icon}
                  </div>

                  {isUnlocked ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9px] font-black tracking-tight">
                      ✓ TERBUKA
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[9px] font-bold flex items-center gap-1">
                      <Lock size={10} />
                      <span>{medal.sessionsMilestone} Sesi</span>
                    </span>
                  )}
                </div>

                {/* Title & Info */}
                <div className="min-w-0">
                  <h4 className={`text-xs font-black truncate font-heading ${
                    isUnlocked ? 'text-[#164C68]' : 'text-slate-600'
                  }`}>
                    {medal.title}
                  </h4>
                  <p className="text-[10px] text-slate-500 font-medium truncate mt-0.5">
                    {medal.description}
                  </p>
                </div>

                {/* Bottom Perk Pill */}
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[9px] font-bold">
                  <span className={isUnlocked ? 'text-amber-700 font-black' : 'text-slate-400'}>
                    ⭐ +{medal.perkReward.stars} • {medal.perkReward.xp} XP
                  </span>
                  <span className="text-[#08B9EF] group-hover:underline">
                    {isUnlocked ? 'Lihat Piagam →' : 'Detail →'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* General Quran & Sunnah Achievements */}
      <div className="space-y-2.5 pt-1">
        <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
          LENCANA AKTIVITAS & PRESTASI QUR'AN
        </span>

        <div className="grid grid-cols-2 gap-2.5">
          {ACHIEVEMENTS_CATALOG.slice(0, 4).map((ach) => (
            <div
              key={ach.id}
              className="bg-white border border-[#C9E1ED] rounded-3xl p-3.5 shadow-xs flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#EEF8FF] border border-[#C9E1ED] flex items-center justify-center text-xl shrink-0">
                {ach.icon}
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-black text-[#164C68] truncate font-heading">
                  {ach.title}
                </h4>
                <p className="text-[10px] text-[#8C9BA7] font-medium truncate mt-0.5">
                  {ach.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Points & Stars Ledger History */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-[#8C9BA7]">
          <span className="uppercase tracking-wider">RIWAYAT PEROLEHAN BINTANG</span>
          <span className="text-[#08B9EF]">{ledgerEntries.length} aktivitas</span>
        </div>

        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {ledgerEntries.slice(0, 8).map((entry) => (
            <div
              key={entry.id}
              className="p-2.5 bg-[#EEF8FF]/60 rounded-xl flex items-center justify-between text-xs border border-[#C9E1ED]/40"
            >
              <div className="truncate mr-2">
                <span className="font-bold text-[#164C68] block truncate">
                  {entry.description}
                </span>
                <span className="text-[10px] text-[#8C9BA7]">
                  {new Date(entry.createdAt).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-black text-amber-600 flex items-center gap-0.5">
                  <Star size={12} className="fill-amber-400 text-amber-500" />
                  +{entry.stars}
                </span>
                <span className="font-bold text-[#08B9EF]">
                  +{entry.points} XP
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Parent Dashboard Modal */}
      <ParentDashboardModal
        isOpen={showParentModal}
        onClose={() => setShowParentModal(false)}
        userAccount={userAccount}
        activeSubscription={activeSubscription}
        subscriptionLoading={subscriptionLoading}
        isPro={StorageService.isProAccount(userAccount)}
        onOpenUpgrade={() => setShowPlanModal(true)}
        onOpenTilawahAyah={onOpenTilawahAyah}
        activeChild={activeChild}
        childrenList={childrenList}
        onSwitchChild={(id) => {
          onSwitchChild(id);
          setShowParentModal(false);
        }}
        onDeleteChild={(id) => {
          StorageService.deleteChild(id);
          onRefreshData();
        }}
      />

      {/* Add Child Modal */}
      <ChildProfileModal
        isOpen={showAddChildModal}
        onClose={() => setShowAddChildModal(false)}
        isPro={StorageService.isProAccount(userAccount)}
        existingChildrenCount={realChildrenCount}
        onOpenUpgradeModal={() => setShowPlanModal(true)}
        onChildCreated={(newChild) => {
          onSwitchChild(newChild.id);
          onRefreshData();
        }}
      />

      {/* Weekly Progress Report Modal (Recharts Charts) */}
      <WeeklyProgressModal
        isOpen={showWeeklyReportModal}
        onClose={() => setShowWeeklyReportModal(false)}
        activeChild={activeChild}
      />

      {/* Pro vs Free Feature Classification Modal */}
      <ProVsFreeModal
        isOpen={showPlanModal}
        onClose={() => setShowPlanModal(false)}
        userAccount={userAccount}
        onPlanChanged={() => onRefreshData()}
        onOpenCheckout={(planId) => {
          setCheckoutPlanId(planId);
          setShowCheckoutModal(true);
        }}
      />

      {/* Payment Checkout Modal */}
      <PaymentCheckoutModal
        isOpen={showCheckoutModal}
        onClose={() => setShowCheckoutModal(false)}
        selectedPlanId={checkoutPlanId}
        userAccount={userAccount}
        onSuccess={() => {
          setShowCheckoutModal(false);
          onRefreshData();
        }}
      />

      {/* Hijalearn-style Auth Modal */}
      <AuthModal
        isOpen={showAuthModal}
        initialMode={userAccount.isRegistered ? 'login' : 'register'}
        onClose={() => setShowAuthModal(false)}
        onAuthSuccess={() => onRefreshData()}
      />

      {/* Affiliate & Sahabat Syiar Dashboard Modal */}
      {showAffiliateModal && (
        <AffiliateDashboardModal
          isOpen={showAffiliateModal}
          onClose={() => setShowAffiliateModal(false)}
          userAccount={userAccount}
          onAccountUpdated={() => onRefreshData()}
        />
      )}

      {/* Top-up AI Token Modal */}
      {showAiTokenModal && (
        <AiTokenTopupModal
          isOpen={showAiTokenModal}
          onClose={() => setShowAiTokenModal(false)}
          userAccount={userAccount}
          onSuccess={() => onRefreshData()}
          onOpenProModal={() => setShowPlanModal(true)}
        />
      )}


      {/* ================================================================ */}
      {/* MODAL PIAGAM PENGHARGAAN MEDALI DIGITAL SANTRI                   */}
      {/* ================================================================ */}
      {selectedMedalDetail && (() => {
        const isUnlocked =
          childBadges.some((b) => b.sessionsMilestone === selectedMedalDetail.sessionsMilestone) ||
          fullSessionsCount >= selectedMedalDetail.sessionsMilestone;

        return (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-amber-300 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden my-4 flex flex-col text-center">
              {/* Top Bar */}
              <div className="p-3 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-slate-950 flex items-center justify-between font-bold text-xs px-4">
                <span className="flex items-center gap-1.5 font-black">
                  <Award size={15} />
                  <span>Piagam Medali Digital Santri</span>
                </span>
                <button
                  onClick={() => setSelectedMedalDetail(null)}
                  className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Printable Certificate Sheet */}
              <div className="p-6 space-y-4 bg-gradient-to-b from-amber-50/50 via-white to-yellow-50/40 relative">
                <div className="border border-dashed border-amber-300 rounded-2xl p-5 space-y-3 relative overflow-hidden bg-white/90">
                  {/* Watermark Logo / Icon */}
                  <div className="text-4xl mx-auto w-16 h-16 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 flex items-center justify-center border-2 border-white shadow-md animate-pulse">
                    {selectedMedalDetail.icon}
                  </div>

                  <div>
                    <span className="text-[9px] font-black uppercase tracking-widest text-amber-800 block">
                      YAYASAN CAHAYATAHFIZ INDONESIA
                    </span>
                    <h3 className="text-base font-black text-[#164C68] font-heading mt-0.5">
                      PIAGAM CAPAIAN HAFALAN
                    </h3>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Diberikan atas kesungguhan, ketekunan, dan cinta Al-Qur'an kepada santri mulia:
                  </p>

                  <div className="py-1 px-4 rounded-xl bg-amber-50 border border-amber-200 inline-block">
                    <strong className="text-base font-black text-amber-950 font-heading">
                      {activeChild.name}
                    </strong>
                  </div>

                  <div className="space-y-1 pt-1">
                    <span className="text-xs font-black text-slate-900 block font-heading">
                      MEDALI: "{selectedMedalDetail.title.toUpperCase()}"
                    </span>
                    <p className="text-[10px] text-slate-600">
                      {selectedMedalDetail.description}
                    </p>
                  </div>

                  {/* Status / Requirement */}
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-around text-[10px] font-bold">
                    <div>
                      <span className="text-slate-500 block">Syarat Minimal</span>
                      <strong className="text-slate-900">{selectedMedalDetail.sessionsMilestone} Sesi Hafalan</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Bonus Bintang & XP</span>
                      <strong className="text-amber-600">+{selectedMedalDetail.perkReward.stars} ⭐ • +{selectedMedalDetail.perkReward.xp} XP</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Status Medali</span>
                      <strong className={isUnlocked ? 'text-emerald-700' : 'text-amber-700'}>
                        {isUnlocked ? '✓ TERBUKA' : 'TERKUNCI'}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-1">
                  {isUnlocked && (
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Alhamdulillah! Ananda ${activeChild.name} baru saja meraih Medali Digital "${selectedMedalDetail.title}" (${selectedMedalDetail.icon}) di aplikasi Cahaya Tahfiz setelah menyelesaikan ${selectedMedalDetail.sessionsMilestone} sesi hafalan penuh!\n\nMari jaga terus semangat tilawah dan hafalan Al-Qur'an anak-anak kita. Barakallahu fiikum! 🌟`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <span>Bagikan Capaian ke WhatsApp 📲</span>
                    </a>
                  )}

                  <button
                    onClick={() => window.print()}
                    className="w-full py-2 px-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Printer size={13} />
                    <span>Cetak Piagam Medali</span>
                  </button>

                  <button
                    onClick={() => setSelectedMedalDetail(null)}
                    className="w-full py-2 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
