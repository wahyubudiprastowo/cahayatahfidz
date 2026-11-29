import { SURAHS_METADATA } from '../data/surahsMetadata';
import type { PuzzleLevel } from './ayahPuzzle';

export const PUZZLE_DAILY_TARGET = 3;
export const PUZZLE_BADGES = [
  { id: 'first', icon: '🌱', title: 'Langkah Pertama', description: 'Susun satu ayat dengan tepat.' },
  { id: 'ten', icon: '🧩', title: 'Perangkai Ayat', description: 'Susun 10 ayat berbeda.' },
  { id: 'surah', icon: '📖', title: 'Satu Surah Tuntas', description: 'Susun seluruh ayat satu surah.' },
  { id: 'independent', icon: '🔎', title: 'Berani Mandiri', description: 'Selesaikan satu ayat tanpa petunjuk.' },
  { id: 'return', icon: '🌻', title: 'Sahabat Belajar', description: 'Belajar pada tiga hari berbeda, tidak harus berurutan.' },
] as const;
type BadgeId = typeof PUZZLE_BADGES[number]['id'];
export interface PuzzleJourney {
  version: 1;
  completed: Record<string, string>;
  practice: Record<string, string[]>;
  days: string[];
  today: { date: string; ayahs: string[] };
  unlocked: Partial<Record<BadgeId, string>>;
  last?: { surah: number; level: PuzzleLevel };
}

