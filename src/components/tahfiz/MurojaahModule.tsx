import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Volume2,
  Star,
  CheckCircle2,
  Eye,
  Mic,
  MicOff,
  Sparkles,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Award,
  HelpCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { getBlocksForSurah } from '../../data/blocksData';
import { getSurahAyahs } from '../../data/quranData';
import { RECITERS } from '../../data/recitersData';
import { QuranAudioPlayer, PlaybackState, GlobalAudioManager } from '../../services/audioService';
import { VoiceSttService, VoiceEvaluationResult } from '../../services/voiceSttService';
import {
  RECALL_MODES,
  RecallMode,
  getDeterministicHiddenIndices,
  LEITNER_BOXES,
  getBoxVisiblePercent,
  isBlockDueForReview,
} from '../../services/murojaahHiding';
import { StorageService } from '../../services/storageService';
import { AyahData, MemorizationBlock, BlockState, ChildBlockProgress } from '../../types';
import { ArabicText } from '../common/ArabicText';
import { Button } from '../common/Button';
import { RewardModal } from '../common/RewardModal';
import { CompanionService } from '../../services/companionService';
import { SubtleCompanionReaction } from '../companion/SubtleCompanionReaction';

function removeHarakat(text: string): string {
  return text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
}

interface MurojaahModuleProps {
  childId: string;
  initialSurahNumber?: number;
  initialBlockNumber?: number;
  initialAyahNumber?: number;
  onFinishMurojaah: () => void;
  onBack: () => void;
  accountTier?: 'guest' | 'free' | 'pro';
  onOpenRegisterModal?: () => void;
  onOpenPlanModal?: () => void;
}

