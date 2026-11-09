import React, { useEffect, useRef, useState } from 'react';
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

// 25 Active Indonesian Santri Bots distributed across islands and central plaza
const SIMULATED_SANTRI_PEERS: Array<{ id: string; name: string; avatar: string; city: string; x: number; z: number }> = [
  { id: 'peer-sim-1', name: 'Fatimah', avatar: '🧕', city: 'Surabaya', x: -14, z: 12 },
  { id: 'peer-sim-2', name: 'Zaid', avatar: '👦', city: 'Bandung', x: 18, z: -15 },
  { id: 'peer-sim-3', name: 'Aisyah', avatar: '👧', city: 'Jakarta', x: -22, z: -18 },
  { id: 'peer-sim-4', name: 'Umar', avatar: '👳', city: 'Yogyakarta', x: 12, z: 24 },
  { id: 'peer-sim-5', name: 'Hasan', avatar: '🧒', city: 'Medan', x: -8, z: -28 },
  { id: 'peer-sim-6', name: 'Maryam', avatar: '🌸', city: 'Solo', x: 26, z: 8 },
  { id: 'peer-sim-7', name: 'Ibrahim', avatar: '🧑', city: 'Makassar', x: -32, z: 2 },
  { id: 'peer-sim-8', name: 'Khadijah', avatar: '🧕', city: 'Padang', x: 4, z: -35 },
  { id: 'peer-sim-9', name: 'Bilal', avatar: '👳', city: 'Aceh', x: 30, z: -26 },
  { id: 'peer-sim-10', name: 'Zahra', avatar: '👧', city: 'Palembang', x: -26, z: 28 },
  { id: 'peer-sim-11', name: 'Hamzah', avatar: '👦', city: 'Semarang', x: 8, z: 36 },
  { id: 'peer-sim-12', name: 'Nuha', avatar: '🌸', city: 'Malang', x: -38, z: -12 },
  { id: 'peer-sim-13', name: 'Yusuf', avatar: '🧒', city: 'Banjarmasin', x: 20, z: 32 },
  { id: 'peer-sim-14', name: 'Salma', avatar: '🧕', city: 'Pontianak', x: -18, z: -36 },
  { id: 'peer-sim-15', name: 'Ali', avatar: '👦', city: 'Samarinda', x: 35, z: 16 },
  { id: 'peer-sim-16', name: 'Safiyyah', avatar: '👧', city: 'Balikpapan', x: -4, z: 42 },
  { id: 'peer-sim-17', name: 'Thariq', avatar: '👳', city: 'Mataram', x: -42, z: 18 },
  { id: 'peer-sim-18', name: 'Hafsah', avatar: '🌸', city: 'Denpasar', x: 28, z: -38 },
  { id: 'peer-sim-19', name: 'Lukman', avatar: '🧑', city: 'Manado', x: -12, z: 44 },
  { id: 'peer-sim-20', name: 'Ruqayyah', avatar: '🧕', city: 'Ambon', x: 38, z: -6 },
  { id: 'peer-sim-21', name: 'Idris', avatar: '🧒', city: 'Jayapura', x: -36, z: -24 },
  { id: 'peer-sim-22', name: 'Zainab', avatar: '👧', city: 'Cirebon', x: 16, z: -44 },
  { id: 'peer-sim-23', name: 'Salman', avatar: '👦', city: 'Banda Aceh', x: -28, z: -40 },
  { id: 'peer-sim-24', name: 'Halimah', avatar: '🌸', city: 'Bogor', x: 42, z: 22 },
  { id: 'peer-sim-25', name: 'Raihan', avatar: '👳', city: 'Surakarta', x: -6, z: 6 },
];

// 32 Curated World Exploration Waypoints across all biomes, paths, and landmarks
const WORLD_EXPLORATION_WAYPOINTS: WorldWaypoint[] = [
  // 10 Island Biome Entrances & Discovery Plazas (Radius ~38m)
  { x: 0, z: 38, name: 'Danau Tilawah' },
  { x: 22.3, z: 30.7, name: 'Bukit Ziadah' },
  { x: 36.1, z: 11.7, name: 'Lembah Murojaah' },
  { x: 36.1, z: -11.7, name: 'Gua Gema' },
  { x: 22.3, z: -30.7, name: 'Desa Iqra' },
  { x: 0, z: -38, name: 'Hutan Tajwid' },
  { x: -22.3, z: -30.7, name: 'Sungai Mushaf' },
  { x: -36.1, z: -11.7, name: 'Kebun Bahasa' },
  { x: -36.1, z: 11.7, name: 'Perpustakaan Hikmah' },
  { x: -22.3, z: 30.7, name: 'Tenda Kisah' },
  // Central Plaza & Grand Mosque Dome
  { x: 0, z: 4, name: 'Plaza Utara' },
  { x: 4, z: 0, name: 'Plaza Timur' },
  { x: 0, z: -4, name: 'Plaza Selatan' },
  { x: -4, z: 0, name: 'Plaza Barat' },
  { x: 3.5, z: 3.5, name: 'Pancuran Zamzam' },
  { x: -3.5, z: -3.5, name: 'Taman Pelataran' },
  // Sector 54 deg: Scenic Meadow Pond & Footbridge
  { x: 18, z: 13, name: 'Jembatan Danau' },
  { x: 15, z: 11, name: 'Tepi Danau Rumput' },
  { x: 21, z: 15, name: 'Batu Sungai Sejuk' },
  // Sector 126 deg: Hill 2 Campground
  { x: 24.0, z: -12.5, name: 'Api Unggun Santri' },
  { x: 18.5, z: -13.5, name: 'Meja Piknik Kayu' },
  { x: 23.5, z: -18.0, name: 'Teras Kabin Cemara' },
  { x: 28.5, z: -21.0, name: 'Van Safari Santri' },
  // Sector 306 deg: Hill 3 Watchtower Knoll
  { x: -22.65, z: 16.46, name: 'Menara Pandang' },
  { x: -18.5, z: 13.5, name: 'Kaki Bukit Menara' },
  // Sector 18 deg: Hill 1 Whispering Terraces
  { x: 8.65, z: 26.63, name: 'Teras Dzikir' },
  { x: 11.5, z: 23.5, name: 'Gazebo Puncak' },
  // 4 Dedicated Trampoline Playgrounds (Isolated in clear meadows)
  { x: 22.0, z: 0.0, name: 'Bintang Pelontar Timur', isTrampoline: true },
  { x: 13.5, z: -18.5, name: 'Bintang Pelontar Selatan', isTrampoline: true },
  { x: -18.5, z: -13.5, name: 'Bintang Pelontar Barat Daya', isTrampoline: true },
  { x: -22.0, z: 0.0, name: 'Bintang Pelontar Barat', isTrampoline: true },
];

