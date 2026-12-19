import { LearningNode, LearningNodeKind, TajwidTopic } from '../types';
import { DuelQuestion, DUEL_QUESTIONS_CATALOG } from '../data/duelQuestionsData';
import { StorageService } from './storageService';
import { ALL_LEARNING_NODES_LIST, ALL_LEARNING_NODES_MAP } from '../data/learningGraphData';
import { TAJWID_CURRICULUM } from '../data/tajwidData';
import { QURAN_VOCABULARY_LIST } from '../data/vocabularyData';
import { SURAHS_METADATA } from '../data/surahsMetadata';
import { VERIFIED_QURAN_DATA } from '../data/quranData';
import { getDeterministicHiddenIndices } from './murojaahHiding';
import { IQRA_1_PAGES } from '../data/iqraBook1Data';
import { IQRA_2_PAGES } from '../data/iqraBook2Data';
import { MEMORIZATION_BLOCKS } from '../data/blocksData';
import { AdaptiveEloService } from './adaptiveEloService';
import { getAgeTierConfig, getStoredGradeYear } from './ageCurriculumService';
import { localDateKey } from './localDate';

// -------------------------------------------------------------
// QUESTION INTERFACES FOR ALL 8 GAMES
// -------------------------------------------------------------

export interface ContinueAyahQuestion {
  id: string;
  nodeId: string;
  surah: string;
  surahNumber: number;
  ayahNumber: number;
  firstPart: string;
  options: string[];
  correctIndex: number;
  fullArabic: string;
  audioInfo: { surah: number; ayah: number };
  meaning: string;
  sourceLabel: string;
}

export interface ArrangeAyahQuestion {
  id: string;
  nodeId: string;
  surah: string;
  surahNumber: number;
  ayahNumber: number;
  correctWords: string[];
  scrambledWords: string[];
  fullArabic: string;
  audioInfo: { surah: number; ayah: number };
  meaning: string;
  sourceLabel: string;
}

export interface MissingWordQuestion {
  id: string;
  nodeId: string;
  surah: string;
  surahNumber: number;
  ayahNumber: number;
  prompt: string;
  missingWord: string;
  options: string[];
  correctIndex: number;
  fullArabic: string;
  audioInfo: { surah: number; ayah: number };
  hint: string;
  sourceLabel: string;
}

export interface MatchingPair {
  id: number;
  arabic: string;
  meaning: string;
  translit?: string;
  nodeId?: string;
}

export interface MatchingRound {
  title: string;
  nodeId: string;
  sourceLabel: string;
  pairs: MatchingPair[];
}

export interface HijaiyahSoundOption {
  letter: string;
  name: string;
  correct: boolean;
}

export interface HijaiyahSoundQuestion {
  letter: string;
  letterName: string;
  makhrajHint: string;
  soundPrompt: string;
  options: HijaiyahSoundOption[];
  nodeId: string;
  sourceLabel: string;
}

export interface AudioGuessOption {
  arabic: string;
  latin: string;
  isCorrect: boolean;
}

export interface AudioGuessAyahQuestion {
  surahName: string;
  audioInfo: { surah: number; ayah: number };
  promptText: string;
  options: AudioGuessOption[];
  meaning: string;
  nodeId: string;
  sourceLabel: string;
}

export interface HarakatVoiceItem {
  surahName: string;
  fullArabic: string;
  transliteration: string;
  meaning: string;
  audioInfo: { surah: number; ayah: number };
  keyRules: string[];
  nodeId: string;
  sourceLabel: string;
}

export interface TajwidBucketOption {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface TajwidBasketQuestion {
  arabicText: string;
  question: string;
  buckets: TajwidBucketOption[];
  explanation: string;
  nodeId: string;
  sourceLabel: string;
}

export interface DetectiveSurahQuestion {
  clue1: string;
  clue2: string;
  clue3: string;
  options: string[];
  correctIndex: number;
  surahName: string;
  audioInfo: { surah: number; ayah: number };
  nodeId: string;
  sourceLabel: string;
}

// -------------------------------------------------------------
// QUESTION FACTORY (Urutan 4)
// Central engine generating unlimited questions calibrated per child
// -------------------------------------------------------------
export class QuestionFactory {
  /**
   * Helper: Get active hafalan surah numbers for a child.
   * If child has no active blocks, falls back to starter Juz 30 surahs.
   */
  static getActiveHafalanSurahs(childId?: string): { surahNumbers: number[]; isCustomHafalan: boolean } {
    const blocks = childId ? StorageService.getBlockProgress(childId) : [];
    const activeFromBlocks = Array.from(new Set(blocks.map((b) => b.surahNumber))).filter(
      (sNum) => VERIFIED_QURAN_DATA[sNum] && VERIFIED_QURAN_DATA[sNum].length > 0
    );

    if (activeFromBlocks.length > 0) {
      return { surahNumbers: activeFromBlocks, isCustomHafalan: true };
    }

    // Check learning graph
    const graph = StorageService.getLearningGraph(childId);
    const graphActiveSurahs: number[] = [];
    Object.values(graph.nodes).forEach((n) => {
      if (n.kind === 'hafalan_block' && n.surah) {
        const state = graph.userProgress[n.nodeId];
        if (state && (state.mastery > 0 || state.status === 'in_progress' || state.status === 'mastered')) {
          if (!graphActiveSurahs.includes(n.surah)) {
            graphActiveSurahs.push(n.surah);
          }
        }
      }
    });

    if (graphActiveSurahs.length > 0) {
      return { surahNumbers: graphActiveSurahs, isCustomHafalan: true };
    }

    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(childId, child?.age, child?.learningLevel));

    // Default starter surahs calibrated by 9-year age tier (7-15 tahun)
    return {
      surahNumbers: tierConfig.difficulty.preferredSurahs,
      isCustomHafalan: false,
    };
  }

  // -----------------------------------------------------------
  // 1. GAME: SAMBUNG AYAT (continue_ayah)
  // -----------------------------------------------------------
  static generateContinueAyahQuestions(childId?: string, count: number = 8): ContinueAyahQuestion[] {
    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(childId, child?.age, child?.learningLevel));
    const { surahNumbers, isCustomHafalan } = this.getActiveHafalanSurahs(childId);
    // Deep pool across active surahs + age-calibrated preferred surahs + Juz 30
    const allSurahs = Array.from(new Set([
      ...surahNumbers,
      ...tierConfig.difficulty.preferredSurahs,
      1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100, 99, 98, 97, 96, 95, 94, 93
    ]));

    const distractorEndingsPool: string[] = [
      'الصَّمَدُ ۚ', 'الْفَلَقِ ۙ', 'الرَّحِيْمِ ۙ', 'الْمُسْتَقِيْمَ ۙ',
      'الدِّيْنِ ۗ', 'نَسْتَعِيْنُ ۗ', 'الْخَنَّاسِ ۙ', 'الْعَالَمِيْنَ ۙ',
      'الْكَوْثَرَ ۗ', 'الْاَبْتَرَ ۗ', 'لَفِيْ خُسْرٍ ۙ', 'الْكٰفِرُوْنَ ۙ',
      'بِالدِّيْنِ ۗ', 'مَا خَلَقَ ۙ', 'اَحَدٌ ۚ', 'الصَّلٰوةِ ۗ',
      'مِنْ عَلَقٍ ۚ', 'الْاَكْرَمُ ۙ', 'خَيْرُ الْبَرِيَّةِ ۗ', 'حَتّٰى مَطْلَعِ الْفَجْرِ ࣖ',
    ];

    const bank: ContinueAyahQuestion[] = [];

    for (const sNum of allSurahs) {
      const ayahs = VERIFIED_QURAN_DATA[sNum];
      if (!ayahs || ayahs.length === 0) continue;
      const meta = SURAHS_METADATA.find((m) => m.number === sNum);
      const surahName = meta?.nameLatin || `Surah ${sNum}`;

      for (const ayah of ayahs) {
        const words = (ayah.arabicText || '').split(/\s+/).filter(Boolean);
        if (words.length < 2) continue;

        const splitIdx = Math.max(1, Math.min(words.length - 1, Math.ceil(words.length * 0.55)));
        const firstPart = words.slice(0, splitIdx).join(' ');
        const correctEnding = words.slice(splitIdx).join(' ');

        const otherDistractors = distractorEndingsPool
          .filter((d) => d.trim() !== correctEnding.trim())
          .sort(() => Math.random() - 0.5)
          .slice(0, Math.max(2, tierConfig.difficulty.optionCount - 1));

        const options = [correctEnding, ...otherDistractors];

        const sourceLabel = isCustomHafalan && surahNumbers.includes(sNum)
          ? `Dari: ${surahName} · blok hafalanmu`
          : `Dari: ${surahName} · Surah Pilihan`;

        bank.push({
          id: `cont-${sNum}-${ayah.ayahNumber}`,
          nodeId: `hafalan-block-surah-${sNum}-1`,
          surah: surahName,
          surahNumber: sNum,
          ayahNumber: ayah.ayahNumber,
          firstPart,
          options,
          correctIndex: 0,
          fullArabic: ayah.arabicText,
          audioInfo: { surah: sNum, ayah: ayah.ayahNumber },
          meaning: ayah.translationId,
          sourceLabel,
        });
      }
    }

    // Daily seed rotation & adaptive Elo selection
    const seed = AdaptiveEloService.getDailySeed(childId);
    const rotated = AdaptiveEloService.seededShuffle(bank, seed);
    const childElo = AdaptiveEloService.getChildElo(childId || 'default').rating;
    const selected = AdaptiveEloService.selectAdaptiveItems(rotated, childElo, count);

    // Shuffle options dynamically to kill index-0 bias
    const baseQuestions = selected.map((q) => AdaptiveEloService.shuffleOptions(q));

