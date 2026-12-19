import { useAppAuth } from '../auth/ClerkAuthContext';
import { getVerifiedAccountTier } from '../../services/accountAccess';
import { PuzzleEntryCard } from '../game/PuzzleEntryCard';
import { createPortal } from 'react-dom';
import React, { useEffect, useState, useMemo } from 'react';
import {
  Sparkles,
  Flame,
  Star,
  Play,
  CheckCircle2,
  Clock,
  RotateCcw,
  BookOpen,
  Headphones,
  Award,
  ChevronRight,
  TrendingUp,
  BarChart3,
  Trophy,
  Crown,
  Target,
  Calendar as CalendarIcon,
  Check,
  Compass,
} from 'lucide-react';
import { ChildProfile, ChildBlockProgress, ChildAyahProgress, UserAccount } from '../../types';
import { CompanionData } from '../../types/companion';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { LivingCompanionCard } from '../companion/LivingCompanionCard';
import { DailyQuestsCard } from '../companion/DailyQuestsCard';
import { DeferredDailyDurationChart } from '../progress/DeferredDailyDurationChart';
import { ProgressLoadBoundary } from '../progress/ProgressLoadBoundary';
import { WeeklyReportService } from '../../services/weeklyReportService';
import { StorageService } from '../../services/storageService';
import { AdabService } from '../../services/adabService';
import { lazyWithRetry } from '../common/RouteLoadBoundary';

const AyahPuzzle = lazyWithRetry(() => import('../game/AyahPuzzle').then(module => ({ default: module.AyahPuzzle })));
const WeeklyProgressModal = lazyWithRetry(() => import('../progress/WeeklyProgressModal').then(module => ({ default: module.WeeklyProgressModal })));

interface BerandaHomeProps {
  child: ChildProfile;
  companion: CompanionData;
  lastSession: {
    surahNumber: number;
    surahName: string;
    blockNumber: number;
    startAyah: number;
    endAyah: number;
    mode: string;
  };
  blockProgressList: ChildBlockProgress[];
  ayahProgressList: ChildAyahProgress[];
  onNavigateToTahfizStep: (step: 'dengar' | 'latihan' | 'hafalan') => void;
  onResumeLastSession: () => void;
  onOpenMurojaahDue: () => void;
  onOpenRoom: () => void;
  onOpenWorldMap: () => void;
  onRefreshCompanion: () => void;
  onNavigateToModule: (actionType: string) => void;
  userAccount?: UserAccount;
  onOpenAuth?: (mode: 'login' | 'register') => void;
  onOpenPlanModal?: () => void;
  onOpenIbadahModal?: (tab?: 'jadwal' | 'adab' | 'doa' | 'tasbih' | 'notifikasi') => void;
  onOpenStarShop?: () => void;
  onOpenCalendar?: () => void;
  onOpenSmartGoalWizard?: () => void;
}

/** A stored "Baru saja" label goes stale; recompute from the timestamp. */
const relativeActivityTime = (timestamp?: number): string => {
  if (!timestamp) return 'Baru saja';
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'Baru saja';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} menit lalu`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} jam lalu`;
  return `${Math.floor(seconds / 86400)} hari lalu`;
};

