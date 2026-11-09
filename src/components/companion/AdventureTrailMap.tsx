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

// Master Canvas Dimensions for 100% Locked Alignment on ALL Screen Sizes
const MAP_WIDTH = 760;
const MAP_HEIGHT = 1100;

// 10 Island Points arranged in a graceful, rhythmic serpentine S-curve journey
// Natural, continuous flow from Bottom-Left bay to Zenith Summit (NO rigid stair-steps)
const ARCHIPELAGO_POINTS: TrailPoint[] = [
  { id: 'recitation_lake', landIndex: 0, x: 230, y: 990, biomeTheme: 'Danau Tartil', regionTitle: 'Teluk Al-Kautsar', stars: 3 },
  { id: 'memory_mountain', landIndex: 1, x: 390, y: 915, biomeTheme: 'Bukit Ziadah', regionTitle: 'Dataran Zamrud', stars: 3 },
  { id: 'moon_valley', landIndex: 2, x: 535, y: 810, biomeTheme: 'Lembah Murojaah', regionTitle: 'Oase Sabit Emas', stars: 3 },
  { id: 'echo_cave', landIndex: 3, x: 470, y: 690, biomeTheme: 'Gua Gema', regionTitle: 'Karang Kristal Ungu', stars: 3 },
  { id: 'iqra_village', landIndex: 4, x: 320, y: 590, biomeTheme: 'Desa Iqra', regionTitle: 'Ibukota Harapan', stars: 3 },
  { id: 'tajwid_forest', landIndex: 5, x: 205, y: 485, biomeTheme: 'Hutan Tajwid', regionTitle: 'Rimbaraya Tartil', stars: 3 },
  { id: 'quran_river', landIndex: 6, x: 285, y: 375, biomeTheme: 'Sungai Al-Qur\'an', regionTitle: 'Air Terjun Cahaya', stars: 3 },
  { id: 'word_garden', landIndex: 7, x: 460, y: 285, biomeTheme: 'Taman Kosakata', regionTitle: 'Kebun Mekar Firdaus', stars: 3 },
  { id: 'wisdom_library', landIndex: 8, x: 530, y: 185, biomeTheme: 'Pustaka Hikmah', regionTitle: 'Citadel Menara Awan', stars: 3 },
  { id: 'story_camp', landIndex: 9, x: 380, y: 80, biomeTheme: 'Puncak Mahkota', regionTitle: 'Puncak Mahkota Hafiz', stars: 3 },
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
          className="relative w-full max-w-4xl mx-auto rounded-3xl overflow-hidden shadow-2xl border-3 border-[#BAE6FD] select-none bg-gradient-to-b from-[#E0F2FE] via-[#F0F9FF] to-[#FEFCE8]"
          style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}
        >
          {/* Animated Sky Elements, Soft Golden Sunlight & Paper Clouds */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
            {/* Soft Golden Storybook Sun in Zenith */}
            <div className="absolute top-6 left-10 w-28 h-28 rounded-full bg-amber-200/35 blur-2xl pointer-events-none" />
            <div className="absolute top-8 left-12 w-14 h-14 rounded-full bg-gradient-to-tr from-[#FCD34D] to-[#FEF08A] shadow-[0_0_35px_rgba(252,211,77,0.45)] border-2 border-white/80" />

            {/* Subtle Storybook Sunbeam Fan */}
            <div className="absolute top-0 left-0 w-96 h-96 bg-gradient-to-br from-amber-100/20 via-transparent to-transparent pointer-events-none" />

            {/* Drifting Paper-Cut Clouds */}
            <motion.div
              animate={{ x: [-15, 25, -15] }}
              transition={{ repeat: Infinity, duration: 20, ease: 'easeInOut' }}
              className="absolute top-12 right-14 text-4xl opacity-60 select-none filter drop-shadow-xs"
            >
              ☁️
            </motion.div>
            <motion.div
              animate={{ x: [25, -20, 25] }}
              transition={{ repeat: Infinity, duration: 26, ease: 'easeInOut' }}
              className="absolute top-48 left-8 text-3xl opacity-45 select-none filter drop-shadow-xs"
            >
              ☁️
            </motion.div>
            <motion.div
              animate={{ x: [-12, 18, -12] }}
              transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }}
              className="absolute top-76 right-10 text-3xl opacity-40 select-none filter drop-shadow-xs"
            >
              ☁️
            </motion.div>

            {/* Gentle Paper Rainbow Arch near Summit */}
            <div className="absolute top-8 left-1/2 -translate-x-1/2 w-80 h-40 border-t-6 border-cyan-400/20 rounded-t-full pointer-events-none" />
            <div className="absolute top-10 left-1/2 -translate-x-1/2 w-76 h-38 border-t-6 border-amber-300/20 rounded-t-full pointer-events-none" />
          </div>

          {/* SVG MARITIME OVERWORLD & TIMBER BOARDWALK (Aspect Locked 1:1) */}
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            preserveAspectRatio="none"
          >
            <defs>
              {/* Soft Storybook Sea Wave Ripple Pattern */}
              <pattern id="paperSeaRipples" width="80" height="40" patternUnits="userSpaceOnUse">
                <path d="M 0 20 Q 20 12 40 20 T 80 20" fill="none" stroke="#7DD3FC" strokeWidth="1.2" opacity="0.32" />
                <path d="M 20 32 Q 40 26 60 32" fill="none" stroke="#BAE6FD" strokeWidth="0.8" opacity="0.25" />
              </pattern>

              {/* Boardwalk Drop Shadow */}
              <filter id="boardwalkShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#0F172A" floodOpacity="0.22" />
              </filter>

              {/* Paper Island Base Shadow */}
              <filter id="paperIslandShadow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#0369A1" floodOpacity="0.18" />
              </filter>
            </defs>

            {/* Layered Paper Sea Waves */}
            <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#paperSeaRipples)" />

            {/* Subtle Storybook Paper Cut Contours (Depth of Field) */}
            <path
              d="M 0 650 Q 180 620 380 670 T 760 640 L 760 1100 L 0 1100 Z"
              fill="#BAE6FD"
              opacity="0.18"
            />
            <path
              d="M 0 350 Q 220 320 440 370 T 760 330 L 760 1100 L 0 1100 Z"
              fill="#E0F2FE"
              opacity="0.15"
            />

            {/* Decorative Storybook Elements */}
            <g opacity="0.55">
              <text x="650" y="1030" fontSize="28">🐬</text>
              <text x="60" y="760" fontSize="26">⛵</text>
              <text x="670" y="440" fontSize="26">🐋</text>
              <text x="75" y="160" fontSize="24">🕊️</text>
            </g>

            {/* --- 1. BOARDWALK FOUNDATION SHADOW --- */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#0F172A"
              strokeWidth="22"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.20"
              filter="url(#boardwalkShadow)"
            />

            {/* --- 2. BOARDWALK TIMBER FOUNDATION (Light Wood Brown) --- */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#78350F"
              strokeWidth="18"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* --- 3. BOARDWALK WOOD PLANK DECK (Warm Honey Planks) --- */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#B45309"
              strokeWidth="14"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* --- 4. BOARDWALK BIRCH WALKING SURFACE (Muted Cream Sand) --- */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#FEF3C7"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* --- 5. TRANSVERSE TIMBER PLANK CUTS (Wood Joint Dashes) --- */}
            <path
              d={buildArchipelagoTrailPath()}
              fill="none"
              stroke="#78350F"
              strokeWidth="2.5"
              strokeDasharray="3 7"
              strokeLinecap="butt"
              opacity="0.65"
            />

            {/* --- 6. TIMBER LANTERN POST MILESTONES ALONG THE TRAIL --- */}
            {ARCHIPELAGO_POINTS.map((pt, i) => {
              if (i === ARCHIPELAGO_POINTS.length - 1) return null;
              const nextPt = ARCHIPELAGO_POINTS[i + 1];
              const midX = (pt.x + nextPt.x) / 2;
              const midY = (pt.y + nextPt.y) / 2;
              return (
                <g key={`trail-lantern-${i}`}>
                  {/* Timber post circle */}
                  <circle cx={midX} cy={midY} r="8" fill="#78350F" stroke="#FEF3C7" strokeWidth="2" />
                  {/* Soft glowing paper lantern */}
                  <circle cx={midX} cy={midY} r="4.5" fill="#FEF08A" />
                  <circle cx={midX} cy={midY} r="2" fill="#F59E0B" />
                </g>
              );
            })}
          </svg>

          {/* --- INTERACTIVE TREASURE CHEST 1 (Between Level 3 & 4) --- */}
          <div
            className="absolute z-25"
            style={{
              left: `${(508 / MAP_WIDTH) * 100}%`,
              top: `${(750 / MAP_HEIGHT) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleOpenChest(1)}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 border-2 border-white shadow-xl flex flex-col items-center justify-center cursor-pointer relative"
              title="Peti Hadiah Bintang Al-Kautsar!"
            >
              <div className="flex items-center justify-center">
                {openedChest === 1 ? <RewardOrbVisual size={30} /> : <RewardStarVisual size={30} />}
              </div>
              <span className="text-[9px] font-black text-[#164C68] bg-white/95 px-2 rounded-full -bottom-2 absolute border border-amber-300 shadow-xs">
                {openedChest === 1 ? 'Terbuka' : 'Bonus'}
              </span>
            </motion.button>
          </div>

          {/* --- INTERACTIVE TREASURE CHEST 2 (Between Level 6 & 7) --- */}
          <div
            className="absolute z-25"
            style={{
              left: `${(238 / MAP_WIDTH) * 100}%`,
              top: `${(430 / MAP_HEIGHT) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleOpenChest(2)}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-purple-500 to-pink-400 border-2 border-white shadow-xl flex flex-col items-center justify-center cursor-pointer relative"
              title="Peti Hadiah Orb Cahaya Hikmah!"
            >
              <div className="flex items-center justify-center">
                {openedChest === 2 ? <RewardStarVisual size={30} /> : <RewardOrbVisual size={30} />}
              </div>
              <span className="text-[9px] font-black text-[#164C68] bg-white/95 px-2 rounded-full -bottom-2 absolute border border-purple-300 shadow-xs">
                {openedChest === 2 ? 'Terbuka' : 'Bonus'}
              </span>
            </motion.button>
          </div>

          {/* --- START DOCK BANNER AT BOTTOM (Polyfork Timber Pier Style) --- */}
          <div
            className="absolute z-15"
            style={{
              left: `${(ARCHIPELAGO_POINTS[0].x / MAP_WIDTH) * 100}%`,
              top: `${((ARCHIPELAGO_POINTS[0].y + 58) / MAP_HEIGHT) * 100}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="bg-[#047857] text-[#FFFBEB] font-black text-[9px] sm:text-[10px] uppercase tracking-wider py-1 px-3 rounded-full shadow-lg border-2 border-[#FEF08A] flex items-center gap-1.5 whitespace-nowrap">
              <span>⛵</span>
              <span>PELABUHAN AWAL KHATAM</span>
            </div>
          </div>

          {/* --- FINISH SUMMIT CROWN BANNER AT TOP (Polyfork Golden Ribbon Style) --- */}
          <div
            className="absolute z-15"
            style={{
              left: `${(ARCHIPELAGO_POINTS[9].x / MAP_WIDTH) * 100}%`,
              top: `${((ARCHIPELAGO_POINTS[9].y - 48) / MAP_HEIGHT) * 100}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-[#78350F] font-black text-[9px] sm:text-[10px] uppercase tracking-wider py-1 px-3 rounded-full shadow-lg border-2 border-white flex items-center gap-1.5 whitespace-nowrap">
              <span>👑</span>
              <span>PUNCAK MAHKOTA HAFIZ</span>
            </div>
          </div>

          {/* --- RENDER 10 UNIFIED ARCHIPELAGO ISLAND STAGE PEDESTALS (POLYFORK PAPER-CUT DIORAMA) --- */}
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
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <div className="relative flex flex-col items-center">
                  {/* Active Golden Aura Ripple */}
                  {isSelected && (
                    <motion.div
                      className="absolute -inset-3.5 rounded-3xl border-3 border-[#F59E0B] pointer-events-none"
                      animate={{
                        scale: [1, 1.2, 1],
                        opacity: [0.9, 0.2, 0.9],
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
                      className="absolute -top-15 z-35 pointer-events-none flex flex-col items-center"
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
                          size={46}
                        />
                      </div>
                    </motion.div>
                  )}

                  {/* --- INTEGRATED POLYFORK PAPER-CUT ISLAND PEDESTAL BUTTON --- */}
                  <div className="relative flex items-center justify-center">
                    {/* Layer 1: Sand Beach Paper Silhouette Base (Warm Beige) */}
                    <div
                      className={`absolute w-25 h-19 sm:w-27 sm:h-21 rounded-[44%_56%_53%_47%_/_49%_51%_49%_51%] transition-transform pointer-events-none ${
                        isSelected
                          ? 'bg-[#FEF08A] shadow-[0_8px_16px_rgba(15,23,42,0.18)] scale-110'
                          : isCompleted
                          ? 'bg-[#FEF3C7] shadow-[0_5px_10px_rgba(15,23,42,0.12)]'
                          : 'bg-[#E2E8F0] shadow-xs'
                      }`}
                    >
                      {/* Layer 2: Faceted Paper Grass Turf (Serene Emerald / Sage Green) */}
                      <div
                        className={`absolute inset-1.5 rounded-[42%_58%_55%_45%_/_48%_52%_48%_52%] ${
                          isCompleted
                            ? 'bg-gradient-to-tr from-[#34D399] to-[#6EE7B7]'
                            : 'bg-gradient-to-tr from-[#CBD5E1] to-[#E2E8F0]'
                        }`}
                      />
                    </div>

                    {/* Layer 3: Interactive Storybook Cream Paper Card Pedestal */}
                    <motion.button
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => handleSelectLevel(idx)}
                      className={`relative z-10 w-16 h-16 sm:w-18 sm:h-18 rounded-2xl sm:rounded-3xl flex flex-col items-center justify-center cursor-pointer transition-all border-2 ${
                        isSelected
                          ? 'border-[#F59E0B] bg-[#FFFBEB] shadow-[0_0_0_3px_rgba(245,158,11,0.25),0_8px_16px_rgba(15,23,42,0.16)] text-[#1E293B]'
                          : isLocked
                          ? 'border-slate-200 bg-white/85 shadow-[0_4px_8px_rgba(15,23,42,0.08)] text-slate-400'
                          : 'border-[#FED7AA] bg-[#FFFBEB] shadow-[0_6px_14px_rgba(15,23,42,0.12)] text-[#1E293B]'
                      }`}
                    >
                      {/* 3D Diorama Visual */}
                      <div
                        className={`w-12 h-12 sm:w-13 sm:h-13 rounded-xl flex items-center justify-center p-0.5 filter drop-shadow-xs ${
                          isLocked ? 'bg-slate-100/90 grayscale' : 'bg-white/80'
                        }`}
                      >
                        <WorldLandVisual landId={land.id} size={48} isLocked={isLocked} />
                      </div>

                      {/* Level Number Ribbon (Soft Golden Paper Badge) */}
                      <div
                        className={`absolute -bottom-2 text-[9px] sm:text-[10px] font-black px-2.5 py-0.2 rounded-full border shadow-xs ${
                          isSelected
                            ? 'bg-[#F59E0B] text-white border-amber-500'
                            : isLocked
                            ? 'bg-slate-200 text-slate-600 border-slate-300'
                            : 'bg-[#FEF3C7] text-[#78350F] border-[#FCD34D]'
                        }`}
                      >
                        #{idx + 1}
                      </div>

                      {/* Completion Checkmark */}
                      {isCompleted && (
                        <div className="absolute -top-1 -right-1 w-4.5 h-4.5 bg-[#047857] rounded-full border-2 border-white flex items-center justify-center text-white shadow-xs">
                          <CheckCircle2 size={11} className="stroke-[3]" />
                        </div>
                      )}
                    </motion.button>
                  </div>

                  {/* Island Title Card & 3 Golden Stars */}
                  <div
                    onClick={() => handleSelectLevel(idx)}
                    className="text-center mt-2.5 max-w-[115px] cursor-pointer"
                  >
                    {/* 3 Golden Stars */}
                    <div className="flex items-center justify-center gap-0.5 mb-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          size={11}
                          className={`${
                            isCompleted
                              ? 'text-amber-400 fill-amber-400 drop-shadow-2xs'
                              : 'text-slate-300 fill-slate-200'
                          }`}
                        />
                      ))}
                    </div>

                    <span
                      className={`text-[11px] sm:text-xs block font-black leading-tight drop-shadow-xs ${
                        isSelected ? 'text-[#1E293B] font-heading font-black' : isLocked ? 'text-slate-500' : 'text-[#1E293B]'
                      }`}
                    >
                      {land.name.split(' (')[0]}
                    </span>
                    <span className="font-quran text-[10px] sm:text-[11px] block text-[#0D9488] font-bold mt-0.5">
                      {land.arabicName}
                    </span>
                  </div>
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
