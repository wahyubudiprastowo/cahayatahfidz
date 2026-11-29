import type { PuzzleLevel } from './ayahPuzzle';

export interface PuzzleBookmark { surah: number; level: PuzzleLevel; ayah: number; placed: number[]; words: string[]; random: boolean }
const key = (childId: string) => 'cahaya_puzzle_bookmark_' + childId;
export function readPuzzleBookmark(childId: string): PuzzleBookmark | null {
  try {
    const data = JSON.parse(localStorage.getItem(key(childId)) || 'null');
    if (!data || !Number.isInteger(data.surah) || data.surah < 1 || data.surah > 114 || ![1, 2, 3].includes(data.level)
      || !Number.isInteger(data.ayah) || data.ayah < 1 || !Array.isArray(data.placed) || !Array.isArray(data.words)
      || data.words.length > 500 || !data.words.every((word: unknown) => typeof word === 'string')) return null;
    if (!validPuzzlePrefix(data.placed, data.words)) return null;
    return data;
  } catch { return null; }
}
export function validPuzzlePrefix(placed: number[], words: string[]): boolean {
  return placed.length > 0 && placed.length < words.length && new Set(placed).size === placed.length
    && placed.every((id, index) => Number.isInteger(id) && id >= 0 && id < words.length && words[id] === words[index]);
}
export function savePuzzleBookmark(childId: string, data: PuzzleBookmark): boolean {
  try {
    if (validPuzzlePrefix(data.placed, data.words)) localStorage.setItem(key(childId), JSON.stringify(data));
    else localStorage.removeItem(key(childId));
    return true;
  } catch { return false; }
}
export function clearPuzzleBookmark(childId: string): void { try { localStorage.removeItem(key(childId)); } catch {} }