    if (tierConfig.difficulty.tajwidBand === 'mahir') {
      const mutasyabihatBank: ContinueAyahQuestion[] = [
        {
          id: 'mut-kafirun-3-5',
          nodeId: 'hafalan-block-surah-109-1',
          surah: 'Al-Kafirun (Mutasyabihat)',
          surahNumber: 109,
          ayahNumber: 4,
          firstPart: 'وَلَآ اَنَا۠ عَابِدٌ',
          options: ['مَّا عَبَدْتُّمْ ۙ', 'مَّا تَعْبُدُوْنَ ۙ', 'مَآ اَعْبُدُ ۚ', 'وَلَآ اَنْتُمْ عٰبِدُوْنَ'],
          correctIndex: 0,
          fullArabic: 'وَلَآ اَنَا۠ عَابِدٌ مَّا عَبَدْتُّمْ ۙ',
          audioInfo: { surah: 109, ayah: 4 },
          meaning: 'Dan aku tidak pernah menjadi penyembah apa yang kamu sembah.',
          sourceLabel: 'Dari: Mutasyabihat · Usia 13–15 th',
        },
        {
          id: 'mut-baqarah-aliimran',
          nodeId: 'hafalan-block-surah-78-1',
          surah: 'Al-Baqarah vs Ali Imran (Mutasyabihat)',
          surahNumber: 2,
          ayahNumber: 255,
          firstPart: 'اَللّٰهُ لَآ اِلٰهَ اِلَّا هُوَ',
          options: ['الْحَيُّ الْقَيُّوْمُ ەۚ', 'الْعَزِيْزُ الْحَكِيْمُ', 'السَّمِيْعُ الْعَلِيْمُ', 'غَفُوْرٌ رَّحِيْمٌ'],
          correctIndex: 0,
          fullArabic: 'اَللّٰهُ لَآ اِلٰهَ اِلَّا هُوَ الْحَيُّ الْقَيُّوْمُ ەۚ',
          audioInfo: { surah: 2, ayah: 255 },
          meaning: 'Allah, tidak ada tuhan selain Dia. Yang Mahahidup, Yang terus menerus mengurus makhluk-Nya.',
          sourceLabel: 'Dari: Mutasyabihat · Usia 13–15 th',
        },
      ].map((q) => AdaptiveEloService.shuffleOptions(q));

      return [...mutasyabihatBank, ...baseQuestions].slice(0, count);
    }

