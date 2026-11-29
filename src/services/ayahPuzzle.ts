export type PuzzleLevel = 1 | 2 | 3;

export const PUZZLE_HEARTS = 5;
export const RECOVERY_TARGET = 3;
export const RECOVERY_HEARTS = 2;

export function readPuzzleHearts(childId: string): number {
  try {
    const value = localStorage.getItem(`cahaya_puzzle_hearts_${childId}`);
    if (value === null) return PUZZLE_HEARTS;
    const hearts = Number(value);
    return Number.isInteger(hearts) && hearts >= 0 && hearts <= PUZZLE_HEARTS ? hearts : PUZZLE_HEARTS;
  } catch { return PUZZLE_HEARTS; }
}

export function savePuzzleHearts(childId: string, hearts: number): number {
  const bounded = Math.max(0, Math.min(PUZZLE_HEARTS, hearts));
  localStorage.setItem(`cahaya_puzzle_hearts_${childId}`, String(bounded));
  return bounded;
}

// Practice pagination, not a claim about printed Mushaf page numbers.
export function practicePages<T extends { ayahNumber: number }>(verses: readonly T[], wordCount: (verse: T) => number): T[][] {
  const pages: T[][] = [];
  let size = 0;
  for (const verse of [...verses].sort((a, b) => a.ayahNumber - b.ayahNumber)) {
    if (!pages.length || (size >= 80 || pages[pages.length - 1].length >= 25)) { pages.push([]); size = 0; }
    pages[pages.length - 1].push(verse);
    size += wordCount(verse);
  }
  return pages;
}

export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function hasWordHint(level: PuzzleLevel, index: number): boolean {
  return level === 1 || (level === 2 && index % 3 === 0);
}

// Token IDs preserve repeated words. Always include the next required word.
export function wordChoices(words: readonly string[], placed: readonly number[]): number[] {
  const remaining = words.map((_, i) => i).filter(i => !placed.includes(i));
  const target = remaining.find(i => words[i] === words[placed.length]);
  if (target === undefined) return [];
  const seen = new Set([words[target]]);
  const distractors = shuffle(remaining.filter(i => i !== target)).filter(i => {
    if (seen.has(words[i])) return false;
    seen.add(words[i]);
    return true;
  }).slice(0, 3);
  return shuffle([target, ...distractors]);
}

export function puzzleRewardId(childId: string, surah: number, ayah: number, level: PuzzleLevel, date = new Date()): string {
  const day = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  return `${childId}:${surah}:${ayah}:${level}:${day}`;
}
