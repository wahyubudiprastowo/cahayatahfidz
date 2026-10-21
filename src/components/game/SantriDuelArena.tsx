import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  Swords,
  Trophy,
  Shield,
  Zap,
  Flame,
  Clock,
  RotateCcw,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Sparkles,
  Bot,
  Users,
  Award,
  Heart,
  Copy,
  Check,
  Lock,
  Key,
  ShieldCheck,
  Star,
  Info,
  BookOpen,
  WifiOff,
  AlertCircle,
  HandHeart,
  ChevronRight,
} from 'lucide-react';
import { SoundEffects } from '../../services/soundEffects';
import { StorageService } from '../../services/storageService';
import { CompanionService } from '../../services/companionService';
import { globalDuelSocket, DuelPlayer } from '../../services/duelWebSocketService';
import { DUEL_QUESTIONS_CATALOG, DuelQuestion } from '../../data/duelQuestionsData';
import { QuestionFactory } from '../../services/questionFactory';
import { AdaptiveEloService } from '../../services/adaptiveEloService';
import { Button } from '../common/Button';
import { MilestoneCelebrationModal } from '../companion/MilestoneCelebrationModal';

interface SantriDuelArenaProps {
  childId: string;
  onBack: () => void;
  onFinish?: (score: number) => void;
}

interface LeaderboardItem {
  rank: number;
  id: string;
  name: string;
  avatar: string;
  schoolName: string;
  score: number;
  isBot: boolean;
  isCurrentPlayer: boolean;
  streak: number;
  tierBadge: string;
}

// Whitelisted 8 Child-Safe Islamic Emotes
const CHAT_EMOTES = [
  { label: "Assalamu'alaikum!", icon: '👋' },
  { label: 'Bismillah, siap!', icon: '⚔️' },
  { label: 'MasyaAllah!', icon: '🌟' },
  { label: 'Semangat ya!', icon: '💪' },
  { label: 'Barakallah!', icon: '🤲' },
  { label: 'Alhamdulillah!', icon: '🕌' },
  { label: 'Keren sekali!', icon: '👏' },
  { label: 'Ukhuwah Fillah!', icon: '💖' },
];

// Mini-Fakta Edukatif Qur'an untuk Layar Menunggu Lawan
const QURAN_MINI_FACTS = [
  {
    icon: '📖',
    title: 'Ummul Qur\'an',
    fact: 'Surah Al-Fatihah disebut "Ummul Qur\'an" (Induk Kitab) karena intisari pokok ajaran Al-Qur\'an terangkum di dalamnya.',
  },
  {
    icon: '✨',
    title: 'Surah Terpendek',
    fact: 'Surah Al-Kausar adalah surah terpendek dalam Al-Qur\'an dengan 3 ayat yang kaya akan makna kebaikan melimpah.',
  },
  {
    icon: '🌙',
    title: 'Malam Kemuliaan',
    fact: 'Al-Qur\'an pertama kali diturunkan pada Lailatul Qadar di bulan suci Ramadhan melalui Malaikat Jibril kepada Nabi Muhammad ﷺ.',
  },
  {
    icon: '⚖️',
    title: 'Hukum Ikhfa Haqiqi',
    fact: 'Ada 15 huruf Ikhfa. Saat nun sukun atau tanwin bertemu huruf-huruf ini, suaranya dibaca samar disertai dengung (ghunnah).',
  },
  {
    icon: '🕌',
    title: 'Hadits Kemuliaan Belajar',
    fact: 'Rasulullah ﷺ bersabda: "Sebaik-baik kalian adalah orang yang belajar Al-Qur\'an dan mengajarkannya." (HR. Bukhari)',
  },
  {
    icon: '🌟',
    title: 'Juz \'Amma',
    fact: 'Juz ke-30 dinamakan Juz \'Amma karena diawali dengan lafaz "\'Amma yatasaa\'aluun" pada Surah An-Naba\'.',
  },
  {
    icon: '💎',
    title: 'Huruf Qalqalah',
    fact: 'Lima huruf Qalqalah disingkat "Baju Di Toko" (ب، ج، د، ط، ق) yang memantul indah saat sukun atau waqaf.',
  },
  {
    icon: '🌿',
    title: 'Obat dan Rahmat',
    fact: 'Al-Qur\'an diturunkan sebagai asy-Syifa (penawar hati yang gundah) dan petunjuk penuh rahmat bagi orang-orang yang beriman.',
  },
];

// Offline Friendly Bots with Adaptive Personalities
const FRIENDLY_BOTS = [
  {
    id: 'bot-zaidan',
    name: 'Santri Zaidan',
    avatar: '👦',
    schoolName: 'TPQ Al-Ikhlas Bandung',
    trait: 'Fokus Tajwid & Mad',
    accuracyTarget: 0.72,
  },
  {
    id: 'bot-maryam',
    name: 'Santri Maryam',
    avatar: '🧕',
    schoolName: 'Rumah Tahfiz Ar-Rahman',
    trait: 'Pecinta Murojaah Juz 30',
    accuracyTarget: 0.75,
  },
  {
    id: 'bot-kenzi',
    name: 'Santri Kenzi',
    avatar: '👦',
    schoolName: 'SDIT Insan Kamil',
    trait: 'Penghafal Cilik Tekun',
    accuracyTarget: 0.70,
  },
  {
    id: 'bot-fatimah',
    name: 'Santri Fatimah',
    avatar: '🧕',
    schoolName: 'Kuttab Al-Fatih',
    trait: 'Duta Tartil Qur\'an',
    accuracyTarget: 0.78,
  },
];

