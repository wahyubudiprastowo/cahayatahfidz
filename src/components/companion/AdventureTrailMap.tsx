import React, { useState, useEffect } from 'react';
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
import {
  CURRICULUM_YEAR_EVENT,
  getAgeTierConfig,
  getStoredGradeYear,
} from '../../services/ageCurriculumService';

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
  const [gradeYear, setGradeYear] = useState<number>(() =>
    getStoredGradeYear(child.id, child.age, child.learningLevel)
  );
  useEffect(() => {
    const syncYear = () => setGradeYear(getStoredGradeYear(child.id, child.age, child.learningLevel));
    syncYear();
    window.addEventListener(CURRICULUM_YEAR_EVENT, syncYear);
    return () => window.removeEventListener(CURRICULUM_YEAR_EVENT, syncYear);
  }, [child.id, child.age, child.learningLevel]);
  const activeAgeTier = getAgeTierConfig(gradeYear);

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

  // Build per-segment Bezier path strings for flowing Brightoria-style glowing dots
  const buildArchipelagoSegments = () => {
    const pts = ARCHIPELAGO_POINTS;
    const segs: { id: number; pathD: string }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];

      const t1x = (p2.x - p0.x) * 0.32;
      const t1y = (p2.y - p0.y) * 0.32;
      const t2x = (p3.x - p1.x) * 0.32;
      const t2y = (p3.y - p1.y) * 0.32;

      const cp1x = p1.x + t1x;
      const cp1y = p1.y + t1y;
      const cp2x = p2.x - t2x;
      const cp2y = p2.y - t2y;

      segs.push({
        id: i,
        pathD: `M ${p1.x} ${p1.y} C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x} ${p2.y}`,
      });
    }
    return segs;
  };
  const trailSegments = buildArchipelagoSegments();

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
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#08B9EF] bg-cyan-50 px-2 py-0.5 rounded-full border border-cyan-200">
                Peta Petualangan Al-Qur’an
              </span>
              <span className="bg-[#E8F3D9] text-[#48702C] text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                Level {child.level}
              </span>
              <span className="bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-black px-2 py-0.5 rounded-full">
                Tahun {activeAgeTier.year} • {activeAgeTier.age} th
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

      {/* --- MODE 1: EXPANSIVE QURANIC ARCHIPELAGO DIORAMA MAP (POLYFORK PAPER-CUT STYLE) --- */}
      {mapViewMode === 'archipelago' && (
        <div
          className="relative w-full max-w-2xl mx-auto rounded-3xl overflow-hidden shadow-2xl border-4 border-[#BAE6FD]/80 select-none bg-[#D8EEF8]"
          style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}
        >
          {/* 1. High-Resolution Stylized 3D Low-Poly Paper-Cut Archipelago Overworld Map */}
          <img
            src="/assets/maps/archipelago_papercut_map_portrait.jpg"
            alt="Peta Petualangan 10 Pulau Cahaya"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none z-0"
            loading="eager"
          />

          {/* 2. Soft Storybook Atmospheric Sunlight Vignette */}
          <div className="absolute inset-0 pointer-events-none z-5 bg-gradient-to-t from-cyan-900/10 via-transparent to-amber-100/15" />

          {/* 3. Soft Fluffy Paper Clouds Framing Borders (Exact reference style) */}
          {/* Top Clouds */}
          <div className="absolute top-0 inset-x-0 h-16 pointer-events-none z-25 overflow-hidden">
            <svg viewBox="0 0 768 80" className="w-full h-full text-white fill-current filter drop-shadow-sm opacity-90" preserveAspectRatio="none">
              <path d="M 0 0 L 768 0 L 768 25 Q 720 55 660 30 Q 600 65 530 35 Q 460 70 384 30 Q 300 75 220 35 Q 150 65 80 30 Q 30 50 0 25 Z" opacity="0.95" />
              <path d="M 0 0 L 768 0 L 768 15 Q 700 40 640 20 Q 560 45 490 22 Q 410 48 350 20 Q 270 50 190 22 Q 110 42 0 15 Z" opacity="0.6" />
            </svg>
          </div>

          {/* Bottom Clouds */}
          <div className="absolute bottom-0 inset-x-0 h-20 pointer-events-none z-25 overflow-hidden">
            <svg viewBox="0 0 768 90" className="w-full h-full text-white fill-current filter drop-shadow-md opacity-95" preserveAspectRatio="none">
              <path d="M 0 90 L 768 90 L 768 55 Q 710 20 640 45 Q 570 15 490 48 Q 420 18 350 50 Q 280 12 200 45 Q 130 18 60 48 Q 20 28 0 55 Z" opacity="0.95" />
              <path d="M 0 90 L 768 90 L 768 65 Q 690 40 620 60 Q 540 35 460 62 Q 380 38 310 60 Q 230 32 160 58 Q 80 38 0 65 Z" opacity="0.65" />
            </svg>
          </div>

          {/* Drifting Clouds */}
          <motion.div
            animate={{ x: [-15, 25, -15] }}
            transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }}
            className="absolute top-28 left-6 text-3xl opacity-75 select-none pointer-events-none z-10 filter drop-shadow-xs"
          >
            ☁️
          </motion.div>
          <motion.div
            animate={{ x: [20, -20, 20] }}
            transition={{ repeat: Infinity, duration: 22, ease: 'easeInOut' }}
            className="absolute top-1/2 right-6 text-3xl opacity-70 select-none pointer-events-none z-10 filter drop-shadow-xs"
          >
            ☁️
          </motion.div>

          {/* 4. Brightoria-Style Pure Flowing Glowing Pearl Dots (No solid line) */}
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="absolute inset-0 w-full h-full pointer-events-none z-15"
            preserveAspectRatio="none"
          >
            <defs>
              <filter id="trailGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#FFFBEB" floodOpacity="0.95" />
              </filter>
              <radialGradient id="pearlDotActive" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="65%" stopColor="#FFF7CC" />
                <stop offset="100%" stopColor="#FDE047" />
              </radialGradient>
              <radialGradient id="pearlDotLocked" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.55" />
              </radialGradient>
            </defs>

            {trailSegments.map((seg) => {
              const isSegUnlocked = child.level >= (WORLD_LANDS[seg.id + 1]?.levelRequired ?? 1);
              const dotsPerSeg = 7;
              const dur = 4.2;
              return Array.from({ length: dotsPerSeg }).map((_, k) => {
                const beginOffset = `${-((k * dur) / dotsPerSeg).toFixed(2)}s`;
                return (
                  <circle
                    key={`${seg.id}-${k}`}
                    r={isSegUnlocked ? 6.2 : 4.8}
                    fill={isSegUnlocked ? 'url(#pearlDotActive)' : 'url(#pearlDotLocked)'}
                    filter={isSegUnlocked ? 'url(#trailGlow)' : undefined}
                    opacity={isSegUnlocked ? 0.96 : 0.65}
                  >
                    <animateMotion
                      path={seg.pathD}
                      dur={`${dur}s`}
                      begin={beginOffset}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="r"
                      values={isSegUnlocked ? '1.6; 5.6; 8.0; 5.6; 1.6' : '1.4; 4.2; 6.0; 4.2; 1.4'}
                      keyTimes="0; 0.25; 0.5; 0.75; 1"
                      dur={`${dur}s`}
                      begin={beginOffset}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values={isSegUnlocked ? '0.18; 0.85; 1; 0.85; 0.18' : '0.15; 0.55; 0.75; 0.55; 0.15'}
                      keyTimes="0; 0.25; 0.5; 0.75; 1"
                      dur={`${dur}s`}
                      begin={beginOffset}
                      repeatCount="indefinite"
                    />
                  </circle>
                );
              });
            })}
          </svg>

          {/* 7. Interactive Bonus Treasure Chests along the Trail */}
          {/* Chest 1: Between Island 3 (Gua Gema) & 4 (Desa Iqra) */}
          <div
            className="absolute z-25"
            style={{
              left: `${(460 / MAP_WIDTH) * 100}%`,
              top: `${(860 / MAP_HEIGHT) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleOpenChest(1)}
              className="w-11 h-11 min-w-11 min-h-11 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 border-2 border-white shadow-xl flex flex-col items-center justify-center cursor-pointer relative"
              title="Peti Hadiah Bintang Al-Kautsar!"
            >
              <div className="flex items-center justify-center">
                {openedChest === 1 ? <RewardOrbVisual size={24} /> : <RewardStarVisual size={24} />}
              </div>
                <span className="hidden sm:block text-[8.5px] font-black text-[#164C68] bg-white/95 px-1.5 rounded-full -bottom-2 absolute border border-amber-300 shadow-xs">
                {openedChest === 1 ? 'Terbuka' : 'Bonus'}
              </span>
            </motion.button>
          </div>

          {/* Chest 2: Between Island 7 (Kebun Bahasa) & 8 (Pustaka Hikmah) */}
          <div
            className="absolute z-25"
            style={{
              left: `${(460 / MAP_WIDTH) * 100}%`,
              top: `${(395 / MAP_HEIGHT) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleOpenChest(2)}
              className="w-11 h-11 min-w-11 min-h-11 rounded-2xl bg-gradient-to-tr from-purple-500 to-pink-400 border-2 border-white shadow-xl flex flex-col items-center justify-center cursor-pointer relative"
              title="Peti Hadiah Orb Cahaya Hikmah!"
            >
              <div className="flex items-center justify-center">
                {openedChest === 2 ? <RewardStarVisual size={24} /> : <RewardOrbVisual size={24} />}
              </div>
                <span className="hidden sm:block text-[8.5px] font-black text-[#164C68] bg-white/95 px-1.5 rounded-full -bottom-2 absolute border border-purple-300 shadow-xs">
                {openedChest === 2 ? 'Terbuka' : 'Bonus'}
              </span>
            </motion.button>
          </div>

          {/* 8. RENDER 10 BRIGHTORIA-STYLE ISLAND NODES & FLOATING LABEL CARDS */}
          {ARCHIPELAGO_POINTS.map((pt, idx) => {
            const land = WORLD_LANDS[idx];
            const isLocked = child.level < land.levelRequired;
            const isSelected = activeLevelIdx === idx;
            const nodeIds = LAND_NODE_MAPPING[idx] || [];
            const nodes = nodeIds.map((id) => learningGraph.nodes[id]).filter(Boolean) as LearningNode[];
            const islandPct =
              nodes.length > 0
                ? Math.round(
                    nodes.reduce((acc, n) => acc + (learningGraph.userProgress[n.nodeId]?.mastery || 0), 0) /
                      nodes.length
                  )
                : 0;

            const leftPercent = (pt.x / MAP_WIDTH) * 100;
            const topPercent = (pt.y / MAP_HEIGHT) * 100;

            return (
              <div
                key={land.id}
                className={`absolute ${isSelected ? 'z-30' : 'z-20'}`}
                style={{
                  left: `${leftPercent}%`,
                  top: `${topPercent}%`,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <div className="relative flex flex-col items-center">
                  {/* Active Golden Aura Ripple */}
                  {isSelected && (
                    <motion.div
                      className="absolute -inset-2.5 rounded-full border-2 border-[#F59E0B] pointer-events-none"
                      animate={{
                        scale: [1, 1.35, 1],
                        opacity: [0.95, 0.25, 0.95],
                      }}
                      transition={{
                        repeat: Infinity,
                        duration: 2.2,
                        ease: 'easeInOut',
                      }}
                    />
                  )}

                  {/* COMPANION PET MASCOT ANIMATED ON THE ACTIVE ISLAND */}
                  {isSelected && (
                    <motion.div
                      layoutId="active-companion-mascot"
                      initial={false}
                      animate={{
                        y: isJumping ? -30 : [0, -5, 0],
                        scale: isJumping ? 1.2 : 1,
                        rotate: isJumping ? [0, -6, 6, 0] : 0,
                      }}
                      transition={{
                        type: 'spring',
                        stiffness: 280,
                        damping: 18,
                        y: isJumping
                          ? { duration: 0.35 }
                          : { repeat: Infinity, duration: 2.2, ease: 'easeInOut' },
                      }}
                      className="absolute -top-14 z-35 pointer-events-none flex flex-col items-center"
                    >
                      {/* Friendly Speech Bubble */}
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-white/95 text-[#1E293B] font-black text-[8.5px] px-2 py-0.5 rounded-full shadow-lg whitespace-nowrap mb-0.5 border border-[#F59E0B] flex items-center gap-1"
                      >
                        <Sparkles size={9} className="text-amber-500" />
                        <span>Ayo Belajar!</span>
                      </motion.div>

                      {/* Companion Avatar */}
                      <div className="filter drop-shadow-[0_6px_8px_rgba(0,0,0,0.3)] flex items-center justify-center">
                        <CompanionSprite
                          species={companion.species || 'lumi'}
                          stage={stageConfig.id}
                          mood="content"
                          size={38}
                        />
                      </div>
                    </motion.div>
                  )}

                  {/* BRIGHTORIA-STYLE GLOWING BEACON DOT + FLOATING LABEL CARD */}
                  <motion.button
                    whileHover={{ scale: 1.08, y: -2 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleSelectLevel(idx)}
                    className="relative z-10 flex flex-col items-center cursor-pointer group"
                    title={`${land.name} (${islandPct}%)`}
                  >
                    {/* Glowing Pearl Anchor Dot */}
                    <div
                      className={`w-4 h-4 sm:w-4.5 sm:h-4.5 rounded-full border-2 border-white transition-all ${
                        isSelected
                          ? 'bg-[#FDE047] shadow-[0_0_16px_rgba(253,224,71,1)] ring-4 ring-amber-300/60 scale-110'
                          : isLocked
                          ? 'bg-slate-500 shadow-sm'
                          : 'bg-[#FFFBEB] shadow-[0_0_12px_rgba(255,251,235,0.95)]'
                      }`}
                    />

                    {/* Brightoria Floating Island Card (Title + Mastery %) */}
                    <div
                      className={`mt-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-xl border text-center shadow-lg transition-all whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#7f1d1d]/95 text-white border-[#FDE047] border-2 scale-105 shadow-amber-500/25'
                          : isLocked
                          ? 'bg-slate-800/85 text-slate-200 border-slate-400/50'
                          : 'bg-[#fff8ea]/92 text-[#164C68] border-white/95 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1 text-[9px] sm:text-[10px] font-black leading-tight">
                        {isLocked && <Lock size={9} className="text-slate-300" />}
                        <span>{land.name.split(' (')[0]}</span>
                      </div>
                      <div
                        className={`text-[9px] sm:text-[10px] font-black leading-none mt-0.5 ${
                          isSelected ? 'text-[#FDE047]' : isLocked ? 'text-slate-300' : 'text-[#9a3412]'
                        }`}
                      >
                        {islandPct}%
                      </div>
                    </div>
                  </motion.button>
                </div>
              </div>
            );
          })}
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
