import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  CheckCircle2,
  Volume2,
  Star,
  ArrowLeft,
} from 'lucide-react';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { getSurahAyahs } from '../../data/quranData';
import { RECITERS } from '../../data/recitersData';
import {
  QuranAudioPlayer,
  PlaybackState,
  AudioProgressInfo,
  GlobalAudioManager,
  getActiveWordIndexFromProgress,
} from '../../services/audioService';
import { StorageService } from '../../services/storageService';
import { AyahData, MemorizationBlock, AchievementBadge } from '../../types';
import { ArabicText } from '../common/ArabicText';
import { Button } from '../common/Button';
import { RewardModal } from '../common/RewardModal';
import { ZiadahSessionCelebration } from './ZiadahSessionCelebration';
import { CompanionService } from '../../services/companionService';
import { SubtleCompanionReaction } from '../companion/SubtleCompanionReaction';
import { getDeterministicHiddenIndices } from '../../services/murojaahHiding';
import confetti from 'canvas-confetti';

interface ZiadahPlayerProps {
  childId: string;
  surahNumber: number;
  selectedBlocks: MemorizationBlock[];
  ayahRepeats: number;
  blockRepeats: number;
  onFinishSession: () => void;
  onBack: () => void;
}

export const ZiadahPlayer: React.FC<ZiadahPlayerProps> = ({
  childId,
  surahNumber,
  selectedBlocks,
  ayahRepeats,
  blockRepeats,
  onFinishSession,
  onBack,
}) => {
  const [currentBlockIndex, setCurrentBlockIndex] = useState<number>(0);
  const [currentAyahIndex, setCurrentAyahIndex] = useState<number>(0);
  const [ayahs, setAyahs] = useState<AyahData[]>([]);

  const [reciterId, setReciterId] = useState<string>('alafasy');
  const [playbackState, setPlaybackState] = useState<PlaybackState>('IDLE');
  const [progressInfo, setProgressInfo] = useState<AudioProgressInfo | null>(null);
  const [activeWordIndex, setActiveWordIndex] = useState<number | null>(null);

  // Reward modal state (per block)
  const [rewardModalOpen, setRewardModalOpen] = useState<boolean>(false);
  // Full session celebration modal state
  const [sessionCelebrationOpen, setSessionCelebrationOpen] = useState<boolean>(false);
  const [unlockedSessionBadge, setUnlockedSessionBadge] = useState<AchievementBadge | null>(null);
  const [badgeMilestoneInfo, setBadgeMilestoneInfo] = useState(() =>
    StorageService.getBadgeProgressInfo(childId)
  );
  const [companionPulseTrigger, setCompanionPulseTrigger] = useState<number>(0);
  const companion = CompanionService.getCompanionData(childId);
  const [rewardData, setRewardData] = useState<{ stars: number; xp: number; title: string; message: string }>({
    stars: 5,
    xp: 25,
    title: 'Masya Allah! Blok Hafal!',
    message: 'Hebat sekali! Hafalan blok ini sudah berhasil diselesaikan.',
  });

  const playerRef = useRef<QuranAudioPlayer | null>(null);
  const ayahsRef = useRef<AyahData[]>([]);
  ayahsRef.current = ayahs;

  const currentAyahIndexRef = useRef<number>(0);
  currentAyahIndexRef.current = currentAyahIndex;

  const currentBlockIndexRef = useRef<number>(0);
  currentBlockIndexRef.current = currentBlockIndex;

  // Ref to trigger session completion from player audio callbacks
  const triggerSessionCompletionRef = useRef<() => void>(() => {});

  const triggerSessionCompletion = () => {
    playerRef.current?.pause();
    const result = StorageService.recordCompletedFullSession(
      childId,
      surahNumber,
      selectedBlocks.length
    );
    if (result.newBadgeUnlocked) {
      setUnlockedSessionBadge(result.newBadgeUnlocked);
    } else {
      setUnlockedSessionBadge(null);
    }
    setBadgeMilestoneInfo(StorageService.getBadgeProgressInfo(childId));
    setSessionCelebrationOpen(true);
  };
  triggerSessionCompletionRef.current = triggerSessionCompletion;

  const activeBlock = selectedBlocks[currentBlockIndex] || selectedBlocks[0];
  const surahMeta = useMemo(() => {
    return SURAHS_METADATA.find((s) => s.number === surahNumber) || SURAHS_METADATA[0];
  }, [surahNumber]);

  // Step 2 Progressive Masking (60% -> 30% -> 0% -> Tulis dari Ingatan)
  const [practicePhase, setPracticePhase] = useState<60 | 30 | 0 | 'tulis'>(60);
  const [revealedWords, setRevealedWords] = useState<Set<number>>(new Set());

  // Tulis dari ingatan state
  const [memoryRound, setMemoryRound] = useState<number>(0);
  const [memorySelectedWord, setMemorySelectedWord] = useState<string | null>(null);
  const [memoryFeedback, setMemoryFeedback] = useState<'correct' | 'incorrect' | null>(null);
  const [memoryScore, setMemoryScore] = useState<number>(0);
  const [isMemoryFinished, setIsMemoryFinished] = useState<boolean>(false);
  const [isLatihanCompleted, setIsLatihanCompleted] = useState<boolean>(() => {
    const blocks = StorageService.getBlockProgress(childId);
    const b = blocks.find((item) => item.surahNumber === surahNumber && item.blockNumber === activeBlock.blockNumber);
    return Boolean(b?.latihanCompleted);
  });

  const currentAyah = ayahs[currentAyahIndex] || ayahs[0];

  const hiddenWords = useMemo(() => {
    if (practicePhase === 'tulis') return new Set<number>();
    if (!currentAyah) return new Set<number>();
    const totalWords = currentAyah.words?.length || currentAyah.arabicText.split(/\s+/).filter(Boolean).length || 1;
    const seed = `${childId}-${surahNumber}-${currentAyah.ayahNumber}-${practicePhase}`;
    const baseHidden = getDeterministicHiddenIndices(seed, totalWords, practicePhase);
    const filtered = new Set<number>();
    baseHidden.forEach((idx) => {
      if (!revealedWords.has(idx)) filtered.add(idx);
    });
    return filtered;
  }, [currentAyah, practicePhase, childId, surahNumber, revealedWords]);

  const memoryQuestions = useMemo(() => {
    if (!ayahs || ayahs.length === 0) return [];
    return ayahs.map((ayah) => {
      const tokens = (ayah.words && ayah.words.length > 0)
        ? ayah.words.map((w) => w.arabic)
        : ayah.arabicText.split(/\s+/).filter(Boolean);
      const targetIndex = Math.floor(tokens.length / 2);
      const targetWord = tokens[targetIndex] || tokens[0] || '';
      const otherWords = ayahs
        .flatMap((a) => (a.words && a.words.length > 0 ? a.words.map((w) => w.arabic) : a.arabicText.split(/\s+/).filter(Boolean)))
        .filter((w) => w !== targetWord);
      const distractors = [...new Set(otherWords)].sort(() => Math.random() - 0.5).slice(0, 2);
      const options = [targetWord, ...distractors].sort(() => Math.random() - 0.5);

      const maskedAyahText = tokens
        .map((w, i) => (i === targetIndex ? '【 ... 】' : w))
        .join(' ');

      return {
        ayahNumber: ayah.ayahNumber,
        fullArabic: ayah.arabicText,
        maskedText: maskedAyahText,
        targetWord,
        options,
      };
    });
  }, [ayahs]);

  const handleSelectMemoryWord = (word: string) => {
    if (memoryFeedback === 'correct') return;
    const currentQ = memoryQuestions[memoryRound];
    if (!currentQ) return;

    setMemorySelectedWord(word);
    const isCorrect = word === currentQ.targetWord;
    if (isCorrect) {
      setMemoryFeedback('correct');
      setMemoryScore((prev) => prev + 1);
      try {
        confetti({ particleCount: 40, spread: 60, origin: { y: 0.6 } });
      } catch {}

      setTimeout(() => {
        if (memoryRound + 1 < memoryQuestions.length) {
          setMemoryRound((prev) => prev + 1);
          setMemorySelectedWord(null);
          setMemoryFeedback(null);
        } else {
          // Finished writing check!
          setIsMemoryFinished(true);
          setIsLatihanCompleted(true);
          StorageService.setBlockLatihanCompleted(childId, surahNumber, activeBlock.blockNumber, true);
          StorageService.recordPoints(
            childId,
            'PRACTICE_AYAH',
            20,
            4,
            `Latihan Masking & Tulis Ingatan ${surahMeta.nameLatin} (${activeBlock.name})`,
            'latihan_drill',
            `latihan-drill-${surahNumber}-${activeBlock.blockNumber}`
          );
          try {
            confetti({ particleCount: 80, spread: 80, origin: { y: 0.5 } });
          } catch {}
        }
      }, 1100);
    } else {
      setMemoryFeedback('incorrect');
    }
  };

  // Total Ayahs across all selected blocks in the session
  const totalAyahsInSession = useMemo(() => {
    return selectedBlocks.reduce((acc, b) => acc + (b.endAyah - b.startAyah + 1), 0);
  }, [selectedBlocks]);

  // Initialize Player once on mount
  useEffect(() => {
    const player = new QuranAudioPlayer();
    playerRef.current = player;

    player.onStateChange = (state) => setPlaybackState(state);
    player.onProgressUpdate = (info) => {
      setProgressInfo(info);
      const list = ayahsRef.current;
      const idx = currentAyahIndexRef.current;
      const words = list[idx]?.words;
      const found = getActiveWordIndexFromProgress(words, info.currentTimeMs, info.durationMs);
      setActiveWordIndex(found);
    };
    player.onAyahChange = (ayahNum) => {
      const list = ayahsRef.current;
      const idx = list.findIndex((a) => a.ayahNumber === ayahNum);
      if (idx !== -1) {
        setCurrentAyahIndex(idx);
        setActiveWordIndex(null);
        setCompanionPulseTrigger((prev) => prev + 1);
      }
    };
    player.onBlockCycleComplete = (completedCount) => {
      if (blockRepeats !== -1 && completedCount >= blockRepeats) {
        if (currentBlockIndexRef.current >= selectedBlocks.length - 1) {
          triggerSessionCompletionRef.current();
        }
      }
    };

    const unsubStop = GlobalAudioManager.addStopListener((source) => {
      if (source && playerRef.current && source === playerRef.current) {
        return;
      }
      setPlaybackState('PAUSED');
      setActiveWordIndex(null);
    });

    return () => {
      unsubStop();
      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }
      GlobalAudioManager.stopAll();
    };
  }, []);

  // Load Ayahs for current block
  useEffect(() => {
    if (!activeBlock) return;

    let isMounted = true;
    getSurahAyahs(surahNumber).then((data) => {
      if (!isMounted) return;
      const filtered = data.filter(
        (a) => a.ayahNumber >= activeBlock.startAyah && a.ayahNumber <= activeBlock.endAyah
      );
      setAyahs(filtered);
      setCurrentAyahIndex(0);
      setActiveWordIndex(null);

      // Reconfigure player
      if (playerRef.current && filtered.length > 0) {
        playerRef.current.setConfiguration({
          reciterId,
          surahNumber,
          startAyah: activeBlock.startAyah,
          endAyah: activeBlock.endAyah,
          ayahRepeats,
          blockRepeats,
        });
        playerRef.current.loadCurrentAyah();
      }

      // Persist ongoing session continuously
      StorageService.setLastSession(childId, {
        surahNumber,
        surahName: surahMeta.nameLatin,
        blockNumber: activeBlock.blockNumber,
        startAyah: activeBlock.startAyah,
        endAyah: activeBlock.endAyah,
        mode: 'ziadah',
        timestamp: new Date().toISOString(),
      });
    });

    return () => {
      isMounted = false;
    };
  }, [surahNumber, activeBlock, reciterId, ayahRepeats, blockRepeats, childId, surahMeta.nameLatin]);

  const handlePlayPause = () => {
    playerRef.current?.togglePlayPause();
  };

  const handleNext = () => {
    playerRef.current?.nextAyah();
  };

  const handlePrev = () => {
    playerRef.current?.previousAyah();
  };

  const handleSelectAyah = (index: number) => {
    setCurrentAyahIndex(index);
    setActiveWordIndex(null);
    if (playerRef.current && ayahs[index]) {
      playerRef.current.jumpToAyah(ayahs[index].ayahNumber);
    }
  };

  // Mark Current Block Memorized
  const handleMarkMemorized = () => {
    playerRef.current?.pause();

    // Update block state in storage
    StorageService.setBlockState(childId, surahNumber, activeBlock.blockNumber, 'MEMORIZED');
    StorageService.incrementBlockRepeat(childId, surahNumber, activeBlock.blockNumber);

    // Record in ledger
    StorageService.recordPoints(
      childId,
      'MEMORIZE_BLOCK',
      25,
      5,
      `Hafal Blok ${activeBlock.blockNumber} Surah ${surahMeta.nameLatin}`,
      'block',
      activeBlock.id
    );

    // Record activity in Companion service for Hafiz trait and quest progression
    CompanionService.recordActivity(childId, 'ziadah', 25, 5);
    CompanionService.onSurahCompleted(childId, surahMeta.nameLatin);
    setCompanionPulseTrigger((prev) => prev + 1);

    setRewardData({
      stars: 5,
      xp: 25,
      title: 'Masya Allah, Hebat!',
      message: `Selamat! Kamu telah menyelesaikan ${activeBlock.name} Surah ${surahMeta.nameLatin}.`,
    });
    setRewardModalOpen(true);
  };

  const handleNextAfterReward = () => {
    setRewardModalOpen(false);
    if (currentBlockIndex < selectedBlocks.length - 1) {
      const nextIdx = currentBlockIndex + 1;
      setCurrentBlockIndex(nextIdx);
      currentBlockIndexRef.current = nextIdx;
    } else {
      // Completed all blocks in session! Pop celebration confetti & check digital medal!
      triggerSessionCompletion();
    }
  };

  const handleRepeatSession = () => {
    setSessionCelebrationOpen(false);
    setCurrentBlockIndex(0);
    currentBlockIndexRef.current = 0;
    setCurrentAyahIndex(0);
    setActiveWordIndex(null);
    if (playerRef.current && selectedBlocks[0]) {
      playerRef.current.jumpToAyah(selectedBlocks[0].startAyah);
    }
  };

  const handleFinishSessionCelebration = () => {
    setSessionCelebrationOpen(false);
    onFinishSession();
  };

  const totalBlocks = selectedBlocks.length;
  const currentBlockNum = currentBlockIndex + 1;
  const totalAyahsInBlock = ayahs.length;
  const currentAyahNum = currentAyahIndex + 1;

  return (
    <div className="space-y-4 pb-24 animate-in fade-in duration-200">
      {/* Top Breadcrumb & Live Progress Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-[#8C9BA7]">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (playerRef.current) {
                  playerRef.current.destroy();
                  playerRef.current = null;
                }
                GlobalAudioManager.stopAll();
                onBack();
              }}
              className="p-1.5 -ml-1 text-[#164C68] hover:text-[#08B9EF] rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              title="Kembali"
            >
              <ArrowLeft size={18} />
            </button>
            <span className="text-[#164C68] font-heading font-extrabold text-sm">
              {surahMeta.nameLatin} ({surahMeta.nameArabic}) • {activeBlock.name}
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-50 border border-yellow-200 text-amber-700 font-black">
            <Star size={14} className="fill-yellow-400 text-yellow-500" />
            <span>+5</span>
          </div>
        </div>

        {/* Linear progress bar */}
        <div className="w-full bg-[#C9E1ED]/50 h-2 rounded-full overflow-hidden">
          <div
            className="bg-[#08B9EF] h-full transition-all duration-300 rounded-full"
            style={{
              width: `${Math.round(((currentBlockIndex * totalAyahsInBlock + currentAyahNum) / Math.max(1, totalBlocks * totalAyahsInBlock)) * 100)}%`,
            }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#8C9BA7] font-semibold">
          <span>
            blok {currentBlockNum}/{totalBlocks} • ayat {currentAyahNum}/{totalAyahsInBlock || 1}
          </span>
          <span>
            Pengulangan: {progressInfo?.currentAyahRepeat || 1}/{ayahRepeats}
          </span>
        </div>
      </div>

      {/* Ayahs In Block Direct Chip Bar */}
      {ayahs.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {ayahs.map((a, idx) => {
            const isSelected = idx === currentAyahIndex;
            return (
              <button
                key={a.ayahNumber}
                onClick={() => handleSelectAyah(idx)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#08B9EF] text-white shadow-xs scale-105'
                    : 'bg-white border border-[#C9E1ED] text-[#164C68] hover:bg-[#EEF8FF]'
                }`}
              >
                Ayat {a.ayahNumber}
              </button>
            );
          })}
        </div>
      )}

      {/* Step 2: Progressive Masking Level Selector (60% -> 30% -> 0% -> Tulis dari Ingatan) */}
      <div className="bg-purple-50/90 border border-purple-200/90 rounded-2xl p-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="text-base">🧠</span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-900 bg-purple-200/80 px-2 py-0.5 rounded-full">
                Step 2: Latihan
              </span>
              {isLatihanCompleted && (
                <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                  ✓ Latihan Tuntas
                </span>
              )}
            </div>
            <p className="text-[11px] text-purple-950 font-bold mt-0.5">
              Masking Bertahap & Tulis Ingatan
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-purple-200/80 shadow-2xs overflow-x-auto w-full sm:w-auto">
          {[
            { phase: 60, label: '60% Teks' },
            { phase: 30, label: '30% Teks' },
            { phase: 0, label: '0% Teks' },
            { phase: 'tulis', label: '✍️ Tulis Ingatan' },
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => {
                setPracticePhase(tab.phase as any);
                setRevealedWords(new Set());
              }}
              className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                practicePhase === tab.phase
                  ? 'bg-purple-600 text-white shadow-xs scale-102'
                  : 'text-purple-900 hover:bg-purple-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {practicePhase === 'tulis' ? (
        /* Finale: Tulis & Susun Kata dari Ingatan */
        <div className="bg-white border-2 border-purple-300 rounded-3xl p-6 shadow-sm min-h-[260px] space-y-4 text-center animate-in fade-in">
          <div className="flex items-center justify-between border-b border-purple-100 pb-2">
            <div className="flex items-center gap-2">
              <span className="text-xl">✍️</span>
              <span className="text-xs font-black text-purple-900">
                Uji Ingatan: Lengkapi Kata yang Hilang ({memoryRound + 1}/{memoryQuestions.length || 1})
              </span>
            </div>
            <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              ⭐ {memoryScore} Benar
            </span>
          </div>

          {!isMemoryFinished && memoryQuestions[memoryRound] ? (
            <div className="space-y-4 py-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-purple-600 bg-purple-50 px-3 py-1 rounded-full">
                AYAT {memoryQuestions[memoryRound].ayahNumber}
              </span>

              {/* Masked Quran Verse */}
              <div dir="rtl" className="font-quran text-2xl sm:text-3xl leading-[2.2] text-[#164C68] py-2">
                {memoryQuestions[memoryRound].maskedText}
              </div>

              <p className="text-xs text-slate-500 font-semibold">
                Pilih kata yang tepat untuk mengisi tanda 【 ... 】 dari hafalanmu:
              </p>

              {/* Word Choice Bubbles */}
              <div className="flex flex-wrap items-center justify-center gap-3" dir="rtl">
                {memoryQuestions[memoryRound].options.map((opt, idx) => {
                  const isSelected = memorySelectedWord === opt;
                  const isCorrect = opt === memoryQuestions[memoryRound].targetWord;
                  let style = 'bg-white border-2 border-purple-200 text-[#164C68] hover:bg-purple-50 hover:border-purple-400';
                  if (memoryFeedback && isSelected) {
                    style = isCorrect
                      ? 'bg-emerald-100 border-emerald-400 text-emerald-900 ring-2 ring-emerald-300'
                      : 'bg-rose-100 border-rose-400 text-rose-900 ring-2 ring-rose-300';
                  }

                  return (
                    <button
                      key={idx}
                      onClick={() => handleSelectMemoryWord(opt)}
                      className={`px-5 py-2.5 rounded-2xl font-quran text-2xl font-bold transition-all shadow-xs cursor-pointer ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {memoryFeedback === 'correct' && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 text-xs font-black rounded-xl animate-in zoom-in-95">
                  ✓ Benar sekali! Menuju ayat berikutnya...
                </div>
              )}
              {memoryFeedback === 'incorrect' && (
                <div className="p-2.5 bg-rose-50 text-rose-800 text-xs font-black rounded-xl">
                  Kurang tepat ananda, coba ingat-ingat kembali lantunan ayat ini!
                </div>
              )}
            </div>
          ) : (
            /* Memory writing victory screen */
            <div className="py-6 space-y-3 animate-in zoom-in-95 text-center">
              <span className="text-4xl">🏆</span>
              <h4 className="text-lg font-black text-purple-950 font-heading">
                Masya Allah! Uji Tulis Ingatan Tuntas!
              </h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto">
                Kamu berhasil mengingat seluruh kata kunci di {activeBlock.name} ({surahMeta.nameLatin}). Nilai Step 2: Latihan telah tercatat tuntas!
              </p>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                <span>✓ Latihan Selesai (+20 XP, +4 ⭐)</span>
              </div>
              <div className="pt-2 flex justify-center gap-2">
                <button
                  onClick={() => {
                    setIsMemoryFinished(false);
                    setMemoryRound(0);
                    setMemoryScore(0);
                    setMemoryFeedback(null);
                    setMemorySelectedWord(null);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Ulangi Tulis
                </button>
                <button
                  onClick={handleMarkMemorized}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-md cursor-pointer active:scale-95 transition-all"
                >
                  Simpan & Selesaikan Latihan ➔
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Main Quran Card with Large Arabic Typography */
        <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-6 shadow-sm min-h-[260px] flex flex-col justify-between text-center relative overflow-hidden">
          {/* Ayah Number Header */}
          <div className="text-center">
            <span className="text-[11px] font-black tracking-widest text-[#08B9EF] uppercase bg-[#EEF8FF] px-3 py-1 rounded-full">
              AYAT {currentAyah?.ayahNumber || activeBlock.startAyah}
            </span>
          </div>

          {/* Arabic Display with Synced Word Highlight and Masking */}
          <div className="py-6 flex items-center justify-center">
            {currentAyah ? (
              <ArabicText
                arabicText={currentAyah.arabicText}
                ayahNumber={currentAyah.ayahNumber}
                words={currentAyah.words}
                activeWordIndex={activeWordIndex}
                hiddenWordIndices={hiddenWords}
                showWordMasking={practicePhase < 100}
                onWordClick={(idx) => {
                  setRevealedWords((prev) => new Set([...prev, idx]));
                }}
                fontSize="large"
              />
            ) : (
              <p className="text-[#8C9BA7] font-medium text-sm">Memuat ayat...</p>
            )}
          </div>

          {/* Helper hint for masked text */}
          {hiddenWords.size > 0 && (
            <p className="text-[11px] text-purple-700 bg-purple-50/80 py-1 px-3 rounded-full mx-auto font-medium">
              Ketuk titik •••• untuk membuka bantuan kata jika lupa 💡
            </p>
          )}

          {/* Translation Snippet */}
          {currentAyah?.translationId && (
            <p className="text-xs text-[#164C68] font-medium italic border-t border-slate-100 pt-3">
              "{currentAyah.translationId}"
            </p>
          )}
        </div>
      )}

      {/* Audio Player Controls */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-4 shadow-sm space-y-3">
        {/* Playback Buttons */}
        <div className="flex items-center justify-center gap-5">
          <button
            onClick={handlePrev}
            aria-label="Ayat Sebelumnya"
            className="w-12 h-12 rounded-2xl bg-[#EEF8FF] text-[#164C68] flex items-center justify-center hover:bg-[#d9effc] active:scale-95 transition-all cursor-pointer"
          >
            <SkipBack size={22} />
          </button>

          <button
            onClick={handlePlayPause}
            aria-label={playbackState === 'PLAYING' ? 'Jeda' : 'Putar'}
            className="w-16 h-16 rounded-full bg-[#08B9EF] text-white flex items-center justify-center shadow-lg shadow-cyan-500/30 hover:bg-[#07a6d7] active:scale-95 transition-all cursor-pointer"
          >
            {playbackState === 'PLAYING' ? (
              <Pause size={28} className="fill-white" />
            ) : (
              <Play size={28} className="fill-white ml-1" />
            )}
          </button>

          <button
            onClick={handleNext}
            aria-label="Ayat Berikutnya"
            className="w-12 h-12 rounded-2xl bg-[#EEF8FF] text-[#164C68] flex items-center justify-center hover:bg-[#d9effc] active:scale-95 transition-all cursor-pointer"
          >
            <SkipForward size={22} />
          </button>

          <button
            onClick={() => {
              if (playerRef.current) {
                playerRef.current.currentAyahRepeat = 1;
                playerRef.current.loadCurrentAyah();
                playerRef.current.play();
              }
            }}
            aria-label="Ulangi"
            className="w-10 h-10 rounded-xl bg-[#EEF8FF] text-[#164C68] flex items-center justify-center hover:bg-[#d9effc] active:scale-95 transition-all cursor-pointer"
            title="Ulangi Ayat Ini"
          >
            <RotateCcw size={18} />
          </button>
        </div>

        {/* Qari Selector info */}
        <div className="flex items-center justify-center gap-2 pt-2 border-t border-slate-100 text-xs text-[#8C9BA7]">
          <Volume2 size={14} className="text-[#08B9EF]" />
          <span>Qari:</span>
          <select
            value={reciterId}
            onChange={(e) => {
              setReciterId(e.target.value);
              if (playerRef.current) {
                playerRef.current.reciterId = e.target.value;
                playerRef.current.loadCurrentAyah();
              }
            }}
            className="bg-[#EEF8FF] text-[#164C68] font-bold rounded-lg px-2 py-0.5 border border-[#C9E1ED]"
          >
            {RECITERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary CTA: Sudah Hafal Block Ini */}
      <Button
        variant="primary"
        size="lg"
        fullWidth
        onClick={handleMarkMemorized}
        icon={<CheckCircle2 size={20} />}
      >
        Sudah Hafal Blok Ini
      </Button>

      {/* Celebratory Reward Modal (Per Block) */}
      <RewardModal
        isOpen={rewardModalOpen}
        onClose={() => setRewardModalOpen(false)}
        title={rewardData.title}
        message={rewardData.message}
        starsEarned={rewardData.stars}
        xpEarned={rewardData.xp}
        nextLabel={currentBlockIndex < selectedBlocks.length - 1 ? 'Lanjut Blok Berikutnya' : 'Lihat Hasil Sesi'}
        onNext={handleNextAfterReward}
      />

      {/* Sesi Hafalan Penuh: Perayaan Confetti & Fanfare */}
      <ZiadahSessionCelebration
        isOpen={sessionCelebrationOpen}
        onClose={() => setSessionCelebrationOpen(false)}
        surahName={surahMeta.nameLatin}
        totalBlocks={selectedBlocks.length}
        totalAyahs={totalAyahsInSession}
        starsEarned={selectedBlocks.length * 5 + (unlockedSessionBadge ? 15 : 0)}
        xpEarned={selectedBlocks.length * 25 + (unlockedSessionBadge ? 50 : 0)}
        companionName={companion.name}
        companionAvatar={
          companion.species === 'kibo'
            ? '🐱'
            : companion.species === 'fajr'
            ? '🕊️'
            : companion.species === 'buraq'
            ? '🦄'
            : companion.species === 'dino'
            ? '🦖'
            : '🌟'
        }
        totalSessionsCount={badgeMilestoneInfo.totalSessions}
        newBadgeUnlocked={unlockedSessionBadge}
        nextMedalTitle={badgeMilestoneInfo.nextMedal.title}
        nextMedalIcon={badgeMilestoneInfo.nextMedal.icon}
        sessionsUntilNextMedal={badgeMilestoneInfo.remaining}
        progressToNextMedalPercent={badgeMilestoneInfo.progressPercent}
        onRepeatSession={handleRepeatSession}
        onFinish={handleFinishSessionCelebration}
      />

      {/* Subtle Companion Presence in corner (never intrusive) */}
      <SubtleCompanionReaction
        companion={companion}
        pulseTrigger={companionPulseTrigger}
        message="Lumi tersenyum! +1 🐾"
      />
    </div>
  );
};
