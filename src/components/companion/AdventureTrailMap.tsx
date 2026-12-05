import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Compass,
  Lock,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Star,
  MapPin,
  Trophy,
  ArrowRight,
  Gift,
  Volume2,
  VolumeX,
  Layers,
  Ship,
  Eye,
  Award,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChildProfile, LearningGraph, LearningNode } from '../../types';
import { CompanionData, WorldLand, StageConfig } from '../../types/companion';
import { WORLD_LANDS, getStageForXp } from '../../data/companionData';
import { StorageService } from '../../services/storageService';
import { CompanionSprite } from './CompanionSprite';
import { WorldLandVisual } from './WorldLandVisuals';
import { RewardStarVisual, RewardOrbVisual } from './ObjectVisuals';
import { useAppAuth } from '../auth/ClerkAuthContext';
import type { IslandSceneItem } from './BrightoriaStyleTrailScene';

const BrightoriaStyleTrailScene = React.lazy(() =>
  import('./BrightoriaStyleTrailScene').then((m) => ({ default: m.BrightoriaStyleTrailScene }))
);

interface AdventureTrailMapProps {
  child: ChildProfile;
  companion: CompanionData;
  onNavigateToLand: (tab: 'tahfiz' | 'alquran', subView?: string) => void;
  onSelectLandModal?: (land: WorldLand) => void;
}

// Simple Web Audio synthesizer for playful offline children's game SFX
const playChimeSound = (type: 'jump' | 'chest' | 'lock') => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;

    if (type === 'jump') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'chest') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.25, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.08 + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.3);
      });
    } else if (type === 'lock') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.1);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  } catch {
    // Ignore audio context error if disabled in browser
  }
};

interface TrailPoint {
  id: string;
  landIndex: number;
  x: number;
  y: number;
  biomeTheme: string;
  regionTitle: string;
  stars: number;
}

// Master Canvas Dimensions strictly 1:1 matching archipelago_papercut_map_portrait.jpg (768 x 1376)
const MAP_WIDTH = 768;
const MAP_HEIGHT = 1376;

// 10 Island Points arranged in an organic serpentine S-curve matching the generated 3D paper-cut overworld map
const ARCHIPELAGO_POINTS: TrailPoint[] = [
  { id: 'recitation_lake', landIndex: 0, x: 375, y: 1190, biomeTheme: 'Danau Tartil', regionTitle: 'Teluk Al-Kautsar', stars: 3 },
  { id: 'memory_mountain', landIndex: 1, x: 620, y: 1045, biomeTheme: 'Bukit Ziadah', regionTitle: 'Dataran Zamrud', stars: 3 },
  { id: 'moon_valley', landIndex: 2, x: 620, y: 840, biomeTheme: 'Lembah Murojaah', regionTitle: 'Oase Sabit Emas', stars: 3 },
  { id: 'echo_cave', landIndex: 3, x: 295, y: 920, biomeTheme: 'Gua Gema', regionTitle: 'Karang Kristal Ungu', stars: 3 },
  { id: 'iqra_village', landIndex: 4, x: 275, y: 700, biomeTheme: 'Desa Iqra', regionTitle: 'Ibukota Harapan', stars: 3 },
  { id: 'tajwid_forest', landIndex: 5, x: 470, y: 605, biomeTheme: 'Hutan Tajwid', regionTitle: 'Rimbaraya Tartil', stars: 3 },
  { id: 'quran_river', landIndex: 6, x: 700, y: 615, biomeTheme: 'Sungai Al-Qur\'an', regionTitle: 'Air Terjun Cahaya', stars: 3 },
  { id: 'word_garden', landIndex: 7, x: 270, y: 415, biomeTheme: 'Taman Kosakata', regionTitle: 'Kebun Mekar Firdaus', stars: 3 },
  { id: 'wisdom_library', landIndex: 8, x: 645, y: 380, biomeTheme: 'Pustaka Hikmah', regionTitle: 'Citadel Menara Awan', stars: 3 },
  { id: 'story_camp', landIndex: 9, x: 480, y: 160, biomeTheme: 'Puncak Mahkota', regionTitle: 'Puncak Mahkota Hafiz', stars: 3 },
];