export const BerandaHome: React.FC<BerandaHomeProps> = ({
  child,
  companion,
  lastSession,
  blockProgressList,
  ayahProgressList,
  onNavigateToTahfizStep,
  onResumeLastSession,
  onOpenMurojaahDue,
  onOpenRoom,
  onOpenWorldMap,
  onRefreshCompanion,
  onNavigateToModule,
  userAccount,
  onOpenAuth,
  onOpenPlanModal,
  onOpenIbadahModal,
  onOpenStarShop,
  onOpenCalendar,
  onOpenSmartGoalWizard,
}) => {
  const [showPuzzle, setShowPuzzle] = useState(false);
  const [showWeeklyModal, setShowWeeklyModal] = useState<boolean>(false);
  useEffect(() => {
    if (!showWeeklyModal) return;
    const close = (event: Event) => {
      if (event.defaultPrevented || (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Escape')) return;
      event.preventDefault(); setShowWeeklyModal(false);
    };
    window.addEventListener('cahaya:android-back', close);
    window.addEventListener('keydown', close);
    return () => { window.removeEventListener('cahaya:android-back', close); window.removeEventListener('keydown', close); };
  }, [showWeeklyModal]);
  const [academySlide, setAcademySlide] = useState<number>(0);
  const [academyExpanded, setAcademyExpanded] = useState(false);
  const [showAcademySlide, setShowAcademySlide] = useState<boolean>(() => {
    try { return sessionStorage.getItem('cahaya_academy_slide_dismissed') !== '1'; } catch { return true; }
  });
  const memorizedBlocksCount = blockProgressList.filter((b) => b.state === 'MEMORIZED').length;
  const learningBlocksCount = blockProgressList.filter((b) => b.state === 'LEARNING').length;
  const memorizedAyahsCount = ayahProgressList.filter((a) => a.memorized).length;
  const weakAyahsCount = ayahProgressList.filter((a) => a.needsReview).length;
  const dueBlocks = useMemo(() => StorageService.getDueBlocksForChild(child.id), [child.id, blockProgressList]);
  const dueBlocksCount = dueBlocks.length;
  const weeklyReport = WeeklyReportService.getWeeklyReport(child.id, 0);

  // Real recorded activity first; the sample ticker is an explicit fallback for
  // a brand-new family and is never mixed into the persisted feed.
  const realActivities = StorageService.getRecentActivities();
  const showsSimulatedActivity = realActivities.length === 0;
  const activityTicker = (
    showsSimulatedActivity ? StorageService.getInspirationActivities() : realActivities
  ).slice(0, 3);

  const adabTasks = AdabService.getDailyTasks(child.id);
  const completedAdabCount = AdabService.getCompletedCount(adabTasks);
  const auth = useAppAuth();
  const dashboardTier = getVerifiedAccountTier(auth.isLoaded && auth.isSignedIn, auth.userId, userAccount || StorageService.getUserAccount());
  const isPro = dashboardTier === 'pro';
  // A signed-in Free account may still be using the temporary guest child
  // before completing profile setup. It must retain Free entitlements.
  const isGuestWorkspace = dashboardTier === 'guest';

  useEffect(() => {
    if (!isGuestWorkspace || !showAcademySlide || !academyExpanded) return;
    const timer = window.setInterval(() => setAcademySlide((current) => (current + 1) % 3), 7000);
    return () => window.clearInterval(timer);
  }, [isGuestWorkspace, showAcademySlide, academyExpanded]);

  const activeSmartGoal = StorageService.getActiveSmartGoal(child.id);
  const todayDateStr = StorageService.localDateKey();
  const todayPortion =
    activeSmartGoal?.dailyPortions && Array.isArray(activeSmartGoal.dailyPortions)
      ? activeSmartGoal.dailyPortions.find((p) => p.date === todayDateStr) || activeSmartGoal.dailyPortions[0]
      : undefined;
  const percentComplete = activeSmartGoal && activeSmartGoal.totalAyat > 0
    ? Math.round((activeSmartGoal.completedAyatCount / activeSmartGoal.totalAyat) * 100)
    : 0;

  return (
    <div className="pb-[calc(6rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200">
      <section aria-label="Mulai belajar" className="mb-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => onNavigateToTahfizStep('dengar')} className="flex min-h-20 min-w-0 items-center gap-2.5 rounded-2xl border border-cyan-200 bg-white p-3 text-left shadow-xs hover:bg-cyan-50"><Headphones size={22} className="shrink-0 text-cyan-600" /><span className="min-w-0"><span className="block text-sm font-bold text-[#164C68]">Dengarkan ayat</span><span className="mt-1 block text-xs leading-4 text-slate-500">Mulai dengan menyimak</span></span></button>
          <button onClick={() => onOpenIbadahModal?.('jadwal')} className="flex min-h-20 min-w-0 items-center gap-2.5 rounded-2xl border border-amber-200 bg-white p-3 text-left shadow-xs hover:bg-amber-50"><Clock size={22} className="shrink-0 text-amber-600" /><span className="min-w-0"><span className="block text-sm font-bold text-[#164C68]">Waktu sholat</span><span className="mt-1 block text-xs leading-4 text-slate-500">Jadwal & pengingat</span></span></button>
        </div>
        <button type="button" onClick={onOpenWorldMap} className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 px-3 py-2 text-left text-[#164C68] shadow-xs hover:bg-teal-100">
          <Compass size={22} className="shrink-0 text-teal-700" aria-hidden="true" />
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold">Jelajah Pulau & Game</span><span className="block text-xs leading-5 text-slate-600">Peta petualangan, dunia 3D, dan arena kartu</span></span>
          <ChevronRight size={18} className="shrink-0" aria-hidden="true" />
        </button>
        <PuzzleEntryCard childId={child.id} onOpen={() => setShowPuzzle(true)} />
      </section>
      {showPuzzle && <React.Suspense fallback={<div role="status" className="fixed inset-0 z-[90] flex items-center justify-center bg-sky-50 text-sm">Menyiapkan Susun Ayat…</div>}><AyahPuzzle key={child.id} childId={child.id} onClose={() => { setShowPuzzle(false); onRefreshCompanion(); }} /></React.Suspense>}
      <div className="grid grid-cols-1 items-start gap-3 sm:gap-4 lg:grid-cols-12">
        {/* === COLUMN 1 (LEFT / MAIN STAGE: Sahabat Belajar & Learning Report) === */}
        <div className="lg:col-span-7 space-y-3">
          {!isGuestWorkspace && <section data-login-welcome className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white p-3 text-[#164C68] shadow-xs">
            <div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-xl">☀️</span><div className="min-w-0"><h1 className="break-words text-sm font-bold">Assalamu’alaikum, {child.name}</h1><p className="mt-1 text-xs leading-5 text-slate-600">Lanjutkan satu langkah kecil bersama {companion.name || 'Lumi'}.</p></div></div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-lg bg-cyan-50 px-2 py-1">Level {child.level}</span><span className="rounded-lg bg-amber-50 px-2 py-1">★ {child.totalXp.toLocaleString('id-ID')} XP</span><span className="rounded-lg bg-rose-50 px-2 py-1">🔥 {child.streakDays} hari</span></div>
          </section>}
          {isGuestWorkspace && (
            <div className="rounded-3xl border-2 border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-amber-50 p-4 sm:p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-cyan-500 text-xl shadow-sm">🌱</div>
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-cyan-700">Selamat datang, santri!</p>
                  <h2 className="mt-1 text-base sm:text-xl font-black text-[#164C68] font-heading">Mulai dari satu ayat</h2>
                  <p className="mt-1 text-xs sm:text-sm font-medium leading-relaxed text-slate-600">Coba belajar sebagai tamu. Daftar untuk menyimpan progres di akun.</p>
                  {onOpenAuth && (
                    <button onClick={() => onOpenAuth('register')} className="mt-3 min-h-11 rounded-2xl bg-[#164C68] px-4 py-2.5 text-xs sm:text-sm font-black text-white shadow-sm transition hover:bg-cyan-700">
                      Daftar & simpan progres <ChevronRight size={14} className="ml-1 inline" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
          {isGuestWorkspace && (
            showAcademySlide && <details onToggle={event => setAcademyExpanded(event.currentTarget.open)} className="paper-cut-panel relative overflow-hidden rounded-3xl border border-[#D9C7A7] bg-gradient-to-br from-[#FFF9ED] via-[#F7F0E2] to-[#E8F4F8] p-3 shadow-sm sm:p-5">
              <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-[#8A6A38]">🌱 Teman belajar keluarga · lihat informasi</summary>
              <div className="relative pt-12">
              <button aria-label="Tutup informasi" onClick={() => { setShowAcademySlide(false); try { sessionStorage.setItem('cahaya_academy_slide_dismissed', '1'); } catch {} }} className="absolute right-3 top-3 z-10 min-h-11 rounded-full bg-white/70 px-2.5 py-1 text-xs font-black text-[#8A6A38] hover:bg-white">Tutup</button>
              <div className="flex min-h-[170px] items-center gap-4 pr-12">
                <div className="paper-poster-scene hidden h-36 w-32 shrink-0 overflow-hidden rounded-2xl sm:block" aria-hidden="true">
                  <div className="paper-poster-sun" />
                  <div className="paper-poster-gate" />
                  <div className="paper-poster-child paper-poster-child-a" />
                  <div className="paper-poster-child paper-poster-child-b" />
                  <div className="paper-poster-bag" />
                </div>
                <div className="min-w-0 flex-1">
                  {academySlide === 0 && <>
                    <p className="text-[11px] font-black uppercase tracking-wider text-[#8A6A38]">Teman belajar keluarga</p>
                    <h2 className="mt-1 text-lg font-black text-[#164C68] font-heading">Mulai dari satu ayat hari ini</h2>
                    <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600">Coba Tilawah dan Tafsir tanpa berbayar. Buat akun Free hanya jika ingin menyimpan progres dan riwayat belajar.</p>
                  </>}
                  {academySlide === 1 && <>
                    <p className="text-[11px] font-black uppercase tracking-wider text-[#8A6A38]">Orang tua hadir dengan tenang</p>
                    <h2 className="mt-1 text-lg font-black text-[#164C68] font-heading">Ajarkan batasan diri dengan lembut</h2>
                    <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600">Materi keluarga dapat menjadi pintu percakapan tentang rasa aman, adab, dan keberanian berkata tidak.</p>
                  </>}
                  {academySlide === 2 && <>
                    <p className="text-[11px] font-black uppercase tracking-wider text-[#8A6A38]">Pendampingan keluarga</p>
                    <h2 className="mt-1 text-lg font-black text-[#164C68] font-heading">Butuh teman belajar yang lebih dekat?</h2>
                    <p className="mt-1 text-sm font-medium leading-relaxed text-slate-600">Untuk homeschooling, tahfidz online, atau private ngaji 1-on-1, lihat program pendampingan Bright Academy.</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-[#164C68]"><span className="rounded-full border border-[#D9C7A7] bg-white/80 px-2.5 py-1">KITT mulai Rp100rb/bln</span><span className="rounded-full border border-[#D9C7A7] bg-white/80 px-2.5 py-1">Private mulai Rp280rb/bln</span></div>
                    <a href="https://brightacademy.sch.id/" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-2xl bg-[#164C68] px-4 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-[#0B7893]">Lihat program & konsultasi <ChevronRight size={14} /></a>
                  </>}
                </div>
              </div>
              <div className="mt-3 flex items-center justify-center gap-1.5" aria-label="Slide informasi">
                {[0, 1, 2].map((slide) => <button key={slide} type="button" onClick={() => setAcademySlide(slide)} aria-label={`Slide ${slide + 1}`} aria-current={academySlide === slide ? 'true' : undefined} className="flex min-h-11 min-w-11 items-center justify-center rounded-full"><span className={`h-1.5 rounded-full transition-all ${academySlide === slide ? 'w-7 bg-[#164C68]' : 'w-2 bg-[#CDBB9C]'}`} /></button>)}
              </div>
              </div>
            </details>
          )}
          {/* 1. Living Companion Card (Hero with Sahabat Belajar, Care Actions & Interactive Weekly Garden) */}
          <LivingCompanionCard
            child={child}
            companion={companion}
            ayahProgressList={ayahProgressList}
            blockProgressList={blockProgressList}
            onOpenRoom={onOpenRoom}
            onOpenWorldMap={onOpenWorldMap}
            onRefreshCompanion={onRefreshCompanion}
            isPro={isPro}
            onOpenStarShop={onOpenStarShop}
            onOpenUpgradeModal={onOpenPlanModal}
          />

          {/* 🎯 SMART GOAL: Target Hafalan Mingguan & Porsi Harian Kalender Interaktif */}
          <section aria-label="Target hafalan sepekan" data-smart-goal className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white rounded-2xl p-4 sm:p-5 shadow-md shadow-orange-950/20 border-2 border-amber-300 relative overflow-hidden space-y-3.5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between relative z-10">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs text-white flex items-center justify-center text-xl shadow-inner shrink-0">
                  🎯
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col items-start gap-1.5">
                    <h3 className="text-sm sm:text-base font-black font-heading tracking-tight leading-tight">
                      Target Hafalan Sepekan
                    </h3>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white text-orange-950 shadow-2xs">
                      Porsi Harian Otomatis
                    </span>
                  </div>
                  <p className="text-xs leading-5 text-amber-50 font-medium mt-1">
                    Target pekanan dibagi menjadi jadwal harian.
                  </p>
                </div>
              </div>

              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0">
                {onOpenCalendar && (
                  <button
                    onClick={onOpenCalendar}
                    className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition-all cursor-pointer shadow-2xs backdrop-blur-xs whitespace-nowrap"
                    title="Buka Kalender Hafalan"
                  >
                    <CalendarIcon size={14} className="shrink-0" />
                    <span>Kalender</span>
                  </button>
                )}
                {onOpenSmartGoalWizard && (
                  <button
                    onClick={onOpenSmartGoalWizard}
                    className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-white text-orange-950 hover:bg-amber-50 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95 whitespace-nowrap"
                  >
                    <span>{activeSmartGoal ? 'Ganti target' : 'Pasang target'}</span>
                  </button>
                )}
              </div>
            </div>

            {activeSmartGoal ? (
                <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-3 sm:p-4 border border-white/20 space-y-3 relative z-10">
                {/* Title and Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                    <span className="font-extrabold text-white font-heading break-words min-w-0 max-w-full sm:max-w-[70%]">
                      {activeSmartGoal.title}
                    </span>
                    <span className="font-bold text-amber-200 shrink-0">
                      {activeSmartGoal.completedAyatCount} / {activeSmartGoal.totalAyat} Ayat ({percentComplete}%)
                    </span>
                  </div>
                  <div className="w-full bg-black/20 h-2.5 rounded-full overflow-hidden p-0.5">
                    <div
                      className="bg-gradient-to-r from-yellow-300 to-amber-200 h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, Math.min(100, percentComplete))}%` }}
                    />
                  </div>
                </div>

                {/* Today's Daily Portion Breakdown Highlight */}
                {todayPortion && (
                  <div className="bg-white text-slate-900 rounded-xl p-3.5 shadow-sm space-y-2 border border-amber-200/60">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md">
                          Porsi Hari Ini ({todayPortion.dayName})
                        </span>
                        {todayPortion.isCompleted ? (
                          <span className="text-[10px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Check size={11} /> Tuntas (+{todayPortion.starsReward} ⭐)
                          </span>
                        ) : (
                          <span className="text-[10px] font-black bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full">
                            ⏳ Target Hari Ini (+{todayPortion.starsReward} ⭐)
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-slate-500">
                        ⏱️ ~{todayPortion.estimatedMinutes} Menit
                      </span>
                    </div>

                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-0.5">
                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 break-words">
                          {todayPortion.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 font-medium truncate">
                          {todayPortion.notes}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 xl:flex xl:shrink-0">
                        {todayPortion.type !== 'istirahat' && (
                          <button
                            onClick={() => onNavigateToModule('ziadah')}
                            className="min-h-11 min-w-0 px-2 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
                          >
                            <BookOpen size={13} className="shrink-0" />
                            <span>Mulai hafalan</span>
                          </button>
                        )}
                        {onOpenCalendar && (
                          <button
                            onClick={onOpenCalendar}
                            className="min-h-11 min-w-0 px-2 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-all"
                          >
                            Jadwal pekanan
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Promised reward note */}
                {activeSmartGoal.rewardDescription && (
                  <p className="text-[11px] text-amber-100 font-medium flex items-center gap-1.5">
                    <span>🎁</span>
                    <span><strong>Hadiah Orang Tua:</strong> {activeSmartGoal.rewardDescription}</span>
                  </p>
                )}
              </div>
            ) : (
              <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-4 border border-white/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left relative z-10">
                <p className="text-xs text-amber-100 font-medium leading-relaxed">
                  Belum punya target sepekan? Pasang surah targetmu sekarang! Sistem pintar akan membaginya ke porsi latihan harian yang seimbang.
                </p>
                {onOpenSmartGoalWizard && (
                  <button
                    onClick={onOpenSmartGoalWizard}
                    className="min-h-11 px-4 py-2 rounded-xl bg-white text-orange-950 font-black text-xs shadow-md hover:bg-amber-50 cursor-pointer active:scale-95 transition-all shrink-0"
                  >
                    Pasang Target Sekarang ➔
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 2. Current Memorization Multi-Metric Grid & Weekly Report Preview */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="min-w-[140px] flex-1 text-xs font-black text-[#8C9BA7] uppercase tracking-wider block">
                PERKEMBANGAN HAFALAN ANAK
              </span>
              <button
                onClick={() => setShowWeeklyModal(true)}
                className="min-h-11 shrink-0 rounded-xl px-2 text-xs font-bold text-[#08779c] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <BarChart3 size={13} />
                <span>Rapor Mingguan</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <button
                onClick={() => onNavigateToModule('murojaah')}
                className="bg-white border border-[#C9E1ED] hover:border-emerald-300 rounded-3xl p-3.5 text-center shadow-xs cursor-pointer transition-all hover:shadow-md active:scale-95"
                title="Buka Murojaah Blok Hafal"
              >
                <span className="text-2xl font-black text-[#81E850] font-heading block">
                  {memorizedBlocksCount}
                </span>
                <span className="text-[11px] font-bold text-[#164C68] block mt-0.5">
                  Blok Hafal
                </span>
              </button>

              <button
                onClick={() => onNavigateToModule('ziadah')}
                className="bg-white border border-[#C9E1ED] hover:border-sky-300 rounded-3xl p-3.5 text-center shadow-xs cursor-pointer transition-all hover:shadow-md active:scale-95"
                title="Lanjut Latih Ziadah (Hafalan Baru)"
              >
                <span className="text-2xl font-black text-[#08B9EF] font-heading block">
                  {learningBlocksCount}
                </span>
                <span className="text-[11px] font-bold text-[#164C68] block mt-0.5">
                  Sedang Dilatih
                </span>
              </button>

              <button
                onClick={() => setShowWeeklyModal(true)}
                className="bg-white border border-[#C9E1ED] hover:border-purple-300 rounded-3xl p-3.5 text-center shadow-xs cursor-pointer transition-all hover:shadow-md active:scale-95"
                title="Lihat Rapor Ayat Tuntas"
              >
                <span className="text-2xl font-black text-purple-600 font-heading block">
                  {memorizedAyahsCount}
                </span>
                <span className="text-[11px] font-bold text-[#164C68] block mt-0.5">
                  Ayat Tuntas
                </span>
              </button>
            </div>

          </div>

        </div>

        {/* === COLUMN 2 (RIGHT / ACTIONS & CURRICULUM SHORTCUTS) === */}
        <div className="space-y-3 lg:col-span-5">
          {/* Conversion card: Guest -> Free -> Pro */}
          {!isPro && !isGuestWorkspace && (
          <details data-pro-details className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[#164C68]">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-xs font-bold"><span>👑 Pilihan paket PRO</span><span>Lihat manfaat</span></summary>
          <div className="relative mt-2 overflow-hidden bg-gradient-to-br from-[#164C68] via-[#0F354A] to-[#1E293B] text-white rounded-3xl p-4 sm:p-5 shadow-xl border-2 border-amber-300/80 space-y-3.5 animate-in fade-in duration-300">
              {/* Background Glow Accents */}
              <div className="absolute -right-8 -top-8 w-32 h-32 bg-amber-400/20 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute -left-8 -bottom-8 w-28 h-28 bg-[#08B9EF]/20 rounded-full blur-2xl pointer-events-none" />

              <div className="flex items-start justify-between gap-2 relative z-10">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 text-xl shadow-xs shrink-0">
                    👑
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 inline-block mb-0.5">
                      {isGuestWorkspace ? 'MODE TAMU • COBA GRATIS' : 'AKUN FREE AKTIF'}
                    </span>
                    <h3 className="text-sm sm:text-base font-black font-heading tracking-tight text-white leading-snug">
                      {isGuestWorkspace ? 'Simpan progres dengan akun Free' : 'Buka seluruh pengalaman Cahaya Tahfiz'}
                    </h3>
                  </div>
                </div>
                <span className="text-xs font-black text-amber-400 bg-amber-400/15 px-2.5 py-1 rounded-xl border border-amber-400/30 shrink-0 font-mono">
                  Mulai Rp49rb/bln
                </span>
              </div>

              <p className="text-xs text-slate-200 font-medium leading-relaxed relative z-10">
                "Buka lebih banyak ruang belajar Qur'an ananda dengan paket yang sesuai kebutuhan:"
              </p>

              {/* 4 Key PRO Feature Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] relative z-10">
                <div className="flex items-center gap-1.5 bg-white/10 p-2 rounded-xl border border-white/10">
                  <span className="text-amber-400 font-bold shrink-0">✓</span>
                  <span className="font-semibold text-slate-100">{isGuestWorkspace ? 'Simpan progres di cloud' : 'Multi-Anak (2+ santri)'}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-white/10 p-2 rounded-xl border border-white/10">
                  <span className="text-amber-400 font-bold shrink-0">✓</span>
                  <span className="font-semibold text-slate-100">{isGuestWorkspace ? '22 Surah Juz 30 setelah daftar' : 'Bebas Pilih Semua Pet'}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-white/10 p-2 rounded-xl border border-white/10">
                  <span className="text-amber-400 font-bold shrink-0">✓</span>
                  <span className="font-semibold text-slate-100">{isGuestWorkspace ? 'Iqra 1 penuh setelah daftar' : '20x Ustadz AI/Hari (FUP)'}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-white/10 p-2 rounded-xl border border-white/10">
                  <span className="text-amber-400 font-bold shrink-0">✓</span>
                  <span className="font-semibold text-slate-100">{isGuestWorkspace ? 'Game pilihan untuk dicoba' : 'Semua 8 Game & 114 Surah'}</span>
                </div>
              </div>

              <div className="pt-1 relative z-10">
                <button
                  type="button"
                  onClick={() => {
                    if (isGuestWorkspace) onOpenAuth?.('register');
                    else onOpenPlanModal?.();
                  }}
                  className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-amber-950 font-black text-xs shadow-md shadow-amber-500/20 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 group"
                >
                  <Crown size={15} className="fill-amber-950 text-amber-950" />
                  <span>{isGuestWorkspace ? 'Daftar Free Gratis' : 'Upgrade ke PRO Sekarang 👑'}</span>
                  <ChevronRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
                </button>
                <div className="flex items-center justify-center gap-3 text-[10px] text-slate-300 font-semibold pt-1.5">
                  <span>{isGuestWorkspace ? '✨ Daftar gratis • progres tersimpan' : '🔒 Pembayaran Resmi QRIS & Transfer'}</span>
                  <span>•</span>
                  <span>⚡ Akses Langsung Aktif</span>
                </div>
              </div>
            </div>
          </details>
          )}

          {/* 3. Continue Learning Last Session Card */}
          <div
            onClick={onResumeLastSession}
            className="bg-gradient-to-r from-[#FF7A50] to-[#FF946F] text-white rounded-3xl p-3 sm:p-5 shadow-md shadow-orange-500/25 flex items-center justify-between cursor-pointer active:scale-[0.99] transition-transform hover:shadow-lg group"
          >
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/25 text-[11px] font-bold">
                {isGuestWorkspace ? '▶ Coba Sekarang' : '↻ Lanjutkan Belajar'}
              </span>
              <div className="flex items-baseline gap-2">
              <h3 className="text-xl sm:text-2xl font-black font-heading tracking-tight">
                  {lastSession.surahName}
                </h3>
                <span className="font-quran text-xl text-white/95">
                  {SURAHS_METADATA.find((s) => s.number === lastSession.surahNumber)?.nameArabic || 'الكهف'}
                </span>
              </div>
              <p className="text-xs text-orange-100 font-semibold">
                {isGuestWorkspace ? 'Dengarkan ayat pembuka • Gratis tanpa daftar' : `Blok ${lastSession.blockNumber} (Ayat ${lastSession.startAyah}–${lastSession.endAyah}) • Hari ini`}
              </p>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                onResumeLastSession();
              }}
              className="w-14 h-14 rounded-full bg-white text-[#FF7A50] flex items-center justify-center shadow-lg active:scale-95 transition-transform hover:bg-orange-50 cursor-pointer shrink-0 group-hover:scale-105"
              title="Lanjutkan Sesi Belajar"
            >
              <Play size={26} className="fill-[#FF7A50] ml-1" />
            </button>
          </div>

          {/* 4. Spaced Repetition: Murojaah Hari Ini Ring Card */}
          <div
            onClick={onOpenMurojaahDue}
            className={`border-2 rounded-3xl p-4 shadow-xs flex items-center justify-between cursor-pointer transition-all select-none hover:scale-[1.01] active:scale-95 ${
              dueBlocksCount > 0
                ? 'bg-gradient-to-r from-amber-50 via-rose-50 to-orange-50 border-amber-300 hover:border-amber-400'
                : 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-300'
            }`}
            title="Buka Sesi Muroja'ah Spaced Repetition"
          >
            <div className="flex items-center gap-3.5">
              {/* Circular Progress Ring */}
              <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
                <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-slate-200"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className={dueBlocksCount > 0 ? "text-amber-500" : "text-emerald-500"}
                    strokeDasharray={dueBlocksCount > 0 ? "75, 100" : "100, 100"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center font-black text-sm text-[#164C68] font-heading">
                  {dueBlocksCount}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-black text-[#164C68] font-heading">
                    Muroja'ah Hari Ini: {dueBlocksCount} Blok
                  </h4>
                  {dueBlocksCount > 0 && (
                    <span className="bg-rose-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full animate-pulse">
                      ⏰ Jatuh Tempo
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#8C9BA7] font-semibold mt-0.5">
                  {dueBlocksCount > 0
                    ? `Ada ${dueBlocksCount} blok jatuh tempo menurut jadwal Spaced Repetition`
                    : `Alhamdulillah! Semua jadwal muroja'ah hari ini sudah tuntas terjaga`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-xs font-black text-[#08B9EF] bg-white border border-[#C9E1ED] px-3 py-1.5 rounded-xl shadow-2xs">
                {dueBlocksCount > 0 ? 'Muroja\'ah Sekarang →' : 'Review Mandiri →'}
              </span>
              <ChevronRight size={20} className={dueBlocksCount > 0 ? "text-amber-700" : "text-emerald-700"} />
            </div>
          </div>

          {/* 5. Daily Quests Adventure Card (Petualangan Hari Ini) */}
          <DailyQuestsCard
            childId={child.id}
            onNavigateToModule={onNavigateToModule as any}
            onQuestsUpdated={onRefreshCompanion}
            onOpenPuzzle={() => setShowPuzzle(true)}
          />

          {/* Live Recent User Activities & Leaderboard Preview Card */}
          <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">🏆</span>
                <div>
                  <h4 className="text-sm font-black text-[#164C68] font-heading">
                    Aktivitas Komunitas & Papan Peringkat
                  </h4>
                  <p className="text-[11px] text-[#8C9BA7]">
                    {showsSimulatedActivity
                      ? 'Contoh aktivitas sintetis untuk memberi inspirasi belajar'
                      : 'Aktivitas terbaru yang tercatat di perangkat ini'}
                  </p>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                showsSimulatedActivity
                  ? 'text-emerald-600 bg-emerald-50 border-emerald-200'
                  : 'text-cyan-700 bg-cyan-50 border-cyan-200'
              }`}>
                {showsSimulatedActivity ? '● Simulasi Harian' : '● Aktivitas Nyata'}
              </span>
            </div>

            {/* Top 3 Live Activity Ticker */}
            <div className="space-y-2">
              {activityTicker.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between p-2 rounded-2xl bg-slate-50/80 hover:bg-slate-100/80 transition-colors text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg shrink-0">{act.userAvatar}</span>
                    <div className="min-w-0">
                      <span className="font-extrabold text-[#164C68] truncate block">
                        {act.userName}
                      </span>
                      <span className="text-[10px] text-slate-500 truncate block">
                        {act.actionText}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-[#08B9EF] shrink-0 font-mono bg-cyan-50 px-2 py-0.5 rounded-md border border-cyan-100">
                    {showsSimulatedActivity ? act.timeAgoText : relativeActivityTime(act.timestamp)}
                  </span>
                </div>
              ))}
            </div>

            <button
              onClick={() => onNavigateToModule('leaderboard')}
              className="w-full min-h-11 py-2.5 px-4 rounded-2xl bg-[#164C68] hover:bg-[#08B9EF] text-white text-sm font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Trophy size={14} />
              <span>Buka Papan Peringkat Lengkap & Live Feed</span>
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Akses Cepat Tahfiz (3-Langkah) */}
          <div className="space-y-2 pt-1">
            <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
              AKSES CEPAT TAHFIZ (3-LANGKAH)
            </span>

            <div className="grid grid-cols-3 gap-2.5">
              <button
                onClick={() => onNavigateToTahfizStep('dengar')}
                className="bg-white border border-[#C9E1ED] hover:border-amber-300 rounded-3xl p-3.5 text-center flex flex-col items-center justify-center gap-1.5 shadow-xs hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Headphones size={20} />
                </div>
                <span className="text-xs font-bold text-[#164C68]">Dengar</span>
              </button>

              <button
                onClick={() => onNavigateToTahfizStep('latihan')}
                className="bg-white border border-[#C9E1ED] hover:border-purple-300 rounded-3xl p-3.5 text-center flex flex-col items-center justify-center gap-1.5 shadow-xs hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <RotateCcw size={20} />
                </div>
                <span className="text-xs font-bold text-[#164C68]">Latihan</span>
              </button>

              <button
                onClick={() => onNavigateToTahfizStep('hafalan')}
                className="bg-white border border-[#C9E1ED] hover:border-cyan-300 rounded-3xl p-3.5 text-center flex flex-col items-center justify-center gap-1.5 shadow-xs hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-2xl bg-cyan-50 text-[#08B9EF] flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Award size={20} />
                </div>
                <span className="text-xs font-bold text-[#164C68]">Setoran</span>
              </button>
            </div>
          </div>

          {/* 7. Al-Quran Learning Curriculum Modules */}
          <div className="space-y-2 pt-1">
            <span className="text-xs font-black text-[#8C9BA7] uppercase tracking-wider block px-1">
              MODUL BELAJAR AL-QUR'AN & DUNIA
            </span>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => onNavigateToModule('tilawah')}
                className="p-3 bg-white border border-[#C9E1ED] hover:border-[#08B9EF] rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer shadow-2xs hover:shadow-sm active:scale-98 group"
              >
                <div className="w-10 h-10 rounded-xl bg-cyan-50 text-[#08B9EF] flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition-transform">
                  📖
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black text-[#164C68] block font-heading truncate">
                    Tilawah Mushaf
                  </span>
                  <span className="text-[10px] text-[#8C9BA7] block truncate">
                    114 Surah 30 Juz
                  </span>
                </div>
              </button>

              <button
                onClick={() => onNavigateToModule('iqra')}
                className="p-3 bg-white border border-[#C9E1ED] hover:border-emerald-300 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer shadow-2xs hover:shadow-sm active:scale-98 group"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition-transform">
                  🔤
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black text-[#164C68] block font-heading truncate">
                    Iqra' Anak
                  </span>
                  <span className="text-[10px] text-[#8C9BA7] block truncate">
                    Huruf Hijaiyah
                  </span>
                </div>
              </button>

              <button
                onClick={() => onNavigateToModule('tajwid')}
                className="p-3 bg-white border border-[#C9E1ED] hover:border-purple-300 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer shadow-2xs hover:shadow-sm active:scale-98 group"
              >
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition-transform">
                  🎨
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black text-[#164C68] block font-heading truncate">
                    Belajar Tajwid
                  </span>
                  <span className="text-[10px] text-[#8C9BA7] block truncate">
                    Hukum Bacaan Tartil
                  </span>
                </div>
              </button>

              <button
                onClick={onOpenWorldMap}
                className="p-3 bg-white border border-[#C9E1ED] hover:border-indigo-300 rounded-2xl flex items-center gap-3 text-left transition-all cursor-pointer shadow-2xs hover:shadow-sm active:scale-98 group"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-lg shrink-0 group-hover:scale-105 transition-transform">
                  🗺️
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black text-[#164C68] block font-heading truncate">
                    Peta Petualangan
                  </span>
                  <span className="text-[10px] text-[#8C9BA7] block truncate">
                    10 Wilayah & Game
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Weekly rhythm stays in the right column; the parent grid remains in normal flow so it cannot overlap the full-width worship panel. */}
          <DeferredDailyDurationChart
            report={weeklyReport}
            onOpenReport={() => setShowWeeklyModal(true)}
            title="Ritme Belajar Sepekan"
            subtitle="Waktu latihan dan murojaah Al-Qur’an anak selama tujuh hari terakhir"
            showSummaryCards={true}
            compact={true}
          />

        </div>

        {/* 8. Pusat Ibadah, Adab & Doa Santri — full-width below both dashboard columns */}
        <div className="lg:col-span-12 mt-1">
          <div className="bg-gradient-to-r from-sky-600 via-cyan-600 to-teal-700 text-white rounded-3xl p-4 sm:p-5 shadow-md shadow-cyan-950/20 space-y-3 border border-cyan-400/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-white/20 text-white flex items-center justify-center text-2xl shadow-inner shrink-0">
                  🕌
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm sm:text-base font-black font-heading tracking-tight leading-tight">
                      Pusat Ibadah, Adab & Doa Santri
                    </h4>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-300 text-cyan-950 shadow-2xs">
                      FITUR HARIAN
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-cyan-100 font-medium mt-0.5">
                    Sholat tepat waktu, waktu emas tahfiz, amalan adab, doa & notifikasi murojaah
                  </p>
                </div>
              </div>

              {onOpenIbadahModal && (
                <button
                  onClick={() => onOpenIbadahModal('jadwal')}
                  className="hidden sm:flex min-h-11 items-center gap-1 py-1.5 px-3 rounded-xl bg-white text-[#164C68] hover:bg-cyan-50 font-bold text-xs shadow-xs cursor-pointer transition-all active:scale-95 shrink-0"
                >
                  <span>Buka Semua</span>
                  <ChevronRight size={14} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2.5 pt-1">
              <div
                onClick={() => onOpenIbadahModal && onOpenIbadahModal('adab')}
                className="bg-black/15 hover:bg-black/25 p-3 rounded-2xl border border-white/20 cursor-pointer transition-all flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg">🌟</span>
                  <div className="min-w-0">
                    <span className="text-xs font-bold block truncate">Daily Task Adab Santri</span>
                    <span className="text-[10px] text-cyan-200">
                      {completedAdabCount}/{adabTasks.length} Misi Selesai Hari Ini
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-black px-2 py-1 rounded-lg bg-amber-400 text-amber-950 shrink-0 font-mono">
                  +{completedAdabCount * 2} ⭐
                </span>
              </div>

              <div
                onClick={() => onOpenIbadahModal && onOpenIbadahModal('notifikasi')}
                className="bg-black/15 hover:bg-black/25 p-3 rounded-2xl border border-white/20 cursor-pointer transition-all flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg">🔔</span>
                  <div className="min-w-0">
                    <span className="text-xs font-bold block truncate">Pengingat Murojaah PWA</span>
                    <span className="text-[10px] text-cyan-200">Subuh (05:30) • Maghrib (18:30)</span>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-400 text-slate-950 shrink-0 font-mono">
                  Atur Jam →
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
              <button onClick={() => onOpenIbadahModal && onOpenIbadahModal('jadwal')} className="min-h-11 py-1 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all">
                🕌 Jadwal Sholat 5 Waktu
              </button>
              <button onClick={() => onOpenIbadahModal && onOpenIbadahModal('adab')} className="min-h-11 py-1 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all">
                🌟 Misi Adab Santri
              </button>
              <button onClick={() => onOpenIbadahModal && onOpenIbadahModal('doa')} className="min-h-11 py-1 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all">
                📖 Doa Harian
              </button>
              <button onClick={() => onOpenIbadahModal && onOpenIbadahModal('tasbih')} className="min-h-11 py-1 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all">
                📿 Tasbih Digital
              </button>
              {onOpenCalendar && (
                <button onClick={onOpenCalendar} className="min-h-11 py-1 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black whitespace-nowrap cursor-pointer transition-all shadow-xs">
                  📅 Kalender Santri
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Weekly Progress Report Modal (Visual Charts with Recharts) */}
      {showWeeklyModal && <ProgressLoadBoundary onClose={() => setShowWeeklyModal(false)}><React.Suspense fallback={createPortal(<div role="dialog" aria-modal="true" aria-label="Memuat rapor mingguan" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white/95 p-4 text-[#164C68]"><p role="status" className="text-sm">Memuat rapor mingguan…</p><button type="button" onClick={() => setShowWeeklyModal(false)} className="min-h-11 rounded-xl bg-sky-50 px-4 text-sm font-bold">Tutup rapor</button></div>, document.body)}><WeeklyProgressModal
        isOpen={showWeeklyModal}
        onClose={() => setShowWeeklyModal(false)}
        activeChild={child}
      /></React.Suspense></ProgressLoadBoundary>}
    </div>
  );
};