export const SantriDuelArena: React.FC<SantriDuelArenaProps> = ({
  childId,
  onBack,
  onFinish,
}) => {
  const activeChild = StorageService.getActiveChild();
  const userAccount = StorageService.getUserAccount();
  const defaultParentPin = userAccount?.pin || '2026';

  // Safe pseudonym / nickname to protect child identity (anti-grooming)
  const safePlayerNickname = useMemo(() => {
    if (!activeChild?.name) return 'Santri Cilik';
    const first = activeChild.name.trim().split(' ')[0];
    return `Santri ${first}`;
  }, [activeChild?.name]);

  // Mode Selection: 'bot_ramah' (Default, offline) | 'duel_kode' | 'hafal_bersama'
  const [selectedMode, setSelectedMode] = useState<'bot_ramah' | 'duel_kode' | 'hafal_bersama'>('bot_ramah');
  const [screen, setScreen] = useState<'lobby_select' | 'room_lobby' | 'playing' | 'gameover'>('lobby_select');
  const [lobbySubTab, setLobbySubTab] = useState<'modes' | 'create_code' | 'join_code' | 'leaderboard'>('modes');

  // Room & Code State
  const [roomCode, setRoomCode] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [parentKeyInput, setParentKeyInput] = useState<string>('');
  const [hostParentKey, setHostParentKey] = useState<string>(defaultParentPin);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isReady, setIsReady] = useState<boolean>(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [isSearchingPeer, setIsSearchingPeer] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [disconnectModalNotice, setDisconnectModalNotice] = useState<string | null>(null);

  // Players
  const [hostPlayer, setHostPlayer] = useState<DuelPlayer | null>(null);
  const [guestPlayer, setGuestPlayer] = useState<DuelPlayer | null>(null);
  const [chatEmotesReceived, setChatEmotesReceived] = useState<{ sender: string; avatar: string; emote: string }[]>([]);

  // Match State
  const [currentRound, setCurrentRound] = useState<number>(0);
  const [totalRounds, setTotalRounds] = useState<number>(5);
  const [currentQuestion, setCurrentQuestion] = useState<DuelQuestion>(() => {
    const adaptive = QuestionFactory.generateAdaptiveQuizForChild(childId, 5);
    return adaptive.questions[0] || DUEL_QUESTIONS_CATALOG[0];
  });
  const [questionsList, setQuestionsList] = useState<DuelQuestion[]>(() => {
    const adaptive = QuestionFactory.generateAdaptiveQuizForChild(childId, 5);
    return adaptive.questions.length > 0 ? adaptive.questions : DUEL_QUESTIONS_CATALOG.slice(0, 5);
  });
  const [timeLeft, setTimeLeft] = useState<number>(12);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [roundFeedback, setRoundFeedback] = useState<'hit' | 'miss' | null>(null);
  const [attackAnimation, setAttackAnimation] = useState<'player_attack' | 'enemy_attack' | null>(null);
  const [gameOverResult, setGameOverResult] = useState<{ winner: any; isDraw: boolean; isCoopPassed?: boolean } | null>(null);
  const [coopScore, setCoopScore] = useState<number>(0);
  const [celebrationModalData, setCelebrationModalData] = useState<{
    isOpen: boolean;
    type: 'duel_victory';
    badgeText: string;
    title: string;
    description: string;
    icon: string;
    stars: number;
    xp: number;
    quote: string;
    ability?: string;
  } | null>(null);

  // Educational Mini-Fact State
  const [currentFactIdx, setCurrentFactIdx] = useState<number>(0);

  // Leaderboard State
  const [leaderboardList, setLeaderboardList] = useState<LeaderboardItem[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [playerRank, setPlayerRank] = useState<number>(1);
  const [hasParentOnlineConsent, setHasParentOnlineConsent] = useState<boolean>(() => {
    return localStorage.getItem(`cahaya_duel_online_consent_${childId}`) === 'true';
  });
  const [showConsentModal, setShowConsentModal] = useState<boolean>(false);
  const [consentPinInput, setConsentPinInput] = useState<string>('');
  const [consentPinError, setConsentPinError] = useState<string | null>(null);

  // Offline Bot State (Mode 1)
  const [activeBot, setActiveBot] = useState<typeof FRIENDLY_BOTS[0]>(FRIENDLY_BOTS[0]);
  const [botScore, setBotScore] = useState<number>(0);
  const [playerScoreOffline, setPlayerScoreOffline] = useState<number>(0);
  const [playerHpOffline, setPlayerHpOffline] = useState<number>(100);
  const [botHpOffline, setBotHpOffline] = useState<number>(100);

  // Refs for Timers (Bug 2 fix: guaranteed cleanups)
  const roundTimerRef = useRef<any>(null);
  const botTurnTimerRef = useRef<any>(null);
  const factIntervalRef = useRef<any>(null);

  // Rotate educational mini-facts every 4.5 seconds
  useEffect(() => {
    factIntervalRef.current = setInterval(() => {
      setCurrentFactIdx((prev) => (prev + 1) % QURAN_MINI_FACTS.length);
    }, 4500);

    return () => {
      if (factIntervalRef.current) clearInterval(factIntervalRef.current);
    };
  }, []);

  // Cleanup helper on unmount or screen exit (Bug 2 fix)
  const clearAllTimers = () => {
    if (roundTimerRef.current) {
      clearInterval(roundTimerRef.current);
      roundTimerRef.current = null;
    }
    if (botTurnTimerRef.current) {
      clearTimeout(botTurnTimerRef.current);
      botTurnTimerRef.current = null;
    }
  };

  // Initialize and subscribe to WebSocket events for online modes
  useEffect(() => {
    globalDuelSocket.connect();

    const unsubscribe = globalDuelSocket.subscribe((event, data) => {
      if (event === 'ROOM_CREATED' || event === 'ROOM_UPDATED') {
        setRoomCode(data.roomCode);
        setHostPlayer(data.host);
        setGuestPlayer(data.guest || null);
        setIsSearchingPeer(false);
        setScreen('room_lobby');
        if (data.coopScore !== undefined) setCoopScore(data.coopScore);
        if (data.questions && data.questions.length > 0) {
          setQuestionsList(data.questions);
        }
      } else if (event === 'COUNTDOWN_START') {
        setCountdownSeconds(data.seconds || 3);
        SoundEffects.playRewardSound();
      } else if (event === 'MATCH_STARTED' || event === 'NEXT_ROUND') {
        setCountdownSeconds(null);
        setScreen('playing');
        setCurrentRound(data.currentRound || 0);
        if (data.currentQuestion) {
          setCurrentQuestion(data.currentQuestion);
        }
        setHostPlayer(data.host);
        setGuestPlayer(data.guest || null);
        if (data.coopScore !== undefined) setCoopScore(data.coopScore);
        setSelectedOption(null);
        setRoundFeedback(null);
        setAttackAnimation(null);
        startAuthoritativeTimer(data.roundDeadline);
      } else if (event === 'ROUND_RESULT') {
        if (data.room) {
          setHostPlayer(data.room.host);
          setGuestPlayer(data.room.guest || null);
          if (data.room.coopScore !== undefined) setCoopScore(data.room.coopScore);
        }
        setRoundFeedback(data.feedback);
        if (data.isCorrect) {
          SoundEffects.playCorrectSound();
          const isMeAttacker = data.attackerId ? data.attackerId === (activeChild?.id || childId) : data.attackerName === safePlayerNickname;
          setAttackAnimation(isMeAttacker ? 'player_attack' : 'enemy_attack');
        } else {
          SoundEffects.playWrongSound();
        }

        // Write back to Learning Graph for drilled node
        const targetNode = currentQuestion?.nodeId || (currentQuestion?.id?.startsWith('q-node-') ? currentQuestion.id.replace('q-node-', '') : null);
        if (targetNode && childId) {
          StorageService.updateNodeMastery(childId, targetNode, {
            score: data.isCorrect ? 100 : 0,
          });
        }
      } else if (event === 'GAME_OVER') {
        clearAllTimers();
        setGameOverResult(data);
        setScreen('gameover');
        SoundEffects.playFanfareSound();

        // Bug 3 Fix: Check winner strictly via ID instead of name!
        const myId = activeChild?.id || childId;
        const isHostUser = data.room ? data.room.host?.id === myId : hostPlayer?.id === myId;
        const peerPlayer = isHostUser ? (data.room?.guest || guestPlayer) : (data.room?.host || hostPlayer);
        const peerName = peerPlayer?.name || 'Kawan Santri';
        const peerAvatar = peerPlayer?.avatar || '👦';
        const peerSchool = peerPlayer?.schoolName || 'TPQ Sahabat';

        const isCoop = selectedMode === 'hafal_bersama';
        const isWinner = !isCoop && !!data.winner && data.winner.id === myId;
        const isCoopPassed = isCoop && !!data.isCoopPassed;
        const isDraw = !isCoop && !!data.isDraw;
        const gainedPoints = isWinner ? 50 : isCoopPassed ? 40 : isDraw ? 30 : 15;
        const gainedStars = isWinner || isCoopPassed ? 5 : isDraw ? 3 : 2;

        let badgeText = '🏆 PERAYAAN DUEL SANTRI';
        let modalTitle = 'Pertandingan Selesai!';
        let modalDesc = 'Poin dan bintang kebaikan telah dicatat.';
        let modalIcon = '🏆';
        let modalQuote = '“Barakallahu fiik! Kemenangan sejati adalah bertambahnya ilmu, adab, dan ukhuwah persaudaraan.”';
        let modalAbility = 'Bonus Poin & Bintang Prestasi';

        if (isCoop) {
          if (isCoopPassed) {
            badgeText = '🤝 KEMENANGAN UKHUWAH!';
            modalTitle = 'Alhamdulillah, Lulus Bersama! 🎉';
            modalDesc = `MasyaAllah! Kamu dan ${peerName} kompak menuntaskan hafalan bersama dengan nilai gemilang (${data.room?.coopScore || coopScore || 70}+)!`;
            modalIcon = '🤝';
            modalQuote = '“Dan tolong-menolonglah kamu dalam mengerjakan kebajikan dan takwa...” (QS. Al-Maidah: 2)';
            modalAbility = 'Pahala Kerjasama Ukhuwah & Semangat Kolaboratif';
          } else {
            badgeText = '🌱 SEMANGAT UKHUWAH';
            modalTitle = 'Ikhtiar Belajar Bersama! 🤝';
            modalDesc = `Usaha luar biasa bersama ${peerName}! Teruslah saling menguatkan hafalan Qur'an, setiap huruf bernilai pahala berlipat.`;
            modalIcon = '📖';
            modalQuote = '“Sebaik-baik kalian adalah orang yang belajar Al-Qur\'an dan mengajarkannya.” (HR. Bukhari)';
            modalAbility = 'Pahala Murojaah & Usaha Kolaboratif';
          }
        } else if (isWinner) {
          badgeText = '🏆 JUARA DUEL KUIS SANTRI!';
          modalTitle = 'Selamat, Kemenangan Gemilang! 🎉';
          modalDesc = `MasyaAllah! Kamu berhasil memenangkan pertandingan persahabatan santri melawan ${peerName} dengan adab dan ketangkasan ilmu!`;
          modalIcon = '🏆';
          modalQuote = '“Kemenangan santri sejati bersumber dari kerendahan hati, adab mulia, dan ketekunan belajar.”';
          modalAbility = 'Medali Kemenangan Liga & Poin Prestasi Santri';
        } else if (isDraw) {
          badgeText = '✨ HASIL SERI SPORTIF';
          modalTitle = 'Pertandingan Seimbang Penuh Berkah! 🤝';
          modalDesc = `Dua santri tangguh (${safePlayerNickname} & ${peerName}) saling menguji pemahaman dengan adab mulia dan hasil seimbang!`;
          modalIcon = '🤝';
          modalQuote = '“Barakallahu fiik! Menuntut ilmu bersama sahabat adalah rezeki yang tiada tara.”';
          modalAbility = 'Poin Ketangkasan & Sportivitas Santri';
        } else {
          // Positive feedback for runner-up
          badgeText = '🌟 PEJUANG ADAB & ILMU';
          modalTitle = 'Perjuangan Hebat, MasyaAllah! 💪';
          modalDesc = `Alhamdulillah! Pertandingan luar biasa melawan ${peerName}. Tetap rendah hati, teruslah mengasah ketangkasan tajwidmu!`;
          modalIcon = '🌟';
          modalQuote = '“Barangsiapa menempuh jalan untuk menuntut ilmu, maka Allah akan memudahkan baginya jalan menuju surga.” (HR. Muslim)';
          modalAbility = 'Poin Ketekunan & Partisipasi Aktif';
        }

        setCelebrationModalData({
          isOpen: true,
          type: 'duel_victory',
          badgeText,
          title: modalTitle,
          description: modalDesc,
          icon: modalIcon,
          stars: gainedStars,
          xp: gainedPoints,
          quote: modalQuote,
          ability: modalAbility,
        });

        // Record duel match
        StorageService.recordDuelMatch(childId, {
          won: isWinner || isCoopPassed,
          pointsGained: gainedPoints,
          opponentName: peerName,
          opponentAvatar: peerAvatar,
          opponentSchool: peerSchool,
          category: selectedMode === 'hafal_bersama' ? 'Hafalan Ukhuwah' : 'Duel Kuis Santri',
          finalScoreSelf: isWinner ? 90 : 60,
          finalScoreOpponent: 60,
        });

        // Record honest points into Points Ledger
        StorageService.recordPoints(
          childId,
          'GAME',
          gainedPoints,
          gainedStars,
          selectedMode === 'hafal_bersama'
            ? 'Hafal Bersama: Kemenangan Ukhuwah 🤝'
            : isWinner
            ? 'Menang Duel Kuis Santri 🏆'
            : isDraw
            ? 'Hasil Seri Duel Kuis Santri 🤝'
            : 'Partisipasi Duel Kuis Santri ⚔️'
        );
        CompanionService.recordActivity(childId, 'game', gainedPoints, 2);

        fetchHonestLeaderboard();
      } else if (event === 'EMOTE_RECEIVED') {
        SoundEffects.playRewardSound();
        setChatEmotesReceived((prev) => [
          ...prev.slice(-3),
          { sender: data.senderName, avatar: data.senderAvatar, emote: data.emote },
        ]);
      } else if (event === 'JOIN_ERROR') {
        setStatusMessage(data.message || 'Gagal bergabung ke ruangan.');
        setIsSearchingPeer(false);
      } else if (event === 'OPPONENT_DISCONNECTED' || event === 'ROOM_EXPIRED' || event === 'DISCONNECTED') {
        // Bug 5 Fix: Handle disconnect gracefully without crash
        clearAllTimers();
        setDisconnectModalNotice(
          data?.message || 'Kawan tanding meninggalkan arena atau koneksi terputus. Poin hasil usahamu tetap aman!'
        );
      }
    });

    fetchHonestLeaderboard();

    return () => {
      unsubscribe();
      clearAllTimers();
    };
  }, [childId, activeChild?.id, safePlayerNickname, selectedMode]);

  // Handle countdown animation
  useEffect(() => {
    if (countdownSeconds === null) return;
    if (countdownSeconds > 1) {
      const t = setTimeout(() => setCountdownSeconds(countdownSeconds - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [countdownSeconds]);

  // Bug 1 Fix: Synchronize timer server-authoritatively
  const startAuthoritativeTimer = (roundDeadline?: number) => {
    clearAllTimers();
    const initialSeconds = roundDeadline ? Math.max(1, Math.round((roundDeadline - Date.now()) / 1000)) : 12;
    setTimeLeft(initialSeconds);

    roundTimerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(roundTimerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // --- MODE 1: BOT RAMAH (OFFLINE ENGINE) ---
  const startFriendlyBotMatch = (bot = FRIENDLY_BOTS[0]) => {
    setActiveBot(bot);
    setSelectedMode('bot_ramah');
    clearAllTimers();

    // Generate adaptive questions calibrated for this child
    const adaptive = QuestionFactory.generateAdaptiveQuizForChild(childId, 5);
    const qList = adaptive.questions.length >= 5 ? adaptive.questions : DUEL_QUESTIONS_CATALOG.slice(0, 5);
    setQuestionsList(qList);
    setCurrentQuestion(qList[0]);
    setCurrentRound(0);
    setPlayerScoreOffline(0);
    setBotScore(0);
    setPlayerHpOffline(100);
    setBotHpOffline(100);
    setSelectedOption(null);
    setRoundFeedback(null);
    setAttackAnimation(null);
    setScreen('playing');

    startAuthoritativeTimer(Date.now() + 12000);

    // Schedule offline bot turn with realistic human pause (3.2s - 4.8s)
    scheduleOfflineBotTurn(qList[0], bot);
  };

  const scheduleOfflineBotTurn = (question: DuelQuestion, bot: typeof FRIENDLY_BOTS[0]) => {
    if (botTurnTimerRef.current) clearTimeout(botTurnTimerRef.current);

    const childElo = AdaptiveEloService.getChildElo(childId).rating;
    // Calibrate bot accuracy around zone of proximal development (~72%)
    const botAccuracy = childElo > 1200 ? 0.78 : childElo < 900 ? 0.62 : bot.accuracyTarget;
    const isBotCorrect = Math.random() < botAccuracy;
    const delay = 3500 + Math.random() * 2000;

    botTurnTimerRef.current = setTimeout(() => {
      if (isBotCorrect) {
        setBotScore((prev) => prev + 25);
        setPlayerHpOffline((prev) => Math.max(0, prev - 20));
      }
    }, delay);
  };

  const handleSelectOptionOffline = (optionIdx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(optionIdx);

    const isCorrect = optionIdx === currentQuestion.correctIndex;
    setRoundFeedback(isCorrect ? 'hit' : 'miss');

    if (isCorrect) {
      SoundEffects.playCorrectSound();
      setAttackAnimation('player_attack');
      setPlayerScoreOffline((prev) => prev + 25);
      setBotHpOffline((prev) => Math.max(0, prev - 20));
    } else {
      SoundEffects.playWrongSound();
    }

    // Advance round after 2s review
    setTimeout(() => {
      if (currentRound >= totalRounds - 1 || playerHpOffline <= 0 || botHpOffline <= 0) {
        // Game Over Offline
        clearAllTimers();
        const isWinner = playerScoreOffline >= botScore;
        const isDraw = playerScoreOffline === botScore;
        const gainedPoints = isWinner ? 45 : isDraw ? 30 : 15;
        const gainedStars = isWinner ? 4 : isDraw ? 2 : 1;

        setCelebrationModalData({
          isOpen: true,
          type: 'duel_victory',
          badgeText: isWinner ? '🏆 JUARA DUEL BOT RAMAH' : isDraw ? '✨ HASIL SERI BERKAH' : '🌟 PEJUANG DRILL MATERI',
          title: isWinner
            ? 'Menang Lawan Bot Ramah! 🎉'
            : isDraw
            ? 'Hasil Seri Penuh Semangat! 🤝'
            : 'Latihan Hebat, Terus Mengasah! 💪',
          description: isWinner
            ? `MasyaAllah! Kamu berhasil mengungguli ${activeBot.name} dengan ketepatan jawaban yang luar biasa!`
            : isDraw
            ? `Pertandingan seimbang melawan ${activeBot.name}! Ilmu dan ketelitianmu semakin terlatih.`
            : `Alhamdulillah! Drill materi melawan ${activeBot.name} sangat bermanfaat menguji ingatan tajwid dan vocab-mu.`,
          icon: isWinner ? '🏆' : isDraw ? '🤝' : '🌟',
          stars: gainedStars,
          xp: gainedPoints,
          quote: '“Kemenangan santri sejati bersumber dari kerendahan hati, adab mulia, dan ketekunan belajar.”',
          ability: 'Poin Kemenangan Drill Materi',
        });

        // Record Points Ledger honestly
        StorageService.recordPoints(
          childId,
          'GAME',
          gainedPoints,
          gainedStars,
          `Duel Bot Ramah: Lawan ${activeBot.name} ${isWinner ? '🏆' : isDraw ? '🤝' : '⚔️'}`
        );
        CompanionService.recordActivity(childId, 'game', gainedPoints, 2);

        StorageService.recordDuelMatch(childId, {
          won: isWinner,
          pointsGained: gainedPoints,
          opponentName: activeBot.name,
          opponentAvatar: activeBot.avatar,
          opponentSchool: activeBot.schoolName,
          category: currentQuestion.category,
          finalScoreSelf: playerScoreOffline,
          finalScoreOpponent: botScore,
        });

        setGameOverResult({
          winner: isWinner ? { id: childId, name: safePlayerNickname, avatar: activeChild?.avatar || '👦' } : { id: activeBot.id, name: activeBot.name, avatar: activeBot.avatar },
          isDraw,
        });
        setScreen('gameover');
        SoundEffects.playFanfareSound();
      } else {
        const nextRound = currentRound + 1;
        setCurrentRound(nextRound);
        const nextQ = questionsList[nextRound % questionsList.length];
        setCurrentQuestion(nextQ);
        setSelectedOption(null);
        setRoundFeedback(null);
        setAttackAnimation(null);
        startAuthoritativeTimer(Date.now() + 12000);
        scheduleOfflineBotTurn(nextQ, activeBot);
      }
    }, 2000);
  };

  // --- MODE 2 & 3: ONLINE / WEBSOCKET HANDLERS ---
  const handleCreateRoom = (mode: 'duel_kode' | 'hafal_bersama' = 'duel_kode') => {
    setSelectedMode(mode);
    setStatusMessage('');

    // Topic intersection between children on the device or adaptive
    const quiz = QuestionFactory.generateAdaptiveQuizForChild(childId, 5);
    setQuestionsList(quiz.questions);

    globalDuelSocket.createRoom(
      {
        id: childId,
        name: safePlayerNickname,
        avatar: activeChild?.avatar || '👦',
        schoolName: 'Santri Cilik Indonesia',
      },
      mode === 'hafal_bersama' ? 'Hafalan Ukhuwah' : 'Tajwid & Tafsir',
      mode,
      hostParentKey
    );
  };

  const handleJoinRoom = () => {
    if (!joinCodeInput.trim()) {
      setStatusMessage('Silakan masukkan kode 6-karakter ruangan!');
      return;
    }
    if (selectedMode === 'duel_kode' && !parentKeyInput.trim()) {
      setStatusMessage('Silakan masukkan kunci 4-angka dari orang tua!');
      return;
    }

    setStatusMessage('');
    globalDuelSocket.joinRoom(
      joinCodeInput.trim().toUpperCase(),
      {
        id: childId,
        name: safePlayerNickname,
        avatar: activeChild?.avatar || '🧕',
        schoolName: 'Santri Cilik Indonesia',
      },
      parentKeyInput.trim()
    );
  };

  const handleToggleReady = () => {
    const nextState = !isReady;
    setIsReady(nextState);
    globalDuelSocket.toggleReady(roomCode, nextState);
  };

  const handleSendEmote = (emoteIcon: string) => {
    globalDuelSocket.sendEmote(roomCode, emoteIcon);
  };

  const handleSelectOptionOnline = (idx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
    const timeSpent = 12 - timeLeft;
    globalDuelSocket.submitAnswer(roomCode, currentRound, idx, timeSpent);
  };

  const copyRoomCode = () => {
    if (!roomCode) return;
    try {
      navigator.clipboard.writeText(roomCode);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (e) {}
  };

  // --- HONEST LEADERBOARD ---
  const fetchHonestLeaderboard = async () => {
    setLeaderboardLoading(true);
    try {
      const stats = StorageService.getDuelStats(childId);
      const pointsLedger = StorageService.getLedger(childId);
      const weeklyGamePoints = pointsLedger
        .filter((e) => e.eventType === 'GAME')
        .reduce((sum, e) => sum + (e.points || 0), 0);

      const honestScore = Math.max(stats.duelScore, weeklyGamePoints);

      const res = await fetch(
        `/api/duel/leaderboard?playerName=${encodeURIComponent(safePlayerNickname)}&playerAvatar=${encodeURIComponent(
          activeChild?.avatar || '👦'
        )}&score=${honestScore}&parentConsent=${hasParentOnlineConsent}`
      );
      if (res.ok) {
        const data = await res.json();
        setLeaderboardList(data.leaderboard || []);
        setPlayerRank(data.playerRank || 1);
      }
    } catch (e) {
      console.warn('[Leaderboard Fetch Error]', e);
    } finally {
      setLeaderboardLoading(false);
    }
  };

  const handleConfirmParentConsent = () => {
    if (consentPinInput.trim() !== defaultParentPin) {
      setConsentPinError('PIN Orang Tua salah! Masukkan PIN yang sesuai.');
      return;
    }
    localStorage.setItem(`cahaya_duel_online_consent_${childId}`, 'true');
    setHasParentOnlineConsent(true);
    setShowConsentModal(false);
    setConsentPinInput('');
    setConsentPinError(null);
    fetchHonestLeaderboard();
  };

  // Active educational fact
  const activeFact = QURAN_MINI_FACTS[currentFactIdx];

  // Helper values
  const isOnlineMode = selectedMode !== 'bot_ramah';
  const isHost = hostPlayer?.id === childId;
  const me = isOnlineMode ? (isHost ? hostPlayer : guestPlayer) : { name: safePlayerNickname, avatar: activeChild?.avatar || '👦', hp: playerHpOffline, score: playerScoreOffline, comboStreak: 0 };
  const opponent = isOnlineMode ? (isHost ? guestPlayer : hostPlayer) : { name: activeBot.name, avatar: activeBot.avatar, hp: botHpOffline, score: botScore, comboStreak: 0 };

  // =========================================================================
  // RENDER 1: LOBBY SELECTOR (3 Tiered Modes + Leaderboard)
  // =========================================================================
  if (screen === 'lobby_select') {
    return (
      <div className="space-y-4 pb-24 animate-in fade-in duration-200">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-cyan-600 cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Kembali ke Game Hub</span>
          </button>
          <div className="flex items-center gap-1 text-xs font-black text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
            <Trophy size={14} className="text-amber-500" />
            <span>Liga Santri Mingguan (Jujur Ledger)</span>
          </div>
        </div>

        {/* Hero Banner with Safe Pseudonym */}
        <div className="bg-gradient-to-r from-cyan-600 via-teal-600 to-sky-700 text-white rounded-3xl p-5 shadow-sm relative overflow-hidden">
          <div className="relative z-10 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full inline-block">
                Arena Drill Materi & Ukhuwah
              </span>
              <span className="text-[10px] font-bold bg-emerald-500/80 text-white px-2 py-0.5 rounded-full flex items-center gap-1">
                <ShieldCheck size={12} />
                <span>Privasi Terjaga: {safePlayerNickname}</span>
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black font-heading flex items-center gap-2">
              <Swords size={24} />
              <span>Duel Arena Santri</span>
            </h2>
            <p className="text-xs text-cyan-100 font-medium max-w-sm">
              Latih hafalan, tajwid, dan kosakata secara adaptif tanpa risiko kejahatan siber atau rasa frustrasi.
            </p>
          </div>
          <div className="absolute -right-4 -bottom-4 text-7xl opacity-20 pointer-events-none">
            ⚔️
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1.5 rounded-2xl text-xs font-bold text-slate-600">
          <button
            onClick={() => setLobbySubTab('modes')}
            className={`py-2 px-1 rounded-xl text-center cursor-pointer transition-all ${
              lobbySubTab === 'modes' ? 'bg-white text-cyan-700 shadow-xs font-black' : 'hover:bg-white/60'
            }`}
          >
            🎮 3 Mode Duel
          </button>
          <button
            onClick={() => setLobbySubTab('create_code')}
            className={`py-2 px-1 rounded-xl text-center cursor-pointer transition-all ${
              lobbySubTab === 'create_code' ? 'bg-white text-cyan-700 shadow-xs font-black' : 'hover:bg-white/60'
            }`}
          >
            ➕ Buat Kode
          </button>
          <button
            onClick={() => setLobbySubTab('join_code')}
            className={`py-2 px-1 rounded-xl text-center cursor-pointer transition-all ${
              lobbySubTab === 'join_code' ? 'bg-white text-cyan-700 shadow-xs font-black' : 'hover:bg-white/60'
            }`}
          >
            🔑 Gabung
          </button>
          <button
            onClick={() => setLobbySubTab('leaderboard')}
            className={`py-2 px-1 rounded-xl text-center cursor-pointer transition-all ${
              lobbySubTab === 'leaderboard' ? 'bg-white text-amber-700 shadow-xs font-black' : 'hover:bg-white/60'
            }`}
          >
            🏆 Peringkat
          </button>
        </div>

        {/* TAB 1: 3 MODES BERJENJANG */}
        {lobbySubTab === 'modes' && (
          <div className="space-y-3">
            {/* Mode 1: Bot Ramah (Default, Offline) */}
            <div className="p-4 bg-white border-2 border-cyan-300 rounded-3xl shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-cyan-100 border border-cyan-300 text-cyan-700 flex items-center justify-center text-2xl shadow-xs">
                    🤖
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded-full border border-cyan-200 inline-block">
                      Mode 1 • Default & 100% Offline
                    </span>
                    <h3 className="text-sm font-black text-slate-900 font-heading">
                      Bot Ramah Santri (Tanpa Internet)
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Lawan sahabat bot santri dengan tingkat kepintaran yang otomatis menyesuaikan kemampuanmu.
                    </p>
                  </div>
                </div>
              </div>

              {/* Bot Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {FRIENDLY_BOTS.map((bot) => (
                  <button
                    key={bot.id}
                    onClick={() => startFriendlyBotMatch(bot)}
                    className="p-2.5 rounded-2xl border-2 border-slate-200 hover:border-cyan-400 bg-slate-50/80 hover:bg-white text-center cursor-pointer transition-all shadow-2xs group"
                  >
                    <span className="text-2xl block group-hover:scale-110 transition-transform">{bot.avatar}</span>
                    <strong className="text-xs font-black text-slate-800 block truncate mt-1">{bot.name}</strong>
                    <span className="text-[9px] text-cyan-700 font-bold block">{bot.trait}</span>
                  </button>
                ))}
              </div>

              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={() => startFriendlyBotMatch(FRIENDLY_BOTS[0])}
                icon={<Bot size={16} />}
              >
                Mulai Duel Lawan Bot Ramah Sekarang
              </Button>
            </div>

            {/* Mode 2: Duel Kode (Untuk Teman Saling Kenal) */}
            <div className="p-4 bg-white border-2 border-amber-200 rounded-3xl shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center text-2xl shadow-xs">
                    🔐
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 inline-block">
                      Mode 2 • Teman Dekat & Saudara
                    </span>
                    <h3 className="text-sm font-black text-slate-900 font-heading">
                      Duel Kode + Kunci Konfirmasi Ortu
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Hanya untuk teman yang saling kenal: kode 6 karakter acak + kunci izin orang tua 4 angka.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="green"
                  size="md"
                  fullWidth
                  onClick={() => setLobbySubTab('create_code')}
                  icon={<Users size={16} />}
                >
                  Buat Ruangan Kode
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onClick={() => setLobbySubTab('join_code')}
                  icon={<Key size={16} />}
                >
                  Gabung Pakai Kode
                </Button>
              </div>
            </div>

            {/* Mode 3: Hafal Bersama (Kooperatif) */}
            <div className="p-4 bg-white border-2 border-emerald-200 rounded-3xl shadow-xs space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-700 flex items-center justify-center text-2xl shadow-xs">
                    🤝
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 inline-block">
                      Mode 3 • Kolaborasi Non-Kompetitif
                    </span>
                    <h3 className="text-sm font-black text-slate-900 font-heading">
                      Hafal Bersama (Kooperatif Ukhuwah)
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Dua santri setoran bergantian pada blok hafalan sama; menang bersama jika skor tim ≥ 70%!
                    </p>
                  </div>
                </div>
              </div>

              <Button
                variant="green"
                size="md"
                fullWidth
                onClick={() => handleCreateRoom('hafal_bersama')}
                icon={<HandHeart size={16} />}
              >
                Buat Sesi Hafal Bersama 🤝
              </Button>
            </div>
          </div>
        )}

        {/* TAB 2: CREATE CODE */}
        {lobbySubTab === 'create_code' && (
          <div className="bg-white border-2 border-cyan-200 rounded-3xl p-5 shadow-xs space-y-4 text-center">
            <div className="w-16 h-16 rounded-3xl bg-amber-100 border border-amber-300 text-amber-600 flex items-center justify-center text-3xl mx-auto shadow-xs">
              🏰
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 font-heading">
                Buat Ruangan Kode Aman
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Akan dibuatkan kode 6 karakter acak dan dilindungi PIN konfirmasi orang tua.
              </p>
            </div>

            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl text-left text-xs space-y-1">
              <span className="font-bold text-amber-900 flex items-center gap-1.5">
                <Lock size={14} className="text-amber-600" />
                <span>Kunci Konfirmasi Orang Tua (4 Angka):</span>
              </span>
              <input
                type="password"
                maxLength={4}
                value={hostParentKey}
                onChange={(e) => setHostParentKey(e.target.value)}
                placeholder="Default: 2026"
                className="w-full py-1.5 px-3 bg-white border border-amber-300 rounded-xl font-mono text-center font-bold text-sm"
              />
              <span className="text-[10px] text-amber-700 block">
                *Kawanmu harus memasukkan 4 angka ini sebelum diizinkan masuk ke ruangan duelmu.
              </span>
            </div>

            <Button
              variant="green"
              size="lg"
              fullWidth
              onClick={() => handleCreateRoom('duel_kode')}
              icon={<Users size={18} />}
            >
              Terbitkan Kode Ruangan Aman
            </Button>
          </div>
        )}

        {/* TAB 3: JOIN CODE */}
        {lobbySubTab === 'join_code' && (
          <div className="bg-white border-2 border-cyan-200 rounded-3xl p-5 shadow-xs space-y-4 text-center">
            <div className="w-16 h-16 rounded-3xl bg-purple-100 border border-purple-300 text-purple-600 flex items-center justify-center text-3xl mx-auto shadow-xs">
              🔑
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 font-heading">
                Gabung ke Ruangan Teman
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Masukkan kode 6 karakter dan kunci konfirmasi 4 angka yang diberikan orang tua temanmu.
              </p>
            </div>

            <div className="max-w-xs mx-auto space-y-2">
              <input
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="KODE 6 HURUF (MISAL: K9M2P4)"
                className="w-full py-2.5 px-4 bg-slate-50 border-2 border-slate-300 focus:border-cyan-500 rounded-2xl text-center font-mono font-black text-base uppercase text-slate-900 tracking-wider focus:outline-none"
              />
              <input
                type="password"
                maxLength={4}
                value={parentKeyInput}
                onChange={(e) => setParentKeyInput(e.target.value)}
                placeholder="Kunci Ortu 4 Angka (Misal: 2026)"
                className="w-full py-2 px-4 bg-slate-50 border-2 border-slate-300 focus:border-cyan-500 rounded-2xl text-center font-mono font-bold text-sm text-slate-900 focus:outline-none"
              />
            </div>

            {statusMessage && (
              <p className="text-xs font-bold text-rose-600 bg-rose-50 py-1.5 px-3 rounded-xl inline-block">
                {statusMessage}
              </p>
            )}

            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={handleJoinRoom}
              icon={<ChevronRight size={18} />}
            >
              Masuk ke Ruangan Duel
            </Button>
          </div>
        )}

        {/* TAB 4: LEADERBOARD JUJUR */}
        {lobbySubTab === 'leaderboard' && (
          <div className="space-y-3">
            <div className="p-3.5 bg-gradient-to-r from-amber-50 to-yellow-50 border-2 border-amber-200 rounded-3xl shadow-xs flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🏆</span>
                <div>
                  <strong className="text-slate-900 font-black block font-heading">
                    {hasParentOnlineConsent ? 'Liga Santri Online Nasional' : 'Liga Internal Santri (Jujur Buku Besar)'}
                  </strong>
                  <span className="text-[10px] text-amber-800 font-medium">
                    Skor riil dari hasil belajar & duel tanpa rekayasa bot peringkat statis
                  </span>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-amber-500 text-white font-black text-[11px] shadow-xs">
                Posisi: #{playerRank}
              </span>
            </div>

            {/* Parent Consent Banner for Online Leaderboard */}
            {!hasParentOnlineConsent && (
              <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-2xl text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-cyan-900">
                  <ShieldCheck size={16} className="text-cyan-600 shrink-0" />
                  <span className="text-[11px]">
                    Mode Perlindungan Privasi Aktif: Menampilkan Liga Internal Keluarga. Ingin bergabung ke Liga Online?
                  </span>
                </div>
                <button
                  onClick={() => setShowConsentModal(true)}
                  className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-bold text-[10px] shrink-0 cursor-pointer"
                >
                  Izin Orang Tua 🔑
                </button>
              </div>
            )}

            {/* Leaderboard Table */}
            <div className="bg-white border-2 border-slate-200 rounded-3xl divide-y divide-slate-100 overflow-hidden shadow-xs">
              {leaderboardList.map((item) => {
                const isMe = item.isCurrentPlayer;
                const isTop3 = item.rank <= 3;

                return (
                  <div
                    key={item.id}
                    className={`p-3 flex items-center justify-between text-xs transition-colors ${
                      isMe
                        ? 'bg-cyan-50/80 font-bold border-l-4 border-l-cyan-500'
                        : isTop3
                        ? 'bg-amber-50/30'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 text-center font-black font-mono">
                        {item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : `#${item.rank}`}
                      </span>

                      <span className="w-9 h-9 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-lg shadow-2xs">
                        {item.avatar}
                      </span>

                      <div>
                        <div className="flex items-center gap-1.5">
                          <strong className="text-slate-900 font-black truncate max-w-[140px] sm:max-w-none">
                            {item.name}
                          </strong>
                          {isMe && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.2 bg-cyan-600 text-white rounded-md">
                              Kamu
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 block">{item.schoolName}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="font-mono font-black text-cyan-700 text-sm block">{item.score} Poin</span>
                      <span className="text-[9px] text-slate-500 font-semibold">{item.tierBadge}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Parent Consent Modal */}
        {showConsentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3 shadow-xl border-2 border-cyan-300">
              <div className="flex items-center gap-2">
                <Lock size={18} className="text-cyan-600" />
                <h4 className="text-sm font-black text-slate-900 font-heading">
                  Izin Orang Tua: Liga Online
                </h4>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Hanya nama panggilan santri ({safePlayerNickname}) dan skor hasil belajar jujur yang akan dibagikan ke Liga Nasional.
              </p>
              <input
                type="password"
                maxLength={4}
                value={consentPinInput}
                onChange={(e) => setConsentPinInput(e.target.value)}
                placeholder="PIN Orang Tua (default: 2026)"
                className="w-full py-2 px-3 border-2 border-slate-300 rounded-xl font-mono text-center font-bold text-sm"
              />
              {consentPinError && <p className="text-xs font-bold text-rose-600">{consentPinError}</p>}
              <div className="flex gap-2 pt-1">
                <Button variant="secondary" size="sm" fullWidth onClick={() => setShowConsentModal(false)}>
                  Batal
                </Button>
                <Button variant="primary" size="sm" fullWidth onClick={handleConfirmParentConsent}>
                  Setujui & Buka
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER 2: ROOM LOBBY (Waiting for Friend + Mini-Fakta Edukatif Qur'an)
  // =========================================================================
  if (screen === 'room_lobby') {
    return (
      <div className="space-y-4 pb-24 animate-in fade-in duration-200">
        {/* Header Bar */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              globalDuelSocket.leaveRoom(roomCode);
              setScreen('lobby_select');
            }}
            className="flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-rose-600 cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Keluar Ruangan</span>
          </button>
          <span className="px-3 py-1 rounded-full bg-cyan-100 text-cyan-800 font-mono font-black text-xs border border-cyan-300">
            {roomCode}
          </span>
        </div>

        {/* Room Code Card with Confirmation PIN Notice */}
        <div className="p-4 bg-white border-2 border-cyan-300 rounded-3xl shadow-xs space-y-2 text-center">
          <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
            {selectedMode === 'hafal_bersama' ? 'Kode Sesi Hafal Bersama:' : 'Kode Ruangan 6 Karakter:'}
          </span>
          <div className="flex items-center justify-center gap-2">
            <span className="text-2xl sm:text-3xl font-black font-mono text-[#164C68] tracking-widest bg-cyan-50 px-4 py-1.5 rounded-2xl border border-cyan-200">
              {roomCode}
            </span>
            <button
              onClick={copyRoomCode}
              className="p-2.5 rounded-2xl bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer shadow-xs transition-colors"
              title="Salin Kode"
            >
              {isCopied ? <Check size={18} /> : <Copy size={18} />}
            </button>
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-amber-800 font-semibold bg-amber-50 py-1 px-3 rounded-xl border border-amber-200 max-w-sm mx-auto">
            <Key size={13} className="text-amber-600" />
            <span>Kunci Izin Orang Tua: <strong>{hostParentKey}</strong> (Berikan ke temanmu)</span>
          </div>
        </div>

        {/* Mini-Fakta Edukatif Qur'an (Rotating while waiting for peer) */}
        <div className="p-4 bg-gradient-to-r from-teal-50 via-cyan-50 to-sky-50 border-2 border-cyan-200 rounded-3xl shadow-xs text-left space-y-1 relative overflow-hidden animate-in fade-in">
          <div className="flex items-center gap-2">
            <span className="text-xl">{activeFact.icon}</span>
            <span className="text-[10px] font-black uppercase tracking-wider text-cyan-800">
              Tahukah Kamu? • {activeFact.title}
            </span>
          </div>
          <p className="text-xs text-slate-700 font-medium leading-relaxed">
            {activeFact.fact}
          </p>
        </div>

        {/* Countdown Overlay if triggered */}
        {countdownSeconds !== null && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="p-4 bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 rounded-3xl text-center shadow-lg space-y-1 animate-pulse"
          >
            <span className="text-3xl font-black font-mono">{countdownSeconds}</span>
            <p className="text-xs font-black uppercase tracking-wider">Bersiap... Tanding Dimulai!</p>
          </motion.div>
        )}

        {/* Both Players Ready Card (Host VS Guest) */}
        <div className="grid grid-cols-2 gap-3 items-center">
          {/* Host Card */}
          <div className="p-4 bg-white border-2 border-slate-200 rounded-3xl text-center space-y-2 shadow-xs">
            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 inline-block">
              Tuan Rumah (Host)
            </span>
            <div className="w-14 h-14 rounded-2xl bg-cyan-100 border border-cyan-300 flex items-center justify-center text-3xl mx-auto shadow-xs">
              {hostPlayer?.avatar || '👦'}
            </div>
            <strong className="text-xs font-black text-slate-900 block truncate font-heading">
              {hostPlayer?.name || 'Menunggu...'}
            </strong>
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                hostPlayer?.isReady ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {hostPlayer?.isReady ? '✓ Siap!' : 'Belum Siap'}
            </span>
          </div>

          {/* Guest Card */}
          <div className="p-4 bg-white border-2 border-slate-200 rounded-3xl text-center space-y-2 shadow-xs">
            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 inline-block">
              {selectedMode === 'hafal_bersama' ? 'Partner Hafalan' : 'Penantang (Tamu)'}
            </span>
            <div className="w-14 h-14 rounded-2xl bg-rose-100 border border-rose-300 flex items-center justify-center text-3xl mx-auto shadow-xs">
              {guestPlayer?.avatar || '⌛'}
            </div>
            <strong className="text-xs font-black text-slate-900 block truncate font-heading">
              {guestPlayer?.name || 'Menunggu Teman...'}
            </strong>
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                guestPlayer?.isReady ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {guestPlayer?.isReady ? '✓ Siap!' : 'Menunggu Masuk'}
            </span>
          </div>
        </div>

        {/* Whitelisted Emotes Bar */}
        <div className="space-y-1.5">
          <span className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
            Kirim Salam & Emote Islami:
          </span>
          <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
            {CHAT_EMOTES.map((em, idx) => (
              <button
                key={idx}
                onClick={() => handleSendEmote(em.icon)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-cyan-300 text-slate-700 whitespace-nowrap cursor-pointer transition-colors shadow-2xs font-semibold flex items-center gap-1"
              >
                <span>{em.icon}</span>
                <span className="text-[11px]">{em.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Emote Bubble Display */}
        {chatEmotesReceived.length > 0 && (
          <div className="space-y-1">
            {chatEmotesReceived.map((item, idx) => (
              <div
                key={idx}
                className="p-2 bg-cyan-50 border border-cyan-200 rounded-2xl text-xs flex items-center gap-2 animate-in fade-in"
              >
                <span>{item.avatar}</span>
                <span className="font-bold text-slate-800">{item.sender}:</span>
                <span className="text-cyan-900 font-semibold">{item.emote}</span>
              </div>
            ))}
          </div>
        )}

        {/* Ready Action Button */}
        <Button
          variant={isReady ? 'coral' : 'green'}
          size="lg"
          fullWidth
          onClick={handleToggleReady}
          icon={isReady ? <XCircle size={18} /> : <CheckCircle2 size={18} />}
        >
          {isReady ? 'Batal Siap' : 'Saya Siap Bertanding!'}
        </Button>
      </div>
    );
  }

  // =========================================================================
  // RENDER 3: LIVE PLAYING ARENA (Synchronized & Bug-Free)
  // =========================================================================
  if (screen === 'playing') {
    const isHafalBersama = selectedMode === 'hafal_bersama';

    return (
      <div className="space-y-4 pb-24 animate-in fade-in duration-200">
        {/* Top Match Bar: Exit & Timer */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              clearAllTimers();
              if (isOnlineMode) globalDuelSocket.leaveRoom(roomCode);
              setScreen('lobby_select');
            }}
            className="flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-rose-600 bg-white border border-slate-200 px-3 py-1.5 rounded-2xl shadow-xs cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Keluar</span>
          </button>

          {/* Synchronized Server Countdown Timer */}
          <div
            className={`px-4 py-1.5 rounded-full border flex items-center gap-1.5 font-mono font-black text-sm shadow-xs ${
              timeLeft <= 3 ? 'bg-rose-500 text-white border-rose-600 animate-ping' : 'bg-white text-slate-800 border-slate-300'
            }`}
          >
            <Clock size={15} className={timeLeft <= 3 ? 'text-white' : 'text-amber-500'} />
            <span>{timeLeft}s</span>
          </div>

          <span className="text-xs font-bold text-slate-600">
            Ronde {currentRound + 1} / {totalRounds}
          </span>
        </div>

        {/* Battle HUD */}
        {isHafalBersama ? (
          // Cooperative Shared Ukhuwah Bar
          <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border-2 border-emerald-300 rounded-3xl p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-emerald-900 flex items-center gap-1.5">
                <HandHeart size={16} className="text-emerald-600" />
                <span>Target Ukhuwah Tim: {coopScore}%</span>
              </span>
              <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                Lulus Bersama jika ≥ 70%
              </span>
            </div>
            <div className="w-full bg-white h-3.5 rounded-full overflow-hidden border border-emerald-300 p-0.5">
              <motion.div
                animate={{ width: `${coopScore}%` }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-300"
              />
            </div>
          </div>
        ) : (
          // Competitive Dual HP Bars
          <div className="bg-white border-2 border-cyan-200 rounded-3xl p-4 shadow-sm space-y-3 relative overflow-hidden">
            {attackAnimation === 'player_attack' && (
              <motion.div
                initial={{ x: -100, opacity: 0 }}
                animate={{ x: 100, opacity: [0, 1, 0] }}
                className="absolute inset-y-0 left-1/3 w-32 bg-gradient-to-r from-cyan-400 to-amber-300 blur-md pointer-events-none"
              />
            )}
            {attackAnimation === 'enemy_attack' && (
              <motion.div
                initial={{ x: 100, opacity: 0 }}
                animate={{ x: -100, opacity: [0, 1, 0] }}
                className="absolute inset-y-0 right-1/3 w-32 bg-gradient-to-l from-rose-500 to-red-400 blur-md pointer-events-none"
              />
            )}

            <div className="grid grid-cols-2 gap-4 items-center">
              {/* Player Side */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-10 h-10 rounded-2xl bg-cyan-100 border border-cyan-300 flex items-center justify-center text-xl shrink-0 shadow-xs">
                    {me?.avatar || '👦'}
                  </span>
                  <div className="min-w-0">
                    <strong className="text-xs font-black text-slate-900 block truncate font-heading">
                      {me?.name || 'Santri'}
                    </strong>
                    <span className="text-[10px] text-cyan-700 font-bold">
                      {me?.score || 0} Poin
                    </span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="flex justify-between text-[9px] font-black text-slate-600">
                    <span>HP: {me?.hp || 0}%</span>
                    <Heart size={11} className="text-rose-500 fill-rose-500" />
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                    <motion.div
                      animate={{ width: `${me?.hp || 0}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${
                        (me?.hp || 0) > 50 ? 'bg-emerald-500' : (me?.hp || 0) > 25 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Opponent Side */}
              <div className="space-y-1.5 text-right">
                <div className="flex items-center justify-end gap-2">
                  <div className="min-w-0">
                    <strong className="text-xs font-black text-slate-900 block truncate font-heading">
                      {opponent?.name || 'Lawan'}
                    </strong>
                    <span className="text-[10px] text-rose-700 font-bold">
                      {opponent?.score || 0} Poin
                    </span>
                  </div>
                  <span className="w-10 h-10 rounded-2xl bg-rose-100 border border-rose-300 flex items-center justify-center text-xl shrink-0 shadow-xs">
                    {opponent?.avatar || '🧕'}
                  </span>
                </div>

                <div className="space-y-0.5">
                  <div className="flex justify-between text-[9px] font-black text-slate-600">
                    <Heart size={11} className="text-rose-500 fill-rose-500" />
                    <span>HP: {opponent?.hp || 0}%</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                    <motion.div
                      animate={{ width: `${opponent?.hp || 0}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${
                        (opponent?.hp || 0) > 50 ? 'bg-emerald-500' : (opponent?.hp || 0) > 25 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Question Card */}
        <div className="bg-white border-2 border-slate-200 rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span className="bg-cyan-50 text-cyan-800 px-2.5 py-0.5 rounded-full border border-cyan-200 uppercase tracking-wider text-[10px]">
              {currentQuestion.category}
            </span>
            <span>Nilai: 25 Poin</span>
          </div>

          <h3 className="text-sm font-black text-slate-900 font-heading leading-snug">
            {currentQuestion.question}
          </h3>

          {currentQuestion.arabicPrompt && (
            <div className="p-3 bg-amber-50/50 rounded-2xl border border-amber-200 text-center">
              <p className="font-arabic text-2xl text-slate-900 dir-rtl select-none leading-loose">
                {currentQuestion.arabicPrompt}
              </p>
            </div>
          )}

          {/* Options Grid (Options shuffled dynamically) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectAnswer = idx === currentQuestion.correctIndex;

              let btnStyle = 'bg-slate-50 hover:bg-cyan-50/80 border-slate-200 text-slate-800';
              if (selectedOption !== null) {
                if (isCorrectAnswer) {
                  btnStyle = 'bg-emerald-500 text-white border-emerald-600 shadow-sm';
                } else if (isSelected) {
                  btnStyle = 'bg-rose-500 text-white border-rose-600 shadow-sm';
                } else {
                  btnStyle = 'bg-slate-50 text-slate-400 border-slate-200 opacity-60';
                }
              }

              return (
                <button
                  key={idx}
                  onClick={() => (isOnlineMode ? handleSelectOptionOnline(idx) : handleSelectOptionOffline(idx))}
                  disabled={selectedOption !== null}
                  className={`p-3.5 rounded-2xl border-2 text-left font-bold text-xs transition-all flex items-center justify-between cursor-pointer select-none ${btnStyle}`}
                >
                  <span className="font-arabic text-sm">{opt}</span>
                  {selectedOption !== null && isCorrectAnswer && <CheckCircle2 size={16} />}
                  {selectedOption !== null && isSelected && !isCorrectAnswer && <XCircle size={16} />}
                </button>
              );
            })}
          </div>

          {/* Quick Reaction Bar */}
          <div className="pt-2 flex items-center justify-between border-t border-slate-100 text-xs">
            <span className="text-[10px] text-slate-400 font-medium">Kirim Reaksi:</span>
            <div className="flex gap-1">
              {CHAT_EMOTES.slice(0, 4).map((emoji, eIdx) => (
                <button
                  key={eIdx}
                  onClick={() => handleSendEmote(emoji.icon)}
                  className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-sm cursor-pointer"
                >
                  {emoji.icon}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Disconnect Modal Notice (Bug 5 Fix) */}
        {disconnectModalNotice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <div className="bg-white rounded-3xl p-5 max-w-sm w-full space-y-3 shadow-xl border-2 border-amber-300 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center text-2xl mx-auto">
                <WifiOff size={24} />
              </div>
              <h4 className="text-sm font-black text-slate-900 font-heading">
                Koneksi Lawan Terputus
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {disconnectModalNotice}
              </p>
              <div className="space-y-2 pt-2">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  onClick={() => {
                    setDisconnectModalNotice(null);
                    startFriendlyBotMatch(FRIENDLY_BOTS[0]);
                  }}
                  icon={<Bot size={16} />}
                >
                  Lanjut Lawan Bot Ramah (Offline)
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    setDisconnectModalNotice(null);
                    setScreen('lobby_select');
                  }}
                >
                  Kembali ke Beranda
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER 4: GAME OVER MODAL / SCREEN
  // =========================================================================
  const isCoop = selectedMode === 'hafal_bersama';
  const isWinner = isCoop
    ? gameOverResult?.isCoopPassed
    : gameOverResult?.winner?.id === (activeChild?.id || childId);

  return (
    <div className="space-y-4 pb-24 animate-in fade-in duration-200">
      {/* Synchronized Victory & Positive Feedback Celebration Modal */}
      {celebrationModalData?.isOpen && (
        <MilestoneCelebrationModal
          isOpen={celebrationModalData.isOpen}
          type={celebrationModalData.type}
          customBadgeText={celebrationModalData.badgeText}
          achievementTitle={celebrationModalData.title}
          achievementDescription={celebrationModalData.description}
          achievementIcon={celebrationModalData.icon}
          bonusStars={celebrationModalData.stars}
          bonusXp={celebrationModalData.xp}
          customQuote={celebrationModalData.quote}
          unlockedAbility={celebrationModalData.ability}
          actionButtonText="Alhamdulillah! Lihat Hasil Tanding"
          onClose={() => setCelebrationModalData((prev) => (prev ? { ...prev, isOpen: false } : null))}
        />
      )}

      <div className="bg-white border-2 border-amber-300 rounded-3xl p-6 shadow-xl text-center space-y-4 max-w-md mx-auto">
        <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 flex items-center justify-center text-4xl mx-auto shadow-md border-2 border-white animate-bounce">
          {isWinner ? '🏆' : '🤝'}
        </div>

        <div>
          <span className="text-[10px] font-black uppercase tracking-wider px-3 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 inline-block">
            {isCoop ? 'Hasil Sesi Hafal Bersama' : 'Pertandingan Usai'}
          </span>
          <h2 className="text-2xl font-black text-slate-900 font-heading mt-1">
            {isCoop
              ? gameOverResult?.isCoopPassed
                ? 'Alhamdulillah, Menang Bersama! 🎉'
                : 'MasyaAllah, Usaha Bagus Bersama! 🤝'
              : gameOverResult?.isDraw
              ? 'Hasil Seri! 🤝'
              : isWinner
              ? 'Selamat, Kamu Menang! 🎉'
              : 'Belum Menang, Tetap Semangat! 💪'}
          </h2>
          <p className="text-xs text-slate-600 font-medium mt-1">
            Poin kejujuran dan bintang kebaikan telah dicatat resmi ke dalam buku besarmu.
          </p>
        </div>

        {/* Score comparison */}
        <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200 text-center">
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase">{me?.name || 'Kamu'}</span>
            <span className="text-xl font-black text-cyan-700 block font-mono">
              {isOnlineMode ? me?.score || 0 : playerScoreOffline}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase">{opponent?.name || 'Lawan'}</span>
            <span className="text-xl font-black text-rose-700 block font-mono">
              {isOnlineMode ? opponent?.score || 0 : botScore}
            </span>
          </div>
        </div>

        {/* Rewards earned */}
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-around text-xs">
          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
            <Star size={16} className="text-amber-500 fill-amber-400" />
            <span>+{isWinner ? 5 : 2} Bintang</span>
          </div>
          <div className="flex items-center gap-1.5 font-bold text-cyan-800">
            <Sparkles size={16} className="text-cyan-500" />
            <span>+{isWinner ? 50 : 15} XP</span>
          </div>
        </div>

        {/* Celebration modal replay trigger */}
        {celebrationModalData && !celebrationModalData.isOpen && (
          <Button
            variant="outline"
            size="sm"
            fullWidth
            onClick={() => setCelebrationModalData((prev) => (prev ? { ...prev, isOpen: true } : null))}
            icon={<Sparkles size={16} className="text-amber-500 fill-amber-400" />}
          >
            Lihat Animasi Perayaan Kemenangan 🎉
          </Button>
        )}

        {/* Action buttons */}
        <div className="space-y-2 pt-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => {
              setScreen('lobby_select');
              setLobbySubTab('modes');
            }}
            icon={<RotateCcw size={18} />}
          >
            Tanding Lagi
          </Button>
          <Button
            variant="secondary"
            size="md"
            fullWidth
            onClick={onBack}
          >
            Kembali ke Game Hub
          </Button>
        </div>
      </div>
    </div>
  );
};
