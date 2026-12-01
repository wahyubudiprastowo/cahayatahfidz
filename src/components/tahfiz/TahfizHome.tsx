import { PuzzleEntryCard } from '../game/PuzzleEntryCard';
import React, { useState } from 'react';
import {
  Headphones,
  Mic,
  Award,
  Play,
  ChevronRight,
  Sparkles,
  BookOpen,
  Target,
  Calendar as CalendarIcon,
  Check,
} from 'lucide-react';
import { ChildProfile, ChildAyahProgress } from '../../types';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { StorageService } from '../../services/storageService';
import { CardShareButton } from '../common/CardShareButton';
import { ShareModal } from '../common/ShareModal';
import { AyahPuzzle } from '../game/AyahPuzzle';

interface TahfizHomeProps {
  activeChild: ChildProfile;
  lastSession: {
    surahNumber: number;
    surahName: string;
    blockNumber: number;
    startAyah: number;
    endAyah: number;
    mode: string;
  };
  onSelectStep: (step: 'dengar' | 'latihan' | 'hafalan') => void;
  onResumeLastSession: () => void;
  onOpenCalendar?: () => void;
  onOpenSmartGoalWizard?: () => void;
  onStartPortion?: (surahNumber: number) => void;
  reviewAyahs?: ChildAyahProgress[];
  onOpenReview?: (ayah: ChildAyahProgress) => void;
}

const StepProgressRing: React.FC<{ percent: number; color?: string }> = ({
  percent,
  color = '#08B9EF',
}) => {
  const radius = 17;
  const stroke = 3;
  const normalizedRadius = radius - stroke;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center shrink-0">
      <svg height={radius * 2} width={radius * 2} className="transform -rotate-90">
        <circle
          stroke="#E2E8F0"
          fill="transparent"
          strokeWidth={stroke}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <circle
          stroke={color}
          fill="transparent"
          strokeWidth={stroke}
          strokeDasharray={`${circumference} ${circumference}`}
          style={{ strokeDashoffset, transition: 'stroke-dashoffset 0.4s ease' }}
          strokeLinecap="round"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
      </svg>
      <span className="absolute text-[8px] font-black font-sans text-slate-700">
        {percent === 100 ? '✓' : percent === 0 ? '0' : `${percent}%`}
      </span>
    </div>
  );
};