export function puzzleDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function validVerse(surah: number, ayah: number, level: number): boolean {
  return Number.isInteger(ayah) && ayah > 0 && ayah <= (SURAHS_METADATA.find(s => s.number === surah)?.ayahCount || 0) && [1, 2, 3].includes(level);
}
function empty(date: Date): PuzzleJourney {
  return { version: 1, completed: {}, practice: {}, days: [], today: { date: puzzleDay(date), ayahs: [] }, unlocked: {} };
}
function earned(data: PuzzleJourney): BadgeId[] {
  const keys = Object.keys(data.completed);
  const verses = new Set(keys.map(k => k.split(':').slice(0, 2).join(':')));
  const surahs = new Map<number, number>();
  verses.forEach(k => { const s = Number(k.split(':')[0]); surahs.set(s, (surahs.get(s) || 0) + 1); });
  return [
    ...(verses.size >= 1 ? ['first' as const] : []),
    ...(verses.size >= 10 ? ['ten' as const] : []),
    ...(SURAHS_METADATA.some(s => surahs.get(s.number) === s.ayahCount) ? ['surah' as const] : []),
    ...(keys.some(k => k.endsWith(':3')) ? ['independent' as const] : []),
    ...(data.days.length >= 3 ? ['return' as const] : []),
  ];
}
export function readPuzzleJourney(childId: string, date = new Date()): PuzzleJourney {
  const data = empty(date);
  try {
    const raw = JSON.parse(localStorage.getItem(`cahaya_puzzle_journey_${childId}`) || 'null');
    if (raw?.version !== 1) return data;
    for (const [key, at] of Object.entries(raw.completed || {})) {
      const parts = key.split(':').map(Number);
      if (parts.length === 3 && validVerse(parts[0], parts[1], parts[2]) && typeof at === 'string' && Number.isFinite(Date.parse(at))) data.completed[key] = at;
    }
    // First completion timestamps migrate old journals without inventing repeated sessions.
    for (const [key, at] of Object.entries(data.completed)) {
      const day = puzzleDay(new Date(at));
      (data.practice[day] ||= []).push(key);
    }
    for (const [day, keys] of Object.entries(raw.practice || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(keys)) continue;
      const valid = keys.filter((key: unknown) => { if (typeof key !== 'string') return false; const parts = key.split(':').map(Number); return parts.length === 3 && validVerse(parts[0], parts[1], parts[2]); });
      data.practice[day] = [...new Set([...(data.practice[day] || []), ...valid])];
    }
    data.days = [...new Set<string>((Array.isArray(raw.days) ? raw.days : []).filter((d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
    const knownVerses = new Set(Object.keys(data.completed).map(key => key.split(':').slice(0, 2).join(':')));
    if (raw.today?.date === data.today.date && Array.isArray(raw.today.ayahs)) data.today.ayahs = [...new Set<string>(raw.today.ayahs.filter((k: unknown) => typeof k === 'string' && knownVerses.has(k)))];
    for (const badge of earned(data)) if (typeof raw.unlocked?.[badge] === 'string' && Number.isFinite(Date.parse(raw.unlocked[badge]))) data.unlocked[badge] = raw.unlocked[badge];
    if (raw.last && validVerse(raw.last.surah, 1, raw.last.level)) data.last = raw.last;
  } catch { /* Invalid/absent local data starts an empty journey, never fake rewards. */ }
  return data;
}
function addCompletion(data: PuzzleJourney, surah: number, ayah: number, level: PuzzleLevel, date: Date) {
  const key = `${surah}:${ayah}:${level}`;
  data.completed[key] ||= date.toISOString();
  const day = puzzleDay(date);
  const practices = data.practice[day] ||= [];
  if (!practices.includes(key)) practices.push(key);
  if (!data.days.includes(day)) data.days.push(day);
  if (data.today.date === day && !data.today.ayahs.includes(`${surah}:${ayah}`)) data.today.ayahs.push(`${surah}:${ayah}`);
}
export function recordPuzzleCompletion(childId: string, surah: number, ayah: number, level: PuzzleLevel, date = new Date()) {
  const data = readPuzzleJourney(childId, date);
  if (!validVerse(surah, ayah, level)) throw new Error('Invalid Quran puzzle completion');
  addCompletion(data, surah, ayah, level, date);
  data.last = { surah, level };
  const newlyUnlocked = earned(data).filter(id => !data.unlocked[id]);
  newlyUnlocked.forEach(id => { data.unlocked[id] = date.toISOString(); });
  localStorage.setItem(`cahaya_puzzle_journey_${childId}`, JSON.stringify(data));
  return { data, newlyUnlocked };
}
// Historical XP receipts prove past completions; importing them never grants XP again.
export function importPuzzleReceipts(childId: string, receipts: { referenceType?: string; referenceId?: string; createdAt: string }[], date = new Date()): PuzzleJourney {
  const data = readPuzzleJourney(childId, date);
  let changed = false;
  for (const receipt of receipts) {
    if (receipt.referenceType !== 'ayah-puzzle' || !receipt.referenceId?.startsWith(childId + ':')) continue;
    const match = receipt.referenceId.slice(childId.length + 1).match(/^(\d+):(\d+):([123]):\d{4}-\d{1,2}-\d{1,2}$/);
    const at = new Date(receipt.createdAt);
    if (!match || !Number.isFinite(at.getTime())) continue;
    const [surah, ayah, level] = match.slice(1).map(Number);
    if (!validVerse(surah, ayah, level)) continue;
    const day = puzzleDay(at);
    if (!data.completed[`${surah}:${ayah}:${level}`] || !data.days.includes(day) || (data.today.date === day && !data.today.ayahs.includes(`${surah}:${ayah}`))) {
      addCompletion(data, surah, ayah, level as PuzzleLevel, at); changed = true;
    }
  }
  for (const id of earned(data)) if (!data.unlocked[id]) { data.unlocked[id] = date.toISOString(); changed = true; }
  if (changed) localStorage.setItem(`cahaya_puzzle_journey_${childId}`, JSON.stringify(data));
  return data;
}

export function puzzleJourneySummary(data: PuzzleJourney) {
  return { uniqueAyahs: new Set(Object.keys(data.completed).map(k => k.split(':').slice(0, 2).join(':'))).size,
    today: data.today.ayahs.length, badges: Object.keys(data.unlocked).length };
}

/** Concrete next goal, available without taking away free choice or earned badges. */
export function puzzleNextChallenge(data: PuzzleJourney, surah: number, level: PuzzleLevel) {
  const meta = SURAHS_METADATA.find(s => s.number === surah)!;
  const completed = Object.keys(data.completed).filter(k => k.startsWith(`${surah}:`) && k.endsWith(`:${level}`)).length;
  return { completed, total: meta.ayahCount, title: `Jejak ${meta.nameLatin} · L${level}`,
    description: completed >= meta.ayahCount ? level < 3 ? 'Surah tuntas! Coba petunjuk lebih sedikit.' : 'Tiga tingkat terbuka. Jelajahi surah lainnya.' : `${meta.ayahCount - completed} ayat lagi menuju satu surah tuntas.` };
}
