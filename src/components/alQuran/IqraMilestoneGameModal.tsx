import { AdaptiveEloService } from '../../services/adaptiveEloService';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X,
  Star,
  Sparkles,
  Volume2,
  CheckCircle2,
  RotateCcw,
  PartyPopper,
  Zap,
  HelpCircle,
  Flame,
  Award,
  Shuffle,
  Lightbulb,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { IQRA_1_PAGES } from '../../data/iqraBook1Data';
import { IQRA_2_PAGES } from '../../data/iqraBook2Data';
import { IQRA_3_PAGES } from '../../data/iqraBook3Data';
import { IQRA_4_PAGES } from '../../data/iqraBook4Data';
import { IQRA_5_PAGES } from '../../data/iqraBook5Data';
import { IQRA_6_PAGES } from '../../data/iqraBook6Data';
import { getSurahAyahs, sanitizeWords } from '../../data/quranData';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { hasDistinctLetterOrder, shuffledLetterTiles, splitArabicLetterTiles } from '../../services/arabicLetterPuzzle';
import { SoundEffects } from '../../services/soundEffects';
import { StorageService } from '../../services/storageService';
import { getAgeTierConfig, getStoredGradeYear } from '../../services/ageCurriculumService';

export type GameMode = 'flash' | 'mystery' | 'puzzle' | 'tajwid';
export type LetterArenaPack = 'quran' | '1' | '2' | '3' | '4' | '5' | '6';

interface LetterPoolEntry {
  arabic: string;
  latin?: string;
  meaning?: string;
  sourceLabel?: string;
}

const ARENA_QURAN_WORDS: LetterPoolEntry[] = [
  { arabic: 'بِسْمِ', latin: 'Bismi', meaning: 'Dengan nama', sourceLabel: 'Al-Fatihah 1:1' },
  { arabic: 'اللّٰهِ', latin: 'Allāh', meaning: 'Allah', sourceLabel: 'Al-Fatihah 1:1' },
  { arabic: 'الْحَمْدُ', latin: 'Al-ḥamdu', meaning: 'Segala puji', sourceLabel: 'Al-Fatihah 1:2' },
  { arabic: 'مَالِكِ', latin: 'Māliki', meaning: 'Pemilik / Raja', sourceLabel: 'Al-Fatihah 1:4' },
  { arabic: 'نَعْبُدُ', latin: 'Na‘budu', meaning: 'Kami menyembah', sourceLabel: 'Al-Fatihah 1:5' },
  { arabic: 'نَسْتَعِيْنُ', latin: 'Nasta‘īn', meaning: 'Kami mohon pertolongan', sourceLabel: 'Al-Fatihah 1:5' },
  { arabic: 'أَعُوْذُ', latin: 'A‘ūżu', meaning: 'Aku berlindung', sourceLabel: 'An-Nas 114:1' },
  { arabic: 'بِرَبِّ', latin: 'Birabbi', meaning: 'Kepada Tuhan', sourceLabel: 'An-Nas 114:1' },
  { arabic: 'النَّاسِ', latin: 'An-nās', meaning: 'Manusia', sourceLabel: 'An-Nas 114:1' },
  { arabic: 'مَلِكِ', latin: 'Maliki', meaning: 'Raja', sourceLabel: 'An-Nas 114:2' },
  { arabic: 'الْفَلَقِ', latin: 'Al-falaq', meaning: 'Waktu subuh', sourceLabel: 'Al-Falaq 113:1' },
  { arabic: 'خَلَقَ', latin: 'Khalaqa', meaning: 'Yang menciptakan', sourceLabel: 'Al-Falaq 113:2' },
  { arabic: 'أَحَدٌ', latin: 'Aḥad', meaning: 'Yang Maha Esa', sourceLabel: 'Al-Ikhlas 112:1' },
  { arabic: 'الصَّمَدُ', latin: 'Aṣ-ṣamad', meaning: 'Tempat bergantung', sourceLabel: 'Al-Ikhlas 112:2' },
  { arabic: 'يَلِدْ', latin: 'Yalid', meaning: 'Beranak', sourceLabel: 'Al-Ikhlas 112:3' },
  { arabic: 'الْكَوْثَرَ', latin: 'Al-kauṡar', meaning: 'Nikmat yang banyak', sourceLabel: 'Al-Kautsar 108:1' },
  { arabic: 'فَصَلِّ', latin: 'Faṣalli', meaning: 'Maka dirikanlah shalat', sourceLabel: 'Al-Kautsar 108:2' },
  { arabic: 'الْعَصْرِ', latin: 'Al-‘aṣr', meaning: 'Demi masa / waktu', sourceLabel: 'Al-Asr 103:1' },
  { arabic: 'قُلْ', latin: 'Qul', meaning: 'Katakanlah', sourceLabel: 'Al-Ikhlas 112:1' },
  { arabic: 'رَبِّيْ', latin: 'Rabbī', meaning: 'Tuhanku', sourceLabel: 'Surah Pilihan' },
];