// Map each island of the Adventure Map directly to unified Learning Graph nodes
export const LAND_NODE_MAPPING: Record<number, string[]> = {
  0: ['hafalan-block-1-1', 'hafalan-block-1-2', 'iqra-letter-alif-ba'],
  1: ['hafalan-block-114-1', 'hafalan-block-114-2', 'hafalan-block-113-1'],
  2: ['hafalan-block-112-1', 'hafalan-block-111-1', 'hafalan-block-111-2'],
  3: ['tajwid-makharij', 'tajwid-qalqalah'],
  4: ['iqra-jilid-1', 'iqra-jilid-2', 'iqra-jilid-3'],
  5: ['tajwid-izhar', 'tajwid-idgham-bighunnah', 'tajwid-idgham-bilaghunnah', 'tajwid-iqlab', 'tajwid-ikhfa'],
  6: ['iqra-jilid-4', 'iqra-jilid-5', 'iqra-jilid-6'],
  7: ['vocab-level-1-milestone', 'vocab-level-2-milestone', 'vocab-1', 'vocab-2', 'vocab-3'],
  8: ['tafsir-1-1', 'tafsir-112-1', 'tafsir-114-1'],
  9: ['hafalan-block-67-1', 'hafalan-block-18-1'],
};

export const AdventureTrailMap: React.FC<AdventureTrailMapProps> = ({
  child,
  companion,
  onNavigateToLand,
  onSelectLandModal,
}) => {
  const { isSignedIn } = useAppAuth();
  const [mapViewMode, setMapViewMode] = useState<'archipelago' | 'journey'>('archipelago');

  // Real-time Learning Graph State for the active child
  const [learningGraph, setLearningGraph] = useState<LearningGraph>(() =>
    StorageService.getLearningGraph(child.id)
  );

  useEffect(() => {
    if (isSignedIn) {
      void StorageService.hydrateLearningGraphFromCloud(child.id).then(setLearningGraph);
    }
    const handleUpdate = () => {
      setLearningGraph(StorageService.getLearningGraph(child.id));
    };
    window.addEventListener('cahaya_tahfiz_graph_updated', handleUpdate);
    return () => window.removeEventListener('cahaya_tahfiz_graph_updated', handleUpdate);
  }, [child.id, isSignedIn]);

  // Highest unlocked level index based on child's current level
  const highestUnlockedIndex = Math.max(
    0,
    WORLD_LANDS.findIndex((l) => l.levelRequired > child.level) === -1
      ? WORLD_LANDS.length - 1
      : WORLD_LANDS.findIndex((l) => l.levelRequired > child.level) - 1
  );

  const [activeLevelIdx, setActiveLevelIdx] = useState<number>(highestUnlockedIndex);
  const [isJumping, setIsJumping] = useState<boolean>(false);
  const [openedChest, setOpenedChest] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const stageConfig: StageConfig = getStageForXp(companion.xp);
  const activeLand = WORLD_LANDS[activeLevelIdx];
  const activePoint = ARCHIPELAGO_POINTS[activeLevelIdx];
  const isLandLocked = child.level < activeLand.levelRequired;

  // Real Learning Graph nodes for currently focused land
  const activeLandNodeIds = LAND_NODE_MAPPING[activeLevelIdx] || [];
  const activeLandNodes = activeLandNodeIds
    .map((id) => learningGraph.nodes[id])
    .filter(Boolean) as LearningNode[];

  const landMasteredCount = activeLandNodes.filter(
    (n) => learningGraph.userProgress[n.nodeId]?.status === 'mastered'
  ).length;

  const landMasteryPct =
    activeLandNodes.length > 0
      ? Math.round(
          activeLandNodes.reduce(
            (acc, n) => acc + (learningGraph.userProgress[n.nodeId]?.mastery || 0),
            0
          ) / activeLandNodes.length
        )
      : 0;

  const islandSceneItems = useMemo<IslandSceneItem[]>(
    () =>
      WORLD_LANDS.map((land, idx) => {
        const nodeIds = LAND_NODE_MAPPING[idx] || [];
        const nodes = nodeIds.map((id) => learningGraph.nodes[id]).filter(Boolean) as LearningNode[];
        const masteryPct =
          nodes.length > 0
            ? Math.round(
                nodes.reduce((acc, n) => acc + (learningGraph.userProgress[n.nodeId]?.mastery || 0), 0) /
                  nodes.length
              )
            : 0;
        const shortTitle = land.name.split(' (')[0];
        const shortSubtitle = land.tagline.includes('•')
          ? land.tagline.split('•')[1].trim()
          : land.tagline;
        return {
          land,
          index: idx,
          masteryPct,
          isLocked: child.level < land.levelRequired,
          shortTitle,
          shortSubtitle,
        };
      }),
    [child.level, learningGraph]
  );

  // Trigger celebration confetti
  const triggerCelebration = () => {
    try {
      confetti({
        particleCount: 35,
        spread: 75,
        origin: { y: 0.65 },
        colors: ['#08B9EF', '#81E850', '#FFD83E', '#B797F6', '#FF946F'],
      });
    } catch {
      // Ignore
    }
  };

  const handleSelectLevel = (index: number) => {
    if (index === activeLevelIdx) return;
    setIsJumping(true);
    setActiveLevelIdx(index);

    if (child.level >= WORLD_LANDS[index].levelRequired) {
      playChimeSound('jump');
      triggerCelebration();
    } else {
      playChimeSound('lock');
      setToastMessage(`🔒 Capai Level ${WORLD_LANDS[index].levelRequired} untuk membuka wilayah ini!`);
      setTimeout(() => setToastMessage(null), 3000);
    }

    setTimeout(() => {
      setIsJumping(false);
    }, 600);
  };

  const handleStepNext = () => {
    if (activeLevelIdx < WORLD_LANDS.length - 1) {
      handleSelectLevel(activeLevelIdx + 1);
    }
  };

  const handleStepPrev = () => {
    if (activeLevelIdx > 0) {
      handleSelectLevel(activeLevelIdx - 1);
    }
  };

  const handleJumpToMyLevel = () => {
    handleSelectLevel(highestUnlockedIndex);
  };

  const handleOpenChest = (chestId: number) => {
    setOpenedChest(chestId);
    playChimeSound('chest');
    triggerCelebration();
    setToastMessage('🎉 Selamat! Kamu menemukan Peti Harta Karun (+50 XP & 1 Benih Cahaya)!');
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Mathematically smooth continuous C1 Bezier spline for the organic paper-cut boardwalk trail
  const buildArchipelagoTrailPath = () => {
    const pts = ARCHIPELAGO_POINTS;
    if (pts.length === 0) return '';
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];

      // Natural tangent calculation with gentle tension factor
      const t1x = (p2.x - p0.x) * 0.32;
      const t1y = (p2.y - p0.y) * 0.32;
      const t2x = (p3.x - p1.x) * 0.32;
      const t2y = (p3.y - p1.y) * 0.32;

      const cp1x = p1.x + t1x;
      const cp1y = p1.y + t1y;
      const cp2x = p2.x - t2x;
      const cp2y = p2.y - t2y;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x} ${p2.y}`;
    }
    return d;
  };

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className="fixed top-18 left-1/2 -translate-x-1/2 z-50 bg-[#164C68] text-white text-xs font-bold py-2.5 px-4 rounded-2xl shadow-xl border-2 border-[#FFD83E] flex items-center gap-2 max-w-sm text-center"
          >
            <span className="text-base">🌟</span>
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Floating Archipelago Dashboard HUD */}
      <div className="relative z-20 p-3 sm:p-4 bg-white/95 backdrop-blur-md rounded-3xl border-2 border-[#C9E1ED] shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ rotate: [0, 8, -8, 0] }}
            transition={{ repeat: Infinity, duration: 5, ease: 'easeInOut' }}
            className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#08B9EF] to-[#0ea5e9] text-white flex items-center justify-center shadow-md shadow-cyan-500/20"
          >
            <Compass size={24} strokeWidth={2.5} />
          </motion.div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#08B9EF] bg-cyan-50 px-2 py-0.5 rounded-full border border-cyan-200">
                Peta Petualangan Al-Qur’an
              </span>
              <span className="bg-[#E8F3D9] text-[#48702C] text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                Level {child.level}
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-black font-heading text-[#164C68]">
              Jelajah 10 Pulau Cahaya
            </h3>
          </div>
        </div>

        {/* View Mode Toggle & Position Shortcut */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-nowrap">
          {/* Toggle Archipelago vs Journey */}
          <div className="p-1 bg-slate-100 rounded-2xl flex items-center border border-slate-200">
            <button
              onClick={() => setMapViewMode('archipelago')}
                className={`min-h-11 px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                mapViewMode === 'archipelago'
                  ? 'bg-white text-[#164C68] shadow-sm font-black'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Ship size={14} />
              <span className="hidden sm:inline">Peta Kepulauan</span>
              <span className="sm:hidden">Pulau</span>
            </button>
            <button
              onClick={() => setMapViewMode('journey')}
                className={`min-h-11 px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                mapViewMode === 'journey'
                  ? 'bg-white text-[#164C68] shadow-sm font-black'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers size={14} />
              <span className="hidden sm:inline">Jalur Langkah</span>
              <span className="sm:hidden">Jalur</span>
            </button>
          </div>

          {/* Jump to Child's Current Level */}
          <button
            onClick={handleJumpToMyLevel}
            className="min-h-11 py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#2B9A9A] to-[#164C68] text-white font-black text-xs shadow-sm hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <CompanionSprite species={companion.species || 'lumi'} stage={stageConfig.id} mood="content" size={20} />
            <span>Posisiku</span>
          </button>
        </div>
      </div>

      {/* Real-time Learning Graph Sync Bar */}
      <div className="p-3 bg-gradient-to-r from-white via-cyan-50/50 to-white backdrop-blur-md rounded-2xl border border-[#C9E1ED] shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-extrabold text-[#164C68]">
            Progres Graf Pembelajaran: <span className="text-emerald-600 font-black">{learningGraph.stats.masteredNodes}</span> Tuntas • <span className="text-cyan-600 font-black">{learningGraph.stats.inProgressNodes}</span> Sedang Belajar • <span className="text-amber-600 font-black">{learningGraph.stats.dueForReviewCount}</span> Murojaah
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black bg-cyan-100 text-[#08B9EF] px-2.5 py-0.5 rounded-full border border-cyan-200">
            {learningGraph.stats.overallMasteryPct}% Terkuasai
          </span>
        </div>
      </div>

      {/* --- MODE 1: BRIGHTORIA-STYLE INTERACTIVE 3D FLOATING ISLANDS ARCHIPELAGO --- */}
      {mapViewMode === 'archipelago' && (
        <div className="relative w-full">
          <Suspense
            fallback={
              <div className="w-full h-[430px] sm:h-[520px] md:h-[560px] rounded-3xl bg-gradient-to-b from-[#5b7fc4] via-[#f0b8d9] to-[#ffd9a0] flex items-center justify-center border-2 border-white/70 shadow-2xl">
                <div className="px-4 py-2 rounded-full bg-white/90 text-[#164C68] text-xs font-black shadow-md">
                  Memuat Peta 10 Pulau Cahaya...
                </div>
              </div>
            }
          >
            <BrightoriaStyleTrailScene
              items={islandSceneItems}
              activeIndex={activeLevelIdx}
              onSelectIsland={handleSelectLevel}
              onEnterIsland={(idx) => {
                const land = WORLD_LANDS[idx];
                if (land && child.level >= land.levelRequired) {
                  onNavigateToLand(land.destinationTab, land.destinationSubView);
                }
              }}
            />
          </Suspense>

          {/* Compact Floating Bonus Chest Bar (Preserves Peti Harta Karun rewards) */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 px-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenChest(1)}
                className="min-h-11 px-3 py-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-300 text-[#164C68] border-2 border-white shadow-sm text-xs font-black flex items-center gap-1.5 cursor-pointer hover:brightness-105 active:scale-95 transition-all"
              >
                {openedChest === 1 ? <RewardOrbVisual size={20} /> : <RewardStarVisual size={20} />}
                <span>{openedChest === 1 ? 'Peti Bintang Terbuka' : 'Bonus Bintang'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenChest(2)}
                className="min-h-11 px-3 py-1.5 rounded-2xl bg-gradient-to-r from-purple-500 to-pink-400 text-white border-2 border-white shadow-sm text-xs font-black flex items-center gap-1.5 cursor-pointer hover:brightness-105 active:scale-95 transition-all"
              >
                {openedChest === 2 ? <RewardStarVisual size={20} /> : <RewardOrbVisual size={20} />}
                <span>{openedChest === 2 ? 'Orb Hikmah Terbuka' : 'Bonus Hikmah'}</span>
              </button>
            </div>
            <span className="text-[11px] font-bold text-[#164C68]/80 bg-white/80 px-2.5 py-1 rounded-full border border-[#C9E1ED]">
              Ketuk 2x pulau terpilih untuk langsung masuk
            </span>
          </div>
        </div>
      )}

      {/* --- MODE 2: CLEAN JOURNEY STEPPING TIMELINE VIEW --- */}
      {mapViewMode === 'journey' && (
        <div className="bg-white rounded-3xl p-5 border-2 border-[#C9E1ED] shadow-md space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h4 className="text-sm font-black text-[#164C68] font-heading">
                Jalur Langkah Pembelajaran Al-Qur’an
              </h4>
              <p className="text-xs text-[#8C9BA7]">
                Tahapan sistematis dari Pengenalan Huruf hingga Khatam & Mahkota Hafiz
              </p>
            </div>
            <span className="text-xs font-black px-2.5 py-1 bg-cyan-50 text-[#08B9EF] rounded-xl border border-cyan-100">
              10 Tahap Terstruktur
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {WORLD_LANDS.map((land, idx) => {
              const isLocked = child.level < land.levelRequired;
              const isSelected = activeLevelIdx === idx;
              const isCompleted = child.level >= land.levelRequired;

              return (
                <div
                  key={land.id}
                  onClick={() => handleSelectLevel(idx)}
                  className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'border-[#08B9EF] bg-cyan-50/70 shadow-sm'
                      : isLocked
                      ? 'border-slate-200 bg-slate-50/70 opacity-75'
                      : 'border-slate-200 bg-white hover:border-cyan-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'border-[#08B9EF] bg-white shadow-xs'
                          : isLocked
                          ? 'border-slate-200 bg-slate-100'
                          : 'border-slate-200 bg-emerald-50'
                      }`}
                    >
                      <WorldLandVisual landId={land.id} size={40} isLocked={isLocked} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-black text-[#08B9EF]">
                          Tahap #{idx + 1}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold">• Lv. {land.levelRequired}</span>
                      </div>
                      <h5 className="text-xs font-black text-[#164C68] truncate">{land.name}</h5>
                      <p className="text-[10px] text-slate-500 truncate">{land.tagline}</p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end shrink-0">
                    {isCompleted ? (
                      <span className="text-[10px] font-black text-emerald-600 bg-emerald-100/80 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <CheckCircle2 size={11} /> Buka
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Lock size={10} /> Terkunci
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Level Stepper Navigation HUD */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-white border border-[#C9E1ED] p-2 rounded-2xl shadow-xs">
        <button
          onClick={handleStepPrev}
          aria-label="Pulau sebelumnya"
          disabled={activeLevelIdx === 0}
          className={`min-w-0 min-h-12 py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
            activeLevelIdx === 0
              ? 'opacity-40 bg-slate-100 text-slate-400 cursor-not-allowed'
              : 'bg-[#EEF8FF] text-[#164C68] hover:bg-cyan-100 active:scale-95'
          }`}
        >
          <ChevronLeft size={16} className="shrink-0" />
          <span className="sm:hidden">Sebelumnya</span>
          <span className="hidden sm:inline">Pulau Sebelumnya</span>
        </button>

        <div className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-xl text-center">
          <span className="text-[10px] font-bold text-[#8C9BA7] block">Pulau</span>
          <span className="text-xs font-black text-[#164C68] font-heading">
            {activeLevelIdx + 1} / {WORLD_LANDS.length}
          </span>
        </div>

        <button
          onClick={handleStepNext}
          aria-label="Pulau berikutnya"
          disabled={activeLevelIdx === WORLD_LANDS.length - 1}
          className={`min-w-0 min-h-12 py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
            activeLevelIdx === WORLD_LANDS.length - 1
              ? 'opacity-40 bg-slate-100 text-slate-400 cursor-not-allowed'
              : 'bg-[#08B9EF] text-white hover:bg-[#07a6d7] active:scale-95 shadow-xs'
          }`}
        >
          <span className="sm:hidden">Berikutnya</span>
          <span className="hidden sm:inline">Pulau Berikutnya</span>
          <ChevronRight size={16} className="shrink-0" />
        </button>
      </div>

      {/* Selected Island Detail Card (HUD Preview) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeLand.id}
          initial={{ opacity: 0, y: 15, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -15, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
          className={`bg-white border-2 rounded-3xl p-5 shadow-sm space-y-3.5 relative overflow-hidden ${
            isLandLocked ? 'border-slate-200 bg-slate-50/70' : 'border-[#C9E1ED]'
          }`}
        >
          {/* Top Bar with Biome Badge & Arabic Title */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-[#EEF8FF] text-[#08B9EF] border border-cyan-100">
                Pulau #{activeLevelIdx + 1} • {activePoint.regionTitle}
              </span>
              {isLandLocked ? (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                  <Lock size={11} /> Perlu Lv. {activeLand.levelRequired}
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                  <CheckCircle2 size={11} /> Terbuka untuk Bertualang
                </span>
              )}
            </div>

            <span className="font-quran text-lg text-[#08B9EF] font-bold">
              {activeLand.arabicName}
            </span>
          </div>

          {/* Biome Identity */}
          <div className="flex items-start gap-3.5">
            <div
              className={`w-15 h-15 rounded-2xl bg-gradient-to-tr ${activeLand.color} text-white flex items-center justify-center shadow-sm shrink-0 p-1`}
            >
              <WorldLandVisual landId={activeLand.id} size={50} isLocked={isLandLocked} />
            </div>

            <div className="flex-1 min-w-0">
              <h4 className="text-base font-black text-[#164C68] font-heading">
                {activeLand.name}
              </h4>
              <p className="text-xs text-[#08B9EF] font-bold mt-0.5">
                {activeLand.tagline}
              </p>
              <p className="text-xs text-[#8C9BA7] font-medium mt-1 leading-relaxed">
                {activeLand.description}
              </p>
            </div>
          </div>

          {/* Unified Learning Graph Nodes for this Land */}
          {activeLandNodes.length > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-[#164C68] flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#08B9EF]" />
                  Kurikulum Graph ({landMasteredCount}/{activeLandNodes.length} Node)
                </span>
                <span className="font-black text-[#08B9EF]">{landMasteryPct}% Terkuasai</span>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-[#08B9EF] to-emerald-400 h-full rounded-full transition-all duration-500"
                  style={{ width: `${landMasteryPct}%` }}
                />
              </div>

              {/* Node Chips */}
              <div className="space-y-1.5 pt-1">
                {activeLandNodes.map((node) => {
                  const state = learningGraph.userProgress[node.nodeId];
                  const isMastered = state?.status === 'mastered';
                  const isAvailable = state?.status === 'available' || state?.status === 'in_progress';

                  return (
                    <div
                      key={node.nodeId}
                      className="p-2 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2 shadow-2xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs shrink-0">
                          {isMastered ? '✅' : isAvailable ? '📖' : '🔒'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#164C68] truncate">{node.title}</p>
                          <p className="text-[10px] text-slate-500 truncate">{node.subtitle || node.category}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                            isMastered
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isAvailable
                              ? 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {isMastered ? '100%' : `${state?.mastery || 0}%`}
                        </span>
                        <button
                          onClick={() => {
                            if (!isAvailable && !isMastered) {
                              setToastMessage(`🔒 Selesaikan prasyarat materi untuk membuka ${node.title}`);
                              setTimeout(() => setToastMessage(null), 3000);
                              return;
                            }
                            StorageService.updateNodeMastery(child.id, node.nodeId, {
                              score: 90,
                              completed: true,
                            });
                            triggerCelebration();
                          }}
                          title="Latihan / Taklukkan Node"
                          className="min-h-11 px-2 py-1 text-[10px] font-bold bg-[#EEF8FF] hover:bg-cyan-100 text-[#08B9EF] rounded-lg transition-all cursor-pointer active:scale-95"
                        >
                          Drill ⚡
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Button */}
          <div className="pt-1">
            {isLandLocked ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-800 flex items-center justify-between">
                <span>
                  Tingkatkan hafalan & murojaahmu untuk mencapai Level {activeLand.levelRequired}!
                </span>
                <span className="text-base">⭐</span>
              </div>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  onNavigateToLand(activeLand.destinationTab, activeLand.destinationSubView);
                }}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#08B9EF] via-[#07a6d7] to-[#164C68] text-white font-extrabold text-xs shadow-md shadow-cyan-500/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Compass size={17} />
                <span>Masuk & Mulai Petualangan Pulau #{activeLevelIdx + 1}</span>
                <ArrowRight size={15} />
              </motion.button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
