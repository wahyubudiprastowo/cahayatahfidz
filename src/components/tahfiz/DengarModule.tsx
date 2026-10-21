import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Headphones,
  CheckCircle,
  Volume2,
  ListMusic,
  RotateCcw,
  Sparkles,
  HelpCircle,
  Award,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { getBlocksForSurah } from '../../data/blocksData';
import { getSurahAyahs } from '../../data/quranData';
import { RECITERS, getAyahAudioUrl } from '../../data/recitersData';
import {
  QuranAudioPlayer,
  PlaybackState,
  AudioProgressInfo,
  GlobalAudioManager,
  getActiveWordIndexFromProgress,
} from '../../services/audioService';
import { AyahData, MemorizationBlock } from '../../types';
import { ArabicText } from '../common/ArabicText';
import { Button } from '../common/Button';
import { StorageService } from '../../services/storageService';
import { CompanionService } from '../../services/companionService';
import { SubtleCompanionReaction } from '../companion/SubtleCompanionReaction';

interface DengarModuleProps {
  initialSurahNumber?: number;
  initialBlockNumber?: number;
  accountTier?: 'guest' | 'free' | 'pro';
  onProceedToLatihan: (surahNumber: number, blockNumber: number) => void;
  onBack: () => void;
  onOpenRegisterModal?: () => void;
  onOpenPlanModal?: () => void;
}

