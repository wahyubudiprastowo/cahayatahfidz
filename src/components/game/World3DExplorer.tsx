import React, { useEffect, useRef, useState, useCallback } from 'react';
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
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ChildProfile, UserAccount } from '../../types';
import { CompanionData, WorldLand } from '../../types/companion';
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
  lastUpdate: number;
  activeSalam?: { text: string; expiresAt: number };
}

interface CollectibleStar {
  id: number;
  x: number;
  z: number;
  mesh?: THREE.Mesh;
  collected: boolean;
}

const SIMULATED_SANTRI_PEERS: Array<{ id: string; name: string; avatar: string; city: string; x: number; z: number }> = [
  { id: 'peer-1', name: 'Fatimah', avatar: '🧕', city: 'Surabaya', x: -14, z: 12 },
  { id: 'peer-2', name: 'Zaid', avatar: '👦', city: 'Bandung', x: 18, z: -15 },
  { id: 'peer-3', name: 'Aisyah', avatar: '👧', city: 'Jakarta', x: -22, z: -18 },
  { id: 'peer-4', name: 'Umar', avatar: '👳', city: 'Yogyakarta', x: 12, z: 24 },
  { id: 'peer-5', name: 'Hasan', avatar: '🧒', city: 'Medan', x: -8, z: -28 },
  { id: 'peer-6', name: 'Maryam', avatar: '🌸', city: 'Solo', x: 26, z: 8 },
];