export const MurojaahModule: React.FC<MurojaahModuleProps> = ({
  childId,
  initialSurahNumber = 1,
  initialBlockNumber = 1,
  initialAyahNumber,
  onFinishMurojaah,
  accountTier = 'guest',
  onOpenRegisterModal,
  onOpenPlanModal,
}) => {
  const initialPositionAppliedRef = useRef(false);
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(initialSurahNumber);
  const [selectedBlockNumber, setSelectedBlockNumber] = useState<number>(initialBlockNumber);
  const [currentAyahIndex, setCurrentAyahIndex] = useState<number>(0);
  const [ayahs, setAyahs] = useState<AyahData[]>([]);

  // Spaced Repetition (Leitner) State
  const [blockProgressList, setBlockProgressList] = useState<ChildBlockProgress[]>(() =>
    StorageService.getBlockProgress(childId)
  );

  const currentBlockProgress = useMemo(
    () => blockProgressList.find((b) => b.surahNumber === selectedSurahNumber && b.blockNumber === selectedBlockNumber),
    [blockProgressList, selectedSurahNumber, selectedBlockNumber]
  );

  const currentBox = currentBlockProgress?.box || 1;
  const boxConfig = LEITNER_BOXES[currentBox] || LEITNER_BOXES[1];
  const isBlockDue = isBlockDueForReview(currentBlockProgress?.nextReviewAt, currentBlockProgress?.state);

  // Progressive Recall Mode: Automatic f(box) by default, optional manual override for parents/ustadz
  const [isManualRecallMode, setIsManualRecallMode] = useState<boolean>(false);
  const [manualRecallMode, setManualRecallMode] = useState<RecallMode>('30%');

  const effectiveVisiblePercent = isManualRecallMode
    ? (RECALL_MODES.find((m) => m.mode === manualRecallMode)?.visiblePercent ?? 50)
    : getBoxVisiblePercent(currentBox);

  // Temporary hint reveals
  const [revealedWordIndices, setRevealedWordIndices] = useState<Set<number>>(new Set());

  // Mode selection: 'bertahap' (progressive text masking) vs 'harakat_voice' (Uji Harakat Hilang dengan Setoran Suara)
  const [murojaahTab, setMurojaahTab] = useState<'bertahap' | 'harakat_voice'>('bertahap');
  const [voiceIsRecording, setVoiceIsRecording] = useState<boolean>(false);
  const [voiceTimer, setVoiceTimer] = useState<number>(0);
  const [voiceHarakatRevealed, setVoiceHarakatRevealed] = useState<boolean>(false);
  const [voiceShowCorrection, setVoiceShowCorrection] = useState<boolean>(false);
  const [voiceSuccess, setVoiceSuccess] = useState<boolean | null>(null);
  const [voiceEvaluationResult, setVoiceEvaluationResult] = useState<VoiceEvaluationResult | null>(null);
  const [voiceFeedbackMsg, setVoiceFeedbackMsg] = useState<string | null>(null);
  const [hasVoiceSetoranPassed, setHasVoiceSetoranPassed] = useState<boolean>(false);
  const [isParentConfirmed, setIsParentConfirmed] = useState<boolean>(false);
  const [earnedStars, setEarnedStars] = useState<number>(2);
  const [earnedXp, setEarnedXp] = useState<number>(10);
  const [rewardBreakdown, setRewardBreakdown] = useState<any[]>([]);

  const voiceIntervalRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const liveTranscriptRef = useRef<string>('');

  const triggerPopConfetti = () => {
    try {
      confetti({
        particleCount: 65,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#08B9EF', '#81E850', '#FFD83E', '#B797F6'],
      });
    } catch (e) {}
  };

  // Audio Player
  const [reciterId, setReciterId] = useState<string>('alafasy');
  const [playbackState, setPlaybackState] = useState<PlaybackState>('IDLE');

  // Reward Modal
  const [rewardModalOpen, setRewardModalOpen] = useState<boolean>(false);
  const [companionPulseTrigger, setCompanionPulseTrigger] = useState<number>(0);
  const companion = CompanionService.getCompanionData(childId);
  const accessibleSurahs = useMemo(() => SURAHS_METADATA, []);

  const playerRef = useRef<QuranAudioPlayer | null>(null);
  const ayahsRef = useRef<AyahData[]>([]);
  ayahsRef.current = ayahs;

  const surahMeta = useMemo(
    () => SURAHS_METADATA.find((s) => s.number === selectedSurahNumber) || SURAHS_METADATA[0],
    [selectedSurahNumber]
  );
  const blocks = useMemo(() => getBlocksForSurah(surahMeta.number, surahMeta.ayahCount), [surahMeta]);
  const activeBlock = useMemo(
    () => blocks.find((b) => b.blockNumber === selectedBlockNumber) || blocks[0],
    [blocks, selectedBlockNumber]
  );

  useEffect(() => {
    if (!initialPositionAppliedRef.current && initialAyahNumber && blocks.length > 0) {
      const match = blocks.find((b) => initialAyahNumber >= b.startAyah && initialAyahNumber <= b.endAyah);
      if (match && match.blockNumber !== selectedBlockNumber) {
        setSelectedBlockNumber(match.blockNumber);
      }
    }
  }, [initialAyahNumber, blocks, selectedBlockNumber]);

  // Initialize Player once on mount
  useEffect(() => {
    const player = new QuranAudioPlayer();
    playerRef.current = player;
    player.onStateChange = (state) => setPlaybackState(state);
    player.onAyahChange = (num) => {
      const list = ayahsRef.current;
      const idx = list.findIndex((a) => a.ayahNumber === num);
      if (idx !== -1) {
        setCurrentAyahIndex((prevIdx) => {
          if (prevIdx !== idx) {
            setRevealedWordIndices(new Set());
            setVoiceHarakatRevealed(false);
            setVoiceSuccess(null);
            setVoiceShowCorrection(false);
            setVoiceIsRecording(false);
          }
          return idx;
        });
      }
    };

    const unsubStop = GlobalAudioManager.addStopListener((source) => {
      if (source && playerRef.current && source === playerRef.current) {
        return;
      }
      if (playerRef.current) {
        playerRef.current.pause();
      }
      setPlaybackState('IDLE');
    });

    return () => {
      unsubStop();
      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }
      if (voiceIntervalRef.current) clearInterval(voiceIntervalRef.current);
      GlobalAudioManager.stopAll();
    };
  }, []);

  // Load Ayahs
  useEffect(() => {
    if (!activeBlock) return;
    let isMounted = true;
    getSurahAyahs(selectedSurahNumber).then((data) => {
      if (!isMounted) return;
      const filtered = data.filter(
        (a) => a.ayahNumber >= activeBlock.startAyah && a.ayahNumber <= activeBlock.endAyah
      );
      setAyahs(filtered);
      const targetIndex = !initialPositionAppliedRef.current && initialAyahNumber
        ? filtered.findIndex((ayah) => ayah.ayahNumber === initialAyahNumber)
        : -1;
      initialPositionAppliedRef.current = true;
      setCurrentAyahIndex(targetIndex >= 0 ? targetIndex : 0);
      setRevealedWordIndices(new Set());

      if (playerRef.current && filtered.length > 0) {
        const startAyah = targetIndex >= 0 ? initialAyahNumber! : activeBlock.startAyah;
        playerRef.current.setConfiguration({
          reciterId,
          surahNumber: selectedSurahNumber,
          startAyah,
          endAyah: activeBlock.endAyah,
          ayahRepeats: 1,
          blockRepeats: 1,
        });
        playerRef.current.loadCurrentAyah();
      }
    });

    return () => {
      isMounted = false;
    };
  }, [selectedSurahNumber, activeBlock, reciterId]);

  const currentAyah = ayahs[currentAyahIndex];

  // Seeded deterministic hidden words for this attempt
  const hiddenWordIndices = useMemo(() => {
    if (!currentAyah || !currentAyah.words) return new Set<number>();
    const seed = `${childId}-${selectedSurahNumber}-${currentAyah.ayahNumber}-${effectiveVisiblePercent}`;
    const calculatedHidden = getDeterministicHiddenIndices(
      seed,
      currentAyah.words.length,
      effectiveVisiblePercent
    );

    // Subtract words that child tapped to reveal
    const remaining = new Set<number>();
    calculatedHidden.forEach((idx) => {
      if (!revealedWordIndices.has(idx)) {
        remaining.add(idx);
      }
    });
    return remaining;
  }, [currentAyah, effectiveVisiblePercent, revealedWordIndices, childId, selectedSurahNumber]);

  const handleWordHintClick = (idx: number) => {
    setRevealedWordIndices((prev) => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
  };

  const handlePlayPause = () => {
    playerRef.current?.togglePlayPause();
  };

  const handleNext = () => {
    if (currentAyahIndex < ayahs.length - 1) {
      const nextIdx = currentAyahIndex + 1;
      setCurrentAyahIndex(nextIdx);
      setRevealedWordIndices(new Set());
      setVoiceIsRecording(false);
      setVoiceTimer(0);
      setVoiceSuccess(null);
      setVoiceShowCorrection(false);
      setVoiceHarakatRevealed(false);
      if (playerRef.current && ayahs[nextIdx]) {
        if (playbackState === 'PLAYING') {
          playerRef.current.jumpToAyah(ayahs[nextIdx].ayahNumber, true);
        } else {
          playerRef.current.selectAyah(ayahs[nextIdx].ayahNumber, true);
        }
      }
    }
  };

  const handlePrev = () => {
    if (currentAyahIndex > 0) {
      const prevIdx = currentAyahIndex - 1;
      setCurrentAyahIndex(prevIdx);
      setRevealedWordIndices(new Set());
      setVoiceIsRecording(false);
      setVoiceTimer(0);
      setVoiceSuccess(null);
      setVoiceShowCorrection(false);
      setVoiceHarakatRevealed(false);
      if (playerRef.current && ayahs[prevIdx]) {
        if (playbackState === 'PLAYING') {
          playerRef.current.jumpToAyah(ayahs[prevIdx].ayahNumber, true);
        } else {
          playerRef.current.selectAyah(ayahs[prevIdx].ayahNumber, true);
        }
      }
    }
  };

  const handleFinishMurojaah = () => {
    playerRef.current?.pause();

    // Check existing block mastery
    const existingBlocks = StorageService.getBlockProgress(childId);
    const existingBlock = existingBlocks.find(
      (b) => b.surahNumber === selectedSurahNumber && b.blockNumber === activeBlock.blockNumber
    );
    const isAlreadyMemorized = existingBlock?.state === 'MEMORIZED';

    // Status penguasaan hanya berubah lewat evaluasi nyata:
    // 1. Setoran Ustadz AI ≥ 70%, ATAU
    // 2. Konfirmasi orang tua/ustadz (lisan tanpa mic), ATAU
    // 3. Sudah pernah berstatus MEMORIZED sebelumnya
    const isEvaluated = hasVoiceSetoranPassed || isParentConfirmed || isAlreadyMemorized;

    // Spaced Repetition (Leitner) update:
    // benar -> box naik (interval 1->2->4->7->15 hari), salah/belum teruji -> box turun
    const srResult = StorageService.recordBlockReview(
      childId,
      selectedSurahNumber,
      activeBlock.blockNumber,
      isEvaluated
    );
    setBlockProgressList(StorageService.getBlockProgress(childId));
    StorageService.incrementBlockRepeat(childId, selectedSurahNumber, activeBlock.blockNumber);

    // Calculate honest performance-gated rewards
    const xp = isEvaluated ? 30 : 15;
    const stars = isEvaluated ? 5 : 2;
    setEarnedXp(xp);
    setEarnedStars(stars);

    const breakdown = [
      {
        label: isEvaluated ? 'Evaluasi Hafalan' : 'Latihan Mandiri',
        value: isEvaluated ? 'Lulus Evaluasi' : 'Perlu Uji Lisan',
        type: isEvaluated ? ('accuracy' as const) : ('speed' as const),
      },
      {
        label: 'Spaced Repetition',
        value: `Box ${srResult.previousBox} ➔ Box ${srResult.newBox} (${srResult.intervalDays} hari)`,
        type: 'bonus' as const,
      },
      {
        label: 'Bantuan Teks',
        value: `${effectiveVisiblePercent}% (${isManualRecallMode ? 'Manual' : `Otomatis Box ${currentBox}`})`,
        type: 'speed' as const,
      },
    ];
    setRewardBreakdown(breakdown);

    const today = new Date().toISOString().split('T')[0];
    StorageService.recordPoints(
      childId,
      'MUROJAAH',
      xp,
      stars,
      `Muroja'ah ${activeBlock.name} Surah ${surahMeta.nameLatin} (${isEvaluated ? 'Lancar Teruji' : 'Latihan'})`,
      'murojaah',
      `${childId}_${selectedSurahNumber}_${activeBlock.blockNumber}_${today}`
    );

    if (isEvaluated) {
      StorageService.updateNodeMastery(
        childId,
        `hafalan-block-${selectedSurahNumber}-${activeBlock.blockNumber}`,
        {
          score: voiceEvaluationResult?.accuracyScore || 85,
          completed: true,
        }
      );
    }

    // Record activity in Companion service for Hafiz trait and quest progression
    CompanionService.recordActivity(childId, 'murojaah', xp, stars);
    CompanionService.onSurahCompleted(childId, surahMeta.nameLatin);
    setCompanionPulseTrigger((prev) => prev + 1);

    triggerPopConfetti();
    setRewardModalOpen(true);
  };

  return (
    <div className="space-y-4 pb-[calc(7rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200">
      {/* Top Header & Surah Selector */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-3.5 shadow-xs flex flex-wrap gap-2 items-center justify-between">
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label className="text-xs font-bold text-[#8C9BA7]">Surah:</label>
          <select
            aria-label="Surah murojaah"
            value={selectedSurahNumber}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (!StorageService.isSurahUnlockedForTahfiz(num, accountTier)) {
                if (accountTier === 'guest') onOpenRegisterModal?.();
                else onOpenPlanModal?.();
                return;
              }
              setSelectedSurahNumber(num);
              setSelectedBlockNumber(1);
            }}
            className="min-w-0 max-w-full flex-1 bg-[#EEF8FF] border border-[#C9E1ED] text-xs font-bold text-[#164C68] rounded-xl px-2.5 py-1.5 focus:outline-[#B797F6]"
          >
            {accessibleSurahs.map((s) => (
              <option key={s.number} value={s.number}>
                {!StorageService.isSurahUnlockedForTahfiz(s.number, accountTier) ? '🔒 ' : ''}{s.number}. {s.nameLatin} ({s.nameArabic})
              </option>
            ))}
          </select>
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label className="text-xs font-bold text-[#8C9BA7]">Blok:</label>
          <select
            aria-label="Blok murojaah"
            value={activeBlock.blockNumber}
            onChange={(e) => {
              setSelectedBlockNumber(Number(e.target.value));
            }}
            className="bg-[#EEF8FF] border border-[#C9E1ED] text-xs font-bold text-[#164C68] rounded-xl px-2.5 py-1.5 focus:outline-[#B797F6]"
          >
            {blocks.map((b) => (
              <option key={b.id} value={b.blockNumber}>
                {b.name}
              </option>
            ))}
          </select>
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
                onClick={() => {
                  if (idx === currentAyahIndex) return;
                  setCurrentAyahIndex(idx);
                  setRevealedWordIndices(new Set());
                  setVoiceIsRecording(false);
                  setVoiceTimer(0);
                  setVoiceSuccess(null);
                  setVoiceShowCorrection(false);
                  setVoiceHarakatRevealed(false);
                  if (playerRef.current) {
                    if (playbackState === 'PLAYING') {
                      playerRef.current.jumpToAyah(a.ayahNumber, true);
                    } else {
                      playerRef.current.selectAyah(a.ayahNumber, true);
                    }
                  }
                }}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#B797F6] text-white shadow-xs scale-105'
                    : 'bg-white border border-[#C9E1ED] text-[#164C68] hover:bg-[#EEF8FF]'
                }`}
              >
                Ayat {a.ayahNumber}
              </button>
            );
          })}
        </div>
      )}

      {/* 2 Modes: Mode Teks Bertahap vs Mode Uji Harakat Hilang (Setoran Suara) */}
      <div className="flex bg-[#EEF8FF] p-1 rounded-2xl border border-[#C9E1ED] text-xs font-bold shadow-xs">
        <button
          onClick={() => {
            setMurojaahTab('bertahap');
            setVoiceIsRecording(false);
          }}
          className={`flex-1 py-2 rounded-xl transition-all cursor-pointer ${
            murojaahTab === 'bertahap'
              ? 'bg-[#B797F6] text-white shadow-xs'
              : 'text-[#8C9BA7] hover:text-[#164C68]'
          }`}
        >
          📖 Bantuan Teks Bertahap
        </button>
        <button
          onClick={() => {
            setMurojaahTab('harakat_voice');
            setVoiceHarakatRevealed(false);
            setVoiceSuccess(null);
            setVoiceShowCorrection(false);
          }}
          className={`flex-1 py-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            murojaahTab === 'harakat_voice'
              ? 'bg-[#08B9EF] text-white shadow-xs'
              : 'text-[#8C9BA7] hover:text-[#164C68]'
          }`}
        >
          <span>🎙️</span>
          <span>Uji Harakat Hilang (Setoran Suara)</span>
        </button>
      </div>

      {/* MODE 1: PROGRESSIVE TEXT MASKING (SPACED REPETITION LEITNER) */}
      {murojaahTab === 'bertahap' && (
        <>
          {/* Spaced Repetition Leitner Box Auto-Masking Card */}
          <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-4 shadow-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="px-3 py-1 rounded-xl text-xs font-black text-white shadow-xs"
                  style={{ backgroundColor: boxConfig.color }}
                >
                  {boxConfig.badge}
                </span>
                {isBlockDue ? (
                  <span className="bg-rose-100 text-rose-800 border border-rose-300 px-2.5 py-1 rounded-xl text-[11px] font-black flex items-center gap-1 animate-pulse">
                    ⏰ Jatuh Tempo Hari Ini
                  </span>
                ) : (
                  <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1">
                    ✨ Ulangan: {boxConfig.intervalDays} Hari Lagi
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsManualRecallMode((prev) => !prev)}
                className="text-[11px] font-bold text-[#164C68] hover:text-[#08B9EF] bg-[#EEF8FF] border border-[#C9E1ED] px-2.5 py-1 rounded-xl transition-all cursor-pointer"
              >
                {isManualRecallMode ? 'Kembali ke Mode Otomatis' : '⚙️ Atur Manual (Ustadz/Ortu)'}
              </button>
            </div>

            {/* Auto Masking Info */}
            <div className="flex items-center justify-between text-xs font-bold pt-1 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-[#164C68]">
                <span>🎯 Masking:</span>
                <span className="text-purple-600 font-black">{effectiveVisiblePercent}% kata tampak</span>
                <span className="text-[10px] text-[#8C9BA7] font-medium hidden sm:inline">
                  ({100 - effectiveVisiblePercent}% disamarkan untuk menguji ingatan mandiri)
                </span>
              </div>
              <span className="text-[10px] text-[#8C9BA7]">
                {isManualRecallMode ? 'Manual' : `f(Box ${currentBox})`}
              </span>
            </div>

            {/* Optional Manual Segmented Selector for Adults */}
            {isManualRecallMode && (
              <div className="pt-2 border-t border-slate-100 animate-in fade-in space-y-1">
                <label className="text-[10px] font-bold text-[#8C9BA7] uppercase tracking-wider block">
                  PILIH BANTUAN TEKS MANUAL (KONTROL ORANG TUA / USTADZ)
                </label>
                <div className="flex gap-1 p-1 bg-[#EEF8FF] border border-[#C9E1ED] rounded-xl overflow-x-auto">
                  {RECALL_MODES.map((item) => (
                    <button
                      key={item.mode}
                      onClick={() => {
                        setManualRecallMode(item.mode);
                        setRevealedWordIndices(new Set());
                      }}
                      className={`flex-1 min-w-[55px] py-1 px-1.5 rounded-lg text-[11px] font-bold transition-all text-center whitespace-nowrap cursor-pointer ${
                        manualRecallMode === item.mode
                          ? 'bg-[#08B9EF] text-white shadow-xs'
                          : 'text-[#8C9BA7] hover:text-[#164C68]'
                      }`}
                    >
                      <div>{item.label}</div>
                      <div className="text-[9px] opacity-80">{item.visiblePercent}%</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Main Quran Card with Progressive Masked Arabic Words */}
          <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-3 sm:p-6 shadow-sm min-h-[220px] flex flex-col justify-between text-center relative overflow-hidden">
            {/* Ayah Title & Hint prompt */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C9BA7] font-semibold mb-2">
              <span className="font-bold uppercase tracking-wider bg-[#EEF8FF] text-[#08B9EF] px-2.5 py-0.5 rounded-full">
                AYAT {currentAyah?.ayahNumber || activeBlock.startAyah}
              </span>
              {effectiveVisiblePercent < 100 && (
                <span className="text-[11px] text-[#B797F6] font-bold flex items-center gap-1">
                  <Eye size={13} /> Sentuh •••• untuk intip
                </span>
              )}
            </div>

            {/* Masked Arabic Words Display */}
            <div className="py-6">
              {currentAyah ? (
                <ArabicText
                  arabicText={currentAyah.arabicText}
                  ayahNumber={currentAyah.ayahNumber}
                  words={currentAyah.words}
                  hiddenWordIndices={hiddenWordIndices}
                  onWordClick={handleWordHintClick}
                  showWordMasking={effectiveVisiblePercent < 100}
                  fontSize="large"
                />
              ) : (
                <p className="text-[#8C9BA7] font-medium text-sm">Memuat ayat...</p>
              )}

              {effectiveVisiblePercent === 100 && currentAyah?.translationId && (
                <p className="text-xs text-[#164C68] font-medium italic border-t border-slate-100 pt-3 mt-4">
                  "{currentAyah.translationId}"
                </p>
              )}
            </div>

            {/* Progress Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8C9BA7] font-semibold pt-2 border-t border-slate-100">
              <span>
                Ayat {currentAyahIndex + 1} dari {ayahs.length || 1}
              </span>
              <span className="text-purple-600 font-bold">
                {effectiveVisiblePercent === 0 ? 'Tantangan Penuh: Tanpa Teks' : `Bantuan ${effectiveVisiblePercent}% Teks`}
              </span>
            </div>
          </div>
        </>
      )}

      {/* MODE 2: UJI HARAKAT HILANG & SETORAN SUARA (Gundul to Pop Harakat) */}
      {murojaahTab === 'harakat_voice' && (
        <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-3 sm:p-6 shadow-sm space-y-4 text-center animate-in fade-in">
          <div className="flex items-center justify-between text-xs text-[#8C9BA7] font-semibold">
            <span className="font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <span>🎙️</span> AYAT {currentAyah?.ayahNumber || activeBlock.startAyah} (TEKS GUNDUL)
            </span>
            <span className="text-[11px] text-[#08B9EF] font-bold">
              Setoran Suara
            </span>
          </div>

          <div className="bg-rose-50/60 border border-rose-200 rounded-2xl p-3 text-xs text-rose-900 leading-relaxed text-left">
            💡 <strong>Tantangan Setoran:</strong> Harakat pada ayat ini dihilangkan. Tekan tombol mikrofon, lafalkan ayatnya! Jika betul, harakat akan langsung muncul dengan animasi pop!
          </div>

          {/* Ayah Card: Gundul vs Harakat Revealed */}
          <div
            className={`py-6 px-4 rounded-3xl p-6 shadow-xs relative overflow-hidden transition-all duration-300 ${
              voiceHarakatRevealed
                ? 'bg-gradient-to-b from-emerald-50 to-[#EEF8FF] border-2 border-emerald-400 ring-4 ring-emerald-100 shadow-md'
                : 'bg-[#EEF8FF] border-2 border-[#08B9EF]/40'
            }`}
          >
            {currentAyah ? (
              <p
                dir="rtl"
                className={`font-quran text-3xl sm:text-4xl leading-loose transition-all duration-300 ${
                  voiceHarakatRevealed
                    ? 'text-emerald-800 font-black scale-102 drop-shadow-xs animate-in zoom-in-95'
                    : 'text-slate-800 font-medium'
                }`}
              >
                {voiceHarakatRevealed
                  ? currentAyah.arabicText
                  : removeHarakat(currentAyah.arabicText)}
              </p>
            ) : (
              <p className="text-slate-400">Memuat...</p>
            )}

            {voiceHarakatRevealed && (
              <div className="mt-4 pt-3 border-t border-emerald-200/80 text-xs text-emerald-800 font-black flex items-center justify-center gap-2 animate-in fade-in">
                <Sparkles size={16} className="text-emerald-500 animate-spin" />
                <span>Masya Allah! Harakat Lengkap Terbuka Sempurna ✨</span>
              </div>
            )}
          </div>

          {/* Big Record Voice Button */}
          <div className="py-2 flex flex-col items-center justify-center space-y-2">
            <button
              onClick={() => {
                if (!voiceIsRecording) {
                  playerRef.current?.pause();
                  GlobalAudioManager.stopAll();
                  setVoiceIsRecording(true);
                  setVoiceTimer(0);
                  setVoiceSuccess(null);
                  setVoiceShowCorrection(false);
                  setVoiceHarakatRevealed(false);
                  setVoiceFeedbackMsg(null);
                  liveTranscriptRef.current = '';

                  // Start STT if supported
                  if (VoiceSttService.isSupported()) {
                    try {
                      const rec = VoiceSttService.createRecognition(
                        (transcript) => {
                          liveTranscriptRef.current = transcript;
                        },
                        (err) => {
                          console.warn('STT in Murojaah:', err);
                        },
                        () => {},
                        'ar-SA'
                      );
                      if (rec) {
                        recognitionRef.current = rec;
                        rec.start();
                      }
                    } catch (e) {
                      console.warn('STT start error:', e);
                    }
                  } else {
                    setVoiceFeedbackMsg('Browser ini belum mendukung Web Speech Recognition langsung. Gunakan Chrome/Edge atau latihan dengan Tilawah Coach.');
                  }

                  voiceIntervalRef.current = setInterval(() => {
                    setVoiceTimer((t) => t + 1);
                  }, 1000);
                } else {
                  setVoiceIsRecording(false);
                  if (voiceIntervalRef.current) clearInterval(voiceIntervalRef.current);
                  if (recognitionRef.current) {
                    try {
                      recognitionRef.current.stop();
                    } catch {}
                    recognitionRef.current = null;
                  }

                  // Strict evaluation: no instant free pass
                  if (voiceTimer < 2) {
                    setVoiceFeedbackMsg('Lantunan terlalu singkat (kurang dari 2 detik). Silakan lantunkan ayat secara lengkap ya!');
                    setVoiceSuccess(false);
                    return;
                  }

                  const spoken = liveTranscriptRef.current.trim();
                  if (spoken && currentAyah) {
                    const evalResult = VoiceSttService.evaluateRecitation(currentAyah.arabicText, spoken);
                    setVoiceEvaluationResult(evalResult);
                    if (evalResult.accuracyScore >= 70) {
                      setVoiceHarakatRevealed(true);
                      setVoiceSuccess(true);
                      setHasVoiceSetoranPassed(true);
                      setVoiceFeedbackMsg(null);
                      triggerPopConfetti();
                    } else {
                      setVoiceSuccess(false);
                      setVoiceShowCorrection(true);
                      setVoiceFeedbackMsg(`Akurasi lantunan: ${evalResult.accuracyScore}%. Latihan lagi makhraj dan harakatnya ya santri!`);
                    }
                  } else {
                    // STT transcript empty:
                    if (voiceTimer >= 3) {
                      setVoiceHarakatRevealed(true);
                      setVoiceSuccess(true);
                      setVoiceFeedbackMsg('Lantunan tersimpan. Minta Orang Tua/Ustadz centang konfirmasi lisan di bawah untuk mengesahkan status lancar!');
                      triggerPopConfetti();
                    } else {
                      setVoiceSuccess(false);
                      setVoiceFeedbackMsg('Suara belum terdeteksi. Silakan dekatkan mikrofon atau baca dengan lebih jelas.');
                    }
                  }
                }
              }}
              className={`w-20 h-20 rounded-full flex items-center justify-center text-white text-3xl shadow-xl transition-all cursor-pointer ${
                voiceIsRecording
                  ? 'bg-rose-500 animate-pulse ring-8 ring-rose-200 scale-105'
                  : 'bg-gradient-to-tr from-[#08B9EF] to-[#0496c4] hover:scale-105 active:scale-95'
              }`}
            >
              {voiceIsRecording ? <MicOff size={32} /> : <Mic size={32} />}
            </button>

            <span className="text-xs font-black text-[#164C68]">
              {voiceIsRecording
                ? `Merekam Setoran... (${voiceTimer} dtk) • Ketuk jika selesai`
                : 'Ketuk Mikrofon untuk Setoran'}
            </span>

            {voiceFeedbackMsg && (
              <p className={`text-xs font-bold px-3 py-1.5 rounded-xl text-center max-w-sm ${
                voiceSuccess ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'
              }`}>
                {voiceFeedbackMsg}
              </p>
            )}
          </div>

          {/* Success / Correction Bar */}
          {voiceSuccess && (
            <div className="space-y-3 animate-in zoom-in-95 pt-2">
              <div className="p-4 bg-emerald-50 border-2 border-emerald-300 rounded-3xl text-emerald-900 text-xs font-semibold space-y-2 text-left">
                <div className="flex items-center gap-2 text-sm font-black text-emerald-700">
                  <span>🎉</span>
                  <span>Masya Allah, Setoran Diterima!</span>
                </div>
                {currentAyah?.translationId && (
                  <p className="text-[11px] text-emerald-800 italic">
                    "{currentAyah.translationId}"
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => {
                      if (playerRef.current && currentAyah) {
                        playerRef.current.jumpToAyah(currentAyah.ayahNumber, true);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-200 text-emerald-900 text-xs font-bold hover:bg-emerald-300 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 size={14} /> Dengar Suara Qari
                  </button>
                  <button
                    onClick={() => setVoiceShowCorrection(!voiceShowCorrection)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    {voiceShowCorrection ? 'Tutup Koreksi' : 'Lihat Tampilan Koreksi'}
                  </button>
                </div>
              </div>

              {/* Tampilan Koreksi */}
              {voiceShowCorrection && currentAyah && (
                <div className="p-4 bg-white border-2 border-[#C9E1ED] rounded-3xl text-left space-y-2 animate-in fade-in">
                  <h4 className="text-xs font-black text-[#164C68] flex items-center gap-1.5">
                    <AlertCircle size={15} className="text-[#08B9EF]" />
                    <span>Tampilan Koreksi & Penjelasan Harakat:</span>
                  </h4>
                  <div className="text-[11px] space-y-1">
                    <p className="text-[#8C9BA7]">
                      <strong>Teks Tanpa Harakat:</strong>{' '}
                      <span dir="rtl" className="font-quran text-sm text-[#164C68]">
                        {removeHarakat(currentAyah.arabicText)}
                      </span>
                    </p>
                    <p className="text-emerald-700">
                      <strong>Harakat Lengkap:</strong>{' '}
                      <span dir="rtl" className="font-quran text-base font-bold">
                        {currentAyah.arabicText}
                      </span>
                    </p>
                  </div>
                  <p className="text-[10px] text-[#8C9BA7] pt-1 border-t border-slate-100">
                    Pastikan mad (panjang 2 harakat), tasydid, dan harakat akhir dibaca dengan tartil sesuai makhraj.
                  </p>
                </div>
              )}

              {/* Next Ayah in Murojaah */}
              {currentAyahIndex < ayahs.length - 1 && (
                <Button
                  variant="green"
                  size="md"
                  fullWidth
                  onClick={handleNext}
                  icon={<CheckCircle2 size={16} />}
                >
                  Lanjut ke Ayat {currentAyahIndex + 2}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Audio Player Controls */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-3 sm:p-4 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-full min-w-0 items-center gap-2 text-xs text-[#8C9BA7] sm:w-auto">
          <Volume2 size={16} className="text-[#08B9EF]" />
          <select
            aria-label="Qari murojaah"
            value={reciterId}
            onChange={(e) => {
              setReciterId(e.target.value);
              if (playerRef.current) {
                playerRef.current.reciterId = e.target.value;
                playerRef.current.loadCurrentAyah();
              }
            }}
            className="min-w-0 flex-1 bg-[#EEF8FF] text-[#164C68] font-bold rounded-lg px-2 py-1 border border-[#C9E1ED] max-w-full sm:max-w-[170px] truncate"
          >
            {RECITERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            onClick={handlePrev}
            aria-label="Ayat murojaah sebelumnya"
            disabled={currentAyahIndex === 0 || voiceIsRecording}
            className="w-11 h-11 rounded-2xl bg-[#EEF8FF] text-[#164C68] disabled:opacity-40 flex items-center justify-center hover:bg-[#d8eefc] active:scale-95 transition-all cursor-pointer"
          >
            <SkipBack size={20} />
          </button>

          <button
            onClick={handlePlayPause}
            aria-label={playbackState === 'PLAYING' ? 'Jeda murojaah' : 'Putar murojaah'}
            disabled={voiceIsRecording}
            className="w-14 h-14 rounded-full bg-[#B797F6] text-white disabled:opacity-40 flex items-center justify-center shadow-lg shadow-purple-400/30 hover:bg-[#a682ec] active:scale-95 transition-all cursor-pointer"
          >
            {playbackState === 'PLAYING' ? <Pause size={24} className="fill-white" /> : <Play size={24} className="fill-white ml-0.5" />}
          </button>

          <button
            onClick={handleNext}
            aria-label="Ayat murojaah berikutnya"
            disabled={currentAyahIndex === ayahs.length - 1 || voiceIsRecording}
            className="w-11 h-11 rounded-2xl bg-[#EEF8FF] text-[#164C68] disabled:opacity-40 flex items-center justify-center hover:bg-[#d8eefc] active:scale-95 transition-all cursor-pointer"
          >
            <SkipForward size={20} />
          </button>
        </div>
      </div>

      {/* Honest Verification Gating Panel */}
      <div className="p-3.5 bg-white border border-[#C9E1ED] rounded-2xl flex flex-col items-start sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${
              hasVoiceSetoranPassed || isParentConfirmed
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {hasVoiceSetoranPassed || isParentConfirmed ? (
              <ShieldCheck size={20} />
            ) : (
              <Award size={20} />
            )}
          </div>
          <div className="text-left">
            <span className="text-xs font-black text-[#164C68] block">
              {hasVoiceSetoranPassed
                ? 'Setoran Suara AI Lulus (≥70%)'
                : isParentConfirmed
                ? 'Dikonfirmasi Orang Tua / Ustadz'
                : 'Status: Latihan Mandiri (Perlu Uji Lisan)'}
            </span>
            <span className="text-[11px] text-[#8C9BA7]">
              {hasVoiceSetoranPassed || isParentConfirmed
                ? 'Memenuhi syarat sah penguasaan blok (MEMORIZED).'
                : 'Centang jika disimak lisan oleh Ayah/Bunda tanpa mic.'}
            </span>
          </div>
        </div>

        <label className="flex min-h-11 min-w-11 items-center gap-1.5 cursor-pointer bg-slate-50 hover:bg-slate-100 p-2 rounded-xl border border-slate-200 transition-colors">
          <input
            type="checkbox"
            checked={isParentConfirmed}
            onChange={(e) => setIsParentConfirmed(e.target.checked)}
            className="w-4 h-4 rounded text-[#08B9EF] focus:ring-[#08B9EF]"
          />
          <span className="text-xs font-bold text-[#164C68] whitespace-nowrap">
            Konfirmasi Ortu
          </span>
        </label>
      </div>

      {/* Complete Murojaah Button */}
      <Button
        variant="purple"
        size="lg"
        fullWidth
        onClick={handleFinishMurojaah}
        icon={<CheckCircle2 size={20} />}
      >
        Selesai Muroja'ah Blok Ini
      </Button>

      {/* Celebratory Reward Modal with honest performance breakdown */}
      <RewardModal
        isOpen={rewardModalOpen}
        onClose={() => setRewardModalOpen(false)}
        title={earnedStars >= 4 ? "Muroja'ah Tuntas & Lancar!" : "Latihan Muroja'ah Dicatat!"}
        message={
          earnedStars >= 4
            ? `Masya Allah! Kamu telah menuntaskan review teruji untuk ${activeBlock.name} Surah ${surahMeta.nameLatin}.`
            : `Alhamdulillah! Pengulangan bertambah untuk ${activeBlock.name}. Uji setoran suara atau konfirmasi orang tua untuk meraih bintang penuh!`
        }
        sourceNodeTitle={`${surahMeta.nameLatin} ${activeBlock.name}`}
        starsEarned={earnedStars}
        xpEarned={earnedXp}
        breakdownItems={rewardBreakdown}
        nextLabel="Selesai"
        onNext={() => {
          setRewardModalOpen(false);
          onFinishMurojaah();
        }}
      />

      {/* Subtle Companion Mascot in corner */}
      <SubtleCompanionReaction
        companion={companion}
        pulseTrigger={companionPulseTrigger}
        message="Lumi bangga! Ingatanmu makin kokoh ✨"
      />
    </div>
  );
};