const PACK_OPTIONS: Array<{ id: LetterArenaPack; label: string }> = [
  { id: 'quran', label: '🕌 Kata Al-Qur’an' },
  { id: '1', label: '📖 Jilid 1' },
  { id: '2', label: '🔗 Jilid 2' },
  { id: '3', label: '✨ Jilid 3' },
  { id: '4', label: '⚡ Jilid 4' },
  { id: '5', label: '🌊 Jilid 5' },
  { id: '6', label: '💎 Jilid 6' },
];

interface IqraMilestoneGameModalProps {
  isOpen: boolean;
  initialMode?: GameMode;
  arenaMode?: boolean;
  onClose: () => void;
  activeJilid: string; // '1' | '2' | '3' | '4' | '5' | '6'
  pageNumber: number;
  childId: string;
  onEarnReward: (stars: number, xp: number, context?: { pack: string; score: number }) => number | void;
  speakArabic: (text: string) => void;
}

interface QuestionItem {
  prompt: string;
  targetArabic: string;
  targetLatin?: string;
  targetMeaning?: string;
  options: { arabic: string; latin?: string }[];
  correctIndex: number;
  explanation?: string;
  puzzleParts?: string[]; // For word assemble game
  nodeId: string;
  sourceLabel: string;
}

export const IqraMilestoneGameModal: React.FC<IqraMilestoneGameModalProps> = ({
  isOpen,
  initialMode,
  arenaMode = false,
  onClose,
  activeJilid,
  pageNumber,
  childId,
  onEarnReward,
  speakArabic,
}) => {
  const reducedMotion = useReducedMotion();
  // Determine default recommended game based on milestone page
  const defaultMode: GameMode = useMemo(() => {
    if (initialMode) return initialMode;
    const mod = pageNumber % 20;
    if (mod === 5) return 'flash';
    if (mod === 10) return 'mystery';
    if (mod === 15) return 'puzzle';
    return 'tajwid';
  }, [pageNumber, initialMode]);

  const [activeMode, setActiveMode] = useState<GameMode>(defaultMode);
  const defaultPackForAge: LetterArenaPack = useMemo(() => {
    if (!arenaMode) {
      return (['1', '2', '3', '4', '5', '6'].includes(activeJilid) ? activeJilid : '1') as LetterArenaPack;
    }
    const child = childId ? StorageService.getChildren().find((c) => c.id === childId) : undefined;
    const year = getStoredGradeYear(childId, child?.age, child?.learningLevel);
    const tier = getAgeTierConfig(year);
    if (tier.year === 1) return '1';
    if (tier.year === 2) return '2';
    if (tier.year === 3) return '3';
    if (tier.year === 4) return '4';
    if (tier.year === 5) return '5';
    if (tier.year === 6) return '6';
    return 'quran';
  }, [arenaMode, activeJilid, childId]);
  const [selectedPack, setSelectedPack] = useState<LetterArenaPack>(defaultPackForAge);
  const [liveQuranWords, setLiveQuranWords] = useState<LetterPoolEntry[]>(ARENA_QURAN_WORDS);
  const [currentRound, setCurrentRound] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState<boolean>(false);
  const [isGameFinished, setIsGameFinished] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [customParts, setCustomParts] = useState<string[] | null>(null);
  const [sessionSeed, setSessionSeed] = useState<number>(0);

  // For Puzzle Game Mode (assembled user parts)
  const [assembledParts, setAssembledParts] = useState<number[]>([]);
  const assembledRef = useRef<number[]>([]);
  const answeredRef = useRef(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropZone = useRef<HTMLDivElement>(null);
  const gameBody = useRef<HTMLDivElement>(null);
  const modeTabs = useRef<HTMLDivElement>(null);
  const packTabs = useRef<HTMLDivElement>(null);
  const draggedRef = useRef(false);
  const [answerCorrect, setAnswerCorrect] = useState<boolean | null>(null);
  const [earnedXp, setEarnedXp] = useState(0);
  useEffect(() => () => { if (advanceTimer.current) clearTimeout(advanceTimer.current); }, []);
  useEffect(() => { if (!isOpen && advanceTimer.current) clearTimeout(advanceTimer.current); }, [isOpen]);

  // Hydrate canonical Quran words dynamically in Arena mode so kids get fresh Juz 30 & Al-Fatihah words.
  useEffect(() => {
    if (!isOpen || !arenaMode || selectedPack !== 'quran') return;
    let cancelled = false;
    const surahIds = [1, 114, 113, 112, 108, 103];
    Promise.all(surahIds.map((num) => getSurahAyahs(num).catch(() => []))).then((collections) => {
      if (cancelled) return;
      const merged = new Map<string, LetterPoolEntry>();
      ARENA_QURAN_WORDS.forEach((entry) => merged.set(entry.arabic.replace(/\s+/gu, ''), entry));
      collections.forEach((ayahs, idx) => {
        const surahNumber = surahIds[idx];
        const surahName = SURAHS_METADATA.find((s) => s.number === surahNumber)?.nameLatin || `Surah ${surahNumber}`;
        ayahs.forEach((ayah) => {
          sanitizeWords(ayah.words, ayah.arabicText).forEach((word) => {
            const cleaned = word.arabic.replace(/[\u06D6-\u06ED\s]+/gu, '').trim();
            const tileCount = splitArabicLetterTiles(cleaned).length;
            if (cleaned && tileCount >= 2 && tileCount <= 6 && hasDistinctLetterOrder(cleaned)) {
              if (!merged.has(cleaned)) {
                merged.set(cleaned, {
                  arabic: cleaned,
                  latin: word.transliteration || undefined,
                  meaning: word.translation || (ayah.translationId ? `Ayat: ${ayah.translationId}` : undefined),
                  sourceLabel: `${surahName} ${surahNumber}:${ayah.ayahNumber}`,
                });
              }
            }
          });
        });
      });
      if (!cancelled && merged.size > ARENA_QURAN_WORDS.length) {
        setLiveQuranWords(Array.from(merged.values()));
      }
    });
    return () => { cancelled = true; };
  }, [isOpen, arenaMode, selectedPack]);

  const effectiveJilid = arenaMode ? (selectedPack === 'quran' ? activeJilid : selectedPack) : activeJilid;

  // Collect pool of items from the selected Arena pack or the 5 preceding pages of current Jilid
  const questionPool = useMemo<LetterPoolEntry[]>(() => {
    if (arenaMode && selectedPack === 'quran') {
      return liveQuranWords;
    }

    let pages = IQRA_1_PAGES;
    if (effectiveJilid === '2') pages = IQRA_2_PAGES;
    if (effectiveJilid === '3') pages = IQRA_3_PAGES;
    if (effectiveJilid === '4') pages = IQRA_4_PAGES;
    if (effectiveJilid === '5') pages = IQRA_5_PAGES;
    if (effectiveJilid === '6') pages = IQRA_6_PAGES;

    const relevantPages = arenaMode
      ? pages
      : pages.filter((p) => p.pageNumber >= Math.max(1, pageNumber - 4) && p.pageNumber <= pageNumber);

    const allItems: LetterPoolEntry[] = [];
    relevantPages.forEach((p) => {
      p.rows.forEach((r) => {
        r.items.forEach((item) => {
          if (item.arabic && item.arabic.trim().length > 0 && !item.arabic.includes('=')) {
            allItems.push({
              arabic: item.arabic.trim(),
              latin: item.latin,
              sourceLabel: arenaMode ? `Iqra’ Jilid ${effectiveJilid} · Hal. ${p.pageNumber}` : undefined,
            });
          }
        });
      });
    });

    if (allItems.length < 4) {
      allItems.push(
        { arabic: 'أَ بَ', latin: 'A Ba' },
        { arabic: 'بَ تَ', latin: 'Ba Ta' },
        { arabic: 'تَ ثَ', latin: 'Ta Tsa' },
        { arabic: 'أَ تَ جَ', latin: 'A Ta Ja' }
      );
    }

    const seen = new Set<string>();
    return allItems.filter((entry) => {
      if (seen.has(entry.arabic)) return false;
      seen.add(entry.arabic);
      return true;
    });
  }, [arenaMode, selectedPack, liveQuranWords, effectiveJilid, pageNumber]);

  // Generate 5 structured questions based on mode
  const questions: QuestionItem[] = useMemo(() => {
    if (questionPool.length < 4) return [];

    const generated: QuestionItem[] = [];
    const distinctLengthWords = questionPool.filter((item) => {
      const n = splitArabicLetterTiles(item.arabic).length;
      return n >= 2 && n <= 7 && hasDistinctLetterOrder(item.arabic);
    });
    const suitableWords = questionPool.filter((item) => {
      const n = splitArabicLetterTiles(item.arabic).length;
      return n >= 2 && n <= 8;
    });
    const sourcePool =
      activeMode === 'puzzle'
        ? distinctLengthWords.length >= 4
          ? distinctLengthWords
          : suitableWords.length
          ? suitableWords
          : questionPool
        : questionPool;

    const poolCopy = AdaptiveEloService.selectAdaptiveItems(
      sourcePool.map((item) => ({
        ...item,
        id: `iqra:${arenaMode ? `arena-${selectedPack}` : `iqra-${effectiveJilid}-p${pageNumber}`}:${item.arabic}`,
      })),
      AdaptiveEloService.getChildElo(childId).rating, 5
    );

    for (let i = 0; i < 5; i++) {
      const target = poolCopy[i % poolCopy.length];
      const distractors = questionPool
        .filter((item) => item.arabic !== target.arabic)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);

      const allOptions = [target, ...distractors].sort(() => Math.random() - 0.5);
      const correctIdx = allOptions.findIndex((opt) => opt.arabic === target.arabic);

      // Tailored prompts according to game mode
      let prompt = `Dengarkan dan temukan bacaan:`;
      let puzzleParts: string[] | undefined = undefined;

      if (activeMode === 'flash') {
        prompt = `Tunjuk Cepat! Manakah kotak yang berbunyi seperti ini:`;
      } else if (activeMode === 'mystery') {
        prompt = `Buka Peti Rahasia! Dengarkan suara lalu pilih peti yang tepat:`;
      } else if (activeMode === 'puzzle') {
        prompt =
          arenaMode && selectedPack === 'quran'
            ? `Susun huruf menjadi kata Al-Qur’an yang benar:`
            : `Susun potongan huruf berikut menjadi kata yang benar:`;
        puzzleParts = shuffledLetterTiles(target.arabic);
      } else if (activeMode === 'tajwid') {
        if (arenaMode && selectedPack === 'quran') prompt = `Detektif Al-Qur’an: Temukan lafaz yang tepat:`;
        else if (effectiveJilid === '1') prompt = `Detektif Hijaiyah: Temukan huruf yang cocok:`;
        else if (effectiveJilid === '2') prompt = `Detektif Huruf Sambung: Manakah bacaan yang tepat:`;
        else if (effectiveJilid === '3') prompt = `Detektif Kasrah & Dhommah: Temukan bacaan ini:`;
        else if (effectiveJilid === '4') prompt = `Detektif Sukun & Qalqalah: Temukan bacaan ini:`;
        else if (effectiveJilid === '5') prompt = `Detektif Alif Lam & Waqaf: Temukan bacaan ini:`;
        else prompt = `Detektif Nun/Mim Mati & Tajwid: Temukan bacaan ini:`;
      }

      generated.push({
        prompt,
        targetArabic: target.arabic,
        targetLatin: target.latin,
        targetMeaning: target.meaning,
        options: allOptions,
        correctIndex: correctIdx,
        puzzleParts,
        nodeId: arenaMode ? `arena-${selectedPack}` : `iqra-${effectiveJilid}-p${pageNumber}`,
        sourceLabel:
          target.sourceLabel ||
          (arenaMode ? `Iqra’ Jilid ${effectiveJilid}` : `Dari: Iqra' Jilid ${effectiveJilid} · Halaman ${pageNumber}`),
      });
    }

    return generated;
  }, [questionPool, activeMode, arenaMode, selectedPack, effectiveJilid, pageNumber, childId, sessionSeed]);

  const currentQ = questions[currentRound] || questions[0];
  const activePuzzleParts = customParts ?? currentQ?.puzzleParts;

  useEffect(() => {
    const tabs = modeTabs.current;
    const tab = tabs?.querySelector<HTMLElement>(`[data-mode="${activeMode}"]`);
    if (tabs && tab) {
      const a = tabs.getBoundingClientRect(), b = tab.getBoundingClientRect();
      tabs.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
    }
  }, [activeMode, isOpen]);

  useEffect(() => {
    const tabs = packTabs.current;
    const tab = tabs?.querySelector<HTMLElement>(`[data-pack="${selectedPack}"]`);
    if (tabs && tab) {
      const a = tabs.getBoundingClientRect(), b = tab.getBoundingClientRect();
      tabs.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
    }
  }, [selectedPack, isOpen]);

  // Auto-pronounce target sound when round changes
  useEffect(() => {
    if (isOpen && currentQ && !isGameFinished) {
      const timer = setTimeout(() => {
        speakArabic(currentQ.targetArabic);
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [isOpen, currentRound, currentQ, activeMode, isGameFinished, speakArabic]);

  const resetRound = useCallback(() => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
    answeredRef.current = false;
    assembledRef.current = [];
    setSelectedOption(null);
    setIsAnswered(false);
    setAnswerCorrect(null);
    setAssembledParts([]);
    setShowHint(false);
    setCustomParts(null);
    if (gameBody.current) gameBody.current.scrollTop = 0;
  }, []);

  const handleStartGameMode = (mode: GameMode) => {
    resetRound();
    setActiveMode(mode);
    setCurrentRound(0);
    setScore(0);
    setEarnedXp(0);
    setStreak(0);
    setIsGameFinished(false);
    setSessionSeed((s) => s + 1);
  };

  const handleSelectPack = (pack: LetterArenaPack) => {
    if (pack === selectedPack) return;
    SoundEffects.playClickSound();
    resetRound();
    setSelectedPack(pack);
    setCurrentRound(0);
    setScore(0);
    setEarnedXp(0);
    setStreak(0);
    setIsGameFinished(false);
    setSessionSeed((s) => s + 1);
  };

  useEffect(() => {
    if (isOpen) handleStartGameMode(defaultMode);
    else resetRound();
  }, [isOpen, childId, activeJilid, pageNumber, defaultMode]);

  const finishAnswer = (isCorrect: boolean) => {
    if (answeredRef.current || !isOpen || !currentQ) return;
    answeredRef.current = true;
    setIsAnswered(true);
    setAnswerCorrect(isCorrect);
    setScore(s => s + (isCorrect ? 1 : 0));
    setStreak(st => isCorrect ? st + 1 : 0);
    if (isCorrect) {
      SoundEffects.playCorrectSound();
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        try { confetti({ particleCount: 28, spread: 55, origin: { y: 0.7 }, disableForReducedMotion: true }); } catch {}
      }
    } else {
      SoundEffects.playWrongSound();
    }
    if (currentQ.nodeId && childId) AdaptiveEloService.recordAnswerResult(childId, {
      itemId: `iqra:${currentQ.nodeId}:${currentQ.targetArabic}`,
      nodeId: currentQ.nodeId, isCorrect, category: 'iqra',
    });
    advanceTimer.current = setTimeout(() => {
      if (currentRound + 1 < questions.length) {
        setCurrentRound(r => r + 1);
        resetRound();
      } else {
        setIsGameFinished(true);
        const finalStars = score + (isCorrect ? 1 : 0);
        const finalPct = Math.round(finalStars / questions.length * 100);
        if (arenaMode) {
          if (finalStars > 0) {
            SoundEffects.playRewardSound();
            const awarded = onEarnReward(finalStars, finalStars * 10, { pack: selectedPack, score: finalStars });
            setEarnedXp(typeof awarded === 'number' ? awarded : finalStars * 10);
          }
        } else if (finalPct >= 70 && !StorageService.isIqraMilestonePassed(childId, activeJilid, pageNumber)) {
          SoundEffects.playRewardSound();
          StorageService.setIqraMilestonePassed(childId, activeJilid, pageNumber, finalPct);
          const awarded = onEarnReward(finalStars, finalStars * 10, { pack: activeJilid, score: finalStars });
          setEarnedXp(typeof awarded === 'number' ? awarded : finalStars * 10);
        }
      }
    }, 1400);
  };

  const handleSelectOption = (idx: number) => {
    if (answeredRef.current || !currentQ) return;
    setSelectedOption(idx);
    finishAnswer(idx === currentQ.correctIndex);
  };

  const handlePuzzlePartClick = (index: number) => {
    if (answeredRef.current || assembledRef.current.includes(index) || !activePuzzleParts) return;
    SoundEffects.playClickSound();
    const next = [...assembledRef.current, index];
    assembledRef.current = next;
    setAssembledParts(next);
    if (next.length === activePuzzleParts.length) {
      const joined = next.map(i => activePuzzleParts[i]).join('');
      finishAnswer(joined === currentQ.targetArabic.replace(/\s+/gu, ''));
    }
  };

  const handleRemovePlacedAt = (position: number) => {
    if (answeredRef.current) return;
    SoundEffects.playClickSound();
    const next = assembledRef.current.filter((_, idx) => idx !== position);
    assembledRef.current = next;
    setAssembledParts(next);
  };

  const handleReshuffleParts = () => {
    if (answeredRef.current || !currentQ || assembledRef.current.length > 0) return;
    SoundEffects.playClickSound();
    setCustomParts(shuffledLetterTiles(currentQ.targetArabic));
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        role="dialog" aria-modal="true" aria-label={arenaMode ? 'Arena Susun Huruf Al-Qur’an' : 'Zona permainan Iqra'}
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      >
        <motion.div
          initial={{ scale: 0.92, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.92, y: 20 }}
          className="bg-white rounded-3xl max-w-xl w-full max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl border-2 border-indigo-300 relative"
        >
          {/* Top Banner Header */}
          <div className={`p-3 sm:p-4 [@media(max-height:500px)]:py-2 text-white flex items-center justify-between shrink-0 shadow-sm ${
            arenaMode
              ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600'
              : 'bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600'
          }`}>
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
              <div className="w-10 h-10 sm:w-11 sm:h-11 [@media(max-height:500px)]:hidden shrink-0 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-2xl shadow-inner border border-white/30">
                {arenaMode ? '🧩' : '🎮'}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black text-[10px] uppercase tracking-wider">
                    {arenaMode ? 'Arena Susun Huruf ⭐' : 'Milestone Tiap 5 Halaman ⭐'}
                  </span>
                  <span className="text-xs font-bold text-indigo-100">
                    {arenaMode
                      ? selectedPack === 'quran'
                        ? 'Kata Al-Qur’an (Juz Amma)'
                        : `Iqra’ Jilid ${selectedPack}`
                      : `Halaman ${pageNumber} (Jilid ${activeJilid})`}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black font-heading leading-tight mt-0.5 truncate">
                  {arenaMode ? 'Susun Huruf Al-Qur’an' : 'Taman Tantangan Iqra'}
                </h3>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Tutup zona game"
              className="w-11 h-11 min-w-11 min-h-11 shrink-0 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Arena Level / Pack Selector */}
          {arenaMode && (
            <div
              ref={packTabs}
              aria-label="Pilihan materi susun huruf"
              className="px-2.5 py-1.5 bg-slate-50 border-b border-indigo-100 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0"
            >
              {PACK_OPTIONS.map((pack) => {
                const isPackActive = selectedPack === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    data-pack={pack.id}
                    onClick={() => handleSelectPack(pack.id)}
                    className={`flex-none shrink-0 min-h-11 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap border ${
                      isPackActive
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    {pack.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Game Modes Selector Tabs */}
          <div ref={modeTabs} className="p-1.5 sm:p-2 bg-indigo-50/70 border-b border-indigo-100 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {[
              { id: 'flash', label: '⚡ Tunjuk Kilat', icon: Zap },
              { id: 'mystery', label: '🕵️ Peti Misteri', icon: HelpCircle },
              { id: 'puzzle', label: '🧩 Susun Huruf', icon: Sparkles },
              { id: 'tajwid', label: arenaMode && selectedPack === 'quran' ? '🎯 Detektif Lafaz' : '🎯 Detektif Tajwid', icon: Award },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  data-mode={tab.id}
                  onClick={() => handleStartGameMode(tab.id as GameMode)}
                  className={`flex-none shrink-0 min-h-11 min-w-[110px] py-1.5 px-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-500/25 scale-[1.02]'
                      : 'text-indigo-900/70 hover:text-indigo-900 hover:bg-indigo-100/60'
                  }`}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Game Body */}
          <div ref={gameBody} className="p-3 sm:p-5 overflow-y-auto flex-1 space-y-3">
            {!isGameFinished ? (
              <>
                {/* Score & Streak Header (non-sticky so small/landscape screens never obscure audio/drop controls) */}
                <div className="flex flex-wrap gap-2 items-center justify-between bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-600">
                      Ronde {currentRound + 1} dari 5
                    </span>
                    <div className="flex gap-1">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <div
                          key={i}
                          className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            i < currentRound
                              ? 'bg-emerald-500 text-white'
                              : i === currentRound
                              ? 'bg-indigo-600 text-white ring-2 ring-indigo-300'
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {i + 1}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 text-amber-600 font-black text-xs">
                      <Star size={15} className="fill-amber-400 text-amber-500" />
                      <span>{score} Bintang</span>
                    </div>
                    {streak > 1 && (
                      <div className="flex items-center gap-1 text-orange-600 font-black text-xs bg-orange-100 px-2 py-0.5 rounded-full animate-bounce">
                        <Flame size={14} className="fill-orange-500" />
                        <span>Streak {streak}x!</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Question Prompt Box */}
                {currentQ && (
                  <div className="text-center space-y-2 py-0.5">
                    {currentQ.sourceLabel && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold border border-emerald-200 shadow-xs">
                        <Sparkles size={12} className="text-emerald-600" />
                        <span>{currentQ.sourceLabel}</span>
                      </div>
                    )}
                    <div className="text-xs sm:text-sm font-bold text-slate-700">
                      {currentQ.prompt}
                    </div>

                    {/* Spoken target button + optional Hint button */}
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <motion.button
                        type="button"
                        onClick={() => speakArabic(currentQ.targetArabic)}
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.96 }}
                        className="inline-flex min-h-11 items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 text-amber-950 font-black text-xs sm:text-sm shadow-md shadow-amber-400/30 cursor-pointer border-2 border-amber-200"
                      >
                        <Volume2 size={17} className="animate-pulse" />
                        <span>Putar Ulang Suara 🔊</span>
                      </motion.button>

                      {(currentQ.targetMeaning || currentQ.targetLatin) && (
                        <button
                          type="button"
                          onClick={() => {
                            SoundEffects.playClickSound();
                            setShowHint((prev) => !prev);
                          }}
                          className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-900 font-bold text-xs border border-sky-200 cursor-pointer transition-colors"
                        >
                          <Lightbulb size={15} className="text-amber-500" />
                          <span>{showHint ? 'Tutup Petunjuk' : 'Petunjuk'}</span>
                        </button>
                      )}
                    </div>

                    {showHint && (currentQ.targetMeaning || currentQ.targetLatin) && (
                      <div className="inline-block rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-950">
                        {currentQ.targetLatin ? <span>Baca: <strong>{currentQ.targetLatin}</strong></span> : null}
                        {currentQ.targetLatin && currentQ.targetMeaning ? <span> · </span> : null}
                        {currentQ.targetMeaning ? <span>Arti: “{currentQ.targetMeaning}”</span> : null}
                      </div>
                    )}
                  </div>
                )}

                {/* Render Mode 1, 2, 4 (Multiple Choice Cards) */}
                {activeMode !== 'puzzle' && currentQ && (
                  <div className="grid grid-cols-2 gap-3 pt-1" dir="rtl">
                    {currentQ.options.map((option, idx) => {
                      const isChosen = selectedOption === idx;
                      const isCorrect = idx === currentQ.correctIndex;

                      let cardStyle =
                        'bg-white hover:bg-indigo-50/60 border-slate-200 hover:border-indigo-400 text-slate-800 shadow-2xs';

                      if (isAnswered) {
                        if (isCorrect) {
                          cardStyle =
                            'bg-emerald-50 border-emerald-500 text-emerald-950 ring-3 ring-emerald-400/50 scale-[1.02] shadow-md';
                        } else if (isChosen) {
                          cardStyle =
                            'bg-red-50 border-red-400 text-red-950 opacity-70';
                        } else {
                          cardStyle = 'bg-slate-50 border-slate-200 opacity-40';
                        }
                      }

                      return (
                        <motion.button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectOption(idx)}
                          disabled={isAnswered}
                          whileHover={!isAnswered ? { scale: 1.02 } : {}}
                          whileTap={!isAnswered ? { scale: 0.98 } : {}}
                          className={`p-4 rounded-2xl border-2 text-center transition-all cursor-pointer select-none relative overflow-hidden min-h-[72px] flex flex-col items-center justify-center ${cardStyle}`}
                        >
                          {/* Chest Icon for Mystery Mode */}
                          {activeMode === 'mystery' && !isAnswered && (
                            <div className="text-xl mb-1 text-center" dir="ltr">
                              🎁
                            </div>
                          )}

                          <div className="font-quran text-2xl sm:text-3xl font-bold leading-normal">
                            {option.arabic}
                          </div>

                          {isAnswered && isCorrect && (
                            <motion.div
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              className="absolute top-2 left-2 text-emerald-600"
                              dir="ltr"
                            >
                              <CheckCircle2 size={18} />
                            </motion.div>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>
                )}

                {/* Render Mode 3 (Puzzle Word Assembly) */}
                {activeMode === 'puzzle' && currentQ && activePuzzleParts && (
                  <div className="space-y-3 pt-1" data-letter-puzzle>
                    <div className="flex items-center gap-2.5 rounded-2xl bg-indigo-50 p-3 text-indigo-950 border border-indigo-100">
                      <span className="text-2xl shrink-0" aria-hidden="true">🧩</span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold">Bantu Lumi merangkai huruf dari kanan ke kiri!</p>
                        <p className="text-[11px] text-indigo-800">Seret atau ketuk kartu huruf; ketuk huruf tersusun jika ingin melepasnya.</p>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 items-stretch">
                      <div
                        ref={dropZone}
                        data-letter-drop
                        className={`min-h-28 rounded-2xl border-2 border-dashed p-3 text-center transition-colors flex flex-col justify-center ${
                          answerCorrect === true
                            ? 'border-emerald-400 bg-emerald-50'
                            : answerCorrect === false
                            ? 'border-amber-400 bg-amber-50'
                            : 'border-indigo-300 bg-indigo-50/50'
                        }`}
                      >
                        <p className="mb-2 text-xs font-bold text-indigo-800">
                          Susunanmu · {assembledParts.length}/{activePuzzleParts.length}
                        </p>
                        <div className="flex min-h-14 flex-wrap items-center justify-center gap-2" dir="rtl" aria-label="Huruf yang disusun">
                          {assembledParts.map((index, position) => (
                            <motion.button
                              type="button"
                              disabled={isAnswered}
                              onClick={() => handleRemovePlacedAt(position)}
                              initial={reducedMotion ? false : { scale: 0.8 }}
                              animate={{ scale: 1 }}
                              key={`${index}-${position}`}
                              aria-label={`Lepas huruf ${activePuzzleParts[index]}`}
                              className="inline-flex min-h-14 min-w-12 items-center justify-center rounded-xl border-2 border-indigo-300 bg-white px-3 font-quran text-3xl text-indigo-950 shadow-sm cursor-pointer disabled:cursor-default hover:border-rose-300"
                              data-letter-position={position}
                            >
                              {activePuzzleParts[index]}
                            </motion.button>
                          ))}
                          {Array.from({ length: Math.max(0, activePuzzleParts.length - assembledParts.length) }).map((_, emptyIdx) => (
                            <span
                              key={`slot-${emptyIdx}`}
                              aria-hidden="true"
                              className={`inline-flex min-h-14 min-w-12 items-center justify-center rounded-xl border-2 border-dashed px-3 text-xs font-bold ${
                                emptyIdx === 0 && !isAnswered
                                  ? 'border-amber-400 bg-amber-50/80 text-amber-700 animate-pulse'
                                  : 'border-indigo-200 bg-white/60 text-indigo-300'
                              }`}
                            >
                              {emptyIdx === 0 && assembledParts.length === 0 ? '✨' : '•'}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2.5 py-2 rounded-2xl bg-slate-50/70 border border-slate-100 px-2" dir="rtl" aria-label="Kartu huruf">
                        {activePuzzleParts.map((part, index) => (
                          <motion.button
                            key={`${currentRound}-${index}-${part}`}
                            type="button"
                            data-letter-index={index}
                            disabled={isAnswered || assembledParts.includes(index)}
                            drag={!isAnswered && !assembledParts.includes(index)}
                            dragSnapToOrigin
                            dragMomentum={false}
                            dragTransition={{ bounceStiffness: 900, bounceDamping: 50 }}
                            onDragStart={() => { draggedRef.current = true; }}
                            onDragEnd={(_, info) => {
                              const r = dropZone.current?.getBoundingClientRect();
                              if (r && info.point.x >= r.left && info.point.x <= r.right && info.point.y >= r.top && info.point.y <= r.bottom) handlePuzzlePartClick(index);
                              setTimeout(() => { draggedRef.current = false; }, 0);
                            }}
                            onClick={() => { if (!draggedRef.current) handlePuzzlePartClick(index); }}
                            whileDrag={{ scale: reducedMotion ? 1 : 1.1, zIndex: 50 }}
                            whileTap={{ scale: 0.96 }}
                            className="flex min-h-16 min-w-14 touch-none select-none items-center justify-center rounded-2xl border-2 border-indigo-300 bg-gradient-to-b from-white to-indigo-100 px-4 py-2 font-quran text-3xl text-indigo-950 shadow-[0_4px_0_#a5b4fc] disabled:opacity-30 disabled:shadow-none cursor-grab active:cursor-grabbing"
                          >
                            {part}
                          </motion.button>
                        ))}
                      </div>
                    </div>

                    <motion.div key={String(answerCorrect)} initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} role="status" aria-live="polite" className="min-h-10 text-center text-sm font-bold text-indigo-900">
                      {answerCorrect === true ? (
                        <span>
                          🌟 Masyaallah, hurufnya tersusun tepat!
                          {currentQ.targetMeaning ? <span className="block text-xs font-semibold text-emerald-700 mt-0.5">“{currentQ.targetMeaning}”</span> : null}
                        </span>
                      ) : answerCorrect === false ? (
                        <span>
                          🌱 Yuk, kenali lagi: <span className="font-quran text-2xl" dir="rtl">{currentQ.targetArabic}</span>
                        </span>
                      ) : (
                        'Yuk, rangkai satu per satu!'
                      )}
                    </motion.div>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={isAnswered || !assembledParts.length}
                        onClick={() => {
                          SoundEffects.playClickSound();
                          assembledRef.current = assembledRef.current.slice(0, -1);
                          setAssembledParts([...assembledRef.current]);
                        }}
                        className="flex min-h-11 items-center gap-2 rounded-xl bg-slate-100 hover:bg-slate-200 px-4 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        <RotateCcw size={14} /> Ambil huruf terakhir
                      </button>

                      <button
                        type="button"
                        disabled={isAnswered || assembledParts.length > 0}
                        onClick={handleReshuffleParts}
                        className="flex min-h-11 items-center gap-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 px-4 text-xs font-bold text-indigo-800 disabled:opacity-40 cursor-pointer"
                      >
                        <Shuffle size={14} /> Acak kartu
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Victory Screen */
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="text-center space-y-4 py-4"
              >
                {(() => {
                  const pct = Math.round((score / 5) * 100);
                  const isPassed = pct >= 70;

                  return (
                    <>
                      <div className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center text-4xl shadow-xl animate-bounce ${
                        isPassed
                          ? 'bg-gradient-to-tr from-amber-400 via-amber-500 to-orange-500 text-amber-950 shadow-amber-400/40'
                          : 'bg-gradient-to-tr from-sky-400 to-indigo-500 text-white shadow-indigo-400/40'
                      }`}>
                        {isPassed ? '🏆' : '🌱'}
                      </div>

                      <div className="space-y-1">
                        <span className={`px-3 py-1 rounded-full font-black text-xs uppercase tracking-wider ${
                          isPassed
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}>
                          {arenaMode
                            ? isPassed ? '🎉 Tantangan Selesai!' : '💪 Semangat Berlatih!'
                            : isPassed ? '🎉 Gerbang Milestone Terbuka!' : '💪 Sedikit Lagi Lulus!'}
                        </span>
                        <h3 className="text-2xl font-black text-[#164C68] font-heading mt-2">
                          {isPassed ? 'Luar Biasa, Ananda Lulus!' : 'Semangat, Coba Lagi Yuk!'}
                        </h3>
                        <p className="text-xs text-[#627D98] max-w-sm mx-auto">
                          {arenaMode
                            ? `Skor ${score} dari 5 soal (${pct}%). Terus asah ketelitian huruf & kata Al-Qur’an bersama Lumi!`
                            : isPassed
                            ? `Nilai ${pct}% (Lulus ≥70%). Halaman selanjutnya kini telah terbuka bebas untuk dijelajahi!`
                            : `Nilai kamu ${pct}% (Ambang lulus gerbang: 70%). Tenang, kamu bisa mengulang tanpa penalti bintang!`}
                        </p>
                      </div>

                      {/* Reward Card */}
                      <div className={`border-2 rounded-3xl p-4 max-w-sm mx-auto text-left space-y-2 ${
                        isPassed ? 'bg-amber-50 border-amber-200' : 'bg-sky-50 border-sky-200'
                      }`}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700">Skor Tantangan:</span>
                          <span className="text-base font-black text-amber-700">
                            {score} dari 5 Benar ({pct}%)
                          </span>
                        </div>
                        {!arenaMode && (
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700">Status Gerbang:</span>
                            <span className={`text-xs font-black px-2 py-0.5 rounded-md ${
                              isPassed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {isPassed ? '✓ Terbuka (≥70%)' : '🔒 Belum Terbuka (<70%)'}
                            </span>
                          </div>
                        )}
                        {(isPassed || (arenaMode && score > 0)) && (
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-amber-900">Bonus XP Santri:</span>
                            <span className="text-base font-black text-emerald-600">
                              {earnedXp ? `+${earnedXp} XP 🌟` : 'Latihan ulang tercatat'}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 max-w-sm mx-auto pt-2">
                        <button
                          onClick={() => handleStartGameMode(activeMode)}
                          className="flex-1 min-h-11 py-3 px-4 rounded-2xl bg-indigo-100 hover:bg-indigo-200 text-indigo-900 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <RotateCcw size={15} />
                          <span>{isPassed ? 'Main Lagi' : 'Ulangi (Bebas Penalti)'}</span>
                        </button>

                        <button
                          onClick={onClose}
                          className="flex-1 min-h-11 py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-xs shadow-md shadow-emerald-500/25 flex items-center justify-center gap-1.5 cursor-pointer transition-all hover:scale-102"
                        >
                          <PartyPopper size={15} />
                          <span>{arenaMode ? 'Kembali ke Arena 🚀' : isPassed ? 'Lanjut Mengaji 🚀' : 'Kembali'}</span>
                        </button>
                      </div>
                    </>
                  );
                })()}
              </motion.div>
            )}
          </div>

          {/* Footer Info */}
          <div className="p-3 bg-slate-50 border-t border-slate-100 text-center text-[11px] text-slate-500 font-medium shrink-0">
            {arenaMode
              ? 'Pilih materi Kata Al-Qur’an atau Iqra’ Jilid 1–6 di bagian atas untuk variasi latihan 🌟'
              : 'Mini-Game ceria hadir tiap 5 halaman untuk menjaga semangat & rasa penasaran santri 🌟'}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