export const TahfizHome: React.FC<TahfizHomeProps> = ({
  activeChild,
  lastSession,
  onSelectStep,
  onResumeLastSession,
  onOpenCalendar,
  onOpenSmartGoalWizard,
  onStartPortion,
  reviewAyahs = [],
  onOpenReview,
}) => {
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [showPuzzle, setShowPuzzle] = useState(false);
  const activeSmartGoal = StorageService.getActiveSmartGoal(activeChild.id);
  const todayStr = new Date().toISOString().split('T')[0];
  const todayPortion =
    activeSmartGoal?.dailyPortions && Array.isArray(activeSmartGoal.dailyPortions)
      ? activeSmartGoal.dailyPortions.find((p) => p.date === todayStr) || activeSmartGoal.dailyPortions[0]
      : undefined;

  if (showPuzzle) return <AyahPuzzle childId={activeChild.id} onClose={() => setShowPuzzle(false)} />;
  const workflow = StorageService.getBlockWorkflowProgress(
    activeChild.id,
    lastSession.surahNumber,
    lastSession.blockNumber
  );

  return (
    <div className="space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200">
      {/* Hero Banner Card */}
      <PuzzleEntryCard childId={activeChild.id} onOpen={() => setShowPuzzle(true)} />
      <div className="bg-gradient-to-r from-[#08B9EF] to-[#0496c4] text-white rounded-3xl p-4 sm:p-5 shadow-[0_6px_20px_rgba(8,185,239,0.25)] relative overflow-hidden">
        <div className="absolute top-0 right-0 w-36 h-36 bg-white/10 rounded-full -mr-10 -mt-10 blur-xl pointer-events-none" />
        <div className="flex items-center gap-3 mb-1 relative z-10">
          <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-white text-lg">
            ⭐
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold font-heading">Tahfiz</h2>
            <p className="text-xs text-cyan-100 font-medium">
              3 langkah menghafal — pilih caramu ✨
            </p>
          </div>
        </div>
      </div>

      {reviewAyahs.length > 0 && (
        <section aria-label="Ayat untuk diulang" className="rounded-3xl border-2 border-violet-200 bg-white p-4 shadow-sm">
          <h3 className="text-base font-black text-[#164C68]">{reviewAyahs.length} ayat untuk diulang</h3>
          <p className="mt-1 text-sm text-slate-600">Angka pada menu Tahfiz menunjukkan penanda latihan di profil anak ini. Ini bukan jumlah rekaman atau nilai Coach.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {reviewAyahs.slice(0, 3).map((item) => (
              <button key={`${item.surahNumber}:${item.ayahNumber}`} type="button" onClick={() => onOpenReview?.(item)} className="min-h-11 rounded-xl bg-violet-600 px-4 py-2 text-left text-sm font-bold text-white hover:bg-violet-700">
                Latih {SURAHS_METADATA.find((surah) => surah.number === item.surahNumber)?.nameLatin || `Surah ${item.surahNumber}`} · ayat {item.ayahNumber}
              </button>
            ))}
          </div>
          {reviewAyahs.length > 3 && (
            <details className="mt-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
              <summary className="cursor-pointer font-bold">Lihat {reviewAyahs.length - 3} ayat lainnya</summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {reviewAyahs.slice(3).map((item) => (
                  <button key={`${item.surahNumber}:${item.ayahNumber}`} type="button" onClick={() => onOpenReview?.(item)} className="min-h-11 rounded-xl border border-violet-200 bg-white px-3 py-2 text-left font-semibold hover:bg-violet-100">
                    Latih {SURAHS_METADATA.find((surah) => surah.number === item.surahNumber)?.nameLatin || `Surah ${item.surahNumber}`} · ayat {item.ayahNumber}
                  </button>
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      {/* Continue Last Session Card (Matches Screenshot Al-Kahf) */}
      <div className="bg-gradient-to-r from-[#FF7A50] to-[#FF946F] text-white rounded-3xl p-4 pt-12 sm:p-5 sm:pt-5 shadow-[0_6px_18px_rgba(255,122,80,0.25)] relative overflow-hidden flex items-center justify-between group">
        {/* Card Share Button (Hidden on desktop until hover, sleek on mobile) */}
        <CardShareButton
          onShare={(e) => {
            e.stopPropagation();
            setIsShareModalOpen(true);
          }}
          title="Bagikan Sesi Hafalan Ini"
        />

        <div className="space-y-1 relative z-10">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/25 text-[11px] font-bold tracking-tight">
            <span className="animate-spin text-[10px]">↻</span> Lanjutkan
          </span>
          <div className="flex items-baseline gap-2">
            <h3 className="text-xl sm:text-2xl font-black font-heading tracking-tight">
              {lastSession.surahName}
            </h3>
            <span className="font-quran text-xl text-white/95">
              {SURAHS_METADATA.find((s) => s.number === lastSession.surahNumber)?.nameArabic || 'الكهف'}
            </span>
          </div>
          <p className="text-xs text-orange-100 font-medium">
            Blok {lastSession.blockNumber} (Ayat {lastSession.startAyah}–{lastSession.endAyah}) • Hari ini
          </p>
        </div>

        <button
          onClick={onResumeLastSession}
          aria-label="Lanjutkan Sesi Terakhir"
          className="w-14 h-14 rounded-full bg-white text-[#FF7A50] flex items-center justify-center shadow-lg active:scale-95 transition-transform shrink-0 hover:bg-orange-50 cursor-pointer"
        >
          <Play size={26} className="fill-[#FF7A50] ml-1" />
        </button>
      </div>

      {/* Smart Goal Sepekan & Porsi Hari Ini */}
      {activeSmartGoal ? (
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white rounded-3xl p-4.5 shadow-md border-2 border-amber-300 space-y-3 relative overflow-hidden">
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <span className="shrink-0 text-xl">🎯</span>
              <div className="min-w-0">
                <h4 className="text-sm font-black font-heading tracking-tight">
                  {activeSmartGoal.title}
                </h4>
                <p className="text-[11px] text-amber-100 font-medium">
                  {activeSmartGoal.completedAyatCount} dari {activeSmartGoal.totalAyat} Ayat Tuntas • Intensitas {activeSmartGoal.intensityLevel}
                </p>
              </div>
            </div>
            {onOpenCalendar && (
              <button
                onClick={onOpenCalendar}
                className="min-h-11 shrink-0 justify-center px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all"
              >
                <CalendarIcon size={12} />
                <span>Kalender</span>
              </button>
            )}
          </div>

          {todayPortion && (
            <div className="p-3 bg-white text-slate-900 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs border border-amber-200">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md">
                    Porsi Hari Ini ({todayPortion.dayName})
                  </span>
                  {todayPortion.isCompleted ? (
                    <span className="text-[10px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Check size={11} /> Selesai (+{todayPortion.starsReward} ⭐)
                    </span>
                  ) : (
                    <span className="text-[10px] font-black bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full">
                      Target (+{todayPortion.starsReward} ⭐)
                    </span>
                  )}
                </div>
                <h5 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                  {todayPortion.title}
                </h5>
                <p className="text-[11px] text-slate-500 font-medium truncate">
                  {todayPortion.notes} • ~{todayPortion.estimatedMinutes} menit
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {todayPortion.type !== 'istirahat' && (
                  <button
                    onClick={() => {
                      if (onStartPortion) {
                        onStartPortion(todayPortion.surahNumber);
                      } else {
                        onSelectStep('latihan');
                      }
                    }}
                    className="min-h-11 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
                  >
                    <BookOpen size={13} />
                    <span>Latih Sekarang ➔</span>
                  </button>
                )}
                {onOpenSmartGoalWizard && (
                  <button
                    onClick={onOpenSmartGoalWizard}
                    className="min-h-11 min-w-11 p-2 text-slate-400 hover:text-slate-700 cursor-pointer rounded-lg hover:bg-slate-100 flex items-center justify-center"
                    title="Ganti Target Sepekan"
                  >
                    <Target size={16} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🎯</span>
            <div>
              <h4 className="text-xs font-black text-amber-950">
                Belum Menetapkan Target Hafalan Pekanan?
              </h4>
              <p className="text-[11px] text-amber-800 font-medium">
                Pasang Smart Goal agar otomatis dipecah ke kalender harian anak.
              </p>
            </div>
          </div>
          {onOpenSmartGoalWizard && (
            <button
              onClick={onOpenSmartGoalWizard}
              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-xs cursor-pointer active:scale-95 shrink-0"
            >
              Pasang Target ➔
            </button>
          )}
        </div>
      )}

      {/* Prerequisite Curriculum Graph Lock & Parental Bypass Banner */}
      {workflow.isLocked && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400 text-amber-950 flex items-center justify-center text-xl shrink-0">
              🔒
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider bg-amber-200 text-amber-950 px-2 py-0.5 rounded-full">
                  Prasyarat Graph
                </span>
                <span className="text-xs font-bold text-amber-900">• Blok Terkunci</span>
              </div>
              <p className="text-xs text-amber-950 font-medium mt-0.5">
                Prasyarat Iqra & tajwid dasar di Kurikulum Graph belum tuntas. Selesaikan modul sebelumnya.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3 Sequential Steps Section */}
      <div className="space-y-3">
        {/* Step 1: Dengar */}
        <button
          onClick={() => onSelectStep('dengar')}
          className="w-full bg-white border border-[#C9E1ED] hover:border-[#FFD83E] rounded-3xl p-4.5 shadow-xs hover:shadow-md transition-all duration-150 flex items-center justify-between text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-500 relative shrink-0">
              <Headphones size={26} className="text-amber-500" />
              <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-amber-400 text-white text-[11px] font-black flex items-center justify-center shadow-xs">
                1
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-extrabold text-[#164C68] font-heading group-hover:text-[#08B9EF] transition-colors">
                  Dengar
                </h4>
                {workflow.dengarPct === 100 && (
                  <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                    ✓ Selesai
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8C9BA7] font-medium mt-0.5 leading-snug">
                Dengar murottal & ikuti bacaannya
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <StepProgressRing percent={workflow.dengarPct} color="#F59E0B" />
            <ChevronRight size={20} className="text-[#8C9BA7] group-hover:text-[#08B9EF] group-hover:translate-x-1 transition-all" />
          </div>
        </button>

        {/* Step 2: Latihan */}
        <button
          onClick={() => onSelectStep('latihan')}
          className="w-full bg-white border border-[#C9E1ED] hover:border-[#B797F6] rounded-3xl p-4.5 shadow-xs hover:shadow-md transition-all duration-150 flex items-center justify-between text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 relative shrink-0">
              <Mic size={26} className="text-purple-500" />
              <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-purple-500 text-white text-[11px] font-black flex items-center justify-center shadow-xs">
                2
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-extrabold text-[#164C68] font-heading group-hover:text-[#B797F6] transition-colors">
                  Latihan
                </h4>
                {workflow.latihanPct === 100 && (
                  <span className="text-[10px] font-black bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
                    ✓ Tuntas
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8C9BA7] font-medium mt-0.5 leading-snug">
                Masking bertahap (60%→30%→0%) & tulis ingatan
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <StepProgressRing percent={workflow.latihanPct} color="#8B5CF6" />
            <ChevronRight size={20} className="text-[#8C9BA7] group-hover:text-[#B797F6] group-hover:translate-x-1 transition-all" />
          </div>
        </button>

        {/* Step 3: Hafalan */}
        <button
          onClick={() => onSelectStep('hafalan')}
          className="w-full bg-white border border-[#C9E1ED] hover:border-[#08B9EF] rounded-3xl p-4.5 shadow-xs hover:shadow-md transition-all duration-150 flex items-center justify-between text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-2xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-[#08B9EF] relative shrink-0">
              <Award size={26} className="text-[#08B9EF]" />
              <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#08B9EF] text-white text-[11px] font-black flex items-center justify-center shadow-xs">
                3
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-extrabold text-[#164C68] font-heading group-hover:text-[#08B9EF] transition-colors">
                  Hafalan
                </h4>
                {workflow.hafalanPct === 100 && (
                  <span className="text-[10px] font-black bg-cyan-100 text-cyan-800 px-2 py-0.5 rounded-full">
                    ✓ Mutqin
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8C9BA7] font-medium mt-0.5 leading-snug">
                Uji tanpa teks, rekam & koreksi Ustadz AI
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <StepProgressRing percent={workflow.hafalanPct} color="#08B9EF" />
            <ChevronRight size={20} className="text-[#8C9BA7] group-hover:text-[#08B9EF] group-hover:translate-x-1 transition-all" />
          </div>
        </button>
      </div>

      {/* Helpful Child Guide Tip */}
      <div className="bg-[#FFF9E6] border border-amber-200/90 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
        <span className="text-amber-500 font-bold shrink-0 mt-0.5">ℹ️</span>
        <p className="leading-relaxed">
          <strong className="font-bold">Ikuti urutan:</strong> dengar dulu sampai hafal nadanya, lalu latih bertahap sampai lancar, dan rekam hafalanmu untuk dapat bintang!
        </p>
      </div>

      {/* Share Modal */}
      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        payload={{
          title: `Hafalan Qur'an ${activeChild.name}: Surah ${lastSession.surahName}`,
          text: `Alhamdulillah! Ananda ${activeChild.name} sedang menghafal Surah ${lastSession.surahName} (Ayat ${lastSession.startAyah}–${lastSession.endAyah}) di Cahaya Tahfiz. Yuk ikut dukung semangat belajarnya!`,
          category: "Target Hafalan Qur'an",
          badge: `Surah ${lastSession.surahName}`,
        }}
      />
    </div>
  );
};