const QUICK_SALAM_LIST = [
  'Assalamu’alaikum! 🌟',
  'Alhamdulillah! 🤲',
  'Ayo Murojaah bareng! 📖',
  'Siapa mau kuis pulau ini? ⚔️',
  'Barakallahu fiik! ✨',
  'Semangat belajar Al-Qur’an! 🕌',
  'Yuk kumpulkan bintang ilmu! ⭐',
  'Masya Allah indah sekali! 🌈',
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

  // Central Plaza Gazebo & Zamzam Fountain area (radius < 17)
  const distCenter = Math.hypot(x, z);
  if (distCenter < 2.4) {
    elevation = Math.max(elevation, 0.40);
  } else if (distCenter < 11) {
    elevation = Math.max(elevation, 0.10);
  } else if (distCenter < 17.5) {
    elevation = Math.max(elevation, 0.09);
  }

  // Hill 1: Whispering Terraces at (8.65, 26.63) - Sector 18 deg
  const dHill1 = Math.hypot(x - 8.65, z - 26.63);
  if (dHill1 < 4.8) {
    elevation = Math.max(elevation, 1.1);
  } else if (dHill1 < 6.8) {
    elevation = Math.max(elevation, ((6.8 - dHill1) / 2.0) * 1.1);
  }

  // Hill 2: Campground & Timber Cabin at (22.65, -16.46) - Sector 126 deg
  const dHill2 = Math.hypot(x - 22.65, z - (-16.46));
  if (dHill2 < 4.8) {
    elevation = Math.max(elevation, 1.0);
  } else if (dHill2 < 6.8) {
    elevation = Math.max(elevation, ((6.8 - dHill2) / 2.0) * 1.0);
  }

  // Hill 3: Watchtower Knoll at (-22.65, 16.46) - Sector 306 deg
  const dHill3 = Math.hypot(x - (-22.65), z - 16.46);
  if (dHill3 < 5.0) {
    elevation = Math.max(elevation, 1.2);
  } else if (dHill3 < 7.2) {
    elevation = Math.max(elevation, ((7.2 - dHill3) / 2.2) * 1.2);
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
  const [activeNearbyLand, setActiveNearbyLand] = useState<WorldLand | null>(null);
  const [nearbyDistance, setNearbyDistance] = useState<number>(999);
  const [collectedStarsCount, setCollectedStarsCount] = useState<number>(0);
  const [onlineCount, setOnlineCount] = useState<number>(SIMULATED_SANTRI_PEERS.length + 1);
  const [liveChatLogs, setLiveChatLogs] = useState<Array<{ sender: string; text: string; id: string }>>([
    { id: 'msg-0', sender: 'Ustadz AI', text: 'Selamat datang di Semesta 3D Santri! Jelajahi bioma Al-Qur\'an dan temukan bintang ilmu.' },
  ]);
  const [mySpeechBubble, setMySpeechBubble] = useState<string | null>(null);
  const [showControlsGuide, setShowControlsGuide] = useState(false);
  const [showSalamMenu, setShowSalamMenu] = useState(false);
  const [customChatText, setCustomChatText] = useState('');
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [activeIslandChallenge, setActiveIslandChallenge] = useState<{
    islandTitle: string;
    islandIcon: string;
    question: IslandChallengeQuestion;
  } | null>(null);
  const [challengeFeedback, setChallengeFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [nearCarpet, setNearCarpet] = useState(false);
  const [isRidingCarpet, setIsRidingCarpet] = useState(false);
  const nearCarpetRef = useRef(false);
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
  const handleToggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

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

    // Friendly simulated peer replies
    setTimeout(() => {
      const randomPeer = SIMULATED_SANTRI_PEERS[Math.floor(Math.random() * SIMULATED_SANTRI_PEERS.length)];
      const replies = ['Wa’alaikumussalam! 🙏', 'Alhamdulillah berkah! ✨', 'Ayo kita ke Hutan Tajwid! 🌳', 'Semangat murojaah! 📖', 'Masya Allah semangat! 🌟'];
      const reply = replies[Math.floor(Math.random() * replies.length)];
      setLiveChatLogs((prev) => [
        { id: `reply-${Date.now()}`, sender: randomPeer.name, text: reply },
        ...prev.slice(0, 5),
      ]);
    }, 1800);

    setShowSalamMenu(false);
  };

  // Start island-specific challenge tailored to current land
  const handleOpenIslandChallenge = () => {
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
    if (!activeIslandChallenge) return;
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
      setTimeout(() => setChallengeFeedback(null), 1500);
    }
  };

  // -------------------------------------------------------------
  // THREE.JS INITIALIZATION & ANIMATION ENGINE
  // -------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let isDisposed = false;
    let animFrameId: number;

    // 1. Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#bae6fd');
    scene.fog = new THREE.FogExp2('#dbeafe', 0.0055);

    const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 450);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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

    // 3. Floating Stylized Puffy Clouds (ZuperVerse aesthetic)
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

    // 4. Ground Island (Polyfork Stylized Low-Poly Paper-Cut Floating Diorama Island)
    const groundGeo = new THREE.CylinderGeometry(76, 82, 5, 24);
    const groundMat = new THREE.MeshLambertMaterial({ color: '#557a2b', flatShading: true });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -2.5;
    ground.receiveShadow = true;
    scene.add(ground);

    // Island Earth base rock underside (Low-Poly Mountain Bedrock)
    const rockBaseGeo = new THREE.ConeGeometry(80, 26, 18);
    rockBaseGeo.rotateX(Math.PI);
    const rockBaseMat = new THREE.MeshLambertMaterial({ color: '#684a28', flatShading: true });
    const rockBase = new THREE.Mesh(rockBaseGeo, rockBaseMat);
    rockBase.position.y = -17.5;
    scene.add(rockBase);

    // Polyfork Stepped Hill Knolls (Strategically Repositioned to Angular Bisectors to Never Obstruct Paths)
    // Hill Plateau 1: Whispering Terraces (Sector 18 deg between Path 0 & Path 1)
    const hill1 = new THREE.Mesh(
      new THREE.CylinderGeometry(4.8, 6.8, 1.1, 8),
      new THREE.MeshLambertMaterial({ color: '#65a30d', flatShading: true })
    );
    hill1.position.set(8.65, 0.55, 26.63);
    hill1.receiveShadow = true;
    scene.add(hill1);

    // Stone Bench & Flowering Grove on Hill 1
    const terraceBench = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.35, 0.8),
      new THREE.MeshLambertMaterial({ color: '#94a3b8', flatShading: true })
    );
    terraceBench.position.set(8.65, 1.25, 26.63);
    scene.add(terraceBench);

    // Hill Plateau 2: Campground & Lake Shore Knoll (Sector 126 deg between Path 3 & Path 4)
    const hill2 = new THREE.Mesh(
      new THREE.CylinderGeometry(4.8, 6.8, 1.0, 8),
      new THREE.MeshLambertMaterial({ color: '#84cc16', flatShading: true })
    );
    hill2.position.set(22.65, 0.50, -16.46);
    hill2.receiveShadow = true;
    scene.add(hill2);

    // Hill Plateau 3: Watchtower Knoll (Sector 306 deg between Path 8 & Path 9)
    const hill3 = new THREE.Mesh(
      new THREE.CylinderGeometry(5.0, 7.2, 1.2, 8),
      new THREE.MeshLambertMaterial({ color: '#65a30d', flatShading: true })
    );
    hill3.position.set(-22.65, 0.60, 16.46);
    hill3.receiveShadow = true;
    scene.add(hill3);

    // Polyfork Diorama Feature: Wooden Lookout Watchtower perched cleanly on Hill Plateau 3
    const towerGroup = new THREE.Group();
    towerGroup.position.set(-22.65, 1.2, 16.46);
    const stiltMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
    for (let c = -1; c <= 1; c += 2) {
      for (let r = -1; r <= 1; r += 2) {
        const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.2, 0.3), stiltMat);
        stilt.position.set(c * 1.5, 2.6, r * 1.5);
        towerGroup.add(stilt);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 3.6), new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true }));
    deck.position.y = 5.2;
    towerGroup.add(deck);

    // Timber railing around deck
    for (let s = -1; s <= 1; s += 2) {
      const railH = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.12), stiltMat);
      railH.position.set(0, 5.8, s * 1.7);
      towerGroup.add(railH);
      const railV = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 3.6), stiltMat);
      railV.position.set(s * 1.7, 5.8, 0);
      towerGroup.add(railV);
    }

    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.7, 1.9, 4), new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true }));
    towerRoof.position.y = 7.1;
    towerRoof.rotation.y = Math.PI / 4;
    towerGroup.add(towerRoof);
    scene.add(towerGroup);

    // Polyfork Diorama Feature: Cozy Timber Log Cabin on Hill Plateau 2
    const cabinGroup = new THREE.Group();
    cabinGroup.position.set(23.5, 1.0, -18.0);
    cabinGroup.rotation.y = -2.2; // Facing toward plaza

    // Timber porch deck with steps
    const cabinDeck = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.35, 5.8),
      new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
    );
    cabinDeck.position.y = 0.18;
    cabinGroup.add(cabinDeck);

    // Cabin main log body
    const cabinWalls = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 3.4, 4.4),
      new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
    );
    cabinWalls.position.set(0, 1.9, -0.4);
    cabinWalls.castShadow = true;
    cabinGroup.add(cabinWalls);

    // Pitched gabled paper roof
    const cabinRoof = new THREE.Mesh(
      new THREE.ConeGeometry(4.4, 2.4, 4),
      new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true })
    );
    cabinRoof.position.set(0, 4.5, -0.4);
    cabinRoof.rotation.y = Math.PI / 4;
    cabinGroup.add(cabinRoof);

    // Dormer roof window
    const dormer = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.9, 1.0),
      new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
    );
    dormer.position.set(0, 4.2, 1.2);
    cabinGroup.add(dormer);

    // Front porch timber railings & posts
    const porchRailL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 1.6), stiltMat);
    porchRailL.position.set(-2.5, 0.8, 1.8);
    cabinGroup.add(porchRailL);

    const porchRailR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 1.6), stiltMat);
    porchRailR.position.set(2.5, 0.8, 1.8);
    cabinGroup.add(porchRailR);

    // Stone Chimney with low-poly smoke puff
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 4.2, 0.8),
      new THREE.MeshLambertMaterial({ color: '#64748b', flatShading: true })
    );
    chimney.position.set(-1.8, 3.4, -1.8);
    cabinGroup.add(chimney);

    const smoke1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.35, 0),
      new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, flatShading: true })
    );
    smoke1.position.set(-1.8, 5.8, -1.8);
    cabinGroup.add(smoke1);

    const smoke2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.48, 0),
      new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.70, flatShading: true })
    );
    smoke2.position.set(-1.6, 6.7, -1.8);
    cabinGroup.add(smoke2);

    // Stacked firewood logs beside porch
    const firewoodMat = new THREE.MeshLambertMaterial({ color: '#451a03', flatShading: true });
    for (let fw = 0; fw < 4; fw++) {
      const woodLog = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 5), firewoodMat);
      woodLog.position.set(3.1, 0.35 + (fw % 2) * 0.22, -0.6 + Math.floor(fw / 2) * 0.28);
      woodLog.rotation.z = Math.PI / 2;
      cabinGroup.add(woodLog);
    }
    scene.add(cabinGroup);

    // Polyfork Diorama Feature: Retro Santri Safari Camper Van (Parked near Hill 2)
    const vanGroup = new THREE.Group();
    vanGroup.position.set(28.5, 0, -21.0);
    vanGroup.rotation.y = -2.1;

    // Van lower body (Sage Green)
    const vanLower = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.0, 4.2),
      new THREE.MeshLambertMaterial({ color: '#65a30d', flatShading: true })
    );
    vanLower.position.y = 0.85;
    vanLower.castShadow = true;
    vanGroup.add(vanLower);

    // Van upper body with windows (Warm Cream)
    const vanUpper = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.9, 3.9),
      new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
    );
    vanUpper.position.y = 1.75;
    vanGroup.add(vanUpper);

    // Pop-up roof camper tent top (Tan/Amber)
    const vanRoofPop = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.35, 2.8),
      new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true })
    );
    vanRoofPop.position.set(0, 2.35, -0.2);
    vanGroup.add(vanRoofPop);

    // Windshield (Dark Sky Blue Glass)
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.65, 0.12),
      new THREE.MeshLambertMaterial({ color: '#0284c7', flatShading: true })
    );
    windshield.position.set(0, 1.75, 1.95);
    vanGroup.add(windshield);

    // 4 Wheels
    const tireMat = new THREE.MeshLambertMaterial({ color: '#1e293b', flatShading: true });
    const hubMat = new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true });
    [
      [-1.15, 0.38, 1.2],
      [1.15, 0.38, 1.2],
      [-1.15, 0.38, -1.2],
      [1.15, 0.38, -1.2],
    ].forEach(([wx, wy, wz]) => {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 8), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, wy, wz);
      vanGroup.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.30, 7), hubMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, wy, wz);
      vanGroup.add(hub);
    });

    // Front Round Headlights (Glowing Golden)
    for (let hl = -1; hl <= 1; hl += 2) {
      const headlight = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.1, 7),
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 0.8,
          flatShading: true,
        })
      );
      headlight.rotation.x = Math.PI / 2;
      headlight.position.set(hl * 0.75, 0.85, 2.12);
      vanGroup.add(headlight);
    }
    scene.add(vanGroup);

    // Polyfork Diorama Feature: Timber Picnic Table on Hill 2 Campground
    const picnicGroup = new THREE.Group();
    picnicGroup.position.set(18.5, 1.0, -13.5);
    picnicGroup.rotation.y = -2.1;

    const picnicTableTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.12, 1.3),
      new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
    );
    picnicTableTop.position.y = 0.95;
    picnicGroup.add(picnicTableTop);

    const tableLegs = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.9, 0.16),
      new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
    );
    tableLegs.position.y = 0.45;
    picnicGroup.add(tableLegs);

    for (let bn = -1; bn <= 1; bn += 2) {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.09, 0.45),
        new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
      );
      bench.position.set(0, 0.52, bn * 1.05);
      picnicGroup.add(bench);
    }
    scene.add(picnicGroup);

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

    scene.add(centerGroup);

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

      // Distinctive 3D Models for Every Biome matching exact WORLD_LANDS IDs:
      if (land.id === 'iqra_village') {
        // 1. Desa Iqra: Rumah Panggung Kayu Low-Poly + Monolit Alif Kertas Emas (Polyfork Aesthetic)
        const houseGeo = new THREE.BoxGeometry(5.2, 3.8, 5.2);
        const house = new THREE.Mesh(
          houseGeo,
          new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true })
        );
        house.position.y = 1.9;
        house.castShadow = true;
        landGroup.add(house);

        // Low-poly paper pitched roof
        const roofGeo = new THREE.ConeGeometry(4.4, 2.6, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(
          roofGeo,
          new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true })
        );
        roof.position.y = 5.1;
        landGroup.add(roof);

        // Paper Alif Obelisk in soft gold
        const alifStone = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 3.6, 0.55),
          new THREE.MeshStandardMaterial({
            color: '#fef08a',
            emissive: '#f59e0b',
            emissiveIntensity: 0.4,
            flatShading: true,
          })
        );
        alifStone.position.set(3.4, 1.8, 2.2);
        landGroup.add(alifStone);

        // Wooden fence post
        const fencePost = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 1.4, 3.2),
          new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
        );
        fencePost.position.set(-3.2, 0.7, 0);
        landGroup.add(fencePost);
      } else if (land.id === 'tajwid_forest') {
        // 2. Hutan Tajwid: 4 Pohon Pinus Kertas 3-Tier + Lentera Hukum Tartil
        const tajwidColors = ['#ef4444', '#22c55e', '#eab308', '#38bdf8'];
        for (let t = 0; t < 4; t++) {
          const ta = (t / 4) * Math.PI * 2;
          const tx = Math.sin(ta) * 2.8;
          const tz = Math.cos(ta) * 2.8;
          const treeGroup = new THREE.Group();
          treeGroup.position.set(tx, 0, tz);

          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.32, 2.8, 6),
            new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
          );
          trunk.position.y = 1.4;
          treeGroup.add(trunk);

          // 3-tier low-poly paper pine tiers
          const tier1 = new THREE.Mesh(
            new THREE.ConeGeometry(1.6, 1.4, 6),
            new THREE.MeshLambertMaterial({ color: '#166534', flatShading: true })
          );
          tier1.position.y = 2.4;
          treeGroup.add(tier1);

          const tier2 = new THREE.Mesh(
            new THREE.ConeGeometry(1.3, 1.3, 6),
            new THREE.MeshLambertMaterial({ color: '#15803d', flatShading: true })
          );
          tier2.position.y = 3.3;
          treeGroup.add(tier2);

          const tier3 = new THREE.Mesh(
            new THREE.ConeGeometry(0.9, 1.1, 6),
            new THREE.MeshLambertMaterial({ color: '#22c55e', flatShading: true })
          );
          tier3.position.y = 4.1;
          treeGroup.add(tier3);

          // Glowing Tartil Lantern
          const tartilOrb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.32),
            new THREE.MeshStandardMaterial({
              color: tajwidColors[t],
              emissive: tajwidColors[t],
              emissiveIntensity: 0.65,
              flatShading: true,
            })
          );
          tartilOrb.position.set(0.6, 2.2, 0.4);
          treeGroup.add(tartilOrb);

          landGroup.add(treeGroup);
        }
      } else if (land.id === 'recitation_lake') {
        // 3. Danau Tilawah: Polyfork Campground & Lake Centerpiece
        // Sandy beach shore rim in warm beige paper
        const sandShore = new THREE.Mesh(
          new THREE.CylinderGeometry(6.4, 6.4, 0.16, 16),
          new THREE.MeshLambertMaterial({ color: '#fef3c7', flatShading: true })
        );
        sandShore.position.y = 0.08;
        landGroup.add(sandShore);

        // Soft blue faceted paper lake bed
        const lake = new THREE.Mesh(
          new THREE.CylinderGeometry(5.4, 5.4, 0.24, 16),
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

        // 4 Timber stilt pilings extending into water
        const stiltMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [
          [-0.75, 1.6],
          [0.75, 1.6],
          [-0.75, -0.6],
          [0.75, -0.6],
        ].forEach(([px, pz]) => {
          const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.6, 6), stiltMat);
          stilt.position.set(px, 0.12, pz);
          jettyGroup.add(stilt);
        });
        landGroup.add(jettyGroup);

        // Moored Low-Poly Wooden Rowboat (Polyfork Campground & Lake reference)
        const boatGroup = new THREE.Group();
        boatGroup.position.set(2.1, 0.22, 2.4);
        boatGroup.rotation.y = 0.28;

        // Boat hull
        const boatHull = new THREE.Mesh(
          new THREE.BoxGeometry(1.3, 0.5, 2.6),
          new THREE.MeshLambertMaterial({ color: '#f59e0b', flatShading: true })
        );
        boatGroup.add(boatHull);

        // Dark wood rim gunwale
        const boatRim = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.12, 2.7),
          new THREE.MeshLambertMaterial({ color: '#92400e', flatShading: true })
        );
        boatRim.position.y = 0.26;
        boatGroup.add(boatRim);

        // Interior seat bench
        const boatBench = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.1, 0.5),
          new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
        );
        boatBench.position.y = 0.14;
        boatGroup.add(boatBench);

        // 2 Light-wood oars resting on boat
        const oarMat = new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true });
        const oar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 5), oarMat);
        oar1.position.set(-0.6, 0.35, 0.1);
        oar1.rotation.z = 0.5;
        oar1.rotation.x = 0.3;
        boatGroup.add(oar1);

        const oar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 5), oarMat);
        oar2.position.set(0.6, 0.35, -0.1);
        oar2.rotation.z = -0.5;
        oar2.rotation.x = -0.3;
        boatGroup.add(oar2);

        landGroup.add(boatGroup);

        // Water lily pads (floating on water surface)
        const lilyMat = new THREE.MeshLambertMaterial({ color: '#22c55e', flatShading: true });
        [
          [-2.2, 1.2],
          [-1.5, 2.6],
          [-3.0, -0.4],
        ].forEach(([lx, lz]) => {
          const lily = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 7), lilyMat);
          lily.position.set(lx, 0.26, lz);
          landGroup.add(lily);
        });

        // Shoreline river stones (low-poly dodecahedrons)
        const shoreRockMat = new THREE.MeshLambertMaterial({ color: '#94a3b8', flatShading: true });
        [
          [-4.2, 2.2, 0.4],
          [-3.6, 3.4, 0.32],
          [3.8, -1.2, 0.45],
          [4.4, 0.8, 0.35],
          [-2.8, -3.8, 0.42],
        ].forEach(([rx, rz, rScale]) => {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rScale, 0), shoreRockMat);
          rock.position.set(rx, rScale * 0.6, rz);
          landGroup.add(rock);
        });

        // Polyfork Paper Reeds & Cattails
        const reedStemMat = new THREE.MeshLambertMaterial({ color: '#15803d', flatShading: true });
        const reedTopMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        [
          [3.5, 1.8],
          [3.8, 2.3],
          [-3.6, 0.6],
          [-3.9, 1.1],
        ].forEach(([cx, cz]) => {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.3, 5), reedStemMat);
          stem.position.set(cx, 0.65, cz);
          landGroup.add(stem);
          const top = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.35, 6), reedTopMat);
          top.position.set(cx, 1.25, cz);
          landGroup.add(top);
        });

        // Open Qari Gazebo Pavilion with 6 wooden pillars and hexagonal paper roof
        const gazeboGroup = new THREE.Group();
        gazeboGroup.position.set(0, 0, -1.2);

        const pillarMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });
        for (let gp = 0; gp < 6; gp++) {
          const gpa = (gp / 6) * Math.PI * 2;
          const gpx = Math.sin(gpa) * 1.8;
          const gpz = Math.cos(gpa) * 1.8;
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), pillarMat);
          pillar.position.set(gpx, 1.2, gpz);
          gazeboGroup.add(pillar);
        }

        const gazeboRoof = new THREE.Mesh(
          new THREE.ConeGeometry(2.5, 1.8, 6),
          new THREE.MeshLambertMaterial({ color: '#047857', flatShading: true })
        );
        gazeboRoof.position.y = 3.2;
        gazeboGroup.add(gazeboRoof);

        const goldFinial = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28),
          new THREE.MeshStandardMaterial({
            color: '#fef08a',
            emissive: '#f59e0b',
            emissiveIntensity: 0.6,
            flatShading: true,
          })
        );
        goldFinial.position.y = 4.2;
        gazeboGroup.add(goldFinial);

        landGroup.add(gazeboGroup);
      } else if (land.id === 'memory_mountain') {
        // 4. Bukit Ziadah: Stepped Low-Poly Paper Mountain Terraces (Polyfork Style)
        const terraceColors = ['#78716c', '#a8a29e', '#d6d3d1'];
        for (let s = 0; s < 3; s++) {
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(6.8 - s * 1.8, 1.3, 6.8 - s * 1.8),
            new THREE.MeshLambertMaterial({ color: terraceColors[s], flatShading: true })
          );
          step.position.y = 0.65 + s * 1.25;
          step.castShadow = true;
          landGroup.add(step);
        }
        const obelisk = new THREE.Mesh(
          new THREE.ConeGeometry(0.85, 2.4, 4),
          new THREE.MeshStandardMaterial({
            color: '#fbbf24',
            emissive: '#f59e0b',
            emissiveIntensity: 0.5,
            flatShading: true,
          })
        );
        obelisk.position.y = 5.0;
        landGroup.add(obelisk);
      } else if (land.id === 'moon_valley') {
        // 5. Lembah Murojaah: Bulan Sabit Kertas + Kristal Murojaah
        const moonBase = new THREE.Mesh(
          new THREE.CylinderGeometry(3.6, 4, 0.8, 12),
          new THREE.MeshLambertMaterial({ color: '#312e81', flatShading: true })
        );
        moonBase.position.y = 0.4;
        landGroup.add(moonBase);

        const crescentC = new THREE.Mesh(
          new THREE.TorusGeometry(1.8, 0.35, 6, 18, Math.PI * 1.4),
          new THREE.MeshStandardMaterial({
            color: '#e0e7ff',
            emissive: '#818cf8',
            emissiveIntensity: 0.5,
            flatShading: true,
          })
        );
        crescentC.position.set(0, 3.0, 0);
        crescentC.rotation.z = Math.PI * 0.2;
        landGroup.add(crescentC);
      } else if (land.id === 'echo_cave') {
        // 6. Gua Gema: Lengkungan Gua Batu Akustik + Kristal Makhraj
        const caveArch = new THREE.Mesh(
          new THREE.TorusGeometry(3.6, 1.4, 6, 12, Math.PI),
          new THREE.MeshLambertMaterial({ color: '#475569', flatShading: true })
        );
        caveArch.position.set(0, 1.8, 0);
        caveArch.rotation.z = Math.PI;
        landGroup.add(caveArch);

        const crysMat = new THREE.MeshStandardMaterial({
          color: '#a855f7',
          emissive: '#7e22ce',
          emissiveIntensity: 0.5,
          flatShading: true,
        });
        const crys1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.0, 5), crysMat);
        crys1.position.set(-1.6, 1, 0);
        const crys2 = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.4, 5), crysMat);
        crys2.position.set(1.6, 1.2, 0);
        landGroup.add(crys1);
        landGroup.add(crys2);
      } else if (land.id === 'quran_river') {
        // 7. Sungai Mushaf: Aliran Sungai Biru + Jembatan Kayu + Mushaf 3D Kertas Terbuka
        const stream = new THREE.Mesh(
          new THREE.BoxGeometry(8, 0.22, 3.2),
          new THREE.MeshStandardMaterial({
            color: '#38bdf8',
            roughness: 0.15,
            transparent: true,
            opacity: 0.92,
            flatShading: true,
          })
        );
        stream.position.y = 0.12;
        landGroup.add(stream);

        // Timber arched footbridge
        const bridge = new THREE.Mesh(
          new THREE.TorusGeometry(2.5, 0.5, 6, 12, Math.PI),
          new THREE.MeshLambertMaterial({ color: '#b45309', flatShading: true })
        );
        bridge.position.set(0, 0.4, 0);
        bridge.rotation.z = Math.PI;
        landGroup.add(bridge);

        const mushafGroup = new THREE.Group();
        mushafGroup.position.set(0, 3.0, 0);
        const page1 = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.1, 1.2),
          new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
        );
        page1.position.x = -0.8;
        page1.rotation.z = 0.25;
        const page2 = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.1, 1.2),
          new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
        );
        page2.position.x = 0.8;
        page2.rotation.z = -0.25;
        mushafGroup.add(page1);
        mushafGroup.add(page2);
        landGroup.add(mushafGroup);
      } else if (land.id === 'word_garden') {
        // 8. Kebun Bahasa: Taman Bunga Mufradat + Pohon Kurma Rendah Kertas
        for (let fb = 0; fb < 5; fb++) {
          const fa = (fb / 5) * Math.PI * 2;
          const flower = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.65, 0),
            new THREE.MeshLambertMaterial({
              color: fb % 2 === 0 ? '#f43f5e' : '#fbbf24',
              flatShading: true,
            })
          );
          flower.position.set(Math.sin(fa) * 2.6, 0.55, Math.cos(fa) * 2.6);
          landGroup.add(flower);
        }
        const centerPalm = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.38, 3.8, 6),
          new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true })
        );
        centerPalm.position.y = 1.9;
        landGroup.add(centerPalm);
        const palmLeaves = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.8, 0),
          new THREE.MeshLambertMaterial({ color: '#15803d', flatShading: true })
        );
        palmLeaves.position.y = 4.0;
        landGroup.add(palmLeaves);
      } else if (land.id === 'wisdom_library') {
        // 9. Perpustakaan Hikmah: Paviliun Marmer Putih Klasik + Kubah Zamrud Kertas
        const libBase = new THREE.Mesh(
          new THREE.BoxGeometry(5.8, 0.9, 4.8),
          new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
        );
        libBase.position.y = 0.45;
        landGroup.add(libBase);

        for (let col = -2; col <= 2; col += 2) {
          const cMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.24, 3.2, 6),
            new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true })
          );
          cMesh.position.set(col, 2.0, 1.8);
          landGroup.add(cMesh);
        }
        const emDome = new THREE.Mesh(
          new THREE.ConeGeometry(2.4, 2.0, 8),
          new THREE.MeshStandardMaterial({
            color: '#059669',
            roughness: 0.3,
            flatShading: true,
          })
        );
        emDome.position.y = 3.8;
        landGroup.add(emDome);
      } else if (land.id === 'story_camp') {
        // 10. Tenda Kisah: Polyfork A-Frame Paper Tent + Api Unggun Kertas Batu
        const tentGroup = new THREE.Group();
        tentGroup.position.set(0, 0, -0.6);

        // A-Frame Paper Tent (Polyfork reference style)
        const tentGeo = new THREE.ConeGeometry(3.4, 3.2, 4);
        tentGeo.rotateY(Math.PI / 4);
        const tent = new THREE.Mesh(
          tentGeo,
          new THREE.MeshLambertMaterial({ color: '#fffbeb', flatShading: true })
        );
        tent.position.y = 1.6;
        tentGroup.add(tent);

        // Tent doorway flap in warm orange
        const tentFlap = new THREE.Mesh(
          new THREE.ConeGeometry(1.4, 1.8, 4),
          new THREE.MeshLambertMaterial({ color: '#f97316', flatShading: true })
        );
        tentFlap.position.set(0, 0.9, 1.4);
        tentFlap.rotateY(Math.PI / 4);
        tentGroup.add(tentFlap);

        landGroup.add(tentGroup);

        // Campfire encircled by 8 river stones
        const fireStones = new THREE.Group();
        fireStones.position.set(0, 0, 2.6);
        const stoneMat = new THREE.MeshLambertMaterial({ color: '#64748b', flatShading: true });
        for (let st = 0; st < 8; st++) {
          const sta = (st / 8) * Math.PI * 2;
          const stx = Math.sin(sta) * 1.1;
          const stz = Math.cos(sta) * 1.1;
          const sMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
          sMesh.position.set(stx, 0.14, stz);
          fireStones.add(sMesh);
        }

        const fire = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55),
          new THREE.MeshStandardMaterial({
            color: '#f97316',
            emissive: '#ea580c',
            emissiveIntensity: 0.9,
            flatShading: true,
          })
        );
        fire.position.y = 0.42;
        fireStones.add(fire);
        landGroup.add(fireStones);
      }

      // Polyfork Rustic Wooden Signpost planted at Biome Entrance (Eye-level y=1.65 - Zero HUD Overlap)
      const entranceR = 36.5;
      const postX = Math.sin(angle) * entranceR + Math.cos(angle) * 2.2;
      const postZ = Math.cos(angle) * entranceR - Math.sin(angle) * 2.2;
      const postElevation = getTerrainElevation(postX, postZ);

      const signpostGroup = new THREE.Group();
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
        bCtx.fillText(`${land.icon} ${land.name.split(' (')[0]}`, 160, 56);

        // Arabic Name
        bCtx.fillStyle = '#047857';
        bCtx.font = 'bold 20px sans-serif';
        bCtx.fillText(land.arabicName || 'بِسْمِ اللَّهِ', 160, 96);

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

    // 11. DYNAMIC AUTHENTIC ROBLOX BLOCKY SANTRI PLAYER AVATAR (Faceless, No Cones, Pure Blocky Style)
    const isFemaleAvatar = ['👧', '🧕', '👩', '🌸'].includes(child.avatar);
    const isParentMode = ['🧑', '🧔', '🧓', '👩', '👨'].includes(child.avatar);
    const isTurban = child.avatar === '👳';

    const playerGroup = new THREE.Group();
    playerGroup.position.set(0, 0, 5);

    // Warm beige & soft skin tone for faceless storybook aesthetic
    const playerSkinColor = isFemaleAvatar ? '#fed7aa' : '#fef08a';

    // Head: Clean Rectangular Blocky Head (0.82 x 0.82 x 0.80)
    const headMat = new THREE.MeshLambertMaterial({
      color: playerSkinColor,
      flatShading: true,
    });
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 0.82, 0.80),
      headMat
    );
    head.position.y = 2.45;
    head.castShadow = true;
    playerGroup.add(head);

    // Headwear: Authentic Indonesian Peci Hitam Beludru / Hijab Syar'i (ZERO POINTY CONES)
    if (isFemaleAvatar) {
      // Authentic Roblox Hijab Syar'i (Blocky Hood Box + Soft Face Window + Shoulder Draped Mantle)
      const hijabMat = new THREE.MeshLambertMaterial({ color: '#0d9488', flatShading: true });
      const mantleMat = new THREE.MeshLambertMaterial({ color: '#0f766e', flatShading: true });

      const hijabHood = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.90, 0.88),
        hijabMat
      );
      hijabHood.position.set(0, 2.50, -0.02);
      hijabHood.castShadow = true;
      playerGroup.add(hijabHood);

      // Face opening reveal
      const faceWindow = new THREE.Mesh(
        new THREE.BoxGeometry(0.70, 0.68, 0.12),
        headMat
      );
      faceWindow.position.set(0, 2.44, 0.40);
      playerGroup.add(faceWindow);

      // Shoulder Draped Khimar Mantle
      const hijabMantle = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.42, 0.78),
        mantleMat
      );
      hijabMantle.position.set(0, 1.86, 0.02);
      hijabMantle.castShadow = true;
      playerGroup.add(hijabMantle);
    } else if (isTurban) {
      const turban = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.38, 0.90),
        new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true })
      );
      turban.position.set(0, 2.82, 0);
      playerGroup.add(turban);
    } else {
      // 3D Indonesian Peci Hitam Beludru Santri (Rectangular Box with Gold Trim)
      const peciMat = new THREE.MeshLambertMaterial({ color: '#0f172a', flatShading: true });
      const peciRimMat = new THREE.MeshLambertMaterial({ color: '#f59e0b', flatShading: true });

      const peci = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.36, 0.84),
        peciMat
      );
      peci.position.set(0, 2.84, 0);
      peci.castShadow = true;
      playerGroup.add(peci);

      const peciRim = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.08, 0.86),
        peciRimMat
      );
      peciRim.position.set(0, 2.67, 0);
      playerGroup.add(peciRim);
    }

    // Torso: Clean Rectangular Baju Koko (1.08 x 1.22 x 0.58)
    const torsoPlainMat = new THREE.MeshLambertMaterial({
      color: isFemaleAvatar ? '#fdf4ff' : '#fffbeb',
      flatShading: true,
    });
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 1.22, 0.58),
      torsoPlainMat
    );
    torso.position.y = 1.45;
    torso.castShadow = true;
    playerGroup.add(torso);

    // Koko Placket / Golden Embroidery Buttons
    const placket = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.10, 0.04),
      new THREE.MeshLambertMaterial({ color: isFemaleAvatar ? '#cbd5e1' : '#f59e0b', flatShading: true })
    );
    placket.position.set(0, 1.45, 0.30);
    playerGroup.add(placket);

    // Waist Sash
    const waistSash = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.16, 0.62),
      new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true })
    );
    waistSash.position.y = 0.92;
    playerGroup.add(waistSash);

    // Arms: Articulated Limbs with Shoulder Pivot Groups for Walking Animation
    const armPlainMat = torsoPlainMat;
    const handMat = headMat;

    // Left Arm Pivot & Meshes
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.72, 1.95, 0);
    const leftArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 1.05, 0.36),
      armPlainMat
    );
    leftArmMesh.position.set(0, -0.48, 0);
    leftArmMesh.castShadow = true;
    const leftHandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.28, 0.32),
      handMat
    );
    leftHandMesh.position.set(0, -1.02, 0);
    leftArmPivot.add(leftArmMesh);
    leftArmPivot.add(leftHandMesh);
    playerGroup.add(leftArmPivot);

    // Right Arm Pivot & Meshes
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.72, 1.95, 0);
    const rightArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 1.05, 0.36),
      armPlainMat
    );
    rightArmMesh.position.set(0, -0.48, 0);
    rightArmMesh.castShadow = true;
    const rightHandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.28, 0.32),
      handMat
    );
    rightHandMesh.position.set(0, -1.02, 0);
    rightArmPivot.add(rightArmMesh);
    rightArmPivot.add(rightHandMesh);
    playerGroup.add(rightArmPivot);

    // Legs: Two Distinct Articulated Block Legs (Roblox Style) with Hip Pivots
    const legPlainMat = new THREE.MeshLambertMaterial({
      color: isFemaleAvatar ? '#0f766e' : '#047857',
      flatShading: true,
    });
    const shoeMat = new THREE.MeshLambertMaterial({ color: '#78350f', flatShading: true });

    // Left Leg Pivot
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.27, 0.92, 0);
    const leftLegMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.92, 0.44),
      legPlainMat
    );
    leftLegMesh.position.set(0, -0.46, 0);
    leftLegMesh.castShadow = true;
    const leftShoeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.18, 0.56),
      shoeMat
    );
    leftShoeMesh.position.set(0, -0.88, 0.05);
    leftLegPivot.add(leftLegMesh);
    leftLegPivot.add(leftShoeMesh);
    playerGroup.add(leftLegPivot);

    // Right Leg Pivot
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.27, 0.92, 0);
    const rightLegMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.92, 0.44),
      legPlainMat
    );
    rightLegMesh.position.set(0, -0.46, 0);
    rightLegMesh.castShadow = true;
    const rightShoeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.18, 0.56),
      shoeMat
    );
    rightShoeMesh.position.set(0, -0.88, 0.05);
    rightLegPivot.add(rightLegMesh);
    rightLegPivot.add(rightShoeMesh);
    playerGroup.add(rightLegPivot);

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
    playerGroup.add(nameSprite);

    scene.add(playerGroup);

    // Ground Drop Shadow for Player (Soft Storybook Shadow)
    const shadowGeo = new THREE.CircleGeometry(0.75, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
    const playerShadow = new THREE.Mesh(shadowGeo, shadowMat);
    playerShadow.position.y = 0.03;
    scene.add(playerShadow);

    // 12. Create Peer Meshes Group for Online Santri (Faceless Low-Poly Papercraft Model for 250+ Concurrency)
    const peersGroup = new THREE.Group();
    scene.add(peersGroup);

    // Reusable Shared Textures for 25+ Bots & Peers
    const sharedBoyKokoTex = createPaperKokoTexture(false, '#fffbeb');
    const sharedGirlGamisTex = createPaperKokoTexture(true, '#fdf4ff');
    const sharedBoySarungTex = createPaperSarungTexture(false, '#0369a1');
    const sharedGirlSarungTex = createPaperSarungTexture(true, '#0f766e');

    // Reusable Shared Geometries (Authentic Roblox Blocky Figurine Models - NO CONES)
    const sharedTorsoGeo = new THREE.BoxGeometry(1.08, 1.22, 0.58);
    const sharedHeadGeo = new THREE.BoxGeometry(0.82, 0.82, 0.80);
    const sharedPeciGeo = new THREE.BoxGeometry(0.86, 0.36, 0.84);
    const sharedPeciRimGeo = new THREE.BoxGeometry(0.88, 0.08, 0.86);
    const sharedHijabHoodGeo = new THREE.BoxGeometry(0.92, 0.90, 0.88);
    const sharedHijabMantleGeo = new THREE.BoxGeometry(1.22, 0.42, 0.78);
    const sharedArmGeo = new THREE.BoxGeometry(0.36, 1.05, 0.36);
    const sharedLegGeo = new THREE.BoxGeometry(0.42, 0.92, 0.44);
    const sharedShoeGeo = new THREE.BoxGeometry(0.44, 0.18, 0.56);
    const sharedDropShadowGeo = new THREE.CircleGeometry(0.65, 12);
    sharedDropShadowGeo.rotateX(-Math.PI / 2);
    const sharedShoeMat = new THREE.MeshLambertMaterial({ color: 0x78350f, flatShading: true });

    // LOD Level 1 (Distance 28m - 60m): Lightweight single box avatar
    const sharedLodGeo = new THREE.BoxGeometry(0.85, 2.2, 0.55);
    // LOD Level 2 (Distance 60m - 115m): Ultra-low single octahedron beacon
    const sharedMarkerGeo = new THREE.OctahedronGeometry(0.45);

    // Reusable Palette Materials
    const sharedBoyPlainTorsoMat = new THREE.MeshLambertMaterial({ color: 0xfffbeb, flatShading: true });
    const sharedGirlPlainTorsoMat = new THREE.MeshLambertMaterial({ color: 0xfdf4ff, flatShading: true });
    const sharedBoyTorsoFrontMat = new THREE.MeshLambertMaterial({ map: sharedBoyKokoTex, flatShading: true });
    const sharedGirlTorsoFrontMat = new THREE.MeshLambertMaterial({ map: sharedGirlGamisTex, flatShading: true });
    const sharedBoyTorsoMats = [sharedBoyPlainTorsoMat, sharedBoyPlainTorsoMat, sharedBoyPlainTorsoMat, sharedBoyPlainTorsoMat, sharedBoyTorsoFrontMat, sharedBoyPlainTorsoMat];
    const sharedGirlTorsoMats = [sharedGirlPlainTorsoMat, sharedGirlPlainTorsoMat, sharedGirlPlainTorsoMat, sharedGirlPlainTorsoMat, sharedGirlTorsoFrontMat, sharedGirlPlainTorsoMat];

    // Faceless Head Skin Materials without mouth and eyes (Reflective, dignified papercraft aesthetic)
    const sharedBoyHeadSkinMat = new THREE.MeshLambertMaterial({ color: 0xfef08a, flatShading: true });
    const sharedGirlHeadSkinMat = new THREE.MeshLambertMaterial({ color: 0xfed7aa, flatShading: true });

    const sharedBoySarungFrontMat = new THREE.MeshLambertMaterial({ map: sharedBoySarungTex, flatShading: true });
    const sharedGirlSarungFrontMat = new THREE.MeshLambertMaterial({ map: sharedGirlSarungTex, flatShading: true });
    const sharedBoySarungPlainMat = new THREE.MeshLambertMaterial({ color: 0x0369a1, flatShading: true });
    const sharedGirlSarungPlainMat = new THREE.MeshLambertMaterial({ color: 0x0f766e, flatShading: true });
    const sharedBoyLegMats = [sharedBoySarungPlainMat, sharedBoySarungPlainMat, sharedBoySarungPlainMat, sharedBoySarungPlainMat, sharedBoySarungFrontMat, sharedBoySarungPlainMat];
    const sharedGirlLegMats = [sharedGirlSarungPlainMat, sharedGirlSarungPlainMat, sharedGirlSarungPlainMat, sharedGirlSarungPlainMat, sharedGirlSarungFrontMat, sharedGirlSarungPlainMat];

    const sharedHijabMat = new THREE.MeshLambertMaterial({ color: 0x0d9488, flatShading: true });
    const sharedHijabMantleMat = new THREE.MeshLambertMaterial({ color: 0x0f766e, flatShading: true });
    const sharedPeciMat = new THREE.MeshLambertMaterial({ color: 0x0f172a, flatShading: true });
    const sharedPeciRimMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b, flatShading: true });
    const sharedPeerShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
    const sharedLodFemaleMat = new THREE.MeshLambertMaterial({ color: 0x14b8a6, flatShading: true });
    const sharedLodMaleMat = new THREE.MeshLambertMaterial({ color: 0x0284c7, flatShading: true });
    const sharedMarkerMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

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

      // Detailed Tier (< 28m) - Authentic Roblox Blocky Figurine Model
      const detailedGroup = new THREE.Group();

      const pTorso = new THREE.Mesh(sharedTorsoGeo, isPeerFemale ? sharedGirlPlainTorsoMat : sharedBoyPlainTorsoMat);
      pTorso.position.y = 1.45;
      detailedGroup.add(pTorso);

      // Faceless Head without mouth and eyes
      const pHead = new THREE.Mesh(sharedHeadGeo, isPeerFemale ? sharedGirlHeadSkinMat : sharedBoyHeadSkinMat);
      pHead.position.y = 2.45;
      detailedGroup.add(pHead);

      if (isPeerFemale) {
        // Blocky Hijab Hood (ZERO CONES)
        const pHijab = new THREE.Mesh(sharedHijabHoodGeo, sharedHijabMat);
        pHijab.position.set(0, 2.50, -0.02);
        detailedGroup.add(pHijab);

        const pMantle = new THREE.Mesh(sharedHijabMantleGeo, sharedHijabMantleMat);
        pMantle.position.set(0, 1.86, 0.02);
        detailedGroup.add(pMantle);
      } else {
        const pPeci = new THREE.Mesh(sharedPeciGeo, sharedPeciMat);
        pPeci.position.set(0, 2.84, 0);
        detailedGroup.add(pPeci);

        const pRim = new THREE.Mesh(sharedPeciRimGeo, sharedPeciRimMat);
        pRim.position.set(0, 2.67, 0);
        detailedGroup.add(pRim);
      }

      // Arms with Shoulder Joint Pivots for Walking Pendulum Animation
      const pLeftArmPivot = new THREE.Group();
      pLeftArmPivot.position.set(-0.72, 1.95, 0);
      const pLeftArm = new THREE.Mesh(sharedArmGeo, isPeerFemale ? sharedGirlPlainTorsoMat : sharedBoyPlainTorsoMat);
      pLeftArm.position.y = -0.48;
      pLeftArmPivot.add(pLeftArm);
      detailedGroup.add(pLeftArmPivot);

      const pRightArmPivot = new THREE.Group();
      pRightArmPivot.position.set(0.72, 1.95, 0);
      const pRightArm = new THREE.Mesh(sharedArmGeo, isPeerFemale ? sharedGirlPlainTorsoMat : sharedBoyPlainTorsoMat);
      pRightArm.position.y = -0.48;
      pRightArmPivot.add(pRightArm);
      detailedGroup.add(pRightArmPivot);

      // Legs with Hip Joint Pivots for Walking Pendulum Animation (resting flush at y=0)
      const pLeftLegPivot = new THREE.Group();
      pLeftLegPivot.position.set(-0.27, 0.92, 0);
      const pLeftLeg = new THREE.Mesh(sharedLegGeo, isPeerFemale ? sharedGirlLegMats : sharedBoyLegMats);
      pLeftLeg.position.y = -0.46;
      const pLeftShoe = new THREE.Mesh(sharedShoeGeo, sharedShoeMat);
      pLeftShoe.position.set(0, -0.88, 0.05);
      pLeftLegPivot.add(pLeftLeg);
      pLeftLegPivot.add(pLeftShoe);
      detailedGroup.add(pLeftLegPivot);

      const pRightLegPivot = new THREE.Group();
      pRightLegPivot.position.set(0.27, 0.92, 0);
      const pRightLeg = new THREE.Mesh(sharedLegGeo, isPeerFemale ? sharedGirlLegMats : sharedBoyLegMats);
      pRightLeg.position.y = -0.46;
      const pRightShoe = new THREE.Mesh(sharedShoeGeo, sharedShoeMat);
      pRightShoe.position.set(0, -0.88, 0.05);
      pRightLegPivot.add(pRightLeg);
      pRightLegPivot.add(pRightShoe);
      detailedGroup.add(pRightLegPivot);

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
        pCtx.font = 'bold 22px sans-serif';
        pCtx.textAlign = 'center';
        pCtx.fillText(`${avatar} ${name} (${city})`, 150, 43);
      }
      const pSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(pCanvas) }));
      pSprite.position.set(0, 3.55, 0);
      pSprite.scale.set(3.2, 0.78, 1);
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
        leftArmPivot: pLeftArmPivot,
        rightArmPivot: pRightArmPivot,
        leftLegPivot: pLeftLegPivot,
        rightLegPivot: pRightLegPivot,
      };
    };

    // Initialize 25 active Indonesian santri bot peers with Autonomous Waypoint Exploration
    SIMULATED_SANTRI_PEERS.forEach((sp, idx) => {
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
    setOnlineCount(SIMULATED_SANTRI_PEERS.length + 1);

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
          if (!isAudioMuted) SoundEffects.playRewardSound();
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
          if (!isAudioMuted) SoundEffects.playRewardSound();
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
            setOnlineCount(peersMapRef.current.size + 1);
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
    const syncServerPresence = async () => {
      if (isDisposed) return;
      try {
        const res = await fetch('/api/world3d/presence', {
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
          }),
        });
        if (res.ok) {
          const json = await res.json();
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

            setOnlineCount(peersMapRef.current.size + 1);
          }
        }
      } catch {}
    };

    const serverPresenceInterval = setInterval(syncServerPresence, 1600);
    syncServerPresence();

    // 15. Main 60 FPS Render & Animation Loop
    const clock = new THREE.Clock();
    let walkCycle = 0;
    let broadcastTimer = 0;
    let botSalamTimer = 0;

    const animate = () => {
      if (isDisposed) return;
      animFrameId = requestAnimationFrame(animate);

      const dt = Math.min(clock.getDelta(), 0.1);
      const time = clock.getElapsedTime();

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
        // Screen Right points to the right on screen: (cos(yaw), -sin(yaw))
        const forwardX = Math.sin(camYaw);
        const forwardZ = Math.cos(camYaw);
        const rightX = Math.cos(camYaw);
        const rightZ = -Math.sin(camYaw);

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
        leftLegPivot.rotation.x = Math.sin(walkCycle) * 0.65;
        rightLegPivot.rotation.x = -Math.sin(walkCycle) * 0.65;
        leftArmPivot.rotation.x = -Math.sin(walkCycle) * 0.55;
        rightArmPivot.rotation.x = Math.sin(walkCycle) * 0.55;
      } else {
        const brakeRate = isGroundedRef.current ? 14 : 7;
        playerVelRef.current.x = THREE.MathUtils.lerp(playerVelRef.current.x, 0, dt * brakeRate);
        playerVelRef.current.z = THREE.MathUtils.lerp(playerVelRef.current.z, 0, dt * brakeRate);
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, dt * 10);
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, dt * 10);
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, 0, dt * 10);
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, 0, dt * 10);
      }

      // Authentic Roblox Jump Air Pose
      if (!isGroundedRef.current) {
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -2.5, dt * 16);
        rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -2.5, dt * 16);
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0.4, dt * 16);
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, -0.4, dt * 16);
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
          if (!isAudioMuted) SoundEffects.playRewardSound();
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

      playerGroup.position.set(playerPosRef.current.x, playerPosRef.current.y, playerPosRef.current.z);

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
            if (!isAudioMuted) SoundEffects.playRewardSound();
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
        if (peerId.startsWith('peer-sim-') && peer.aiState) {
          const ai = peer.aiState;
          const idx = parseInt(peerId.replace('peer-sim-', ''), 10) || 1;

          if (ai.mode === 'walking') {
            const dx = ai.waypoint.x - peer.x;
            const dz = ai.waypoint.z - peer.z;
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

              // Animate Peer Limbs (Pendulum swing)
              if (peer.leftLegPivot && peer.rightLegPivot && peer.leftArmPivot && peer.rightArmPivot) {
                const peerWalk = time * 11 + idx * 1.3;
                peer.leftLegPivot.rotation.x = Math.sin(peerWalk) * 0.65;
                peer.rightLegPivot.rotation.x = -Math.sin(peerWalk) * 0.65;
                peer.leftArmPivot.rotation.x = -Math.sin(peerWalk) * 0.55;
                peer.rightArmPivot.rotation.x = Math.sin(peerWalk) * 0.55;
              }
            } else {
              // Arrived at destination waypoint!
              if (ai.waypoint.isTrampoline) {
                ai.mode = 'bouncing';
                ai.bouncesRemaining = 3 + (idx % 3);
                ai.bounceTimer = 0;
              } else {
                ai.mode = 'idle';
                ai.idleTimer = 3.5 + (idx % 5) * 1.2;
              }
            }
          } else if (ai.mode === 'idle') {
            ai.idleTimer -= dt;
            peer.rotY += Math.sin(time * 1.5 + idx) * 0.015; // subtle looking around
            peer.isJumping = false;

            if (peer.leftLegPivot && peer.rightLegPivot && peer.leftArmPivot && peer.rightArmPivot) {
              peer.leftLegPivot.rotation.x = THREE.MathUtils.lerp(peer.leftLegPivot.rotation.x, 0, dt * 8);
              peer.rightLegPivot.rotation.x = THREE.MathUtils.lerp(peer.rightLegPivot.rotation.x, 0, dt * 8);
              peer.leftArmPivot.rotation.x = THREE.MathUtils.lerp(peer.leftArmPivot.rotation.x, 0, dt * 8);
              peer.rightArmPivot.rotation.x = THREE.MathUtils.lerp(peer.rightArmPivot.rotation.x, 0, dt * 8);
            }

            if (ai.idleTimer <= 0) {
              let nextWp = WORLD_EXPLORATION_WAYPOINTS[Math.floor(Math.random() * WORLD_EXPLORATION_WAYPOINTS.length)];
              while (nextWp.name === ai.waypoint.name) {
                nextWp = WORLD_EXPLORATION_WAYPOINTS[Math.floor(Math.random() * WORLD_EXPLORATION_WAYPOINTS.length)];
              }
              ai.waypoint = nextWp;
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
                ai.mode = 'walking';
              }
            }
          }
        }

        if (peer.mesh) {
          const dist = Math.hypot(peer.x - px, peer.z - pz);
          if (dist > 115) {
            peer.mesh.visible = false;
          } else if (dist > 60) {
            peer.mesh.visible = true;
            if (peer.detailedGroup) peer.detailedGroup.visible = false;
            if (peer.lodMesh) peer.lodMesh.visible = false;
            if (peer.markerMesh) peer.markerMesh.visible = true;
          } else if (dist > 26) {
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
          } else if (peer.isJumping) {
            bounceY = 1.2;
          }
          peer.mesh.position.set(peer.x, botElevation + bounceY, peer.z);
          peer.mesh.rotation.y = peer.rotY;
        }
      });

      // Autonomous periodic bot salam in live chat (every ~11s)
      botSalamTimer += dt;
      if (botSalamTimer > 11) {
        botSalamTimer = 0;
        const randomBot = SIMULATED_SANTRI_PEERS[Math.floor(Math.random() * SIMULATED_SANTRI_PEERS.length)];
        const randomSalam = QUICK_SALAM_LIST[Math.floor(Math.random() * QUICK_SALAM_LIST.length)];
        setLiveChatLogs((prev) => [
          {
            id: `bot-chat-${Date.now()}`,
            sender: `${randomBot.name} (${randomBot.city})`,
            text: randomSalam,
          },
          ...prev.slice(0, 5),
        ]);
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
    };

    animFrameId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animFrameId);
      clearInterval(serverPresenceInterval);
      window.removeEventListener('resize', handleResize);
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
      renderer.dispose();
    };
  }, [child.id, child.name, child.avatar, companion.species, isAudioMuted]);

  // Roblox Dynamic Floating Touch Joystick State
  const [joystickActive, setJoystickActive] = useState(false);
  const [joystickOrigin, setJoystickOrigin] = useState({ x: 0, y: 0 });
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

        const dx = curX - joystickOrigin.x;
        const dy = curY - joystickOrigin.y;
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

  return (
    <div
      ref={containerRef}
      className={`relative w-full rounded-3xl overflow-hidden bg-slate-950 font-sans select-none ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen w-screen' : 'h-[620px] sm:h-[680px] shadow-2xl border-2 border-cyan-400/40'
      }`}
    >
      {/* 3D WebGL Canvas */}
      <canvas ref={canvasRef} className="w-full h-full block touch-none cursor-grab active:cursor-grabbing outline-none" />

      {/* TOP HUD BAR */}
      <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-4 flex items-center justify-between pointer-events-none z-30">
        {/* Left: Back, Profile & Level Info */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {onBackTo2DMap && (
            <button
              onClick={onBackTo2DMap}
              className="min-h-11 px-3 py-1.5 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 backdrop-blur-md shadow-lg cursor-pointer active:scale-95 transition-all"
            >
              <ArrowLeft size={16} />
              <span className="hidden sm:inline">Peta 2D</span>
            </button>
          )}

          <div className="flex items-center gap-2 bg-slate-900/85 border border-white/20 rounded-2xl px-3 py-1.5 backdrop-blur-md text-white shadow-lg">
            <span className="text-base">{child.avatar}</span>
            <div>
              <div className="text-xs font-black truncate max-w-[90px] sm:max-w-[130px]">{child.name}</div>
              <div className="text-[10px] text-cyan-300 font-bold">Level {child.level}</div>
            </div>
          </div>

          {/* Stars & Online Peers Counter */}
          <div className="flex items-center gap-1.5 bg-amber-950/80 border border-amber-400/40 rounded-2xl px-2.5 py-1.5 backdrop-blur-md text-amber-200 shadow-lg text-xs font-black">
            <Star size={14} className="fill-amber-400 text-amber-400" />
            <span>{child.totalStars + collectedStarsCount}</span>
          </div>

          <div className="flex items-center gap-1.5 bg-emerald-950/80 border border-emerald-400/40 rounded-2xl px-2.5 py-1.5 backdrop-blur-md text-emerald-200 shadow-lg text-xs font-black">
            <Users size={14} className="text-emerald-400" />
            <span>{onlineCount} Santri Online</span>
          </div>
        </div>

        {/* Right: Audio, Fullscreen & Controls Info */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() => setIsAudioMuted(!isAudioMuted)}
            className="w-10 h-10 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-white/20 text-white flex items-center justify-center backdrop-blur-md shadow-lg cursor-pointer active:scale-95 transition-all"
            title={isAudioMuted ? 'Nyalakan Audio' : 'Bisukan Audio'}
          >
            {isAudioMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <button
            onClick={() => setShowControlsGuide(!showControlsGuide)}
            className="w-10 h-10 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-white/20 text-cyan-300 flex items-center justify-center backdrop-blur-md shadow-lg cursor-pointer active:scale-95 transition-all"
            title="Panduan Kontrol"
          >
            <HelpCircle size={18} />
          </button>

          <button
            onClick={handleToggleFullscreen}
            className="w-10 h-10 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-white/20 text-white flex items-center justify-center backdrop-blur-md shadow-lg cursor-pointer active:scale-95 transition-all"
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
            className="w-[95px] h-[95px] sm:w-[110px] sm:h-[110px] rounded-full shadow-2xl border-2 border-cyan-400/60 bg-slate-950/80 backdrop-blur-md"
          />
          <span className="absolute -bottom-1 inset-x-0 text-center text-[9px] font-black uppercase tracking-wider text-cyan-300 bg-slate-950/90 rounded-full px-1.5 py-0.2 border border-cyan-400/40">
            Radar Peta
          </span>
        </div>
      </div>

      {/* SPEECH BUBBLE OVER PLAYER */}
      {mySpeechBubble && (
        <div className="absolute top-28 inset-x-0 flex justify-center pointer-events-none z-30 animate-in zoom-in duration-150">
          <div className="bg-gradient-to-r from-cyan-400 to-teal-400 text-slate-950 font-black text-xs px-4 py-2 rounded-2xl shadow-2xl border-2 border-white ring-2 ring-cyan-400/40">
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
      <div className="absolute bottom-24 sm:bottom-28 left-3 sm:left-4 z-20 max-w-[260px] sm:max-w-[320px] pointer-events-none space-y-1">
        {liveChatLogs.slice(0, 3).map((chat) => (
          <div
            key={chat.id}
            className="bg-slate-950/80 border border-white/15 backdrop-blur-md text-white rounded-xl px-2.5 py-1 text-[11px] shadow-md animate-in fade-in slide-in-from-left duration-200"
          >
            <span className="font-bold text-cyan-300 mr-1.5">[{chat.sender}]:</span>
            <span className="text-slate-200">{chat.text}</span>
          </div>
        ))}
      </div>

      {/* QUICK SALAM & CHAT BUTTON */}
      <div className="absolute bottom-24 sm:bottom-6 left-3 sm:left-4 z-20 pointer-events-auto">
        <button
          onClick={() => setShowSalamMenu(!showSalamMenu)}
          className="min-h-11 px-3.5 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-black text-xs shadow-lg flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all border border-emerald-300/40"
        >
          <MessageCircle size={16} />
          <span>Sapa Santri 💬</span>
        </button>

        {showSalamMenu && (
          <div className="absolute bottom-12 left-0 w-72 sm:w-80 bg-slate-950/95 border-2 border-emerald-400/50 rounded-2xl p-3 shadow-2xl backdrop-blur-xl space-y-2.5 z-40 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
              <span className="text-xs font-black uppercase text-emerald-300 flex items-center gap-1.5">
                <MessageCircle size={14} />
                Sapa Santri Online
              </span>
              <button
                onClick={() => setShowSalamMenu(false)}
                className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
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
                maxLength={75}
                className="flex-1 bg-transparent px-2.5 py-1 text-xs text-white placeholder-slate-400 focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                disabled={!customChatText.trim()}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1 cursor-pointer transition-all shrink-0"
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
                    onClick={() => handleSendSalam(salam)}
                    className="w-full text-left p-1.5 rounded-xl text-xs font-medium bg-white/5 hover:bg-emerald-500/20 text-slate-200 hover:text-emerald-200 border border-white/5 hover:border-emerald-400/30 transition-all cursor-pointer truncate"
                  >
                    {salam}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* PROXIMITY INTERACTIVE ACTION BAR (When near a landmark) */}
      {activeNearbyLand && (
        <div className="absolute bottom-6 sm:bottom-7 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-30 pointer-events-auto max-w-md w-full">
          <div className="bg-gradient-to-r from-slate-950/95 via-cyan-950/95 to-slate-950/95 border-2 border-cyan-400 rounded-3xl p-3.5 sm:p-4 shadow-[0_15px_40px_rgba(8,185,239,0.35)] backdrop-blur-xl text-white space-y-2.5 animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-cyan-400/20 border border-cyan-400/40 flex items-center justify-center text-2xl shrink-0">
                  {activeNearbyLand.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black truncate">{activeNearbyLand.name}</div>
                  <div className="text-[11px] text-cyan-300 font-bold truncate">{activeNearbyLand.tagline}</div>
                </div>
              </div>
              <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-full font-bold border border-cyan-400/30">
                {nearbyDistance}m
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => onNavigateToLand(activeNearbyLand.destinationTab, activeNearbyLand.destinationSubView)}
                className="min-h-11 py-2 px-3 rounded-2xl bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 hover:from-cyan-300 hover:to-teal-300 text-slate-950 font-black text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <Play size={15} />
                <span>Masuk Materi 🚪</span>
              </button>

              <button
                onClick={handleOpenIslandChallenge}
                className="min-h-11 py-2 px-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-black text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <Sparkles size={15} className="text-amber-300" />
                <span>Tantangan Pulau ⚔️</span>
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
          className="absolute top-14 bottom-0 left-0 w-1/2 z-30 touch-none select-none pointer-events-auto"
        />

        {/* Floating Joystick Base (spawns under thumb when touched, or rests quietly at bottom-left when idle) */}
        <div
          style={{
            left: joystickActive ? `${joystickOrigin.x}px` : '4.5rem',
            top: joystickActive ? `${joystickOrigin.y}px` : 'calc(100% - 6rem)',
            transform: 'translate(-50%, -50%)',
            opacity: joystickActive ? 1 : 0.45,
          }}
          className="absolute w-24 h-24 rounded-full bg-slate-950/70 border-2 border-cyan-400/60 backdrop-blur-md flex items-center justify-center transition-opacity pointer-events-none shadow-2xl z-30"
        >
          {/* Outer Direction Ring */}
          <div className="absolute inset-1 rounded-full border border-cyan-300/30" />
          {/* Knob */}
          <div
            style={{
              transform: `translate(${joystickKnobPos.x}px, ${joystickKnobPos.y}px)`,
            }}
            className="w-11 h-11 rounded-full bg-gradient-to-tr from-cyan-400 to-teal-400 border-2 border-white shadow-lg pointer-events-none"
          />
        </div>

        {/* Virtual Jump Button (Bottom Right) */}
        <button
          onTouchStart={handleVirtualJump}
          onClick={handleVirtualJump}
          className="absolute bottom-7 right-5 w-16 h-16 rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 border-2 border-white shadow-2xl flex flex-col items-center justify-center text-white font-black pointer-events-auto active:scale-90 transition-transform z-35 cursor-pointer select-none"
        >
          <span className="text-xl">⬆️</span>
          <span className="text-[9px] uppercase tracking-wider font-extrabold">Lompat</span>
        </button>
      </div>

      {/* CONTROLS GUIDE MODAL */}
      {showControlsGuide && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-slate-900 border-2 border-cyan-400 rounded-3xl p-5 max-w-sm w-full text-white space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🎮</span>
                <h3 className="font-black text-sm text-cyan-300">Panduan Kontrol 3D Roblox Style</h3>
              </div>
              <button onClick={() => setShowControlsGuide(false)} className="text-slate-400 hover:text-white p-1">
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
              className="w-full py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs cursor-pointer"
            >
              Mengerti, Lanjutkan Petualangan! ✨
            </button>
          </div>
        </div>
      )}

      {/* ISLAND-SPECIFIC EDUCATIONAL 3D CHALLENGE MODAL */}
      {activeIslandChallenge && (
        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-cyan-400 rounded-3xl p-5 max-w-md w-full text-white space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{activeIslandChallenge.islandIcon}</span>
                <div>
                  <h3 className="font-black text-sm text-cyan-300">Tantangan {activeIslandChallenge.islandTitle}</h3>
                  <span className="text-[10px] text-slate-400 font-bold">{activeIslandChallenge.question.surahInfo}</span>
                </div>
              </div>
              <button onClick={() => setActiveIslandChallenge(null)} className="text-slate-400 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-center space-y-1.5">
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
                    onClick={() => handleAnswerChallenge(cIdx)}
                    className="p-3 rounded-2xl bg-white/10 hover:bg-cyan-500/20 border border-white/15 hover:border-cyan-400 text-left font-bold text-xs transition-all cursor-pointer flex items-center justify-between"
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
        </div>
      )}
    </div>
  );
};