    return baseQuestions;
  }

  // -----------------------------------------------------------
  // 2. GAME: SUSUN AYAT (arrange_ayah)
  // -----------------------------------------------------------
  static generateArrangeAyahItems(childId?: string, count: number = 6): ArrangeAyahQuestion[] {
    const { surahNumbers, isCustomHafalan } = this.getActiveHafalanSurahs(childId);
    const allSurahs = Array.from(new Set([
      ...surahNumbers,
      1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100, 99, 98, 97, 96, 95, 94, 93
    ]));

    const bank: ArrangeAyahQuestion[] = [];

    for (const sNum of allSurahs) {
      const ayahs = VERIFIED_QURAN_DATA[sNum];
      if (!ayahs || ayahs.length === 0) continue;
      const meta = SURAHS_METADATA.find((m) => m.number === sNum);
      const surahName = meta?.nameLatin || `Surah ${sNum}`;

      for (const ayah of ayahs) {
        const words = (ayah.arabicText || '').split(/\s+/).filter(Boolean);
        // Best fit for puzzle is 2 to 7 words
        if (words.length < 2 || words.length > 7) continue;

        const correctWords = [...words];
        let scrambledWords = [...words].sort(() => Math.random() - 0.5);
        if (words.length > 2 && scrambledWords.join(' ') === correctWords.join(' ')) {
          scrambledWords.reverse();
        }

        const sourceLabel = isCustomHafalan && surahNumbers.includes(sNum)
          ? `Dari: ${surahName} · blok hafalanmu`
          : `Dari: ${surahName} · Surah Pilihan`;

        bank.push({
          id: `arr-${sNum}-${ayah.ayahNumber}`,
          nodeId: `hafalan-block-surah-${sNum}-1`,
          surah: `${surahName} Ayat ${ayah.ayahNumber}`,
          surahNumber: sNum,
          ayahNumber: ayah.ayahNumber,
          correctWords,
          scrambledWords,
          fullArabic: ayah.arabicText,
          audioInfo: { surah: sNum, ayah: ayah.ayahNumber },
          meaning: ayah.translationId,
          sourceLabel,
        });
      }
    }

    const seed = AdaptiveEloService.getDailySeed(childId);
    const rotated = AdaptiveEloService.seededShuffle(bank, seed);
    const childElo = AdaptiveEloService.getChildElo(childId || 'default').rating;
    return AdaptiveEloService.selectAdaptiveItems(rotated, childElo, count);
  }

  // -----------------------------------------------------------
  // 3. GAME: KATA HILANG (missing_word - Otomatis Blok Jatuh Tempo Spaced Repetition)
  // -----------------------------------------------------------
  static generateMissingWordQuestions(childId?: string, count: number = 6): MissingWordQuestion[] {
    const targetChildId = childId || StorageService.getActiveChildId();
    const child = targetChildId ? StorageService.getChildren().find((c) => c.id === targetChildId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(targetChildId, child?.age, child?.learningLevel));
    const distractorCount = Math.max(2, tierConfig.difficulty.optionCount - 1);
    const dueBlocks = targetChildId ? StorageService.getDueBlocksForChild(targetChildId) : [];
    const dueQuestions: MissingWordQuestion[] = [];
    const fillerBank: MissingWordQuestion[] = [];

    // Distractor pool
    const distractorWordsPool = [
      'الصَّمَدُ ۚ', 'الْبَيْتِ ۙ', 'الرَّحِيْمِ ۙ', 'خَلَقَ ۙ',
      'الْيَتِيْمَ ۙ', 'النَّاسِ ۙ', 'الْاَحَدُ ۚ', 'الْبَلَدِ ۙ',
      'الْعَلِيْمُ ۚ', 'الْفَلَقِ ۙ', 'الْكَوْثَرَ ۗ', 'الْمِسْكِيْنَ ۙ',
      'الْخَنَّاسِ ۙ', 'الْغَفُوْرُ ۚ', 'مِنْ عَلَقٍ ۚ', 'الْاَبْتَرَ ۗ',
    ];

    // 1. FIRST PRIORITY: Extract questions from blocks due for Spaced Repetition today
    if (dueBlocks.length > 0) {
      for (const dueBlock of dueBlocks) {
        const sNum = dueBlock.surahNumber;
        const ayahs = VERIFIED_QURAN_DATA[sNum];
        if (!ayahs || ayahs.length === 0) continue;

        const surahBlocks = MEMORIZATION_BLOCKS[sNum] || [];
        const blockDef = surahBlocks.find((b) => b.blockNumber === dueBlock.blockNumber);
        const startAyah = blockDef?.startAyah || 1;
        const endAyah = blockDef?.endAyah || ayahs.length;

        const meta = SURAHS_METADATA.find((m) => m.number === sNum);
        const surahName = meta?.nameLatin || `Surah ${sNum}`;
        const boxNumber = dueBlock.box || 1;

        const blockAyahs = ayahs.filter(
          (a) => a.ayahNumber >= startAyah && a.ayahNumber <= endAyah
        );

        for (const ayah of blockAyahs) {
          const words = (ayah.arabicText || '').split(/\s+/).filter(Boolean);
          if (words.length < 2) continue;

          const seed = `${targetChildId || 'guest'}-${sNum}-${ayah.ayahNumber}-due-mw`;
          const hiddenIndices = getDeterministicHiddenIndices(seed, words.length, 75);
          const hideIdx = Array.from(hiddenIndices)[0] ?? Math.floor(words.length / 2);

          const missingWord = words[hideIdx];
          const promptWords = words.map((w, idx) => (idx === hideIdx ? '[ ... ]' : w));
          const prompt = promptWords.join(' ');

          const distractors = distractorWordsPool
            .filter((w) => w.trim() !== missingWord.trim())
            .sort(() => Math.random() - 0.5)
            .slice(0, distractorCount);

          const options = [missingWord, ...distractors];

          dueQuestions.push({
            id: `mw-due-${sNum}-${ayah.ayahNumber}`,
            nodeId: `hafalan-block-${sNum}-${dueBlock.blockNumber}`,
            surah: `${surahName} Ayat ${ayah.ayahNumber}`,
            surahNumber: sNum,
            ayahNumber: ayah.ayahNumber,
            prompt,
            missingWord,
            options,
            correctIndex: 0,
            fullArabic: ayah.arabicText,
            audioInfo: { surah: sNum, ayah: ayah.ayahNumber },
            hint: `Artinya: ${ayah.translationId}`,
            sourceLabel: `Muroja'ah Jatuh Tempo · Box ${boxNumber} · ${surahName} (${blockDef?.name || `Ayat ${startAyah}-${endAyah}`})`,
          });
        }
      }
    }

    // 2. Build deep bank across short Juz 30 surahs (>= 50 questions)
    const allSurahs = [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100, 99, 98, 97, 96, 95, 94, 93];

    for (const sNum of allSurahs) {
      const ayahs = VERIFIED_QURAN_DATA[sNum];
      if (!ayahs || ayahs.length === 0) continue;
      const meta = SURAHS_METADATA.find((m) => m.number === sNum);
      const surahName = meta?.nameLatin || `Surah ${sNum}`;

      for (const ayah of ayahs) {
        if (dueQuestions.some((q) => q.surahNumber === sNum && q.ayahNumber === ayah.ayahNumber)) continue;

        const words = (ayah.arabicText || '').split(/\s+/).filter(Boolean);
        if (words.length < 2) continue;

        const seed = `${targetChildId || 'guest'}-${sNum}-${ayah.ayahNumber}-mw`;
        const hiddenIndices = getDeterministicHiddenIndices(seed, words.length, 75);
        const hideIdx = Array.from(hiddenIndices)[0] ?? Math.floor(words.length / 2);

        const missingWord = words[hideIdx];
        const promptWords = words.map((w, idx) => (idx === hideIdx ? '[ ... ]' : w));
        const prompt = promptWords.join(' ');

        const distractors = distractorWordsPool
          .filter((w) => w.trim() !== missingWord.trim())
          .sort(() => Math.random() - 0.5)
          .slice(0, 3);

        const options = [missingWord, ...distractors];

        fillerBank.push({
          id: `mw-${sNum}-${ayah.ayahNumber}`,
          nodeId: `hafalan-block-surah-${sNum}-1`,
          surah: `${surahName} Ayat ${ayah.ayahNumber}`,
          surahNumber: sNum,
          ayahNumber: ayah.ayahNumber,
          prompt,
          missingWord,
          options,
          correctIndex: 0,
          fullArabic: ayah.arabicText,
          audioInfo: { surah: sNum, ayah: ayah.ayahNumber },
          hint: `Artinya: ${ayah.translationId}`,
          sourceLabel: `Dari: ${surahName} · Spaced Repetition (SR)`,
        });
      }
    }

    const dailySeed = AdaptiveEloService.getDailySeed(targetChildId);
    const rotatedFiller = AdaptiveEloService.seededShuffle(fillerBank, dailySeed);
    // Combine due questions first, then rotated fillers
    const combined = [...dueQuestions, ...rotatedFiller];
    const childElo = AdaptiveEloService.getChildElo(targetChildId || 'default').rating;
    const selected = AdaptiveEloService.selectAdaptiveItems(combined, childElo, count);

    return selected.map((q) => AdaptiveEloService.shuffleOptions(q));
  }

  // -----------------------------------------------------------
  // 4. GAME: COCOKKAN KATA & ARTI (arabic_matching)
  // -----------------------------------------------------------
  static generateArabicMatchingRounds(childId?: string): MatchingRound[] {
    const rounds: MatchingRound[] = [];
    const dailySeed = AdaptiveEloService.getDailySeed(childId);
    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(childId, child?.age, child?.learningLevel));
    const pairCount = tierConfig.difficulty.optionCount;

    // Deep rotation from QURAN_VOCABULARY_LIST (424 items), calibrated by age band
    const bandVocab =
      tierConfig.difficulty.tajwidBand === 'dasar'
        ? QURAN_VOCABULARY_LIST.filter((v) => v.arabic.length <= 7)
        : tierConfig.difficulty.tajwidBand === 'mahir'
        ? QURAN_VOCABULARY_LIST.filter((v) => v.arabic.length >= 6)
        : QURAN_VOCABULARY_LIST;
    const sourceVocab = bandVocab.length >= pairCount * 2 ? bandVocab : QURAN_VOCABULARY_LIST;

    const shuffledVocab = AdaptiveEloService.seededShuffle([...sourceVocab], dailySeed);
    const vocabChunk1 = shuffledVocab.slice(0, pairCount);
    const vocabChunk2 = shuffledVocab.slice(pairCount, pairCount * 2);

    // Round 1: 424 Vocab Al-Qur'an (Set A)
    rounds.push({
      title: "Level 1: Kosakata Pokok Al-Qur'an (Set A)",
      nodeId: `vocab-${vocabChunk1[0]?.id || 'word-1'}`,
      sourceLabel: "Dari: Kosakata Al-Qur'an (424 Kata)",
      pairs: vocabChunk1.map((v, idx) => ({
        id: idx,
        arabic: v.arabic,
        meaning: v.meaningId,
        translit: v.transliteration,
        nodeId: `vocab-${v.id}`,
      })),
    });

    // Round 2: 424 Vocab Al-Qur'an (Set B)
    rounds.push({
      title: "Level 2: Kosakata Pokok Al-Qur'an (Set B)",
      nodeId: `vocab-${vocabChunk2[0]?.id || 'word-5'}`,
      sourceLabel: "Dari: Kosakata Al-Qur'an (424 Kata)",
      pairs: vocabChunk2.map((v, idx) => ({
        id: idx,
        arabic: v.arabic,
        meaning: v.meaningId,
        translit: v.transliteration,
        nodeId: `vocab-${v.id}`,
      })),
    });

    // Round 3: Arti Nama Surah Juz 30 (rotated from 37 surahs in Juz 30)
    const juz30SurahList = SURAHS_METADATA.filter((s) => s.juzNumber === 30);
    const rotatedSurahs = AdaptiveEloService.seededShuffle(juz30SurahList, dailySeed + 1).slice(0, 4);

    rounds.push({
      title: 'Level 3: Arti Nama Surah Juz 30',
      nodeId: `hafalan-block-surah-${rotatedSurahs[0]?.number || 112}-1`,
      sourceLabel: 'Dari: 114 Nama Surah Al-Qur\'an',
      pairs: rotatedSurahs.map((s, idx) => ({
        id: idx,
        arabic: s.nameArabic,
        meaning: `${s.translation} (${s.nameLatin})`,
        translit: s.nameLatin,
        nodeId: `hafalan-block-surah-${s.number}-1`,
      })),
    });

    // Round 4: Arti Nama Surah Hewan & Alam
    const animalSurahs = [16, 27, 29, 18]
      .map((num) => SURAHS_METADATA.find((s) => s.number === num))
      .filter(Boolean);

    rounds.push({
      title: 'Level 4: Arti Nama Surah Hewan & Alam',
      nodeId: 'hafalan-block-surah-18-1',
      sourceLabel: 'Dari: 114 Nama Surah Al-Qur\'an',
      pairs: animalSurahs.map((s, idx) => ({
        id: idx,
        arabic: s!.nameArabic,
        meaning: `${s!.translation} (${s!.nameLatin})`,
        translit: s!.nameLatin,
        nodeId: `hafalan-block-surah-${s!.number}-1`,
      })),
    });

    // Round 5: Kalimat Thayyibah & Doa Quran
    const thayyibahPool = [
      { arabic: 'سُبْحَانَ اللّٰهِ', meaning: 'Maha Suci Allah', translit: 'Subhanallah' },
      { arabic: 'اَلْحَمْدُ لِلّٰهِ', meaning: 'Segala Puji Bagi Allah', translit: 'Alhamdulillah' },
      { arabic: 'اَللّٰهُ اَكْبَرُ', meaning: 'Allah Maha Besar', translit: 'Allahu Akbar' },
      { arabic: 'أَسْتَغْفِرُ اللّٰهَ', meaning: 'Aku Mohon Ampun Pada Allah', translit: 'Astaghfirullah' },
      { arabic: 'لَا اِلٰهَ اِلَّا اللّٰهُ', meaning: 'Tiada Tuhan Selain Allah', translit: 'Laa ilaaha illallaah' },
      { arabic: 'مَا شَاۤءَ اللّٰهُ', meaning: 'Atas Kehendak Allah', translit: 'Maa syaa Allah' },
    ];
    const rotatedThayyibah = AdaptiveEloService.seededShuffle(thayyibahPool, dailySeed + 2).slice(0, 4);

    rounds.push({
      title: 'Level 5: Kalimat Thayyibah Sehari-hari',
      nodeId: 'vocab-thayyibah',
      sourceLabel: "Dari: Kosakata Al-Qur'an & Zikir",
      pairs: rotatedThayyibah.map((item, idx) => ({
        id: idx,
        arabic: item.arabic,
        meaning: item.meaning,
        translit: item.translit,
        nodeId: `vocab-thayyibah-${idx}`,
      })),
    });

    return rounds;
  }

  // -----------------------------------------------------------
  // 5. GAME: TEBAK SUARA HIJAIYAH (hijaiyah_sound)
  // -----------------------------------------------------------
  static generateHijaiyahSoundItems(childId?: string, count: number = 8): HijaiyahSoundQuestion[] {
    const rawCatalog: { id: string; letter: string; letterName: string; makhrajHint: string; options: HijaiyahSoundOption[]; tier: 1 | 2 | 3 }[] = [
      {
        id: 'hs-alif',
        letter: 'اَ',
        letterName: 'Alif / Hamzah (أ)',
        makhrajHint: 'Pangkal tenggorokan paling dalam (Aqshal Halq).',
        tier: 1,
        options: [
          { letter: 'اَ', name: 'Alif', correct: true },
          { letter: 'عَ', name: 'Ain', correct: false },
          { letter: 'هَ', name: 'Ha', correct: false },
          { letter: 'حَ', name: 'Kha', correct: false },
        ],
      },
      {
        id: 'hs-ba',
        letter: 'بَ',
        letterName: 'Ba (ب)',
        makhrajHint: 'Bibir tertutup rapat lalu dibuka ringan (Asy-Syafatain).',
        tier: 1,
        options: [
          { letter: 'ت', name: 'Ta', correct: false },
          { letter: 'ب', name: 'Ba', correct: true },
          { letter: 'ث', name: 'Tsa', correct: false },
          { letter: 'ن', name: 'Nun', correct: false },
        ],
      },
      {
        id: 'hs-ta',
        letter: 'تَ',
        letterName: 'Ta (ت)',
        makhrajHint: 'Ujung lidah menempel ke pangkal gigi seri atas dengan sedikit hembusan nafas.',
        tier: 1,
        options: [
          { letter: 'ط', name: 'Tha', correct: false },
          { letter: 'ت', name: 'Ta', correct: true },
          { letter: 'ث', name: 'Tsa', correct: false },
          { letter: 'د', name: 'Dal', correct: false },
        ],
      },
      {
        id: 'hs-tsa',
        letter: 'ثَ',
        letterName: 'Tsa (ث)',
        makhrajHint: 'Ujung lidah keluar sedikit mengenai ujung gigi seri atas (Tharaful Lisan).',
        tier: 2,
        options: [
          { letter: 'س', name: 'Sin', correct: false },
          { letter: 'ش', name: 'Syin', correct: false },
          { letter: 'ت', name: 'Ta', correct: false },
          { letter: 'ث', name: 'Tsa', correct: true },
        ],
      },
      {
        id: 'hs-jim',
        letter: 'جَ',
        letterName: 'Jim (ج)',
        makhrajHint: 'Tengah lidah menempel ke langit-langit mulut (Wasathul Lisan).',
        tier: 1,
        options: [
          { letter: 'ح', name: 'Ha', correct: false },
          { letter: 'خ', name: 'Kha', correct: false },
          { letter: 'ج', name: 'Jim', correct: true },
          { letter: 'د', name: 'Dal', correct: false },
        ],
      },
      {
        id: 'hs-ha-pedas',
        letter: 'حَ',
        letterName: 'Ha (ح)',
        makhrajHint: 'Tengah-tengah rongga tenggorokan, bersih dan bersuara halus.',
        tier: 2,
        options: [
          { letter: 'هـ', name: 'Ha Simpul', correct: false },
          { letter: 'ح', name: 'Ha', correct: true },
          { letter: 'خ', name: 'Kha', correct: false },
          { letter: 'ع', name: 'Ain', correct: false },
        ],
      },
      {
        id: 'hs-kha',
        letter: 'خَ',
        letterName: 'Kha (خ)',
        makhrajHint: 'Tenggorokan bagian paling atas dekat anak lidah (Adnal Halq).',
        tier: 2,
        options: [
          { letter: 'ح', name: 'Ha', correct: false },
          { letter: 'غ', name: 'Ghain', correct: false },
          { letter: 'ع', name: 'Ain', correct: false },
          { letter: 'خ', name: 'Kha', correct: true },
        ],
      },
      {
        id: 'hs-dal',
        letter: 'دَ',
        letterName: 'Dal (د)',
        makhrajHint: 'Ujung lidah menempel ke pangkal gigi seri atas (Tipis).',
        tier: 1,
        options: [
          { letter: 'ض', name: 'Dhad', correct: false },
          { letter: 'د', name: 'Dal', correct: true },
          { letter: 'ذ', name: 'Dzal', correct: false },
          { letter: 'ط', name: 'Tha', correct: false },
        ],
      },
      {
        id: 'hs-dzal',
        letter: 'ذَ',
        letterName: 'Dzal (ذ)',
        makhrajHint: 'Ujung lidah menempel pada ujung dua gigi seri atas (lembut tipis).',
        tier: 2,
        options: [
          { letter: 'ز', name: 'Zai', correct: false },
          { letter: 'ظ', name: 'Zha', correct: false },
          { letter: 'ذ', name: 'Dzal', correct: true },
          { letter: 'د', name: 'Dal', correct: false },
        ],
      },
      {
        id: 'hs-ra',
        letter: 'رَ',
        letterName: 'Ra (ر)',
        makhrajHint: 'Ujung lidah dekat gusi atas dengan getaran ringan (Takrir).',
        tier: 1,
        options: [
          { letter: 'ل', name: 'Lam', correct: false },
          { letter: 'ر', name: 'Ra', correct: true },
          { letter: 'ز', name: 'Zai', correct: false },
          { letter: 'ن', name: 'Nun', correct: false },
        ],
      },
      {
        id: 'hs-zai',
        letter: 'زَ',
        letterName: 'Zai (ز)',
        makhrajHint: 'Ujung lidah di atas gigi seri bawah, bersuara dengung lebah berdesis tajam.',
        tier: 2,
        options: [
          { letter: 'س', name: 'Sin', correct: false },
          { letter: 'ز', name: 'Zai', correct: true },
          { letter: 'ذ', name: 'Dzal', correct: false },
          { letter: 'ص', name: 'Shad', correct: false },
        ],
      },
      {
        id: 'hs-sin',
        letter: 'سَ',
        letterName: 'Sin (س)',
        makhrajHint: 'Ujung lidah di atas gigi seri bawah, desis halus tipis mengalir.',
        tier: 1,
        options: [
          { letter: 'ص', name: 'Shad', correct: false },
          { letter: 'ش', name: 'Syin', correct: false },
          { letter: 'س', name: 'Sin', correct: true },
          { letter: 'ث', name: 'Tsa', correct: false },
        ],
      },
      {
        id: 'hs-syin',
        letter: 'شَ',
        letterName: 'Syin (ش)',
        makhrajHint: 'Tengah lidah terangkat dengan hembusan angin menyebar (Tafasysyi).',
        tier: 2,
        options: [
          { letter: 'س', name: 'Sin', correct: false },
          { letter: 'ش', name: 'Syin', correct: true },
          { letter: 'ص', name: 'Shad', correct: false },
          { letter: 'ج', name: 'Jim', correct: false },
        ],
      },
      {
        id: 'hs-shad',
        letter: 'صَ',
        letterName: 'Shad (ص)',
        makhrajHint: 'Ujung lidah di atas gigi seri bawah, tebal berdesis shafir (Isti\'la).',
        tier: 3,
        options: [
          { letter: 'س', name: 'Sin', correct: false },
          { letter: 'ص', name: 'Shad', correct: true },
          { letter: 'ش', name: 'Syin', correct: false },
          { letter: 'ض', name: 'Dhad', correct: false },
        ],
      },
      {
        id: 'hs-dhad',
        letter: 'ضَ',
        letterName: 'Dhad (ض)',
        makhrajHint: 'Tepi lidah menyentuh gigi geraham atas memanjang tebal (Isthithalah).',
        tier: 3,
        options: [
          { letter: 'ظ', name: 'Zha', correct: false },
          { letter: 'ط', name: 'Tha', correct: false },
          { letter: 'ض', name: 'Dhad', correct: true },
          { letter: 'د', name: 'Dal', correct: false },
        ],
      },
      {
        id: 'hs-tha',
        letter: 'طَ',
        letterName: 'Tha (ط)',
        makhrajHint: 'Ujung lidah menempel pangkal gigi seri atas dengan suara tebal kuat.',
        tier: 3,
        options: [
          { letter: 'ت', name: 'Ta', correct: false },
          { letter: 'ط', name: 'Tha', correct: true },
          { letter: 'ض', name: 'Dhad', correct: false },
          { letter: 'د', name: 'Dal', correct: false },
        ],
      },
      {
        id: 'hs-zha',
        letter: 'ظَ',
        letterName: 'Zha (ظ)',
        makhrajHint: 'Ujung lidah menyentuh ujung gigi seri atas, tebal berbobot.',
        tier: 3,
        options: [
          { letter: 'ذ', name: 'Dzal', correct: false },
          { letter: 'ز', name: 'Zai', correct: false },
          { letter: 'ظ', name: 'Zha', correct: true },
          { letter: 'ض', name: 'Dhad', correct: false },
        ],
      },
      {
        id: 'hs-ain',
        letter: 'عَ',
        letterName: 'Ain (ع)',
        makhrajHint: 'Tengah-tengah rongga tenggorokan (Wasathul Halq).',
        tier: 2,
        options: [
          { letter: 'ع', name: 'Ain', correct: true },
          { letter: 'ء', name: 'Hamzah', correct: false },
          { letter: 'غ', name: 'Ghain', correct: false },
          { letter: 'هـ', name: 'Ha', correct: false },
        ],
      },
      {
        id: 'hs-ghain',
        letter: 'غَ',
        letterName: 'Ghain (غ)',
        makhrajHint: 'Tenggorokan atas dekat anak lidah dengan suara tebal berkumur.',
        tier: 2,
        options: [
          { letter: 'خ', name: 'Kha', correct: false },
          { letter: 'غ', name: 'Ghain', correct: true },
          { letter: 'ع', name: 'Ain', correct: false },
          { letter: 'ق', name: 'Qaf', correct: false },
        ],
      },
      {
        id: 'hs-fa',
        letter: 'فَ',
        letterName: 'Fa (ف)',
        makhrajHint: 'Bibir bawah bagian dalam bertemu dengan ujung dua gigi seri atas.',
        tier: 1,
        options: [
          { letter: 'ق', name: 'Qaf', correct: false },
          { letter: 'ف', name: 'Fa', correct: true },
          { letter: 'ب', name: 'Ba', correct: false },
          { letter: 'و', name: 'Waw', correct: false },
        ],
      },
      {
        id: 'hs-qaf',
        letter: 'قَ',
        letterName: 'Qaf (ق)',
        makhrajHint: 'Pangkal lidah paling belakang menempel langit-langit lunak (Aqshal Lisan).',
        tier: 2,
        options: [
          { letter: 'ق', name: 'Qaf', correct: true },
          { letter: 'ف', name: 'Fa', correct: false },
          { letter: 'ك', name: 'Kaf', correct: false },
          { letter: 'غ', name: 'Ghain', correct: false },
        ],
      },
      {
        id: 'hs-kaf',
        letter: 'كَ',
        letterName: 'Kaf (ك)',
        makhrajHint: 'Pangkal lidah di bawah makhraj Qaf menempel langit-langit keras dengan desis tipis (Hams).',
        tier: 1,
        options: [
          { letter: 'ق', name: 'Qaf', correct: false },
          { letter: 'ك', name: 'Kaf', correct: true },
          { letter: 'ت', name: 'Ta', correct: false },
          { letter: 'ل', name: 'Lam', correct: false },
        ],
      },
      {
        id: 'hs-lam',
        letter: 'لَ',
        letterName: 'Lam (ل)',
        makhrajHint: 'Ujung sisi lidah mengenai gusi gigi depan atas (Adnal Lisan).',
        tier: 1,
        options: [
          { letter: 'ر', name: 'Ra', correct: false },
          { letter: 'ن', name: 'Nun', correct: false },
          { letter: 'ل', name: 'Lam', correct: true },
          { letter: 'ك', name: 'Kaf', correct: false },
        ],
      },
      {
        id: 'hs-mim',
        letter: 'مَ',
        letterName: 'Mim (م)',
        makhrajHint: 'Dua bibir merapat disertai dengung di pangkal hidung (Ghunnah).',
        tier: 1,
        options: [
          { letter: 'ن', name: 'Nun', correct: false },
          { letter: 'ب', name: 'Ba', correct: false },
          { letter: 'م', name: 'Mim', correct: true },
          { letter: 'و', name: 'Waw', correct: false },
        ],
      },
      {
        id: 'hs-nun',
        letter: 'نَ',
        letterName: 'Nun (ن)',
        makhrajHint: 'Ujung lidah menempel gusi atas disertai dengung hidung (Khaisyum).',
        tier: 1,
        options: [
          { letter: 'م', name: 'Mim', correct: false },
          { letter: 'ل', name: 'Lam', correct: false },
          { letter: 'ن', name: 'Nun', correct: true },
          { letter: 'ت', name: 'Ta', correct: false },
        ],
      },
      {
        id: 'hs-waw',
        letter: 'وَ',
        letterName: 'Waw (و)',
        makhrajHint: 'Dua bibir membulat ke depan dengan rongga terbuka.',
        tier: 1,
        options: [
          { letter: 'ف', name: 'Fa', correct: false },
          { letter: 'و', name: 'Waw', correct: true },
          { letter: 'ي', name: 'Ya', correct: false },
          { letter: 'ب', name: 'Ba', correct: false },
        ],
      },
      {
        id: 'hs-ha-bulat',
        letter: 'هَ',
        letterName: 'Ha (هـ)',
        makhrajHint: 'Pangkal tenggorokan paling dalam (Aqshal Halq) dengan nafas lepas.',
        tier: 1,
        options: [
          { letter: 'ح', name: 'Ha Pedas', correct: false },
          { letter: 'هـ', name: 'Ha Simpul', correct: true },
          { letter: 'ع', name: 'Ain', correct: false },
          { letter: 'ء', name: 'Hamzah', correct: false },
        ],
      },
      {
        id: 'hs-ya',
        letter: 'يَ',
        letterName: 'Ya (ي)',
        makhrajHint: 'Tengah lidah terangkat ke langit-langit tanpa menempel rapat.',
        tier: 1,
        options: [
          { letter: 'و', name: 'Waw', correct: false },
          { letter: 'ي', name: 'Ya', correct: true },
          { letter: 'ج', name: 'Jim', correct: false },
          { letter: 'ش', name: 'Syin', correct: false },
        ],
      },
    ];

    // Kasrah sound items to yield 56 total bank
    const kasrahCatalog = rawCatalog.map((item) => ({
      ...item,
      id: `${item.id}-kasrah`,
      letter: item.letter.replace('َ', 'ِ'),
      letterName: `${item.letterName} (Kasrah)`,
      soundPrompt: `Dengarkan suara huruf berharakat kasrah: "${item.letterName}"`,
      tier: (item.tier === 1 ? 2 : 3) as 1 | 2 | 3,
    }));

    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(childId, child?.age, child?.learningLevel));
    const allBank = [...rawCatalog, ...kasrahCatalog];
    const bank =
      tierConfig.difficulty.tajwidBand === 'dasar'
        ? allBank.filter((item) => item.tier <= 2)
        : allBank.filter((item) => item.tier >= 2);
    const dailySeed = AdaptiveEloService.getDailySeed(childId);
    const rotated = AdaptiveEloService.seededShuffle(bank.length > 0 ? bank : allBank, dailySeed);
    const childElo = AdaptiveEloService.getChildElo(childId || 'default').rating;
    const selected = AdaptiveEloService.selectAdaptiveItems(rotated, childElo, count);

    return selected.map((item) => {
      const correctOpt = item.options.find((o) => o.correct) || item.options[0];
      const distractors = item.options
        .filter((o) => !o.correct)
        .sort(() => Math.random() - 0.5)
        .slice(0, Math.max(2, tierConfig.difficulty.optionCount - 1));
      const calibratedOptions = [correctOpt, ...distractors].sort(() => Math.random() - 0.5);

      return {
        letter: item.letter,
        letterName: item.letterName,
        makhrajHint: item.makhrajHint,
        soundPrompt: `Dengarkan suara huruf: "${item.letterName}"`,
        options: calibratedOptions,
        nodeId: `iqra-letter-${item.letter}`,
        sourceLabel:
          tierConfig.difficulty.tajwidBand === 'dasar'
            ? "Dari: Iqra' Dasar (Usia 7–9 th)"
            : "Dari: Makharijul Huruf Berdekatan (Usia 10–15 th)",
      };
    });
  }

  // -----------------------------------------------------------
  // 6. GAME: DENGAR & PILIH AYAT (audio_to_ayah)
  // -----------------------------------------------------------
  static generateAudioToAyahItems(childId?: string, count: number = 5): {
    listenGuess: AudioGuessAyahQuestion[];
    harakatVoice: HarakatVoiceItem[];
  } {
    const rawListenGuess: AudioGuessAyahQuestion[] = [
      {
        surahName: 'Al-Ikhlas Ayat 1',
        audioInfo: { surah: 112, ayah: 1 },
        promptText: 'Dengarkan lantunan Syaikh Qari lalu pilih ayat yang tepat:',
        options: [
          { arabic: 'اَللّٰهُ الصَّمَدُ ۚ', latin: 'Allāhuṣ-ṣamad', isCorrect: false },
          { arabic: 'قُلْ هُوَ اللّٰهُ اَحَدٌ ۚ', latin: 'Qul huwallāhu aḥad', isCorrect: true },
          { arabic: 'لَمْ يَلِدْ وَلَمْ يُوْلَدْ ۙ', latin: 'Lam yalid wa lam yūlad', isCorrect: false },
        ].sort(() => Math.random() - 0.5),
        meaning: 'Katakanlah (Muhammad), Dialah Allah, Yang Maha Esa.',
        nodeId: 'hafalan-block-surah-112-1',
        sourceLabel: 'Dari: Juz 30 Audio Tartil',
      },
      {
        surahName: 'Al-Falaq Ayat 1',
        audioInfo: { surah: 113, ayah: 1 },
        promptText: 'Dengarkan lantunan Syaikh Qari lalu pilih ayat yang tepat:',
        options: [
          { arabic: 'مِنْ شَرِّ مَا خَلَقَ ۙ', latin: 'Min syarri mā khalaq', isCorrect: false },
          { arabic: 'وَمِنْ شَرِّ غَاسِقٍ اِذَا وَقَبَ ۙ', latin: 'Wa min syarri gāsiqin iżā waqab', isCorrect: false },
          { arabic: 'قُلْ اَعُوْذُ بِرَبِّ الْفَلَقِ ۙ', latin: 'Qul a‘ūżu birabbil-falaq', isCorrect: true },
        ].sort(() => Math.random() - 0.5),
        meaning: 'Katakanlah, Aku berlindung kepada Tuhan yang menguasai subuh (fajar).',
        nodeId: 'hafalan-block-surah-113-1',
        sourceLabel: 'Dari: Juz 30 Audio Tartil',
      },
      {
        surahName: 'An-Nas Ayat 1',
        audioInfo: { surah: 114, ayah: 1 },
        promptText: 'Dengarkan lantunan Syaikh Qari lalu pilih ayat yang tepat:',
        options: [
          { arabic: 'قُلْ اَعُوْذُ بِرَبِّ النَّاسِ ۙ', latin: 'Qul a‘ūżu birabbin-nās', isCorrect: true },
          { arabic: 'مَلِكِ النَّاسِ ۙ', latin: 'Malikin-nās', isCorrect: false },
          { arabic: 'اِلٰهِ النَّاسِ ۙ', latin: 'Ilāhin-nās', isCorrect: false },
        ].sort(() => Math.random() - 0.5),
        meaning: 'Katakanlah, Aku berlindung kepada Tuhannya manusia.',
        nodeId: 'hafalan-block-surah-114-1',
        sourceLabel: 'Dari: Juz 30 Audio Tartil',
      },
      {
        surahName: 'Al-Kausar Ayat 1',
        audioInfo: { surah: 108, ayah: 1 },
        promptText: 'Dengarkan lantunan Syaikh Qari lalu pilih ayat yang tepat:',
        options: [
          { arabic: 'فَصَلِّ لِرَبِّكَ وَانْحَرْ ۗ', latin: 'Faṣalli lirabbika wan-ḥar', isCorrect: false },
          { arabic: 'اِنَّآ اَعْطَيْنٰكَ الْكَوْثَرَ ۗ', latin: 'Innā a‘ṭainākal-kauṡar', isCorrect: true },
          { arabic: 'اِنَّ شَانِئَكَ هُوَ الْاَبْتَرُ ࣖ', latin: 'Inna syāni\'aka huwal-abtar', isCorrect: false },
        ].sort(() => Math.random() - 0.5),
        meaning: 'Sungguh, Kami telah memberimu (Muhammad) nikmat yang banyak.',
        nodeId: 'hafalan-block-surah-108-1',
        sourceLabel: 'Dari: Juz 30 Audio Tartil',
      },
      {
        surahName: 'Al-Fatihah Ayat 1',
        audioInfo: { surah: 1, ayah: 1 },
        promptText: 'Dengarkan lantunan Syaikh Qari lalu pilih ayat yang tepat:',
        options: [
          { arabic: 'اَلْحَمْدُ لِلّٰهِ رَبِّ الْعٰلَمِيْنَ ۙ', latin: 'Al-ḥamdu lillāhi rabbil-‘ālamīn', isCorrect: false },
          { arabic: 'الرَّحْمٰنِ الرَّحِيْمِ ۙ', latin: 'Ar-raḥmānir-raḥīm', isCorrect: false },
          { arabic: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ ۙ', latin: 'Bismillāhir-raḥmānir-raḥīm', isCorrect: true },
        ].sort(() => Math.random() - 0.5),
        meaning: 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.',
        nodeId: 'hafalan-block-surah-1-1',
        sourceLabel: 'Dari: Juz 30 Audio Tartil',
      },
    ];

    const harakatVoice: HarakatVoiceItem[] = [
      {
        surahName: 'Al-Ikhlas Ayat 1',
        fullArabic: 'قُلْ هُوَ اللّٰهُ اَحَدٌ ۚ',
        transliteration: 'Qul huwallāhu aḥad',
        meaning: 'Katakanlah (Muhammad), "Dialah Allah, Yang Maha Esa."',
        audioInfo: { surah: 112, ayah: 1 },
        keyRules: ['Qul: Dammah di Qaf & Sukun di Lam', 'Huwal-laah: Fathah di Wawu', 'Ahad: Fathah & Tanwin'],
        nodeId: 'hafalan-block-surah-112-1',
        sourceLabel: 'Dari: Juz 30 Tartil & Tajwid',
      },
      {
        surahName: 'Al-Falaq Ayat 1',
        fullArabic: 'قُلْ اَعُوْذُ بِرَبِّ الْفَلَقِ ۙ',
        transliteration: 'Qul a‘ūżu birabbil-falaq',
        meaning: 'Katakanlah, "Aku berlindung kepada Tuhan yang menguasai subuh (fajar)."',
        audioInfo: { surah: 113, ayah: 1 },
        keyRules: ['A‘uudzu: Fathah di Hamzah, Dammah Mad di ‘Ain', 'Bi-rabbi: Kasrah di Ba & Tasydid Kasrah di Ra'],
        nodeId: 'hafalan-block-surah-113-1',
        sourceLabel: 'Dari: Juz 30 Tartil & Tajwid',
      },
      {
        surahName: 'An-Nas Ayat 1',
        fullArabic: 'قُلْ اَعُوْذُ بِرَبِّ النَّاسِ ۙ',
        transliteration: 'Qul a‘ūżu birabbin-nās',
        meaning: 'Katakanlah, "Aku berlindung kepada Tuhannya manusia."',
        audioInfo: { surah: 114, ayah: 1 },
        keyRules: ['Bin-naas: Idgham Syamsiyah & Ghunnah di Nun bertasydid'],
        nodeId: 'hafalan-block-surah-114-1',
        sourceLabel: 'Dari: Juz 30 Tartil & Tajwid',
      },
    ];

    const advancedListenGuess: AudioGuessAyahQuestion[] = [
      {
        surahName: 'Al-Mulk Ayat 1 (Juz 29)',
        audioInfo: { surah: 67, ayah: 1 },
        promptText: 'Dengarkan lantunan Syaikh Qari lalu pilih ayat pembuka Juz 29 yang tepat:',
        options: [
          { arabic: 'تَبٰرَكَ الَّذِيْ بِيَدِهِ الْمُلْكُ ۖ', latin: 'Tabārakallażī biyadihil-mulk', isCorrect: true },
          { arabic: 'نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُوْنَ ۙ', latin: 'Nūn, wal-qalami wa mā yasṭurūn', isCorrect: false },
          { arabic: 'اَلْحَاۤقَّةُ ۙ مَا الْحَاۤقَّةُ ۚ', latin: 'Al-ḥāqqah, mal-ḥāqqah', isCorrect: false },
        ].sort(() => Math.random() - 0.5),
        meaning: 'Mahasuci Allah yang menguasai (segala) kerajaan.',
        nodeId: 'hafalan-block-67-1',
        sourceLabel: 'Dari: Kurikulum Juz 29 (Usia 12–15 th)',
      },
      {
        surahName: 'An-Naba Ayat 1–2 (Juz 30)',
        audioInfo: { surah: 78, ayah: 1 },
        promptText: 'Dengarkan lantunan Syaikh Qari lalu pilih ayat pembuka Surah An-Naba:',
        options: [
          { arabic: 'عَمَّ يَتَسَاۤءَلُوْنَ ۚ', latin: '‘Amma yatasā’alūn', isCorrect: true },
          { arabic: 'وَالنّٰزِعٰتِ غَرْقًا ۙ', latin: 'Wan-nāzi‘āti garqā', isCorrect: false },
          { arabic: 'عَبَسَ وَتَوَلّٰى ۙ', latin: '‘Abasa wa tawallā', isCorrect: false },
        ].sort(() => Math.random() - 0.5),
        meaning: 'Tentang apakah mereka saling bertanya-tanya?',
        nodeId: 'hafalan-block-surah-78-1',
        sourceLabel: 'Dari: Kurikulum Juz 30 Menengah (Usia 10–15 th)',
      },
    ];

    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(childId, child?.age, child?.learningLevel));
    const listenPool =
      tierConfig.difficulty.tajwidBand === 'mahir'
        ? [...advancedListenGuess, ...rawListenGuess]
        : tierConfig.difficulty.tajwidBand === 'menengah'
        ? [advancedListenGuess[1], ...rawListenGuess, advancedListenGuess[0]]
        : rawListenGuess;

    return {
      listenGuess: listenPool.slice(0, count),
      harakatVoice,
    };
  }

  // -----------------------------------------------------------
  // 7. GAME: KLASIFIKASI TAJWID (tajwid_class)
  // Pulls from TAJWID_CURRICULUM (all 12 topics)
  // -----------------------------------------------------------
  static generateTajwidClassificationItems(childId?: string, count: number = 8): TajwidBasketQuestion[] {
    const rawItems: TajwidBasketQuestion[] = [
      {
        arabicText: 'مِنْ شَرِّ',
        question: 'Manakah hukum bacaan Nun Sukun pada kata di atas?',
        buckets: [
          { id: 'ikhfa', label: 'Ikhfa Haqiqi (Samar & Dengung)', isCorrect: true },
          { id: 'izhar', label: 'Izhar Halqi (Jelas Tanpa Dengung)', isCorrect: false },
        ],
        explanation: 'Nun sukun bertemu huruf Syin (ش) dibaca samar disertai dengung 2 harakat (Ikhfa Haqiqi).',
        nodeId: 'tajwid-ikhfa',
        sourceLabel: 'Dari: Kurikulum Tajwid · Ikhfa Haqiqi',
      },
      {
        arabicText: 'مَنْ اٰمَنَ',
        question: 'Manakah hukum bacaan Nun Sukun pada kalimat di atas?',
        buckets: [
          { id: 'ikhfa', label: 'Ikhfa Haqiqi (Samar)', isCorrect: false },
          { id: 'izhar', label: 'Izhar Halqi (Jelas & Terang)', isCorrect: true },
        ],
        explanation: 'Nun sukun bertemu huruf Hamzah/Alif (ء) dibaca jelas dan tegas tanpa dengung (Izhar Halqi).',
        nodeId: 'tajwid-izhar',
        sourceLabel: 'Dari: Kurikulum Tajwid · Izhar Halqi',
      },
      {
        arabicText: 'مِنْ بَعْدِ',
        question: 'Manakah hukum bacaan Nun Sukun pada kata di atas?',
        buckets: [
          { id: 'iqlab', label: 'Iqlab (Berubah Bunyi Mim)', isCorrect: true },
          { id: 'idgham', label: 'Idgham Bighunnah', isCorrect: false },
        ],
        explanation: 'Nun sukun bertemu huruf Ba (ب) dibaca Iqlab, suaranya berubah menjadi bunyi Mim samar disertai dengung.',
        nodeId: 'tajwid-iqlab',
        sourceLabel: 'Dari: Kurikulum Tajwid · Iqlab',
      },
      {
        arabicText: 'مَنْ يَّقُوْلُ',
        question: 'Manakah hukum bacaan Nun Sukun pada ayat di atas?',
        buckets: [
          { id: 'idgham_bi', label: 'Idgham Bighunnah (Masuk & Dengung)', isCorrect: true },
          { id: 'idgham_bila', label: 'Idgham Bilaghunnah (Tanpa Dengung)', isCorrect: false },
        ],
        explanation: 'Nun sukun bertemu huruf Ya (ي) adalah Idgham Bighunnah, dileburkan disertai dengung 2 harakat.',
        nodeId: 'tajwid-idgham-bighunnah',
        sourceLabel: 'Dari: Kurikulum Tajwid · Idgham Bighunnah',
      },
      {
        arabicText: 'مِنْ رَّبِّهِمْ',
        question: 'Manakah hukum bacaan Nun Sukun pada kata di atas?',
        buckets: [
          { id: 'idgham_bi', label: 'Idgham Bighunnah (Dengung)', isCorrect: false },
          { id: 'idgham_bila', label: 'Idgham Bilaghunnah (Tanpa Dengung)', isCorrect: true },
        ],
        explanation: 'Nun sukun bertemu huruf Ra (ر) adalah Idgham Bilaghunnah, dileburkan sempurna tanpa dengung.',
        nodeId: 'tajwid-idgham-bilaghunnah',
        sourceLabel: 'Dari: Kurikulum Tajwid · Idgham Bilaghunnah',
      },
      {
        arabicText: 'تَرْمِيْهِمْ بِحِجَارَةٍ',
        question: 'Manakah hukum bacaan Mim Sukun pada kata di atas?',
        buckets: [
          { id: 'ikhfa_syafawi', label: 'Ikhfa Syafawi (Samar di Bibir)', isCorrect: true },
          { id: 'izhar_syafawi', label: 'Izhar Syafawi (Jelas di Bibir)', isCorrect: false },
        ],
        explanation: 'Mim sukun bertemu huruf Ba (ب) adalah Ikhfa Syafawi, dibaca samar di kedua bibir disertai dengung.',
        nodeId: 'tajwid-mim-sukun-ikhfa',
        sourceLabel: 'Dari: Kurikulum Tajwid · Ikhfa Syafawi',
      },
      {
        arabicText: 'قُلْ هُوَ اللّٰهُ اَحَدٌ ۚ',
        question: 'Hukum bacaan huruf Dal di akhir ayat saat berhenti (waqaf)?',
        buckets: [
          { id: 'qalqalah_kubra', label: 'Qalqalah Kubra (Pantulan Besar)', isCorrect: true },
          { id: 'qalqalah_sugra', label: 'Qalqalah Sugra (Pantulan Kecil)', isCorrect: false },
        ],
        explanation: 'Huruf Dal yang diwaqafkan di akhir ayat dibaca memantul tebal dan jelas (Qalqalah Kubra).',
        nodeId: 'tajwid-qalqalah',
        sourceLabel: 'Dari: Kurikulum Tajwid · Qalqalah Kubra',
      },
      {
        arabicText: 'يَجْعَلْ كَيْدَهُمْ',
        question: 'Hukum bacaan huruf Jim Sukun (جْ) di tengah kata di atas?',
        buckets: [
          { id: 'qalqalah_kubra', label: 'Qalqalah Kubra (Besar)', isCorrect: false },
          { id: 'qalqalah_sugra', label: 'Qalqalah Sugra (Pantulan Ringan)', isCorrect: true },
        ],
        explanation: 'Huruf Jim sukun asli di tengah kata dibaca memantul ringan (Qalqalah Sugra).',
        nodeId: 'tajwid-qalqalah',
        sourceLabel: 'Dari: Kurikulum Tajwid · Qalqalah Sugra',
      },
    ];

    const advancedItems: TajwidBasketQuestion[] = [
      {
        arabicText: 'عِوَجًا ۜ قَيِّمًا',
        question: 'Tanda huruf Sin kecil (س / ۜ) di atas ayat Al-Kahfi: 1–2 dibaca?',
        buckets: [
          { id: 'saktah', label: 'Saktah (Berhenti sejenak tanpa napas)', isCorrect: true },
          { id: 'waqaf_lazim', label: 'Waqaf Lazim (Berhenti sambil ambil napas)', isCorrect: false },
        ],
        explanation: 'Saktah berarti berhenti sejenak (±2 harakat) tanpa mengambil napas lalu melanjutkan bacaan.',
        nodeId: 'tajwid-gharib',
        sourceLabel: 'Dari: Kurikulum Gharib (Usia 13–15 th)',
      },
      {
        arabicText: 'مَجْرٰ۪ىهَا',
        question: 'Bacaan huruf Ra berharakat fathah miring ke kasrah pada QS. Hud: 41 disebut?',
        buckets: [
          { id: 'imalah', label: 'Imalah (Bunyi antara A dan I / E)', isCorrect: true },
          { id: 'isymam', label: 'Isymam (Memonyongkan bibir tanpa suara)', isCorrect: false },
        ],
        explanation: 'Imalah pada kata Majreha (QS. Hud: 41) dibaca miring antara fathah dan kasrah.',
        nodeId: 'tajwid-gharib',
        sourceLabel: 'Dari: Kurikulum Gharib (Usia 13–15 th)',
      },
      {
        arabicText: 'جَاۤءَ نَصْرُ اللّٰهِ',
        question: 'Huruf Mad bertemu Hamzah dalam satu kata (جَاۤءَ) termasuk hukum?',
        buckets: [
          { id: 'mad_wajib', label: 'Mad Wajib Muttashil (4–5 harakat)', isCorrect: true },
          { id: 'mad_jaiz', label: 'Mad Jaiz Munfashil (di lain kata)', isCorrect: false },
        ],
        explanation: 'Mad Thabi’i bertemu Hamzah dalam satu kata dibaca panjang 4–5 harakat (Mad Wajib Muttashil).',
        nodeId: 'tajwid-mad',
        sourceLabel: 'Dari: Kurikulum Mad Far’i (Usia 11–15 th)',
      },
      {
        arabicText: 'اَللّٰهُ الصَّمَدُ ۚ',
        question: 'Cara membaca Lam Jalalah pada lafal اللّٰهُ setelah fathah/awal bacaan?',
        buckets: [
          { id: 'tafkhim', label: 'Tafkhim (Tebal)', isCorrect: true },
          { id: 'tarqiq', label: 'Tarqiq (Tipis)', isCorrect: false },
        ],
        explanation: 'Lam Jalalah yang didahului fathah, dhammah, atau di awal kalimat dibaca tebal (Tafkhim).',
        nodeId: 'tajwid-lam',
        sourceLabel: 'Dari: Kurikulum Tajwid Lanjutan (Usia 12–15 th)',
      },
    ];

    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(childId, child?.age, child?.learningLevel));
    const pool =
      tierConfig.difficulty.tajwidBand === 'mahir'
        ? [...advancedItems, ...rawItems]
        : tierConfig.difficulty.tajwidBand === 'menengah'
        ? [...rawItems, ...advancedItems.slice(2)]
        : rawItems;

    return [...pool].sort(() => Math.random() - 0.5).slice(0, count);
  }

  // -----------------------------------------------------------
  // 8. GAME: DETEKTIF SURAH (guess_surah)
  // Pulls from SURAHS_METADATA 114 entries!
  // -----------------------------------------------------------
  static generateGuessSurahItems(count: number = 8, childId?: string): DetectiveSurahQuestion[] {
    const rawItems: DetectiveSurahQuestion[] = [
      {
        clue1: "Surah ke-105 dalam mushaf Al-Qur'an, terdiri dari 5 ayat dan tergolong Makkiyyah.",
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 105)?.translation || 'Gajah'}". Menceritakan kehancuran tentara bergajah yang dipimpin Raja Abrahah.`,
        clue3: 'Ayat pertama diawali dengan: "اَلَمْ تَرَ كَيْفَ فَعَلَ رَبُّكَ..."',
        options: ['Quraisy (Suku Quraisy)', 'Al-Fil (Gajah)', 'Al-Kafirun (Orang Kafir)', "Al-Ma'un (Barang Berguna)"],
        correctIndex: 1,
        surahName: 'Al-Fil',
        audioInfo: { surah: 105, ayah: 1 },
        nodeId: 'hafalan-block-surah-105-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
      {
        clue1: "Surah ke-108, memiliki 3 ayat dan merupakan surah terpendek dalam Al-Qur'an.",
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 108)?.translation || 'Nikmat Berlimpah'}". Menyebutkan telaga surga dan perintah shalat kurban.`,
        clue3: 'Ayat pertama berbunyi: "اِنَّآ اَعْطَيْنٰكَ الْكَوْثَرَ ۗ"',
        options: ['An-Nasr (Pertolongan)', 'Al-Ikhlas (Keesaan)', 'Al-Kautsar (Nikmat Berlimpah)', "Al-'Asr (Demi Masa)"],
        correctIndex: 2,
        surahName: 'Al-Kausar',
        audioInfo: { surah: 108, ayah: 1 },
        nodeId: 'hafalan-block-surah-108-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
      {
        clue1: "Surah ke-112, bernilai sepertiga Al-Qur'an karena menegaskan keesaan Allah.",
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 112)?.translation || 'Memurnikan Keesaan Allah'}". Terdiri dari 4 ayat agung tauhid.`,
        clue3: 'Ayat pertama berbunyi: "قُلْ هُوَ اللّٰهُ اَحَدٌ ۚ"',
        options: ['Al-Falaq (Waktu Subuh)', 'An-Nas (Manusia)', 'Al-Fatihah (Pembukaan)', 'Al-Ikhlas (Kemurnian Tauhid)'],
        correctIndex: 3,
        surahName: 'Al-Ikhlas',
        audioInfo: { surah: 112, ayah: 1 },
        nodeId: 'hafalan-block-surah-112-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
      {
        clue1: 'Surah ke-113, mengajarkan memohon perlindungan dari kejahatan malam dan sihir.',
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 113)?.translation || 'Waktu Subuh'}" dan terdiri dari 5 ayat.`,
        clue3: 'Ayat pertamanya berbunyi: "قُلْ اَعُوْذُ بِرَبِّ الْفَلَقِ ۙ"',
        options: ['Al-Falaq (Waktu Subuh)', 'An-Nas (Manusia)', 'Al-Kafirun (Orang Kafir)', 'Al-Lahab (Gejolak Api)'],
        correctIndex: 0,
        surahName: 'Al-Falaq',
        audioInfo: { surah: 113, ayah: 1 },
        nodeId: 'hafalan-block-surah-113-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
      {
        clue1: "Surah penutup urutan ke-114 dalam mushaf Al-Qur'an.",
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 114)?.translation || 'Manusia'}". Memohon perlindungan dari bisikan setan al-waswas al-khannas.`,
        clue3: 'Ayat pertamanya: "قُلْ اَعُوْذُ بِرَبِّ النَّاسِ ۙ"',
        options: ['Al-Falaq (Waktu Subuh)', 'An-Nas (Manusia)', 'Al-Ikhlas (Keesaan)', 'Al-Kafirun (Orang Kafir)'],
        correctIndex: 1,
        surahName: 'An-Nas',
        audioInfo: { surah: 114, ayah: 1 },
        nodeId: 'hafalan-block-surah-114-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
      {
        clue1: 'Surah ke-107, menegur orang yang menghardik anak yatim dan lalai dalam shalat.',
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 107)?.translation || 'Barang Berguna'}". Memperingatkan bahaya sifat riya'.`,
        clue3: 'Ayat pertamanya: "اَرَءَيْتَ الَّذِيْ يُكَذِّبُ بِالدِّيْنِ ۗ"',
        options: ['Al-Kafirun (Orang Kafir)', "Al-'Asr (Demi Masa)", "Al-Ma'un (Barang Berguna)", "Al-Qari'ah (Hari Kiamat)"],
        correctIndex: 2,
        surahName: "Al-Ma'un",
        audioInfo: { surah: 107, ayah: 1 },
        nodeId: 'hafalan-block-surah-107-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
      {
        clue1: "Surah ke-18 dalam Al-Qur'an, disunnahkan dibaca setiap hari Jumat.",
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 18)?.translation || 'Gua'}". Mengisahkan pemuda Ashabul Kahfi yang tidur ratusan tahun.`,
        clue3: 'Ayat pertama berbunyi: "الْحَمْدُ لِلَّهِ الَّذِي أَنْزَلَ عَلَىٰ عَبْدِهِ الْكِتَابَ..."',
        options: ['Maryam (Siti Maryam)', 'Yusuf (Nabi Yusuf)', 'Al-Kahf (Gua)', 'Taha (Nabi Taha)'],
        correctIndex: 2,
        surahName: 'Al-Kahf',
        audioInfo: { surah: 18, ayah: 1 },
        nodeId: 'hafalan-block-surah-18-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
      {
        clue1: "Surah pembuka nomor 1 yang wajib dibaca setiap rakaat shalat.",
        clue2: `Arti nama surah ini adalah "${SURAHS_METADATA.find((s) => s.number === 1)?.translation || 'Pembukaan'}". Terdiri dari 7 ayat yang disebut As-Sab'ul Matsani.`,
        clue3: 'Ayat pertama berbunyi: "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ"',
        options: ['Al-Fatihah (Pembukaan)', 'Al-Ikhlas (Keesaan)', 'An-Nas (Manusia)', 'Al-Baqarah (Sapi Betina)'],
        correctIndex: 0,
        surahName: 'Al-Fatihah',
        audioInfo: { surah: 1, ayah: 1 },
        nodeId: 'hafalan-block-surah-1-1',
        sourceLabel: "Dari: 114 Nama Surah Al-Qur'an",
      },
    ];

    const advancedSurahItems: DetectiveSurahQuestion[] = [
      {
        clue1: 'Surah pembuka Juz 29 (nomor 67), terdiri dari 30 ayat dan disebut Al-Mani’ah (penghalang azab kubur).',
        clue2: 'Asbabun Nuzul & keutamaannya diriwayatkan memberi syafaat hingga pembacanya diampuni.',
        clue3: 'Ayat pertamanya: "تَبٰرَكَ الَّذِيْ بِيَدِهِ الْمُلْكُ ۖ وَهُوَ عَلٰى كُلِّ شَيْءٍ قَدِيْرٌ ۙ"',
        options: ['Al-Qalam (Pena)', 'Al-Mulk (Kerajaan)', 'Al-Haqqah (Kenyataan)', 'Al-Jinn (Jin)'],
        correctIndex: 1,
        surahName: 'Al-Mulk',
        audioInfo: { surah: 67, ayah: 1 },
        nodeId: 'hafalan-block-67-1',
        sourceLabel: 'Dari: Kurikulum Juz 29 (Usia 12–15 th)',
      },
      {
        clue1: 'Surah ke-93 yang turun setelah terhentinya wahyu beberapa waktu untuk menghibur Nabi Muhammad ﷺ.',
        clue2: 'Mengingatkan nikmat masa kecil Nabi yang yatim lalu dilindungi, dan melarang menghardik peminta-minta.',
        clue3: 'Ayat pertamanya: "وَالضُّحٰى ۙ"',
        options: ['Asy-Syarh (Melapangkan)', 'Al-Lail (Malam)', 'Ad-Duha (Waktu Dhuha)', 'At-Tin (Buah Tin)'],
        correctIndex: 2,
        surahName: 'Ad-Duha',
        audioInfo: { surah: 93, ayah: 1 },
        nodeId: 'hafalan-block-surah-93-1',
        sourceLabel: 'Dari: Asbabun Nuzul (Usia 13–15 th)',
      },
      {
        clue1: 'Surah ke-58 yang berada di awal Juz 28, mengisahkan seorang sahabiyah (Khaulah binti Tsa’labah) yang mengadu kepada Allah.',
        clue2: 'Asbabun Nuzulnya turun menjawab doa dan gugatan Khaulah tentang hukum zihar.',
        clue3: 'Ayat pertamanya: "قَدْ سَمِعَ اللّٰهُ قَوْلَ الَّتِيْ تُجَادِلُكَ فِيْ زَوْجِهَا..."',
        options: ['Al-Mujadilah (Gugatan)', 'Al-Hasyr (Pengusiran)', 'Al-Mumtahanah (Wanita yang Diuji)', 'As-Saff (Barisan)'],
        correctIndex: 0,
        surahName: 'Al-Mujadilah',
        audioInfo: { surah: 58, ayah: 1 },
        nodeId: 'hafalan-block-58-1',
        sourceLabel: 'Dari: Kurikulum Juz 28 & Asbabun Nuzul (Usia 13–15 th)',
      },
    ];

    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const tierConfig = getAgeTierConfig(getStoredGradeYear(childId, child?.age, child?.learningLevel));
    const pool =
      tierConfig.difficulty.tajwidBand === 'mahir'
        ? [...advancedSurahItems, ...rawItems]
        : tierConfig.difficulty.tajwidBand === 'menengah'
        ? [...rawItems, ...advancedSurahItems.slice(0, 2)]
        : rawItems;

    return pool.slice(0, count);
  }

  // -----------------------------------------------------------
  // 9. DUEL & ASSESSMENTS (Adaptive from graph)
  // -----------------------------------------------------------
  static generateQuestionFromNode(node: LearningNode): DuelQuestion {
    switch (node.kind) {
      case 'tajwid_topic': {
        const tajwidTopic = TAJWID_CURRICULUM.find(
          (t) => t.id === node.topicId || t.nodeId === node.nodeId
        );
        if (tajwidTopic && tajwidTopic.quiz) {
          return {
            id: `q-node-${node.nodeId}`,
            nodeId: node.nodeId,
            category: 'Hukum Tajwid',
            question: tajwidTopic.quiz.question,
            arabicPrompt: tajwidTopic.quiz.arabicText || tajwidTopic.arabicName,
            options: tajwidTopic.quiz.options,
            correctIndex: tajwidTopic.quiz.correctIndex,
            explanation: tajwidTopic.quiz.explanation,
          };
        }
        return {
          id: `q-node-${node.nodeId}`,
          nodeId: node.nodeId,
          category: 'Hukum Tajwid',
          question: `Bagaimana kaidah tajwid pada materi "${node.title}"?`,
          arabicPrompt: node.arabic,
          options: [
            node.description || 'Kaidah tartil sesuai makhraj dan sifat huruf',
            'Dibaca samar tanpa dengung',
            'Ditekan kuat bergetar panjang',
            'Tidak berlaku dalam bacaan Rasm Utsmani',
          ],
          correctIndex: 0,
          explanation: node.description || `${node.title} dibaca sesuai kaidah tajwid shahih.`,
        };
      }

      case 'vocab_word': {
        const vocabItem = QURAN_VOCABULARY_LIST.find(
          (v) => v.id === node.nodeId || v.transliteration === node.transliteration
        );
        const distractors = [
          'Orang-orang beriman',
          'Hari kiamat yang dahsyat',
          'Cahaya petunjuk jalan lurus',
          'Surga penuh kenikmatan',
        ].filter((d) => d !== (node.translation || node.subtitle));

        const options = [
          node.translation || node.subtitle || 'Makna kata Al-Qur\'an',
          distractors[0] || 'Orang-orang beriman',
          distractors[1] || 'Hari kiamat',
          distractors[2] || 'Cahaya petunjuk',
        ].sort(() => Math.random() - 0.5);

        const correctIndex = options.indexOf(node.translation || node.subtitle || '');

        return {
          id: `q-node-${node.nodeId}`,
          nodeId: node.nodeId,
          category: 'Arti Kata',
          question: `Apa arti kosakata Al-Qur'an "${node.transliteration || node.title}"?`,
          arabicPrompt: node.arabic || vocabItem?.arabic,
          options,
          correctIndex: correctIndex >= 0 ? correctIndex : 0,
          explanation: `Kosakata ${node.transliteration || node.title} bermakna "${node.translation || node.subtitle}".`,
        };
      }

      case 'iqra_page':
      case 'iqra_letter': {
        return {
          id: `q-node-${node.nodeId}`,
          nodeId: node.nodeId,
          category: 'Sambung Ayat',
          question: `Manakah bunyi pelafalan yang tepat untuk ${node.title}?`,
          arabicPrompt: node.arabic || 'اَ - بَ',
          options: [
            node.transliteration || node.subtitle || 'Bunyi fasih tepat satu harakat',
            'Dipanjangkan dua ketukan',
            'Diberi sengau di rongga hidung',
            'Dimatikan sukun',
          ],
          correctIndex: 0,
          explanation: `${node.title}: ${node.description}`,
        };
      }

      case 'hafalan_block':
      default: {
        return {
          id: `q-node-${node.nodeId}`,
          nodeId: node.nodeId,
          category: 'Sambung Ayat',
          question: `Pada blok hafalan ${node.title}, manakah rincian ayat yang sedang dipelajari?`,
          arabicPrompt: node.arabic || 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ',
          options: [
            node.subtitle || 'Ayat terpilih dengan tartil',
            'Ayat sebelumnya',
            'Ayat pembuka surah lain',
            'Bukan bagian dari surah ini',
          ],
          correctIndex: 0,
          explanation: `Blok hafalan ini menargetkan penguatan ${node.title} (${node.subtitle}).`,
        };
      }
    }
  }

  static generateQuizFromNodes(nodes: LearningNode[], count: number = 5): DuelQuestion[] {
    const list = nodes.length > 0 ? nodes : ALL_LEARNING_NODES_LIST;
    const shuffled = [...list].sort(() => Math.random() - 0.5).slice(0, count);

    return shuffled.map((n) => this.generateQuestionFromNode(n));
  }

  static generateAdaptiveQuizForChild(
    childId?: string,
    count: number = 5
  ): { questions: DuelQuestion[]; targetNodes: LearningNode[] } {
    const graph = StorageService.getLearningGraph(childId);
    const todayStr = localDateKey();

    const dueNodes: LearningNode[] = [];
    const inProgressNodes: LearningNode[] = [];
    const availableNodes: LearningNode[] = [];

    Object.values(graph.nodes).forEach((node) => {
      const state = graph.userProgress[node.nodeId];
      if (!state) return;

      if (state.nextReviewDate && state.nextReviewDate <= todayStr && state.mastery > 0) {
        dueNodes.push(node);
      } else if (state.status === 'in_progress') {
        inProgressNodes.push(node);
      } else if (state.status === 'available') {
        availableNodes.push(node);
      }
    });

    const selectedNodes: LearningNode[] = [];

    // Spaced Repetition Due first
    while (selectedNodes.length < count && dueNodes.length > 0) {
      selectedNodes.push(dueNodes.shift()!);
    }

    // In-progress next
    while (selectedNodes.length < count && inProgressNodes.length > 0) {
      selectedNodes.push(inProgressNodes.shift()!);
    }

    // Available next
    while (selectedNodes.length < count && availableNodes.length > 0) {
      selectedNodes.push(availableNodes.shift()!);
    }

    // Fallback if needed
    if (selectedNodes.length < count) {
      const fallbackNodes = ALL_LEARNING_NODES_LIST.filter((n) => !selectedNodes.includes(n));
      const needed = count - selectedNodes.length;
      selectedNodes.push(...fallbackNodes.slice(0, needed));
    }

    const questions = selectedNodes.map((n) => this.generateQuestionFromNode(n));

    // Fallback catalog if needed
    if (questions.length < count) {
      const needed = count - questions.length;
      questions.push(...DUEL_QUESTIONS_CATALOG.slice(0, needed));
    }

    return {
      questions,
      targetNodes: selectedNodes,
    };
  }

  /**
   * Generates a calibrated duel quiz based on the intersection (irisan) of active topics
   * between two children (tajwid, vocabulary, and hafalan blocks).
   */
  static generateDuelQuizForTwoChildren(
    child1Id?: string,
    child2Id?: string,
    count: number = 5
  ): { questions: DuelQuestion[]; categoryLabel: string } {
    if (!child2Id) {
      const single = this.generateAdaptiveQuizForChild(child1Id, count);
      return {
        questions: single.questions,
        categoryLabel: 'Materi Adaptif Santri',
      };
    }

    const graph1 = StorageService.getLearningGraph(child1Id);
    const graph2 = StorageService.getLearningGraph(child2Id);

    const activeNodeIds1 = new Set(
      Object.entries(graph1.userProgress || {})
        .filter(([_, state]) => state.status === 'in_progress' || state.mastery > 0)
        .map(([id]) => id)
    );

    const activeNodeIds2 = new Set(
      Object.entries(graph2.userProgress || {})
        .filter(([_, state]) => state.status === 'in_progress' || state.mastery > 0)
        .map(([id]) => id)
    );

    // Find intersection nodes
    const intersectionNodeIds = Array.from(activeNodeIds1).filter((id) => activeNodeIds2.has(id));
    const intersectionNodes: LearningNode[] = intersectionNodeIds
      .map((id) => graph1.nodes[id] || ALL_LEARNING_NODES_MAP[id])
      .filter(Boolean);

    let finalNodes: LearningNode[] = [];
    let categoryLabel = 'Irisan Materi Bersama';

    if (intersectionNodes.length >= count) {
      // Shuffle and pick
      finalNodes = [...intersectionNodes].sort(() => Math.random() - 0.5).slice(0, count);
      categoryLabel = 'Tajwid & Hafalan Terpadu';
    } else {
      // Use intersection nodes + adaptive fill from both graphs
      finalNodes = [...intersectionNodes];
      const pool = ALL_LEARNING_NODES_LIST.filter((n) => !finalNodes.some((fn) => fn.nodeId === n.nodeId));
      const needed = count - finalNodes.length;
      finalNodes.push(...pool.slice(0, needed));
      categoryLabel = intersectionNodes.length > 0 ? 'Materi Bersama & Tantangan Tajwid' : 'Tantangan Al-Qur\'an Bersama';
    }

    const questions = finalNodes.map((n) => this.generateQuestionFromNode(n));
    return {
      questions,
      categoryLabel,
    };
  }
}
