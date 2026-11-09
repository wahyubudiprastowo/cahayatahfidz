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
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [activeIslandChallenge, setActiveIslandChallenge] = useState<{
    islandTitle: string;
    islandIcon: string;
    question: IslandChallengeQuestion;
  } | null>(null);
  const [challengeFeedback, setChallengeFeedback] = useState<'correct' | 'wrong' | null>(null);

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
  const landmarkObjectsRef = useRef<Array<{ land: WorldLand; x: number; z: number; ringMesh: THREE.Mesh }>>([]);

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

    // 4. Ground Island (Floating Emerald Paradise Island)
    const groundGeo = new THREE.CylinderGeometry(72, 77, 4.5, 48);
    const groundMat = new THREE.MeshLambertMaterial({ color: '#4ade80' });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -2.25;
    ground.receiveShadow = true;
    scene.add(ground);

    // Island Earth base rock underside
    const rockBaseGeo = new THREE.ConeGeometry(76, 22, 24);
    rockBaseGeo.rotateX(Math.PI);
    const rockBaseMat = new THREE.MeshLambertMaterial({ color: '#78716c' });
    const rockBase = new THREE.Mesh(rockBaseGeo, rockBaseMat);
    rockBase.position.y = -15.5;
    scene.add(rockBase);

    // Central Grand Plaza (Roblox Style Checkered Polished Marble Plaza)
    const plazaBase = new THREE.Mesh(
      new THREE.CylinderGeometry(18.2, 18.6, 0.22, 24),
      new THREE.MeshLambertMaterial({ color: '#cbd5e1' }) // Stone curb perimeter
    );
    plazaBase.position.y = 0.08;
    plazaBase.receiveShadow = true;
    scene.add(plazaBase);

    // Inner Checkered Floor Rings
    const plazaInner = new THREE.Mesh(
      new THREE.CylinderGeometry(17.4, 17.4, 0.24, 24),
      new THREE.MeshLambertMaterial({ color: '#f8fafc' }) // White Carrara marble
    );
    plazaInner.position.y = 0.09;
    plazaInner.receiveShadow = true;
    scene.add(plazaInner);

    const plazaStarCenter = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 11.5, 0.26, 8),
      new THREE.MeshLambertMaterial({ color: '#fef08a' }) // Gold center octagram
    );
    plazaStarCenter.position.y = 0.10;
    plazaStarCenter.receiveShadow = true;
    scene.add(plazaStarCenter);

    // 8 Classical Perimeter Lamp Posts with Warm Glowing Torches
    for (let lp = 0; lp < 8; lp++) {
      const la = (lp / 8) * Math.PI * 2;
      const lx = Math.sin(la) * 16.5;
      const lz = Math.cos(la) * 16.5;

      const postGroup = new THREE.Group();
      postGroup.position.set(lx, 0, lz);

      const postMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 2.8, 0.35),
        new THREE.MeshLambertMaterial({ color: '#475569' })
      );
      postMesh.position.y = 1.4;
      postMesh.castShadow = true;
      postGroup.add(postMesh);

      const torchLantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.38),
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#eab308',
          emissiveIntensity: 0.9,
        })
      );
      torchLantern.position.y = 2.9;
      postGroup.add(torchLantern);

      scene.add(postGroup);
    }

    // 10 Radiating Cobblestone Avenues to Landmarks with Stone Curbs
    const curbMat = new THREE.MeshLambertMaterial({ color: '#94a3b8' });
    const paveMat = new THREE.MeshLambertMaterial({ color: '#fed7aa' });
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const pathGeo = new THREE.PlaneGeometry(3.6, 42);
      pathGeo.rotateX(-Math.PI / 2);
      const pathMesh = new THREE.Mesh(pathGeo, paveMat);
      pathMesh.position.set(Math.sin(angle) * 30, 0.09, Math.cos(angle) * 30);
      pathMesh.rotation.y = angle;
      pathMesh.receiveShadow = true;
      scene.add(pathMesh);

      // Stone curbs along sides of path
      const curbLeft = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 42), curbMat);
      curbLeft.position.set(Math.sin(angle) * 30 - Math.cos(angle) * 1.9, 0.1, Math.cos(angle) * 30 + Math.sin(angle) * 1.9);
      curbLeft.rotation.y = angle;
      scene.add(curbLeft);

      const curbRight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 42), curbMat);
      curbRight.position.set(Math.sin(angle) * 30 + Math.cos(angle) * 1.9, 0.1, Math.cos(angle) * 30 - Math.sin(angle) * 1.9);
      curbRight.rotation.y = angle;
      scene.add(curbRight);
    }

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
    const landmarks: Array<{ land: WorldLand; x: number; z: number; ringMesh: THREE.Mesh }> = [];
    WORLD_LANDS.forEach((land, idx) => {
      const angle = (idx / WORLD_LANDS.length) * Math.PI * 2;
      const dist = 46;
      const lx = Math.sin(angle) * dist;
      const lz = Math.cos(angle) * dist;

      const landGroup = new THREE.Group();
      landGroup.position.set(lx, 0, lz);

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
      portalRing.position.y = 0.1;
      landGroup.add(portalRing);

      // Distinctive 3D Models for Every Biome matching exact WORLD_LANDS IDs:
      if (land.id === 'iqra_village') {
        // 1. Desa Iqra: Rumah Panggung Kayu + Monolit Huruf Hijaiyah Alif
        const houseGeo = new THREE.BoxGeometry(5.2, 4, 5.2);
        const house = new THREE.Mesh(houseGeo, new THREE.MeshLambertMaterial({ color: '#d97706' }));
        house.position.y = 2;
        house.castShadow = true;
        landGroup.add(house);

        const roofGeo = new THREE.ConeGeometry(4.4, 2.6, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, new THREE.MeshLambertMaterial({ color: '#92400e' }));
        roof.position.y = 5.3;
        landGroup.add(roof);

        const alifStone = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 3.5, 0.5),
          new THREE.MeshStandardMaterial({ color: '#fef08a', metalness: 0.5 })
        );
        alifStone.position.set(3.2, 1.75, 2);
        landGroup.add(alifStone);
      } else if (land.id === 'tajwid_forest') {
        // 2. Hutan Tajwid: 4 Pohon Lentera Hukum Tartil (Idgham, Ikhfa, Iqlab, Izhar)
        const tajwidColors = ['#ef4444', '#22c55e', '#eab308', '#3b82f6'];
        for (let t = 0; t < 4; t++) {
          const ta = (t / 4) * Math.PI * 2;
          const tx = Math.sin(ta) * 2.8;
          const tz = Math.cos(ta) * 2.8;
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3.2, 6), new THREE.MeshLambertMaterial({ color: '#78350f' }));
          trunk.position.set(tx, 1.6, tz);
          landGroup.add(trunk);

          const leaves = new THREE.Mesh(
            new THREE.DodecahedronGeometry(1.4),
            new THREE.MeshStandardMaterial({
              color: tajwidColors[t],
              emissive: tajwidColors[t],
              emissiveIntensity: 0.35,
            })
          );
          leaves.position.set(tx, 3.5, tz);
          landGroup.add(leaves);
        }
      } else if (land.id === 'recitation_lake') {
        // 3. Danau Tilawah: Danau Biru Kristal + Gazebo Qari Heksagonal
        const lake = new THREE.Mesh(
          new THREE.CylinderGeometry(5.2, 5.2, 0.3, 24),
          new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.08, transparent: true, opacity: 0.88 })
        );
        lake.position.y = 0.15;
        landGroup.add(lake);

        const jetty = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 4.5), new THREE.MeshLambertMaterial({ color: '#b45309' }));
        jetty.position.set(0, 0.25, 2.5);
        landGroup.add(jetty);

        const gazebo = new THREE.Mesh(
          new THREE.ConeGeometry(2.6, 2, 6),
          new THREE.MeshLambertMaterial({ color: '#047857' })
        );
        gazebo.position.set(0, 2.8, 0);
        landGroup.add(gazebo);
      } else if (land.id === 'memory_mountain') {
        // 4. Bukit Ziadah: Piramida Emas Bertingkat + Obelisk Hafalan
        for (let s = 0; s < 3; s++) {
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(7 - s * 1.8, 1.4, 7 - s * 1.8),
            new THREE.MeshLambertMaterial({ color: s === 2 ? '#f59e0b' : '#78716c' })
          );
          step.position.y = 0.7 + s * 1.3;
          step.castShadow = true;
          landGroup.add(step);
        }
        const obelisk = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.5, 4), new THREE.MeshLambertMaterial({ color: '#fbbf24' }));
        obelisk.position.y = 5.2;
        landGroup.add(obelisk);
      } else if (land.id === 'moon_valley') {
        // 5. Lembah Murojaah: Bulan Sabit Perak Bercahaya + Kristal Murojaah
        const moonBase = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4, 1, 16), new THREE.MeshLambertMaterial({ color: '#312e81' }));
        moonBase.position.y = 0.5;
        landGroup.add(moonBase);

        const crescentC = new THREE.Mesh(
          new THREE.TorusGeometry(1.8, 0.35, 8, 24, Math.PI * 1.4),
          new THREE.MeshStandardMaterial({ color: '#e0e7ff', emissive: '#818cf8', emissiveIntensity: 0.5 })
        );
        crescentC.position.set(0, 3.2, 0);
        crescentC.rotation.z = Math.PI * 0.2;
        landGroup.add(crescentC);
      } else if (land.id === 'echo_cave') {
        // 6. Gua Gema: Lengkungan Gua Batu Akustik + Kristal Makhraj
        const caveArch = new THREE.Mesh(
          new THREE.TorusGeometry(3.6, 1.4, 8, 16, Math.PI),
          new THREE.MeshLambertMaterial({ color: '#334155' })
        );
        caveArch.position.set(0, 1.8, 0);
        caveArch.rotation.z = Math.PI;
        landGroup.add(caveArch);

        const crysMat = new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#7e22ce', emissiveIntensity: 0.4 });
        const crys1 = new THREE.Mesh(new THREE.ConeGeometry(0.4, 2, 5), crysMat);
        crys1.position.set(-1.6, 1, 0);
        const crys2 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 5), crysMat);
        crys2.position.set(1.6, 1.2, 0);
        landGroup.add(crys1);
        landGroup.add(crys2);
      } else if (land.id === 'quran_river') {
        // 7. Sungai Mushaf: Aliran Sungai Biru + Jembatan Batu + Kitab Mushaf 3D Terbuka
        const stream = new THREE.Mesh(
          new THREE.BoxGeometry(8, 0.2, 3),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.1, transparent: true, opacity: 0.9 })
        );
        stream.position.y = 0.12;
        landGroup.add(stream);

        const bridge = new THREE.Mesh(
          new THREE.TorusGeometry(2.5, 0.6, 6, 12, Math.PI),
          new THREE.MeshLambertMaterial({ color: '#94a3b8' })
        );
        bridge.position.set(0, 0.4, 0);
        bridge.rotation.z = Math.PI;
        landGroup.add(bridge);

        const mushafGroup = new THREE.Group();
        mushafGroup.position.set(0, 3.2, 0);
        const page1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 1.2), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
        page1.position.x = -0.8;
        page1.rotation.z = 0.25;
        const page2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 1.2), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
        page2.position.x = 0.8;
        page2.rotation.z = -0.25;
        mushafGroup.add(page1);
        mushafGroup.add(page2);
        landGroup.add(mushafGroup);
      } else if (land.id === 'word_garden') {
        // 8. Kebun Bahasa: Taman Bunga Mufradat + Pohon Kurma Kosa Kata
        for (let fb = 0; fb < 5; fb++) {
          const fa = (fb / 5) * Math.PI * 2;
          const flower = new THREE.Mesh(
            new THREE.SphereGeometry(0.7, 8, 8),
            new THREE.MeshLambertMaterial({ color: fb % 2 === 0 ? '#f43f5e' : '#fbbf24' })
          );
          flower.position.set(Math.sin(fa) * 2.6, 0.6, Math.cos(fa) * 2.6);
          landGroup.add(flower);
        }
        const centerPalm = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 4, 6), new THREE.MeshLambertMaterial({ color: '#78350f' }));
        centerPalm.position.y = 2;
        landGroup.add(centerPalm);
        const palmLeaves = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8), new THREE.MeshLambertMaterial({ color: '#15803d' }));
        palmLeaves.position.y = 4.2;
        landGroup.add(palmLeaves);
      } else if (land.id === 'wisdom_library') {
        // 9. Perpustakaan Hikmah: Pilar Marmer Putih Klasik + Kubah Zamrud
        const libBase = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1, 4.8), new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
        libBase.position.y = 0.5;
        landGroup.add(libBase);

        for (let col = -2; col <= 2; col += 2) {
          const cMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 3.4, 8), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
          cMesh.position.set(col, 2.2, 1.8);
          landGroup.add(cMesh);
        }
        const emDome = new THREE.Mesh(
          new THREE.SphereGeometry(2.4, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
          new THREE.MeshStandardMaterial({ color: '#059669', metalness: 0.3 })
        );
        emDome.position.y = 3.8;
        landGroup.add(emDome);
      } else if (land.id === 'story_camp') {
        // 10. Tenda Kisah: Tenda Gurun Badui Merah-Emas + Api Unggun Sejarah 25 Nabi
        const tentGeo = new THREE.ConeGeometry(3.6, 3.2, 6);
        const tentMat = new THREE.MeshLambertMaterial({ color: '#b91c1c' });
        const tent = new THREE.Mesh(tentGeo, tentMat);
        tent.position.y = 1.6;
        landGroup.add(tent);

        const fire = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.6),
          new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.8 })
        );
        fire.position.set(0, 0.4, 3.2);
        landGroup.add(fire);
      }

      // Overhead Floating 3D Title Billboard
      const titleCanvas = document.createElement('canvas');
      titleCanvas.width = 384;
      titleCanvas.height = 128;
      const ctx = titleCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.roundRect(10, 10, 364, 108, 20);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.roundRect(10, 10, 364, 108, 20);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${land.icon} ${land.name.split(' (')[0]}`, 192, 54);

        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(land.arabicName || 'بِسْمِ اللَّهِ', 192, 94);
      }
      const titleTex = new THREE.CanvasTexture(titleCanvas);
      const titleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: titleTex }));
      titleSprite.position.set(0, 7.8, 0);
      titleSprite.scale.set(6.2, 2.1, 1);
      landGroup.add(titleSprite);

      scene.add(landGroup);
      landmarks.push({ land, x: lx, z: lz, ringMesh: portalRing });
    });
    landmarkObjectsRef.current = landmarks;

    // 8. Trampoline Bounce Pads (Bintang Pelontar)
    const trampolines: TrampolinePad[] = [];
    const trampPositions = [
      { x: 18, z: 18 },
      { x: -18, z: 18 },
      { x: 18, z: -18 },
      { x: -18, z: -18 },
    ];
    trampPositions.forEach((tp) => {
      const padGeo = new THREE.CylinderGeometry(1.6, 1.8, 0.35, 16);
      const padMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.4,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(tp.x, 0.18, tp.z);
      scene.add(pad);
      trampolines.push({ x: tp.x, z: tp.z, mesh: pad });
    });
    trampolinesRef.current = trampolines;

    // 9. Scattered Collectible Stars (Bintang Emas 3D)
    const stars: CollectibleStar[] = [];
    const starGeo = new THREE.OctahedronGeometry(0.55, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#eab308',
      emissiveIntensity: 0.5,
      metalness: 0.8,
      roughness: 0.2,
    });
    for (let s = 0; s < 30; s++) {
      const radius = 12 + Math.random() * 48;
      const ang = Math.random() * Math.PI * 2;
      const sx = Math.sin(ang) * radius;
      const sz = Math.cos(ang) * radius;

      const starMesh = new THREE.Mesh(starGeo, starMat);
      starMesh.position.set(sx, 1.2, sz);
      starMesh.castShadow = true;
      scene.add(starMesh);
      stars.push({ id: s, x: sx, z: sz, mesh: starMesh, collected: false });
    }
    starsListRef.current = stars;

    // Helper functions for dynamic Roblox Cartoon textures
    const createRobloxFaceTexture = (isFemale: boolean, skinColor: string = '#fef08a'): THREE.CanvasTexture => {
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      if (ctx) {
        ctx.fillStyle = skinColor;
        ctx.fillRect(0, 0, 256, 256);

        // Eyebrows
        ctx.strokeStyle = '#331d0b';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(60, 68);
        ctx.quadraticCurveTo(80, 58, 105, 66);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(151, 66);
        ctx.quadraticCurveTo(176, 58, 196, 68);
        ctx.stroke();

        // Roblox Expressive Anime / Cartoon Eyes
        const drawEye = (cx: number, cy: number, isLeft: boolean) => {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(cx, cy, 24, 30, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = '#1e293b';
          ctx.stroke();

          // Dark iris
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.ellipse(cx, cy + 2, 17, 22, 0, 0, Math.PI * 2);
          ctx.fill();

          // Colored reflection rim
          ctx.strokeStyle = isFemale ? '#0d9488' : '#0284c7';
          ctx.lineWidth = 3;
          ctx.stroke();

          // Big catchlight highlight (Top-left)
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx - 6, cy - 6, 7, 0, Math.PI * 2);
          ctx.fill();

          // Secondary highlight
          ctx.beginPath();
          ctx.arc(cx + 6, cy + 9, 3.5, 0, Math.PI * 2);
          ctx.fill();

          // Female eyelashes
          if (isFemale) {
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 4;
            ctx.beginPath();
            if (isLeft) {
              ctx.moveTo(cx - 20, cy - 14);
              ctx.lineTo(cx - 30, cy - 22);
              ctx.moveTo(cx - 10, cy - 26);
              ctx.lineTo(cx - 16, cy - 36);
            } else {
              ctx.moveTo(cx + 20, cy - 14);
              ctx.lineTo(cx + 30, cy - 22);
              ctx.moveTo(cx + 10, cy - 26);
              ctx.lineTo(cx + 16, cy - 36);
            }
            ctx.stroke();
          }
        };

        drawEye(82, 108, true);
        drawEye(174, 108, false);

        // Cute rosy cheeks (Roblox blush)
        ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
        ctx.beginPath();
        ctx.ellipse(66, 148, 16, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(190, 148, 16, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Friendly smiling mouth
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(128, 142, 28, 0.2 * Math.PI, 0.8 * Math.PI);
        ctx.stroke();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(128, 158, 12, 0, Math.PI);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(cvs);
      tex.needsUpdate = true;
      return tex;
    };

    const createRobloxKokoTexture = (isFemale: boolean, baseColor: string = '#ffffff'): THREE.CanvasTexture => {
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      if (ctx) {
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, 256, 256);

        // Fabric vertical texture
        ctx.strokeStyle = isFemale ? 'rgba(244, 114, 182, 0.15)' : 'rgba(2, 132, 199, 0.12)';
        ctx.lineWidth = 1;
        for (let x = 8; x < 256; x += 16) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 256);
          ctx.stroke();
        }

        // Collar band
        ctx.fillStyle = isFemale ? '#0d9488' : '#047857';
        ctx.fillRect(80, 0, 96, 24);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(80, 22, 96, 5);

        // Center button placket with golden embroidery (Baju Koko Santri style)
        ctx.fillStyle = isFemale ? '#14b8a6' : '#059669';
        ctx.fillRect(114, 27, 28, 180);

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.strokeRect(114, 27, 28, 180);

        // 4 Pearl Buttons down center
        for (let i = 0; i < 4; i++) {
          const by = 55 + i * 38;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(128, by, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Pocket with miniature Quran crest
        ctx.fillStyle = isFemale ? '#0f766e' : '#065f46';
        ctx.fillRect(36, 80, 48, 54);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(36, 80, 48, 54);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('📖', 60, 115);

        // Bottom border
        ctx.fillStyle = isFemale ? '#0d9488' : '#047857';
        ctx.fillRect(0, 236, 256, 20);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(0, 232, 256, 4);
      }
      const tex = new THREE.CanvasTexture(cvs);
      tex.needsUpdate = true;
      return tex;
    };

    const createRobloxSarungTexture = (isFemale: boolean, baseColor: string = '#047857'): THREE.CanvasTexture => {
      const cvs = document.createElement('canvas');
      cvs.width = 256;
      cvs.height = 256;
      const ctx = cvs.getContext('2d');
      if (ctx) {
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, 256, 256);

        // Indonesian Wadimor / Samarinda Tartan Plaid Pattern
        ctx.lineWidth = 4;
        for (let y = 16; y < 256; y += 32) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(256, y);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.beginPath();
          ctx.moveTo(0, y + 8);
          ctx.lineTo(256, y + 8);
          ctx.stroke();
        }

        for (let x = 16; x < 256; x += 32) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 256);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.beginPath();
          ctx.moveTo(x + 8, 0);
          ctx.lineTo(x + 8, 256);
          ctx.stroke();
        }

        // Tumpal / Golden Bottom Border
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(0, 220, 256, 36);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(0, 216, 256, 5);

        ctx.fillStyle = '#fef08a';
        for (let x = 0; x < 256; x += 20) {
          ctx.beginPath();
          ctx.moveTo(x, 256);
          ctx.lineTo(x + 10, 226);
          ctx.lineTo(x + 20, 256);
          ctx.fill();
        }
      }
      const tex = new THREE.CanvasTexture(cvs);
      tex.needsUpdate = true;
      return tex;
    };

    // 10. Roblox Simulator Puffy Blocky Trees & Flower Fields
    const treesList: THREE.Group[] = [];
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#78350f' });
    const greenMat1 = new THREE.MeshLambertMaterial({ color: '#15803d' });
    const greenMat2 = new THREE.MeshLambertMaterial({ color: '#16a34a' });
    const greenMat3 = new THREE.MeshLambertMaterial({ color: '#22c55e' });
    const starFruitMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.6 });

    for (let tr = 0; tr < 42; tr++) {
      const dist = 19 + Math.random() * 44;
      const ang = Math.random() * Math.PI * 2;
      const tx = Math.sin(ang) * dist;
      const tz = Math.cos(ang) * dist;

      const nearLandmark = landmarks.some((l) => Math.hypot(l.x - tx, l.z - tz) < 7.5);
      if (nearLandmark || dist < 14) continue;

      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);

      // Chunky Faceted Wood Trunk
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.2, 0.65), trunkMat);
      trunk.position.y = 1.6;
      trunk.castShadow = true;
      tree.add(trunk);

      // 3-Tier Layered Roblox Foliage Canopy
      const f1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 2.6), greenMat1);
      f1.position.y = 3.6;
      f1.castShadow = true;
      tree.add(f1);

      const f2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.6, 2.1), greenMat2);
      f2.position.y = 4.7;
      f2.rotation.y = Math.PI / 4;
      f2.castShadow = true;
      tree.add(f2);

      const f3 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.5), greenMat3);
      f3.position.y = 5.6;
      f3.castShadow = true;
      tree.add(f3);

      if (tr % 3 === 0) {
        const starFruit = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), starFruitMat);
        starFruit.position.set(1.1, 3.1, 0.8);
        tree.add(starFruit);
      }

      scene.add(tree);
      treesList.push(tree);
    }

    // 40 Roblox Flower Meadow Patches
    const flowerColors = ['#f43f5e', '#fbbf24', '#38bdf8', '#a855f7', '#ec4899'];
    for (let fl = 0; fl < 40; fl++) {
      const fDist = 14 + Math.random() * 48;
      const fAng = Math.random() * Math.PI * 2;
      const fx = Math.sin(fAng) * fDist;
      const fz = Math.cos(fAng) * fDist;

      const nearLandmark = landmarks.some((l) => Math.hypot(l.x - fx, l.z - fz) < 6);
      if (nearLandmark) continue;

      const flowerCluster = new THREE.Group();
      flowerCluster.position.set(fx, 0, fz);

      const fMat = new THREE.MeshLambertMaterial({
        color: flowerColors[fl % flowerColors.length],
      });
      for (let p = 0; p < 3; p++) {
        const blossom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.32), fMat);
        blossom.position.set((p - 1) * 0.42, 0.2, (Math.random() - 0.5) * 0.4);
        flowerCluster.add(blossom);
      }
      scene.add(flowerCluster);
    }

    // 11. DYNAMIC ROBLOX BLOCKY PLAYER AVATAR (R6 / Toon Santri)
    const isFemaleAvatar = ['👧', '🧕', '👩', '🌸'].includes(child.avatar);
    const isParentMode = ['🧑', '🧔', '🧓', '👩', '👨'].includes(child.avatar);
    const isTurban = child.avatar === '👳';

    const playerGroup = new THREE.Group();
    playerGroup.position.set(0, 0, 5);

    // Textures for Player Avatar
    const playerSkinColor = isFemaleAvatar ? '#fed7aa' : '#fef08a';
    const playerFaceTex = createRobloxFaceTexture(isFemaleAvatar, playerSkinColor);
    const playerKokoTex = createRobloxKokoTexture(isFemaleAvatar, isFemaleAvatar ? '#fdf4ff' : '#ffffff');
    const playerSarungTex = createRobloxSarungTexture(isFemaleAvatar, isFemaleAvatar ? '#0f766e' : '#047857');

    // Torso (Classic Roblox Boxy Torso)
    const torsoPlainMat = new THREE.MeshLambertMaterial({ color: isFemaleAvatar ? '#fdf4ff' : '#ffffff' });
    const torsoFrontMat = new THREE.MeshLambertMaterial({ map: playerKokoTex });
    const torsoMaterials = [torsoPlainMat, torsoPlainMat, torsoPlainMat, torsoPlainMat, torsoFrontMat, torsoPlainMat];
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.35, 0.65), torsoMaterials);
    torso.position.y = 1.35;
    torso.castShadow = true;
    playerGroup.add(torso);

    // Head (Classic Roblox Blocky Head with Dynamic Anime/Cartoon Face)
    const headSkinMat = new THREE.MeshLambertMaterial({ color: playerSkinColor });
    const headFrontMat = new THREE.MeshLambertMaterial({ map: playerFaceTex });
    const headMaterials = [headSkinMat, headSkinMat, headSkinMat, headSkinMat, headFrontMat, headSkinMat];
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.82), headMaterials);
    head.position.y = 2.45;
    head.castShadow = true;
    playerGroup.add(head);

    // Headwear: 3D Black Velvet Peci / Songkok vs 3D Hijab Syar'i vs Sorban
    if (isFemaleAvatar) {
      // 3D Hijab Syar'i (Fitted Cap + Shoulder Mantle Khimar)
      const hijabCap = new THREE.Mesh(
        new THREE.BoxGeometry(0.94, 0.92, 0.88),
        new THREE.MeshLambertMaterial({ color: '#2dd4bf' })
      );
      hijabCap.position.set(0, 2.48, -0.04);
      playerGroup.add(hijabCap);

      const hijabMantle = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.72, 0.8),
        new THREE.MeshLambertMaterial({ color: '#14b8a6' })
      );
      hijabMantle.position.set(0, 1.82, 0.04);
      playerGroup.add(hijabMantle);
    } else if (isTurban) {
      const turban = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.16, 8, 16),
        new THREE.MeshLambertMaterial({ color: '#f8fafc' })
      );
      turban.position.set(0, 2.88, 0);
      turban.rotation.x = Math.PI / 2;
      playerGroup.add(turban);
    } else {
      // 3D Peci Hitam Beludru Santri with Gold Trim Ribbon
      const peci = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.44, 0.86),
        new THREE.MeshLambertMaterial({ color: '#0f172a' })
      );
      peci.position.set(0, 2.88, 0);
      playerGroup.add(peci);

      const peciRim = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.08, 0.88),
        new THREE.MeshLambertMaterial({ color: '#f59e0b' })
      );
      peciRim.position.set(0, 2.68, 0);
      playerGroup.add(peciRim);
    }

    // Arms: Roblox Blocky Limbs with Shoulder Pivot Groups
    const armPlainMat = torsoPlainMat;
    const handMat = headSkinMat;

    // Left Arm Pivot & Meshes
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.82, 1.95, 0);
    const leftSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.42), armPlainMat);
    leftSleeve.position.set(0, -0.48, 0);
    leftSleeve.castShadow = true;
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.38), handMat);
    leftHand.position.set(0, -1.05, 0);
    leftArmPivot.add(leftSleeve);
    leftArmPivot.add(leftHand);
    playerGroup.add(leftArmPivot);

    // Right Arm Pivot & Meshes
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.82, 1.95, 0);
    const rightSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.42), armPlainMat);
    rightSleeve.position.set(0, -0.48, 0);
    rightSleeve.castShadow = true;
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.38), handMat);
    rightHand.position.set(0, -1.05, 0);
    rightArmPivot.add(rightSleeve);
    rightArmPivot.add(rightHand);
    playerGroup.add(rightArmPivot);

    // Legs: Roblox Blocky Limbs with Hip Pivot Groups + Sarung Textures + Santri Shoes
    const sarungPlainMat = new THREE.MeshLambertMaterial({ color: isFemaleAvatar ? '#0f766e' : '#047857' });
    const sarungFrontMat = new THREE.MeshLambertMaterial({ map: playerSarungTex });
    const legMats = [sarungPlainMat, sarungPlainMat, sarungPlainMat, sarungPlainMat, sarungFrontMat, sarungPlainMat];
    const shoeMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });

    // Left Leg Pivot
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.32, 0.72, 0);
    const leftLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.0, 0.46), legMats);
    leftLegMesh.position.set(0, -0.48, 0);
    leftLegMesh.castShadow = true;
    const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.54), shoeMat);
    leftShoe.position.set(0, -1.06, 0.04);
    leftLegPivot.add(leftLegMesh);
    leftLegPivot.add(leftShoe);
    playerGroup.add(leftLegPivot);

    // Right Leg Pivot
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.32, 0.72, 0);
    const rightLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.0, 0.46), legMats);
    rightLegMesh.position.set(0, -0.48, 0);
    rightLegMesh.castShadow = true;
    const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.54), shoeMat);
    rightShoe.position.set(0, -1.06, 0.04);
    rightLegPivot.add(rightLegMesh);
    rightLegPivot.add(rightShoe);
    playerGroup.add(rightLegPivot);

    // DYNAMIC COMPANION PET 3D (Lumi, Buraq, or Fajr based on companion.species)
    const petGroup = new THREE.Group();
    petGroup.position.set(1.2, 2.4, 0.4);

    const petSpecies = companion.species || 'lumi';
    let petLeftWing: THREE.Mesh;
    let petRightWing: THREE.Mesh;

    if (petSpecies === 'buraq') {
      // Golden Star Buraq Pegasus
      const buraqBody = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 16, 12),
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#d97706',
          emissiveIntensity: 0.5,
          metalness: 0.4,
        })
      );
      petGroup.add(buraqBody);

      // Star Horn
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.35, 4),
        new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#eab308' })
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
        new THREE.SphereGeometry(0.34, 16, 12),
        new THREE.MeshStandardMaterial({
          color: '#10b981',
          emissive: '#059669',
          emissiveIntensity: 0.45,
        })
      );
      petGroup.add(fajrBody);

      // Beak
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.25, 4),
        new THREE.MeshLambertMaterial({ color: '#f59e0b' })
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
        new THREE.SphereGeometry(0.35, 16, 12),
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.6,
          roughness: 0.2,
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

    // Sleek Overhead Roblox Simulator Nametag GUI
    const nameCanvas = document.createElement('canvas');
    nameCanvas.width = 384;
    nameCanvas.height = 96;
    const nameCtx = nameCanvas.getContext('2d');
    if (nameCtx) {
      nameCtx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      nameCtx.roundRect(8, 8, 368, 80, 24);
      nameCtx.fill();

      nameCtx.strokeStyle = isFemaleAvatar ? '#f472b6' : '#38bdf8';
      nameCtx.lineWidth = 4;
      nameCtx.stroke();

      // Avatar Icon circle badge
      nameCtx.fillStyle = isFemaleAvatar ? 'rgba(236, 72, 153, 0.3)' : 'rgba(14, 165, 233, 0.3)';
      nameCtx.beginPath();
      nameCtx.arc(52, 48, 32, 0, Math.PI * 2);
      nameCtx.fill();
      nameCtx.strokeStyle = isFemaleAvatar ? '#f472b6' : '#38bdf8';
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
      nameCtx.fillStyle = isFemaleAvatar ? '#fbcfe8' : '#7dd3fc';
      nameCtx.font = 'bold 16px sans-serif';
      nameCtx.fillText(`⭐ Lv. ${child.level} • Santri Bintang`, 98, 72);
    }
    const nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(nameCanvas) }));
    nameSprite.position.set(0, 3.65, 0);
    nameSprite.scale.set(3.6, 0.9, 1);
    playerGroup.add(nameSprite);

    scene.add(playerGroup);

    // Ground Drop Shadow for Player (Roblox Style)
    const shadowGeo = new THREE.CircleGeometry(0.75, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 });
    const playerShadow = new THREE.Mesh(shadowGeo, shadowMat);
    playerShadow.position.y = 0.03;
    scene.add(playerShadow);

    // 12. Create Peer Meshes Group for Online Santri (Roblox Blocky Model for 250+ Concurrency)
    const peersGroup = new THREE.Group();
    scene.add(peersGroup);

    // Reusable Shared Textures for 25+ Bots & Peers
    const sharedBoyFaceTex = createRobloxFaceTexture(false, '#fef08a');
    const sharedGirlFaceTex = createRobloxFaceTexture(true, '#fed7aa');
    const sharedBoyKokoTex = createRobloxKokoTexture(false, '#f8fafc');
    const sharedGirlGamisTex = createRobloxKokoTexture(true, '#fdf4ff');
    const sharedBoySarungTex = createRobloxSarungTexture(false, '#0369a1');
    const sharedGirlSarungTex = createRobloxSarungTexture(true, '#0f766e');

    // Reusable Shared Geometries
    const sharedTorsoGeo = new THREE.BoxGeometry(1.15, 1.3, 0.62);
    const sharedHeadGeo = new THREE.BoxGeometry(0.84, 0.84, 0.8);
    const sharedPeciGeo = new THREE.BoxGeometry(0.88, 0.42, 0.84);
    const sharedPeciRimGeo = new THREE.BoxGeometry(0.9, 0.08, 0.86);
    const sharedHijabCapGeo = new THREE.BoxGeometry(0.9, 0.88, 0.84);
    const sharedHijabMantleGeo = new THREE.BoxGeometry(1.28, 0.65, 0.76);
    const sharedArmGeo = new THREE.BoxGeometry(0.38, 1.1, 0.38);
    const sharedLegGeo = new THREE.BoxGeometry(0.42, 1.1, 0.42);
    const sharedDropShadowGeo = new THREE.CircleGeometry(0.65, 12);
    sharedDropShadowGeo.rotateX(-Math.PI / 2);

    // LOD Level 1 (Distance 28m - 60m): Lightweight single box avatar
    const sharedLodGeo = new THREE.BoxGeometry(0.85, 2.2, 0.55);
    // LOD Level 2 (Distance 60m - 115m): Ultra-low single octahedron beacon
    const sharedMarkerGeo = new THREE.OctahedronGeometry(0.45);

    // Reusable Palette Materials
    const sharedBoyPlainTorsoMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const sharedGirlPlainTorsoMat = new THREE.MeshLambertMaterial({ color: 0xfdf4ff });
    const sharedBoyTorsoFrontMat = new THREE.MeshLambertMaterial({ map: sharedBoyKokoTex });
    const sharedGirlTorsoFrontMat = new THREE.MeshLambertMaterial({ map: sharedGirlGamisTex });
    const sharedBoyTorsoMats = [sharedBoyPlainTorsoMat, sharedBoyPlainTorsoMat, sharedBoyPlainTorsoMat, sharedBoyPlainTorsoMat, sharedBoyTorsoFrontMat, sharedBoyPlainTorsoMat];
    const sharedGirlTorsoMats = [sharedGirlPlainTorsoMat, sharedGirlPlainTorsoMat, sharedGirlPlainTorsoMat, sharedGirlPlainTorsoMat, sharedGirlTorsoFrontMat, sharedGirlPlainTorsoMat];

    const sharedBoyHeadSkinMat = new THREE.MeshLambertMaterial({ color: 0xfef08a });
    const sharedGirlHeadSkinMat = new THREE.MeshLambertMaterial({ color: 0xfed7aa });
    const sharedBoyHeadFrontMat = new THREE.MeshLambertMaterial({ map: sharedBoyFaceTex });
    const sharedGirlHeadFrontMat = new THREE.MeshLambertMaterial({ map: sharedGirlFaceTex });
    const sharedBoyHeadMats = [sharedBoyHeadSkinMat, sharedBoyHeadSkinMat, sharedBoyHeadSkinMat, sharedBoyHeadSkinMat, sharedBoyHeadFrontMat, sharedBoyHeadSkinMat];
    const sharedGirlHeadMats = [sharedGirlHeadSkinMat, sharedGirlHeadSkinMat, sharedGirlHeadSkinMat, sharedGirlHeadSkinMat, sharedGirlHeadFrontMat, sharedGirlHeadSkinMat];

    const sharedBoySarungFrontMat = new THREE.MeshLambertMaterial({ map: sharedBoySarungTex });
    const sharedGirlSarungFrontMat = new THREE.MeshLambertMaterial({ map: sharedGirlSarungTex });
    const sharedBoySarungPlainMat = new THREE.MeshLambertMaterial({ color: 0x0369a1 });
    const sharedGirlSarungPlainMat = new THREE.MeshLambertMaterial({ color: 0x0f766e });
    const sharedBoyLegMats = [sharedBoySarungPlainMat, sharedBoySarungPlainMat, sharedBoySarungPlainMat, sharedBoySarungPlainMat, sharedBoySarungFrontMat, sharedBoySarungPlainMat];
    const sharedGirlLegMats = [sharedGirlSarungPlainMat, sharedGirlSarungPlainMat, sharedGirlSarungPlainMat, sharedGirlSarungPlainMat, sharedGirlSarungFrontMat, sharedGirlSarungPlainMat];

    const sharedHijabMat = new THREE.MeshLambertMaterial({ color: 0x2dd4bf });
    const sharedHijabMantleMat = new THREE.MeshLambertMaterial({ color: 0x14b8a6 });
    const sharedPeciMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const sharedPeciRimMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const sharedPeerShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
    const sharedLodFemaleMat = new THREE.MeshLambertMaterial({ color: 0x14b8a6 });
    const sharedLodMaleMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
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

      // Detailed Tier (< 28m) - Authentic Roblox Blocky Model
      const detailedGroup = new THREE.Group();

      const pTorso = new THREE.Mesh(sharedTorsoGeo, isPeerFemale ? sharedGirlTorsoMats : sharedBoyTorsoMats);
      pTorso.position.y = 1.35;
      detailedGroup.add(pTorso);

      const pHead = new THREE.Mesh(sharedHeadGeo, isPeerFemale ? sharedGirlHeadMats : sharedBoyHeadMats);
      pHead.position.y = 2.45;
      detailedGroup.add(pHead);

      if (isPeerFemale) {
        const pHijab = new THREE.Mesh(sharedHijabCapGeo, sharedHijabMat);
        pHijab.position.set(0, 2.48, -0.04);
        detailedGroup.add(pHijab);

        const pMantle = new THREE.Mesh(sharedHijabMantleGeo, sharedHijabMantleMat);
        pMantle.position.set(0, 1.82, 0.04);
        detailedGroup.add(pMantle);
      } else {
        const pPeci = new THREE.Mesh(sharedPeciGeo, sharedPeciMat);
        pPeci.position.set(0, 2.86, 0);
        detailedGroup.add(pPeci);

        const pRim = new THREE.Mesh(sharedPeciRimGeo, sharedPeciRimMat);
        pRim.position.set(0, 2.68, 0);
        detailedGroup.add(pRim);
      }

      // Arms with Shoulder Joint Pivots for Walking Pendulum Animation
      const pLeftArmPivot = new THREE.Group();
      pLeftArmPivot.position.set(-0.78, 1.9, 0);
      const pLeftArm = new THREE.Mesh(sharedArmGeo, isPeerFemale ? sharedGirlPlainTorsoMat : sharedBoyPlainTorsoMat);
      pLeftArm.position.y = -0.52;
      pLeftArmPivot.add(pLeftArm);
      detailedGroup.add(pLeftArmPivot);

      const pRightArmPivot = new THREE.Group();
      pRightArmPivot.position.set(0.78, 1.9, 0);
      const pRightArm = new THREE.Mesh(sharedArmGeo, isPeerFemale ? sharedGirlPlainTorsoMat : sharedBoyPlainTorsoMat);
      pRightArm.position.y = -0.52;
      pRightArmPivot.add(pRightArm);
      detailedGroup.add(pRightArmPivot);

      // Legs with Hip Joint Pivots for Walking Pendulum Animation
      const pLeftLegPivot = new THREE.Group();
      pLeftLegPivot.position.set(-0.3, 0.7, 0);
      const pLeftLeg = new THREE.Mesh(sharedLegGeo, isPeerFemale ? sharedGirlLegMats : sharedBoyLegMats);
      pLeftLeg.position.y = -0.52;
      pLeftLegPivot.add(pLeftLeg);
      detailedGroup.add(pLeftLegPivot);

      const pRightLegPivot = new THREE.Group();
      pRightLegPivot.position.set(0.3, 0.7, 0);
      const pRightLeg = new THREE.Mesh(sharedLegGeo, isPeerFemale ? sharedGirlLegMats : sharedBoyLegMats);
      pRightLeg.position.y = -0.52;
      pRightLegPivot.add(pRightLeg);
      detailedGroup.add(pRightLegPivot);

      // Drop shadow disc for peer
      const pShadow = new THREE.Mesh(sharedDropShadowGeo, sharedPeerShadowMat);
      pShadow.position.y = 0.02;
      detailedGroup.add(pShadow);

      // Nametag sprite (Roblox Dark Pill GUI)
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 300;
      pCanvas.height = 72;
      const pCtx = pCanvas.getContext('2d');
      if (pCtx) {
        pCtx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        pCtx.roundRect(8, 8, 284, 56, 16);
        pCtx.fill();
        pCtx.strokeStyle = isPeerFemale ? '#f472b6' : '#38bdf8';
        pCtx.lineWidth = 3;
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

    // Initialize 25 active Indonesian santri bot peers
    SIMULATED_SANTRI_PEERS.forEach((sp) => {
      const pMesh = createPeerMesh(sp.name, sp.avatar, sp.city, sp.x, sp.z);
      peersMapRef.current.set(sp.id, {
        ...sp,
        rotY: 0,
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
        targetX: sp.x,
        targetZ: sp.z,
        targetRotY: 0,
      });
    });
    setOnlineCount(SIMULATED_SANTRI_PEERS.length + 1);

    // 13. Input Handlers (Keyboard PC)
    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keysPressedRef.current[code] = true;
      if (code === 'Space' && isGroundedRef.current) {
        playerVelRef.current.y = 8.8;
        isGroundedRef.current = false;
        if (!isAudioMuted) SoundEffects.playRewardSound();
        e.preventDefault();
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
        const moveAngle = Math.atan2(moveRight, moveForward);
        const targetWorldAngle = camYaw + moveAngle;

        playerRotRef.current = THREE.MathUtils.lerp(playerRotRef.current, targetWorldAngle, dt * 14);
        playerGroup.rotation.y = playerRotRef.current;

        const maxSpeed = 12.0;
        const targetVx = Math.sin(targetWorldAngle) * maxSpeed * inputMagnitude;
        const targetVz = Math.cos(targetWorldAngle) * maxSpeed * inputMagnitude;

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

      // Gravity & Jumping (Snappy Roblox Feel)
      if (!isGroundedRef.current) {
        playerVelRef.current.y -= 20 * dt;
      }
      playerPosRef.current.x += playerVelRef.current.x * dt;
      playerPosRef.current.z += playerVelRef.current.z * dt;
      playerPosRef.current.y += playerVelRef.current.y * dt;

      if (playerPosRef.current.y <= 0) {
        playerPosRef.current.y = 0;
        playerVelRef.current.y = 0;
        isGroundedRef.current = true;
      }

      // Ground Drop Shadow (Roblox Style)
      playerShadow.position.set(playerPosRef.current.x, 0.02, playerPosRef.current.z);
      const groundScale = Math.max(0.35, 1 - playerPosRef.current.y * 0.12);
      playerShadow.scale.set(groundScale, groundScale, groundScale);
      shadowMat.opacity = 0.32 * groundScale;

      // Trampoline check
      trampolinesRef.current.forEach((tp) => {
        const td = Math.hypot(playerPosRef.current.x - tp.x, playerPosRef.current.z - tp.z);
        if (td < 1.8 && isGroundedRef.current) {
          playerVelRef.current.y = 14.5;
          isGroundedRef.current = false;
          if (!isAudioMuted) SoundEffects.playRewardSound();
          confetti({ particleCount: 25, spread: 50, origin: { y: 0.7 } });
        }
      });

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

      // Check Proximity to Nearest Landmark
      let nearest: WorldLand | null = null;
      let minD = 999;
      landmarks.forEach((l) => {
        const d = Math.hypot(playerPosRef.current.x - l.x, playerPosRef.current.z - l.z);
        if (d < minD) {
          minD = d;
          if (d < 6.5) {
            nearest = l.land;
          }
        }
      });
      setActiveNearbyLand(nearest);
      setNearbyDistance(Math.round(minD));

      // Update Peer Movements & Dynamic Level of Detail (LOD) for 200+ Concurrency
      const px = playerPosRef.current.x;
      const pz = playerPosRef.current.z;

      peersMapRef.current.forEach((peer, peerId) => {
        if (peerId.startsWith('peer-sim-')) {
          const idx = parseInt(peerId.replace('peer-sim-', ''), 10) || 1;
          const patrolSpeed = 0.10 + (idx % 5) * 0.025;
          const patrolRadius = 16 + (idx % 7) * 6;
          const patrolAngle = (idx * 0.78) + time * patrolSpeed;
          peer.targetX = Math.sin(patrolAngle) * patrolRadius;
          peer.targetZ = Math.cos(patrolAngle) * patrolRadius;
          peer.targetRotY = patrolAngle + Math.PI / 2;

          // Occasional jump on patrol
          if (Math.sin(time * 1.5 + idx * 2.3) > 0.94) {
            peer.isJumping = true;
          } else {
            peer.isJumping = false;
          }
        }

        peer.x = THREE.MathUtils.lerp(peer.x, peer.targetX, dt * 7);
        peer.z = THREE.MathUtils.lerp(peer.z, peer.targetZ, dt * 7);
        peer.rotY = THREE.MathUtils.lerp(peer.rotY, peer.targetRotY, dt * 8);

        if (peer.mesh) {
          const dist = Math.hypot(peer.x - px, peer.z - pz);
          if (dist > 115) {
            // Distance culling: turn off completely (0 draw calls)
            peer.mesh.visible = false;
          } else if (dist > 60) {
            // Far beacon tier (1 draw call)
            peer.mesh.visible = true;
            if (peer.detailedGroup) peer.detailedGroup.visible = false;
            if (peer.lodMesh) peer.lodMesh.visible = false;
            if (peer.markerMesh) peer.markerMesh.visible = true;
          } else if (dist > 26) {
            // Mid LOD tier (1 lightweight cylinder draw call)
            peer.mesh.visible = true;
            if (peer.detailedGroup) peer.detailedGroup.visible = false;
            if (peer.lodMesh) peer.lodMesh.visible = true;
            if (peer.markerMesh) peer.markerMesh.visible = false;
          } else {
            // Near full detail tier
            peer.mesh.visible = true;
            if (peer.detailedGroup) peer.detailedGroup.visible = true;
            if (peer.lodMesh) peer.lodMesh.visible = false;
            if (peer.markerMesh) peer.markerMesh.visible = false;
          }

          peer.mesh.position.set(peer.x, peer.isJumping ? 1.4 : 0, peer.z);
          peer.mesh.rotation.y = peer.rotY;

          // Animate Peer Limbs (Authentic Roblox Walking & Jumping)
          if (peer.leftLegPivot && peer.rightLegPivot && peer.leftArmPivot && peer.rightArmPivot) {
            const peerSpeed = Math.hypot(peer.targetX - peer.x, peer.targetZ - peer.z);
            if (peerSpeed > 0.02) {
              const botIdx = parseInt(peerId.replace('peer-sim-', ''), 10) || 1;
              const peerWalk = time * 12 + botIdx * 1.5;
              peer.leftLegPivot.rotation.x = Math.sin(peerWalk) * 0.65;
              peer.rightLegPivot.rotation.x = -Math.sin(peerWalk) * 0.65;
              peer.leftArmPivot.rotation.x = -Math.sin(peerWalk) * 0.55;
              peer.rightArmPivot.rotation.x = Math.sin(peerWalk) * 0.55;
            } else {
              peer.leftLegPivot.rotation.x = THREE.MathUtils.lerp(peer.leftLegPivot.rotation.x, 0, dt * 8);
              peer.rightLegPivot.rotation.x = THREE.MathUtils.lerp(peer.rightLegPivot.rotation.x, 0, dt * 8);
              peer.leftArmPivot.rotation.x = THREE.MathUtils.lerp(peer.leftArmPivot.rotation.x, 0, dt * 8);
              peer.rightArmPivot.rotation.x = THREE.MathUtils.lerp(peer.rightArmPivot.rotation.x, 0, dt * 8);
            }

            if (peer.isJumping) {
              peer.leftArmPivot.rotation.x = -2.5;
              peer.rightArmPivot.rotation.x = -2.5;
              peer.leftLegPivot.rotation.x = 0.4;
              peer.rightLegPivot.rotation.x = -0.4;
            }
          }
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
    if (isGroundedRef.current) {
      playerVelRef.current.y = 8.8; // Snappy Roblox jump impulse
      isGroundedRef.current = false;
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
      <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-4 flex items-center justify-between pointer-events-none z-20">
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
          <div className="absolute bottom-12 left-0 w-64 bg-slate-950/95 border-2 border-emerald-400/50 rounded-2xl p-2.5 shadow-2xl backdrop-blur-xl space-y-1.5 z-40 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-1 border-b border-white/10">
              <span className="text-[10px] font-black uppercase text-emerald-300">Pilih Salam Santri</span>
              <button onClick={() => setShowSalamMenu(false)} className="text-slate-400 hover:text-white p-0.5">
                <X size={14} />
              </button>
            </div>
            {QUICK_SALAM_LIST.map((salam, idx) => (
              <button
                key={idx}
                onClick={() => handleSendSalam(salam)}
                className="w-full text-left p-2 rounded-xl text-xs font-bold bg-white/5 hover:bg-emerald-500/20 text-slate-200 hover:text-emerald-200 border border-white/5 hover:border-emerald-400/30 transition-all cursor-pointer truncate"
              >
                {salam}
              </button>
            ))}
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

      {/* MOBILE TOUCH VIRTUAL JOYSTICK & JUMP BUTTON (ROBLOX STYLE) */}
      <div className="sm:hidden">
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
                <p className="text-slate-300">• <strong>Spasi:</strong> Lompat & Kontrol Arah di Udara</p>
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
