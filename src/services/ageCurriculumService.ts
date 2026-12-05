import { LearningLevel } from '../types';
import type { ImportedCardGameId } from '../data/importedCardGames';

export type CurriculumPhase =
  | 'Fondasi Tartil'
  | 'Penguatan Juz 30 & Tajwid'
  | 'Mutqin, Gharib & Mutasyabihat';

export interface GradeDifficultyConfig {
  optionCount: 3 | 4;
  audioRate: number;
  roundSeconds: number;
  hintEnabled: boolean;
  sansHarakatOption: boolean;
  tajwidBand: 'dasar' | 'menengah' | 'mahir';
  preferredSurahs: number[];
}

export interface AgeCurriculumTier {
  year: number; // 1..9
  age: number; // 7..15
  schoolLabel: string;
  phase: CurriculumPhase;
  focusTitle: string;
  cardFocus: string;
  arenaFocus: string;
  recommendedCardGameId: ImportedCardGameId;
  recommendedArenaGameId: string;
  difficulty: GradeDifficultyConfig;
}

export const AGE_CURRICULUM_TIERS: AgeCurriculumTier[] = [
  {
    year: 1,
    age: 7,
    schoolLabel: 'Kelas 1 SD',
    phase: 'Fondasi Tartil',
    focusTitle: 'Huruf Tunggal & Harakat Dasar',
    cardFocus: 'Kenal Alif–Ya, Fathah, Kasrah, Dhammah dengan suara Qari pelan.',
    arenaFocus: 'Tebak Suara Hijaiyah & Susun Huruf 2–3 huruf sederhana.',
    recommendedCardGameId: 'cards3d_terbang',
    recommendedArenaGameId: 'hijaiyah_sound',
    difficulty: {
      optionCount: 3,
      audioRate: 0.72,
      roundSeconds: 20,
      hintEnabled: true,
      sansHarakatOption: false,
      tajwidBand: 'dasar',
      preferredSurahs: [1, 114, 113, 112, 108],
    },
  },
  {
    year: 2,
    age: 8,
    schoolLabel: 'Kelas 2 SD',
    phase: 'Fondasi Tartil',
    focusTitle: 'Tanwin, Sukun & Syaddah',
    cardFocus: 'Bunyi an-in-un (Tanwin), huruf mati (Sukun), dan tasydid (Syaddah).',
    arenaFocus: 'Susun Huruf 3–4 huruf & Susun Ayat Surah An-Nas s.d. Al-Kautsar.',
    recommendedCardGameId: 'cards3d_tanwin',
    recommendedArenaGameId: 'iqra_letters',
    difficulty: {
      optionCount: 3,
      audioRate: 0.76,
      roundSeconds: 18,
      hintEnabled: true,
      sansHarakatOption: false,
      tajwidBand: 'dasar',
      preferredSurahs: [114, 113, 112, 111, 110, 109, 108, 103],
    },
  },
  {
    year: 3,
    age: 9,
    schoolLabel: 'Kelas 3 SD',
    phase: 'Fondasi Tartil',
    focusTitle: 'Mad Thabi’i & Tajwid Dasar',
    cardFocus: 'Rangkai kata 3–5 huruf di Kota Kalimat & bedakan panjang Mad.',
    arenaFocus: 'Kelas Tajwid dasar (Qalqalah, Alif Lam) & Sambung Ayat pendek.',
    recommendedCardGameId: 'cards3d_kalimat',
    recommendedArenaGameId: 'tajwid_class',
    difficulty: {
      optionCount: 3,
      audioRate: 0.8,
      roundSeconds: 16,
      hintEnabled: true,
      sansHarakatOption: false,
      tajwidBand: 'dasar',
      preferredSurahs: [108, 107, 106, 105, 104, 103, 102, 101],
    },
  },
  {
    year: 4,
    age: 10,
    schoolLabel: 'Kelas 4 SD',
    phase: 'Penguatan Juz 30 & Tajwid',
    focusTitle: 'Hukum Nun Sukun & Tanwin',
    cardFocus: 'Klasifikasi cepat Izhar, Idgham, Iqlab, Ikhfa di Duel & Pabrik Kartu.',
    arenaFocus: 'Lengkapi Kata & Tebak Surah Juz 30 menengah (Al-A’la – Al-Bayyinah).',
    recommendedCardGameId: 'cards3d_duel',
    recommendedArenaGameId: 'missing_word',
    difficulty: {
      optionCount: 4,
      audioRate: 0.84,
      roundSeconds: 14,
      hintEnabled: true,
      sansHarakatOption: false,
      tajwidBand: 'menengah',
      preferredSurahs: [100, 99, 98, 97, 96, 95, 94, 93, 87],
    },
  },
  {
    year: 5,
    age: 11,
    schoolLabel: 'Kelas 5 SD',
    phase: 'Penguatan Juz 30 & Tajwid',
    focusTitle: 'Mad Far’i & Ketuntasan Juz 30',
    cardFocus: 'Tangkap kartu Mad Wajib/Jaiz sesuai panjang ketukan di Hujan & Lintasan.',
    arenaFocus: 'Dengar Ayat Juz 30 & Cocokkan 100 Kosakata Qur’ani populer.',
    recommendedCardGameId: 'cards3d_hujan',
    recommendedArenaGameId: 'arabic_matching',
    difficulty: {
      optionCount: 4,
      audioRate: 0.88,
      roundSeconds: 12,
      hintEnabled: false,
      sansHarakatOption: false,
      tajwidBand: 'menengah',
      preferredSurahs: [93, 92, 91, 90, 89, 88, 87, 86, 85, 78],
    },
  },
  {
    year: 6,
    age: 12,
    schoolLabel: 'Kelas 6 SD',
    phase: 'Penguatan Juz 30 & Tajwid',
    focusTitle: 'Waqaf, Makhraj & Transisi Juz 29',
    cardFocus: 'Pasangkan tanda Waqaf & uji ketepatan makhraj berdekatan.',
    arenaFocus: 'Susun Ayat & Duel Santri mode cepat Juz 30 penuh + awal Juz 29.',
    recommendedCardGameId: 'cards3d_lembah',
    recommendedArenaGameId: 'continue_ayah',
    difficulty: {
      optionCount: 4,
      audioRate: 0.9,
      roundSeconds: 12,
      hintEnabled: false,
      sansHarakatOption: false,
      tajwidBand: 'menengah',
      preferredSurahs: [78, 79, 80, 81, 82, 83, 84, 67],
    },
  },
  {
    year: 7,
    age: 13,
    schoolLabel: 'Kelas 1 SMP',
    phase: 'Mutqin, Gharib & Mutasyabihat',
    focusTitle: 'Bacaan Gharib & Surah Pilihan',
    cardFocus: 'Latih ketelitian bacaan Gharib (Saktah, Imalah, Isymam, Tashil).',
    arenaFocus: 'Kelas Tajwid mahir (Sifatul Huruf & Gharib) + Fi’il Qur’ani.',
    recommendedCardGameId: 'cards3d_pabrik',
    recommendedArenaGameId: 'tajwid_class',
    difficulty: {
      optionCount: 4,
      audioRate: 0.94,
      roundSeconds: 10,
      hintEnabled: false,
      sansHarakatOption: false,
      tajwidBand: 'mahir',
      preferredSurahs: [67, 78, 87, 89, 90, 96, 98],
    },
  },
  {
    year: 8,
    age: 14,
    schoolLabel: 'Kelas 2 SMP',
    phase: 'Mutqin, Gharib & Mutasyabihat',
    focusTitle: 'Ayat Mutasyabihat & Asbabun Nuzul',
    cardFocus: 'Pilah ujung ayat mirip antar surah dengan tempo tinggi.',
    arenaFocus: 'Sambung Ayat & Tebak Surah berbasis konteks Asbabun Nuzul.',
    recommendedCardGameId: 'cards3d_kembar',
    recommendedArenaGameId: 'guess_surah',
    difficulty: {
      optionCount: 4,
      audioRate: 0.96,
      roundSeconds: 10,
      hintEnabled: false,
      sansHarakatOption: true,
      tajwidBand: 'mahir',
      preferredSurahs: [67, 78, 80, 83, 85, 88, 91, 92],
    },
  },
  {
    year: 9,
    age: 15,
    schoolLabel: 'Kelas 3 SMP',
    phase: 'Mutqin, Gharib & Mutasyabihat',
    focusTitle: 'Murojaah Lintas Juz & Rasm Utsmani',
    cardFocus: 'Susun kata & kalimat Arab minim harakat bantu (Rasm Utsmani).',
    arenaFocus: 'Tantangan Hafiz: Susun Ayat, Dengar Ayat & Duel Santri lintas juz.',
    recommendedCardGameId: 'cards3d_kalimat',
    recommendedArenaGameId: 'arrange_ayah',
    difficulty: {
      optionCount: 4,
      audioRate: 1.0,
      roundSeconds: 9,
      hintEnabled: false,
      sansHarakatOption: true,
      tajwidBand: 'mahir',
      preferredSurahs: [67, 78, 79, 80, 83, 87, 89, 93, 96, 98],
    },
  },
];

