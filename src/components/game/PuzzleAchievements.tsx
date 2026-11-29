import React, { useEffect, useState } from 'react';
import { StorageService } from '../../services/storageService';
import { importPuzzleReceipts, readPuzzleJourney, puzzleJourneySummary, PUZZLE_BADGES, PUZZLE_DAILY_TARGET } from '../../services/puzzleJourney';

export function loadPuzzleJourney(childId: string) {
  try { return importPuzzleReceipts(childId, StorageService.getLedger(childId)); }
  catch { return readPuzzleJourney(childId); }
}
export function PuzzleAchievements({ childId }: { childId: string }) {
  const [data, setData] = useState(() => loadPuzzleJourney(childId));
  useEffect(() => {
    const update = () => setData(loadPuzzleJourney(childId));
    update(); window.addEventListener('cahaya:puzzle-progress', update);
    return () => window.removeEventListener('cahaya:puzzle-progress', update);
  }, [childId]);
  const summary = puzzleJourneySummary(data);
  return <details className="rounded-2xl border border-emerald-200 bg-white p-3 text-[#234e53]" data-puzzle-collection>
    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm font-bold">
      <span>🌱 Koleksi Susun Ayat</span><span className="shrink-0 text-xs">{summary.badges}/{PUZZLE_BADGES.length}</span>
    </summary>
    <p className="mb-3 text-xs leading-5">{summary.uniqueAyahs} ayat berbeda · Hari ini {Math.min(summary.today, PUZZLE_DAILY_TARGET)}/{PUZZLE_DAILY_TARGET}. {summary.today >= PUZZLE_DAILY_TARGET ? 'Target selesai. Boleh istirahat!' : 'Satu ayat dulu, lanjut saat kamu siap.'}</p>
    <div className="grid grid-cols-2 gap-2">
      {PUZZLE_BADGES.map(badge => <div key={badge.id} data-puzzle-badge={badge.id} data-earned={!!data.unlocked[badge.id]} className={'rounded-xl border p-2 ' + (data.unlocked[badge.id] ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-slate-50')}>
        <span aria-hidden="true" className="text-xl">{badge.icon}</span>
        <h4 className="text-xs font-bold">{badge.title}</h4><p className="mt-1 text-[11px] leading-4">{badge.description}</p>
        <p className="mt-2 text-[11px] font-semibold">{data.unlocked[badge.id] ? '✓ Tercatat' : 'Belum terbuka'}</p>
      </div>)}
    </div>
    <p className="mt-3 text-[11px] leading-4 text-slate-500">Tersimpan di perangkat ini untuk profil ini. Pencapaian susunan kata, bukan penilaian hafalan. Hari belajar tidak harus berurutan.</p>
  </details>;
}
