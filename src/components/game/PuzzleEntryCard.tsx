import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { loadPuzzleJourney } from './PuzzleAchievements';
import { puzzleJourneySummary, PUZZLE_DAILY_TARGET } from '../../services/puzzleJourney';
import { readPuzzleHearts } from '../../services/ayahPuzzle';
import { readPuzzleBookmark } from '../../services/puzzleBookmark';

/** One compact, consistent entry in dashboard and Tahfiz. No charts/game engine loaded. */
export function PuzzleEntryCard({ childId, onOpen }: { childId: string; onOpen: () => void }) {
  const [, refresh] = useState(0);
  useEffect(() => { const update = () => refresh(n => n + 1); window.addEventListener('cahaya:puzzle-progress', update); return () => window.removeEventListener('cahaya:puzzle-progress', update); }, [childId]);
  const data = puzzleJourneySummary(loadPuzzleJourney(childId));
  const bookmark = readPuzzleBookmark(childId);
  const today = Math.min(data.today, PUZZLE_DAILY_TARGET);
  return <button type="button" onClick={onOpen} data-puzzle-entry className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-3 text-left text-[#164C68] shadow-xs transition hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-600">
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-xl">🧩</span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold">Susun Ayat Al-Qur’an</span>
      <span className="mt-1 block text-xs leading-5 text-slate-600">{bookmark ? `Lanjut ayat ${bookmark.ayah} · ${bookmark.placed.length} kata tersimpan` : 'Susun kata, pelan-pelan jadi ayat'}</span>
      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-emerald-800"><span>Hari ini {today}/{PUZZLE_DAILY_TARGET} ayat</span><span>♥ {readPuzzleHearts(childId)}/5</span><span>{data.badges} koleksi</span></span>
      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-emerald-100" aria-hidden="true"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${today / PUZZLE_DAILY_TARGET * 100}%` }} /></span>
    </span>
    <ChevronRight aria-hidden="true" size={18} className="shrink-0 text-emerald-700" />
  </button>;
}
