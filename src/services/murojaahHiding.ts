/**
 * Seeded deterministic word-hiding algorithm for Murojaah progressive recall.
 * Prevents gaps from re-randomizing or flickering on re-renders.
 */

function simpleHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return Math.abs(hash);
}

// Pseudo-random generator with seed
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type RecallMode = '100%' | '90%' | '80%' | '70%' | '50%' | '30%' | '0%';

export interface LeitnerBoxConfig {
  box: number;
  intervalDays: number;
  visiblePercent: number;
  title: string;
  badge: string;
  color: string;
  accentBg: string;
  description: string;
  summary: string;
}

export const LEITNER_BOXES: Record<number, LeitnerBoxConfig> = {
  1: {
    box: 1,
    intervalDays: 1,
    visiblePercent: 70,
    title: 'Box 1: Tahap Awal',
    badge: '🌱 Box 1 (1 Hari)',
    color: '#3B82F6', // Blue
    accentBg: '#EFF6FF',
    description: 'Interval 1 hari. Teks tampil 70% sebagai bantuan awal.',
    summary: 'Ulangi besok · 70% teks tampak',
  },
  2: {
    box: 2,
    intervalDays: 2,
    visiblePercent: 50,
    title: 'Box 2: Mulai Lancar',
    badge: '🌿 Box 2 (2 Hari)',
    color: '#10B981', // Emerald
    accentBg: '#ECFDF5',
    description: 'Interval 2 hari. Teks tampil 50% (separuh disamarkan).',
    summary: 'Ulangi 2 hari lagi · 50% teks tampak',
  },
  3: {
    box: 3,
    intervalDays: 4,
    visiblePercent: 30,
    title: 'Box 3: Penguatan',
    badge: '🌾 Box 3 (4 Hari)',
    color: '#F59E0B', // Amber
    accentBg: '#FFFBEB',
    description: 'Interval 4 hari. Teks tampil 30% (hanya kata kunci pembuka).',
    summary: 'Ulangi 4 hari lagi · 30% teks tampak',
  },
  4: {
    box: 4,
    intervalDays: 7,
    visiblePercent: 15,
    title: 'Box 4: Ingatan Kuat',
    badge: '🌳 Box 4 (7 Hari)',
    color: '#8B5CF6', // Purple
    accentBg: '#F5F3FF',
    description: 'Interval 7 hari. Teks tampil 15% (hanya huruf/kata awal).',
    summary: 'Ulangi 7 hari lagi · 15% kata kunci',
  },
  5: {
    box: 5,
    intervalDays: 15,
    visiblePercent: 0,
    title: 'Box 5: Mutqin Mandiri',
    badge: '👑 Box 5 Mutqin (15 Hari)',
    color: '#EC4899', // Pink / Gold
    accentBg: '#FDF2F8',
    description: 'Interval 15 hari. Teks tampil 0% (uji ingatan mandiri murni).',
    summary: 'Ulangi 15 hari lagi · 0% teks (Hafalan Mutqin)',
  },
};

/**
 * Returns the automatic text visibility percentage as a function of the Leitner box:
 * f(box) = box 1: 70%, box 2: 50%, box 3: 30%, box 4: 15%, box 5: 0%
 */
export function getBoxVisiblePercent(box: number = 1): number {
  const safeBox = Math.max(1, Math.min(5, Math.round(box || 1)));
  return LEITNER_BOXES[safeBox]?.visiblePercent ?? 70;
}

/**
 * Calculates next Leitner review date and box:
 * Correct recall -> Box increases (1 -> 2 -> 3 -> 4 -> 5)
 * Incorrect recall -> Box decreases (e.g. 3 -> 2, 2 -> 1)
 */
export function calculateLeitnerNextReview(currentBox: number = 1, isSuccess: boolean) {
  const safeCurrent = Math.max(1, Math.min(5, Math.round(currentBox || 1)));
  const newBox = isSuccess ? Math.min(5, safeCurrent + 1) : Math.max(1, safeCurrent - 1);
  const config = LEITNER_BOXES[newBox];
  const now = new Date();
  const nextDate = new Date(now.getTime() + config.intervalDays * 24 * 60 * 60 * 1000);

  return {
    previousBox: safeCurrent,
    newBox,
    intervalDays: config.intervalDays,
    nextReviewAt: nextDate.toISOString(),
  };
}

/**
 * Checks if a block is currently due for review
 */
export function isBlockDueForReview(nextReviewAt?: string, state?: string): boolean {
  if (state === 'NOT_STARTED') return false;
  if (state === 'REVIEW_REQUIRED') return true;
  if (!nextReviewAt) return true; // Newly learned or never reviewed is due
  const dueTime = new Date(nextReviewAt).getTime();
  return Date.now() >= dueTime;
}

export const RECALL_MODES: { label: string; mode: RecallMode; visiblePercent: number }[] = [
  { label: 'Lengkap', mode: '100%', visiblePercent: 100 },
  { label: '90%', mode: '90%', visiblePercent: 90 },
  { label: '80%', mode: '80%', visiblePercent: 80 },
  { label: '70%', mode: '70%', visiblePercent: 70 },
  { label: '50%', mode: '50%', visiblePercent: 50 },
  { label: '30%', mode: '30%', visiblePercent: 30 },
  { label: '0%', mode: '0%', visiblePercent: 0 },
];

/**
 * Computes deterministic hidden word indices.
 * @param attemptSeed Unique key e.g. `${childId}-${surahNumber}-${ayahNumber}-${mode}`
 * @param totalWords Number of words in the ayah
 * @param visiblePercent Target visible percentage (0 to 100)
 */
export function getDeterministicHiddenIndices(
  attemptSeed: string,
  totalWords: number,
  visiblePercent: number
): Set<number> {
  if (visiblePercent >= 100 || totalWords <= 0) {
    return new Set<number>();
  }
  if (visiblePercent <= 0) {
    const all = new Set<number>();
    for (let i = 0; i < totalWords; i++) all.add(i);
    return all;
  }

  const hideCount = Math.max(1, Math.round(totalWords * (1 - visiblePercent / 100)));
  const rand = mulberry32(simpleHash(attemptSeed));

  // Shuffled indices using Fisher-Yates with seeded PRNG
  const indices = Array.from({ length: totalWords }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  // Take the first hideCount indices to hide
  const hidden = new Set<number>(indices.slice(0, hideCount));
  return hidden;
}
