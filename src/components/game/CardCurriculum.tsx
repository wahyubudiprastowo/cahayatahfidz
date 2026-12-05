import React, { useEffect, useState } from 'react';
import { readCardCurriculum } from '../../services/cardCurriculumService';
import {
  AGE_CURRICULUM_TIERS,
  CURRICULUM_YEAR_EVENT,
  getAgeTierConfig,
  getStoredGradeYear,
  setStoredGradeYear,
} from '../../services/ageCurriculumService';
import { StorageService } from '../../services/storageService';

export function CardCurriculum({ childId, onLaunch }: { childId: string; onLaunch: (id: string) => void }) {
  const [progress, setProgress] = useState<ReturnType<typeof readCardCurriculum> | null>(null);
  const [gradeYear, setGradeYear] = useState<number>(() => {
    const child = StorageService.getChildren().find((c) => c.id === childId);
    return getStoredGradeYear(childId, child?.age, child?.learningLevel);
  });

  useEffect(() => {
    const refresh = () => {
      setProgress(readCardCurriculum(childId));
      const child = StorageService.getChildren().find((c) => c.id === childId);
      setGradeYear(getStoredGradeYear(childId, child?.age, child?.learningLevel));
    };
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener(CURRICULUM_YEAR_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener(CURRICULUM_YEAR_EVENT, refresh);
    };
  }, [childId]);

  if (!progress) return null;
  const tier = getAgeTierConfig(gradeYear);

  return (
    <section aria-label="Jenjang belajar kartu" className="mb-4 rounded-2xl border border-teal-700 bg-teal-950/40 p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
        <div>
          <span>Perjalanan Kartu Cahaya</span>
          <span className="ml-2 inline-flex items-center rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[11px] font-black text-amber-200">
            Tahun {tier.year} • Usia {tier.age} th ({tier.schoolLabel})
          </span>
        </div>
        <span className="text-amber-200">★ {progress.total}/81</span>
      </div>

      {/* 9-Year Age Tier Switcher (Ages 7-15) */}
      <div className="rounded-xl bg-slate-900/50 border border-teal-800/70 p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-teal-200">{tier.phase} — {tier.focusTitle}</span>
          <label className="flex items-center gap-1.5 text-[11px] text-teal-100">
            <span>Jenjang:</span>
            <select
              aria-label="Pilih jenjang usia belajar"
              value={gradeYear}
              onChange={(e) => {
                const next = setStoredGradeYear(childId, Number(e.target.value));
                setGradeYear(next);
              }}
              className="min-h-11 rounded-lg bg-slate-800 border border-teal-600 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {AGE_CURRICULUM_TIERS.map((t) => (
                <option key={t.year} value={t.year}>
                  Tahun {t.year} ({t.age} th · {t.schoolLabel})
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-[11px] text-slate-200 leading-relaxed">{tier.cardFocus}</p>
      </div>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {progress.groups.map((stage, i) => (
          <li key={stage.name} className="min-w-0 rounded-xl bg-slate-800 px-2 py-2 text-xs">
            <span className="block font-bold">{i + 1}. {stage.name}</span>
            <span className="text-slate-300">{stage.games.reduce((sum, g) => sum + g.stars, 0)}/{stage.games.length * 9} bintang</span>
          </li>
        ))}
      </ol>

      <p role="status" className="text-xs leading-relaxed text-teal-100">
        {progress.total === 81
          ? 'Semua bintang terkumpul. Pilih tantangan favoritmu.'
          : progress.dailyDone
          ? '✓ Misi hari ini selesai. Bintang barumu sudah tersimpan.'
          : 'Misi hari ini: raih satu bintang baru, belajar sesuai ritmemu.'}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onLaunch(tier.recommendedCardGameId)}
          className="min-h-11 w-full rounded-xl bg-amber-500 hover:bg-amber-400 px-3 py-2 text-left text-xs sm:text-sm font-black text-slate-950 transition-colors cursor-pointer"
        >
          Sesuai Usia {tier.age} th: Mulai →
        </button>
        <button
          type="button"
          onClick={() => onLaunch(progress.next.id)}
          className="min-h-11 w-full rounded-xl bg-teal-700 px-3 py-2 text-left text-xs sm:text-sm font-bold text-white hover:bg-teal-600 cursor-pointer"
        >
          Lanjut belajar: {progress.next.title} →
        </button>
      </div>
    </section>
  );
}