export const DengarModule: React.FC<DengarModuleProps> = ({
  initialSurahNumber = 1,
  initialBlockNumber = 1,
  accountTier = 'guest',
  onProceedToLatihan,
  onOpenRegisterModal,
  onOpenPlanModal,
}) => {
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(initialSurahNumber);
  const [selectedBlockNumber, setSelectedBlockNumber] = useState<number>(initialBlockNumber);
  const [currentAyahNumber, setCurrentAyahNumber] = useState<number>(1);

  const [allAyahsInSurah, setAllAyahsInSurah] = useState<AyahData[]>([]);
  const [reciterId, setReciterId] = useState<string>('alafasy');
  const [ayahRepeats, setAyahRepeats] = useState<number>(3);
  const [blockRepeats, setBlockRepeats] = useState<number>(3); // -1 for infinity
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [singleAyahMode, setSingleAyahMode] = useState<boolean>(false);

  const [playbackState, setPlaybackState] = useState<PlaybackState>('IDLE');
  const [progressInfo, setProgressInfo] = useState<AudioProgressInfo | null>(null);
  const [activeWordIndex, setActiveWordIndex] = useState<number | null>(null);
  const [companionPulseTrigger, setCompanionPulseTrigger] = useState<number>(0);
  const [hasListenedAudio, setHasListenedAudio] = useState<boolean>(false);

  const activeChildId = StorageService.getActiveChildId();
  const companion = CompanionService.getCompanionData(activeChildId);
  const accessibleSurahs = useMemo(() => SURAHS_METADATA, []);

  const playerRef = useRef<QuranAudioPlayer | null>(null);

  const surahMeta = useMemo(() => {
    return SURAHS_METADATA.find((s) => s.number === selectedSurahNumber) || SURAHS_METADATA[0];
  }, [selectedSurahNumber]);

  const blocks = useMemo(() => {
    return getBlocksForSurah(surahMeta.number, surahMeta.ayahCount);
  }, [surahMeta]);

  const activeBlock = useMemo(() => {
    return (
      blocks.find((b) => b.blockNumber === selectedBlockNumber) ||
      blocks[0] || {
        id: `${surahMeta.number}-1`,
        surahNumber: surahMeta.number,
        blockNumber: 1,
        startAyah: 1,
        endAyah: Math.min(4, surahMeta.ayahCount),
        name: 'Blok 1',
      }
    );
  }, [blocks, selectedBlockNumber, surahMeta]);

  // Ayahs belonging to active block
  const blockAyahs = useMemo(() => {
    if (allAyahsInSurah.length === 0) return [];
    return allAyahsInSurah.filter(
      (a) => a.ayahNumber >= activeBlock.startAyah && a.ayahNumber <= activeBlock.endAyah
    );
  }, [allAyahsInSurah, activeBlock]);

  // Currently focused ayah data
  const currentAyah = useMemo(() => {
    return allAyahsInSurah.find((a) => a.ayahNumber === currentAyahNumber) || blockAyahs[0] || allAyahsInSurah[0];
  }, [allAyahsInSurah, currentAyahNumber, blockAyahs]);

  const currentAyahRef = useRef(currentAyah);
  currentAyahRef.current = currentAyah;

  // Micro-drill: audio_to_ayah (Dengar -> Tunjuk ayat mana)
  const [showDrillModal, setShowDrillModal] = useState<boolean>(false);
  const [drillTargetAyah, setDrillTargetAyah] = useState<AyahData | null>(null);
  const [drillOptions, setDrillOptions] = useState<AyahData[]>([]);
  const [drillSelectedAyah, setDrillSelectedAyah] = useState<number | null>(null);
  const [drillFeedback, setDrillFeedback] = useState<'correct' | 'incorrect' | null>(null);
  const [isDrillCompleted, setIsDrillCompleted] = useState<boolean>(() => {
    const blocks = StorageService.getBlockProgress(activeChildId);
    const existing = blocks.find((b) => b.surahNumber === selectedSurahNumber && b.blockNumber === activeBlock.blockNumber);
    return Boolean(existing?.dengarCompleted);
  });
  const [drillAudioPlaying, setDrillAudioPlaying] = useState<boolean>(false);
  const drillAudioRef = useRef<HTMLAudioElement | null>(null);

  const startMiniDrill = () => {
    playerRef.current?.pause();
    if (blockAyahs.length === 0) return;
    const target = blockAyahs[Math.floor(Math.random() * blockAyahs.length)];
    const distractors = (allAyahsInSurah.length > 1 ? allAyahsInSurah : blockAyahs)
      .filter((a) => a.ayahNumber !== target.ayahNumber)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);
    const options = [target, ...distractors].sort(() => Math.random() - 0.5);

    setDrillTargetAyah(target);
    setDrillOptions(options);
    setDrillSelectedAyah(null);
    setDrillFeedback(null);
    setShowDrillModal(true);

    playDrillAudio(target.ayahNumber);
  };

  const playDrillAudio = (ayahNum: number) => {
    if (drillAudioRef.current) {
      drillAudioRef.current.pause();
    }
    const audioUrl = getAyahAudioUrl(reciterId, selectedSurahNumber, ayahNum);
    const audio = new Audio(audioUrl);
    drillAudioRef.current = audio;
    setDrillAudioPlaying(true);
    audio.play().catch(() => {});
    audio.onended = () => setDrillAudioPlaying(false);
    audio.onerror = () => setDrillAudioPlaying(false);
  };

  const handleSelectDrillOption = (ayah: AyahData) => {
    if (!drillTargetAyah || drillFeedback === 'correct') return;
    setDrillSelectedAyah(ayah.ayahNumber);
    const isCorrect = ayah.ayahNumber === drillTargetAyah.ayahNumber;
    if (isCorrect) {
      setDrillFeedback('correct');
      setIsDrillCompleted(true);
      StorageService.setBlockDengarCompleted(activeChildId, selectedSurahNumber, activeBlock.blockNumber, true);
      StorageService.recordPoints(
        activeChildId,
        'GAME',
        15,
        3,
        `Tebak Ayat Tartil ${surahMeta.nameLatin} (${activeBlock.name})`,
        'dengar_drill',
        `dengar-drill-${selectedSurahNumber}-${activeBlock.blockNumber}`
      );
      try {
        confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
      } catch {}
    } else {
      setDrillFeedback('incorrect');
    }
  };

  // Clean up drill audio on unmount
  useEffect(() => {
    return () => {
      if (drillAudioRef.current) {
        drillAudioRef.current.pause();
        drillAudioRef.current = null;
      }
    };
  }, []);

  // Initialize Player once on mount (persistent across ayah changes)
  useEffect(() => {
    const player = new QuranAudioPlayer();
    playerRef.current = player;

    player.onStateChange = (state) => {
      setPlaybackState(state);
      if (state === 'PLAYING') {
        setHasListenedAudio(true);
      }
    };
    player.onProgressUpdate = (info) => {
      setProgressInfo(info);
      const curr = currentAyahRef.current;
      const found = getActiveWordIndexFromProgress(curr?.words, info.currentTimeMs, info.durationMs);
      setActiveWordIndex(found);
    };
    player.onAyahChange = (ayahNum) => {
      setCurrentAyahNumber(ayahNum);
      setActiveWordIndex(null);
      setCompanionPulseTrigger((prev) => prev + 1);
    };

    const unsubStop = GlobalAudioManager.addStopListener((source) => {
      if (source && playerRef.current && source === playerRef.current) {
        return;
      }
      setPlaybackState('IDLE');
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

  // Load Ayahs whenever Surah changes
  useEffect(() => {
    let isMounted = true;
    getSurahAyahs(selectedSurahNumber).then((data) => {
      if (!isMounted) return;
      setAllAyahsInSurah(data);

      const surahBlocks = getBlocksForSurah(selectedSurahNumber, data.length || 7);
      const firstBlock = surahBlocks[0];
      setSelectedBlockNumber(firstBlock.blockNumber);
      setCurrentAyahNumber(firstBlock.startAyah);
      setActiveWordIndex(null);

      if (playerRef.current) {
        playerRef.current.setConfiguration({
          reciterId,
          surahNumber: selectedSurahNumber,
          startAyah: firstBlock.startAyah,
          endAyah: firstBlock.endAyah,
          ayahRepeats,
          blockRepeats,
          playbackRate: playbackSpeed,
          singleAyahMode,
        });
        playerRef.current.loadCurrentAyah();
      }
    });

    return () => {
      isMounted = false;
    };
  }, [selectedSurahNumber]);

  // Update player when block changes
  const handleSelectBlock = (block: MemorizationBlock) => {
    setSelectedBlockNumber(block.blockNumber);
    setCurrentAyahNumber(block.startAyah);
    setActiveWordIndex(null);

    if (playerRef.current) {
      playerRef.current.setConfiguration({
        reciterId,
        surahNumber: selectedSurahNumber,
        startAyah: block.startAyah,
        endAyah: block.endAyah,
        ayahRepeats,
        blockRepeats,
        playbackRate: playbackSpeed,
        singleAyahMode,
      });
      playerRef.current.loadCurrentAyah();
    }
  };

  // Direct single ayah selection (allows listening one by one!)
  const handleSelectAyahDirect = (ayahNum: number, onlyThisAyah: boolean = false) => {
    setCurrentAyahNumber(ayahNum);
    setActiveWordIndex(null);

    if (playerRef.current) {
      playerRef.current.jumpToAyah(ayahNum, onlyThisAyah);
    }
  };

  const handlePlayPause = () => {
    playerRef.current?.togglePlayPause();
  };

  const handleNext = () => {
    playerRef.current?.nextAyah();
  };

  const handlePrev = () => {
    playerRef.current?.previousAyah();
  };

  const handleSpeedToggle = () => {
    const speeds = [0.75, 1.0, 1.25];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    setPlaybackSpeed(nextSpeed);
    playerRef.current?.setSpeed(nextSpeed);
  };

  const handleReciterChange = (newReciterId: string) => {
    setReciterId(newReciterId);
    if (playerRef.current) {
      playerRef.current.reciterId = newReciterId;
      playerRef.current.loadCurrentAyah();
      if (playbackState === 'PLAYING') {
        playerRef.current.play();
      }
    }
  };

  const toggleSingleAyahMode = () => {
    const newVal = !singleAyahMode;
    setSingleAyahMode(newVal);
    if (playerRef.current) {
      playerRef.current.singleAyahMode = newVal;
    }
  };

  return (
    <div className="space-y-4 pb-24 animate-in fade-in duration-200">
      {/* Surah & Block Selector Bar */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-3.5 shadow-xs flex flex-wrap gap-2 items-center justify-between">
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-[#8C9BA7]">Surah:</label>
          <select
            value={selectedSurahNumber}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (!StorageService.isSurahUnlockedForTahfiz(next, accountTier)) {
                if (accountTier === 'guest') onOpenRegisterModal?.();
                else onOpenPlanModal?.();
                return;
              }
              setSelectedSurahNumber(next);
            }}
            className="bg-[#EEF8FF] border border-[#C9E1ED] text-xs font-bold text-[#164C68] rounded-xl px-2.5 py-1.5 focus:outline-[#08B9EF]"
          >
            {accessibleSurahs.map((s) => (
              <option key={s.number} value={s.number}>
                {!StorageService.isSurahUnlockedForTahfiz(s.number, accountTier) ? '🔒 ' : ''}{s.number}. {s.nameLatin} ({s.nameArabic})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-[#8C9BA7]">Blok:</label>
          <select
            value={activeBlock.blockNumber}
            onChange={(e) => {
              const b = blocks.find((item) => item.blockNumber === Number(e.target.value));
              if (b) handleSelectBlock(b);
            }}
            className="bg-[#EEF8FF] border border-[#C9E1ED] text-xs font-bold text-[#164C68] rounded-xl px-2.5 py-1.5 focus:outline-[#08B9EF]"
          >
            {blocks.map((b) => (
              <option key={b.id} value={b.blockNumber}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Direct Ayah Selection Buttons (Allows listening one-by-one!) */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-3.5 shadow-xs space-y-2">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-1.5 text-[#164C68]">
            <ListMusic size={14} className="text-[#08B9EF]" /> PILIH AYAT LANGSUNG:
          </span>
          <button
            onClick={toggleSingleAyahMode}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
              singleAyahMode
                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                : 'bg-[#EEF8FF] text-[#08B9EF] border border-[#C9E1ED]'
            }`}
          >
            {singleAyahMode ? 'Mode: Putar 1 Ayat Saja' : 'Mode: Putar Berkelanjutan'}
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {blockAyahs.map((a) => {
            const isSelected = a.ayahNumber === currentAyahNumber;

            return (
              <button
                key={a.ayahNumber}
                onClick={() => handleSelectAyahDirect(a.ayahNumber, singleAyahMode)}
                className={`min-w-[50px] h-10 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-[#08B9EF] text-white shadow-sm scale-105 ring-2 ring-cyan-200'
                    : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                }`}
              >
                Ayat {a.ayahNumber}
              </button>
            );
          })}
        </div>
      </div>

      {/* Reciter & Repetition Settings */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-4 shadow-xs space-y-3">
        {/* Reciter Picker */}
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-[#8C9BA7] flex items-center gap-1.5">
            <Volume2 size={16} className="text-[#08B9EF]" /> Pilihan Qari:
          </span>
          <select
            value={reciterId}
            onChange={(e) => handleReciterChange(e.target.value)}
            className="bg-[#EEF8FF] border border-[#C9E1ED] text-xs font-bold text-[#164C68] rounded-xl px-2 py-1 max-w-[210px] truncate"
          >
            {RECITERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {/* Repetition Controls */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="text-[11px] font-bold text-[#8C9BA7] block mb-1">
              Ulang Tiap Ayat:
            </label>
            <div className="flex gap-1">
              {[1, 3, 5, 7].map((count) => (
                <button
                  key={count}
                  onClick={() => {
                    setAyahRepeats(count);
                    if (playerRef.current) playerRef.current.targetAyahRepeats = count;
                  }}
                  className={`flex-1 py-1 rounded-xl text-xs font-bold transition-all ${
                    ayahRepeats === count
                      ? 'bg-[#08B9EF] text-white shadow-xs'
                      : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefb]'
                  }`}
                >
                  {count}x
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-[#8C9BA7] block mb-1">
              Ulang Blok:
            </label>
            <div className="flex gap-1">
              {[1, 3, 5, -1].map((count) => (
                <button
                  key={count}
                  onClick={() => {
                    setBlockRepeats(count);
                    if (playerRef.current) playerRef.current.targetBlockRepeats = count;
                  }}
                  className={`flex-1 py-1 rounded-xl text-xs font-bold transition-all ${
                    blockRepeats === count
                      ? 'bg-[#FF946F] text-white shadow-xs'
                      : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefb]'
                  }`}
                >
                  {count === -1 ? '∞' : `${count}x`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Quran Card with Large Authentic Arabic Typography */}
      <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-6 shadow-sm min-h-[230px] flex flex-col justify-between relative overflow-hidden">
        {/* Top Info */}
        <div className="flex items-center justify-between text-xs text-[#8C9BA7] font-semibold mb-3">
          <span className="font-heading text-[#164C68]">
            Surah {surahMeta.nameLatin} ({surahMeta.nameArabic}) • {activeBlock.name}
          </span>
          <span className="bg-[#EEF8FF] text-[#08B9EF] px-2.5 py-1 rounded-full font-bold">
            Ayat {currentAyah?.ayahNumber || activeBlock.startAyah} / {surahMeta.ayahCount}
          </span>
        </div>

        {/* Authentic Quran Text with Synchronized Word Highlight */}
        <div className="my-3 py-2">
          {currentAyah ? (
            <ArabicText
              arabicText={currentAyah.arabicText}
              ayahNumber={currentAyah.ayahNumber}
              words={currentAyah.words}
              activeWordIndex={activeWordIndex}
              fontSize="large"
            />
          ) : (
            <div className="text-center py-8 text-[#8C9BA7] font-medium">
              Memuat ayat Al-Qur'an...
            </div>
          )}

          {/* Authentic Indonesian Kemenag Translation */}
          {currentAyah?.translationId && (
            <p className="text-xs text-[#164C68] mt-4 font-medium leading-relaxed border-t border-slate-100 pt-3">
              "{currentAyah.translationId}"
            </p>
          )}
        </div>

        {/* Repetition Cycle Indicator */}
        <div className="flex items-center justify-between text-[11px] text-[#8C9BA7] font-medium pt-2 border-t border-slate-100">
          <span>
            Putaran Ayat: {progressInfo?.currentAyahRepeat || 1}/{ayahRepeats}
          </span>
          <span>
            Putaran Blok: {progressInfo?.currentBlockRepeat || 1}/{blockRepeats === -1 ? '∞' : blockRepeats}
          </span>
        </div>
      </div>

      {/* Audio Player Controls */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-4 shadow-sm flex items-center justify-between">
        <button
          onClick={handleSpeedToggle}
          className="flex items-center justify-center w-11 h-11 rounded-2xl bg-[#EEF8FF] text-[#164C68] font-bold text-xs hover:bg-[#d9effc] active:scale-95 transition-all"
          title="Kecepatan Bacaan"
        >
          {playbackSpeed}x
        </button>

        <div className="flex items-center gap-3">
          <button
            onClick={handlePrev}
            aria-label="Ayat Sebelumnya"
            className="w-12 h-12 rounded-2xl bg-[#EEF8FF] text-[#164C68] flex items-center justify-center hover:bg-[#d9effc] active:scale-95 transition-all"
          >
            <SkipBack size={22} />
          </button>

          <button
            onClick={handlePlayPause}
            aria-label={playbackState === 'PLAYING' ? 'Jeda' : 'Putar'}
            className="w-16 h-16 rounded-full bg-[#08B9EF] text-white flex items-center justify-center shadow-lg shadow-cyan-500/30 hover:bg-[#07a6d7] active:scale-95 transition-all"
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
            className="w-12 h-12 rounded-2xl bg-[#EEF8FF] text-[#164C68] flex items-center justify-center hover:bg-[#d9effc] active:scale-95 transition-all"
          >
            <SkipForward size={22} />
          </button>
        </div>

        <button
          onClick={() => {
            if (playerRef.current) {
              playerRef.current.currentAyahRepeat = 1;
              playerRef.current.loadCurrentAyah();
              playerRef.current.play();
            }
          }}
          className="flex items-center justify-center w-11 h-11 rounded-2xl bg-[#EEF8FF] text-[#164C68] hover:bg-[#d9effc] active:scale-95 transition-all"
          title="Ulangi Ayat Ini"
        >
          <RotateCcw size={18} />
        </button>
      </div>

      {/* Micro-Drill Step 1: Tebak Ayat Mini-Game (audio_to_ayah) */}
      <div className={`p-4 rounded-3xl border-2 transition-all ${
        isDrillCompleted
          ? 'bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100/60 border-emerald-300'
          : 'bg-gradient-to-r from-amber-50 via-orange-50 to-yellow-50 border-amber-300 shadow-sm'
      }`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-lg shrink-0 ${
              isDrillCompleted ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-amber-950'
            }`}>
              {isDrillCompleted ? '⭐' : '🎯'}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  isDrillCompleted ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-950'
                }`}>
                  {isDrillCompleted ? 'Tantangan Dengar Lulus' : 'Micro-Drill Step 1'}
                </span>
                <span className="text-xs font-bold text-slate-500">• Tebak Ayat</span>
              </div>
              <h4 className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">
                {isDrillCompleted
                  ? 'Ketajaman menyimakmu sudah teruji! +15 XP 🌟'
                  : 'Dengarkan suara Qari & tunjuk ayat yang benar'}
              </h4>
            </div>
          </div>

          <button
            onClick={startMiniDrill}
            className={`px-3 py-2 rounded-xl text-xs font-black shadow-xs cursor-pointer active:scale-95 transition-all shrink-0 flex items-center gap-1.5 ${
              isDrillCompleted
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
            }`}
          >
            <span>{isDrillCompleted ? 'Ulangi Drill ↻' : 'Tebak Ayat ➔'}</span>
          </button>
        </div>
      </div>

      {/* Mini Drill Modal */}
      {showDrillModal && drillTargetAyah && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl border-2 border-amber-300 relative">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-400 text-amber-950 flex items-center justify-center font-black">
                  🎯
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#164C68]">Tantangan Dengar: Tebak Ayat</h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {surahMeta.nameLatin} • {activeBlock.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (drillAudioRef.current) drillAudioRef.current.pause();
                  setShowDrillModal(false);
                }}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Audio Playback Button */}
            <div className="bg-amber-50 rounded-2xl p-4 text-center space-y-2 border border-amber-200">
              <p className="text-xs text-amber-900 font-semibold">
                Dengarkan lantunan tartil Qari di bawah ini:
              </p>
              <button
                onClick={() => playDrillAudio(drillTargetAyah.ayahNumber)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 text-amber-950 font-black text-xs shadow-md cursor-pointer active:scale-95 transition-all"
              >
                <Volume2 size={16} className={drillAudioPlaying ? 'animate-bounce' : ''} />
                <span>{drillAudioPlaying ? 'Sedang Memutar Suara... 🔊' : 'Putar Ulang Suara Qari 🔊'}</span>
              </button>
            </div>

            {/* Options */}
            <div className="space-y-2">
              <p className="text-xs font-black text-[#164C68]">Pilih ayat yang baru saja dibacakan:</p>
              <div className="space-y-2" dir="rtl">
                {drillOptions.map((opt) => {
                  const isSelected = drillSelectedAyah === opt.ayahNumber;
                  const isCorrect = opt.ayahNumber === drillTargetAyah.ayahNumber;
                  let btnColor = 'bg-slate-50 border-slate-200 hover:bg-amber-50 hover:border-amber-300 text-[#164C68]';
                  if (drillFeedback && isSelected) {
                    btnColor = isCorrect
                      ? 'bg-emerald-100 border-emerald-400 text-emerald-900 ring-2 ring-emerald-300'
                      : 'bg-rose-100 border-rose-400 text-rose-900 ring-2 ring-rose-300';
                  } else if (drillFeedback === 'correct' && isCorrect) {
                    btnColor = 'bg-emerald-100 border-emerald-400 text-emerald-900';
                  }

                  return (
                    <button
                      key={opt.ayahNumber}
                      onClick={() => handleSelectDrillOption(opt)}
                      className={`w-full p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer ${btnColor}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-quran text-xl sm:text-2xl leading-relaxed">
                          {opt.arabicText}
                        </span>
                        <span className="text-[11px] font-bold text-slate-500 shrink-0 font-sans px-2 py-0.5 rounded-md bg-white/80">
                          Ayat {opt.ayahNumber}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Feedback Message */}
            {drillFeedback === 'correct' && (
              <div className="p-3 bg-emerald-100 border border-emerald-300 rounded-2xl text-center space-y-1 animate-in zoom-in-95">
                <span className="text-lg">🎉</span>
                <p className="text-xs font-black text-emerald-900">
                  Masya Allah, Tepat Sekali! Kamu lulus tantangan Dengar.
                </p>
                <p className="text-[11px] text-emerald-700">
                  +15 XP & Bintang Menyimak telah ditambahkan ke profilmu!
                </p>
              </div>
            )}

            {drillFeedback === 'incorrect' && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-center space-y-1">
                <p className="text-xs font-black text-rose-900">
                  Belum tepat ananda, coba putar ulang suaranya dan dengarkan sekali lagi! 🤲
                </p>
              </div>
            )}

            {/* Footer Buttons */}
            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => {
                  if (drillAudioRef.current) drillAudioRef.current.pause();
                  setShowDrillModal(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
              {isDrillCompleted && (
                <button
                  onClick={() => {
                    if (drillAudioRef.current) drillAudioRef.current.pause();
                    setShowDrillModal(false);
                    onProceedToLatihan(selectedSurahNumber, activeBlock.blockNumber);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-md cursor-pointer active:scale-95 transition-all flex items-center justify-center gap-1.5"
                >
                  <span>Lanjut Latihan (Step 2) ➔</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CTA: Ready for Step 2 Latihan */}
      <Button
        variant="purple"
        size="lg"
        fullWidth
        onClick={() => {
          playerRef.current?.pause();
          if (hasListenedAudio) {
            const today = new Date().toISOString().split('T')[0];
            StorageService.recordPoints(
              activeChildId,
              'PRACTICE_AYAH',
              10,
              2,
              `Mendengarkan Tartil ${surahMeta.nameLatin} ${activeBlock.name}`,
              'dengar_block',
              `${activeChildId}_${selectedSurahNumber}_${activeBlock.blockNumber}_${today}`
            );
            CompanionService.recordActivity(activeChildId, 'dengar', 10, 2);
          }
          onProceedToLatihan(selectedSurahNumber, activeBlock.blockNumber);
        }}
        icon={<CheckCircle size={20} />}
      >
        Sudah Paham Nadanya? Lanjut Latihan!
      </Button>

      {/* Subtle Companion Presence in corner */}
      <SubtleCompanionReaction
        companion={companion}
        pulseTrigger={companionPulseTrigger}
        message="Lumi suka nada tartil ini 🎵"
      />
    </div>
  );
};
