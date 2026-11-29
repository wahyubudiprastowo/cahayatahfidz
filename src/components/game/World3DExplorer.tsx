import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import {
  Compass,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Sparkles,
  Star,
  Users,
  MessageCircle,
  HelpCircle,
  Gamepad2,
  ChevronRight,
  ArrowLeft,
  X,
  Play,
  CheckCircle2,
  Zap,
  BookOpen,
  Send,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChildProfile, UserAccount } from '../../types';
import { CompanionData, WorldLand, CompanionSpecies } from '../../types/companion';
import { WORLD_LANDS } from '../../data/companionData';
import { StorageService } from '../../services/storageService';
import { CompanionService } from '../../services/companionService';
import { SoundEffects } from '../../services/soundEffects';

interface World3DExplorerProps {
  child: ChildProfile;
  companion: CompanionData;
  onNavigateToLand: (tab: 'tahfiz' | 'alquran', subView?: string) => void;
  onLaunchMiniGame?: (gameId: string) => void;
  onRefreshCompanion?: () => void;
  onBackTo2DMap?: () => void;
  userAccount?: UserAccount;
}

interface WorldWaypoint {
  x: number;
  z: number;
  name: string;
  isTrampoline?: boolean;
}

interface BotAIState {
  mode: 'walking' | 'idle' | 'bouncing';
  waypoint: WorldWaypoint;
  idleTimer: number;
  bounceTimer: number;
  bouncesRemaining: number;
  speed: number;
  offsetX?: number;
  offsetZ?: number;
}

interface PeerPlayer {
  id: string;
  name: string;
  avatar: string;
  city: string;
  x: number;
  z: number;
  rotY: number;
  isJumping: boolean;
  mesh?: THREE.Group;
  detailedGroup?: THREE.Group;
  lodMesh?: THREE.Mesh;
  markerMesh?: THREE.Mesh;
  leftArmPivot?: THREE.Group;
  rightArmPivot?: THREE.Group;
  leftLegPivot?: THREE.Group;
  rightLegPivot?: THREE.Group;
  lastUpdate: number;
  salamText?: string;
  salamTimer?: number;
  targetX: number;
  targetZ: number;
  targetRotY: number;
  aiState?: BotAIState;
}

interface CollectibleStar {
  id: number;
  x: number;
  z: number;
  mesh?: THREE.Mesh;
  collected: boolean;
}

interface TrampolinePad {
  x: number;
  z: number;
  mesh?: THREE.Mesh;
  squashScale?: number;
}

interface IslandChallengeQuestion {
  prompt: string;
  choices: string[];
  correctIndex: number;
  surahInfo: string;
  hint?: string;
}

export interface SantriPeerProfile {
  id: string;
  name: string;
  avatar: string;
  city: string;
  country: string;
  flag: string;
  x: number;
  z: number;
}