const YEAR_STORAGE_PREFIX = 'cahaya:curriculum_year:';
export const CURRICULUM_YEAR_EVENT = 'cahaya:curriculum-year-updated';

export function clampGradeYear(year: number): number {
  if (!Number.isFinite(year)) return 1;
  return Math.max(1, Math.min(9, Math.round(year)));
}

export function getDefaultGradeYear(age?: number, learningLevel?: LearningLevel): number {
  if (typeof age === 'number' && Number.isFinite(age) && age >= 5 && age <= 18) {
    return clampGradeYear(age - 6);
  }
  if (learningLevel === 'mahir') return 7;
  if (learningLevel === 'menengah') return 4;
  return 1;
}

export function getStoredGradeYear(
  childId?: string,
  age?: number,
  learningLevel?: LearningLevel,
  store: Pick<Storage, 'getItem'> | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined
): number {
  if (childId && store) {
    try {
      const raw = store.getItem(YEAR_STORAGE_PREFIX + encodeURIComponent(childId));
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 9) {
          return Math.round(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return getDefaultGradeYear(age, learningLevel);
}

export function setStoredGradeYear(childId: string, year: number): number {
  const clamped = clampGradeYear(year);
  try {
    localStorage.setItem(YEAR_STORAGE_PREFIX + encodeURIComponent(childId || 'guest'), String(clamped));
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CURRICULUM_YEAR_EVENT, { detail: { childId, year: clamped } }));
  }
  return clamped;
}

export function getAgeTierConfig(year: number): AgeCurriculumTier {
  const idx = clampGradeYear(year) - 1;
  return AGE_CURRICULUM_TIERS[idx] || AGE_CURRICULUM_TIERS[0];
}
