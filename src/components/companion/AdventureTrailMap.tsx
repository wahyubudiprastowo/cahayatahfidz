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
  { id: 'recitation_lake', landIndex: 0, x: 245, y: 1225, biomeTheme: 'Danau Tartil', regionTitle: 'Teluk Al-Kautsar', stars: 3 },
  { id: 'memory_mountain', landIndex: 1, x: 565, y: 1140, biomeTheme: 'Bukit Ziadah', regionTitle: 'Dataran Zamrud', stars: 3 },
  { id: 'moon_valley', landIndex: 2, x: 630, y: 950, biomeTheme: 'Lembah Murojaah', regionTitle: 'Oase Sabit Emas', stars: 3 },
  { id: 'echo_cave', landIndex: 3, x: 410, y: 885, biomeTheme: 'Gua Gema', regionTitle: 'Karang Kristal Ungu', stars: 3 },
  { id: 'iqra_village', landIndex: 4, x: 180, y: 835, biomeTheme: 'Desa Iqra', regionTitle: 'Ibukota Harapan', stars: 3 },
  { id: 'tajwid_forest', landIndex: 5, x: 165, y: 645, biomeTheme: 'Hutan Tajwid', regionTitle: 'Rimbaraya Tartil', stars: 3 },
  { id: 'quran_river', landIndex: 6, x: 445, y: 630, biomeTheme: 'Sungai Al-Qur\'an', regionTitle: 'Air Terjun Cahaya', stars: 3 },
  { id: 'word_garden', landIndex: 7, x: 215, y: 450, biomeTheme: 'Taman Kosakata', regionTitle: 'Kebun Mekar Firdaus', stars: 3 },
  { id: 'wisdom_library', landIndex: 8, x: 610, y: 360, biomeTheme: 'Pustaka Hikmah', regionTitle: 'Citadel Menara Awan', stars: 3 },
  { id: 'story_camp', landIndex: 9, x: 384, y: 155, biomeTheme: 'Puncak Mahkota', regionTitle: 'Puncak Mahkota Hafiz', stars: 3 },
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
        <div className="flex items-center gap-2">
          {/* Toggle Archipelago vs Journey */}
          <div className="p-1 bg-slate-100 rounded-2xl flex items-center border border-slate-200">
            <button
              onClick={() => setMapViewMode('archipelago')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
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
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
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
            className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#2B9A9A] to-[#164C68] text-white font-black text-xs shadow-sm hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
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

          {/* 4. White Dotted Adventure Trail SVG (Connecting all 10 Shield Pins) */}
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="absolute inset-0 w-full h-full pointer-events-none z-15"
            preserveAspectRatio="none"
          >
            <defs>
              <filter id="trailGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0F172A" floodOpacity="0.45" />
              </filter>
            </defs>

            {/* Trail Drop Shadow */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#0369A1"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.3"
              filter="url(#trailGlow)"
            />

            {/* Golden Pathway Ribbon */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#D97706"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.75"
            />

            {/* Crisp White Stepping Stone Dashes (Matching Reference Map) */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeDasharray="8 12"
              strokeLinecap="round"
              opacity="0.95"
            />
          </svg>

          {/* 5. Start Harbor Dock Banner (Island 1) */}
          <div
            className="absolute z-20"
            style={{
              left: `${(ARCHIPELAGO_POINTS[0].x / MAP_WIDTH) * 100}%`,
              top: `${((ARCHIPELAGO_POINTS[0].y + 44) / MAP_HEIGHT) * 100}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="bg-[#047857] text-[#FFFBEB] font-black text-[9px] sm:text-[10px] uppercase tracking-wider py-1 px-3 rounded-full shadow-lg border-2 border-[#FEF08A] flex items-center gap-1.5 whitespace-nowrap">
              <span>⛵</span>
              <span>PELABUHAN AWAL KHATAM</span>
            </div>
          </div>

          {/* 6. Summit Crown Finish Banner (Island 10) */}
          <div
            className="absolute z-20"
            style={{
              left: `${(ARCHIPELAGO_POINTS[9].x / MAP_WIDTH) * 100}%`,
              top: `${((ARCHIPELAGO_POINTS[9].y - 54) / MAP_HEIGHT) * 100}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-[#78350F] font-black text-[9px] sm:text-[10px] uppercase tracking-wider py-1 px-3.5 rounded-full shadow-xl border-2 border-white flex items-center gap-1.5 whitespace-nowrap">
              <span>👑</span>
              <span>PUNCAK MAHKOTA HAFIZ</span>
            </div>
          </div>

          {/* 7. Interactive Bonus Treasure Chests along the Trail */}
          {/* Chest 1: Between Island 2 & 3 */}
          <div
            className="absolute z-25"
            style={{
              left: `${(520 / MAP_WIDTH) * 100}%`,
              top: `${(1045 / MAP_HEIGHT) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleOpenChest(1)}
              className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 border-2 border-white shadow-xl flex flex-col items-center justify-center cursor-pointer relative"
              title="Peti Hadiah Bintang Al-Kautsar!"
            >
              <div className="flex items-center justify-center">
                {openedChest === 1 ? <RewardOrbVisual size={28} /> : <RewardStarVisual size={28} />}
              </div>
              <span className="text-[9px] font-black text-[#164C68] bg-white/95 px-2 rounded-full -bottom-2 absolute border border-amber-300 shadow-xs">
                {openedChest === 1 ? 'Terbuka' : 'Bonus'}
              </span>
            </motion.button>
          </div>

          {/* Chest 2: Between Island 5 & 6 */}
          <div
            className="absolute z-25"
            style={{
              left: `${(172 / MAP_WIDTH) * 100}%`,
              top: `${(740 / MAP_HEIGHT) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleOpenChest(2)}
              className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-gradient-to-tr from-purple-500 to-pink-400 border-2 border-white shadow-xl flex flex-col items-center justify-center cursor-pointer relative"
              title="Peti Hadiah Orb Cahaya Hikmah!"
            >
              <div className="flex items-center justify-center">
                {openedChest === 2 ? <RewardStarVisual size={28} /> : <RewardOrbVisual size={28} />}
              </div>
              <span className="text-[9px] font-black text-[#164C68] bg-white/95 px-2 rounded-full -bottom-2 absolute border border-purple-300 shadow-xs">
                {openedChest === 2 ? 'Terbuka' : 'Bonus'}
              </span>
            </motion.button>
          </div>

          {/* 8. RENDER 10 HERALDIC ADVENTURE SHIELD PINS & BANNERS (Matching Reference Map Style) */}
          {ARCHIPELAGO_POINTS.map((pt, idx) => {
            const land = WORLD_LANDS[idx];
            const isLocked = child.level < land.levelRequired;
            const isSelected = activeLevelIdx === idx;
            const isCompleted = child.level >= land.levelRequired;

            const leftPercent = (pt.x / MAP_WIDTH) * 100;
            const topPercent = (pt.y / MAP_HEIGHT) * 100;

            return (
              <div
                key={land.id}
                className="absolute z-20"
                style={{
                  left: `${leftPercent}%`,
                  top: `${topPercent}%`,
                  transform: 'translate(-50%, -75%)',
                }}
              >
                <div className="relative flex flex-col items-center">
                  {/* Active Golden Aura Ripple */}
                  {isSelected && (
                    <motion.div
                      className="absolute -inset-3.5 rounded-full border-3 border-[#F59E0B] pointer-events-none"
                      animate={{
                        scale: [1, 1.3, 1],
                        opacity: [0.95, 0.2, 0.95],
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
                        y: isJumping ? -36 : [0, -6, 0],
                        scale: isJumping ? 1.25 : 1,
                        rotate: isJumping ? [0, -8, 8, 0] : 0,
                      }}
                      transition={{
                        type: 'spring',
                        stiffness: 280,
                        damping: 18,
                        y: isJumping
                          ? { duration: 0.35 }
                          : { repeat: Infinity, duration: 2.2, ease: 'easeInOut' },
                      }}
                      className="absolute -top-16 z-35 pointer-events-none flex flex-col items-center"
                    >
                      {/* Friendly Speech Bubble */}
                      <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-white/95 text-[#1E293B] font-black text-[9px] px-2.5 py-0.5 rounded-full shadow-lg whitespace-nowrap mb-0.5 border-2 border-[#F59E0B] flex items-center gap-1"
                      >
                        <Sparkles size={10} className="text-amber-500" />
                        <span>Ayo Belajar di Sini!</span>
                      </motion.div>

                      {/* Companion Avatar */}
                      <div className="filter drop-shadow-[0_8px_10px_rgba(0,0,0,0.35)] flex items-center justify-center">
                        <CompanionSprite
                          species={companion.species || 'lumi'}
                          stage={stageConfig.id}
                          mood="content"
                          size={44}
                        />
                      </div>
                    </motion.div>
                  )}

                  {/* HERALDIC SHIELD BANNER WITH 3D PAPERCUT DIORAMA LANDMARK (Exact Match to Reference Style) */}
                  <motion.button
                    whileHover={{ scale: 1.14, y: -4 }}
                    whileTap={{ scale: 0.92 }}
                    onClick={() => handleSelectLevel(idx)}
                    className="relative z-10 flex flex-col items-center cursor-pointer group"
                    title={`${land.name} (Tahap #${idx + 1})`}
                  >
                    {/* 3D Diorama Island Pedestal Card */}
                    <div
                      className={`relative w-15 h-15 sm:w-17 sm:h-17 rounded-2xl sm:rounded-3xl flex items-center justify-center p-1 transition-all border-2.5 ${
                        isSelected
                          ? 'bg-gradient-to-b from-white to-amber-50/90 border-amber-400 shadow-[0_0_0_3px_rgba(245,158,11,0.3),0_8px_16px_rgba(245,158,11,0.25)]'
                          : isLocked
                          ? 'bg-slate-100/85 border-slate-300 shadow-md grayscale-[60%]'
                          : 'bg-white/95 border-emerald-400 shadow-md shadow-emerald-500/15 hover:border-cyan-400'
                      }`}
                    >
                      {/* Bespoke 3D Paper-Cut Vector Landmark Visual */}
                      <WorldLandVisual landId={land.id} size={46} isLocked={isLocked} />

                      {/* Mounted Heraldic Adventure Shield Badge on Top-Right Corner */}
                      <div className="absolute -top-3 -right-2.5 w-7 h-8.5 sm:w-8 sm:h-9.5 filter drop-shadow-md">
                        <svg viewBox="0 0 44 52" className="w-full h-full">
                          <defs>
                            <linearGradient id={`shieldPinCompleted-${idx}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#06b6d4" />
                              <stop offset="100%" stopColor="#0284c7" />
                            </linearGradient>
                            <linearGradient id={`shieldPinActive-${idx}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#fbbf24" />
                              <stop offset="100%" stopColor="#d97706" />
                            </linearGradient>
                            <linearGradient id={`shieldPinLocked-${idx}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#64748b" />
                              <stop offset="100%" stopColor="#334155" />
                            </linearGradient>
                          </defs>

                          {/* Outer Heraldic Shield */}
                          <path
                            d="M 4 4 L 40 4 Q 40 24 22 48 Q 4 24 4 4 Z"
                            fill={
                              isSelected
                                ? `url(#shieldPinActive-${idx})`
                                : isCompleted
                                ? `url(#shieldPinCompleted-${idx})`
                                : `url(#shieldPinLocked-${idx})`
                            }
                            stroke={isSelected ? '#FFFFFF' : isCompleted ? '#FEF08A' : '#CBD5E1'}
                            strokeWidth="2.6"
                            strokeLinejoin="round"
                          />

                          {/* Inner Bevel */}
                          <path
                            d="M 8 7 L 36 7 Q 36 23 22 43 Q 8 23 8 7 Z"
                            fill="none"
                            stroke="rgba(255,255,255,0.4)"
                            strokeWidth="1.2"
                          />
                        </svg>

                        {/* Shield Emblem (✓, ?, or #) */}
                        <div className="absolute inset-0 flex items-center justify-center pb-0.5">
                          {isCompleted ? (
                            <CheckCircle2 size={13} className="text-white drop-shadow stroke-[3.5]" />
                          ) : isLocked ? (
                            <span className="text-white font-black text-xs font-mono drop-shadow">?</span>
                          ) : (
                            <span className="text-white font-black text-[10px] drop-shadow">#{idx + 1}</span>
                          )}
                        </div>
                      </div>

                      {/* Small Wooden Pin Anchor under pedestal */}
                      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-1 bg-[#78350F] rounded-full" />
                    </div>

                    {/* Island Title Card & 3 Golden Stars */}
                    <div className="text-center mt-1.5 max-w-[130px]">
                      {/* 3 Golden Stars */}
                      <div className="flex items-center justify-center gap-0.5 mb-0.5">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            size={10}
                            className={`${
                              isCompleted
                                ? 'text-amber-400 fill-amber-400 drop-shadow-2xs'
                                : 'text-slate-300 fill-slate-200'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Parchment Title Ribbon */}
                      <div
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border shadow-md whitespace-nowrap transition-all ${
                          isSelected
                            ? 'bg-amber-400 text-amber-950 border-white scale-105 shadow-amber-500/25'
                            : isLocked
                            ? 'bg-slate-800/85 text-slate-300 border-slate-600'
                            : 'bg-white/95 text-[#164C68] border-cyan-200'
                        }`}
                      >
                        {land.name.split(' (')[0]}
                      </div>

                      <span className="font-quran text-[9px] block text-[#0D9488] font-bold mt-0.5 drop-shadow-2xs">
                        {land.arabicName}
                      </span>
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
      <div className="flex items-center justify-between gap-2 bg-white border border-[#C9E1ED] p-2 rounded-2xl shadow-xs">
        <button
          onClick={handleStepPrev}
          disabled={activeLevelIdx === 0}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeLevelIdx === 0
              ? 'opacity-40 bg-slate-100 text-slate-400 cursor-not-allowed'
              : 'bg-[#EEF8FF] text-[#164C68] hover:bg-cyan-100 active:scale-95'
          }`}
        >
          <ChevronLeft size={16} />
          <span>Pulau Sebelumnya</span>
        </button>

        <div className="px-3.5 py-1 bg-slate-50 border border-slate-200 rounded-xl text-center">
          <span className="text-[10px] font-bold text-[#8C9BA7] block">Pulau Terfokus</span>
          <span className="text-xs font-black text-[#164C68] font-heading">
            {activeLevelIdx + 1} / {WORLD_LANDS.length}
          </span>
        </div>

        <button
          onClick={handleStepNext}
          disabled={activeLevelIdx === WORLD_LANDS.length - 1}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeLevelIdx === WORLD_LANDS.length - 1
              ? 'opacity-40 bg-slate-100 text-slate-400 cursor-not-allowed'
              : 'bg-[#08B9EF] text-white hover:bg-[#07a6d7] active:scale-95 shadow-xs'
          }`}
        >
          <span>Pulau Berikutnya</span>
          <ChevronRight size={16} />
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
                          className="px-2 py-1 text-[10px] font-bold bg-[#EEF8FF] hover:bg-cyan-100 text-[#08B9EF] rounded-lg transition-all cursor-pointer active:scale-95"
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