// Global Diverse Santri Community Pool (Nusantara & International Diaspora)
export const GLOBAL_SANTRI_POOL: SantriPeerProfile[] = [
  // Domestic Indonesian Santri
  { id: 'peer-sim-1', name: 'Fatimah', avatar: '🧕', city: 'Surabaya 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 0, z: 40 },
  { id: 'peer-sim-2', name: 'Zaid', avatar: '👦', city: 'Bandung 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 22, z: 28 },
  { id: 'peer-sim-3', name: 'Aisyah', avatar: '👧', city: 'Jakarta 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 38, z: 12 },
  { id: 'peer-sim-4', name: 'Umar', avatar: '👳', city: 'Yogyakarta 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 38, z: -12 },
  { id: 'peer-sim-5', name: 'Hasan', avatar: '🧒', city: 'Medan 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 22, z: -28 },
  { id: 'peer-sim-6', name: 'Maryam', avatar: '🌸', city: 'Solo 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 0, z: -38 },
  { id: 'peer-sim-7', name: 'Ibrahim', avatar: '🧑', city: 'Makassar 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -22, z: -28 },
  { id: 'peer-sim-8', name: 'Khadijah', avatar: '🧕', city: 'Padang 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -38, z: -12 },
  { id: 'peer-sim-9', name: 'Bilal', avatar: '👳', city: 'Aceh 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -38, z: 12 },
  { id: 'peer-sim-10', name: 'Zahra', avatar: '👧', city: 'Palembang 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -22, z: 28 },
  { id: 'peer-sim-11', name: 'Hamzah', avatar: '👦', city: 'Semarang 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 4, z: 5 },
  { id: 'peer-sim-12', name: 'Nuha', avatar: '🌸', city: 'Malang 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -4, z: -5 },
  { id: 'peer-sim-13', name: 'Yusuf', avatar: '🧒', city: 'Banjarmasin 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 5, z: -4 },
  { id: 'peer-sim-14', name: 'Salma', avatar: '🧕', city: 'Pontianak 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -5, z: 4 },
  { id: 'peer-sim-15', name: 'Ali', avatar: '👦', city: 'Samarinda 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 14, z: 20 },
  { id: 'peer-sim-16', name: 'Safiyyah', avatar: '👧', city: 'Balikpapan 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -14, z: -20 },
  { id: 'peer-sim-17', name: 'Thariq', avatar: '👳', city: 'Mataram 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 26, z: 8 },
  { id: 'peer-sim-18', name: 'Hafsah', avatar: '🌸', city: 'Denpasar 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -26, z: 8 },
  { id: 'peer-sim-19', name: 'Lukman', avatar: '🧑', city: 'Manado 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 14, z: -20 },
  { id: 'peer-sim-20', name: 'Ruqayyah', avatar: '🧕', city: 'Ambon 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -14, z: 20 },
  { id: 'peer-sim-21', name: 'Idris', avatar: '🧒', city: 'Jayapura 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 0, z: 12 },
  { id: 'peer-sim-22', name: 'Zainab', avatar: '👧', city: 'Cirebon 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 0, z: -12 },
  { id: 'peer-sim-23', name: 'Salman', avatar: '👦', city: 'Banda Aceh 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 12, z: 0 },
  { id: 'peer-sim-24', name: 'Halimah', avatar: '🌸', city: 'Bogor 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -12, z: 0 },
  { id: 'peer-sim-25', name: 'Raihan', avatar: '👳', city: 'Surakarta 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 2, z: 2 },
  // Middle East & Gulf International Santri
  { id: 'peer-sim-26', name: 'Tariq', avatar: '👦', city: 'Dubai 🇦🇪', country: 'Uni Emirat Arab', flag: '🇦🇪', x: 26, z: 34 },
  { id: 'peer-sim-27', name: 'Zaid', avatar: '👳', city: 'Riyadh 🇸🇦', country: 'Arab Saudi', flag: '🇸🇦', x: 42, z: 14 },
  { id: 'peer-sim-28', name: 'Hamza', avatar: '🧒', city: 'Madinah 🇸🇦', country: 'Arab Saudi', flag: '🇸🇦', x: 42, z: -14 },
  { id: 'peer-sim-29', name: 'Abdullah', avatar: '🧑', city: 'Mekkah 🇸🇦', country: 'Arab Saudi', flag: '🇸🇦', x: 26, z: -34 },
  { id: 'peer-sim-30', name: 'Layla', avatar: '🧕', city: 'Doha 🇶🇦', country: 'Qatar', flag: '🇶🇦', x: -26, z: -34 },
  { id: 'peer-sim-31', name: 'Omar', avatar: '👦', city: 'Kairo 🇪🇬', country: 'Mesir', flag: '🇪🇬', x: -42, z: -14 },
  { id: 'peer-sim-32', name: 'Fatima', avatar: '🌸', city: 'Muscat 🇴🇲', country: 'Oman', flag: '🇴🇲', x: -42, z: 14 },
  { id: 'peer-sim-33', name: 'Khalid', avatar: '👳', city: 'Amman 🇯🇴', country: 'Yordania', flag: '🇯🇴', x: -26, z: 34 },
  { id: 'peer-sim-34', name: 'Maryam', avatar: '👧', city: 'Kuwait City 🇰🇼', country: 'Kuwait', flag: '🇰🇼', x: 18, z: 10 },
  { id: 'peer-sim-35', name: 'Ziyad', avatar: '👦', city: 'Jeddah 🇸🇦', country: 'Arab Saudi', flag: '🇸🇦', x: -18, z: 10 },
  { id: 'peer-sim-36', name: 'Huda', avatar: '🧕', city: 'Abu Dhabi 🇦🇪', country: 'Uni Emirat Arab', flag: '🇦🇪', x: 18, z: -10 },
  // Southeast Asia Santri
  { id: 'peer-sim-37', name: 'Hana', avatar: '🧕', city: 'Kuala Lumpur 🇲🇾', country: 'Malaysia', flag: '🇲🇾', x: 0, z: 44 },
  { id: 'peer-sim-38', name: 'Luqman', avatar: '👦', city: 'Selangor 🇲🇾', country: 'Malaysia', flag: '🇲🇾', x: 24, z: 32 },
  { id: 'peer-sim-39', name: 'Rayyan', avatar: '🧒', city: 'Singapore 🇸🇬', country: 'Singapura', flag: '🇸🇬', x: 38, z: 10 },
  { id: 'peer-sim-40', name: 'Nurul', avatar: '🌸', city: 'Brunei 🇧🇳', country: 'Brunei Darussalam', flag: '🇧🇳', x: 38, z: -10 },
  { id: 'peer-sim-41', name: 'Yusuf', avatar: '🧑', city: 'Pattani 🇹🇭', country: 'Thailand', flag: '🇹🇭', x: 24, z: -32 },
  { id: 'peer-sim-42', name: 'Sabrina', avatar: '👧', city: 'Penang 🇲🇾', country: 'Malaysia', flag: '🇲🇾', x: -24, z: -32 },
  // Global Diaspora (Europe, Australia, Americas, East Asia)
  { id: 'peer-sim-43', name: 'Adam', avatar: '👦', city: 'London 🇬🇧', country: 'Inggris', flag: '🇬🇧', x: -38, z: -10 },
  { id: 'peer-sim-44', name: 'Sofia', avatar: '🧕', city: 'Berlin 🇩🇪', country: 'Jerman', flag: '🇩🇪', x: -38, z: 10 },
  { id: 'peer-sim-45', name: 'Kenzo', avatar: '🧒', city: 'Tokyo 🇯🇵', country: 'Jepang', flag: '🇯🇵', x: -24, z: 32 },
  { id: 'peer-sim-46', name: 'Sarah', avatar: '🌸', city: 'Melbourne 🇦🇺', country: 'Australia', flag: '🇦🇺', x: 2, z: 18 },
  { id: 'peer-sim-47', name: 'Bilal', avatar: '👦', city: 'Chicago 🇺🇸', country: 'Amerika Serikat', flag: '🇺🇸', x: -2, z: -18 },
  { id: 'peer-sim-48', name: 'Aamina', avatar: '🧕', city: 'Toronto 🇨🇦', country: 'Kanada', flag: '🇨🇦', x: 18, z: 2 },
  { id: 'peer-sim-49', name: 'Yasmin', avatar: '👧', city: 'Istanbul 🇹🇷', country: 'Turki', flag: '🇹🇷', x: -18, z: -2 },
  { id: 'peer-sim-50', name: 'Farhan', avatar: '🧑', city: 'Sydney 🇦🇺', country: 'Australia', flag: '🇦🇺', x: 8, z: 8 },
  { id: 'peer-sim-51', name: 'Inaya', avatar: '🌸', city: 'Manchester 🇬🇧', country: 'Inggris', flag: '🇬🇧', x: -8, z: -8 },
  { id: 'peer-sim-52', name: 'Harun', avatar: '👦', city: 'Paris 🇫🇷', country: 'Prancis', flag: '🇫🇷', x: 8, z: -8 },
  { id: 'peer-sim-53', name: 'Asma', avatar: '🧕', city: 'Alexandria 🇪🇬', country: 'Mesir', flag: '🇪🇬', x: -8, z: 8 },
  { id: 'peer-sim-54', name: 'Fatih', avatar: '👦', city: 'Bandung 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 20, z: 16 },
  { id: 'peer-sim-55', name: 'Naura', avatar: '👧', city: 'Yogyakarta 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -20, z: -16 },
  { id: 'peer-sim-56', name: 'Kenshin', avatar: '🧒', city: 'Osaka 🇯🇵', country: 'Jepang', flag: '🇯🇵', x: 16, z: -20 },
  { id: 'peer-sim-57', name: 'Zain', avatar: '👦', city: 'Dallas 🇺🇸', country: 'Amerika Serikat', flag: '🇺🇸', x: -16, z: 20 },
  { id: 'peer-sim-58', name: 'Syifa', avatar: '🌸', city: 'Surabaya 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: 0, z: 24 },
  { id: 'peer-sim-59', name: 'Dawood', avatar: '🧑', city: 'Frankfurt 🇩🇪', country: 'Jerman', flag: '🇩🇪', x: 0, z: -24 },
  { id: 'peer-sim-60', name: 'Liyana', avatar: '🧕', city: 'Singapore 🇸🇬', country: 'Singapura', flag: '🇸🇬', x: 24, z: 0 },
  { id: 'peer-sim-61', name: 'Kayla', avatar: '👧', city: 'Jakarta 🇮🇩', country: 'Indonesia', flag: '🇮🇩', x: -24, z: 0 },
  { id: 'peer-sim-62', name: 'Ahmad', avatar: '👳', city: 'Mekkah 🇸🇦', country: 'Arab Saudi', flag: '🇸🇦', x: 10, z: 28 },
  { id: 'peer-sim-63', name: 'Malik', avatar: '👦', city: 'New York 🇺🇸', country: 'Amerika Serikat', flag: '🇺🇸', x: -10, z: -28 },
  { id: 'peer-sim-64', name: 'Munir', avatar: '🧒', city: 'Pattani 🇹🇭', country: 'Thailand', flag: '🇹🇭', x: 28, z: -10 },
];

// Active subset for 3D diorama exploration (32 active figurines)
const SIMULATED_SANTRI_PEERS: SantriPeerProfile[] = GLOBAL_SANTRI_POOL.slice(0, 32);

// Organic diurnal & session-based online santri count
export const computeOrganicOnlineSantriCount = (): number => {
  const now = new Date();
  const hour = now.getHours();
  const minute = now.getMinutes();

  let base = 38;
  if (hour >= 4 && hour < 7) {
    // Shubuh & pagi mengaji
    base = 65 + (hour - 4) * 8 + Math.floor(minute / 6);
  } else if (hour >= 7 && hour < 11) {
    // Waktu sekolah pagi
    base = 42 + Math.floor(Math.sin(hour + minute / 30) * 8);
  } else if (hour >= 11 && hour < 14) {
    // Siang / istirahat Dzuhur
    base = 74 + Math.floor(Math.sin(minute / 8) * 12);
  } else if (hour >= 14 && hour < 16) {
    // Siang menjelang Ashar
    base = 56 + Math.floor(Math.cos(minute / 10) * 8);
  } else if (hour >= 16 && hour < 18) {
    // Sore Ba'da Ashar (ramai)
    base = 96 + Math.floor(Math.sin(minute / 12) * 16);
  } else if (hour >= 18 && hour < 21) {
    // Prime Time Ba'da Maghrib & Isya (peak, tembus 100-140+)
    base = 122 + Math.floor(Math.sin((hour - 18) * 1.5 + minute / 10) * 24);
  } else if (hour >= 21 && hour < 23) {
    // Malam murojaah santai
    base = 72 - (hour - 21) * 16 + Math.floor(minute / 8);
  } else {
    // Larut malam / dini hari
    base = 26 + Math.floor(Math.abs(Math.sin(hour * 2 + minute)) * 10);
  }

  // Session-specific randomized organic jitter (so each refresh is fresh)
  const sessionJitter = Math.floor(Math.sin(Date.now() / 180000) * 14) + (Math.floor(Math.random() * 12) - 6);
  return Math.max(24, Math.min(168, Math.round(base + sessionJitter)));
};

// 32 Curated World Exploration Waypoints across all biomes, paths, and landmarks
const WORLD_EXPLORATION_WAYPOINTS: WorldWaypoint[] = [
  // 10 Island Biome Hubs (Radius ~46m)
  { x: 0, z: 46, name: 'Danau Tilawah' },
  { x: 27, z: 37, name: 'Bukit Ziadah' },
  { x: 43.7, z: 14.2, name: 'Lembah Murojaah' },
  { x: 43.7, z: -14.2, name: 'Gua Gema' },
  { x: 27, z: -37, name: 'Desa Iqra' },
  { x: 0, z: -46, name: 'Hutan Tajwid' },
  { x: -27, z: -37, name: 'Sungai Mushaf' },
  { x: -43.7, z: -14.2, name: 'Kebun Bahasa' },
  { x: -43.7, z: 14.2, name: 'Perpustakaan Hikmah' },
  { x: -27, z: 37, name: 'Tenda Kisah' },
  // Central Celestial Hub (radius ~12)
  { x: 0, z: 6, name: 'Pusat Semesta Utara' },
  { x: 6, z: 0, name: 'Pusat Semesta Timur' },
  { x: 0, z: -6, name: 'Pusat Semesta Selatan' },
  { x: -6, z: 0, name: 'Pusat Semesta Barat' },
  { x: 4, z: 4, name: 'Kompas Bintang Emas' },
  { x: -4, z: -4, name: 'Pancuran Zamzam' },
  // Stepping stone paths & bridges
  { x: 0, z: 28, name: 'Jembatan Batu Danau' },
  { x: 16, z: 22, name: 'Batu Loncatan Ziadah' },
  { x: 28, z: 9, name: 'Lantai Pelangi Murojaah' },
  { x: 28, z: -9, name: 'Jalur Kristal Gua Gema' },
  { x: 16, z: -22, name: 'Jembatan Kayu Iqra' },
  { x: 0, z: -28, name: 'Batu Loncatan Hutan Tajwid' },
  { x: -16, z: -22, name: 'Titian Kayu Sungai Mushaf' },
  { x: -28, z: -9, name: 'Jalur Bunga Firdaus' },
  { x: -28, z: 9, name: 'Tangga Marmer Pustaka' },
  { x: -16, z: 22, name: 'Titian Karang Tenda Kisah' },
  // Dedicated Trampoline Jump Pads
  { x: 24, z: 0, name: 'Bintang Pelontar Timur', isTrampoline: true },
  { x: 0, z: 24, name: 'Bintang Pelontar Utara', isTrampoline: true },
  { x: -24, z: 0, name: 'Bintang Pelontar Barat', isTrampoline: true },
  { x: 0, z: -24, name: 'Bintang Pelontar Selatan', isTrampoline: true },
];

interface ChatConversationPair {
  prompt: string;
  response: string;
}

// Multi-turn Natural Conversation Pairs between simulated peers
const CHAT_CONVERSATION_PAIRS: ChatConversationPair[] = [
  {
    prompt: 'eh ada yg tau ga hukum nun mati ketemu ba namanya apa yaa?',
    response: 'itu Iqlab bro! bibirnya merapat jadi bunyi mim samar dengung 2 harakat hehe',
  },
  {
    prompt: 'alhamdulillah tadi setoran surah an-naba lancar tanpa salah di ustadz ai!',
    response: 'masyaallah tabarakallah! berkah yaa semangat terus lanjut an-naziat ✨',
  },
  {
    prompt: 'siapa mau mabar kuis tebak tajwid di hutan tajwid?',
    response: 'aku mauu! gas meluncur ke gazebo hutan tajwid sekarang',
  },
  {
    prompt: 'wah dari london dingin ga disana?',
    response: 'lumayan sejuk bro, lagi mendung rintik-rintik disini haha 🌧️',
  },
  {
    prompt: 'rehal quran raksasa di tepi sungai mushaf keren bgt yaa!',
    response: 'iyaa ada pendar aura noor emas melayang-layang di atasnya masyaallah',
  },
  {
    prompt: 'kalian udah coba tantangan jembatan shirathal belum?',
    response: 'udahh! kalau jawabannya bener pijakan batunya langsung nyala emas ⭐',
  },
  {
    prompt: 'wisteria ungunya di lembah murojaah aesthetic parah 😍',
    response: 'iya adem bgt buat duduk sambil ngulang hafalan juz 30',
  },
  {
    prompt: 'siapa yg udah dapet bintang lebih dari 50?',
    response: 'aku udah 68 dongg, tadi keliling ngumpulin di pulau-pulau hehe',
  },
  {
    prompt: 'seru bgt ya karpet terbangnya bisa keliling kepulauan!',
    response: 'wkwk iyaa tinggal deketin terus pencet naik, bisa muter-muter',
  },
  {
    prompt: 'eh kalian main pake laptop apa hape?',
    response: 'aku pake tablet nih, enak layar gede grafis 3d kepulauannya mulus',
  },
  {
    prompt: 'ada yg tau ga huruf qalqalah apa aja singkatan mudahnya?',
    response: 'baju di toko bro (ba, jim, dal, tha, qaf) gampang banget kan wkwk',
  },
];

// Rich Diverse & Natural Random Santri Remarks
const NATURAL_RANDOM_CHAT_MESSAGES: string[] = [
  'wah air terjun di tebing pulaunya jernih bgt haha 🌊',
  'tadi aku nemu peti bonus di deket jembatan kayu!',
  'rehal al-qur\'an raksasa di tepi sungai cakep bgt euy ✨',
  'tadi hampir nyemplung ke laut toska wkwk untung bisa lompat',
  'wisteria ungunya di lembah murojaah rimbun bgt 😍',
  'seru bgt karpet terbangnya bisa diajak keliling kepulauan!',
  'kalian udah coba naik ke dek observatorium teleskop belum?',
  'alhamdulillah tadi setoran surah al-fajr lancar tanpa salah!',
  'aku lagi ngulang al-lail nih, ayat 8-12 suka ketuker 😅',
  'tadi dapet skor 98 di tantangan tilawah ustadz ai!',
  'bintang ilmuku udh nambah 35 hari ini hehe ⭐',
  'kalian udah hafal sampai surah apa aja guys?',
  'enak bgt ngafal disini sambil denger desau angin sama air laut',
  'lagi nunggu waktu maghrib sambil murojaah surah al-mulk 📖',
  'tadi ustadz ai ngoreksi makhraj huruf \'ain aku, langsung ngerti',
  'targetku minggu ini tuntas juz 30 bismillah 💪',
  'assalamualaikum from london! it is raining here today 🌧️',
  'salam dari kuala lumpur teman-teman! 👋',
  'halo dari tokyo, disini udah jam 11 malam hehe 🇯🇵',
  'greetings from melbourne! beautiful 3d diorama masyaallah 🇦🇺',
  'salam ukhuwah dari brunei darussalam ✨ 🇧🇳',
  'marhaban bikum dari madinah, semangat murojaahnya yaa ikhwah! 🇸🇦',
  'salam dari dubai! seru bgt bisa main bareng santri sedunia 🇦🇪',
  'hello from toronto! practicing surah ar-rahman right now 🍁 🇨🇦',
  'salam hangat dari chicago, disini lagi musim gugur 🍂 🇺🇸',
  'salam dari kairo! baru selesai murojaah di al-azhar nih 🇪🇬',
  'assalamualaikum from singapore! looking forward to the next quiz 🇸🇬',
  'peace and blessings from berlin, lovely islands diorama! 🇩🇪',
  'selamat pagi dari selangor! jom murojaah surah al-kahf 🇲🇾',
  'tungguin akuu jangan ditinggal wkwk',
  'siapa tuh yg lari di jembatan cepet bgt haha 🏃',
  'level berapa skrg bro? aku baru level 2 nih',
  'jangan lupa baca basmalah ya sebelum mulai belajar 👍',
  'masyaallah rame bgt server hari ini',
  'siapa yg mau balapan ke kompas agung tengah?',
  'capek tapi seru bgt petualangannya haha',
  'seneng bgt belajarnya gak ngebosenin kayak game petualangan',
  'batu loncatan emas di tengah pulau nyala kalau diinjek haha',
  'pemandangan dari bukit puncak hafiz masyaallah keren bgt',
  'alhamdulillah juz amma dikit lagi tuntas, tinggal 3 surah lagi',
  'tadi nemu jalan rahasia di samping air terjun!',
  'lentera emas di lembah murojaah pendar cahayanya syahdu bgt ✨',
  'seneng bisa kenal temen-temen santri dari mana-mana 🙏',
  'ayo semangat belajarnya, biar bisa pasang mahkota di surga nanti 👑',
  'habis ini mau lanjut latihan tebak surah di arena game!',
];

const QUICK_SALAM_LIST = [
  'Assalamu’alaikum semuanya! 🌟',
  'Alhamdulillah! Semangat murojaah! 🤲',
  'Ayo mabar kuis Al-Qur\'an bareng! ⚔️',
  'Barakallahu fiik kawan-kawan! ✨',
  'Siapa mau jelajah pulau bareng? 🕌',
  'Yuk kumpulkan bintang ilmu! ⭐',
  'Masya Allah indah sekali kepulauannya! 🌈',
  'Salam ukhuwah dari Indonesia! 🇮🇩',
];

// Curated Island-Specific Quranic Challenges directly from Cahaya Tahfidz curriculum
const ISLAND_SPECIFIC_CHALLENGES: Record<string, IslandChallengeQuestion[]> = {
  iqra_village: [
    {
      prompt: 'Manakah bunyi lafaz dari gabungan huruf: "بَ - تَ - ثَ" dengan harakat Fathah?',
      choices: ['Ba - Ta - Tsa', 'Bi - Ti - Tsi', 'Bu - Tu - Tsu'],
      correctIndex: 0,
      surahInfo: 'Desa Iqra • Maktabul Hijaiyah & Harakat',
      hint: 'Harakat fathah di atas huruf berbunyi "A"',
    },
    {
      prompt: 'Huruf apakah ini yang memiliki titik satu di bawah: "ب"?',
      choices: ['Huruf Ba (ب)', 'Huruf Nun (ن)', 'Huruf Ta (ت)'],
      correctIndex: 0,
      surahInfo: 'Desa Iqra • Pengenalan Huruf Hijaiyah',
      hint: 'Titik satu di bawah adalah ciri khas huruf Ba',
    },
  ],
  tajwid_forest: [
    {
      prompt: 'Pada lafaz "مِنْ بَعْدِ" (Nun sukun bertemu huruf Ba), apakah hukum bacaan tajwidnya?',
      choices: ['Iqlab (Suara Nun berubah jadi Mim dengung)', 'Izhar Halqi (Jelas tanpa dengung)', 'Idgham Bighunnah'],
      correctIndex: 0,
      surahInfo: 'Hutan Tajwid • 4 Pohon Hukum Tartil',
      hint: 'Nun sukun bertemu Ba dibaca Iqlab dengan dengung 2 harakat',
    },
    {
      prompt: 'Manakah di bawah ini yang merupakan huruf Qalqalah (memantul saat sukun)?',
      choices: ['ق - ط - ب - ج - د (Baju Ditoko)', 'ف - ح - ث - ه', 'ت - ث - د - ذ'],
      correctIndex: 0,
      surahInfo: 'Hutan Tajwid • Hukum Qalqalah',
      hint: 'Singkatan mudah: Quthbu Jadin (Baju Ditoko)',
    },
  ],
  recitation_lake: [
    {
      prompt: 'Lanjutkan lantunan tartil Surah Al-Kausar: "إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ"',
      choices: ['فَصَلِّ لِرَبِّكَ وَانْحَرْ', 'قُلْ هُوَ اللَّهُ أَحَدٌ', 'مِن شَرِّ مَا خَلَقَ'],
      correctIndex: 0,
      surahInfo: 'Danau Tilawah • Paviliun Qari Dunia',
      hint: 'Ayat kedua memerintahkan shalat dan berkurban',
    },
    {
      prompt: 'Lanjutkan tartil Surah Al-Quraysh: "لِإِيلَافِ قُرَيْشٍ"',
      choices: ['إِيلَافِهِمْ رِحْلَةَ الشِّتَاءِ وَالصَّيْفِ', 'فَلْيَعْبُدُوا رَبَّ هَٰذَا الْبَيْتِ', 'الَّذِي أَطْعَمَهُم مِّن جُوعٍ'],
      correctIndex: 0,
      surahInfo: 'Danau Tilawah • Tartil Juz Amma',
      hint: 'Menceritakan kebiasaan bepergian pada musim dingin dan musim panas',
    },
  ],
  memory_mountain: [
    {
      prompt: 'Sambung blok hafalan baru Surah Al-Ikhlas: "اللَّهُ الصَّمَدُ"',
      choices: ['لَمْ يَلِدْ وَلَمْ يُولَدْ', 'وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ', 'قُلْ هُوَ اللَّهُ أَحَدٌ'],
      correctIndex: 0,
      surahInfo: 'Bukit Ziadah • Tangga Blok Hafalan Baru',
      hint: 'Ayat ke-3 menegaskan Allah tidak beranak dan tidak diperanakkan',
    },
    {
      prompt: 'Sambung hafalan Surah Al-Falaq: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ"',
      choices: ['مِن شَرِّ مَا خَلَقَ', 'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ', 'فِي جِيدِهَا حَبْلٌ'],
      correctIndex: 0,
      surahInfo: 'Bukit Ziadah • Hafalan Surat Perlindungan',
      hint: 'Memohon perlindungan dari kejahatan makhluk yang Dia ciptakan',
    },
  ],
  moon_valley: [
    {
      prompt: 'Lengkapi kata samar pada QS. An-Nas ayat 4: "مِن شَرِّ الْوَسْوَاسِ [...]"',
      choices: ['الْخَنَّاسِ', 'الصُّدُورِ', 'النَّاسِ'],
      correctIndex: 0,
      surahInfo: 'Lembah Murojaah • Bulan Penguat Hafalan',
      hint: 'Bisikan setan yang biasa bersembunyi (Al-Khannas)',
    },
    {
      prompt: 'Lengkapi lafaz samar pada QS. Al-Ma\'un: "أَرَأَيْتَ الَّذِي يُكَذِّبُ [...]"',
      choices: ['بِالدِّينِ', 'بِالصَّلَاةِ', 'بِالْيَتِيمِ'],
      correctIndex: 0,
      surahInfo: 'Lembah Murojaah • Murojaah Teks Samar',
      hint: 'Orang yang mendustakan hari pembalasan (Bi ad-Din)',
    },
  ],
  echo_cave: [
    {
      prompt: 'Huruf "خ" (Kha) dan "غ" (Ghain) keluar dari makhraj (tempat artikulasi) manakah?',
      choices: ['Adnal Halq (Tenggorokan bagian atas)', 'Al-Lisan (Pangkal Lidah)', 'Asy-Syafatain (Dua Bibir)'],
      correctIndex: 0,
      surahInfo: 'Gua Gema • Resonansi Makhrajul Huruf',
      hint: 'Kha dan Ghain adalah huruf halqiyyah dekat rongga mulut',
    },
    {
      prompt: 'Huruf "ب" (Ba), "م" (Mim), dan "و" (Wawu) keluar dari makhraj?',
      choices: ['Asy-Syafatain (Dua Bibir)', 'Al-Halq (Tenggorokan)', 'Al-Khaisyum (Rongga Hidung)'],
      correctIndex: 0,
      surahInfo: 'Gua Gema • Sifatul Huruf & Makhraj',
      hint: 'Huruf syafawiyyah dibunyikan dengan pertemuan bibir',
    },
  ],
  quran_river: [
    {
      prompt: 'Berapakah jumlah surah di dalam Mushaf Al-Qur\'anul Karim?',
      choices: ['114 Surah (30 Juz)', '110 Surah (30 Juz)', '120 Surah (25 Juz)'],
      correctIndex: 0,
      surahInfo: 'Sungai Mushaf • Aliran 114 Surah Al-Qur\'an',
      hint: 'Mushaf Al-Qur\'an terdiri dari 114 surah dan 6.236 ayat',
    },
    {
      prompt: 'Surah apakah yang menjadi pembuka Mushaf dan disebut Ummul Qur\'an?',
      choices: ['Surah Al-Fatihah', 'Surah Al-Baqarah', 'Surah Al-Ikhlas'],
      correctIndex: 0,
      surahInfo: 'Sungai Mushaf • Ummul Kitab',
      hint: 'Surah 7 ayat yang selalu dibaca dalam setiap rakaat shalat',
    },
  ],
  word_garden: [
    {
      prompt: 'Apakah arti kosakata Al-Qur\'an yang mulia: "الْأَرْضُ" (Al-Ardh)?',
      choices: ['Bumi / Tanah tempat manusia hidup', 'Langit yang tinggi', 'Matahari yang bersinar'],
      correctIndex: 0,
      surahInfo: 'Kebun Bahasa • Kamus Kosakata Al-Qur\'an',
      hint: 'Sering digandengkan dalam ayat "As-Samawati wal Ardh" (Langit dan Bumi)',
    },
    {
      prompt: 'Apakah arti kata Al-Qur\'an yang sering berulang: "الْقَمَرُ" (Al-Qamar)?',
      choices: ['Bulan yang memancarkan cahaya malam', 'Matahari yang panas', 'Bintang-bintang di langit'],
      correctIndex: 0,
      surahInfo: 'Kebun Bahasa • Mufradat Alam Semesta',
      hint: 'Terdapat surah ke-54 bernama Surah Al-Qamar',
    },
  ],
  wisdom_library: [
    {
      prompt: 'Apakah makna inti dari ayat agung: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ"?',
      choices: ['Hanya kepada Engkau kami menyembah & memohon pertolongan', 'Maha Pengasih lagi Maha Penyayang', 'Tunjukilah kami jalan yang lurus'],
      correctIndex: 0,
      surahInfo: 'Perpustakaan Hikmah • Tafsir Kemenag RI',
      hint: 'Prinsip Tauhid Ibadah dan Tauhid Isti\'anah (pertolongan mutlak)',
    },
    {
      prompt: 'Apakah pesan utama dalam Surah Al-Ashr?',
      choices: ['Semua manusia merugi kecuali yang beriman, beramal saleh, dan saling menasihati', 'Perintah berqurban bagi yang mampu', 'Kisah penciptaan langit dan bumi'],
      correctIndex: 0,
      surahInfo: 'Perpustakaan Hikmah • Tadabbur Surah Pendek',
      hint: 'Dimulai dengan sumpah "Demi Masa" (Wal-\'Ashr)',
    },
  ],
  story_camp: [
    {
      prompt: 'Surah Al-Fiil menceritakan peristiwa sejarah pasukan bergajah yang hendak menghancurkan Ka\'bah dipimpin oleh?',
      choices: ['Raja Abrahah dari Yaman', 'Raja Namrud dari Babilonia', 'Raja Fir\'aun dari Mesir'],
      correctIndex: 0,
      surahInfo: 'Tenda Kisah • Api Unggun Asbabun Nuzul',
      hint: 'Allah mengutus burung Ababil yang membawa batu dari neraka Sijjil',
    },
    {
      prompt: 'Nabi siapakah yang mukjizat utamanya adalah Al-Qur\'anul Karim sebagai penyempurna kitab-kitab suci terdahulu?',
      choices: ['Nabi Muhammad Shallallahu \'Alaihi Wasallam', 'Nabi Musa \'Alaihissalam', 'Nabi Isa \'Alaihissalam'],
      correctIndex: 0,
      surahInfo: 'Tenda Kisah • Mukjizat 25 Nabi & Rasul',
      hint: 'Nabi penutup para Rasul (Khatamun Nabiyyin)',
    },
  ],
  central_plaza: [
    {
      prompt: 'Sebelum membaca dan menyentuh mushaf Al-Qur\'an, adab mulia apakah yang sangat diutamakan?',
      choices: ['Berwudhu dalam keadaan suci & membaca Ta\'awwudz', 'Makan hingga kenyang', 'Membaca sambil bercanda'],
      correctIndex: 0,
      surahInfo: 'Plaza Kubah Cahaya • Adab Membaca Al-Qur\'an',
      hint: 'Allah berfirman: "Tidak menyentuhnya kecuali hamba-hamba yang disucikan"',
    },
  ],
};

// Mathematical Heightfield for Polyfork Terrain Elevation (Hills, Steppes, Biome Pedestals)
export const getTerrainElevation = (x: number, z: number): number => {
  let elevation = 0;

  // Central Celestial Hub Gazebo & Zamzam Fountain area (radius < 17.5)
  const distCenter = Math.hypot(x, z);
  if (distCenter < 2.4) {
    elevation = Math.max(elevation, 0.40);
  } else if (distCenter < 11) {
    elevation = Math.max(elevation, 0.10);
  } else if (distCenter < 17.5) {
    elevation = Math.max(elevation, 0.09);
  }

  // 10 Stepping Stone Pathways radiating to each island
  for (let sp = 0; sp < 10; sp++) {
    const spAngle = (sp / 10) * Math.PI * 2;
    for (let sStep = 1; sStep <= 4; sStep++) {
      const stepDist = 18 + sStep * 5.8;
      const stepX = Math.sin(spAngle) * stepDist + Math.sin(sStep * 1.5) * 0.4;
      const stepZ = Math.cos(spAngle) * stepDist + Math.cos(sStep * 1.5) * 0.4;
      const dStep = Math.hypot(x - stepX, z - stepZ);
      if (dStep < 1.45) {
        elevation = Math.max(elevation, 0.14);
      }
    }
  }

  // 10 Biome Island Pedestals (radius = 46)
  for (let idx = 0; idx < 10; idx++) {
    const angle = (idx / 10) * Math.PI * 2;
    const lx = Math.sin(angle) * 46;
    const lz = Math.cos(angle) * 46;
    const dLand = Math.hypot(x - lx, z - lz);
    if (dLand < 8.2) {
      elevation = Math.max(elevation, 0.42);
    } else if (dLand < 9.2) {
      elevation = Math.max(elevation, ((9.2 - dLand) / 1.0) * 0.42);
    }
  }

  return elevation;
};

export const World3DExplorer: React.FC<World3DExplorerProps> = ({
  child,
  companion,
  onNavigateToLand,
  onLaunchMiniGame,
  onRefreshCompanion,
  onBackTo2DMap,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);

  // UI state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rendererError, setRendererError] = useState<string | null>(null);
  const [mobilePlayer] = useState(() => matchMedia('(pointer: coarse)').matches || innerWidth < 1024);
  const [activeNearbyLand, setActiveNearbyLand] = useState<WorldLand | null>(null);
  const [nearbyDistance, setNearbyDistance] = useState<number>(999);
  const [collectedStarsCount, setCollectedStarsCount] = useState<number>(0);
  const organicOnlineCountRef = useRef<number>(computeOrganicOnlineSantriCount());
  const [onlineCount, setOnlineCount] = useState<number>(() => organicOnlineCountRef.current);
  const [liveChatLogs, setLiveChatLogs] = useState<Array<{ sender: string; text: string; id: string }>>([
    { id: 'msg-0', sender: 'Ustadz AI', text: 'Selamat datang di Dunia Jelajah Cahaya! Jelajahi bioma Al-Qur\'an dan temukan bintang ilmu.' },
  ]);
  const [mySpeechBubble, setMySpeechBubble] = useState<string | null>(null);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [showSalamMenu, setShowSalamMenu] = useState(false);
  const [customChatText, setCustomChatText] = useState('');
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const audioMutedRef = useRef(isAudioMuted);
  audioMutedRef.current = isAudioMuted;
  const [activeIslandChallenge, setActiveIslandChallenge] = useState<{
    islandTitle: string;
    islandIcon: string;
    question: IslandChallengeQuestion;
  } | null>(null);
  const [challengeFeedback, setChallengeFeedback] = useState<'correct' | 'wrong' | null>(null);
  const challengeAnswerLockedRef = useRef(false);
  const [nearCarpet, setNearCarpet] = useState(false);
  const [isRidingCarpet, setIsRidingCarpet] = useState(false);
  const nearCarpetRef = useRef(false);
  const overlayOpenRef = useRef(false);
  overlayOpenRef.current = showControlsGuide || showSalamMenu || !!activeIslandChallenge;
  const isRidingCarpetRef = useRef(false);

  // Player state refs (to avoid recreation inside Three loop)
  const playerPosRef = useRef({ x: 0, y: 0, z: 5 });
  const playerRotRef = useRef(0);
  const playerVelRef = useRef({ x: 0, y: 0, z: 0 });
  const isGroundedRef = useRef(true);
  const keysPressedRef = useRef<{ [k: string]: boolean }>({});
  const joystickDirRef = useRef({ x: 0, y: 0, active: false });
  const cameraAngleRef = useRef({ yaw: 0, pitch: 0.35, distance: 9 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const peersMapRef = useRef<Map<string, PeerPlayer>>(new Map());
  const starsListRef = useRef<CollectibleStar[]>([]);
  const trampolinesRef = useRef<TrampolinePad[]>([]);
  const landmarkObjectsRef = useRef<Array<{ land: WorldLand; x: number; z: number; ringMesh: THREE.Mesh; titleSprite: THREE.Object3D }>>([]);

  // Toggle Fullscreen
  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const handleToggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement === container) await document.exitFullscreen();
      else if (container.requestFullscreen) await container.requestFullscreen();
    } catch {
      // A denied browser request must not leave a false fullscreen layout behind.
      setIsFullscreen(document.fullscreenElement === container);
    }
  };

  useEffect(() => {
    const handleAndroidBack = (event: Event) => {
      event.preventDefault();
      if (showControlsGuide) setShowControlsGuide(false);
      else if (showSalamMenu) setShowSalamMenu(false);
      else if (activeIslandChallenge) setActiveIslandChallenge(null);
      else onBackTo2DMap?.();
    };
    window.addEventListener('cahaya:android-back', handleAndroidBack);
    return () => window.removeEventListener('cahaya:android-back', handleAndroidBack);
  }, [showControlsGuide, showSalamMenu, activeIslandChallenge, onBackTo2DMap]);

  // Broadcast salam
  const handleSendSalam = (salamText: string) => {
    setMySpeechBubble(salamText);
    setTimeout(() => setMySpeechBubble(null), 5000);

    const logEntry = {
      id: `chat-${Date.now()}`,
      sender: child.name,
      text: salamText,
    };
    setLiveChatLogs((prev) => [logEntry, ...prev.slice(0, 5)]);

    // Broadcast channel for local real tabs
    try {
      const channel = new BroadcastChannel('cahaya_tahfidz_3d_world');
      channel.postMessage({
        type: 'SALAM',
        senderId: child.id,
        senderName: child.name,
        text: salamText,
      });
      channel.close();
    } catch {}

    // Also push to HTTP multiplayer presence
    fetch('/api/world3d/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: child.id,
        name: child.name,
        avatar: child.avatar,
        city: 'Online',
        x: playerPosRef.current.x,
        z: playerPosRef.current.z,
        rotY: playerRotRef.current,
        isJumping: !isGroundedRef.current,
        salam: salamText,
      }),
    }).catch(() => {});

    // Friendly simulated peer replies with organic variety and domestic/international identity
    setTimeout(() => {
      const randomPeer = GLOBAL_SANTRI_POOL[Math.floor(Math.random() * GLOBAL_SANTRI_POOL.length)];
      const replies = [
        'Wa’alaikumussalam! 🙏 Salam kenal yaa!',
        'Alhamdulillah berkah! Semangat terus ngafalnya ✨',
        'Ayo kita mabar kuis di Hutan Tajwid! 🌳',
        'Semangat murojaahnya shalih/ah! 📖',
        `Masya Allah semangat! Salam hangat dari ${randomPeer.city} 👋`,
        'Yuk kumpul bareng di dekat air mancur kubah tengah! ⭐',
        'Keren bgt, lanjut terus kumpulin bintang ilmu yaa! 🚀',
        'Ada yang lagi ngafal juz 30 juga ga nih? Hehe',
      ];
      const reply = replies[Math.floor(Math.random() * replies.length)];
      setLiveChatLogs((prev) => [
        { id: `reply-${Date.now()}`, sender: `${randomPeer.name} (${randomPeer.city})`, text: reply },
        ...prev.slice(0, 6),
      ]);
    }, 1800);

    setShowSalamMenu(false);
  };

  // Start island-specific challenge tailored to current land
  const handleOpenIslandChallenge = () => {
    challengeAnswerLockedRef.current = false;
    const landId = activeNearbyLand ? activeNearbyLand.id : 'central_plaza';
    const islandQuestions = ISLAND_SPECIFIC_CHALLENGES[landId] || ISLAND_SPECIFIC_CHALLENGES['central_plaza'];
    const randomQuestion = islandQuestions[Math.floor(Math.random() * islandQuestions.length)];

    setActiveIslandChallenge({
      islandTitle: activeNearbyLand ? activeNearbyLand.name : 'Plaza Kubah Cahaya',
      islandIcon: activeNearbyLand ? activeNearbyLand.icon : '🕌',
      question: randomQuestion,
    });
    setChallengeFeedback(null);
  };

  const handleAnswerChallenge = (index: number) => {
    if (!activeIslandChallenge || challengeAnswerLockedRef.current) return;
    challengeAnswerLockedRef.current = true;
    if (index === activeIslandChallenge.question.correctIndex) {
      setChallengeFeedback('correct');
      if (!isAudioMuted) SoundEffects.playCorrectSound();
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      try {
        CompanionService.recordActivity(child.id, 'game', 10, 2, `Kuis ${activeIslandChallenge.islandTitle}`);
        StorageService.recordPoints(child.id, 'GAME', 10, 2, `Kuis ${activeIslandChallenge.islandTitle}`);
      } catch (err) {
        console.warn('Point record notice:', err);
      }
      onRefreshCompanion?.();
      setTimeout(() => {
        setActiveIslandChallenge(null);
        setChallengeFeedback(null);
      }, 2500);
    } else {
      setChallengeFeedback('wrong');
      if (!isAudioMuted) SoundEffects.playWrongSound();
      setTimeout(() => { challengeAnswerLockedRef.current = false; setChallengeFeedback(null); }, 1500);
    }
  };

  // -------------------------------------------------------------
  // THREE.JS INITIALIZATION & ANIMATION ENGINE
  // -------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || rendererError) return;

    let isDisposed = false;
    let animFrameId: number;
    const mobileQuality = matchMedia('(pointer: coarse)').matches || innerWidth < 1024;
    const frameInterval = mobileQuality ? 1000 / 30 : 0;
    const isWorldVisible = () => {
      if (document.hidden) return false;
      const bounds = container.getBoundingClientRect();
      const scroller = container.closest('main')?.getBoundingClientRect();
      return !document.hidden && bounds.bottom > Math.max(0, scroller?.top ?? 0)
        && bounds.top < Math.min(innerHeight, scroller?.bottom ?? innerHeight)
        && bounds.right > 0 && bounds.left < innerWidth;
    };
    const releaseMovement = () => {
      keysPressedRef.current = {};
      joystickDirRef.current = { x: 0, y: 0, active: false };
    };

    // 1. Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#bae6fd');
    scene.fog = new THREE.FogExp2('#dbeafe', 0.0055);

    const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 450);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !mobileQuality,
        powerPreference: 'high-performance',
      });
    } catch {
      setRendererError('Perangkat ini belum dapat membuka grafis 3D. Kamu tetap bisa menjelajahi pulau melalui peta 2D.');
      return;
    }
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      releaseMovement();
      setRendererError('Grafis 3D terhenti. Kembali ke peta untuk melanjutkan belajar atau mencoba lagi.');
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    window.addEventListener('blur', releaseMovement);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(mobileQuality ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !mobileQuality;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // 2. Lighting (Golden Islamic Morning Sky)
    const sunLight = new THREE.DirectionalLight('#fffbeb', 1.4);
    sunLight.position.set(50, 90, 50);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 200;
    sunLight.shadow.camera.left = -70;
    sunLight.shadow.camera.right = 70;
    sunLight.shadow.camera.top = 70;
    sunLight.shadow.camera.bottom = -70;
    scene.add(sunLight);

    const ambientLight = new THREE.AmbientLight('#bae6fd', 0.75);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight('#f0f9ff', '#86efac', 0.45);
    scene.add(hemiLight);

    // 3. Floating Stylized Puffy Clouds (Cahaya aesthetic)
    const cloudsGroup = new THREE.Group();
    const cloudGeo = new THREE.DodecahedronGeometry(2.4);
    const cloudMat = new THREE.MeshLambertMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
    });
    const cloudsList: Array<{ group: THREE.Group; speed: number }> = [];

    for (let c = 0; c < 14; c++) {
      const cGroup = new THREE.Group();
      const puffCount = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < puffCount; p++) {
        const puff = new THREE.Mesh(cloudGeo, cloudMat);
        puff.position.set((p - puffCount / 2) * 2.2, Math.sin(p) * 0.8, (Math.random() - 0.5) * 1.5);
        puff.scale.set(1 + Math.random() * 0.4, 0.8 + Math.random() * 0.3, 1);
        cGroup.add(puff);
      }
      const cx = (Math.random() - 0.5) * 240;
      const cy = 35 + Math.random() * 25;
      const cz = (Math.random() - 0.5) * 240;
      cGroup.position.set(cx, cy, cz);
      cloudsGroup.add(cGroup);
      cloudsList.push({ group: cGroup, speed: 1.2 + Math.random() * 1.8 });
    }
    scene.add(cloudsGroup);

    // 4. Celestial Archipelago Ocean (Polyfork Stylized Low-Poly Paper-Cut Floating Diorama Ocean)
    const oceanGeo = new THREE.CylinderGeometry(78, 84, 3, 32);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: '#0891b2',
      roughness: 0.18,
      metalness: 0.12,
      flatShading: true,
      transparent: true,
      opacity: 0.90,
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -1.6;
    ocean.receiveShadow = true;
    scene.add(ocean);

    // Outer Cloud Sea Rim (Paper-Cut Clouds floating around archipelago perimeter)
    const cloudRimMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
    for (let cr = 0; cr < 24; cr++) {
      const cra = (cr / 24) * Math.PI * 2;
      const crDist = 72 + (cr % 3) * 3;
      const cloudPuff = new THREE.Mesh(new THREE.DodecahedronGeometry(5.5 + (cr % 4) * 1.5, 0), cloudRimMat);
      cloudPuff.position.set(Math.sin(cra) * crDist, -1.8 + (cr % 2) * 0.4, Math.cos(cra) * crDist);
      cloudPuff.scale.set(1.4, 0.65, 1.4);
      scene.add(cloudPuff);
    }

    // Island Earth base rock underside (Low-Poly Mountain Bedrock)
    const rockBaseGeo = new THREE.ConeGeometry(82, 28, 18);
    rockBaseGeo.rotateX(Math.PI);
    const rockBaseMat = new THREE.MeshLambertMaterial({ color: '#443322', flatShading: true });
    const rockBase = new THREE.Mesh(rockBaseGeo, rockBaseMat);
    rockBase.position.y = -18.5;
    scene.add(rockBase);

    // Floating Golden Stepping-Stone Pathways connecting Central Hub to 10 Biome Islands
    const stepStoneGeo = new THREE.CylinderGeometry(1.35, 1.45, 0.28, 10);
    const stepStoneMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.45,
      roughness: 0.3,
      flatShading: true,
    });
    for (let sp = 0; sp < 10; sp++) {
      const spAngle = (sp / 10) * Math.PI * 2;
      for (let sStep = 1; sStep <= 4; sStep++) {
        const stepDist = 18 + sStep * 5.8;
        const stepMesh = new THREE.Mesh(stepStoneGeo, stepStoneMat);
        stepMesh.position.set(
          Math.sin(spAngle) * stepDist + Math.sin(sStep * 1.5) * 0.4,
          0.14,
          Math.cos(spAngle) * stepDist + Math.cos(sStep * 1.5) * 0.4
        );
        stepMesh.receiveShadow = true;
        scene.add(stepMesh);
      }
    }

    // Central Grand Plaza (Polyfork Stylized Low-Poly Paper-Cut Diorama Plaza)
    const plazaBase = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 18.5, 0.2, 18),
      new THREE.MeshLambertMaterial({ color: '#f5ebd7', flatShading: true }) // Warm beige sandstone paper curb
    );
    plazaBase.position.y = 0.08;
    plazaBase.receiveShadow = true;
    scene.add(plazaBase);

    // Inner Muted Cream Paper Floor
    const plazaInner = new THREE.Mesh(
      new THREE.CylinderGeometry(17.2, 17.2, 0.22, 18),
      new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true }) // Muted cream paper
    );
    plazaInner.position.y = 0.09;
    plazaInner.receiveShadow = true;
    scene.add(plazaInner);

    const plazaStarCenter = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 11, 0.24, 8),
      new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true }) // Soft golden center octagram
    );
    plazaStarCenter.position.y = 0.10;
    plazaStarCenter.receiveShadow = true;
    scene.add(plazaStarCenter);

    // 8 Low-Poly Wooden Lantern Posts with Warm Soft Paper Lanterns (Polyfork Aesthetic)
    for (let lp = 0; lp < 8; lp++) {
      const la = (lp / 8) * Math.PI * 2;
      const lx = Math.sin(la) * 16.5;
      const lz = Math.cos(la) * 16.5;

      const postGroup = new THREE.Group();
      postGroup.position.set(lx, 0, lz);

      // Light wood timber post
      const postMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 2.7, 0.32),
        new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
      );
      postMesh.position.y = 1.35;
      postMesh.castShadow = true;
      postGroup.add(postMesh);

      // Wooden horizontal arm bracket
      const armBracket = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.15, 0.2),
        new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
      );
      armBracket.position.set(0.25, 2.5, 0);
      postGroup.add(armBracket);

      // Warm paper-cut lantern with soft golden glow
      const paperLantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36),
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 0.85,
          roughness: 0.6,
          flatShading: true,
        })
      );
      paperLantern.position.set(0.45, 2.2, 0);
      postGroup.add(paperLantern);

      scene.add(postGroup);
    }

    // 10 Radiating Timber Boardwalk Paths with Light Wood Curbs
    const timberCurbMat = new THREE.MeshLambertMaterial({ color: '#854d0e', flatShading: true });
    const woodPlankMat = new THREE.MeshLambertMaterial({ color: '#fed7aa', flatShading: true });
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const pathGeo = new THREE.PlaneGeometry(3.6, 42);
      pathGeo.rotateX(-Math.PI / 2);
      const pathMesh = new THREE.Mesh(pathGeo, woodPlankMat);
      pathMesh.position.set(Math.sin(angle) * 30, 0.09, Math.cos(angle) * 30);
      pathMesh.rotation.y = angle;
      pathMesh.receiveShadow = true;
      scene.add(pathMesh);

      // Wooden side curbs
      const curbLeft = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 42), timberCurbMat);
      curbLeft.position.set(Math.sin(angle) * 30 - Math.cos(angle) * 1.9, 0.1, Math.cos(angle) * 30 + Math.sin(angle) * 1.9);
      curbLeft.rotation.y = angle;
      scene.add(curbLeft);

      const curbRight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 42), timberCurbMat);
      curbRight.position.set(Math.sin(angle) * 30 + Math.cos(angle) * 1.9, 0.1, Math.cos(angle) * 30 - Math.sin(angle) * 1.9);
      curbRight.rotation.y = angle;
      scene.add(curbRight);
    }

    // Polyfork Diorama Feature: Scenic Meadow Pond, Wooden Footbridge, and River Stones (Sector 54 deg)
    const riverWaterMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.15,
      metalness: 0.05,
      flatShading: true,
      transparent: true,
      opacity: 0.88,
    });
    const riverGeo = new THREE.CylinderGeometry(3.0, 3.6, 0.12, 16);
    const riverBed = new THREE.Mesh(riverGeo, riverWaterMat);
    riverBed.scale.set(1.5, 1, 2.1);
    riverBed.position.set(18, 0.06, 13);
    riverBed.rotation.y = 0.55;
    scene.add(riverBed);

    // Wooden Bridge crossing the pond
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(18, 0.35, 13);
    bridgeGroup.rotation.y = 0.55 - Math.PI / 2;
    const bridgePlank = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 4.4), new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true }));
    bridgeGroup.add(bridgePlank);
    const railMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.8, 4.4), railMat);
    railL.position.set(-1.7, 0.45, 0);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.8, 4.4), railMat);
    railR.position.set(1.7, 0.45, 0);
    bridgeGroup.add(railL);
    bridgeGroup.add(railR);
    scene.add(bridgeGroup);

    // Low-Poly Grey River Stones scattered along banks
    const stoneMat = new THREE.MeshLambertMaterial({ color: '#94a3b8', flatShading: true });
    for (let st = 0; st < 14; st++) {
      const stoneMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (st % 3) * 0.14, 0), stoneMat);
      const sa = (st / 14) * Math.PI * 2;
      const sDist = 3.2 + (st % 3) * 0.4;
      stoneMesh.position.set(18 + Math.sin(sa) * sDist, 0.18, 13 + Math.cos(sa) * sDist * 1.5);
      stoneMesh.rotation.set(st * 0.4, st * 0.7, st * 0.2);
      scene.add(stoneMesh);
    }

    // Polyfork Diorama Feature: Cozy Study Campfire encircled by river stones on Hill 2
    const campfireGroup = new THREE.Group();
    campfireGroup.position.set(24.0, 1.0, -12.5);
    for (let cs = 0; cs < 8; cs++) {
      const csa = (cs / 8) * Math.PI * 2;
      const csMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), stoneMat);
      csMesh.position.set(Math.sin(csa) * 1.2, 0.15, Math.cos(csa) * 1.2);
      campfireGroup.add(csMesh);
    }
    const logMat = new THREE.MeshLambertMaterial({ color: '#451a03', flatShading: true });
    for (let cl = 0; cl < 3; cl++) {
      const logMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 5), logMat);
      logMesh.rotation.z = Math.PI / 2;
      logMesh.rotation.y = (cl / 3) * Math.PI;
      logMesh.position.y = 0.15;
      campfireGroup.add(logMesh);
    }
    const fireFlame = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.9,
        flatShading: true,
      })
    );
    fireFlame.position.y = 0.45;
    campfireGroup.add(fireFlame);
    scene.add(campfireGroup);

    // 5. Central Mosque Dome: Kubah Cahaya (Plaza Central Landmark)
    const centerGroup = new THREE.Group();
    // 8 Classical Marble Pillars
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      const pillarGeo = new THREE.CylinderGeometry(0.35, 0.4, 5, 12);
      const pillarMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(Math.sin(a) * 5.2, 2.5, Math.cos(a) * 5.2);
      pillar.castShadow = true;
      centerGroup.add(pillar);
    }
    // Dome Base
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.8, 0.9, 16),
      new THREE.MeshLambertMaterial({ color: '#0284c7' })
    );
    domeBase.position.y = 5.3;
    centerGroup.add(domeBase);

    // Golden Dome (Kubah Emas Agung)
    const domeGeo = new THREE.SphereGeometry(5.2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const domeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      metalness: 0.65,
      roughness: 0.2,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 5.75;
    centerGroup.add(dome);

    // Crescent Finial (Hilal Bulan Sabit Emas)
    const crescentGeo = new THREE.TorusGeometry(0.65, 0.14, 8, 16, Math.PI * 1.5);
    const crescent = new THREE.Mesh(
      crescentGeo,
      new THREE.MeshStandardMaterial({ color: '#fef08a', metalness: 0.85, roughness: 0.1 })
    );
    crescent.position.set(0, 11.2, 0);
    crescent.rotation.z = Math.PI * 0.25;
    centerGroup.add(crescent);

    // Central Zamzam Fountain Ring with animated water surface
    const fountainBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.4, 0.8, 16),
      new THREE.MeshLambertMaterial({ color: '#e0f2fe' })
    );
    fountainBase.position.y = 0.4;
    centerGroup.add(fountainBase);

    const zamzamWater = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 1.9, 0.85, 16),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        roughness: 0.08,
        transparent: true,
        opacity: 0.88,
      })
    );
    zamzamWater.position.y = 0.45;
    centerGroup.add(zamzamWater);

    // Zamzam Fountain Stepping Stones (Polyfork river stones across/encircling water)
    const zamzamStoneMat = new THREE.MeshLambertMaterial({ color: '#94a3b8', flatShading: true });
    for (let ss = 0; ss < 6; ss++) {
      const ssa = (ss / 6) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.24, 7), zamzamStoneMat);
      stone.position.set(Math.sin(ssa) * 1.65, 0.48, Math.cos(ssa) * 1.65);
      stone.receiveShadow = true;
      centerGroup.add(stone);
    }

    // Central Celestial Compass Rose & Golden Star Dial (Reference Image Centerpiece)
    const compassGroup = new THREE.Group();
    compassGroup.position.set(0, 0.46, 0);

    const compassDial = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.7, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.4, metalness: 0.5, flatShading: true })
    );
    compassGroup.add(compassDial);

    const compassRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.08, 6, 24),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#d97706', emissiveIntensity: 0.6 })
    );
    compassRing.rotation.x = Math.PI / 2;
    compassGroup.add(compassRing);

    // 8-Pointed Star Points
    for (let cp = 0; cp < 8; cp++) {
      const cpa = (cp / 8) * Math.PI * 2;
      const point = new THREE.Mesh(
        new THREE.ConeGeometry(0.25, cp % 2 === 0 ? 1.6 : 1.1, 4),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.7, flatShading: true })
      );
      point.position.set(Math.sin(cpa) * (cp % 2 === 0 ? 1.0 : 0.7), 0.06, Math.cos(cpa) * (cp % 2 === 0 ? 1.0 : 0.7));
      point.rotation.x = Math.PI / 2;
      point.rotation.z = -cpa;
      compassGroup.add(point);
    }

    const starCenter = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42),
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fef08a', emissiveIntensity: 0.9, flatShading: true })
    );
    starCenter.position.y = 0.35;
    compassGroup.add(starCenter);
    centerGroup.add(compassGroup);

    scene.add(centerGroup);

    // Floating Golden Noor Dust & Motes of Light across Archipelago (Reference Turnaround Aesthetic)
    const particleCount = 75;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    for (let p = 0; p < particleCount; p++) {
      const pAngle = Math.random() * Math.PI * 2;
      const pDist = 5 + Math.random() * 54;
      particlePositions[p * 3] = Math.sin(pAngle) * pDist;
      particlePositions[p * 3 + 1] = 1.0 + Math.random() * 5.2;
      particlePositions[p * 3 + 2] = Math.cos(pAngle) * pDist;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.32,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const noorParticles = new THREE.Points(particleGeo, particleMat);
    scene.add(noorParticles);

    // 6. Flying Magic Carpet (Permadani Terbang Cahaya) orbiting the plaza
    const carpetGroup = new THREE.Group();
    const carpetGeo = new THREE.BoxGeometry(2.4, 0.08, 3.8);
    const carpetMat = new THREE.MeshLambertMaterial({ color: '#dc2626' });
    const carpet = new THREE.Mesh(carpetGeo, carpetMat);
    carpetGroup.add(carpet);

    const fringeMat = new THREE.MeshLambertMaterial({ color: '#facc15' });
    const fringe1 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 0.2), fringeMat);
    fringe1.position.z = 1.9;
    const fringe2 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 0.2), fringeMat);
    fringe2.position.z = -1.9;
    carpetGroup.add(fringe1);
    carpetGroup.add(fringe2);

    const lanternMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.35),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#eab308',
        emissiveIntensity: 0.8,
      })
    );
    lanternMesh.position.y = 0.5;
    carpetGroup.add(lanternMesh);
    scene.add(carpetGroup);

    // 7. Handcrafted 3D Landmarks for All 10 Biomes (Strictly Matching WORLD_LANDS IDs)
    const landmarks: Array<{ land: WorldLand; x: number; z: number; ringMesh: THREE.Mesh; titleSprite: THREE.Object3D }> = [];
    WORLD_LANDS.forEach((land, idx) => {
      const angle = (idx / WORLD_LANDS.length) * Math.PI * 2;
      const dist = 46;
      const lx = Math.sin(angle) * dist;
      const lz = Math.cos(angle) * dist;

      const landGroup = new THREE.Group();
      landGroup.position.set(lx, 0, lz);

      // Distinct Themed Polygonal Island Plateau for each of the 10 Biomes (Polyfork Aesthetic)
      const biomeColors = [
        '#e2c697', // 0. Danau Tilawah: beach sand & lagoon
        '#65a30d', // 1. Bukit Ziadah: stepped alpine green
        '#4338ca', // 2. Lembah Murojaah: twilight indigo
        '#475569', // 3. Gua Gema: slate crystal stone
        '#d97706', // 4. Desa Iqra: warm bamboo clay
        '#15803d', // 5. Hutan Tajwid: deep pine woodland
        '#0284c7', // 6. Sungai Mushaf: sparkling azure shore
        '#10b981', // 7. Kebun Bahasa: blooming emerald meadow
        '#f8fafc', // 8. Perpustakaan Hikmah: classical white marble
        '#b45309', // 9. Tenda Kisah: desert sandstone summit
      ];

      const plateauBase = new THREE.Mesh(
        new THREE.CylinderGeometry(8.8, 9.6, 0.45, 8),
        new THREE.MeshLambertMaterial({ color: biomeColors[idx] || '#15803d', flatShading: true })
      );
      plateauBase.position.y = 0.22;
      plateauBase.receiveShadow = true;
      landGroup.add(plateauBase);

      const plateauCurb = new THREE.Mesh(
        new THREE.CylinderGeometry(9.2, 9.8, 0.25, 8),
        new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
      );
      plateauCurb.position.y = 0.12;
      plateauCurb.receiveShadow = true;
      landGroup.add(plateauCurb);

      // Glowing Portal Pad on Floor
      const portalGeo = new THREE.RingGeometry(2.5, 3.4, 24);
      portalGeo.rotateX(-Math.PI / 2);
      const portalMat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? '#08b9ef' : '#10b981',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
      });
      const portalRing = new THREE.Mesh(portalGeo, portalMat);
      portalRing.position.y = 0.46;
      landGroup.add(portalRing);

      // Inverted Faceted Bedrock Underside (Floating Island Diorama matching reference image)
      const bedrockGeo = new THREE.ConeGeometry(9.5, 4.4, 9);
      bedrockGeo.rotateX(Math.PI);
      const bedrockMat = new THREE.MeshLambertMaterial({ color: '#57534e', flatShading: true });
      const bedrock = new THREE.Mesh(bedrockGeo, bedrockMat);
      bedrock.position.y = -2.2;
      landGroup.add(bedrock);

      // Cascading Cliff Waterfall pouring off island cliff edge into the clouds
      const fallGeo = new THREE.BoxGeometry(1.8, 3.8, 0.22);
      const fallMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.85 });
      const waterfall = new THREE.Mesh(fallGeo, fallMat);
      waterfall.position.set(0, -1.8, 8.4);
      landGroup.add(waterfall);

      // Golden Stepping Stone Bridge Trail leading towards island entrance
      for (let sp = 1; sp <= 5; sp++) {
        const stepDist = 46 - sp * 1.7;
        const stepX = Math.sin(angle) * stepDist;
        const stepZ = Math.cos(angle) * stepDist;
        const stepDisc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.65, 0.12, 7),
          new THREE.MeshLambertMaterial({ color: '#fbbf24', flatShading: true })
        );
        stepDisc.position.set(stepX, 0.08, stepZ);
        scene.add(stepDisc);
      }

      // Distinctive 3D Models for Every Biome matching exact WORLD_LANDS IDs:
      if (land.id === 'iqra_village') {
        // 1. Desa Iqra: Rumah Panggung Kayu Tradisional + Monolit Alif-Ba-Ta Emas + Sumur Air & Kurma
        const houseGroup = new THREE.Group();
        houseGroup.position.set(-1.2, 0, -1.0);

        // 4 Timber foundation stilts
        const stiltMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [[-1.9, -1.7], [1.9, -1.7], [-1.9, 1.7], [1.9, 1.7]].forEach(([sx, sz]) => {
          const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 6), stiltMat);
          stilt.position.set(sx, 0.6, sz);
          houseGroup.add(stilt);
        });

        // Raised wooden deck veranda
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(4.8, 0.22, 4.4),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        deck.position.y = 1.25;
        houseGroup.add(deck);

        // House walls (warm timber brown)
        const walls = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 2.4, 3.2),
          new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true })
        );
        walls.position.set(0, 2.45, -0.4);
        houseGroup.add(walls);

        // Pitched thatched rumbia roof
        const roofGeo = new THREE.ConeGeometry(3.8, 2.2, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(
          roofGeo,
          new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true })
        );
        roof.position.set(0, 4.4, -0.4);
        houseGroup.add(roof);

        // Front entrance wooden ladder
        const ladderGroup = new THREE.Group();
        ladderGroup.position.set(0, 0, 1.8);
        for (let r = 0; r < 4; r++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.22), stiltMat);
          step.position.set(0, 0.3 * (r + 1), -0.25 * r);
          ladderGroup.add(step);
        }
        houseGroup.add(ladderGroup);

        // Hanging veranda lantern (warm amber glow)
        const lantern = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.8, flatShading: true })
        );
        lantern.position.set(1.4, 2.2, 1.2);
        houseGroup.add(lantern);

        landGroup.add(houseGroup);

        // 3 Floating Golden Arabic Calligraphy Monoliths (Alif, Ba, Ta)
        const letters = ['ا', 'ب', 'ت'];
        letters.forEach((char, li) => {
          const monoGroup = new THREE.Group();
          monoGroup.position.set(3.2, 0, -1.8 + li * 1.8);

          // Stone pedestal
          const ped = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 0.55, 0.5, 6),
            new THREE.MeshLambertMaterial({ color: '#64748b', flatShading: true })
          );
          ped.position.y = 0.25;
          monoGroup.add(ped);

          // Golden Calligraphy Tablet
          const tab = new THREE.Mesh(
            new THREE.BoxGeometry(0.25, 1.6, 0.7),
            new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.6, metalness: 0.3, flatShading: true })
          );
          tab.position.y = 1.4;
          monoGroup.add(tab);

          // Glowing Halo Ring above Golden Monolith (Reference Image)
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(0.5, 0.06, 6, 16),
            new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.85 })
          );
          halo.position.y = 2.4;
          halo.rotation.x = Math.PI / 2;
          monoGroup.add(halo);
          landGroup.add(monoGroup);
        });

        // Traditional Village Water Well with Timber Bucket
        const wellGroup = new THREE.Group();
        wellGroup.position.set(-2.6, 0, 2.4);
        const wellBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85, 0.95, 0.7, 8),
          new THREE.MeshLambertMaterial({ color: '#475569', flatShading: true })
        );
        wellBase.position.y = 0.35;
        wellGroup.add(wellBase);

        [-0.75, 0.75].forEach((wx) => {
          const wPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 5), stiltMat);
          wPost.position.set(wx, 1.0, 0);
          wellGroup.add(wPost);
        });
        const wBeam = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.1), stiltMat);
        wBeam.position.set(0, 1.7, 0);
        wellGroup.add(wBeam);

        const bucket = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.14, 0.26, 6),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        bucket.position.set(0, 1.05, 0);
        wellGroup.add(bucket);
        landGroup.add(wellGroup);

        // Coconut Palm Tree
        const palmGroup = new THREE.Group();
        palmGroup.position.set(3.4, 0, 2.2);
        const pTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 3.4, 6), stiltMat);
        pTrunk.position.set(0, 1.7, 0);
        pTrunk.rotation.z = -0.12;
        palmGroup.add(pTrunk);
        const pLeaves = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.6, 0),
          new THREE.MeshLambertMaterial({ color: '#15803d', flatShading: true })
        );
        pLeaves.position.set(-0.35, 3.4, 0);
        palmGroup.add(pLeaves);

        // Hanging Coconuts under Palm Fronds (Reference Image)
        const coconutMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [[-0.2, 3.1, 0.2], [-0.4, 3.1, -0.2], [-0.1, 3.0, 0]].forEach(([cx, cy, cz]) => {
          const coco = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), coconutMat);
          coco.position.set(cx, cy, cz);
          palmGroup.add(coco);
        });
        landGroup.add(palmGroup);

      } else if (land.id === 'tajwid_forest') {
        // 2. Hutan Tajwid: 4 Pohon Pinus Kertas Multi-Tier + Pos Ranger Kayu + 4 Kristal Hukum Tajwid
        // 4 Multi-Tier Polyfork Pines
        const pineConfigs = [
          { x: -2.8, z: -2.2, h: 5.8, s: 1.1 },
          { x: 3.0, z: -2.0, h: 5.2, s: 1.0 },
          { x: -3.2, z: 1.8, h: 4.6, s: 0.9 },
          { x: 3.2, z: 2.2, h: 5.0, s: 0.95 },
        ];
        pineConfigs.forEach((pc) => {
          const tGroup = new THREE.Group();
          tGroup.position.set(pc.x, 0, pc.z);
          const tTrunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22 * pc.s, 0.32 * pc.s, 2.6, 6),
            new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
          );
          tTrunk.position.y = 1.3;
          tGroup.add(tTrunk);

          const pineTiers = [
            { y: 2.4, r: 1.7 * pc.s, h: 1.5, c: '#14532d' },
            { y: 3.4, r: 1.4 * pc.s, h: 1.4, c: '#166534' },
            { y: 4.3, r: 1.0 * pc.s, h: 1.2, c: '#15803d' },
            { y: 5.1, r: 0.7 * pc.s, h: 1.0, c: '#22c55e' },
          ];
          pineTiers.forEach((tier) => {
            const cone = new THREE.Mesh(
              new THREE.ConeGeometry(tier.r, tier.h, 6),
              new THREE.MeshLambertMaterial({ color: tier.c, flatShading: true })
            );
            cone.position.y = tier.y;
            tGroup.add(cone);
          });
          landGroup.add(tGroup);
        });

        // Elevated Timber Ranger Observation Gazebo
        const rangerGazebo = new THREE.Group();
        rangerGazebo.position.set(0, 0, -1.8);
        const rStiltMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]].forEach(([rx, rz]) => {
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.2, 5), rStiltMat);
          st.position.set(rx, 1.1, rz);
          rangerGazebo.add(st);
        });
        const rDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 2.6), new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true }));
        rDeck.position.y = 2.2;
        rangerGazebo.add(rDeck);
        const rRoof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.4, 4), new THREE.MeshLambertMaterial({ color: '#166534', flatShading: true }));
        rRoof.position.y = 3.6;
        rRoof.rotation.y = Math.PI / 4;
        rangerGazebo.add(rRoof);
        landGroup.add(rangerGazebo);

        // 4 Floating Tajwid Law Crystals with magical plinths
        // Red: Iqlab, Green: Ikhfa, Gold: Idzhar, Cyan: Idgham
        const tajwidLaws = [
          { name: 'Iqlab', color: '#ef4444', x: -1.6, z: 0.8 },
          { name: 'Ikhfa', color: '#22c55e', x: 1.6, z: 0.8 },
          { name: 'Idzhar', color: '#fbbf24', x: -1.6, z: 2.6 },
          { name: 'Idgham', color: '#38bdf8', x: 1.6, z: 2.6 },
        ];
        tajwidLaws.forEach((law) => {
          const crystalGroup = new THREE.Group();
          crystalGroup.position.set(law.x, 0, law.z);

          // Plinth
          const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(0.35, 0.45, 0.4, 6),
            new THREE.MeshLambertMaterial({ color: '#475569', flatShading: true })
          );
          plinth.position.y = 0.2;
          crystalGroup.add(plinth);

          // Floating Diamond Octahedron
          const crys = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.38),
            new THREE.MeshStandardMaterial({
              color: law.color,
              emissive: law.color,
              emissiveIntensity: 0.75,
              metalness: 0.2,
              roughness: 0.2,
              flatShading: true,
            })
          );
          crys.position.y = 0.95;
          crystalGroup.add(crys);

          // Floating Glowing Halo Ring above Tajwid Crystal (Reference Image)
          const cHalo = new THREE.Mesh(
            new THREE.TorusGeometry(0.36, 0.045, 6, 16),
            new THREE.MeshStandardMaterial({ color: law.color, emissive: law.color, emissiveIntensity: 0.85 })
          );
          cHalo.position.y = 1.48;
          cHalo.rotation.x = Math.PI / 2;
          crystalGroup.add(cHalo);

          landGroup.add(crystalGroup);
        });

        // Forest Fire Pit with Low-Poly River Stones & Glowing Ember Core (Reference Image)
        const forestFire = new THREE.Group();
        forestFire.position.set(0, 0, 1.4);
        const fStoneMat = new THREE.MeshLambertMaterial({ color: '#57534e', flatShading: true });
        for (let fs = 0; fs < 8; fs++) {
          const fsa = (fs / 8) * Math.PI * 2;
          const fsm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), fStoneMat);
          fsm.position.set(Math.sin(fsa) * 0.8, 0.1, Math.cos(fsa) * 0.8);
          forestFire.add(fsm);
        }
        const emberCore = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.35),
          new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.9, flatShading: true })
        );
        emberCore.position.y = 0.25;
        forestFire.add(emberCore);
        landGroup.add(forestFire);

        // Wild Low-Poly Mushrooms & Campfire
        const mushMat = new THREE.MeshLambertMaterial({ color: '#ef4444', flatShading: true });
        const mushStemMat = new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true });
        [[-0.6, 2.0], [0.5, 2.4], [-2.0, 0.2]].forEach(([mx, mz]) => {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.2, 5), mushStemMat);
          stem.position.set(mx, 0.1, mz);
          const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), mushMat);
          cap.position.set(mx, 0.22, mz);
          landGroup.add(stem);
          landGroup.add(cap);
        });

      } else if (land.id === 'recitation_lake') {
        // 3. Danau Tilawah: Polyfork Campground & Lake (Sandy Shore + Cyan Water + Jetty + Rowboat + Qari Pavilion)
        const sandShore = new THREE.Mesh(
          new THREE.CylinderGeometry(6.6, 6.6, 0.16, 16),
          new THREE.MeshLambertMaterial({ color: '#fef3c7', flatShading: true })
        );
        sandShore.position.y = 0.08;
        landGroup.add(sandShore);

        const lake = new THREE.Mesh(
          new THREE.CylinderGeometry(5.6, 5.6, 0.24, 16),
          new THREE.MeshStandardMaterial({
            color: '#38bdf8',
            roughness: 0.15,
            transparent: true,
            opacity: 0.92,
            flatShading: true,
          })
        );
        lake.position.y = 0.14;
        landGroup.add(lake);

        // Timber boardwalk dock jetty with planks & support stilts
        const jettyGroup = new THREE.Group();
        jettyGroup.position.set(0, 0, 2.2);
        const jettyDeck = new THREE.Mesh(
          new THREE.BoxGeometry(1.8, 0.18, 4.2),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        jettyDeck.position.y = 0.28;
        jettyGroup.add(jettyDeck);

        const stiltMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [[-0.75, 1.6], [0.75, 1.6], [-0.75, -0.6], [0.75, -0.6]].forEach(([px, pz]) => {
          const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.6, 6), stiltMat);
          stilt.position.set(px, 0.12, pz);
          jettyGroup.add(stilt);
        });
        landGroup.add(jettyGroup);

        // Moored Low-Poly Wooden Rowboat with Twin Oars
        const boatGroup = new THREE.Group();
        boatGroup.position.set(2.2, 0.22, 2.4);
        boatGroup.rotation.y = 0.28;

        const boatHull = new THREE.Mesh(
          new THREE.BoxGeometry(1.3, 0.5, 2.6),
          new THREE.MeshLambertMaterial({ color: '#f59e0b', flatShading: true })
        );
        boatGroup.add(boatHull);

        const boatRim = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.12, 2.7),
          new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true })
        );
        boatRim.position.y = 0.26;
        boatGroup.add(boatRim);

        const boatBench = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.1, 0.5),
          new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
        );
        boatBench.position.y = 0.14;
        boatGroup.add(boatBench);

        const oarMat = new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true });
        const oar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 5), oarMat);
        oar1.position.set(-0.6, 0.35, 0.1);
        oar1.rotation.set(0.3, 0, 0.5);
        boatGroup.add(oar1);

        const oar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 5), oarMat);
        oar2.position.set(0.6, 0.35, -0.1);
        oar2.rotation.set(-0.3, 0, -0.5);
        boatGroup.add(oar2);
        landGroup.add(boatGroup);

        // Floating Water Lily Pads with Pink Lotus Blossoms
        const lilyMat = new THREE.MeshLambertMaterial({ color: '#22c55e', flatShading: true });
        const lotusMat = new THREE.MeshLambertMaterial({ color: '#ec4899', flatShading: true });
        [[-2.2, 1.2], [-1.5, 2.6], [-3.0, -0.4], [1.8, -1.8]].forEach(([lx, lz]) => {
          const lily = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 7), lilyMat);
          lily.position.set(lx, 0.26, lz);
          landGroup.add(lily);
          const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), lotusMat);
          lotus.position.set(lx, 0.32, lz);
          landGroup.add(lotus);
        });

        // Classical Royal Qari Pavilion with 6 Marble Pillars & Emerald Dome
        const gazeboGroup = new THREE.Group();
        gazeboGroup.position.set(0, 0, -1.4);
        const pillarMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
        for (let gp = 0; gp < 6; gp++) {
          const gpa = (gp / 6) * Math.PI * 2;
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.5, 6), pillarMat);
          pillar.position.set(Math.sin(gpa) * 1.8, 1.25, Math.cos(gpa) * 1.8);
          gazeboGroup.add(pillar);
        }
        const gazeboRoof = new THREE.Mesh(
          new THREE.ConeGeometry(2.5, 1.8, 6),
          new THREE.MeshLambertMaterial({ color: '#047857', flatShading: true })
        );
        gazeboRoof.position.y = 3.3;
        gazeboGroup.add(gazeboRoof);

        const goldFinial = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28),
          new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.6, flatShading: true })
        );
        goldFinial.position.y = 4.3;
        gazeboGroup.add(goldFinial);
        landGroup.add(gazeboGroup);

      } else if (land.id === 'memory_mountain') {
        // 4. Bukit Ziadah: 4-Tier Rock Terraces + Snowcaps + Observatory Deck + Telescope + Pennant Flags
        const terraceColors = ['#44403c', '#57534e', '#78716c', '#a8a29e'];
        for (let s = 0; s < 4; s++) {
          const stepW = 7.4 - s * 1.6;
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(stepW, 1.15, stepW),
            new THREE.MeshLambertMaterial({ color: terraceColors[s], flatShading: true })
          );
          step.position.y = 0.58 + s * 1.15;
          step.castShadow = true;
          landGroup.add(step);
        }

        // Crystalline snowcaps on upper levels
        const snowCap = new THREE.Mesh(
          new THREE.BoxGeometry(2.8, 0.35, 2.8),
          new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true })
        );
        snowCap.position.y = 4.8;
        landGroup.add(snowCap);

        // Summit Observatory Deck with Railing
        const summitDeck = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.16, 2.4),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        summitDeck.position.y = 5.05;
        landGroup.add(summitDeck);

        // Wooden Cliffside Ascent Stairs (Reference Image)
        const stairMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        for (let st = 0; st < 6; st++) {
          const stepMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.85, 0.14, 0.45),
            stairMat
          );
          stepMesh.position.set(2.2 - st * 0.32, 0.6 + st * 0.78, 1.6 + st * 0.18);
          stepMesh.rotation.y = 0.25;
          landGroup.add(stepMesh);
        }

        // Brass Telescope on Tripod
        const brassMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.5, roughness: 0.3, flatShading: true });
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.1, 6), brassMat);
        scope.position.set(0.4, 5.8, 0.3);
        scope.rotation.set(0.45, 0, 0.35);
        landGroup.add(scope);

        // Golden Ziadah Obelisk Beacon
        const obelisk = new THREE.Mesh(
          new THREE.ConeGeometry(0.55, 2.2, 4),
          new THREE.MeshStandardMaterial({
            color: '#fbbf24',
            emissive: '#f59e0b',
            emissiveIntensity: 0.65,
            flatShading: true,
          })
        );
        obelisk.position.set(-0.4, 6.2, -0.4);
        landGroup.add(obelisk);

        // Festive achievement pennant flags on wooden poles
        const poleMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        const flagColors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b'];
        [[-2.4, 2.2], [2.4, 2.2], [-2.4, -2.2], [2.4, -2.2]].forEach(([px, pz], pi) => {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5), poleMat);
          pole.position.set(px, 2.2, pz);
          const flag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.5, 0.8), new THREE.MeshLambertMaterial({ color: flagColors[pi % flagColors.length], flatShading: true }));
          flag.position.set(px, 3.5, pz + 0.4);
          landGroup.add(pole);
          landGroup.add(flag);
        });

      } else if (land.id === 'moon_valley') {
        // 5. Lembah Murojaah: Giant Pearl Crescent Moon + Golden Star + Crystal Pillars + Sajadah & Poufs
        const moonBase = new THREE.Mesh(
          new THREE.CylinderGeometry(6.4, 6.8, 0.4, 12),
          new THREE.MeshLambertMaterial({ color: '#1e1b4b', flatShading: true })
        );
        moonBase.position.y = 0.2;
        landGroup.add(moonBase);

        // Giant Glowing Pearl Crescent Moon Sculpture
        const crescentC = new THREE.Mesh(
          new THREE.TorusGeometry(2.3, 0.42, 8, 24, Math.PI * 1.35),
          new THREE.MeshStandardMaterial({
            color: '#e0e7ff',
            emissive: '#818cf8',
            emissiveIntensity: 0.65,
            roughness: 0.2,
            flatShading: true,
          })
        );
        crescentC.position.set(0, 3.2, -0.6);
        crescentC.rotation.z = Math.PI * 0.25;
        landGroup.add(crescentC);

        // Large 5-pointed Golden Star Sculpture
        const starSculpt = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.75),
          new THREE.MeshStandardMaterial({
            color: '#fbbf24',
            emissive: '#f59e0b',
            emissiveIntensity: 0.8,
            metalness: 0.4,
            flatShading: true,
          })
        );
        starSculpt.position.set(1.4, 3.6, 0.4);
        starSculpt.rotation.y = 0.4;
        landGroup.add(starSculpt);

        // 3 Glowing Sapphire & Amethyst Crystal Pillars
        const crysMat1 = new THREE.MeshStandardMaterial({ color: '#818cf8', emissive: '#4f46e5', emissiveIntensity: 0.6, flatShading: true });
        const crysMat2 = new THREE.MeshStandardMaterial({ color: '#c084fc', emissive: '#9333ea', emissiveIntensity: 0.6, flatShading: true });
        [[-2.4, -1.2, 2.2, crysMat1], [-2.8, 1.2, 1.6, crysMat2], [2.6, -1.4, 1.8, crysMat1]].forEach(([cx, cz, ch, cm]) => {
          const cp = new THREE.Mesh(new THREE.ConeGeometry(0.35, ch as number, 5), cm as THREE.Material);
          cp.position.set(cx as number, (ch as number) / 2 + 0.4, cz as number);
          landGroup.add(cp);
        });

        // Woven Persian Sajadah Prayer Rug & 2 Moroccan Pouf Cushions
        const rug = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.04, 3.6),
          new THREE.MeshLambertMaterial({ color: '#881337', flatShading: true })
        );
        rug.position.set(0, 0.42, 1.6);
        landGroup.add(rug);

        const rugBorder = new THREE.Mesh(
          new THREE.BoxGeometry(2.5, 0.03, 3.7),
          new THREE.MeshLambertMaterial({ color: '#fbbf24', flatShading: true })
        );
        rugBorder.position.set(0, 0.41, 1.6);
        landGroup.add(rugBorder);

        const poufMat = new THREE.MeshLambertMaterial({ color: '#0d9488', flatShading: true });
        const pouf1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.26, 8), poufMat);
        pouf1.position.set(-0.7, 0.55, 1.4);
        const pouf2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.26, 8), poufMat);
        pouf2.position.set(0.7, 0.55, 1.4);
        landGroup.add(pouf1);
        landGroup.add(pouf2);

        // Brass Night Lantern (Fanous)
        const fanous = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.9, flatShading: true })
        );
        fanous.position.set(0, 0.65, 0.4);
        landGroup.add(fanous);

        // Purple Flowering Wisteria Tree (Reference Image Signature Asset)
        const wisteriaGroup = new THREE.Group();
        wisteriaGroup.position.set(3.0, 0, -1.6);
        const wistTrunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.38, 3.4, 6),
          new THREE.MeshLambertMaterial({ color: '#3f3f46', flatShading: true })
        );
        wistTrunk.position.y = 1.7;
        wistTrunk.rotation.z = -0.16;
        wisteriaGroup.add(wistTrunk);

        const wisteriaBlooms = [
          { x: 0, y: 3.5, z: 0, r: 1.3, c: '#c084fc' },
          { x: -0.7, y: 3.2, z: 0.5, r: 0.95, c: '#a855f7' },
          { x: 0.7, y: 3.3, z: -0.4, r: 0.9, c: '#9333ea' },
          { x: 0.3, y: 2.7, z: 0.7, r: 0.75, c: '#e879f9' },
          { x: -0.5, y: 2.6, z: -0.5, r: 0.75, c: '#c084fc' },
          { x: -0.2, y: 2.3, z: 0.3, r: 0.65, c: '#d8b4fe' },
        ];
        wisteriaBlooms.forEach((wb) => {
          const bMesh = new THREE.Mesh(
            new THREE.DodecahedronGeometry(wb.r, 0),
            new THREE.MeshLambertMaterial({ color: wb.c, flatShading: true })
          );
          bMesh.position.set(wb.x, wb.y, wb.z);
          wisteriaGroup.add(bMesh);
        });
        landGroup.add(wisteriaGroup);

        // Twin Ornate Brass Lanterns Flanking the Sajadah
        [-1.6, 1.6].forEach((lx) => {
          const lGroup = new THREE.Group();
          lGroup.position.set(lx, 0, 1.6);
          const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 5), new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true }));
          lPole.position.y = 0.9;
          lGroup.add(lPole);
          const lLamp = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.22, 0),
            new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.85, flatShading: true })
          );
          lLamp.position.y = 1.8;
          lGroup.add(lLamp);
          landGroup.add(lGroup);
        });

      } else if (land.id === 'echo_cave') {
        // 6. Gua Gema: Cavern Rock Archway + Hanging Stalactites + 5 Acoustic Amethyst Crystals + Stone Reading Lectern
        const caveArchGroup = new THREE.Group();
        caveArchGroup.position.set(0, 0, -1.0);

        // Double massive rock arch
        const archMat = new THREE.MeshLambertMaterial({ color: '#334155', flatShading: true });
        const arch1 = new THREE.Mesh(new THREE.TorusGeometry(3.6, 1.5, 6, 14, Math.PI), archMat);
        arch1.position.set(0, 1.8, 0);
        arch1.rotation.z = Math.PI;
        caveArchGroup.add(arch1);

        const arch2 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 1.3, 6, 14, Math.PI), archMat);
        arch2.position.set(0, 1.8, -1.2);
        arch2.rotation.z = Math.PI;
        caveArchGroup.add(arch2);

        // Hanging stalactites
        const stalMat = new THREE.MeshLambertMaterial({ color: '#475569', flatShading: true });
        [[-1.6, 3.4, 0], [0, 3.8, -0.6], [1.6, 3.4, 0], [-0.8, 3.6, -0.4], [0.8, 3.6, -0.4]].forEach(([sx, sy, sz]) => {
          const stal = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.4, 5), stalMat);
          stal.position.set(sx, sy, sz);
          stal.rotation.x = Math.PI;
          caveArchGroup.add(stal);
        });
        landGroup.add(caveArchGroup);

        // 5 Glowing Amethyst Acoustic Crystals
        const amethystMat = new THREE.MeshStandardMaterial({
          color: '#a855f7',
          emissive: '#7e22ce',
          emissiveIntensity: 0.7,
          roughness: 0.2,
          flatShading: true,
        });
        [[-2.2, 0.8, 2.0], [2.2, 0.8, 2.0], [-1.8, 2.4, 1.6], [1.8, 2.4, 1.6], [0, 2.8, 1.8]].forEach(([cx, cz, ch]) => {
          const crys = new THREE.Mesh(new THREE.ConeGeometry(0.42, ch, 5), amethystMat);
          crys.position.set(cx, ch / 2 + 0.4, cz);
          landGroup.add(crys);
        });

        // Ancient Carved Stone Lectern with Open Scroll & Candle
        const stoneLectern = new THREE.Mesh(
          new THREE.CylinderGeometry(0.5, 0.65, 1.2, 6),
          new THREE.MeshLambertMaterial({ color: '#64748b', flatShading: true })
        );
        stoneLectern.position.set(0, 0.8, 0.6);
        landGroup.add(stoneLectern);

        const scroll = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.08, 0.6),
          new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
        );
        scroll.position.set(0, 1.44, 0.6);
        landGroup.add(scroll);

        const candle = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18),
          new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#ea580c', emissiveIntensity: 0.9, flatShading: true })
        );
        candle.position.set(0.3, 1.55, 0.5);
        landGroup.add(candle);

        // Crystalline Cave Reflection Pool with Cyan Water (Reference Image)
        const cavePool = new THREE.Mesh(
          new THREE.CylinderGeometry(2.4, 2.6, 0.18, 12),
          new THREE.MeshStandardMaterial({ color: '#818cf8', roughness: 0.15, transparent: true, opacity: 0.88, flatShading: true })
        );
        cavePool.position.set(0, 0.12, -0.6);
        landGroup.add(cavePool);

      } else if (land.id === 'quran_river') {
        // 7. Sungai Mushaf: Aliran Sungai Biru + Jembatan Kayu + GIANT 3D REHAL AL-QUR'AN DENGAN MUSHAF TERBUKA + Kincir Air
        // Azure river bed cutting across the island
        const stream = new THREE.Mesh(
          new THREE.BoxGeometry(8.6, 0.22, 3.6),
          new THREE.MeshStandardMaterial({
            color: '#38bdf8',
            roughness: 0.15,
            transparent: true,
            opacity: 0.92,
            flatShading: true,
          })
        );
        stream.position.set(0, 0.16, 0);
        landGroup.add(stream);

        // Arched timber footbridge
        const bridgeGroup = new THREE.Group();
        bridgeGroup.position.set(0, 0.4, 0);
        const bridgeDeck = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.18, 4.4),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        bridgeDeck.position.y = 0.5;
        bridgeGroup.add(bridgeDeck);

        const railMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [-1.15, 1.15].forEach((rx) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 4.4), railMat);
          rail.position.set(rx, 0.9, 0);
          bridgeGroup.add(rail);
        });
        landGroup.add(bridgeGroup);

        // CENTERPIECE: GIANT 3D REHAL AL-QUR'AN (Carved Wooden X-stand) WITH OPEN ILLUMINATED MUSHAF
        const rehalGroup = new THREE.Group();
        rehalGroup.position.set(0, 1.4, -2.4);

        // Wooden X-Stand Legs
        const xLeg1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 1.4), railMat);
        xLeg1.rotation.z = Math.PI / 4;
        const xLeg2 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 1.4), railMat);
        xLeg2.rotation.z = -Math.PI / 4;
        rehalGroup.add(xLeg1);
        rehalGroup.add(xLeg2);

        // Open Mushaf Quran Book Pages with Gold Borders
        const mushafBook = new THREE.Group();
        mushafBook.position.y = 0.75;

        // Left open page
        const leftPage = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.08, 1.4),
          new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.4, flatShading: true })
        );
        leftPage.position.x = -0.58;
        leftPage.rotation.z = 0.22;
        mushafBook.add(leftPage);

        // Right open page
        const rightPage = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.08, 1.4),
          new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.4, flatShading: true })
        );
        rightPage.position.x = 0.58;
        rightPage.rotation.z = -0.22;
        mushafBook.add(rightPage);

        // Quran Spine / Bookmark Ribbon in Royal Emerald
        const ribbon = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.1, 1.6),
          new THREE.MeshLambertMaterial({ color: '#047857', flatShading: true })
        );
        ribbon.position.y = 0.04;
        mushafBook.add(ribbon);

        // Golden Noor Radiant Aura above Mushaf
        const noorAura = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.35),
          new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 0.9, flatShading: true })
        );
        noorAura.position.y = 0.8;
        mushafBook.add(noorAura);

        rehalGroup.add(mushafBook);
        landGroup.add(rehalGroup);

        // Wooden Watermill Paddle Wheel
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(-3.2, 0.6, 0);
        const wheelAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6), railMat);
        wheelAxis.rotation.z = Math.PI / 2;
        wheelGroup.add(wheelAxis);
        for (let p = 0; p < 6; p++) {
          const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 0.35), railMat);
          paddle.rotation.x = (p / 6) * Math.PI;
          wheelGroup.add(paddle);
        }
        landGroup.add(wheelGroup);

        // Weeping Willow Tree with Cascading Foliage
        const willowGroup = new THREE.Group();
        willowGroup.position.set(3.2, 0, 1.8);
        const wTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.0, 6), railMat);
        wTrunk.position.y = 1.5;
        willowGroup.add(wTrunk);
        const wFoliage = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.6, 0),
          new THREE.MeshLambertMaterial({ color: '#15803d', flatShading: true })
        );
        wFoliage.position.y = 3.2;
        willowGroup.add(wFoliage);
        landGroup.add(willowGroup);

      } else if (land.id === 'word_garden') {
        // 8. Kebun Bahasa: 2 Pohon Kurma Rendah + Air Mancur Marmer Bertingkat + Petak Bunga & Pergola Kayu
        // Central Carved Marble Tiered Fountain
        const fountainGroup = new THREE.Group();
        fountainGroup.position.set(0, 0, 0);

        const fBase = new THREE.Mesh(
          new THREE.CylinderGeometry(1.8, 2.1, 0.5, 8),
          new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true })
        );
        fBase.position.y = 0.25;
        fountainGroup.add(fBase);

        const fWater = new THREE.Mesh(
          new THREE.CylinderGeometry(1.6, 1.6, 0.1, 8),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.1, flatShading: true })
        );
        fWater.position.y = 0.52;
        fountainGroup.add(fWater);

        const fPillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.45, 1.2, 6),
          new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true })
        );
        fPillar.position.y = 1.0;
        fountainGroup.add(fPillar);

        const fTopBasin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.9, 0.7, 0.35, 8),
          new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true })
        );
        fTopBasin.position.y = 1.6;
        fountainGroup.add(fTopBasin);

        // Active Water Jet Spray
        const waterJet = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28),
          new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#0284c7', emissiveIntensity: 0.6, flatShading: true })
        );
        waterJet.position.y = 2.05;
        fountainGroup.add(waterJet);
        landGroup.add(fountainGroup);

        // 2 Sculpted Date Palms with Golden Dates
        const trunkMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        const palmLeafMat = new THREE.MeshLambertMaterial({ color: '#15803d', flatShading: true });
        const dateFruitMat = new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true });
        [[-2.8, -2.0], [2.8, 2.0]].forEach(([px, pz]) => {
          const palm = new THREE.Group();
          palm.position.set(px, 0, pz);
          const trk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3.6, 6), trunkMat);
          trk.position.y = 1.8;
          trk.rotation.z = px < 0 ? -0.15 : 0.15;
          palm.add(trk);

          const lvs = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7, 0), palmLeafMat);
          lvs.position.set(px < 0 ? -0.4 : 0.4, 3.8, 0);
          palm.add(lvs);

          const fruit = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), dateFruitMat);
          fruit.position.set(px < 0 ? -0.3 : 0.3, 3.2, 0.2);
          palm.add(fruit);
          landGroup.add(palm);
        });

        // Geometric Flowerbeds with Vibrant Blossoms (Roses, Marigolds, Jasmine)
        const flowerCols = ['#f43f5e', '#fbbf24', '#ffffff', '#ec4899', '#a855f7'];
        for (let fb = 0; fb < 8; fb++) {
          const fa = (fb / 8) * Math.PI * 2;
          const fx = Math.sin(fa) * 3.4;
          const fz = Math.cos(fa) * 3.4;
          const bed = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.18, 0.9),
            new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
          );
          bed.position.set(fx, 0.35, fz);
          const flw = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.35, 0),
            new THREE.MeshLambertMaterial({ color: flowerCols[fb % flowerCols.length], flatShading: true })
          );
          flw.position.set(fx, 0.55, fz);
          landGroup.add(bed);
          landGroup.add(flw);
        }

        // 2 Curved Garden Benches in White Wood
        const benchMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
        [[-2.4, 1.8], [2.4, -1.8]].forEach(([bx, bz]) => {
          const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.6), benchMat);
          bench.position.set(bx, 0.45, bz);
          landGroup.add(bench);
        });

        // Wooden Garden Pergola Arch with Hanging Vines (Reference Image)
        const pergolaGroup = new THREE.Group();
        pergolaGroup.position.set(0, 0, 3.2);
        const pPostMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [-1.4, 1.4].forEach((px) => {
          const pPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), pPostMat);
          pPost.position.set(px, 1.3, 0);
          pergolaGroup.add(pPost);
        });
        const pBeam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.28), pPostMat);
        pBeam.position.set(0, 2.65, 0);
        pergolaGroup.add(pBeam);

        const vineMat = new THREE.MeshLambertMaterial({ color: '#16a34a', flatShading: true });
        for (let v = 0; v < 5; v++) {
          const vine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5 + (v % 3) * 0.2, 0.12), vineMat);
          vine.position.set(-1.2 + v * 0.6, 2.2, 0);
          pergolaGroup.add(vine);
        }
        landGroup.add(pergolaGroup);

      } else if (land.id === 'wisdom_library') {
        // 9. Perpustakaan Hikmah: Paviliun Marmer Putih Klasik + Kubah Zamrud Kertas + 2 Rak Buku Kayu Penuh Kitab + Meja Belajar
        const libBase = new THREE.Mesh(
          new THREE.BoxGeometry(6.6, 0.7, 5.6),
          new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
        );
        libBase.position.y = 0.35;
        landGroup.add(libBase);

        // 6 Fluted Classical Marble Pillars
        const cPillarMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
        [[-2.4, -2.0], [0, -2.0], [2.4, -2.0], [-2.4, 2.0], [0, 2.0], [2.4, 2.0]].forEach(([cx, cz]) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 8), cPillarMat);
          col.position.set(cx, 1.95, cz);
          landGroup.add(col);
        });

        // Emerald Paper Dome with Golden Crescent Finial
        const emDome = new THREE.Mesh(
          new THREE.ConeGeometry(2.6, 2.2, 8),
          new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.3, flatShading: true })
        );
        emDome.position.y = 4.4;
        landGroup.add(emDome);

        const libFinial = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32),
          new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.8, flatShading: true })
        );
        libFinial.position.y = 5.6;
        landGroup.add(libFinial);

        // 2 Wooden Curved Bookshelves Packed with Colorful Leather Book Tomes
        const shelfMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        const bookMats = [
          new THREE.MeshLambertMaterial({ color: '#b91c1c', flatShading: true }),
          new THREE.MeshLambertMaterial({ color: '#047857', flatShading: true }),
          new THREE.MeshLambertMaterial({ color: '#1d4ed8', flatShading: true }),
          new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true }),
        ];
        [-2.0, 2.0].forEach((sx) => {
          const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 2.4), shelfMat);
          shelf.position.set(sx, 1.8, 0);
          landGroup.add(shelf);

          // Add book spines
          for (let b = 0; b < 6; b++) {
            const bk = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, 0.28), bookMats[b % bookMats.length]);
            bk.position.set(sx < 0 ? sx + 0.15 : sx - 0.15, 1.2 + (b % 3) * 0.55, -0.7 + Math.floor(b / 3) * 0.7);
            landGroup.add(bk);
          }
        });

        // Persian Green & Gold Study Rug beneath Scholar Desk (Reference Image)
        const libRug = new THREE.Mesh(
          new THREE.BoxGeometry(2.8, 0.04, 2.2),
          new THREE.MeshLambertMaterial({ color: '#065f46', flatShading: true })
        );
        libRug.position.set(0, 0.72, 0);
        landGroup.add(libRug);

        const libRugBorder = new THREE.Mesh(
          new THREE.BoxGeometry(2.9, 0.03, 2.3),
          new THREE.MeshLambertMaterial({ color: '#fbbf24', flatShading: true })
        );
        libRugBorder.position.set(0, 0.71, 0);
        landGroup.add(libRugBorder);

        // Scholar Study Desk with Rolled Scrolls & Brass Lamp
        const desk = new THREE.Mesh(
          new THREE.BoxGeometry(1.8, 0.7, 1.0),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        desk.position.set(0, 1.05, 0);
        landGroup.add(desk);

        const scrollMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.6, 6),
          new THREE.MeshLambertMaterial({ color: '#fef3c7', flatShading: true })
        );
        scrollMesh.position.set(-0.35, 1.45, 0);
        scrollMesh.rotation.z = Math.PI / 2;
        landGroup.add(scrollMesh);

        const deskLamp = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18),
          new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.9, flatShading: true })
        );
        deskLamp.position.set(0.4, 1.55, 0);
        landGroup.add(deskLamp);

      } else if (land.id === 'story_camp') {
        // 10. Tenda Kisah: Tenda Kafilah Badui Bergaris + Api Unggun Kertas Batu + Dudukan Kayu Santri + Karpet & Pouf
        const tentGroup = new THREE.Group();
        tentGroup.position.set(0, 0, -1.2);

        // Striped Bedouin Caravan Tent (A-frame in cream and warm crimson)
        const tentGeo = new THREE.ConeGeometry(3.6, 3.4, 4);
        tentGeo.rotateY(Math.PI / 4);
        const tent = new THREE.Mesh(
          tentGeo,
          new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
        );
        tent.position.y = 1.7;
        tentGroup.add(tent);

        // Crimson stripe trim
        const stripe = new THREE.Mesh(
          new THREE.ConeGeometry(3.65, 0.5, 4),
          new THREE.MeshLambertMaterial({ color: '#991b1b', flatShading: true })
        );
        stripe.position.y = 1.2;
        stripe.rotateY(Math.PI / 4);
        tentGroup.add(stripe);

        // Front canopy awning
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.08, 1.8),
          new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true })
        );
        awning.position.set(0, 2.1, 1.8);
        awning.rotation.x = 0.2;
        tentGroup.add(awning);

        // 2 Awning poles
        const poleMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [-1.2, 1.2].forEach((ax) => {
          const ap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 5), poleMat);
          ap.position.set(ax, 1.0, 2.6);
          tentGroup.add(ap);
        });
        landGroup.add(tentGroup);

        // Storyteller Campfire Encircled by 10 River Stones
        const fireStones = new THREE.Group();
        fireStones.position.set(0, 0, 2.0);
        const stoneMat = new THREE.MeshLambertMaterial({ color: '#64748b', flatShading: true });
        for (let st = 0; st < 10; st++) {
          const sta = (st / 10) * Math.PI * 2;
          const sMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
          sMesh.position.set(Math.sin(sta) * 1.2, 0.14, Math.cos(sta) * 1.2);
          fireStones.add(sMesh);
        }

        const fire = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.6),
          new THREE.MeshStandardMaterial({
            color: '#f97316',
            emissive: '#ea580c',
            emissiveIntensity: 0.95,
            flatShading: true,
          })
        );
        fire.position.y = 0.45;
        fireStones.add(fire);
        landGroup.add(fireStones);

        // Semicircle Split-Log Benches for Santri Gathering
        const logMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [[-2.2, 1.8, 0.6], [2.2, 1.8, -0.6], [0, 3.4, 0]].forEach(([lx, lz, lr]) => {
          const logBench = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.8, 6), logMat);
          logBench.position.set(lx, 0.25, lz);
          logBench.rotation.z = Math.PI / 2;
          logBench.rotation.y = lr;
          landGroup.add(logBench);
        });

        // Moroccan Pattern Pouf Cushions & Caravan Crates
        const poufMat = new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true });
        [-1.2, 1.2].forEach((px) => {
          const pf = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.24, 7), poufMat);
          pf.position.set(px, 0.25, 2.8);
          landGroup.add(pf);
        });

        const crate = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.7, 0.8),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        crate.position.set(2.4, 0.35, -0.4);
        landGroup.add(crate);

        // Wooden Treasure Chest with Golden Trim & Water Urn (Reference Image Signature Asset)
        const chestGroup = new THREE.Group();
        chestGroup.position.set(-2.2, 0, -1.0);
        chestGroup.rotation.y = 0.4;

        const chestBase = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.6, 0.8),
          new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
        );
        chestBase.position.y = 0.3;
        chestGroup.add(chestBase);

        const chestLid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.4, 0.4, 1.2, 8, 1, false, 0, Math.PI),
          new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true })
        );
        chestLid.position.y = 0.6;
        chestLid.rotation.z = Math.PI / 2;
        chestGroup.add(chestLid);

        const chestGold = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.22, 0.08),
          new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.6, metalness: 0.6, flatShading: true })
        );
        chestGold.position.set(0, 0.45, 0.42);
        chestGroup.add(chestGold);

        const urn = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.3, 0.7, 6),
          new THREE.MeshLambertMaterial({ color: '#c2410c', flatShading: true })
        );
        urn.position.set(0.9, 0.35, 0);
        chestGroup.add(urn);
        landGroup.add(chestGroup);

        // Desert Banner Spear with Fluttering Green Flag
        const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.4, 5), poleMat);
        spear.position.set(-2.6, 1.7, -0.4);
        const bFlag = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.6, 0.9), new THREE.MeshLambertMaterial({ color: '#047857', flatShading: true }));
        bFlag.position.set(-2.6, 2.9, 0);
        landGroup.add(spear);
        landGroup.add(bFlag);
      }

      // Polyfork Rustic Wooden Signpost planted at Biome Entrance (Eye-level y=1.65 - Zero HUD Overlap)
      const entranceR = 36.5;
      const postX = Math.sin(angle) * entranceR + Math.cos(angle) * 2.2;
      const postZ = Math.cos(angle) * entranceR - Math.sin(angle) * 2.2;
      const postElevation = getTerrainElevation(postX, postZ);

      const signpostGroup = new THREE.Group();
      signpostGroup.scale.setScalar(mobileQuality ? 0.76 : 0.9);
      signpostGroup.position.set(postX, postElevation, postZ);
      signpostGroup.rotation.y = angle + Math.PI; // Face the incoming santri walking along the boardwalk

      // 2 Timber vertical posts in light wood
      const signPostMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
      [-1.15, 1.15].forEach((sx) => {
        const pMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 0.18), signPostMat);
        pMesh.position.set(sx, 1.15, 0);
        pMesh.castShadow = true;
        signpostGroup.add(pMesh);
      });

      // Timber horizontal cross-beam
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 0.18), signPostMat);
      crossBeam.position.set(0, 2.15, 0);
      signpostGroup.add(crossBeam);

      // High-resolution storybook parchment sign canvas
      const boardCanvas = document.createElement('canvas');
      boardCanvas.width = 320;
      boardCanvas.height = 160;
      const bCtx = boardCanvas.getContext('2d');
      if (bCtx) {
        bCtx.fillStyle = '#fef3c7'; // warm parchment paper
        bCtx.roundRect(8, 8, 304, 144, 16);
        bCtx.fill();
        bCtx.strokeStyle = '#78350f';
        bCtx.lineWidth = 5;
        bCtx.roundRect(8, 8, 304, 144, 16);
        bCtx.stroke();

        // Biome Icon & Title
        bCtx.fillStyle = '#451a03';
        bCtx.font = 'bold 24px sans-serif';
        bCtx.textAlign = 'center';
        const boardTitle = `${land.icon} ${land.name.split(' (')[0]}`;
        let boardTitleSize = 24;
        while (bCtx.measureText(boardTitle).width > 276 && boardTitleSize > 16) {
          bCtx.font = `bold ${--boardTitleSize}px sans-serif`;
        }
        bCtx.fillText(boardTitle, 160, 56, 276);

        // Arabic Name
        bCtx.fillStyle = '#047857';
        bCtx.font = 'bold 20px sans-serif';
        bCtx.fillText(land.arabicName || 'بِسْمِ اللَّهِ', 160, 96, 276);

        // 3 Golden Rating Stars
        bCtx.fillStyle = '#d97706';
        bCtx.font = '16px sans-serif';
        bCtx.fillText('★ ★ ★', 160, 130);
      }
      const boardTex = new THREE.CanvasTexture(boardCanvas);

      // Solid 3D timber sign board with texture firmly mapped to front face (Never floats off or detaches)
      const signFrontMat = new THREE.MeshLambertMaterial({ map: boardTex, flatShading: true });
      const signWoodMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
      const boardMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 1.25, 0.14),
        [
          signWoodMat, // right
          signWoodMat, // left
          signWoodMat, // top
          signWoodMat, // bottom
          signFrontMat, // front
          signWoodMat, // back
        ]
      );
      boardMesh.position.set(0, 1.45, 0);
      boardMesh.castShadow = true;
      signpostGroup.add(boardMesh);

      // Warm paper-cut lantern hanging from right bracket
      const lanternArm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.1), signPostMat);
      lanternArm.position.set(1.35, 2.15, 0);
      signpostGroup.add(lanternArm);

      const postLantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.26),
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 0.85,
          flatShading: true,
        })
      );
      postLantern.position.set(1.55, 1.9, 0);
      signpostGroup.add(postLantern);

      scene.add(signpostGroup);

      scene.add(landGroup);
      landmarks.push({ land, x: lx, z: lz, ringMesh: portalRing, titleSprite: boardMesh });
    });
    landmarkObjectsRef.current = landmarks;

    // 8. Trampoline Bounce Pads (Bintang Pelontar di Padang Rumput Bebas Hambatan - 100% De-Cluttered)
    const trampolines: TrampolinePad[] = [];
    const trampPositions = [
      { x: 22.0, z: 0.0 },     // Sector 90 deg (East meadow clearing)
      { x: 13.5, z: -18.5 },   // Sector 126 deg (South-East clearing south of campground)
      { x: -18.5, z: -13.5 },  // Sector 234 deg (South-West clearing)
      { x: -22.0, z: 0.0 },    // Sector 270 deg (West clearing)
    ];
    trampPositions.forEach((tp) => {
      const padGeo = new THREE.CylinderGeometry(1.6, 1.8, 0.35, 16);
      const padMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.4,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      const padElevation = getTerrainElevation(tp.x, tp.z);
      pad.position.set(tp.x, padElevation + 0.12, tp.z);
      scene.add(pad);
      trampolines.push({ x: tp.x, z: tp.z, mesh: pad, squashScale: 1.0 });
    });
    trampolinesRef.current = trampolines;

    // 9. Curated Collectible Knowledge Stars (13 Bintang Ilmu Al-Qur'an 3D)
    const stars: CollectibleStar[] = [];
    const starGeo = new THREE.OctahedronGeometry(0.55, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#eab308',
      emissiveIntensity: 0.5,
      metalness: 0.8,
      roughness: 0.2,
    });

    // 10 stars at the 10 Biome platforms + 3 stars at scenic discovery spots
    const starCoordinates: Array<{ x: number; z: number; y: number }> = [
      // 10 Biomes
      ...landmarks.map((lm) => ({ x: lm.x, z: lm.z, y: 1.4 })),
      // 3 Scenic spots: Whispering Terraces, Cabin Porch, Watchtower Deck
      { x: 8.65, z: 26.63, y: 2.3 },
      { x: 22.65, z: -14.2, y: 1.8 },
      { x: -22.65, z: 16.46, y: 6.8 },
    ];

    starCoordinates.forEach((coord, sIdx) => {
      const starMesh = new THREE.Mesh(starGeo, starMat);
      starMesh.position.set(coord.x, coord.y, coord.z);
      starMesh.castShadow = true;
      scene.add(starMesh);
      stars.push({ id: sIdx, x: coord.x, z: coord.z, mesh: starMesh, collected: false });
    });
    starsListRef.current = stars;

    // Helper functions for dynamic Polyfork Low-Poly Paper-Cut textures
    const createPaperKokoTexture = (isFemale: boolean, baseColor: string = '#fffbeb'): THREE.CanvasTexture => {
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      if (ctx) {
        // Soft matte paper background
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, 256, 256);

        // Subtle paper-cut fold crease lines (soft storybook realism)
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.12)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(32, 0);
        ctx.lineTo(84, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(224, 0);
        ctx.lineTo(172, 256);
        ctx.stroke();

        // Elegant Mandarin Collar in soft sage or warm emerald
        ctx.fillStyle = isFemale ? '#0d9488' : '#065f46';
        ctx.fillRect(80, 0, 96, 24);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(80, 22, 96, 4);

        // Center button placket with refined gold geometric embroidery fold
        ctx.fillStyle = isFemale ? '#14b8a6' : '#059669';
        ctx.fillRect(116, 26, 24, 180);

        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(116, 26, 24, 180);

        // 3 refined pearl/wooden button beads
        for (let i = 0; i < 3; i++) {
          const by = 60 + i * 45;
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.arc(128, by, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        // Pocket with delicate Quran bookmark ribbon
        ctx.fillStyle = isFemale ? '#0f766e' : '#047857';
        ctx.fillRect(36, 85, 46, 52);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.strokeRect(36, 85, 46, 52);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('📖', 59, 118);

        // Refined hem border
        ctx.fillStyle = isFemale ? '#0d9488' : '#047857';
        ctx.fillRect(0, 238, 256, 18);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(0, 234, 256, 4);
      }
      const tex = new THREE.CanvasTexture(cvs);
      tex.needsUpdate = true;
      return tex;
    };

    const createPaperSarungTexture = (isFemale: boolean, baseColor: string = '#0f766e'): THREE.CanvasTexture => {
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      if (ctx) {
        // Base muted Islamic educational tone
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, 256, 256);

        // Clean geometric paper-cut tartan folds
        ctx.lineWidth = 2;
        for (let y = 24; y < 256; y += 40) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(256, y);
          ctx.stroke();
        }

        for (let x = 24; x < 256; x += 40) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 256);
          ctx.stroke();
        }

        // Elegant bottom paper-cut hem (tumpal geometry)
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(0, 222, 256, 34);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(0, 218, 256, 4);

        ctx.fillStyle = '#fef08a';
        for (let x = 0; x < 256; x += 24) {
          ctx.beginPath();
          ctx.moveTo(x, 256);
          ctx.lineTo(x + 12, 228);
          ctx.lineTo(x + 24, 256);
          ctx.fill();
        }
      }
      const tex = new THREE.CanvasTexture(cvs);
      tex.needsUpdate = true;
      return tex;
    };

    // Soft warm peach skin tone for Roblox PolyPaper Faceless Santri (Reference Turnaround)
    const createFacelessSkinTexture = (skinColor: string = '#fcd5b5'): THREE.CanvasTexture => {
      const cvs = document.createElement('canvas');
      cvs.width = 128;
      cvs.height = 128;
      const ctx = cvs.getContext('2d');
      if (ctx) {
        ctx.fillStyle = skinColor;
        ctx.fillRect(0, 0, 128, 128);
      }
      const tex = new THREE.CanvasTexture(cvs);
      tex.needsUpdate = true;
      return tex;
    };

    // 10. Polyfork Low-Poly Paper-Cut Pine Trees & Deciduous Trees (Matching polyfork.dev style)
    const treesList: THREE.Group[] = [];
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
    const pineMat1 = new THREE.MeshLambertMaterial({ color: '#166534', flatShading: true });
    const pineMat2 = new THREE.MeshLambertMaterial({ color: '#15803d', flatShading: true });
    const pineMat3 = new THREE.MeshLambertMaterial({ color: '#22c55e', flatShading: true });
    const roundTreeMat1 = new THREE.MeshLambertMaterial({ color: '#2d6a4f', flatShading: true });
    const roundTreeMat2 = new THREE.MeshLambertMaterial({ color: '#eab308', flatShading: true });

    for (let tr = 0; tr < 60; tr++) {
      const dist = 18 + Math.random() * 45;
      const ang = Math.random() * Math.PI * 2;
      const tx = Math.sin(ang) * dist;
      const tz = Math.cos(ang) * dist;

      // 1. Guaranteed Path Corridor Clearance: Never spawn on or within 4.2m of any radial path
      const nearPath = Array.from({ length: 10 }).some((_, i) => {
        const pAng = (i / 10) * Math.PI * 2;
        let dAng = Math.abs(ang - pAng);
        if (dAng > Math.PI) dAng = 2 * Math.PI - dAng;
        return dist * Math.sin(dAng) < 4.2;
      });
      if (nearPath) continue;

      // 2. Clear Landmark Entrance Perimeter
      const nearLandmark = landmarks.some((l) => Math.hypot(l.x - tx, l.z - tz) < 9.5);
      if (nearLandmark || dist < 17) continue;

      // 3. Keep Scenic Knolls & Pond clear
      const nearHill1 = Math.hypot(tx - 8.65, tz - 26.63) < 6.8;
      const nearHill2 = Math.hypot(tx - 22.65, tz - (-16.46)) < 6.8;
      const nearHill3 = Math.hypot(tx - (-22.65), tz - 16.46) < 7.2;
      const nearPond = Math.hypot(tx - 18, tz - 13) < 5.5;
      if (nearHill1 || nearHill2 || nearHill3 || nearPond) continue;

      const treeElevation = getTerrainElevation(tx, tz);
      const tree = new THREE.Group();
      tree.position.set(tx, treeElevation, tz);

      if (tr % 3 === 0) {
        // Polyfork Deciduous Paper Tree (Faceted Dodecahedron on Slender Wood Trunk)
        const dTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.4, 5), trunkMat);
        dTrunk.position.y = 1.2;
        dTrunk.castShadow = true;
        tree.add(dTrunk);

        const dCrown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.5, 0),
          tr % 6 === 0 ? roundTreeMat2 : roundTreeMat1
        );
        dCrown.position.y = 3.2;
        dCrown.castShadow = true;
        tree.add(dCrown);
      } else {
        // Polyfork Faceted Pine Tree (3-Tier Layered Cones matching Polyfork Campground reference!)
        const pTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.8, 5), trunkMat);
        pTrunk.position.y = 0.9;
        pTrunk.castShadow = true;
        tree.add(pTrunk);

        // Tier 1: Base Canopy
        const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.8, 6), pineMat1);
        cone1.position.y = 2.2;
        cone1.castShadow = true;
        tree.add(cone1);

        // Tier 2: Mid Canopy
        const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.6, 6), pineMat2);
        cone2.position.y = 3.3;
        cone2.castShadow = true;
        tree.add(cone2);

        // Tier 3: Top Crown
        const cone3 = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.4, 6), pineMat3);
        cone3.position.y = 4.3;
        cone3.castShadow = true;
        tree.add(cone3);
      }

      scene.add(tree);
      treesList.push(tree);
    }

    // 40 Polyfork Low-Poly Flower Meadow Patches (Guaranteed Path Clearance)
    const flowerColors = ['#f43f5e', '#fbbf24', '#38bdf8', '#a855f7', '#ec4899'];
    for (let fl = 0; fl < 40; fl++) {
      const fDist = 14 + Math.random() * 48;
      const fAng = Math.random() * Math.PI * 2;
      const fx = Math.sin(fAng) * fDist;
      const fz = Math.cos(fAng) * fDist;

      // Path corridor clearance for flowers
      const nearPath = Array.from({ length: 10 }).some((_, i) => {
        const pAng = (i / 10) * Math.PI * 2;
        let dAng = Math.abs(fAng - pAng);
        if (dAng > Math.PI) dAng = 2 * Math.PI - dAng;
        return fDist * Math.sin(dAng) < 3.2;
      });
      if (nearPath) continue;

      const nearLandmark = landmarks.some((l) => Math.hypot(l.x - fx, l.z - fz) < 8.5);
      if (nearLandmark || fDist < 16) continue;

      const flowerElevation = getTerrainElevation(fx, fz);
      const flowerCluster = new THREE.Group();
      flowerCluster.position.set(fx, flowerElevation, fz);

      const fMat = new THREE.MeshLambertMaterial({
        color: flowerColors[fl % flowerColors.length],
        flatShading: true,
      });
      for (let p = 0; p < 3; p++) {
        const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), fMat);
        blossom.position.set((p - 1) * 0.38, 0.18, (Math.random() - 0.5) * 0.35);
        flowerCluster.add(blossom);
      }
      scene.add(flowerCluster);
    }

    // 11. DYNAMIC ROBLOX POLYPAPER STYLE SANTRI (Faceless Muslim Kids Character - Reference Turnaround)
    const santriSkinMat = new THREE.MeshLambertMaterial({ color: '#fcd5b5', flatShading: true });
    const santriWhiteMat = new THREE.MeshLambertMaterial({ color: '#fafaf9', flatShading: true });
    const santriPeciWhiteMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
    const santriPeciBrimMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0', flatShading: true });
    const santriHairMat = new THREE.MeshLambertMaterial({ color: '#262626', flatShading: true });
    const santriTrouserMat = new THREE.MeshLambertMaterial({ color: '#a8a29e', flatShading: true });
    const santriShoeWhiteMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
    const santriShoeSoleMat = new THREE.MeshLambertMaterial({ color: '#cbd5e1', flatShading: true });
    const santriHijabTaupeMat = new THREE.MeshLambertMaterial({ color: '#b8a99a', flatShading: true });
    const santriHijabShadowMat = new THREE.MeshLambertMaterial({ color: '#a89f91', flatShading: true });
    const santriRibbonWhiteMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
    const santriHemTaupeMat = new THREE.MeshLambertMaterial({ color: '#b8a99a', flatShading: true });

    interface SantriAssembledModel {
      charGroup: THREE.Group;
      head: THREE.Mesh;
      torso: THREE.Mesh;
      leftArmPivot: THREE.Group;
      rightArmPivot: THREE.Group;
      leftLegPivot: THREE.Group;
      rightLegPivot: THREE.Group;
    }

    const assembleRobloxPolyPaperSantri = (isFemale: boolean): SantriAssembledModel => {
      const charGroup = new THREE.Group();
      let torso: THREE.Mesh;

      // 1. Faceless Head (Soft Peach Skin - 100% Faceless, Clean, Simple, Aesthetic)
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.82, 0.80),
        santriSkinMat
      );
      head.position.y = 2.45;
      head.castShadow = true;
      charGroup.add(head);

      if (isFemale) {
        // GIRL MUSLIM CHARACTER (Reference Turnaround)
        // 2a. Hijab Syar'i (Warm Taupe / Soft Mocha)
        const hijabCrown = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.92), santriHijabTaupeMat);
        hijabCrown.position.set(0, 2.88, 0);
        hijabCrown.castShadow = true;
        charGroup.add(hijabCrown);

        [-0.44, 0.44].forEach((sx) => {
          const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.76), santriHijabTaupeMat);
          cheek.position.set(sx, 2.45, -0.04);
          cheek.castShadow = true;
          charGroup.add(cheek);
        });

        // Front Draped Chest Folds
        const frontFolds = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 0.26), santriHijabTaupeMat);
        frontFolds.position.set(0, 1.94, 0.26);
        frontFolds.castShadow = true;
        charGroup.add(frontFolds);

        // Cascading Back Khimar Drape (V-curve contour on back)
        const backDrape = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.15, 0.26), santriHijabShadowMat);
        backDrape.position.set(0, 2.15, -0.36);
        backDrape.castShadow = true;
        charGroup.add(backDrape);

        // Signature White Ribbon Bow on Side of Hijab (Reference Image Detail)
        const ribbonGroup = new THREE.Group();
        ribbonGroup.position.set(0.48, 2.68, -0.10);
        ribbonGroup.rotation.y = Math.PI / 2;

        const knot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.06, 0), santriRibbonWhiteMat);
        ribbonGroup.add(knot);

        [-0.10, 0.10].forEach((lx) => {
          const loop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.04), santriRibbonWhiteMat);
          loop.position.set(lx, 0.04, 0);
          loop.rotation.z = lx < 0 ? 0.3 : -0.3;
          ribbonGroup.add(loop);
        });

        [-0.05, 0.05].forEach((tx) => {
          const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.03), santriRibbonWhiteMat);
          tail.position.set(tx, -0.10, 0);
          tail.rotation.z = tx < 0 ? 0.2 : -0.2;
          ribbonGroup.add(tail);
        });
        charGroup.add(ribbonGroup);

        // 3a. Flared Gamis Skirt with Taupe Hem Stripe (Reference Image Detail 2)
        torso = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.18, 0.58), santriWhiteMat);
        torso.position.y = 1.45;
        torso.castShadow = true;
        charGroup.add(torso);

        const gamisSkirt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.76, 0.96, 8),
          santriWhiteMat
        );
        gamisSkirt.position.set(0, 0.62, 0);
        gamisSkirt.castShadow = true;
        charGroup.add(gamisSkirt);

        const gamisHem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.74, 0.77, 0.14, 8),
          santriHemTaupeMat
        );
        gamisHem.position.set(0, 0.20, 0);
        charGroup.add(gamisHem);

      } else {
        // BOY MUSLIM CHARACTER (Reference Turnaround)
        // 2b. White Kufi Peci with Embossed Brim (Reference Image Detail 1)
        const peci = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 0.84), santriPeciWhiteMat);
        peci.position.set(0, 2.82, 0);
        peci.castShadow = true;
        charGroup.add(peci);

        const peciBrim = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.86), santriPeciBrimMat);
        peciBrim.position.set(0, 2.66, 0);
        charGroup.add(peciBrim);

        // Dark Charcoal Wavy Bangs & Nape Hair (Reference Turnaround)
        const bangsFront = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.12), santriHairMat);
        bangsFront.position.set(0, 2.56, 0.42);
        charGroup.add(bangsFront);

        [-0.26, 0.0, 0.26].forEach((bx) => {
          const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.14), santriHairMat);
          tuft.position.set(bx, 2.45, 0.43);
          tuft.rotation.z = bx * -0.2;
          charGroup.add(tuft);
        });

        [-0.43, 0.43].forEach((sx) => {
          const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.48), santriHairMat);
          sideburn.position.set(sx, 2.48, 0.08);
          charGroup.add(sideburn);
        });

        const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.48, 0.14), santriHairMat);
        backHair.position.set(0, 2.48, -0.42);
        charGroup.add(backHair);

        // 3b. White Koko Shirt with Mandarin Collar & 3 Buttons (Reference Image Detail 2)
        torso = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.22, 0.58), santriWhiteMat);
        torso.position.y = 1.45;
        torso.castShadow = true;
        charGroup.add(torso);

        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.42), santriWhiteMat);
        collar.position.set(0, 2.06, 0);
        charGroup.add(collar);

        const placket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.04), santriWhiteMat);
        placket.position.set(0, 1.55, 0.30);
        charGroup.add(placket);

        [-0.18, 0.0, 0.18].forEach((by) => {
          const btn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.03), santriPeciBrimMat);
          btn.position.set(0, 1.55 + by, 0.32);
          charGroup.add(btn);
        });

        const kokoHem = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.16, 0.60), santriWhiteMat);
        kokoHem.position.set(0, 0.88, 0);
        charGroup.add(kokoHem);
      }

      // 4. Articulated Limbs with Pivots for Walking Pendulum Animations
      // Left Arm Pivot
      const leftArmPivot = new THREE.Group();
      leftArmPivot.position.set(-0.72, 1.95, 0);
      const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.36), santriWhiteMat);
      leftArmMesh.position.set(0, -0.48, 0);
      leftArmMesh.castShadow = true;
      const leftHandMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), santriSkinMat);
      leftHandMesh.position.set(0, -1.02, 0);
      leftArmPivot.add(leftArmMesh);
      if (isFemale) {
        const leftCuff = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.38), santriHemTaupeMat);
        leftCuff.position.set(0, -0.92, 0);
        leftArmPivot.add(leftCuff);
      }
      leftArmPivot.add(leftHandMesh);
      charGroup.add(leftArmPivot);

      // Right Arm Pivot
      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.72, 1.95, 0);
      const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.36), santriWhiteMat);
      rightArmMesh.position.set(0, -0.48, 0);
      rightArmMesh.castShadow = true;
      const rightHandMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), santriSkinMat);
      rightHandMesh.position.set(0, -1.02, 0);
      rightArmPivot.add(rightArmMesh);
      if (isFemale) {
        const rightCuff = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.38), santriHemTaupeMat);
        rightCuff.position.set(0, -0.92, 0);
        rightArmPivot.add(rightCuff);
      }
      rightArmPivot.add(rightHandMesh);
      charGroup.add(rightArmPivot);

      // Left Leg Pivot
      const leftLegPivot = new THREE.Group();
      leftLegPivot.position.set(-0.27, 0.92, 0);
      if (!isFemale) {
        const leftLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 0.44), santriTrouserMat);
        leftLegMesh.position.set(0, -0.46, 0);
        leftLegMesh.castShadow = true;
        leftLegPivot.add(leftLegMesh);
      }
      const leftShoeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.56), santriShoeWhiteMat);
      leftShoeMesh.position.set(0, -0.88, 0.05);
      const leftSoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.58), santriShoeSoleMat);
      leftSoleMesh.position.set(0, -0.96, 0.05);
      leftLegPivot.add(leftShoeMesh);
      leftLegPivot.add(leftSoleMesh);
      charGroup.add(leftLegPivot);

      // Right Leg Pivot
      const rightLegPivot = new THREE.Group();
      rightLegPivot.position.set(0.27, 0.92, 0);
      if (!isFemale) {
        const rightLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 0.44), santriTrouserMat);
        rightLegMesh.position.set(0, -0.46, 0);
        rightLegMesh.castShadow = true;
        rightLegPivot.add(rightLegMesh);
      }
      const rightShoeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.56), santriShoeWhiteMat);
      rightShoeMesh.position.set(0, -0.88, 0.05);
      const rightSoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.58), santriShoeSoleMat);
      rightSoleMesh.position.set(0, -0.96, 0.05);
      rightLegPivot.add(rightShoeMesh);
      rightLegPivot.add(rightSoleMesh);
      charGroup.add(rightLegPivot);

      return {
        charGroup,
        head,
        torso,
        leftArmPivot,
        rightArmPivot,
        leftLegPivot,
        rightLegPivot,
      };
    };

    const isFemaleAvatar = ['👧', '🧕', '👩', '🌸'].includes(child.avatar);
    const playerGroup = new THREE.Group();
    playerGroup.position.set(0, 0, 5);

    const playerChar = assembleRobloxPolyPaperSantri(isFemaleAvatar);
    playerGroup.add(playerChar.charGroup);
    const head = playerChar.head;
    const torso = playerChar.torso;
    const leftArmPivot = playerChar.leftArmPivot;
    const rightArmPivot = playerChar.rightArmPivot;
    const leftLegPivot = playerChar.leftLegPivot;
    const rightLegPivot = playerChar.rightLegPivot;

    // DYNAMIC COMPANION PET 3D (Floating gently to upper-right shoulder, NOT blocking character)
    const petGroup = new THREE.Group();
    petGroup.position.set(1.15, 2.2, -0.45);

    const petSpecies = companion.species || 'lumi';
    let petLeftWing: THREE.Mesh;
    let petRightWing: THREE.Mesh;

    if (petSpecies === 'buraq') {
      // Golden Star Buraq Pegasus
      const buraqBody = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#d97706',
          emissiveIntensity: 0.5,
          metalness: 0.4,
          flatShading: true,
        })
      );
      petGroup.add(buraqBody);

      // Star Horn
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.35, 4),
        new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#eab308', flatShading: true })
      );
      horn.position.set(0, 0.4, 0.2);
      horn.rotation.x = 0.4;
      petGroup.add(horn);

      const wingGeo = new THREE.ConeGeometry(0.2, 0.48, 4);
      wingGeo.rotateZ(Math.PI / 3);
      const wingMat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.85 });
      petLeftWing = new THREE.Mesh(wingGeo, wingMat);
      petLeftWing.position.set(-0.28, 0.1, 0);
      petRightWing = new THREE.Mesh(wingGeo, wingMat);
      petRightWing.position.set(0.28, 0.1, 0);
      petRightWing.rotation.z = -Math.PI / 1.5;
      petGroup.add(petLeftWing);
      petGroup.add(petRightWing);
    } else if (petSpecies === 'fajr') {
      // Dawn Songbird Fajr
      const fajrBody = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.34, 0),
        new THREE.MeshStandardMaterial({
          color: '#10b981',
          emissive: '#059669',
          emissiveIntensity: 0.45,
          flatShading: true,
        })
      );
      petGroup.add(fajrBody);

      // Beak
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.25, 4),
        new THREE.MeshLambertMaterial({ color: '#f59e0b', flatShading: true })
      );
      beak.position.set(0, 0, 0.32);
      beak.rotation.x = Math.PI / 2;
      petGroup.add(beak);

      const wingGeo = new THREE.ConeGeometry(0.18, 0.42, 4);
      wingGeo.rotateZ(Math.PI / 3);
      const wingMat = new THREE.MeshBasicMaterial({ color: '#6ee7b7', transparent: true, opacity: 0.85 });
      petLeftWing = new THREE.Mesh(wingGeo, wingMat);
      petLeftWing.position.set(-0.26, 0.1, 0);
      petRightWing = new THREE.Mesh(wingGeo, wingMat);
      petRightWing.position.set(0.26, 0.1, 0);
      petRightWing.rotation.z = -Math.PI / 1.5;
      petGroup.add(petLeftWing);
      petGroup.add(petRightWing);
    } else {
      // Default: Lumi Celestial Cloud Pet
      const lumiBody = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.35, 0),
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.6,
          roughness: 0.4,
          flatShading: true,
        })
      );
      petGroup.add(lumiBody);

      const wingGeo = new THREE.ConeGeometry(0.18, 0.4, 4);
      wingGeo.rotateZ(Math.PI / 3);
      const wingMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.8 });
      petLeftWing = new THREE.Mesh(wingGeo, wingMat);
      petLeftWing.position.set(-0.25, 0.1, 0);
      petRightWing = new THREE.Mesh(wingGeo, wingMat);
      petRightWing.position.set(0.25, 0.1, 0);
      petRightWing.rotation.z = -Math.PI / 1.5;
      petGroup.add(petLeftWing);
      petGroup.add(petRightWing);
    }

    playerGroup.add(petGroup);

    // Dignified Storybook Paper-Cut Nametag GUI (Warm Golden Glow & Modest Aesthetic)
    const nameCanvas = document.createElement('canvas');
    nameCanvas.width = 384;
    nameCanvas.height = 96;
    const nameCtx = nameCanvas.getContext('2d');
    if (nameCtx) {
      // Soft translucent cream/slate paper container
      nameCtx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      nameCtx.roundRect(8, 8, 368, 80, 24);
      nameCtx.fill();

      // Soft golden light border
      nameCtx.strokeStyle = '#fbbf24';
      nameCtx.lineWidth = 3.5;
      nameCtx.stroke();

      // Avatar Icon circle badge
      nameCtx.fillStyle = isFemaleAvatar ? 'rgba(236, 72, 153, 0.3)' : 'rgba(14, 165, 233, 0.3)';
      nameCtx.beginPath();
      nameCtx.arc(52, 48, 32, 0, Math.PI * 2);
      nameCtx.fill();
      nameCtx.strokeStyle = '#fef08a';
      nameCtx.lineWidth = 2.5;
      nameCtx.stroke();

      nameCtx.font = '30px sans-serif';
      nameCtx.textAlign = 'center';
      nameCtx.textBaseline = 'middle';
      nameCtx.fillText(child.avatar, 52, 50);

      // Player Name
      nameCtx.fillStyle = '#ffffff';
      nameCtx.font = 'bold 26px sans-serif';
      nameCtx.textAlign = 'left';
      nameCtx.textBaseline = 'alphabetic';
      nameCtx.fillText(child.name, 98, 44);

      // Level Subtitle Pill
      nameCtx.fillStyle = '#fef08a';
      nameCtx.font = 'bold 16px sans-serif';
      nameCtx.fillText(`⭐ Lv. ${child.level} • Santri Bintang`, 98, 72);
    }
    const nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(nameCanvas) }));
    nameSprite.position.set(0, 3.65, 0);
    nameSprite.scale.set(3.6, 0.9, 1);
    nameSprite.visible = !mobileQuality;
    playerGroup.add(nameSprite);

    scene.add(playerGroup);

    // Ground Drop Shadow for Player (Soft Storybook Shadow)
    const shadowGeo = new THREE.CircleGeometry(0.75, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
    const playerShadow = new THREE.Mesh(shadowGeo, shadowMat);
    playerShadow.position.y = 0.03;
    scene.add(playerShadow);

    // 12. Create Peer Meshes Group for Online Santri (Roblox PolyPaper Style - Faceless Muslim Kids)
    const peersGroup = new THREE.Group();
    scene.add(peersGroup);

    // Reusable Shared Materials & Geometries for LOD Peers
    const sharedDropShadowGeo = new THREE.CircleGeometry(0.65, 12);
    sharedDropShadowGeo.rotateX(-Math.PI / 2);
    const sharedPeerShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
    const sharedLodGeo = new THREE.BoxGeometry(0.85, 2.2, 0.55);
    const sharedMarkerGeo = new THREE.OctahedronGeometry(0.45);
    const sharedLodFemaleMat = new THREE.MeshLambertMaterial({ color: '#b8a99a', flatShading: true });
    const sharedLodMaleMat = new THREE.MeshLambertMaterial({ color: '#fafaf9', flatShading: true });
    const sharedMarkerMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    const createPeerMesh = (name: string, avatar: string, city: string, x: number, z: number): {
      rootGroup: THREE.Group;
      detailedGroup: THREE.Group;
      lodMesh: THREE.Mesh;
      markerMesh: THREE.Mesh;
      leftArmPivot?: THREE.Group;
      rightArmPivot?: THREE.Group;
      leftLegPivot?: THREE.Group;
      rightLegPivot?: THREE.Group;
    } => {
      const isPeerFemale = ['👧', '🧕', '👩', '🌸'].includes(avatar);
      const rootGroup = new THREE.Group();
      rootGroup.position.set(x, 0, z);

      // Detailed Tier (< 28m) - Authentic Roblox PolyPaper Figurine Model (Reference Turnaround)
      const detailedGroup = new THREE.Group();
      const peerChar = assembleRobloxPolyPaperSantri(isPeerFemale);
      detailedGroup.add(peerChar.charGroup);

      // Drop shadow disc for peer
      const pShadow = new THREE.Mesh(sharedDropShadowGeo, sharedPeerShadowMat);
      pShadow.position.y = 0.02;
      detailedGroup.add(pShadow);

      // Nametag sprite (Storybook Soft Dark Pill with Warm Gold Border)
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 300;
      pCanvas.height = 72;
      const pCtx = pCanvas.getContext('2d');
      if (pCtx) {
        pCtx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        pCtx.roundRect(8, 8, 284, 56, 16);
        pCtx.fill();
        pCtx.strokeStyle = '#fbbf24';
        pCtx.lineWidth = 2.5;
        pCtx.stroke();

        pCtx.fillStyle = '#ffffff';
        pCtx.font = mobileQuality ? 'bold 32px sans-serif' : 'bold 22px sans-serif';
        pCtx.textAlign = 'center';
        pCtx.fillText(mobileQuality ? `${avatar} ${name}` : `${avatar} ${name} (${city})`, 150, 43, 264);
      }
      const pSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(pCanvas), sizeAttenuation: !mobileQuality }));
      pSprite.position.set(0, 3.55, 0);
      const labelUnit = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, container.clientHeight);
      pSprite.scale.set(mobileQuality ? 112 * labelUnit : 3.2, mobileQuality ? 28 * labelUnit : 0.78, 1);
      rootGroup.userData.nameLabel = pSprite;
      detailedGroup.add(pSprite);

      rootGroup.add(detailedGroup);

      // LOD Tier 1 (28m - 60m)
      const lodMesh = new THREE.Mesh(sharedLodGeo, isPeerFemale ? sharedLodFemaleMat : sharedLodMaleMat);
      lodMesh.position.y = 1.15;
      lodMesh.visible = false;
      rootGroup.add(lodMesh);

      // LOD Tier 2 (60m - 115m)
      const markerMesh = new THREE.Mesh(sharedMarkerGeo, sharedMarkerMat);
      markerMesh.position.y = 1.6;
      markerMesh.visible = false;
      rootGroup.add(markerMesh);

      peersGroup.add(rootGroup);

      return {
        rootGroup,
        detailedGroup,
        lodMesh,
        markerMesh,
        leftArmPivot: peerChar.leftArmPivot,
        rightArmPivot: peerChar.rightArmPivot,
        leftLegPivot: peerChar.leftLegPivot,
        rightLegPivot: peerChar.rightLegPivot,
      };
    };

    // Initialize 25 active Indonesian santri bot peers with Autonomous Waypoint Exploration
    SIMULATED_SANTRI_PEERS.slice(0, mobileQuality ? 8 : 32).forEach((sp, idx) => {
      const pMesh = createPeerMesh(sp.name, sp.avatar, sp.city, sp.x, sp.z);
      const initialWaypoint = WORLD_EXPLORATION_WAYPOINTS[(idx * 3 + 1) % WORLD_EXPLORATION_WAYPOINTS.length];
      const botSpeed = 3.2 + (idx % 5) * 0.35;
      peersMapRef.current.set(sp.id, {
        ...sp,
        rotY: Math.random() * Math.PI * 2,
        isJumping: false,
        mesh: pMesh.rootGroup,
        detailedGroup: pMesh.detailedGroup,
        lodMesh: pMesh.lodMesh,
        markerMesh: pMesh.markerMesh,
        leftArmPivot: pMesh.leftArmPivot,
        rightArmPivot: pMesh.rightArmPivot,
        leftLegPivot: pMesh.leftLegPivot,
        rightLegPivot: pMesh.rightLegPivot,
        lastUpdate: Date.now(),
        targetX: initialWaypoint.x,
        targetZ: initialWaypoint.z,
        targetRotY: 0,
        aiState: {
          mode: idx % 3 === 0 ? 'idle' : 'walking',
          waypoint: initialWaypoint,
          idleTimer: 2.0 + (idx % 4) * 1.5,
          bounceTimer: 0,
          bouncesRemaining: 0,
          speed: botSpeed,
        },
      });
    });
    setOnlineCount(organicOnlineCountRef.current);

    // Periodic organic online count fluctuation (simulates real-world santri joining and leaving)
    const onlineFluctuationInterval = setInterval(() => {
      if (isDisposed) return;
      const targetBase = computeOrganicOnlineSantriCount();
      const delta = (Math.random() > 0.48 ? 1 : -1) * (Math.floor(Math.random() * 2) + 1);
      const drift = targetBase > organicOnlineCountRef.current ? 1 : targetBase < organicOnlineCountRef.current ? -1 : 0;
      organicOnlineCountRef.current = Math.max(24, Math.min(168, organicOnlineCountRef.current + delta + drift));
      const realPeers = Array.from(peersMapRef.current.keys()).filter((k) => !k.startsWith('peer-sim-')).length;
      setOnlineCount(organicOnlineCountRef.current + realPeers);
    }, 15000);

    // 13. Input Handlers (Keyboard PC)
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const code = e.code;
      keysPressedRef.current[code] = true;
      if (code === 'Space') {
        if (isRidingCarpetRef.current) {
          isRidingCarpetRef.current = false;
          setIsRidingCarpet(false);
          playerVelRef.current.y = 8.5; // Smooth glider jump off carpet
          isGroundedRef.current = false;
        } else if (isGroundedRef.current) {
          playerVelRef.current.y = 8.8;
          isGroundedRef.current = false;
          if (!audioMutedRef.current) SoundEffects.playRewardSound();
        }
        e.preventDefault();
      }
      if (code === 'KeyE') {
        if (isRidingCarpetRef.current) {
          isRidingCarpetRef.current = false;
          setIsRidingCarpet(false);
          playerVelRef.current.y = 7.0;
          isGroundedRef.current = false;
        } else if (nearCarpetRef.current) {
          isRidingCarpetRef.current = true;
          setIsRidingCarpet(true);
          confetti({ particleCount: 30, spread: 60, origin: { y: 0.6 } });
          if (!audioMutedRef.current) SoundEffects.playRewardSound();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Mouse drag for camera orbit & mouse wheel zoom
    let isMouseDown = false;
    let prevMouseX = 0;
    let prevMouseY = 0;

    const handleMouseDown = (e: MouseEvent) => {
      isMouseDown = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isMouseDown) return;
      const dx = e.clientX - prevMouseX;
      const dy = e.clientY - prevMouseY;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;

      cameraAngleRef.current.yaw -= dx * 0.005;
      cameraAngleRef.current.pitch = Math.max(0.1, Math.min(1.2, cameraAngleRef.current.pitch + dy * 0.005));
    };

    const handleMouseUp = () => {
      isMouseDown = false;
    };

    const handleWheel = (e: WheelEvent) => {
      cameraAngleRef.current.distance = Math.max(4.5, Math.min(18, cameraAngleRef.current.distance + e.deltaY * 0.01));
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('wheel', handleWheel, { passive: true });

    // Touch Swipe & Pinch-to-Zoom for Mobile Camera (Roblox Style)
    let initialPinchDist: number | null = null;
    let initialCamDist: number = 9;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        initialPinchDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        initialCamDist = cameraAngleRef.current.distance;
        touchStartRef.current = null;
        return;
      }
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.clientX > window.innerWidth * 0.45) {
          touchStartRef.current = { x: t.clientX, y: t.clientY };
          break;
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && initialPinchDist !== null) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const curDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        const ratio = initialPinchDist / Math.max(1, curDist);
        cameraAngleRef.current.distance = Math.max(4.5, Math.min(18, initialCamDist * ratio));
        return;
      }
      if (!touchStartRef.current) return;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.clientX > window.innerWidth * 0.45) {
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = { x: t.clientX, y: t.clientY };

          cameraAngleRef.current.yaw -= dx * 0.007;
          cameraAngleRef.current.pitch = Math.max(0.1, Math.min(1.25, cameraAngleRef.current.pitch + dy * 0.005));
          break;
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        initialPinchDist = null;
      }
      if (e.touches.length === 0) {
        touchStartRef.current = null;
      }
    };

    canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: true });
    canvas.addEventListener('touchend', handleTouchEnd);

    // 14. Real-Time Online Multiplayer Synchronization Engine
    let syncChannel: BroadcastChannel | null = null;
    try {
      syncChannel = new BroadcastChannel('cahaya_tahfidz_3d_world');
      syncChannel.onmessage = (event) => {
        const data = event.data;
        if (data.type === 'MOVE' && data.id !== child.id) {
          let peer = peersMapRef.current.get(data.id);
          if (!peer) {
            const pMesh = createPeerMesh(data.name, data.avatar || '👦', 'Tab Lawan', data.x, data.z);
            peer = {
              id: data.id,
              name: data.name,
              avatar: data.avatar || '👦',
              city: 'Online',
              x: data.x,
              z: data.z,
              rotY: data.rotY || 0,
              isJumping: Boolean(data.isJumping),
              mesh: pMesh.rootGroup,
              detailedGroup: pMesh.detailedGroup,
              lodMesh: pMesh.lodMesh,
              markerMesh: pMesh.markerMesh,
              leftArmPivot: pMesh.leftArmPivot,
              rightArmPivot: pMesh.rightArmPivot,
              leftLegPivot: pMesh.leftLegPivot,
              rightLegPivot: pMesh.rightLegPivot,
              lastUpdate: Date.now(),
              targetX: data.x,
              targetZ: data.z,
              targetRotY: data.rotY || 0,
            };
            peersMapRef.current.set(data.id, peer);
            const realPeers = Array.from(peersMapRef.current.keys()).filter((k) => !k.startsWith('peer-sim-')).length;
            setOnlineCount(organicOnlineCountRef.current + realPeers);
          } else {
            peer.targetX = data.x;
            peer.targetZ = data.z;
            peer.targetRotY = data.rotY;
            peer.isJumping = Boolean(data.isJumping);
            peer.lastUpdate = Date.now();
          }
        } else if (data.type === 'SALAM') {
          setLiveChatLogs((prev) => [
            { id: `bc-${Date.now()}`, sender: data.senderName, text: data.text },
            ...prev.slice(0, 5),
          ]);
        }
      };
    } catch {}

    // Server HTTP Polling Heartbeat for Cross-Device Realtime Multiplayer
    let presenceInFlight = false;
    const presenceAbort = new AbortController();
    const syncServerPresence = async () => {
      if (isDisposed || presenceInFlight || !isWorldVisible()) return;
      presenceInFlight = true;
      try {
        const res = await fetch('/api/world3d/presence', {
          method: 'POST',
          signal: presenceAbort.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: child.id,
            name: child.name,
            avatar: child.avatar,
            city: 'Online',
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            rotY: playerRotRef.current,
            isJumping: !isGroundedRef.current,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (isDisposed) return;
          if (json.peers && Array.isArray(json.peers)) {
            const now = Date.now();
            json.peers.forEach((sp: any) => {
              if (sp.id === child.id) return;
              let peer = peersMapRef.current.get(sp.id);
              if (!peer) {
                const pMesh = createPeerMesh(sp.name, sp.avatar, sp.city, sp.x, sp.z);
                peer = {
                  id: sp.id,
                  name: sp.name,
                  avatar: sp.avatar,
                  city: sp.city,
                  x: sp.x,
                  z: sp.z,
                  rotY: sp.rotY,
                  isJumping: sp.isJumping,
                  mesh: pMesh.rootGroup,
                  detailedGroup: pMesh.detailedGroup,
                  lodMesh: pMesh.lodMesh,
                  markerMesh: pMesh.markerMesh,
                  leftArmPivot: pMesh.leftArmPivot,
                  rightArmPivot: pMesh.rightArmPivot,
                  leftLegPivot: pMesh.leftLegPivot,
                  rightLegPivot: pMesh.rightLegPivot,
                  lastUpdate: now,
                  targetX: sp.x,
                  targetZ: sp.z,
                  targetRotY: sp.rotY,
                };
                peersMapRef.current.set(sp.id, peer);
              } else {
                peer.targetX = sp.x;
                peer.targetZ = sp.z;
                peer.targetRotY = sp.rotY;
                peer.isJumping = sp.isJumping;
                peer.lastUpdate = now;
              }
            });

            peersMapRef.current.forEach((peer, peerId) => {
              if (!peerId.startsWith('peer-sim-') && now - peer.lastUpdate > 12000) {
                if (peer.mesh) peersGroup.remove(peer.mesh);
                peersMapRef.current.delete(peerId);
              }
            });

            const realPeers = Array.from(peersMapRef.current.keys()).filter((k) => !k.startsWith('peer-sim-')).length;
            setOnlineCount(organicOnlineCountRef.current + realPeers);
          }
        }
      } catch {} finally { presenceInFlight = false; }
    };

    const serverPresenceInterval = setInterval(syncServerPresence, mobileQuality ? 4000 : 1600);
    syncServerPresence();

    // 15. Adaptive render loop: capped at 30 FPS on mobile.
    let lastFrameAt = 0;
    let simulationTime = 0;
    let renderedFrames = 0;
    const debugCanvas = canvas as HTMLCanvasElement & { __cahayaWorldState?: () => unknown };
    debugCanvas.__cahayaWorldState = () => ({
      position: { ...playerPosRef.current }, velocity: { ...playerVelRef.current },
      grounded: isGroundedRef.current, camera: { ...cameraAngleRef.current },
      frames: renderedFrames, drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles, quality: mobileQuality ? 'mobile' : 'desktop',
      pixelRatio: renderer.getPixelRatio(), peers: peersMapRef.current.size,
      audioMuted: audioMutedRef.current, visible: isWorldVisible(),
      cameraRight: new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).toArray(),
      landmarks: landmarks.map((landmark) => ({ name: landmark.land.name, x: landmark.x, z: landmark.z })),
    });
    let walkCycle = 0;
    let broadcastTimer = 0;
    let botSalamTimer = 0;
    let nextChatDelay = 5 + Math.random() * 6;

    const animate = (now: number) => {
      if (isDisposed) return;
      animFrameId = requestAnimationFrame(animate);

      if (!isWorldVisible() || overlayOpenRef.current) { lastFrameAt = 0; return; }
      if (lastFrameAt && now - lastFrameAt < frameInterval - 1) return;
      const dt = lastFrameAt ? Math.min((now - lastFrameAt) / 1000, 0.1) : 1 / 30;
      lastFrameAt = now;
      simulationTime += dt;
      const time = simulationTime;

      // --- PLAYER MOVEMENT LOGIC (Camera-Relative & Roblox Physics) ---
      let moveForward = 0;
      let moveRight = 0;

      if (keysPressedRef.current['KeyW'] || keysPressedRef.current['ArrowUp']) moveForward += 1;
      if (keysPressedRef.current['KeyS'] || keysPressedRef.current['ArrowDown']) moveForward -= 1;
      if (keysPressedRef.current['KeyA'] || keysPressedRef.current['ArrowLeft']) moveRight -= 1;
      if (keysPressedRef.current['KeyD'] || keysPressedRef.current['ArrowRight']) moveRight += 1;

      if (joystickDirRef.current.active) {
        moveForward -= joystickDirRef.current.y;
        moveRight += joystickDirRef.current.x;
      }

      const inputMagnitude = Math.min(1, Math.hypot(moveForward, moveRight));
      const isMoving = inputMagnitude > 0.05;

      const camYaw = cameraAngleRef.current.yaw;
      if (isMoving) {
        // True camera-relative vectors in right-handed 3D space:
        // Screen Forward points away from camera: (sin(yaw), cos(yaw))
        // The camera sits behind -Z at yaw 0, so screen-right points toward -X.
        const forwardX = Math.sin(camYaw);
        const forwardZ = Math.cos(camYaw);
        const rightX = -Math.cos(camYaw);
        const rightZ = Math.sin(camYaw);

        const worldDirX = moveForward * forwardX + moveRight * rightX;
        const worldDirZ = moveForward * forwardZ + moveRight * rightZ;
        const worldLen = Math.hypot(worldDirX, worldDirZ) || 1;

        const normDirX = worldDirX / worldLen;
        const normDirZ = worldDirZ / worldLen;

        const targetWorldAngle = Math.atan2(normDirX, normDirZ);

        // Smooth shortest-arc angular interpolation (Prevents 360 snapping across Pi / -Pi boundary)
        let angleDiff = targetWorldAngle - playerRotRef.current;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        playerRotRef.current += angleDiff * Math.min(1, dt * 16);
        playerGroup.rotation.y = playerRotRef.current;

        const maxSpeed = 12.0;
        const targetVx = normDirX * maxSpeed * inputMagnitude;
        const targetVz = normDirZ * maxSpeed * inputMagnitude;

        const accelRate = isGroundedRef.current ? 14 : 9;
        playerVelRef.current.x = THREE.MathUtils.lerp(playerVelRef.current.x, targetVx, dt * accelRate);
        playerVelRef.current.z = THREE.MathUtils.lerp(playerVelRef.current.z, targetVz, dt * accelRate);

        walkCycle += dt * 13;
        leftLegPivot.rotation.x = Math.sin(walkCycle) * 0.75;
        rightLegPivot.rotation.x = -Math.sin(walkCycle) * 0.75;
        leftArmPivot.rotation.x = -Math.sin(walkCycle) * 0.72;
        rightArmPivot.rotation.x = Math.sin(walkCycle) * 0.72;
        leftArmPivot.rotation.z = 0.14 + Math.abs(Math.sin(walkCycle)) * 0.06;
        rightArmPivot.rotation.z = -0.14 - Math.abs(Math.sin(walkCycle)) * 0.06;

        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0.08, dt * 10);
        torso.rotation.z = Math.sin(walkCycle) * 0.06;
        torso.rotation.y = Math.sin(walkCycle) * 0.05;

        head.rotation.z = -Math.sin(walkCycle) * 0.04;
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, 0, dt * 8);
      } else {
        const brakeRate = isGroundedRef.current ? 14 : 7;
        playerVelRef.current.x = THREE.MathUtils.lerp(playerVelRef.current.x, 0, dt * brakeRate);
        playerVelRef.current.z = THREE.MathUtils.lerp(playerVelRef.current.z, 0, dt * brakeRate);

        // Living, breathing idle cycle (Zero Stiffness!)
        const breath = Math.sin(time * 2.5);

        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, dt * 10);
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, dt * 10);

        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, breath * 0.04, dt * 10);
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -breath * 0.04, dt * 10);
        leftArmPivot.rotation.z = THREE.MathUtils.lerp(leftArmPivot.rotation.z, 0.12, dt * 10);
        rightArmPivot.rotation.z = THREE.MathUtils.lerp(rightArmPivot.rotation.z, -0.12, dt * 10);

        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, 0, dt * 10);
        torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, 0, dt * 10);
        torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, 0, dt * 10);
        torso.position.y = 1.45 + breath * 0.025;
        head.position.y = 2.45 + breath * 0.035;

        const idleLook = Math.sin(time * 0.8) * 0.16;
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, idleLook, dt * 4);
        head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, 0, dt * 8);
      }

      // Joyful Roblox Jump Air Pose
      if (!isGroundedRef.current) {
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -2.4, dt * 16);
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -2.4, dt * 16);
        leftArmPivot.rotation.z = THREE.MathUtils.lerp(leftArmPivot.rotation.z, 0.28, dt * 16);
        rightArmPivot.rotation.z = THREE.MathUtils.lerp(rightArmPivot.rotation.z, -0.28, dt * 16);
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0.45, dt * 16);
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, -0.45, dt * 16);
        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, -0.12, dt * 16);
      }

      // Continuous Responsive Roblox Physics & Gravity
      playerPosRef.current.x += playerVelRef.current.x * dt;
      playerPosRef.current.z += playerVelRef.current.z * dt;

      const currentGroundY = getTerrainElevation(playerPosRef.current.x, playerPosRef.current.z);

      // Continuous gravity pulling down toward terrain
      playerVelRef.current.y -= 26 * dt;
      playerPosRef.current.y += playerVelRef.current.y * dt;

      if (playerPosRef.current.y <= currentGroundY) {
        playerPosRef.current.y = currentGroundY;
        playerVelRef.current.y = 0;
        isGroundedRef.current = true;
      } else {
        isGroundedRef.current = false;
      }

      // Ground Drop Shadow (Roblox Style - matches terrain elevation)
      playerShadow.position.set(playerPosRef.current.x, currentGroundY + 0.02, playerPosRef.current.z);
      const groundScale = Math.max(0.35, 1 - Math.max(0, playerPosRef.current.y - currentGroundY) * 0.12);
      playerShadow.scale.set(groundScale, groundScale, groundScale);
      shadowMat.opacity = 0.32 * groundScale;

      // Trampoline check (Squash & Stretch High Roblox Bounce)
      trampolinesRef.current.forEach((tp) => {
        // Recover pad squash scale smoothly
        if (tp.mesh) {
          tp.mesh.scale.y = THREE.MathUtils.lerp(tp.mesh.scale.y, 1.0, dt * 7);
          tp.mesh.scale.x = THREE.MathUtils.lerp(tp.mesh.scale.x, 1.0, dt * 7);
          tp.mesh.scale.z = THREE.MathUtils.lerp(tp.mesh.scale.z, 1.0, dt * 7);
        }

        const td = Math.hypot(playerPosRef.current.x - tp.x, playerPosRef.current.z - tp.z);
        if (td < 1.8 && isGroundedRef.current && !isRidingCarpetRef.current) {
          if (tp.mesh) {
            tp.mesh.scale.set(1.35, 0.35, 1.35); // squash!
          }
          playerVelRef.current.y = 19.5; // massive high bounce!
          isGroundedRef.current = false;
          if (!audioMutedRef.current) SoundEffects.playRewardSound();
          confetti({ particleCount: 35, spread: 70, origin: { y: 0.65 } });
        }
      });

      // Flying Magic Carpet Proximity & Smooth Aerial Ride
      const dCarpet = Math.hypot(playerPosRef.current.x - carpetGroup.position.x, playerPosRef.current.z - carpetGroup.position.z);
      const isNearCarpetNow = dCarpet < 3.5 && Math.abs(playerPosRef.current.y - carpetGroup.position.y) < 2.5;
      if (isNearCarpetNow !== nearCarpetRef.current) {
        nearCarpetRef.current = isNearCarpetNow;
        setNearCarpet(isNearCarpetNow);
      }

      if (isRidingCarpetRef.current) {
        playerPosRef.current.x = carpetGroup.position.x;
        playerPosRef.current.y = carpetGroup.position.y + 0.45;
        playerPosRef.current.z = carpetGroup.position.z;
        playerVelRef.current.y = 0;
        isGroundedRef.current = true;
      }

      const distFromCenter = Math.hypot(playerPosRef.current.x, playerPosRef.current.z);
      if (distFromCenter > 66) {
        const angle = Math.atan2(playerPosRef.current.z, playerPosRef.current.x);
        playerPosRef.current.x = Math.cos(angle) * 66;
        playerPosRef.current.z = Math.sin(angle) * 66;
      }

      const walkBounce = isMoving && isGroundedRef.current ? Math.abs(Math.sin(walkCycle)) * 0.14 : 0;
      playerGroup.position.set(playerPosRef.current.x, playerPosRef.current.y + walkBounce, playerPosRef.current.z);

      // Animate Companion Pet floating & wing flapping
      petGroup.position.y = 2.2 + Math.sin(time * 3.5) * 0.15;
      if (petLeftWing && petRightWing) {
        petLeftWing.rotation.x = Math.sin(time * 12) * 0.35;
        petRightWing.rotation.x = Math.sin(time * 12) * 0.35;
      }

      // Animate Puffy Clouds
      cloudsList.forEach((cl) => {
        cl.group.position.x += dt * cl.speed;
        if (cl.group.position.x > 140) {
          cl.group.position.x = -140;
        }
      });

      // Animate Zamzam water ripple & fountain
      zamzamWater.rotation.y = time * 0.5;

      // Animate Floating Noor particles across celestial archipelago
      noorParticles.rotation.y = time * 0.04;

      // Animate Flying Magic Carpet orbiting the plaza
      const carpetAngle = time * 0.4;
      carpetGroup.position.set(Math.sin(carpetAngle) * 32, 6.5 + Math.sin(time * 2) * 0.4, Math.cos(carpetAngle) * 32);
      carpetGroup.rotation.y = carpetAngle + Math.PI / 2;

      // Animate Trees with gentle wind sway
      treesList.forEach((tree, idx) => {
        tree.rotation.z = Math.sin(time * 1.5 + idx) * 0.04;
      });

      // Camera Follows Player (Smooth 3rd Person View)
      const camPitch = cameraAngleRef.current.pitch;
      const camDist = cameraAngleRef.current.distance;

      const camX = playerPosRef.current.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
      const camZ = playerPosRef.current.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
      const camY = playerPosRef.current.y + Math.sin(camPitch) * camDist + 1.8;

      camera.position.set(camX, camY, camZ);
      camera.lookAt(playerPosRef.current.x, playerPosRef.current.y + 1.8, playerPosRef.current.z);

      // Animate Glowing Portal Rings at Landmarks
      landmarks.forEach((l) => {
        l.ringMesh.rotation.z = time * 0.8;
      });

      // Animate Rotating Collectible Stars
      starsListRef.current.forEach((st) => {
        if (!st.collected && st.mesh) {
          st.mesh.rotation.y = time * 2;
          st.mesh.position.y = 1.2 + Math.sin(time * 3 + st.id) * 0.2;

          const d = Math.hypot(playerPosRef.current.x - st.x, playerPosRef.current.z - st.z);
          if (d < 1.6) {
            st.collected = true;
            st.mesh.visible = false;
            setCollectedStarsCount((prev) => prev + 1);
            try {
              CompanionService.recordActivity(child.id, 'game', 2, 1, 'Bintang 3D Semesta');
              StorageService.recordPoints(child.id, 'GAME', 2, 1, 'Bintang 3D Semesta');
            } catch (err) {
              console.warn('Star record notice:', err);
            }
            if (!audioMutedRef.current) SoundEffects.playRewardSound();
            confetti({
              particleCount: 20,
              spread: 40,
              origin: { y: 0.7 },
            });
          }
        }
      });

      // Check Proximity to Nearest Landmark (Triggers Action Card when on Island)
      let nearest: WorldLand | null = null;
      let minD = 999;
      landmarks.forEach((l) => {
        const d = Math.hypot(playerPosRef.current.x - l.x, playerPosRef.current.z - l.z);
        if (d < minD) {
          minD = d;
          if (d < 8.8) {
            nearest = l.land;
          }
        }
      });
      setActiveNearbyLand(nearest);
      setNearbyDistance(Math.round(minD));

      // Autonomous Bot AI Waypoint Navigation & Dynamic LOD for 200+ Concurrency
      const px = playerPosRef.current.x;
      const pz = playerPosRef.current.z;

      peersMapRef.current.forEach((peer, peerId) => {
        const botIdx = parseInt(peerId.replace('peer-sim-', ''), 10) || 1;
        if (peerId.startsWith('peer-sim-') && peer.aiState) {
          const ai = peer.aiState;

          if (ai.mode === 'walking') {
            const targetX = ai.waypoint.x + (ai.offsetX || 0);
            const targetZ = ai.waypoint.z + (ai.offsetZ || 0);
            const dx = targetX - peer.x;
            const dz = targetZ - peer.z;
            const dist = Math.hypot(dx, dz);

            if (dist > 1.2) {
              const targetAngle = Math.atan2(dx, dz);
              let angleDiff = targetAngle - peer.rotY;
              while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
              while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
              peer.rotY += angleDiff * Math.min(1, dt * 5.5);

              peer.x += Math.sin(peer.rotY) * ai.speed * dt;
              peer.z += Math.cos(peer.rotY) * ai.speed * dt;
              peer.isJumping = false;

              // Animate Peer Limbs (Pendulum swing with flare)
              if (peer.leftLegPivot && peer.rightLegPivot && peer.leftArmPivot && peer.rightArmPivot) {
                const peerWalk = time * 11 + botIdx * 1.3;
                peer.leftLegPivot.rotation.x = Math.sin(peerWalk) * 0.72;
                peer.rightLegPivot.rotation.x = -Math.sin(peerWalk) * 0.72;
                peer.leftArmPivot.rotation.x = -Math.sin(peerWalk) * 0.65;
                peer.rightArmPivot.rotation.x = Math.sin(peerWalk) * 0.65;
                peer.leftArmPivot.rotation.z = 0.12;
                peer.rightArmPivot.rotation.z = -0.12;
              }
              if (peer.detailedGroup) {
                const peerWalk = time * 11 + botIdx * 1.3;
                peer.detailedGroup.rotation.z = Math.sin(peerWalk) * 0.05;
              }
            } else {
              // Arrived at destination waypoint!
              if (ai.waypoint.isTrampoline) {
                ai.mode = 'bouncing';
                ai.bouncesRemaining = 3 + (botIdx % 3);
                ai.bounceTimer = 0;
              } else {
                ai.mode = 'idle';
                ai.idleTimer = 3.5 + (botIdx % 5) * 1.2;
              }
            }
          } else if (ai.mode === 'idle') {
            ai.idleTimer -= dt;
            peer.rotY += Math.sin(time * 1.2 + botIdx) * 0.015; // subtle looking around
            peer.isJumping = false;

            const peerBreath = Math.sin(time * 2.5 + botIdx);
            if (peer.leftLegPivot && peer.rightLegPivot && peer.leftArmPivot && peer.rightArmPivot) {
              peer.leftLegPivot.rotation.x = THREE.MathUtils.lerp(peer.leftLegPivot.rotation.x, 0, dt * 8);
              peer.rightLegPivot.rotation.x = THREE.MathUtils.lerp(peer.rightLegPivot.rotation.x, 0, dt * 8);

              // Adorable occasional hand wave greeting
              if (botIdx % 4 === 0 && ai.idleTimer > 1.2) {
                peer.rightArmPivot.rotation.x = -2.2 + Math.sin(time * 10) * 0.35;
                peer.rightArmPivot.rotation.z = -0.45;
                peer.leftArmPivot.rotation.x = peerBreath * 0.04;
                peer.leftArmPivot.rotation.z = 0.12;
              } else {
                peer.leftArmPivot.rotation.x = THREE.MathUtils.lerp(peer.leftArmPivot.rotation.x, peerBreath * 0.04, dt * 8);
                peer.rightArmPivot.rotation.x = THREE.MathUtils.lerp(peer.rightArmPivot.rotation.x, -peerBreath * 0.04, dt * 8);
                peer.leftArmPivot.rotation.z = THREE.MathUtils.lerp(peer.leftArmPivot.rotation.z, 0.12, dt * 8);
                peer.rightArmPivot.rotation.z = THREE.MathUtils.lerp(peer.rightArmPivot.rotation.z, -0.12, dt * 8);
              }
            }
            if (peer.detailedGroup) {
              peer.detailedGroup.rotation.z = THREE.MathUtils.lerp(peer.detailedGroup.rotation.z, 0, dt * 8);
            }

            if (ai.idleTimer <= 0) {
              let nextWp = WORLD_EXPLORATION_WAYPOINTS[Math.floor(Math.random() * WORLD_EXPLORATION_WAYPOINTS.length)];
              while (nextWp.name === ai.waypoint.name) {
                nextWp = WORLD_EXPLORATION_WAYPOINTS[Math.floor(Math.random() * WORLD_EXPLORATION_WAYPOINTS.length)];
              }
              ai.waypoint = nextWp;
              ai.offsetX = (Math.random() - 0.5) * 4.0;
              ai.offsetZ = (Math.random() - 0.5) * 4.0;
              ai.mode = 'walking';
            }
          } else if (ai.mode === 'bouncing') {
            ai.bounceTimer += dt * 4.5;
            peer.isJumping = true;

            if (peer.leftArmPivot && peer.rightArmPivot && peer.leftLegPivot && peer.rightLegPivot) {
              peer.leftArmPivot.rotation.x = -2.5;
              peer.rightArmPivot.rotation.x = -2.5;
              peer.leftLegPivot.rotation.x = 0.35;
              peer.rightLegPivot.rotation.x = -0.35;
            }

            if (ai.bounceTimer >= Math.PI) {
              ai.bounceTimer = 0;
              ai.bouncesRemaining--;
              if (ai.bouncesRemaining <= 0) {
                let nextWp = WORLD_EXPLORATION_WAYPOINTS[Math.floor(Math.random() * WORLD_EXPLORATION_WAYPOINTS.length)];
                while (nextWp.isTrampoline) {
                  nextWp = WORLD_EXPLORATION_WAYPOINTS[Math.floor(Math.random() * WORLD_EXPLORATION_WAYPOINTS.length)];
                }
                ai.waypoint = nextWp;
                ai.offsetX = (Math.random() - 0.5) * 4.0;
                ai.offsetZ = (Math.random() - 0.5) * 4.0;
                ai.mode = 'walking';
              }
            }
          }
        }

        if (peer.mesh) {
          const dist = Math.hypot(peer.x - px, peer.z - pz);
          if (dist > 140) {
            peer.mesh.visible = false;
          } else if (dist > 100) {
            peer.mesh.visible = true;
            if (peer.detailedGroup) peer.detailedGroup.visible = false;
            if (peer.lodMesh) peer.lodMesh.visible = false;
            if (peer.markerMesh) peer.markerMesh.visible = true;
          } else if (dist > 75) {
            peer.mesh.visible = true;
            if (peer.detailedGroup) peer.detailedGroup.visible = false;
            if (peer.lodMesh) peer.lodMesh.visible = true;
            if (peer.markerMesh) peer.markerMesh.visible = false;
          } else {
            peer.mesh.visible = true;
            if (peer.detailedGroup) peer.detailedGroup.visible = true;
            if (peer.lodMesh) peer.lodMesh.visible = false;
            if (peer.markerMesh) peer.markerMesh.visible = false;
          }

          const botElevation = getTerrainElevation(peer.x, peer.z);
          let bounceY = 0;
          if (peer.aiState?.mode === 'bouncing') {
            bounceY = Math.sin(peer.aiState.bounceTimer) * 4.2;
          } else if (peer.aiState?.mode === 'walking') {
            const peerWalk = time * 11 + botIdx * 1.3;
            bounceY = Math.abs(Math.sin(peerWalk)) * 0.12;
          } else if (peer.aiState?.mode === 'idle') {
            bounceY = Math.sin(time * 2.5 + botIdx) * 0.025;
          } else if (peer.isJumping) {
            bounceY = 1.2;
          }
          peer.mesh.position.set(peer.x, botElevation + bounceY, peer.z);
          peer.mesh.rotation.y = peer.rotY;
          const label = peer.mesh.userData.nameLabel as THREE.Sprite | undefined;
          if (mobileQuality && label) label.visible = dist >= 3.5 && dist <= 18;
        }
      });

      // Autonomous natural organic multi-topic chat with randomized intervals & conversation pairs
      botSalamTimer += dt;
      if (botSalamTimer > nextChatDelay) {
        botSalamTimer = 0;
        nextChatDelay = 6 + Math.random() * 8; // Random 6s - 14s

        // 35% chance to trigger a conversation pair (dialogue between two peers)
        if (Math.random() < 0.35 && CHAT_CONVERSATION_PAIRS.length > 0) {
          const pair = CHAT_CONVERSATION_PAIRS[Math.floor(Math.random() * CHAT_CONVERSATION_PAIRS.length)];
          const peerA = GLOBAL_SANTRI_POOL[Math.floor(Math.random() * GLOBAL_SANTRI_POOL.length)];
          let peerB = GLOBAL_SANTRI_POOL[Math.floor(Math.random() * GLOBAL_SANTRI_POOL.length)];
          while (peerB.name === peerA.name) {
            peerB = GLOBAL_SANTRI_POOL[Math.floor(Math.random() * GLOBAL_SANTRI_POOL.length)];
          }

          setLiveChatLogs((prev) => [
            {
              id: `bot-chat-${Date.now()}`,
              sender: `${peerA.name} (${peerA.city})`,
              text: pair.prompt,
            },
            ...prev.slice(0, 6),
          ]);

          // Schedule peer B's natural reply after 2.6 - 4.2 seconds
          setTimeout(() => {
            if (isDisposed) return;
            setLiveChatLogs((prev) => [
              {
                id: `bot-chat-reply-${Date.now()}`,
                sender: `${peerB.name} (${peerB.city})`,
                text: pair.response,
              },
              ...prev.slice(0, 6),
            ]);
          }, 2600 + Math.random() * 1600);
        } else {
          // Organic standalone remark from domestic or international peer
          const randomBot = GLOBAL_SANTRI_POOL[Math.floor(Math.random() * GLOBAL_SANTRI_POOL.length)];
          const randomMessage = NATURAL_RANDOM_CHAT_MESSAGES[Math.floor(Math.random() * NATURAL_RANDOM_CHAT_MESSAGES.length)];
          setLiveChatLogs((prev) => [
            {
              id: `bot-chat-${Date.now()}`,
              sender: `${randomBot.name} (${randomBot.city})`,
              text: randomMessage,
            },
            ...prev.slice(0, 6),
          ]);
        }
      }

      // Broadcast position to other tabs every 150ms
      broadcastTimer += dt;
      if (broadcastTimer > 0.15 && syncChannel) {
        broadcastTimer = 0;
        try {
          syncChannel.postMessage({
            type: 'MOVE',
            id: child.id,
            name: child.name,
            avatar: child.avatar,
            x: playerPosRef.current.x,
            z: playerPosRef.current.z,
            rotY: playerRotRef.current,
            isJumping: !isGroundedRef.current,
          });
        } catch {}
      }

      // --- 16. RENDER 2D MINIMAP RADAR ---
      if (minimapCanvasRef.current) {
        const mmCanvas = minimapCanvasRef.current;
        const mmCtx = mmCanvas.getContext('2d');
        if (mmCtx) {
          const w = mmCanvas.width;
          const h = mmCanvas.height;
          const cx = w / 2;
          const cy = h / 2;
          const mmScale = 1.05;

          mmCtx.clearRect(0, 0, w, h);

          mmCtx.save();
          mmCtx.beginPath();
          mmCtx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
          mmCtx.clip();

          mmCtx.fillStyle = '#0f172a';
          mmCtx.fillRect(0, 0, w, h);

          mmCtx.strokeStyle = '#22c55e';
          mmCtx.lineWidth = 2;
          mmCtx.beginPath();
          mmCtx.arc(cx, cy, 64 * mmScale, 0, Math.PI * 2);
          mmCtx.stroke();

          mmCtx.translate(cx, cy);
          mmCtx.rotate(-cameraAngleRef.current.yaw);

          landmarks.forEach((l) => {
            const lx = (l.x - playerPosRef.current.x) * mmScale;
            const lz = (l.z - playerPosRef.current.z) * mmScale;
            mmCtx.fillStyle = '#38bdf8';
            mmCtx.beginPath();
            mmCtx.arc(lx, lz, 4, 0, Math.PI * 2);
            mmCtx.fill();
          });

          starsListRef.current.forEach((st) => {
            if (!st.collected) {
              const sx = (st.x - playerPosRef.current.x) * mmScale;
              const sz = (st.z - playerPosRef.current.z) * mmScale;
              mmCtx.fillStyle = '#facc15';
              mmCtx.fillRect(sx - 1.5, sz - 1.5, 3, 3);
            }
          });

          peersMapRef.current.forEach((p) => {
            const px = (p.x - playerPosRef.current.x) * mmScale;
            const pz = (p.z - playerPosRef.current.z) * mmScale;
            mmCtx.fillStyle = '#a855f7';
            mmCtx.beginPath();
            mmCtx.arc(px, pz, 3.5, 0, Math.PI * 2);
            mmCtx.fill();
          });

          mmCtx.restore();

          mmCtx.fillStyle = '#ffffff';
          mmCtx.beginPath();
          mmCtx.moveTo(cx, cy - 6);
          mmCtx.lineTo(cx + 4, cy + 5);
          mmCtx.lineTo(cx, cy + 2);
          mmCtx.lineTo(cx - 4, cy + 5);
          mmCtx.closePath();
          mmCtx.fill();
          mmCtx.strokeStyle = '#0284c7';
          mmCtx.lineWidth = 1.5;
          mmCtx.stroke();

          mmCtx.strokeStyle = '#38bdf8';
          mmCtx.lineWidth = 3;
          mmCtx.beginPath();
          mmCtx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
          mmCtx.stroke();
        }
      }

      renderer.render(scene, camera);
      renderedFrames++;
    };

    animFrameId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
      if (mobileQuality) {
        const unit = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, container.clientHeight);
        peersMapRef.current.forEach((peer) => {
          const label = peer.mesh?.userData.nameLabel as THREE.Sprite | undefined;
          label?.scale.set(112 * unit, 28 * unit, 1);
        });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      isDisposed = true;
      presenceAbort.abort();
      delete debugCanvas.__cahayaWorldState;
      cancelAnimationFrame(animFrameId);
      clearInterval(serverPresenceInterval);
      clearInterval(onlineFluctuationInterval);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('blur', releaseMovement);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      canvas.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchend', handleTouchEnd);
      if (syncChannel) syncChannel.close();
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => {
          materials.add(material);
          Object.values(material).forEach((value) => { if (value instanceof THREE.Texture) textures.add(value); });
        });
      });
      textures.forEach((texture) => texture.dispose());
      materials.forEach((material) => material.dispose());
      geometries.forEach((geometry) => geometry.dispose());
      sunLight.shadow.dispose();
      scene.clear();
      peersMapRef.current.clear();
      starsListRef.current = [];
      trampolinesRef.current = [];
      landmarkObjectsRef.current = [];
      renderer.renderLists.dispose();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [child.id, child.name, child.avatar, companion.species, rendererError]);

  // Roblox Dynamic Floating Touch Joystick State
  const [joystickActive, setJoystickActive] = useState(false);
  const [joystickOrigin, setJoystickOrigin] = useState({ x: 0, y: 0 });
  const joystickOriginRef = useRef({ x: 0, y: 0 });
  const [joystickKnobPos, setJoystickKnobPos] = useState({ x: 0, y: 0 });
  const activeTouchIdRef = useRef<number | null>(null);

  const handleDynamicTouchStart = (e: React.TouchEvent) => {
    if (activeTouchIdRef.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    activeTouchIdRef.current = touch.identifier;

    const rect = containerRef.current?.getBoundingClientRect();
    const relX = rect ? touch.clientX - rect.left : touch.clientX;
    const relY = rect ? touch.clientY - rect.top : touch.clientY;

    setJoystickOrigin({ x: relX, y: relY });
    joystickOriginRef.current = { x: relX, y: relY };
    setJoystickKnobPos({ x: 0, y: 0 });
    setJoystickActive(true);
    joystickDirRef.current = { x: 0, y: 0, active: true };
  };

  const handleDynamicTouchMove = (e: React.TouchEvent) => {
    if (activeTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === activeTouchIdRef.current) {
        const rect = containerRef.current?.getBoundingClientRect();
        const curX = rect ? touch.clientX - rect.left : touch.clientX;
        const curY = rect ? touch.clientY - rect.top : touch.clientY;

        const dx = curX - joystickOriginRef.current.x;
        const dy = curY - joystickOriginRef.current.y;
        const dist = Math.hypot(dx, dy);
        const maxR = 46;

        if (dist < 4) {
          setJoystickKnobPos({ x: 0, y: 0 });
          joystickDirRef.current = { x: 0, y: 0, active: true };
        } else {
          const clamped = Math.min(dist, maxR);
          const angle = Math.atan2(dy, dx);
          const kx = Math.cos(angle) * clamped;
          const ky = Math.sin(angle) * clamped;

          setJoystickKnobPos({ x: kx, y: ky });
          joystickDirRef.current = {
            x: kx / maxR,
            y: ky / maxR,
            active: true,
          };
        }
        break;
      }
    }
  };

  const handleDynamicTouchEnd = (e: React.TouchEvent) => {
    if (activeTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === activeTouchIdRef.current) {
        activeTouchIdRef.current = null;
        setJoystickActive(false);
        setJoystickKnobPos({ x: 0, y: 0 });
        joystickDirRef.current = { x: 0, y: 0, active: false };
        break;
      }
    }
  };

  const handleVirtualJump = () => {
    if (isRidingCarpetRef.current) {
      isRidingCarpetRef.current = false;
      setIsRidingCarpet(false);
      playerVelRef.current.y = 8.5; // Smooth glider jump off carpet
      isGroundedRef.current = false;
      return;
    }
    if (isGroundedRef.current) {
      playerVelRef.current.y = 8.8; // Snappy Roblox jump impulse
      isGroundedRef.current = false;
      if (!isAudioMuted) SoundEffects.playRewardSound();
    }
  };

  const handleToggleCarpetRide = () => {
    if (isRidingCarpetRef.current) {
      isRidingCarpetRef.current = false;
      setIsRidingCarpet(false);
      playerVelRef.current.y = 7.0;
      isGroundedRef.current = false;
    } else if (nearCarpetRef.current) {
      isRidingCarpetRef.current = true;
      setIsRidingCarpet(true);
      confetti({ particleCount: 35, spread: 70, origin: { y: 0.6 } });
      if (!isAudioMuted) SoundEffects.playRewardSound();
    }
  };

  const playerView = (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden bg-slate-950 font-sans select-none ${
        mobilePlayer || isFullscreen ? 'fixed inset-0 z-[80] h-[100dvh] w-screen' : 'relative rounded-3xl h-[560px] sm:h-[680px] shadow-2xl border-2 border-cyan-400/40'
      }`}
    >
      {/* 3D WebGL Canvas */}
      <canvas ref={canvasRef} aria-label="Dunia Jelajah Cahaya 3D" tabIndex={0} className="w-full h-full block touch-none cursor-grab active:cursor-grabbing outline-none" />
      {rendererError && (
        <div role="alert" className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950 p-5">
          <div className="w-full max-w-xs space-y-4 rounded-2xl border border-cyan-400/40 p-4 text-sm leading-relaxed text-white">
            <h2 className="font-bold text-cyan-300">Jelajah 3D belum tersedia</h2>
            <p>{rendererError}</p>
            {onBackTo2DMap && <button onClick={onBackTo2DMap} className="min-h-12 w-full rounded-xl bg-cyan-400 px-3 py-2 font-bold text-slate-950">Gunakan peta 2D</button>}
          </div>
        </div>
      )}

      {/* TOP HUD BAR */}
      <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-4 flex items-start justify-between gap-2 pointer-events-none z-30">
        {/* Left: Back, Profile & Level Info */}
        <div className="flex min-w-0 max-w-[calc(100%-10rem)] flex-wrap items-center gap-1.5 pointer-events-auto">
          {onBackTo2DMap && (
            <button
              onClick={onBackTo2DMap}
              aria-label="Kembali ke Peta 2D"
              className="world-hud-action min-h-12 min-w-12 px-3 py-1.5 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span className="hidden sm:inline">Peta 2D</span>
            </button>
          )}

          <div role="group" aria-label={`${child.name}, Level ${child.level}`} className="flex items-center gap-1 bg-slate-900/85 border border-white/20 rounded-xl px-1.5 py-1 text-white">
            <span className="text-sm">{child.avatar}</span>
            <div>
              <div className="hidden min-[360px]:block text-xs leading-tight font-bold truncate max-w-[72px] sm:max-w-[110px]">{child.name}</div>
              <div className="text-[10px] text-cyan-300 font-bold">Level {child.level}</div>
            </div>
          </div>

          {/* Stars & Online Peers Counter */}
          <div className="hidden sm:flex items-center gap-1.5 bg-amber-950/80 border border-amber-400/40 rounded-2xl px-2.5 py-1.5 backdrop-blur-md text-amber-200 shadow-lg text-xs font-black">
            <Star size={14} className="fill-amber-400 text-amber-400" />
            <span>{child.totalStars + collectedStarsCount}</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 bg-emerald-950/80 border border-emerald-400/40 rounded-2xl px-2.5 py-1.5 backdrop-blur-md text-emerald-200 shadow-lg text-xs font-black">
            <Users size={14} className="text-emerald-400" />
            <span>{onlineCount} Santri Online</span>
          </div>
        </div>

        {/* Right: Audio, Fullscreen & Controls Info */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() => setIsAudioMuted(!isAudioMuted)}
            aria-label={isAudioMuted ? 'Nyalakan Audio' : 'Bisukan Audio'}
            aria-pressed={isAudioMuted}
            className="world-hud-action w-12 h-12 shrink-0 text-white flex items-center justify-center cursor-pointer"
            title={isAudioMuted ? 'Nyalakan Audio' : 'Bisukan Audio'}
          >
            {isAudioMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <button
            onClick={() => setShowControlsGuide(!showControlsGuide)}
            aria-label="Panduan Kontrol"
            aria-expanded={showControlsGuide}
            className="world-hud-action w-12 h-12 shrink-0 text-cyan-300 flex items-center justify-center cursor-pointer"
            title="Panduan Kontrol"
          >
            <HelpCircle size={18} />
          </button>

          <button
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            aria-pressed={isFullscreen}
            className="world-hud-action w-12 h-12 shrink-0 text-white flex items-center justify-center cursor-pointer"
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        </div>
      </div>

      {/* TOP-RIGHT RADAR MINIMAP OVERLAY */}
      <div className="absolute top-16 right-3 sm:right-4 z-20 pointer-events-auto">
        <div className="relative group">
          <canvas
            ref={minimapCanvasRef}
            width={120}
            height={120}
            className="w-20 h-20 sm:w-[110px] sm:h-[110px] rounded-full shadow-2xl border-2 border-cyan-400/60 bg-slate-950/80 backdrop-blur-md"
          />
          <span className="absolute -bottom-1 inset-x-0 text-center text-[9px] font-black uppercase tracking-wider text-cyan-300 bg-slate-950/90 rounded-full px-1.5 py-0.2 border border-cyan-400/40">
            Radar Peta
          </span>
        </div>
      </div>

      {/* SPEECH BUBBLE OVER PLAYER */}
      {mySpeechBubble && (
        <div className="absolute top-44 inset-x-4 flex justify-center pointer-events-none z-30 animate-in zoom-in duration-150">
          <div className="max-w-full break-words bg-gradient-to-r from-cyan-400 to-teal-400 text-slate-950 font-black text-xs px-4 py-2 rounded-2xl shadow-2xl border-2 border-white ring-2 ring-cyan-400/40">
            💬 {mySpeechBubble}
          </div>
        </div>
      )}

      {/* MAGIC FLYING CARPET INTERACTIVE ACTION BUTTON */}
      {(nearCarpet || isRidingCarpet) && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-35 pointer-events-auto animate-in zoom-in duration-150">
          <button
            onClick={handleToggleCarpetRide}
            className={`min-h-11 px-4 py-2 rounded-2xl font-black text-xs shadow-2xl flex items-center gap-2 cursor-pointer active:scale-95 transition-all border ${
              isRidingCarpet
                ? 'bg-gradient-to-r from-rose-500 to-red-600 text-white border-rose-300 ring-2 ring-rose-400/40'
                : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 border-white ring-2 ring-amber-400/40 animate-bounce'
            }`}
          >
            <span>{isRidingCarpet ? '🪂 Turun Permadani (Spasi)' : '✨ Naik Permadani Terbang (E)'}</span>
          </button>
        </div>
      )}

      {/* LIVE WORLD ACTIVITY & SALAM TICKER */}
      {!mobilePlayer && <div className="absolute bottom-28 left-4 z-20 max-w-[320px] pointer-events-none space-y-1">
        {liveChatLogs.slice(0, 3).map((chat) => (
          <div
            key={chat.id}
            className="bg-slate-950/80 border border-white/15 backdrop-blur-md text-white rounded-xl px-2.5 py-1 text-[11px] shadow-md animate-in fade-in slide-in-from-left duration-200"
          >
            <span className="font-bold text-cyan-300 mr-1.5">[{chat.sender}]:</span>
            <span className="text-slate-200">{chat.text}</span>
          </div>
        ))}
      </div>}

      {/* QUICK SALAM & CHAT BUTTON */}
      <div className={`absolute ${mobilePlayer ? 'top-20 left-3' : 'bottom-6 left-4'} z-20 pointer-events-auto`}>
        <button
          aria-label="Sapa Santri"
          title="Sapa Santri"
          onClick={() => setShowSalamMenu(!showSalamMenu)}
          className={`min-h-12 ${mobilePlayer ? 'min-w-12 px-2.5' : 'px-3.5'} py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-emerald-300/40`}
        >
          <MessageCircle size={16} />
          {!mobilePlayer && <span>Sapa Santri</span>}
        </button>

        {showSalamMenu && createPortal(
          <div role="dialog" aria-modal="true" aria-label="Sapa Santri" className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/80 p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="w-full max-w-sm max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto bg-slate-950 border-2 border-emerald-400/50 rounded-2xl p-3 shadow-2xl space-y-2.5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <span className="text-xs font-black uppercase text-emerald-300 flex items-center gap-1.5">
                <MessageCircle size={14} />
                Sapa Santri Online
              </span>
              <button
                onClick={() => setShowSalamMenu(false)}
                aria-label="Tutup Sapa Santri"
                className="min-w-12 min-h-12 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            {/* Manual Custom Chat Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customChatText.trim()) return;
                handleSendSalam(customChatText.trim());
                setCustomChatText('');
                setShowSalamMenu(false);
              }}
              className="flex items-center gap-1.5 bg-white/10 border border-emerald-400/40 rounded-xl p-1 focus-within:border-emerald-300 transition-colors"
            >
              <input
                type="text"
                value={customChatText}
                onChange={(e) => setCustomChatText(e.target.value)}
                placeholder="Ketik pesan chat manual..."
                aria-label="Pesan untuk santri"
                maxLength={75}
                className="min-w-0 min-h-12 flex-1 bg-transparent px-2.5 py-1 text-base text-white placeholder-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!customChatText.trim()}
                className="min-h-12 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1 cursor-pointer transition-all shrink-0"
              >
                <Send size={12} />
                <span>Kirim</span>
              </button>
            </form>

            {/* Quick Salam Buttons */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 block px-1">Atau pilih pesan cepat:</span>
              <div className="grid grid-cols-1 gap-1 max-h-36 overflow-y-auto pr-1">
                {QUICK_SALAM_LIST.map((salam, idx) => (
                  <button
                    key={idx}
                    onClick={() => { handleSendSalam(salam); setShowSalamMenu(false); }}
                    className="min-h-12 w-full text-left p-2 rounded-xl text-xs font-medium bg-white/5 hover:bg-emerald-500/20 text-slate-200 hover:text-emerald-200 border border-white/5 hover:border-emerald-400/30 transition-all cursor-pointer whitespace-normal break-words"
                  >
                    {salam}
                  </button>
                ))}
              </div>
            </div>
          </div>
          </div>, document.fullscreenElement || document.body
        )}
      </div>

      {/* PROXIMITY INTERACTIVE ACTION BAR (When near a landmark) */}
      {activeNearbyLand && (
        <div className="absolute bottom-40 sm:bottom-7 left-1/2 -translate-x-1/2 z-40 pointer-events-auto w-[calc(100%-2rem)] max-w-[300px] max-h-[40%] overflow-y-auto rounded-2xl">
          <div className="bg-slate-950/95 border border-cyan-400/70 rounded-2xl p-2.5 shadow-lg text-white space-y-2 animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-cyan-400/15 flex items-center justify-center text-sm shrink-0">
                  {activeNearbyLand.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold truncate">{activeNearbyLand.name.split(' (')[0]}</div>
                  <div className="text-[11px] text-cyan-200 truncate">{activeNearbyLand.tagline}</div>
                </div>
              </div>
              <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-full font-bold border border-cyan-400/30">
                {nearbyDistance}m
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onNavigateToLand(activeNearbyLand.destinationTab, activeNearbyLand.destinationSubView)}
                className="min-h-12 py-2 px-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play size={15} />
                <span>Masuk Materi</span>
              </button>

              <button
                onClick={handleOpenIslandChallenge}
                aria-label="Tantangan Pulau"
                className="min-h-12 py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles size={15} className="text-amber-300" />
                <span className="whitespace-nowrap">Tantangan<span className="hidden min-[360px]:inline"> Pulau</span></span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE & TABLET TOUCH VIRTUAL JOYSTICK & JUMP BUTTON (ROBLOX STYLE) */}
      <div className="block lg:hidden">
        {/* Dynamic Left Touch Zone for Floating Joystick */}
        <div
          onTouchStart={handleDynamicTouchStart}
          onTouchMove={handleDynamicTouchMove}
          onTouchEnd={handleDynamicTouchEnd}
          onTouchCancel={handleDynamicTouchEnd}
          className="absolute top-14 bottom-0 left-0 w-1/2 z-10 touch-none select-none pointer-events-auto"
        />

        {/* Floating Joystick Base (spawns under thumb when touched, or rests quietly at bottom-left when idle) */}
        <div
          style={{
            left: joystickActive ? `${joystickOrigin.x}px` : '4.5rem',
            top: joystickActive ? `${joystickOrigin.y}px` : 'calc(100% - 6rem)',
            transform: 'translate(-50%, -50%)',
            opacity: showSalamMenu || showControlsGuide || activeIslandChallenge ? 0 : joystickActive ? 1 : 0.45,
          }}
          className="absolute w-20 h-20 rounded-full bg-slate-950/50 border border-cyan-400/60 flex items-center justify-center transition-opacity pointer-events-none z-30"
        >
          {/* Outer Direction Ring */}
          <div className="absolute inset-1 rounded-full border border-cyan-300/30" />
          {/* Knob */}
          <div
            style={{
              transform: `translate(${joystickKnobPos.x}px, ${joystickKnobPos.y}px)`,
            }}
            className="w-9 h-9 rounded-full bg-cyan-400 border border-white pointer-events-none"
          />
        </div>

        {/* Virtual Jump Button (Bottom Right) */}
        <button
          onTouchStart={handleVirtualJump}
          onClick={handleVirtualJump}
          aria-label="Lompat"
          className="absolute bottom-7 right-5 w-16 h-16 rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 border-2 border-white shadow-2xl flex flex-col items-center justify-center text-white font-black pointer-events-auto active:scale-90 transition-transform z-35 cursor-pointer select-none"
        >
          <span className="text-xl">⬆️</span>
          <span className="text-[9px] uppercase tracking-wider font-extrabold">Lompat</span>
        </button>
      </div>

      {/* CONTROLS GUIDE MODAL */}
      {showControlsGuide && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Panduan kontrol 3D" className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] z-[90] animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-cyan-400/70 rounded-2xl p-3 max-w-[360px] max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto w-full text-white space-y-3 shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="text-xl">🎮</span>
                <h3 className="font-bold text-sm text-cyan-300">Panduan Jelajah 3D</h3>
              </div>
              <button aria-label="Tutup panduan kontrol" onClick={() => setShowControlsGuide(false)} className="min-w-12 min-h-12 shrink-0 flex items-center justify-center text-slate-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <span className="font-bold text-amber-300 block">🖥️ Laptop / Komputer (PC):</span>
                <p className="text-slate-300">• <strong>WASD / Tombol Panah:</strong> Berjalan & Berlari Sesuai Sudut Kamera</p>
                <p className="text-slate-300">• <strong>Spasi:</strong> Lompat & Kontrol Arah di Udara (atau Turun Permadani)</p>
                <p className="text-slate-300">• <strong>Tombol E / Banner:</strong> Naik / Turun Permadani Terbang (saat dekat)</p>
                <p className="text-slate-300">• <strong>Tahan & Geser Mouse:</strong> Putar sudut pandang kamera 360°</p>
                <p className="text-slate-300">• <strong>Scroll Mouse:</strong> Zoom kamera mendekat / menjauh</p>
              </div>

              <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <span className="font-bold text-cyan-300 block">📱 Ponsel & Tablet (Mobile - Roblox Style):</span>
                <p className="text-slate-300">• <strong>Floating Joystick (Kiri):</strong> Sentuh di mana saja di area kiri layar untuk menggerakkan karakter</p>
                <p className="text-slate-300">• <strong>Geser Layar Kanan:</strong> Memutar kamera 360°</p>
                <p className="text-slate-300">• <strong>Cubitan 2 Jari (Pinch):</strong> Zoom kamera mendekat / menjauh</p>
                <p className="text-slate-300">• <strong>Tombol Lompat:</strong> Di kanan bawah dengan kelincahan Roblox</p>
                <p className="text-slate-300">• <strong>Bintang Pelontar:</strong> Injak untuk melompat tinggi!</p>
              </div>
            </div>

            <button
              onClick={() => setShowControlsGuide(false)}
              className="min-h-12 w-full py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs cursor-pointer"
            >
              Mengerti, Lanjutkan Petualangan! ✨
            </button>
          </div>
        </div>, document.fullscreenElement || document.body
      )}

      {/* ISLAND-SPECIFIC EDUCATIONAL 3D CHALLENGE MODAL */}
      {activeIslandChallenge && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Tantangan pulau" className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] z-[90] animate-in fade-in duration-200">
          <div className="bg-slate-950 border border-cyan-400/70 rounded-2xl p-3 max-w-[360px] max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto w-full text-white space-y-3 shadow-xl relative">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl shrink-0">{activeIslandChallenge.islandIcon}</span>
                <div className="min-w-0">
                  <h3 className="font-bold text-[13px] text-cyan-300">Tantangan {activeIslandChallenge.islandTitle.split(' (')[0]}</h3>
                  <span className="text-[10px] text-slate-400 font-bold">{activeIslandChallenge.question.surahInfo}</span>
                </div>
              </div>
              <button aria-label="Tutup tantangan" onClick={() => setActiveIslandChallenge(null)} className="min-w-12 min-h-12 shrink-0 flex items-center justify-center text-slate-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center space-y-1.5">
              <span className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">Pertanyaan Kurikulum Pulau:</span>
              <p className="text-base font-bold text-amber-200 leading-relaxed">{activeIslandChallenge.question.prompt}</p>
              {activeIslandChallenge.question.hint && (
                <span className="text-[10px] text-slate-400 italic block">💡 Petunjuk: {activeIslandChallenge.question.hint}</span>
              )}
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-300 block">Pilih jawaban yang benar:</span>
              <div className="grid grid-cols-1 gap-2">
                {activeIslandChallenge.question.choices.map((choice, cIdx) => (
                  <button
                    key={cIdx}
                    disabled={challengeFeedback !== null}
                    onClick={() => handleAnswerChallenge(cIdx)}
                    className="min-h-12 px-3 py-2 rounded-xl bg-white/10 hover:bg-cyan-500/20 border border-white/15 hover:border-cyan-400 text-left font-bold text-sm transition-all cursor-pointer flex items-center justify-between"
                  >
                    <span className="text-slate-100">{choice}</span>
                    <span className="text-[10px] font-sans font-bold text-cyan-300 bg-white/10 px-2 py-0.5 rounded-full shrink-0 ml-2">
                      Pilihan {String.fromCharCode(65 + cIdx)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {challengeFeedback === 'correct' && (
              <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-400 text-center text-xs font-black text-emerald-300 animate-in zoom-in-95">
                🎉 Mumtaz! Jawabanmu benar & ilmu Al-Qur'anmu bertambah (+2 Bintang & +10 XP)!
              </div>
            )}

            {challengeFeedback === 'wrong' && (
              <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400 text-center text-xs font-bold text-rose-300 animate-in shake">
                Kurang tepat! Yuk cermati lagi petunjuk materinya ya santri shalih/ah.
              </div>
            )}
          </div>
        </div>, document.fullscreenElement || document.body
      )}
    </div>
  );
  return mobilePlayer ? createPortal(playerView, document.body) : playerView;
};