const QUICK_SALAM_LIST = [
  'Assalamu’alaikum! 🌟',
  'Alhamdulillah! 🤲',
  'Ayo Murojaah bareng! 📖',
  'Siapa mau kuis bareng? ⚔️',
  'Barakallahu fiik! ✨',
  'Semangat belajar Al-Qur’an! 🕌',
];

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
  const [activeJembatanQuiz, setActiveJembatanQuiz] = useState<{
    prompt: string;
    choices: string[];
    correctIndex: number;
    surahInfo: string;
  } | null>(null);
  const [jembatanFeedback, setJembatanFeedback] = useState<'correct' | 'wrong' | null>(null);

  // Player state refs (to avoid recreation inside Three loop)
  const playerPosRef = useRef({ x: 0, y: 0, z: 0 });
  const playerRotRef = useRef(0);
  const playerVelRef = useRef({ x: 0, y: 0, z: 0 });
  const isGroundedRef = useRef(true);
  const keysPressedRef = useRef<{ [k: string]: boolean }>({});
  const joystickDirRef = useRef({ x: 0, y: 0, active: false });
  const cameraAngleRef = useRef({ yaw: 0, pitch: 0.35, distance: 9 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const peersMapRef = useRef<Map<string, PeerPlayer>>(new Map());
  const starsListRef = useRef<CollectibleStar[]>([]);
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

    // Simulated peer replies politely
    setTimeout(() => {
      const randomPeer = SIMULATED_SANTRI_PEERS[Math.floor(Math.random() * SIMULATED_SANTRI_PEERS.length)];
      const replies = ['Wa’alaikumussalam! 🙏', 'Alhamdulillah berkah! ✨', 'Ayo kita ke Hutan Tajwid! 🌳', 'Semangat murojaah! 📖'];
      const reply = replies[Math.floor(Math.random() * replies.length)];
      setLiveChatLogs((prev) => [
        { id: `reply-${Date.now()}`, sender: randomPeer.name, text: reply },
        ...prev.slice(0, 5),
      ]);
    }, 2000);

    setShowSalamMenu(false);
  };

  // Start built-in Jembatan 3D minigame
  const handleOpenJembatanQuiz = () => {
    setActiveJembatanQuiz({
      prompt: 'Sambung ayat berikut: "إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ"',
      choices: [
        'فَصَلِّ لِرَبِّكَ وَانْحَرْ',
        'قُلْ هُوَ اللَّهُ أَحَدٌ',
        'مِن شَرِّ مَا خَلَقَ',
      ],
      correctIndex: 0,
      surahInfo: 'QS. Al-Kausar (Ayat 1-2)',
    });
    setJembatanFeedback(null);
  };

  const handleAnswerJembatan = (index: number) => {
    if (!activeJembatanQuiz) return;
    if (index === activeJembatanQuiz.correctIndex) {
      setJembatanFeedback('correct');
      if (!isAudioMuted) SoundEffects.playCorrectSound();
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      try {
        CompanionService.recordActivity(child.id, 'game', 10, 2, 'Tantangan Jembatan 3D');
        StorageService.recordPoints(child.id, 'GAME', 10, 2, 'Tantangan Jembatan 3D');
      } catch (err) {
        console.warn('Point record notice:', err);
      }
      onRefreshCompanion?.();
      setTimeout(() => {
        setActiveJembatanQuiz(null);
        setJembatanFeedback(null);
      }, 2500);
    } else {
      setJembatanFeedback('wrong');
      if (!isAudioMuted) SoundEffects.playWrongSound();
      setTimeout(() => setJembatanFeedback(null), 1500);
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
    scene.background = new THREE.Color('#98d7f2');
    scene.fog = new THREE.FogExp2('#b6e5f5', 0.009);

    const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 400);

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
    const sunLight = new THREE.DirectionalLight('#fff5dd', 1.3);
    sunLight.position.set(45, 80, 45);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 180;
    sunLight.shadow.camera.left = -60;
    sunLight.shadow.camera.right = 60;
    sunLight.shadow.camera.top = 60;
    sunLight.shadow.camera.bottom = -60;
    scene.add(sunLight);

    const ambientLight = new THREE.AmbientLight('#b3e5fc', 0.65);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight('#e1f5fe', '#81c784', 0.4);
    scene.add(hemiLight);

    // 3. Ground Island (Emerald Grass Island)
    const groundGeo = new THREE.CylinderGeometry(70, 75, 4, 48);
    const groundMat = new THREE.MeshLambertMaterial({ color: '#5ca353' });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Central Cobblestone Plaza (Octagon Plaza)
    const plazaGeo = new THREE.CylinderGeometry(15, 15, 0.1, 8);
    const plazaMat = new THREE.MeshLambertMaterial({ color: '#f3efe6' });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = 0.06;
    plaza.receiveShadow = true;
    scene.add(plaza);

    // Radiating paths to all landmarks
    const pathMat = new THREE.MeshLambertMaterial({ color: '#e8dcbe' });
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const pathGeo = new THREE.PlaneGeometry(3.6, 42);
      pathGeo.rotateX(-Math.PI / 2);
      const pathMesh = new THREE.Mesh(pathGeo, pathMat);
      pathMesh.position.set(Math.sin(angle) * 28, 0.07, Math.cos(angle) * 28);
      pathMesh.rotation.y = angle;
      pathMesh.receiveShadow = true;
      scene.add(pathMesh);
    }

    // 4. Central Mosque Dome: Kubah Cahaya (Center Landmark)
    const centerGroup = new THREE.Group();
    // 8 Pillars
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      const pillarGeo = new THREE.CylinderGeometry(0.3, 0.35, 4.5, 12);
      const pillarMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(Math.sin(a) * 4.8, 2.25, Math.cos(a) * 4.8);
      pillar.castShadow = true;
      centerGroup.add(pillar);
    }
    // Dome Base
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.4, 0.8, 16),
      new THREE.MeshLambertMaterial({ color: '#0891b2' })
    );
    domeBase.position.y = 4.8;
    centerGroup.add(domeBase);

    // Golden Dome (Kubah Emas)
    const domeGeo = new THREE.SphereGeometry(4.8, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const domeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      metalness: 0.6,
      roughness: 0.25,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 5.2;
    centerGroup.add(dome);

    // Crescent Finial (Hilal Bulan Sabit)
    const crescentGeo = new THREE.TorusGeometry(0.55, 0.12, 8, 16, Math.PI * 1.5);
    const crescent = new THREE.Mesh(
      crescentGeo,
      new THREE.MeshStandardMaterial({ color: '#fef08a', metalness: 0.8, roughness: 0.1 })
    );
    crescent.position.set(0, 10.4, 0);
    crescent.rotation.z = Math.PI * 0.25;
    centerGroup.add(crescent);

    // Central Zamzam Fountain Ring
    const fountainBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2, 2.2, 0.7, 16),
      new THREE.MeshLambertMaterial({ color: '#e0f2fe' })
    );
    fountainBase.position.y = 0.35;
    centerGroup.add(fountainBase);

    const waterSurface = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.7, 0.75, 16),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        roughness: 0.1,
        transparent: true,
        opacity: 0.85,
      })
    );
    waterSurface.position.y = 0.4;
    centerGroup.add(waterSurface);

    scene.add(centerGroup);

    // 5. Build 10 3D Landmark Biomes from WORLD_LANDS
    const landmarks: Array<{ land: WorldLand; x: number; z: number; ringMesh: THREE.Mesh }> = [];
    WORLD_LANDS.forEach((land, idx) => {
      const angle = (idx / WORLD_LANDS.length) * Math.PI * 2;
      const dist = 45;
      const lx = Math.sin(angle) * dist;
      const lz = Math.cos(angle) * dist;

      const landGroup = new THREE.Group();
      landGroup.position.set(lx, 0, lz);

      // Glowing Portal Pad on Floor
      const portalGeo = new THREE.RingGeometry(2.4, 3.2, 24);
      portalGeo.rotateX(-Math.PI / 2);
      const portalMat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? '#08b9ef' : '#10b981',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const portalRing = new THREE.Mesh(portalGeo, portalMat);
      portalRing.position.y = 0.1;
      landGroup.add(portalRing);

      // Unique Structure based on Biome
      if (land.id === 'iqra_village') {
        // Wooden Pavilion + Giant Floating Hijaiyah
        const houseGeo = new THREE.BoxGeometry(5, 4, 5);
        const houseMat = new THREE.MeshLambertMaterial({ color: '#f59e0b' });
        const house = new THREE.Mesh(houseGeo, houseMat);
        house.position.y = 2;
        house.castShadow = true;
        landGroup.add(house);

        const roofGeo = new THREE.ConeGeometry(4.2, 2.5, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roofMat = new THREE.MeshLambertMaterial({ color: '#b45309' });
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.y = 5.25;
        landGroup.add(roof);
      } else if (land.id === 'tajwid_forest') {
        // Tajwid Grove with 4 Colored Lantern Trees
        for (let t = 0; t < 4; t++) {
          const ta = (t / 4) * Math.PI * 2;
          const tx = Math.sin(ta) * 2.5;
          const tz = Math.cos(ta) * 2.5;
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 3, 6), new THREE.MeshLambertMaterial({ color: '#78350f' }));
          trunk.position.set(tx, 1.5, tz);
          landGroup.add(trunk);
          const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2), new THREE.MeshLambertMaterial({ color: '#16a34a' }));
          leaves.position.set(tx, 3.2, tz);
          landGroup.add(leaves);
        }
      } else if (land.id === 'recitation_lake') {
        // Crystal Water Basin
        const lake = new THREE.Mesh(
          new THREE.CylinderGeometry(4.5, 4.5, 0.3, 24),
          new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.1, transparent: true, opacity: 0.85 })
        );
        lake.position.y = 0.15;
        landGroup.add(lake);
      } else if (land.id === 'memory_mountain') {
        // Stepped Rock Pyramid (Bukit Ziadah)
        for (let s = 0; s < 3; s++) {
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(6 - s * 1.6, 1.4, 6 - s * 1.6),
            new THREE.MeshLambertMaterial({ color: s === 2 ? '#f59e0b' : '#78716c' })
          );
          step.position.y = 0.7 + s * 1.2;
          step.castShadow = true;
          landGroup.add(step);
        }
      } else if (land.id === 'echo_cave') {
        // Crystal Cavern Arch
        const caveArch = new THREE.Mesh(
          new THREE.TorusGeometry(3.2, 1.2, 8, 16, Math.PI),
          new THREE.MeshLambertMaterial({ color: '#475569' })
        );
        caveArch.position.set(0, 1.6, 0);
        caveArch.rotation.z = Math.PI;
        landGroup.add(caveArch);
      } else {
        // Standard Mosque / Pavilion
        const pavBase = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 1, 12), new THREE.MeshLambertMaterial({ color: '#f1f5f9' }));
        pavBase.position.y = 0.5;
        landGroup.add(pavBase);
        const pavDome = new THREE.Mesh(
          new THREE.SphereGeometry(2.6, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
          new THREE.MeshStandardMaterial({ color: '#10b981', metalness: 0.4 })
        );
        pavDome.position.y = 1.5;
        landGroup.add(pavDome);
      }

      // Overhead Floating Title Billboard
      const titleCanvas = document.createElement('canvas');
      titleCanvas.width = 384;
      titleCanvas.height = 128;
      const ctx = titleCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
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
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(land.arabicName || 'بِسْمِ اللَّهِ', 192, 92);
      }
      const titleTex = new THREE.CanvasTexture(titleCanvas);
      const titleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: titleTex }));
      titleSprite.position.set(0, 7.5, 0);
      titleSprite.scale.set(6, 2, 1);
      landGroup.add(titleSprite);

      scene.add(landGroup);
      landmarks.push({ land, x: lx, z: lz, ringMesh: portalRing });
    });
    landmarkObjectsRef.current = landmarks;

    // 6. Scattered Collectible Stars (Bintang Emas 3D)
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

    // 7. Decorative Natural Elements (Palms & Cypress Trees)
    for (let tr = 0; tr < 45; tr++) {
      const dist = 18 + Math.random() * 45;
      const ang = Math.random() * Math.PI * 2;
      const tx = Math.sin(ang) * dist;
      const tz = Math.cos(ang) * dist;

      // Don't spawn on top of landmarks or center
      const nearLandmark = landmarks.some((l) => Math.hypot(l.x - tx, l.z - tz) < 7);
      if (nearLandmark || dist < 12) continue;

      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 3, 6), new THREE.MeshLambertMaterial({ color: '#78350f' }));
      trunk.position.y = 1.5;
      tree.add(trunk);

      const foliage = new THREE.Mesh(
        new THREE.ConeGeometry(1.6, 3.8, 7),
        new THREE.MeshLambertMaterial({ color: tr % 2 === 0 ? '#15803d' : '#166534' })
      );
      foliage.position.y = 3.8;
      foliage.castShadow = true;
      tree.add(foliage);

      scene.add(tree);
    }

    // 8. Player 3D Avatar (Santri Cilik)
    const playerGroup = new THREE.Group();
    playerGroup.position.set(0, 0, 5);

    // Torso (White Baju Koko)
    const bodyMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 1.4, 8), bodyMat);
    torso.position.y = 1.3;
    torso.castShadow = true;
    playerGroup.add(torso);

    // Sarung (Green/Teal Sarung Santri)
    const sarungMat = new THREE.MeshLambertMaterial({ color: '#047857' });
    const sarung = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 1.1, 8), sarungMat);
    sarung.position.y = 0.6;
    sarung.castShadow = true;
    playerGroup.add(sarung);

    // Head
    const headMat = new THREE.MeshLambertMaterial({ color: '#fcd34d' });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), headMat);
    head.position.y = 2.25;
    playerGroup.add(head);

    // Peci Hitam Santri
    const peciMat = new THREE.MeshLambertMaterial({ color: '#0f172a' });
    const peci = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.45, 16), peciMat);
    peci.position.y = 2.62;
    playerGroup.add(peci);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.7, 6);
    const legMat = new THREE.MeshLambertMaterial({ color: '#064e3b' });
    const leftLeg = new THREE.Mesh(legGeo, legMat);
    leftLeg.position.set(-0.25, 0.35, 0);
    const rightLeg = new THREE.Mesh(legGeo, legMat);
    rightLeg.position.set(0.25, 0.35, 0);
    playerGroup.add(leftLeg);
    playerGroup.add(rightLeg);

    // Arms
    const armGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.9, 6);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.7, 1.3, 0);
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.7, 1.3, 0);
    playerGroup.add(leftArm);
    playerGroup.add(rightArm);

    // Sahabat Belajar (Lumi Pet Companion 3D Mesh floating beside player)
    const lumiGroup = new THREE.Group();
    lumiGroup.position.set(1.1, 2.2, 0.4);
    const lumiBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 16, 12),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.6,
        roughness: 0.2,
      })
    );
    lumiGroup.add(lumiBody);

    // Lumi Wings
    const wingGeo = new THREE.ConeGeometry(0.18, 0.4, 4);
    wingGeo.rotateZ(Math.PI / 3);
    const wingMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.8 });
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-0.25, 0.1, 0);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(0.25, 0.1, 0);
    rightWing.rotation.z = -Math.PI / 1.5;
    lumiGroup.add(leftWing);
    lumiGroup.add(rightWing);

    playerGroup.add(lumiGroup);

    // Overhead Player Nameplate
    const nameCanvas = document.createElement('canvas');
    nameCanvas.width = 256;
    nameCanvas.height = 64;
    const nameCtx = nameCanvas.getContext('2d');
    if (nameCtx) {
      nameCtx.fillStyle = 'rgba(8, 185, 239, 0.9)';
      nameCtx.roundRect(8, 8, 240, 48, 12);
      nameCtx.fill();
      nameCtx.fillStyle = '#ffffff';
      nameCtx.font = 'bold 24px sans-serif';
      nameCtx.textAlign = 'center';
      nameCtx.fillText(`${child.avatar} ${child.name}`, 128, 40);
    }
    const nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(nameCanvas) }));
    nameSprite.position.set(0, 3.4, 0);
    nameSprite.scale.set(3, 0.75, 1);
    playerGroup.add(nameSprite);

    scene.add(playerGroup);

    // 9. Create Peer Meshes for Simulated Online Santri
    const peersGroup = new THREE.Group();
    scene.add(peersGroup);

    SIMULATED_SANTRI_PEERS.forEach((sp) => {
      const pMesh = new THREE.Group();
      pMesh.position.set(sp.x, 0, sp.z);

      const pTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.6, 1.4, 8), new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
      pTorso.position.y = 1.3;
      pMesh.add(pTorso);

      const pSarung = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 1.1, 8), new THREE.MeshLambertMaterial({ color: '#0369a1' }));
      pSarung.position.y = 0.6;
      pMesh.add(pSarung);

      const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), new THREE.MeshLambertMaterial({ color: '#fed7aa' }));
      pHead.position.y = 2.2;
      pMesh.add(pHead);

      const pPeci = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.4, 12), new THREE.MeshLambertMaterial({ color: '#1e293b' }));
      pPeci.position.y = 2.55;
      pMesh.add(pPeci);

      // Overhead Peer Label
      const pCanvas = document.createElement('canvas');
      pCanvas.width = 256;
      pCanvas.height = 64;
      const pCtx = pCanvas.getContext('2d');
      if (pCtx) {
        pCtx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        pCtx.roundRect(8, 8, 240, 48, 12);
        pCtx.fill();
        pCtx.fillStyle = '#67e8f9';
        pCtx.font = 'bold 22px sans-serif';
        pCtx.textAlign = 'center';
        pCtx.fillText(`${sp.avatar} ${sp.name} (${sp.city})`, 128, 40);
      }
      const pSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(pCanvas) }));
      pSprite.position.set(0, 3.2, 0);
      pSprite.scale.set(3, 0.75, 1);
      pMesh.add(pSprite);

      peersGroup.add(pMesh);
      peersMapRef.current.set(sp.id, {
        ...sp,
        rotY: 0,
        isJumping: false,
        mesh: pMesh,
        lastUpdate: Date.now(),
      });
    });

    // 10. Input Handlers (Keyboard for PC)
    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keysPressedRef.current[code] = true;
      if (code === 'Space' && isGroundedRef.current) {
        playerVelRef.current.y = 7.5;
        isGroundedRef.current = false;
        e.preventDefault();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Mouse drag for camera orbit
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

    canvas.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    // Touch Swipe for Mobile Camera Pan (right side of screen)
    const handleTouchStart = (e: TouchEvent) => {
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.clientX > window.innerWidth * 0.45) {
          touchStartRef.current = { x: t.clientX, y: t.clientY };
          break;
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartRef.current) return;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.clientX > window.innerWidth * 0.45) {
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = { x: t.clientX, y: t.clientY };

          cameraAngleRef.current.yaw -= dx * 0.008;
          cameraAngleRef.current.pitch = Math.max(0.1, Math.min(1.2, cameraAngleRef.current.pitch + dy * 0.006));
          break;
        }
      }
    };

    const handleTouchEnd = () => {
      touchStartRef.current = null;
    };

    canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: true });
    canvas.addEventListener('touchend', handleTouchEnd);

    // 11. Cross-Tab Live Multiplayer Sync (BroadcastChannel)
    let syncChannel: BroadcastChannel | null = null;
    try {
      syncChannel = new BroadcastChannel('cahaya_tahfidz_3d_world');
      syncChannel.onmessage = (event) => {
        const data = event.data;
        if (data.type === 'MOVE' && data.id !== child.id) {
          let peer = peersMapRef.current.get(data.id);
          if (!peer) {
            // New peer joined
            const pMesh = new THREE.Group();
            pMesh.position.set(data.x, 0, data.z);
            const pTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.6, 1.4, 8), new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
            pTorso.position.y = 1.3;
            pMesh.add(pTorso);
            const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), new THREE.MeshLambertMaterial({ color: '#fed7aa' }));
            pHead.position.y = 2.2;
            pMesh.add(pHead);
            peersGroup.add(pMesh);

            peer = {
              id: data.id,
              name: data.name,
              avatar: data.avatar || '👦',
              city: 'Online',
              x: data.x,
              z: data.z,
              rotY: data.rotY || 0,
              isJumping: false,
              mesh: pMesh,
              lastUpdate: Date.now(),
            };
            peersMapRef.current.set(data.id, peer);
            setOnlineCount(peersMapRef.current.size + 1);
          } else {
            peer.x = data.x;
            peer.z = data.z;
            peer.rotY = data.rotY;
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

    // 12. Main 60 FPS Render & Animation Loop
    const clock = new THREE.Clock();
    let walkCycle = 0;
    let broadcastTimer = 0;

    const animate = () => {
      if (isDisposed) return;
      animFrameId = requestAnimationFrame(animate);

      const dt = Math.min(clock.getDelta(), 0.1);
      const time = clock.getElapsedTime();

      // --- PLAYER MOVEMENT LOGIC ---
      let moveForward = 0;
      let moveRight = 0;

      // Keyboard input
      if (keysPressedRef.current['KeyW'] || keysPressedRef.current['ArrowUp']) moveForward += 1;
      if (keysPressedRef.current['KeyS'] || keysPressedRef.current['ArrowDown']) moveForward -= 1;
      if (keysPressedRef.current['KeyA'] || keysPressedRef.current['ArrowLeft']) moveRight -= 1;
      if (keysPressedRef.current['KeyD'] || keysPressedRef.current['ArrowRight']) moveRight += 1;

      // Virtual joystick input
      if (joystickDirRef.current.active) {
        moveForward -= joystickDirRef.current.y;
        moveRight += joystickDirRef.current.x;
      }

      const isMoving = Math.abs(moveForward) > 0.05 || Math.abs(moveRight) > 0.05;

      if (isMoving) {
        // Calculate movement relative to camera angle
        const camYaw = cameraAngleRef.current.yaw;
        const moveAngle = Math.atan2(moveRight, moveForward);
        const targetWorldAngle = camYaw + moveAngle;

        playerRotRef.current = THREE.MathUtils.lerp(playerRotRef.current, targetWorldAngle, dt * 10);
        playerGroup.rotation.y = playerRotRef.current;

        const speed = 11.5;
        playerVelRef.current.x = Math.sin(targetWorldAngle) * speed;
        playerVelRef.current.z = Math.cos(targetWorldAngle) * speed;

        // Limb swinging animation
        walkCycle += dt * 12;
        leftLeg.rotation.x = Math.sin(walkCycle) * 0.55;
        rightLeg.rotation.x = -Math.sin(walkCycle) * 0.55;
        leftArm.rotation.x = -Math.sin(walkCycle) * 0.45;
        rightArm.rotation.x = Math.sin(walkCycle) * 0.45;
      } else {
        playerVelRef.current.x = THREE.MathUtils.lerp(playerVelRef.current.x, 0, dt * 10);
        playerVelRef.current.z = THREE.MathUtils.lerp(playerVelRef.current.z, 0, dt * 10);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, dt * 10);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, dt * 10);
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, dt * 10);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, 0, dt * 10);
      }

      // Gravity & Jumping
      if (!isGroundedRef.current) {
        playerVelRef.current.y -= 18 * dt; // gravity
      }
      playerPosRef.current.x += playerVelRef.current.x * dt;
      playerPosRef.current.z += playerVelRef.current.z * dt;
      playerPosRef.current.y += playerVelRef.current.y * dt;

      // Ground collision
      if (playerPosRef.current.y <= 0) {
        playerPosRef.current.y = 0;
        playerVelRef.current.y = 0;
        isGroundedRef.current = true;
      }

      // Constrain player within island radius (65m)
      const distFromCenter = Math.hypot(playerPosRef.current.x, playerPosRef.current.z);
      if (distFromCenter > 64) {
        const angle = Math.atan2(playerPosRef.current.z, playerPosRef.current.x);
        playerPosRef.current.x = Math.cos(angle) * 64;
        playerPosRef.current.z = Math.sin(angle) * 64;
      }

      playerGroup.position.set(playerPosRef.current.x, playerPosRef.current.y, playerPosRef.current.z);

      // Animate companion Lumi floating & bobbing
      lumiGroup.position.y = 2.2 + Math.sin(time * 3.5) * 0.15;
      leftWing.rotation.x = Math.sin(time * 12) * 0.35;
      rightWing.rotation.x = Math.sin(time * 12) * 0.35;

      // Camera Follows Player (Smooth 3rd Person View)
      const camYaw = cameraAngleRef.current.yaw;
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

          // Check collision with player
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

      // Update Simulated Peer Movements
      peersMapRef.current.forEach((peer, peerId) => {
        if (peerId.startsWith('peer-')) {
          // Autonomous gentle patrolling between landmarks
          const patrolAngle = (parseInt(peerId.replace('peer-', ''), 10) * 1.1) + time * 0.15;
          const patrolRadius = 24 + Math.sin(time * 0.2 + parseInt(peerId.replace('peer-', ''), 10)) * 14;
          peer.x = Math.sin(patrolAngle) * patrolRadius;
          peer.z = Math.cos(patrolAngle) * patrolRadius;
          if (peer.mesh) {
            peer.mesh.position.set(peer.x, 0, peer.z);
            peer.mesh.rotation.y = patrolAngle + Math.PI / 2;
          }
        } else if (peer.mesh) {
          peer.mesh.position.set(peer.x, 0, peer.z);
          peer.mesh.rotation.y = peer.rotY;
        }
      });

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
          });
        } catch {}
      }

      // --- 13. RENDER 2D MINIMAP RADAR ---
      if (minimapCanvasRef.current) {
        const mmCanvas = minimapCanvasRef.current;
        const mmCtx = mmCanvas.getContext('2d');
        if (mmCtx) {
          const w = mmCanvas.width;
          const h = mmCanvas.height;
          const cx = w / 2;
          const cy = h / 2;
          const mmScale = 1.1; // scale meters to canvas pixels

          mmCtx.clearRect(0, 0, w, h);

          // Draw radar circle with clip
          mmCtx.save();
          mmCtx.beginPath();
          mmCtx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
          mmCtx.clip();

          // Radar background
          mmCtx.fillStyle = '#0f172a';
          mmCtx.fillRect(0, 0, w, h);

          // Island boundary ring
          mmCtx.strokeStyle = '#22c55e';
          mmCtx.lineWidth = 2;
          mmCtx.beginPath();
          mmCtx.arc(cx, cy, 64 * mmScale, 0, Math.PI * 2);
          mmCtx.stroke();

          // Rotate minimap relative to player camera yaw
          mmCtx.translate(cx, cy);
          mmCtx.rotate(-cameraAngleRef.current.yaw);

          // Draw Landmarks on minimap
          landmarks.forEach((l) => {
            const lx = (l.x - playerPosRef.current.x) * mmScale;
            const lz = (l.z - playerPosRef.current.z) * mmScale;
            mmCtx.fillStyle = '#38bdf8';
            mmCtx.beginPath();
            mmCtx.arc(lx, lz, 4, 0, Math.PI * 2);
            mmCtx.fill();
          });

          // Draw Stars
          starsListRef.current.forEach((st) => {
            if (!st.collected) {
              const sx = (st.x - playerPosRef.current.x) * mmScale;
              const sz = (st.z - playerPosRef.current.z) * mmScale;
              mmCtx.fillStyle = '#facc15';
              mmCtx.fillRect(sx - 1.5, sz - 1.5, 3, 3);
            }
          });

          // Draw other online peers
          peersMapRef.current.forEach((p) => {
            const px = (p.x - playerPosRef.current.x) * mmScale;
            const pz = (p.z - playerPosRef.current.z) * mmScale;
            mmCtx.fillStyle = '#a855f7';
            mmCtx.beginPath();
            mmCtx.arc(px, pz, 3.5, 0, Math.PI * 2);
            mmCtx.fill();
          });

          mmCtx.restore();

          // Draw player arrow in center (always pointing forward relative to radar)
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

          // Outer radar border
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

    // Resize handler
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
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      canvas.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchend', handleTouchEnd);
      if (syncChannel) syncChannel.close();
      renderer.dispose();
    };
  }, [child.id, child.name, child.avatar, isAudioMuted]);

  // Virtual Touch Joystick Handlers (Mobile / Tablet)
  const joystickContainerRef = useRef<HTMLDivElement>(null);
  const [joystickKnobPos, setJoystickKnobPos] = useState({ x: 0, y: 0 });

  const handleJoystickTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    joystickDirRef.current.active = true;
    updateJoystickPos(e.touches[0]);
  };

  const handleJoystickTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joystickDirRef.current.active) {
      updateJoystickPos(e.touches[0]);
    }
  };

  const handleJoystickTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    joystickDirRef.current = { x: 0, y: 0, active: false };
    setJoystickKnobPos({ x: 0, y: 0 });
  };

  const updateJoystickPos = (touch: React.Touch) => {
    if (!joystickContainerRef.current) return;
    const rect = joystickContainerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = touch.clientX - centerX;
    const dy = touch.clientY - centerY;
    const dist = Math.hypot(dx, dy);
    const maxR = rect.width / 2 - 10;

    const clampedR = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const knobX = Math.cos(angle) * clampedR;
    const knobY = Math.sin(angle) * clampedR;

    setJoystickKnobPos({ x: knobX, y: knobY });
    joystickDirRef.current.x = knobX / maxR;
    joystickDirRef.current.y = knobY / maxR;
    joystickDirRef.current.active = true;
  };

  const handleVirtualJump = () => {
    if (isGroundedRef.current) {
      playerVelRef.current.y = 7.5;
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
        {/* Left: Back & Level Info */}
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

      {/* LIVE WORLD ACTIVITY & SALAM TICKER (Bottom Left Overlay) */}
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
                onClick={handleOpenJembatanQuiz}
                className="min-h-11 py-2 px-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-black text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <Sparkles size={15} className="text-amber-300" />
                <span>Tantangan 3D ⚔️</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE TOUCH VIRTUAL JOYSTICK & JUMP BUTTON */}
      <div className="sm:hidden pointer-events-none">
        {/* Virtual Joystick (Bottom Left) */}
        <div
          ref={joystickContainerRef}
          onTouchStart={handleJoystickTouchStart}
          onTouchMove={handleJoystickTouchMove}
          onTouchEnd={handleJoystickTouchEnd}
          className="absolute bottom-6 left-5 w-24 h-24 rounded-full bg-slate-950/60 border-2 border-cyan-400/50 backdrop-blur-md flex items-center justify-center pointer-events-auto touch-none z-30"
        >
          <div
            style={{
              transform: `translate(${joystickKnobPos.x}px, ${joystickKnobPos.y}px)`,
            }}
            className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-400 to-teal-400 border-2 border-white shadow-lg pointer-events-none"
          />
        </div>

        {/* Virtual Jump Button (Bottom Right) */}
        <button
          onTouchStart={handleVirtualJump}
          className="absolute bottom-7 right-5 w-16 h-16 rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 border-2 border-white shadow-2xl flex flex-col items-center justify-center text-white font-black pointer-events-auto active:scale-90 transition-transform z-30 cursor-pointer"
        >
          <span className="text-lg">⬆️</span>
          <span className="text-[9px] uppercase tracking-wider font-bold">Lompat</span>
        </button>
      </div>

      {/* CONTROLS GUIDE MODAL */}
      {showControlsGuide && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-slate-900 border-2 border-cyan-400 rounded-3xl p-5 max-w-sm w-full text-white space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🎮</span>
                <h3 className="font-black text-sm text-cyan-300">Panduan Kontrol 3D</h3>
              </div>
              <button onClick={() => setShowControlsGuide(false)} className="text-slate-400 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <span className="font-bold text-amber-300 block">🖥️ Laptop / Komputer (PC):</span>
                <p className="text-slate-300">• <strong>WASD / Tombol Panah:</strong> Berjalan & Berlari</p>
                <p className="text-slate-300">• <strong>Spasi:</strong> Lompat</p>
                <p className="text-slate-300">• <strong>Tahan & Geser Mouse:</strong> Putar sudut pandang 360°</p>
              </div>

              <div className="p-2.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <span className="font-bold text-cyan-300 block">📱 Ponsel & Tablet (Mobile):</span>
                <p className="text-slate-300">• <strong>Joystick Kiri:</strong> Sentuh dan arahkan untuk berjalan</p>
                <p className="text-slate-300">• <strong>Geser Layar Kanan:</strong> Memutar kamera</p>
                <p className="text-slate-300">• <strong>Tombol Lompat:</strong> Di kanan bawah</p>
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

      {/* BUILT-IN 3D JEMBATAN TILE QUIZ MODAL */}
      {activeJembatanQuiz && (
        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-cyan-400 rounded-3xl p-5 max-w-md w-full text-white space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🌉</span>
                <div>
                  <h3 className="font-black text-sm text-cyan-300">Tantangan Jembatan Shirathal 3D</h3>
                  <span className="text-[10px] text-slate-400 font-bold">{activeJembatanQuiz.surahInfo}</span>
                </div>
              </div>
              <button onClick={() => setActiveJembatanQuiz(null)} className="text-slate-400 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-center space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">Potongan Ayat:</span>
              <p className="text-lg font-arabic font-bold text-amber-200 leading-loose">{activeJembatanQuiz.prompt}</p>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-300 block">Pilih batu pijakan kelanjutan yang benar:</span>
              <div className="grid grid-cols-1 gap-2">
                {activeJembatanQuiz.choices.map((choice, cIdx) => (
                  <button
                    key={cIdx}
                    onClick={() => handleAnswerJembatan(cIdx)}
                    className="p-3 rounded-2xl bg-white/10 hover:bg-cyan-500/20 border border-white/15 hover:border-cyan-400 text-right font-arabic font-bold text-base transition-all cursor-pointer flex items-center justify-between"
                  >
                    <span className="text-xs font-sans font-bold text-cyan-300 bg-white/10 px-2 py-0.5 rounded-full">
                      Pijakan {String.fromCharCode(65 + cIdx)}
                    </span>
                    <span>{choice}</span>
                  </button>
                ))}
              </div>
            </div>

            {jembatanFeedback === 'correct' && (
              <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-400 text-center text-xs font-black text-emerald-300 animate-in zoom-in-95">
                🎉 Mumtaz! Pijakan batu menyala & hafalanmu semakin kokoh (+2 Bintang)!
              </div>
            )}

            {jembatanFeedback === 'wrong' && (
              <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400 text-center text-xs font-bold text-rose-300 animate-in shake">
                Batu bergoyang! Coba perhatikan lagi sambungan ayatnya ya santri shalih/ah.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
