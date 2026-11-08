import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BookOpen,
  Bookmark,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ArrowLeft,
  ChevronRight,
  Repeat,
  RotateCcw,
  Lightbulb,
  Sparkles,
  X,
  ShieldCheck,
  Mic,
  Square,
  CheckCircle2,
  Target,
  ListChecks,
  BarChart3,
  Activity,
} from 'lucide-react';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { filterSurahs, type SurahCategory } from '../../services/surahSearch';
import { SurahSearchField } from '../common/SurahSearchField';
import { SurahCategoryTabs } from '../common/SurahCategoryTabs';
import { getSurahAyahs } from '../../data/quranData';
import { RECITERS, getAyahAudioUrl, getAyahAudioFallbackUrl } from '../../data/recitersData';
import { AyahData, SurahMetadata, AyahRecording } from '../../types';
import { ArabicText } from '../common/ArabicText';
import { GlobalAudioManager } from '../../services/audioService';
import { SoundEffects } from '../../services/soundEffects';
import { TafsirService, AyahTafsirItem } from '../../services/tafsirService';
import { StorageService } from '../../services/storageService';
import { AudioRecordingService, RecordingState, RecordingResult, AudioQualityDiagnostics } from '../../services/recordingService';
import { postTilawahChunk } from '../../services/tilawahTransport';
import { TilawahRealtimeClient, TilawahRealtimeEvent } from '../../services/tilawahRealtime';
import { resolveTilawahMarker } from '../../services/tilawahMarker';
import { useAppAuth } from '../auth/ClerkAuthContext';
import { getDeterministicHiddenIndices } from '../../services/murojaahHiding';
import { countRecitationCoachWords, getRecitationCoachEventLabel, getRecitationCoachGuidance, getRecitationCoachModeLabel, summarizeRecitationCoachAyahs } from '../../services/recitationCoachGuidance';

interface TilawahModuleProps {
  childId: string;
  onBack: () => void;
  onOpenTafsir?: (surahNumber: number, ayahNumber: number) => void;
  onOpenHafalan?: (surahNumber?: number, ayahNumber?: number, mode?: TilawahCoachMode) => void;
  accountTier?: 'guest' | 'free' | 'pro';
  onOpenLoginModal?: () => void;
  onOpenPlanModal?: () => void;
  initialSurahNumber?: number;
  initialAyahNumber?: number;
  initialCoachMode?: TilawahCoachMode;
}

export type TilawahRecallMode = 'visible' | 'timbul' | 'menghilang' | '30%' | '0%';

type TilawahFeedback = {
  state: 'observed' | 'finalized' | 'rejected';
  storageReady: boolean;
  asrStatus: string;
  asrProvider: string;
  asrConfidence: number | null;
  asrQuality: { noSpeechProbability: number | null; averageLogProbability: number | null; compressionRatio: number | null; segmentCount: number } | null;
  transcript: string;
  matchedAyah: number | null;
  confidence: number;
  eventType: string;
  matchedWords: string[];
  unmatchedWords: string[];
  wordDiagnostics: Array<{
    status: 'matched' | 'missing' | 'extra' | 'repeated' | 'substitution';
    operation: 'match' | 'missing' | 'extra' | 'substitution';
    expectedWord: string | null;
    heardWord: string | null;
    expectedGlobalIndex: number | null;
    ayah: number | null;
    ayahWordIndex: number | null;
    similarity: number;
  }>;
  wordTimestamps: Array<{ word: string; start: number; end: number }>;
  sequenceAlert: boolean;
  chunkIndex: number;
  tajwidScore: number | null;
  makhrajScore: number | null;
  scoringStatus: string;
  calibratedConfidence: number;
  confidenceThreshold: number;
  mode: 'tracking' | 'search';
  searchStrategy: 'tracking_local' | 'quran_indexed' | 'page_fallback';
  segmentScore: number;
  skippedAyahCount: number;
  skippedAyahs: number[];
  wrongAyahs: number[];
};

type CoachDiagnostic = TilawahFeedback['wordDiagnostics'][number];
type TilawahCoachMode = 'follow_along' | 'search' | 'detection' | 'correction' | 'test';

type CoachWord = { word: string; start: number; end: number; chunkIndex: number };

type TilawahFinalSummary = {
  chunkCount: number;
  storedChunkCount: number;
  asrChunkCount: number;
  pendingChunkCount: number;
  failedChunkCount: number;
  alignedChunkCount: number;
  sequenceAlertCount: number;
  lowConfidenceCount: number;
  averageConfidence: number;
  ayahFindings: Array<{ ayah: number; matched: number; missing: number; extra: number; repeated: number; substitution: number; alerts: string[] }>;
  nextPracticeAyahs: number[];
  nextPracticeReason: string;
};

const normalizeArabicCoachWord = (value: string) => value
  .replace(/[ًٌٍَُِّْـٰٱإأآ]/g, '')
  .replace(/[ۣۖۗۚۛۙۘۚۜ۟۠ۡۢۤۥۦۧۨ۩]/g, '')
  .replace(/[^؀-ۿ\s]/g, '')
  .trim();

const coachProviderLabel = (provider: string) => {
  if (provider.includes('quran') || provider.includes('abdou')) return 'Quran-specific';
  if (provider === 'groq') return 'ASR server';
  if (!provider || provider === 'none') return 'Belum tersedia';
  return 'ASR server';
};

const coachConfidenceLabel = (value: number) => value > 0 ? `${Math.round(value * 100)}%` : 'Belum cukup data';

const mergeCoachDiagnostics = (previous: CoachDiagnostic[], incoming: CoachDiagnostic[]) => {
  const merged = new Map<string, CoachDiagnostic>();
  [...previous, ...incoming].forEach((item) => {
    const key = item.expectedGlobalIndex != null
      ? `expected:${item.expectedGlobalIndex}`
      : (item.ayah != null && item.ayahWordIndex != null
          ? `ayah:${item.ayah}:${item.ayahWordIndex}`
          : `heard:${item.status}:${normalizeArabicCoachWord(item.heardWord || '')}`);
    merged.set(key, item);
  });
  return [...merged.values()].slice(-400);
};

export const TilawahModule: React.FC<TilawahModuleProps> = ({
  childId,
  onBack,
  onOpenTafsir,
  accountTier = 'guest',
  onOpenLoginModal,
  onOpenPlanModal,
  onOpenHafalan,
  initialSurahNumber,
  initialAyahNumber,
  initialCoachMode,
}) => {
  // Tilawah Coach PRO panel toggle: users can expand the Coach panel directly on the mushaf
  // to recite with live speech recognition, or collapse it for calm reading.
  const [isReaderCoachUiEnabled, setIsReaderCoachUiEnabled] = useState<boolean>(false);
  // If null -> surah list; if set -> reading view
  const [activeSurah, setActiveSurah] = useState<SurahMetadata | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [surahCategory, setSurahCategory] = useState<SurahCategory>('juz30');

  // Reader state
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [isLoadingAyahs, setIsLoadingAyahs] = useState<boolean>(false);
  const [currentPlayingAyah, setCurrentPlayingAyah] = useState<number | null>(null);
  const [audioProgress, setAudioProgress] = useState(0);
  const [reciterId, setReciterId] = useState<string>('alafasy');
  const [fontFamily, setFontFamily] = useState<'noto' | 'amiri'>('noto');
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xl'>('large');
  const [bookmarkedAyahs, setBookmarkedAyahs] = useState<Set<number>>(new Set());
  const [readingHistory, setReadingHistory] = useState(() => StorageService.getTilawahHistory(childId));
  const [savedBookmarks, setSavedBookmarks] = useState(() => StorageService.getTilawahBookmarks(childId));
  const [bookmarkNotice, setBookmarkNotice] = useState('');
  const resumeAyahRef = useRef<number | null>(null);
  const loadedSurahRef = useRef<number | null>(null);
  const saveReadingPosition = (surahNumber: number, ayahNumber: number) => {
    try {
      StorageService.recordTilawahHistory(childId, surahNumber, ayahNumber);
      setReadingHistory(StorageService.getTilawahHistory(childId));
      setBookmarkNotice(`Posisi terakhir disimpan: ayat ${ayahNumber}.`);
    } catch { setBookmarkNotice('Posisi belum tersimpan. Penyimpanan browser tidak tersedia.'); }
  };
  const openReadingPosition = (surahNumber: number, ayahNumber: number) => {
    const surah = SURAHS_METADATA.find((item) => item.number === surahNumber);
    if (!surah || !Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > surah.ayahCount) return;
    resumeAyahRef.current = ayahNumber;
    setPracticeAyahNumber(ayahNumber);
    updateLiveMarker(null);
    setActiveSurah(surah);
  };
  const focusCorrectionAyah = (ayahNumber: number) => {
    if (!activeSurah || !Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > activeSurah.ayahCount) return;
    if (onOpenHafalan) {
      onOpenHafalan(activeSurah.number, ayahNumber, 'correction');
      return;
    }
    setPracticeScope('ayah');
    setPracticeAyahNumber(ayahNumber);
    setCoachMode('correction');
    setTilawahRecallMode('visible');
    updateLiveMarker(null);
    window.setTimeout(() => document.getElementById(`ayah-${ayahNumber}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
  };
  useEffect(() => {
    setReadingHistory(StorageService.getTilawahHistory(childId));
    setSavedBookmarks(StorageService.getTilawahBookmarks(childId));
    setBookmarkNotice('');
  }, [childId]);
  const [playMode, setPlayMode] = useState<'single' | 'continuous'>('continuous');
  const [practiceAyahNumber, setPracticeAyahNumber] = useState<number>(1);
  const [practiceScope, setPracticeScope] = useState<'ayah' | 'surah'>('ayah');
  const [coachMode, setCoachMode] = useState<TilawahCoachMode>('follow_along');
  const [tilawahRecallMode, setTilawahRecallMode] = useState<TilawahRecallMode>('visible');
  const [revealedTilawahWords, setRevealedTilawahWords] = useState<Record<string, Set<number>>>({});
  const [recordingEnabled, setRecordingEnabled] = useState(false);
  const [recordingSettingLoading, setRecordingSettingLoading] = useState(true);
  const [audioVolume, setAudioVolume] = useState<number>(0);
  const [practiceState, setPracticeState] = useState<RecordingState>('IDLE');
  const [practiceResult, setPracticeResult] = useState<RecordingResult | null>(null);
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [tilawahFeedback, setTilawahFeedback] = useState<TilawahFeedback | null>(null);
  const [tilawahUploadCount, setTilawahUploadCount] = useState(0);
  const [tilawahReviewStatus, setTilawahReviewStatus] = useState<string | null>(null);
  const [tilawahFinalSummary, setTilawahFinalSummary] = useState<TilawahFinalSummary | null>(null);
  const [tilawahAudioQuality, setTilawahAudioQuality] = useState<AudioQualityDiagnostics | null>(null);
  const [coachTimeline, setCoachTimeline] = useState<CoachWord[]>([]);
  const [coachWordDiagnostics, setCoachWordDiagnostics] = useState<CoachDiagnostic[]>([]);
  const [coachSkippedAyahs, setCoachSkippedAyahs] = useState<number[]>([]);
  const [coachWrongAyahs, setCoachWrongAyahs] = useState<number[]>([]);
  const [coachPlaybackUrl, setCoachPlaybackUrl] = useState<string | null>(null);
  const [coachPlaybackTime, setCoachPlaybackTime] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [liveEvent, setLiveEvent] = useState<'in_order' | 'word_mismatch' | 'low_confidence'>('low_confidence');
  const [liveMarker, setLiveMarker] = useState<{ ayah: number; wordIndex: number } | null>(null);
  const liveMarkerRef = useRef<{ ayah: number; wordIndex: number } | null>(null);
  const updateLiveMarker = (marker: { ayah: number; wordIndex: number } | null) => {
    liveMarkerRef.current = marker;
    setLiveMarker(marker);
  };
  const lastScrolledCoachAyahRef = useRef<number | null>(null);
  const lastScrolledReplayAyahRef = useRef<number | null>(null);
  const [isReplayingCoach, setIsReplayingCoach] = useState<boolean>(false);
  const [ayahMistakeFilter, setAyahMistakeFilter] = useState<'all' | 'needs_practice' | 'mastered'>('all');
  const [coachConnection, setCoachConnection] = useState('');
  const [sessionBusy, setSessionBusy] = useState(false);
  const sessionBusyRef = useRef(false);
  const appliedChunksRef = useRef(new Set<number>());
  const coachAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingTilawahUploadsRef = useRef<Set<Promise<void>>>(new Set());
  const pendingPcmDispatchesRef = useRef<Set<Promise<void>>>(new Set());
  const practiceDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tilawahUploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const liveChunkScheduledRef = useRef(0);
  const practiceRecorderRef = useRef<AudioRecordingService | null>(null);
  const uploadFinalRecordingRef = useRef<AudioRecordingService['onChunk']>(undefined);
  const tilawahSessionRef = useRef<string | null>(null);
  const tilawahSessionTokenRef = useRef<string | null>(null);
  const tilawahRevealEventsRef = useRef<Array<{ ayah: number; wordIndex: number; revealedAt: string }>>([]);
  const tilawahRealtimeRef = useRef<TilawahRealtimeClient | null>(null);
  const { getToken, isLoaded: authLoaded, isSignedIn } = useAppAuth();
  useEffect(() => {
    if (!initialSurahNumber) return;
    const surah = SURAHS_METADATA.find((item) => item.number === initialSurahNumber);
    if (!surah) return;
    const ayahNumber = Math.max(1, Math.min(surah.ayahCount, Number(initialAyahNumber || 1)));
    resumeAyahRef.current = ayahNumber;
    setPracticeAyahNumber(ayahNumber);
    setPracticeScope('ayah');
    if (initialCoachMode) setCoachMode(initialCoachMode);
    setActiveSurah(surah);
  }, [initialSurahNumber, initialAyahNumber, initialCoachMode]);
  useEffect(() => {
    let cancelled = false;
    setRecordingEnabled(false);
    setRecordingSettingLoading(true);
    void (async () => {
      try {
        const token = await getToken();
        if (!token) {
          if (!cancelled) setRecordingEnabled(accountTier !== 'pro' && StorageService.getTilawahRecordingEnabled(childId));
          return;
        }
        const response = await fetch(`/api/parent/children/${encodeURIComponent(childId)}/tilawah-recording`, { headers: { Authorization: `Bearer ${token}` } });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Izin rekaman belum dapat diperiksa.');
        if (!cancelled) setRecordingEnabled(payload.enabled === true);
      } catch {
        if (!cancelled) setRecordingEnabled(false);
      } finally {
        if (!cancelled) setRecordingSettingLoading(false);
      }
    })();
    const onSettingChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ childId: string; enabled: boolean }>).detail;
      if (detail?.childId === childId) setRecordingEnabled(detail.enabled === true);
    };
    window.addEventListener('tilawah-recording-setting-changed', onSettingChanged);
    return () => { cancelled = true; window.removeEventListener('tilawah-recording-setting-changed', onSettingChanged); };
  }, [childId, accountTier, getToken]);
  useEffect(() => {
    if (practiceState !== 'RECORDING' || !liveMarker || lastScrolledCoachAyahRef.current === liveMarker.ayah) return;
    lastScrolledCoachAyahRef.current = liveMarker.ayah;
    document.getElementById(`ayah-${liveMarker.ayah}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [liveMarker, practiceState]);

  // Ayah Tafsir Modal State
  const [activeTafsirModal, setActiveTafsirModal] = useState<{
    surahNumber: number;
    ayahNumber: number;
    surahName: string;
    data?: AyahTafsirItem;
    isLoading: boolean;
  } | null>(null);
  const [isNarratingTafsir, setIsNarratingTafsir] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const cancelTilawahSession = async (sessionId: string, fallbackToken?: string | null) => {
    const token = fallbackToken || await getToken().catch(() => null);
    if (!token) return false;
    await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'cancel' }),
    }).catch(() => {});
    return true;
  };

  useEffect(() => () => {
    if (practiceDurationTimerRef.current) clearTimeout(practiceDurationTimerRef.current);
    const sessionId = tilawahSessionRef.current;
    const sessionToken = tilawahSessionTokenRef.current;
    tilawahSessionRef.current = null;
    tilawahSessionTokenRef.current = null;
    if (sessionId) void cancelTilawahSession(sessionId, sessionToken);
    tilawahRealtimeRef.current?.close();
    tilawahRealtimeRef.current = null;
    practiceRecorderRef.current?.cleanup();
  }, []);

  useEffect(() => () => {
    if (coachPlaybackUrl) URL.revokeObjectURL(coachPlaybackUrl);
  }, [coachPlaybackUrl]);

  // Filter surahs
  const filteredSurahs = useMemo(() => filterSurahs(SURAHS_METADATA, searchQuery, surahCategory), [searchQuery, surahCategory]);

  const coachWordStatusCounts = useMemo(() => countRecitationCoachWords(coachWordDiagnostics), [coachWordDiagnostics]);
  const coachAyahSummaries = useMemo(() => summarizeRecitationCoachAyahs(coachWordDiagnostics), [coachWordDiagnostics]);

  const activeReplayWord = useMemo(() => {
    if (!isReplayingCoach || !coachTimeline.length) return null;
    return coachTimeline.find((item) => coachPlaybackTime >= item.start && coachPlaybackTime <= item.end) || null;
  }, [isReplayingCoach, coachTimeline, coachPlaybackTime]);

  const surahRecordingsMap = useMemo(() => {
    if (!activeSurah) return new Map<number, AyahRecording>();
    const recs = StorageService.getRecordings(childId).filter((r) => r.surahNumber === activeSurah.number);
    const map = new Map<number, AyahRecording>();
    recs.forEach((r) => map.set(r.ayahNumber, r));
    return map;
  }, [activeSurah, childId, practiceResult]);

  const weakAyahNumbers = useMemo(() => {
    const list: number[] = [];
    surahRecordingsMap.forEach((rec, ayahNum) => {
      const isWeak = (rec.missingWords && rec.missingWords.length > 0) || (rec.extraWords && rec.extraWords.length > 0) || rec.needsReview || (rec.score > 0 && rec.score < 75);
      if (isWeak) list.push(ayahNum);
    });
    return list;
  }, [surahRecordingsMap]);

  const masteredAyahNumbers = useMemo(() => {
    const list: number[] = [];
    surahRecordingsMap.forEach((rec, ayahNum) => {
      const isMastered = (!rec.missingWords || rec.missingWords.length === 0) && (!rec.extraWords || rec.extraWords.length === 0) && !rec.needsReview && (rec.score >= 75 || rec.scoreStatus === 'observed');
      if (isMastered) list.push(ayahNum);
    });
    return list;
  }, [surahRecordingsMap]);

  const displayedAyahs = useMemo(() => {
    if (ayahMistakeFilter === 'needs_practice') {
      return ayahs.filter((a) => weakAyahNumbers.includes(a.ayahNumber));
    }
    if (ayahMistakeFilter === 'mastered') {
      return ayahs.filter((a) => masteredAyahNumbers.includes(a.ayahNumber));
    }
    return ayahs;
  }, [ayahs, ayahMistakeFilter, weakAyahNumbers, masteredAyahNumbers]);

  useEffect(() => {
    if (!isReplayingCoach || !activeReplayWord) return;
    const target = ayahs.find((a) => a.words?.some((w) => normalizeArabicCoachWord(w.arabic) === normalizeArabicCoachWord(activeReplayWord.word)));
    if (target && lastScrolledReplayAyahRef.current !== target.ayahNumber) {
      lastScrolledReplayAyahRef.current = target.ayahNumber;
      document.getElementById(`ayah-${target.ayahNumber}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeReplayWord, isReplayingCoach, ayahs]);

  // Load Ayahs when active surah is selected
  useEffect(() => {
    // Global stop listener: when any other module starts playing or GlobalAudioManager.stopAll() is invoked
    const unsub = GlobalAudioManager.addStopListener((source) => {
      // If the audio that started playing is this Tilawah audio itself, do not stop!
      if (source && audioRef.current && source === audioRef.current) {
        return;
      }
      if (source && coachAudioRef.current && source === coachAudioRef.current) {
        return;
      }
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        GlobalAudioManager.unregisterRawAudio(audioRef.current);
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        } catch (e) {}
        audioRef.current = null;
      }
      if (coachAudioRef.current) {
        try {
          coachAudioRef.current.pause();
        } catch (e) {}
      }
      setCurrentPlayingAyah(null);
      setAudioProgress(0);
    });

    if (!activeSurah) {
      handleStopAudio();
      return () => unsub();
    }

    let isMounted = true;
    loadedSurahRef.current = null;
    setIsLoadingAyahs(true);
    getSurahAyahs(activeSurah.number).then((data) => {
      if (isMounted) {
        loadedSurahRef.current = activeSurah.number;
        setAyahs(data);
        setBookmarkedAyahs(new Set(StorageService.getTilawahBookmarks(childId)
          .filter((item) => item.surahNumber === activeSurah.number)
          .map((item) => item.ayahNumber)));
        setIsLoadingAyahs(false);
      }
    });

    return () => {
      isMounted = false;
      unsub();
      handleStopAudio();
    };
  }, [activeSurah, childId]);

  useEffect(() => {
    if (!activeSurah || loadedSurahRef.current !== activeSurah.number || isLoadingAyahs || resumeAyahRef.current == null) return;
    const target = document.getElementById(`ayah-${resumeAyahRef.current}`);
    if (!target) return;
    target.scrollIntoView({ block: 'start', behavior: 'auto' });
    target.focus({ preventScroll: true });
    resumeAyahRef.current = null;
  }, [activeSurah, isLoadingAyahs, ayahs]);

  const handlePlayAyah = (
    ayahNumber: number,
    forceSingle: boolean = false,
    forceRestart: boolean = false,
    customReciter?: string
  ) => {
    if (!activeSurah) return;
    if (practiceState === 'RECORDING') return;
    saveReadingPosition(activeSurah.number, ayahNumber);

    // Toggle pause if clicking already playing ayah (unless forceRestart is true)
    if (!forceRestart && currentPlayingAyah === ayahNumber && audioRef.current && !audioRef.current.paused) {
      handleStopAudio();
      return;
    }

    // Stop and unregister existing audio cleanly
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      GlobalAudioManager.unregisterRawAudio(audioRef.current);
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch (e) {}
      audioRef.current = null;
    }

    const currentReciter = customReciter || reciterId;
    const url = getAyahAudioUrl(currentReciter, activeSurah.number, ayahNumber);
    const audio = new Audio(url);
    audio.preload = 'auto';

    audioRef.current = audio;
    setCurrentPlayingAyah(ayahNumber);
    setAudioProgress(0);

    // Register with global coordinator and stop any other audio source
    GlobalAudioManager.registerRawAudio(audio);
    GlobalAudioManager.notifyPlayStarted(audio);

    // Auto-scroll into view smoothly
    setTimeout(() => {
      const el = document.getElementById(`ayah-${ayahNumber}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);

    audio.onerror = () => {
      if (audioRef.current !== audio) return;
      console.warn('Audio primary URL failed, trying fallback URL');
      const fallbackUrl = getAyahAudioFallbackUrl(currentReciter, activeSurah.number, ayahNumber);
      if (audio.src !== fallbackUrl) {
        audio.src = fallbackUrl;
        audio.load();
        audio.play().catch(() => {
          GlobalAudioManager.unregisterRawAudio(audio);
          if (audioRef.current === audio) {
            audioRef.current = null;
            setCurrentPlayingAyah(null);
          }
        });
      } else {
        GlobalAudioManager.unregisterRawAudio(audio);
        if (audioRef.current === audio) {
          audioRef.current = null;
          setCurrentPlayingAyah(null);
        }
      }
    };

    audio.ontimeupdate = () => {
      if (audio.duration > 0) setAudioProgress(Math.min(100, (audio.currentTime / audio.duration) * 100));
    };
    audio.onloadedmetadata = () => setAudioProgress(0);

    audio.onended = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      if (audioRef.current !== audio) {
        return;
      }

      if (playMode === 'single' || forceSingle) {
        audioRef.current = null;
        setCurrentPlayingAyah(null);
        setAudioProgress(0);
        return;
      }

      // Continuous play: play next ayah if available and not stopped
      const nextNum = ayahNumber + 1;
      if (nextNum <= activeSurah.ayahCount) {
        handlePlayAyah(nextNum);
      } else {
        audioRef.current = null;
        setCurrentPlayingAyah(null);
        setAudioProgress(0);
      }
    };

    audio.play().catch((err) => {
      console.warn('Playback error or waiting user interaction:', err);
    });
  };

  const handleStopAudio = () => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      GlobalAudioManager.unregisterRawAudio(audioRef.current);
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch (e) {}
      audioRef.current = null;
    }
    if (coachAudioRef.current) {
      try {
        coachAudioRef.current.pause();
      } catch (e) {}
    }
    setCurrentPlayingAyah(null);
    setAudioProgress(0);
  };

  const handleNextAyah = () => {
    if (!activeSurah) return;
    const target = currentPlayingAyah ? Math.min(currentPlayingAyah + 1, activeSurah.ayahCount) : 1;
    handlePlayAyah(target, false, true);
  };

  const handlePrevAyah = () => {
    if (!activeSurah) return;
    const target = currentPlayingAyah ? Math.max(currentPlayingAyah - 1, 1) : 1;
    handlePlayAyah(target, false, true);
  };

  const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca audio'));
    reader.readAsDataURL(blob);
  });

  const handleStartTilawahPractice = async () => {
    if (accountTier !== 'pro' || !activeSurah || sessionBusyRef.current || !recordingEnabled || recordingSettingLoading) return;
    sessionBusyRef.current = true;
    setSessionBusy(true);
    setCoachConnection('Menyiapkan mikrofon dan sesi…');
    try {
    handleStopAudio();
    GlobalAudioManager.stopAll();
    setPracticeError(null);
    setTilawahFeedback(null);
    setTilawahReviewStatus(null);
    setTilawahFinalSummary(null);
    setTilawahAudioQuality(null);
    setTilawahUploadCount(0);
    setCoachTimeline([]);
    setCoachWordDiagnostics([]);
    setCoachSkippedAyahs([]);
    setCoachWrongAyahs([]);
    tilawahRealtimeRef.current?.close();
    tilawahRealtimeRef.current = null;
    setCoachPlaybackTime(0);
    setCoachPlaybackUrl(null);
    setRevealedTilawahWords({});
    tilawahRevealEventsRef.current = [];
    setLiveTranscript('');
    setLiveEvent('low_confidence');
    updateLiveMarker(null);
    lastScrolledCoachAyahRef.current = null;
    appliedChunksRef.current.clear();
    liveChunkScheduledRef.current = 0;
    pendingPcmDispatchesRef.current.clear();
    setPracticeResult(null);
    tilawahSessionTokenRef.current = null;
    const recorder = practiceRecorderRef.current || new AudioRecordingService();
    practiceRecorderRef.current = recorder;
    recorder.onStateChange = setPracticeState;
    recorder.onVolumeChange = (vol) => setAudioVolume(vol);
    recorder.onLifecycleChange = (event) => {
      if (event.type === 'foreground_recovered') {
        tilawahRealtimeRef.current?.reconnectNow();
      }
      if (event.type === 'background' || event.type === 'foreground_recovered') setCoachConnection(event.message);
      if (event.type === 'microphone_interrupted' || event.type === 'page_exit') setPracticeError(event.message);
    };

    let token: string | null = null;
    try {
      token = await getToken();
    } catch {
      token = null;
    }

    // PRO sessions are streamed to the server for R2/ASR observation. Free
    // users can still try the microphone locally without silently creating a
    // cloud record or changing their entitlement.
    if (token && accountTier === 'pro') {
      try {
        const response = await fetch('/api/tilawah/sessions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            childId,
            module: 'tilawah',
            surahNumber: activeSurah.number,
            startAyah: practiceAyahNumber,
            endAyah: coachMode === 'follow_along' || practiceScope === 'surah' ? activeSurah.ayahCount : practiceAyahNumber,
            source: 'tilawah_reader',
            metadata: { practiceScope, coachMode },
          }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.error || 'Sesi Coach tidak dapat dibuat. Silakan login ulang.');
        }
        const payload = await response.json();
        tilawahSessionRef.current = payload.session?.id || null;
        tilawahSessionTokenRef.current = token;
        if (!tilawahSessionRef.current) throw new Error('Sesi Coach tidak memiliki ID yang valid.');
      } catch (error) {
        const abandonedSessionId = tilawahSessionRef.current;
        tilawahSessionRef.current = null;
        tilawahSessionTokenRef.current = null;
        if (abandonedSessionId) void cancelTilawahSession(abandonedSessionId, token);
        setPracticeError(error instanceof Error ? error.message : 'Sesi Coach tidak tersedia.');
        return;
      }
    } else if (accountTier === 'pro') {
      setPracticeError('Sesi akun belum siap. Muat ulang halaman atau masuk kembali, lalu coba rekam lagi.');
      return;
    }

    recorder.onChunk = undefined;
    recorder.onPcmChunk = undefined;

    const applyServerLiveMarker = (payload: any) => {
      const transcript = String(payload.chunk?.transcript || '').trim();
      const eventType = String(payload.alignment?.eventType || 'low_confidence');
      const committed = payload.alignment?.positionCommitted === true;
      const sequenceAlert = committed && ['skip_ayah', 'wrong_ayah', 'word_mismatch', 'backward_reading'].includes(eventType);
      setLiveTranscript(transcript);
      setLiveEvent(sequenceAlert ? 'word_mismatch' : committed && eventType === 'in_order' ? 'in_order' : 'low_confidence');
      const marker = resolveTilawahMarker(payload.alignment);
      if (marker) {
        updateLiveMarker(marker);
        // Follow up active ayah state in real-time across verses
        if (practiceAyahNumber !== marker.ayah) {
          setPracticeAyahNumber(marker.ayah);
        }
        // Auto-reveal words in real-time as the reader recites in Quran recall mode
        const key = `${activeSurah.number}:${marker.ayah}`;
        setRevealedTilawahWords((current) => {
          const existingSet = current[key] ? new Set(current[key]) : new Set<number>();
          if (!existingSet.has(marker.wordIndex)) {
            existingSet.add(marker.wordIndex);
            return { ...current, [key]: existingSet };
          }
          return current;
        });
      }
      if (marker && committed) saveReadingPosition(activeSurah.number, marker.ayah);
    };

    const applyServerChunkPayload = (payload: any, chunkIndex: number, isLive: boolean) => {
      if (appliedChunksRef.current.has(chunkIndex)) return;
      appliedChunksRef.current.add(chunkIndex);
      setCoachConnection(payload.alignment?.positionCommitted === true
        ? 'Posisi bacaan terbaru ditemukan. Lanjutkan dengan tempo nyaman.'
        : 'Audio diterima. Coach masih mencari posisi bacaan; lanjutkan beberapa kata lagi.');
      setTilawahUploadCount((count) => count + 1);
      applyServerLiveMarker(payload);
      const wordTimestamps = Array.isArray(payload.asr?.wordTimestamps) ? payload.asr.wordTimestamps.flatMap((item: any) => {
        const start = Number(item?.start);
        const end = Number(item?.end);
        const word = typeof item?.word === 'string' ? item.word.trim() : '';
        return word && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= 0
          ? [{ word, start: Math.min(start, end), end: Math.max(start, end) }]
          : [];
      }) : [];
      const committed = payload.alignment?.positionCommitted === true;
      const wordDiagnostics = committed && Array.isArray(payload.alignment?.wordDiagnostics) ? payload.alignment.wordDiagnostics as CoachDiagnostic[] : [];
      const skippedAyahs = committed && Array.isArray(payload.alignment?.skippedAyahs) ? payload.alignment.skippedAyahs.map((value: unknown) => Number(value)).filter((value: number) => Number.isInteger(value) && value > 0) : [];
      const wrongAyahs = committed && Array.isArray(payload.alignment?.wrongAyahs) ? payload.alignment.wrongAyahs.map((value: unknown) => Number(value)).filter((value: number) => Number.isInteger(value) && value > 0) : [];
      setCoachTimeline((previous) => [...previous, ...wordTimestamps.map((item: { word: string; start: number; end: number }) => ({ ...item, chunkIndex }))].slice(-300));
      setCoachWordDiagnostics((previous) => mergeCoachDiagnostics(previous, wordDiagnostics));
      setCoachSkippedAyahs((previous) => [...new Set([...previous, ...skippedAyahs])].sort((left, right) => left - right));
      setCoachWrongAyahs((previous) => [...new Set([...previous, ...wrongAyahs])].sort((left, right) => left - right));

      // Tarteel AI auto-reveal: automatically unmask words as the reciter recites them correctly in recall modes
      if (committed && wordDiagnostics.length > 0) {
        const matchedItems = wordDiagnostics.filter(
          (d) => d.status === 'matched' && d.ayah != null && d.ayahWordIndex != null
        );
        if (matchedItems.length > 0) {
          setRevealedTilawahWords((current) => {
            const next = { ...current };
            for (const item of matchedItems) {
              const key = `${activeSurah.number}:${item.ayah}`;
              const existingSet = next[key] ? new Set(next[key]) : new Set<number>();
              existingSet.add(item.ayahWordIndex!);
              next[key] = existingSet;
            }
            return next;
          });
        }
      }
      setTilawahFeedback({
        state: payload.state || 'observed',
        storageReady: Boolean(payload.storageReady),
        asrStatus: payload.asr?.status || 'unavailable',
        asrProvider: String(payload.asr?.provider || 'none'),
        asrConfidence: typeof payload.asr?.asrConfidence === 'number' ? payload.asr.asrConfidence : null,
        asrQuality: payload.asr?.asrQuality && typeof payload.asr.asrQuality === 'object' ? payload.asr.asrQuality : null,
        transcript: payload.chunk?.transcript || '',
        matchedAyah: committed ? payload.alignment?.matchedAyah ?? null : null,
        confidence: committed ? Number(payload.alignment?.confidence || 0) : 0,
        eventType: committed ? payload.alignment?.eventType || 'low_confidence' : 'low_confidence',
        matchedWords: committed ? payload.alignment?.matchedWords || [] : [],
        unmatchedWords: committed ? payload.alignment?.unmatchedWords || [] : [],
        wordDiagnostics,
        wordTimestamps,
        sequenceAlert: committed && ['skip_ayah', 'wrong_ayah', 'word_mismatch', 'backward_reading'].includes(payload.alignment?.eventType),
        chunkIndex,
        tajwidScore: payload.alignment?.tajwidScore ?? null,
        makhrajScore: payload.alignment?.makhrajScore ?? null,
        scoringStatus: payload.alignment?.scoringStatus || 'not_scored',
        calibratedConfidence: Number(payload.alignment?.calibratedConfidence ?? payload.alignment?.confidence ?? 0),
        confidenceThreshold: Number(payload.alignment?.confidenceThreshold ?? 0.45),
        mode: payload.alignment?.mode === 'search' ? 'search' : 'tracking',
        searchStrategy: payload.alignment?.searchStrategy === 'quran_indexed' ? 'quran_indexed' : payload.alignment?.searchStrategy === 'page_fallback' ? 'page_fallback' : 'tracking_local',
        segmentScore: Number(payload.alignment?.segmentScore || 0),
        skippedAyahCount: Number(payload.alignment?.skippedAyahCount || 0),
        skippedAyahs,
        wrongAyahs,
      });
    };

    const enqueueServerChunk = (chunk: Blob, chunkIndex: number, timing: { startMs: number; endMs: number; audioQuality?: AudioQualityDiagnostics }, isLive: boolean, archiveOnly = false) => {
      // Alignment depends on the preceding chunk; process each session in order.
      const performUpload = async () => {
        const sessionId = tilawahSessionRef.current;
        const uploadToken = archiveOnly ? (await getToken().catch(() => null) || tilawahSessionTokenRef.current) : token;
        if (!sessionId || !uploadToken) throw new Error('Login berakhir sebelum audio terkirim. Masuk kembali lalu coba kirim ulang.');
        try {
          const audioDataUrl = await blobToDataUrl(chunk);
          const idempotencyKey = `${sessionId}:${chunkIndex}:${chunk.size}:${timing.startMs}:${timing.endMs}`;
          const isMultiAyahMode = coachMode === 'follow_along' || coachMode === 'search' || coachMode === 'detection' || practiceScope === 'surah';
          const targetAyahForChunk = isMultiAyahMode ? (liveMarkerRef.current?.ayah ?? practiceAyahNumber) : practiceAyahNumber;
          const { payload } = await postTilawahChunk(
            `/api/tilawah/sessions/${encodeURIComponent(sessionId)}/chunks`,
            uploadToken,
            idempotencyKey,
            {
                chunkIndex,
                idempotencyKey,
                mimeType: chunk.type || 'audio/webm',
                byteSize: chunk.size,
                audioDataUrl,
                metadata: {
                  module: 'tilawah',
                  surahNumber: activeSurah.number,
                  ayahNumber: targetAyahForChunk,
                  pageNumber: ayahs.find((ayah) => ayah.ayahNumber === targetAyahForChunk)?.page,
                  chunkStartMs: timing.startMs,
                  chunkEndMs: timing.endMs,
                  audioQuality: timing.audioQuality,
                  liveMarker: isLive,
                  archiveOnly,
                  coachMode,
                },
            },
          );
          if (archiveOnly) {
            if (!payload.storageReady) throw new Error('Rekaman utuh belum tersimpan di R2.');
            setTilawahUploadCount((count) => count + 1);
          } else applyServerChunkPayload(payload, chunkIndex, isLive);
        } catch (error) {
          // A network hiccup must not stop local recording; the next window can
          // still be uploaded and the user gets a clear observed-state notice.
          setPracticeError(error instanceof Error ? error.message : 'Sebagian audio belum terkirim.');
          throw error;
        }
      };
      const uploadPromise = archiveOnly ? performUpload() : tilawahUploadQueueRef.current.then(performUpload);
      if (!archiveOnly) tilawahUploadQueueRef.current = uploadPromise.catch(() => undefined);
      pendingTilawahUploadsRef.current.add(uploadPromise);
      void uploadPromise.then(
        () => pendingTilawahUploadsRef.current.delete(uploadPromise),
        () => pendingTilawahUploadsRef.current.delete(uploadPromise),
      );
      return uploadPromise;
    };

    if (tilawahSessionRef.current && token) {
      const realtimeClient = new TilawahRealtimeClient(tilawahSessionRef.current, token, (event: TilawahRealtimeEvent) => {
        if (event.type === 'word_update') {
          applyServerChunkPayload({
            state: 'observed',
            storageReady: true,
            chunk: event.chunk,
            asr: event.asr,
            alignment: event.alignment,
            audioWindow: event.audioWindow,
          }, Number(event.sequence || 0), true);
        } else if (event.type === 'processing_lag') {
          setCoachConnection('Analisis sedang terlambat. Rekaman masih berjalan; penanda akan menyusul.');
        } else if (event.type === 'position_recovered') {
          setCoachConnection('Posisi bacaan dipulihkan. Melanjutkan analisis.');
        } else if (event.type === 'session_state' && event.state === 'reconnecting') {
          setCoachConnection('Koneksi terputus. Mencoba tersambung kembali; rekaman tetap berjalan.');
        } else if (event.type === 'session_state' && event.state === 'connected') {
          setCoachConnection('Terhubung. Menunggu hasil bacaan pertama.');
        } else if (event.type === 'session_state' && event.state === 'failed') {
          setPracticeError(String(event.message || 'Realtime Coach terputus; mencoba fallback HTTP.'));
        }
      });
      tilawahRealtimeRef.current = realtimeClient;
      if (!(await realtimeClient.connect())) {
        realtimeClient.close();
        tilawahRealtimeRef.current = null;
        setCoachConnection('Koneksi langsung belum tersedia. Audio dikirim bertahap; hasil mungkin lebih lambat.');
      }
    }

    if (tilawahSessionRef.current) {
      recorder.onPcmChunk = (chunk, chunkIndex, timing) => {
        liveChunkScheduledRef.current += 1;
        // Reserve chunk 0 for the complete-recording fallback. Every live
        // marker window is a standalone WAV and therefore independently
        // decodable by the server ASR provider.
        const sequence = chunkIndex + 1;
        const realtimeClient = tilawahRealtimeRef.current;
        let dispatch: Promise<void>;
        if (realtimeClient && !realtimeClient.isClosed() && tilawahSessionRef.current && token) {
          dispatch = chunk.arrayBuffer().then((audio) => {
            const idempotencyKey = `${tilawahSessionRef.current}:${sequence}:${chunk.size}:${timing.startMs}:${timing.endMs}`;
            const isMultiAyahMode = coachMode === 'follow_along' || coachMode === 'search' || coachMode === 'detection' || practiceScope === 'surah';
          const targetAyahForChunk = isMultiAyahMode ? (liveMarkerRef.current?.ayah ?? practiceAyahNumber) : practiceAyahNumber;
            return realtimeClient.sendWindow({
              sequence,
              idempotencyKey,
              mimeType: 'audio/wav',
              byteSize: chunk.size,
              audio,
              metadata: {
                module: 'tilawah',
                surahNumber: activeSurah.number,
                ayahNumber: targetAyahForChunk,
                pageNumber: ayahs.find((ayah) => ayah.ayahNumber === targetAyahForChunk)?.page,
                chunkStartMs: timing.startMs,
                chunkEndMs: timing.endMs,
                audioQuality: timing.audioQuality,
                liveMarker: true,
                coachMode,
              },
            });
          }).catch(async () => {
            const fallback = await enqueueServerChunk(chunk, sequence, timing, true);
            realtimeClient.acknowledgeExternally(sequence);
            return fallback;
          });
        } else {
          dispatch = enqueueServerChunk(chunk, chunkIndex + 1, timing, true);
        }
        pendingPcmDispatchesRef.current.add(dispatch);
        void dispatch.then(
          () => pendingPcmDispatchesRef.current.delete(dispatch),
          () => pendingPcmDispatchesRef.current.delete(dispatch),
        );
        return dispatch;
      };
    }
    uploadFinalRecordingRef.current = (chunk, chunkIndex, timing) => enqueueServerChunk(chunk, chunkIndex, timing || { startMs: 0, endMs: 0 }, false, true);

    const started = await recorder.startRecording(false);
    if (!started) {
      const abandonedSessionId = tilawahSessionRef.current;
      tilawahSessionRef.current = null;
      tilawahSessionTokenRef.current = null;
      if (abandonedSessionId) void cancelTilawahSession(abandonedSessionId, token);
      setPracticeError(recorder.errorMessage || 'Mikrofon belum dapat digunakan.');
    }
    if (started && accountTier !== 'pro') setCoachConnection('Merekam latihan lokal. Analisis bacaan tersedia untuk PRO.');
    if (started) {
      window.setTimeout(() => {
        document.getElementById(`ayah-${practiceAyahNumber}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
      // Leave a margin before the server's two-hour timestamp boundary.
      practiceDurationTimerRef.current = setTimeout(() => {
        setCoachConnection('Batas rekaman hampir dua jam. Menyimpan hasil latihan sekarang…');
        void handleStopTilawahPractice();
      }, 115 * 60 * 1000);
    }
    } finally {
      sessionBusyRef.current = false;
      setSessionBusy(false);
    }
  };

  const handleStopTilawahPractice = async () => {
    const recorder = practiceRecorderRef.current;
    if (!recorder || recorder.state !== 'RECORDING' || sessionBusyRef.current) return;
    if (practiceDurationTimerRef.current) clearTimeout(practiceDurationTimerRef.current);
    practiceDurationTimerRef.current = null;
    sessionBusyRef.current = true;
    setSessionBusy(true);
    setCoachConnection('Menyelesaikan rekaman dan menunggu hasil analisis…');
    const activeSessionId = tilawahSessionRef.current;
    let recordingStopped = false;
    try {
      const result = await recorder.stopRecording();
      recordingStopped = true;
      setAudioVolume(0);
      setPracticeResult(result);
      setTilawahAudioQuality(result.audioQuality || null);
      const nextCoachUrl = URL.createObjectURL(result.blob);
      setCoachPlaybackUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextCoachUrl;
      });
      setCoachPlaybackTime(0);
      // Long sessions can exceed the per-request archive limit. Their standalone
      // WAV windows are already durable in R2 and can be replayed in sequence.
      if (result.durationSeconds > 2 * 60 * 60) throw new Error('Sesi melebihi batas 2 jam. Rekaman lokal tetap tersedia; akhiri latihan lebih awal.');
      let archiveUploadError: unknown = null;
      if (result.blob.size <= 8 * 1024 * 1024) {
        if (!uploadFinalRecordingRef.current) throw new Error('Pengunggah rekaman utuh belum siap. Rekaman tetap tersedia di perangkat ini.');
        try {
          await uploadFinalRecordingRef.current(result.blob, 0, {
            startMs: 0, endMs: Math.round(result.durationSeconds * 1000), audioQuality: result.audioQuality,
          });
        } catch (error) {
          archiveUploadError = error;
          if (liveChunkScheduledRef.current === 0) throw error;
        }
      } else if (liveChunkScheduledRef.current === 0) {
        throw new Error('Rekaman melebihi 8 MB dan belum ada bagian audio yang terkirim. Rekaman masih tersedia di perangkat ini.');
      }
      const realtimeClient = tilawahRealtimeRef.current;
      if (realtimeClient) await realtimeClient.flush();
      realtimeClient?.close();
      tilawahRealtimeRef.current = null;
      // Closing the socket can trigger HTTP fallback. Wait for those dispatches
      // before finalizing, including ones still converting the final PCM blob.
      const dispatched = await Promise.allSettled(Array.from(pendingPcmDispatchesRef.current));
      const pendingUploads = await Promise.allSettled(Array.from(pendingTilawahUploadsRef.current));
      if (archiveUploadError || dispatched.some((upload) => upload.status === 'rejected') || pendingUploads.some((upload) => upload.status === 'rejected')) {
        setPracticeError('Sebagian audio belum terkirim. Hasil Coach mungkin tidak lengkap; rekaman lokal tetap bisa diputar.');
      }
      const sessionId = tilawahSessionRef.current;
      const sessionToken = tilawahSessionTokenRef.current;
      const coachPractice = {
        mode: coachMode,
        recallMode: tilawahRecallMode,
        revealCount: tilawahRevealEventsRef.current.length,
        revealedWords: tilawahRevealEventsRef.current.slice(0, 200),
      };
      if (sessionId) {
        const token = await getToken().catch(() => null) || sessionToken;
        if (token) {
          await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'complete' }),
          }).catch(() => {});
          const finalizeResponse = await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'finalize', coachPractice }),
          }).catch(() => null);
          const finalized = await finalizeResponse?.json().catch(() => ({})) || {};
          if (finalizeResponse?.ok) {
            setTilawahReviewStatus(finalized.session?.review_status || 'observed');
            const summary = finalized.summary || {};
            const machineReview = finalized.session?.metadata?.machineReview || {};
            const ayahFindings = Array.isArray(machineReview.ayahFindings) ? machineReview.ayahFindings : [];
            const nextPractice = machineReview.nextPractice || {};
            setTilawahFinalSummary({
              chunkCount: Number(summary.chunk_count || 0),
              storedChunkCount: Number(summary.stored_chunk_count || 0),
              asrChunkCount: Number(summary.asr_chunk_count || 0),
              pendingChunkCount: Number(summary.pending_chunk_count || 0),
              failedChunkCount: Number(summary.failed_chunk_count || 0),
              alignedChunkCount: Number(summary.aligned_chunk_count || 0),
              sequenceAlertCount: Number(summary.sequence_alert_count || 0),
              lowConfidenceCount: Number(summary.low_confidence_count || 0),
              averageConfidence: Number(summary.average_confidence || 0),
              ayahFindings: ayahFindings.filter((item: any) => Number.isInteger(Number(item?.ayah))).slice(0, 300).map((item: any) => ({ ayah: Number(item.ayah), matched: Number(item.matched || 0), missing: Number(item.missing || 0), extra: Number(item.extra || 0), repeated: Number(item.repeated || 0), substitution: Number(item.substitution || 0), alerts: Array.isArray(item.alerts) ? item.alerts.map(String).slice(0, 5) : [] })),
              nextPracticeAyahs: Array.isArray(nextPractice.ayahs) ? nextPractice.ayahs.map(Number).filter(Number.isInteger).slice(0, 5) : [],
              nextPracticeReason: typeof nextPractice.reason === 'string' ? nextPractice.reason : '',
            });

            // Synchronize Tilawah Coach findings into persistent AyahRecordings
            // so Mushaf mistake map & parent review reflect this session immediately
            if (activeSurah && ayahFindings.length > 0) {
              ayahFindings.forEach((finding: any) => {
                const ayahNum = Number(finding?.ayah);
                if (!Number.isInteger(ayahNum) || ayahNum < 1 || ayahNum > activeSurah.ayahCount) return;
                const issues = Number(finding.missing || 0) + Number(finding.extra || 0) + Number(finding.repeated || 0) + Number(finding.substitution || 0);
                const matchedWordsCount = Number(finding.matched || 0);
                const totalWords = matchedWordsCount + issues;
                const coverage = totalWords > 0 ? Math.round((matchedWordsCount / totalWords) * 100) : 100;
                const missingWordsForAyah = coachWordDiagnostics
                  .filter((d) => d.ayah === ayahNum && d.status === 'missing' && d.expectedWord)
                  .map((d) => d.expectedWord!);
                const extraWordsForAyah = coachWordDiagnostics
                  .filter((d) => d.ayah === ayahNum && d.status === 'extra' && d.heardWord)
                  .map((d) => d.heardWord!);

                try {
                  StorageService.saveRecording({
                    id: `tilawah-${sessionId || Date.now()}-${ayahNum}`,
                    sessionId: sessionId || undefined,
                    childId,
                    surahNumber: activeSurah.number,
                    surahName: activeSurah.nameLatin,
                    ayahNumber: ayahNum,
                    audioBlobUrl: nextCoachUrl || '',
                    durationSeconds: Math.round(result.durationSeconds),
                    referenceDurationSeconds: 0,
                    score: coverage,
                    timingScore: 0,
                    wordCoverageScore: coverage,
                    fluencyScore: 0,
                    missingWords: missingWordsForAyah,
                    extraWords: extraWordsForAyah,
                    assistanceUsed: [],
                    createdAt: new Date().toISOString(),
                    needsReview: issues > 0,
                    scoreStatus: 'observed',
                    studentNote: `Sesi Tilawah Coach PRO (${coachMode})`,
                  });
                } catch {}
              });
            }
          } else throw new Error(String(finalized.error || 'Rekaman tersimpan, tetapi hasil sesi belum berhasil disiapkan.'));
        } else throw new Error('Login berakhir. Rekaman tersedia untuk diputar, tetapi sesi belum selesai di server.');
        tilawahSessionRef.current = null;
        tilawahSessionTokenRef.current = null;
      }
      setCoachConnection(sessionId ? 'Rekaman tersedia bagi orang tua selama masa simpan. Hasil Coach adalah pengamatan awal.' : 'Rekaman latihan selesai.');
    } catch (error: any) {
      if (recordingStopped) {
        tilawahRealtimeRef.current?.close();
        tilawahRealtimeRef.current = null;
      }
      if (!recordingStopped && activeSessionId && tilawahSessionRef.current === activeSessionId) {
        tilawahSessionRef.current = null;
        const sessionToken = tilawahSessionTokenRef.current;
        tilawahSessionTokenRef.current = null;
        void cancelTilawahSession(activeSessionId, sessionToken);
      }
      setPracticeError(error?.message || 'Gagal menghentikan latihan tilawah.');
    } finally {
      sessionBusyRef.current = false;
      setSessionBusy(false);
    }
  };

  const handleRetryTilawahSubmission = async () => {
    const sessionId = tilawahSessionRef.current;
    const result = practiceResult;
    if (!sessionId || !result || sessionBusyRef.current) return;
    sessionBusyRef.current = true;
    setSessionBusy(true);
    setPracticeError(null);
    try {
      const token = await getToken().catch(() => null) || tilawahSessionTokenRef.current;
      if (!token) throw new Error('Login berakhir. Masuk kembali untuk mengirim rekaman.');
      if (result.blob.size <= 8 * 1024 * 1024) {
        if (!uploadFinalRecordingRef.current) throw new Error('Pengunggah rekaman belum siap.');
        await uploadFinalRecordingRef.current(result.blob, 0, {
          startMs: 0, endMs: Math.round(result.durationSeconds * 1000), audioQuality: result.audioQuality,
        });
      }
      await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'complete' }),
      });
      const response = await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'finalize',
          coachPractice: {
            mode: coachMode,
            recallMode: tilawahRecallMode,
            revealCount: tilawahRevealEventsRef.current.length,
            revealedWords: tilawahRevealEventsRef.current.slice(0, 200),
          },
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(response.status === 409 && result.blob.size > 8 * 1024 * 1024
        ? 'Bagian audio belum tersimpan di server. Rekaman lokal masih bisa diputar; rekam ulang saat koneksi stabil.'
        : String(payload.error || 'Belum berhasil menyelesaikan sesi.'));
      const summary = payload.summary || {};
      const machineReview = payload.session?.metadata?.machineReview || {};
      const ayahFindings = Array.isArray(machineReview.ayahFindings) ? machineReview.ayahFindings : [];
      const nextPractice = machineReview.nextPractice || {};
      setTilawahReviewStatus(payload.session?.review_status || 'observed');
      setTilawahFinalSummary({
        chunkCount: Number(summary.chunk_count || 0), storedChunkCount: Number(summary.stored_chunk_count || 0),
        asrChunkCount: Number(summary.asr_chunk_count || 0), pendingChunkCount: Number(summary.pending_chunk_count || 0),
        failedChunkCount: Number(summary.failed_chunk_count || 0), alignedChunkCount: Number(summary.aligned_chunk_count || 0),
        sequenceAlertCount: Number(summary.sequence_alert_count || 0), lowConfidenceCount: Number(summary.low_confidence_count || 0),
        averageConfidence: Number(summary.average_confidence || 0),
        ayahFindings: ayahFindings.filter((item: any) => Number.isInteger(Number(item?.ayah))).slice(0, 300).map((item: any) => ({ ayah: Number(item.ayah), matched: Number(item.matched || 0), missing: Number(item.missing || 0), extra: Number(item.extra || 0), repeated: Number(item.repeated || 0), substitution: Number(item.substitution || 0), alerts: Array.isArray(item.alerts) ? item.alerts.map(String).slice(0, 5) : [] })),
        nextPracticeAyahs: Array.isArray(nextPractice.ayahs) ? nextPractice.ayahs.map(Number).filter(Number.isInteger).slice(0, 5) : [],
        nextPracticeReason: typeof nextPractice.reason === 'string' ? nextPractice.reason : '',
      });
      tilawahSessionRef.current = null;
      tilawahSessionTokenRef.current = null;
      setCoachConnection('Rekaman tersedia bagi orang tua selama masa simpan.');
    } catch (error) {
      setPracticeError(error instanceof Error ? error.message : 'Rekaman belum terkirim. Coba lagi.');
    } finally {
      sessionBusyRef.current = false;
      setSessionBusy(false);
    }
  };

  const handleOpenAyahTafsir = (surahNumber: number, ayahNumber: number) => {
    const sMeta = SURAHS_METADATA.find((s) => s.number === surahNumber);
    setActiveTafsirModal({
      surahNumber,
      ayahNumber,
      surahName: sMeta?.nameLatin || `Surah ${surahNumber}`,
      isLoading: true,
    });

    TafsirService.getAyahTafsir(surahNumber, ayahNumber)
      .then((data) => {
        setActiveTafsirModal((prev) => {
          if (!prev || prev.surahNumber !== surahNumber || prev.ayahNumber !== ayahNumber) return prev;
          return {
            ...prev,
            data: data || undefined,
            isLoading: false,
          };
        });
      })
      .catch((err) => {
        console.error('Failed to load ayah tafsir:', err);
        setActiveTafsirModal((prev) => (prev ? { ...prev, isLoading: false } : null));
      });
  };

  const handleToggleNarrateAyahTafsir = (
    tafsirText: string,
    hikmahText: string,
    surahName: string,
    ayahNum: number
  ) => {
    if (isNarratingTafsir) {
      SoundEffects.stopSpeaking();
      setIsNarratingTafsir(false);
    } else {
      handleStopAudio();
      const narrative = `Tafsir Surah ${surahName} ayat ke ${ayahNum}. Makna dan penjelasan: ${tafsirText}. Hikmah untuk adik-adik santri: ${hikmahText}`;
      const started = SoundEffects.speakIndonesian(narrative, () => {
        setIsNarratingTafsir(false);
      });
      setIsNarratingTafsir(started);
    }
  };

  // --- Render 1: Mushaf Reader View ---
  if (activeSurah) {
    return (
      <div className="space-y-4 pb-[calc(8rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200">
        <p role="status" aria-live="polite" className="text-sm font-semibold text-cyan-800">{bookmarkNotice}</p>
        {/* Top Navigation & Settings Bar */}
        <div className="bg-white border border-[#C9E1ED] rounded-3xl p-3 sm:p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => {
              if (practiceState === 'RECORDING') return;
              handleStopAudio();
              setActiveSurah(null);
            }}
            disabled={practiceState === 'RECORDING' || sessionBusy}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-[#164C68] hover:text-[#08B9EF] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft size={16} />
            <span>Daftar 114 Surah</span>
          </button>

          {/* Quick Settings: Font & Qari */}
          <div className="flex items-center gap-1.5">
            <select
              value={fontFamily}
              aria-label="Jenis huruf teks Arab"
              onChange={(e) => setFontFamily(e.target.value as any)}
              className="bg-[#EEF8FF] border border-[#C9E1ED] text-[11px] font-bold text-[#164C68] rounded-xl px-2 py-1"
            >
              <option value="noto">Font Noto Naskh</option>
              <option value="amiri">Font Amiri</option>
            </select>

            <select
              value={fontSize}
              aria-label="Ukuran teks Arab"
              onChange={(e) => setFontSize(e.target.value as any)}
              className="bg-[#EEF8FF] border border-[#C9E1ED] text-[11px] font-bold text-[#164C68] rounded-xl px-2 py-1"
            >
              <option value="normal">Kecil</option>
              <option value="large">Sedang</option>
              <option value="xl">Besar</option>
            </select>
          </div>
        </div>

        {/* Surah Header Banner */}
        <div className="bg-gradient-to-r from-cyan-50 to-blue-50 border-2 border-[#C9E1ED] rounded-3xl p-5 text-center space-y-1 shadow-xs">
          <span className="font-quran text-4xl text-[#08B9EF] block mb-1">
            {activeSurah.nameArabic}
          </span>
          <h2 className="text-xl font-black text-[#164C68] font-heading">
            Surah {activeSurah.nameLatin} ({activeSurah.translation})
          </h2>
          <p className="text-xs text-[#8C9BA7] font-semibold">
            {activeSurah.revelationType} • {activeSurah.ayahCount} Ayat • Juz {activeSurah.juzNumber}
          </p>

          {/* Bismillah Header (except At-Taubah and Al-Fatihah where it is ayah 1) */}
          {activeSurah.number !== 9 && activeSurah.number !== 1 && (
            <div className="pt-3 border-t border-[#C9E1ED]/50 my-2">
              <span dir="rtl" className="font-quran text-2xl text-[#164C68]">
                بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
              </span>
            </div>
          )}
        </div>

        {/* Audio Player & Mode Bar */}
        <div className="bg-white border border-[#C9E1ED] rounded-2xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Volume2 size={16} className="text-[#08B9EF]" />
            <span className="font-bold text-[#8C9BA7]">Qari:</span>
            <select
              value={reciterId}
              aria-label="Pilih qari"
              onChange={(e) => {
                const newReciter = e.target.value;
                setReciterId(newReciter);
                if (currentPlayingAyah !== null) {
                  handlePlayAyah(currentPlayingAyah, false, true, newReciter);
                }
              }}
              className="min-h-11 bg-[#EEF8FF] text-[#164C68] text-base font-bold rounded-lg px-2 py-1 border border-[#C9E1ED] max-w-[170px] truncate"
            >
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPlayMode(playMode === 'continuous' ? 'single' : 'continuous')}
              className={`min-h-11 px-2.5 py-1 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                playMode === 'single'
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-[#EEF8FF] text-[#08B9EF] border border-[#C9E1ED]'
              }`}
            >
              {playMode === 'single' ? 'Mode: 1 Ayat Saja' : 'Mode: Terus Lanjut'}
            </button>

            <button
              onClick={() => handlePlayAyah(currentPlayingAyah || 1)}
              disabled={practiceState === 'RECORDING' || sessionBusy}
              className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#08B9EF] text-white font-bold text-sm hover:bg-[#07a6d7] active:scale-95 transition-all shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {currentPlayingAyah !== null ? <Pause size={14} /> : <Play size={14} className="fill-current" />}
              <span>{currentPlayingAyah !== null ? 'Jeda Audio' : 'Putar Surah'}</span>
            </button>
          </div>
        </div>
        {currentPlayingAyah !== null && (
          <div className="-mt-1 h-1 overflow-hidden rounded-full bg-cyan-100" aria-label={`Progress audio ayat ${currentPlayingAyah}`}>
            <div className="h-full rounded-full bg-[#08B9EF] transition-[width] duration-200" style={{ width: `${audioProgress}%` }} />
          </div>
        )}

        {accountTier === 'guest' && (
          <div className="rounded-2xl border border-cyan-200 bg-cyan-50 p-3 text-sm text-[#164C68]">
            <p>Anda sedang menjelajah sebagai tamu. Masuk dengan akun Free untuk menyimpan progres dasar, atau gunakan PRO untuk membuka Coach dan analisis rekaman. Membaca mushaf tetap tersedia.</p>
            <button type="button" onClick={onOpenLoginModal} className="mt-2 min-h-11 rounded-xl bg-[#164C68] px-4 py-2 font-bold text-white">Masuk ke akun</button>
          </div>
        )}
        <section className="rounded-2xl border border-cyan-200 bg-gradient-to-r from-cyan-50 to-white p-3.5 shadow-xs">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-cyan-700">Mushaf interaktif</p>
          <h3 className="mt-0.5 text-sm font-black text-[#164C68]">Baca, dengarkan, lalu tandai ayatmu</h3>
          <p className="mt-1 text-sm text-slate-600">Gunakan tombol putar untuk mengikuti qari, simpan posisi terakhir, beri Favorit pada ayat penting, dan buka Tafsir saat ingin memahami maknanya.</p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-slate-700">
            <span className="rounded-full bg-white px-3 py-1.5 ring-1 ring-cyan-100">🎧 Dengarkan qari</span>
            <span className="rounded-full bg-white px-3 py-1.5 ring-1 ring-cyan-100">🔖 Simpan penanda</span>
            <span className="rounded-full bg-white px-3 py-1.5 ring-1 ring-cyan-100">💡 Buka tafsir ayat</span>
          </div>
          <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-sm text-indigo-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-black flex items-center gap-1.5">
                  <Sparkles size={16} className="text-indigo-600" />
                  <span>Tilawah Coach AI (Fitur Seperti Tarteel)</span>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-indigo-900">
                  Latih bacaan langsung di mushaf dengan pelacakan suara real-time, penanda kata aktif, dan uji ingatan.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {accountTier === 'pro' ? (
                  <button
                    type="button"
                    onClick={() => setIsReaderCoachUiEnabled((prev) => !prev)}
                    className="min-h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-black text-white transition-colors cursor-pointer shadow-xs"
                  >
                    {isReaderCoachUiEnabled ? 'Tutup Panel Coach' : 'Buka Coach di Mushaf'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenPlanModal}
                    className="min-h-10 rounded-xl bg-amber-500 hover:bg-amber-600 px-3.5 py-1.5 text-xs font-black text-white transition-colors cursor-pointer shadow-xs"
                  >
                    Buka Fitur PRO
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenHafalan?.(activeSurah?.number, practiceAyahNumber || currentPlayingAyah || 1)}
                  className="min-h-10 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition-colors cursor-pointer"
                >
                  Setor Hafalan →
                </button>
              </div>
            </div>
          </div>
        </section>
        {/* Coach and recording are only surfaced in Setor Hafalan. Keeping this
            guarded implementation temporarily avoids breaking a recording that
            was already open during a client-side version transition. */}
        {accountTier === 'pro' && authLoaded && !isSignedIn && (
          <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-black">Langganan PRO ditemukan, tetapi sesi akun sudah berakhir.</p>
            <p className="mt-1">Masuk kembali dengan Google/Gmail agar Coach dapat mengirim audio dan mengambil hasil analisis dengan aman.</p>
            <button type="button" onClick={onOpenLoginModal} className="mt-2 min-h-11 rounded-xl bg-[#164C68] px-4 py-2 font-bold text-white">Masuk dengan Google / Gmail</button>
          </div>
        )}
        {isReaderCoachUiEnabled && accountTier === 'pro' && (
        <div className="rounded-2xl border border-cyan-200 bg-gradient-to-r from-cyan-50 to-white p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-cyan-700">Latihan Tilawah</p>
              <h3 className="mt-0.5 text-sm font-black text-[#164C68]">Temani hafalanmu dengan Tilawah Coach</h3>
              <p className="mt-1 text-sm text-slate-600">Pilih satu ayat untuk latihan singkat, atau mulai dari ayat 1 untuk membaca satu surah. Coach menandai bagian yang perlu diperiksa.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Cakupan latihan Coach" className="flex rounded-xl border border-cyan-200 bg-white p-1">
                <button type="button" aria-pressed={practiceScope === 'ayah'} disabled={practiceState === 'RECORDING' || sessionBusy} onClick={() => { setPracticeScope('ayah'); setLiveMarker(null); }} className={`min-h-11 rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-50 ${practiceScope === 'ayah' ? 'bg-cyan-600 text-white' : 'text-[#164C68]'}`}>Satu ayat</button>
                <button type="button" aria-pressed={practiceScope === 'surah'} disabled={practiceState === 'RECORDING' || sessionBusy} onClick={() => { setPracticeScope('surah'); setPracticeAyahNumber(1); setLiveMarker(null); }} className={`min-h-11 rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-50 ${practiceScope === 'surah' ? 'bg-cyan-600 text-white' : 'text-[#164C68]'}`}>Satu surah</button>
              </div>
              <div className="mt-2 w-full flex flex-wrap items-center gap-2 rounded-xl border border-cyan-100 bg-white p-2" role="group" aria-label="Mode Coach Tilawah">
                <span className="text-xs font-black text-[#164C68]">Cara Coach:</span>
                {([
                  ['follow_along', 'Ikuti bacaan'],
                  ['search', 'Cari posisi'],
                  ['detection', 'Deteksi posisi'],
                  ['correction', 'Perbaiki bagian'],
                  ['test', 'Uji hafalan'],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={coachMode === mode}
                    disabled={practiceState === 'RECORDING' || sessionBusy}
                    onClick={() => { setCoachMode(mode); setLiveMarker(null); }}
                    className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-black transition-colors disabled:opacity-50 ${coachMode === mode ? 'bg-cyan-600 text-white' : 'bg-cyan-50 text-[#164C68] hover:bg-cyan-100'}`}
                  >
                    {label}
                  </button>
                ))}
                <span className="text-[11px] text-slate-600">
                  {coachMode === 'search' ? 'Mencari posisi jika bacaan dimulai dari bagian lain.' : coachMode === 'detection' ? 'Mencari posisi bacaan dengan penanda minimal; cocok untuk mulai dari tengah.' : coachMode === 'correction' ? 'Mengulang ayat yang memiliki kata atau urutan yang perlu diperiksa.' : coachMode === 'test' ? 'Fokus hafalan; hasil tetap observasi, bukan nilai resmi.' : 'Mengikuti posisi dari ayat yang dipilih.'}
                </span>
              </div>
              <div className="mt-2 w-full flex flex-wrap items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 p-2.5" role="group" aria-label="Mode tampilan hafalan Tilawah">
                <span className="text-xs font-black text-indigo-900">Mode teks:</span>
                {([
                  ['visible', '📖 Teks Lengkap', 'Teks ayat terbuka penuh di Mushaf'],
                  ['timbul', '🔒 Timbul Saat Dibaca', 'Ayat tertutup masker, otomatis tampil seketika saat dilafalkan'],
                  ['menghilang', '👻 Menghilang Saat Dibaca', 'Ayat terbuka, otomatis menghilang seketika saat dilafalkan'],
                  ['30%', '🌱 Uji Ingatan (30%)', 'Hanya 30% kata awal tampak, kelanjutannya tampil saat dibaca'],
                ] as const).map(([mode, label, title]) => (
                  <button
                    key={mode}
                    type="button"
                    title={title}
                    aria-pressed={tilawahRecallMode === mode}
                    disabled={practiceState === 'RECORDING' || sessionBusy}
                    onClick={() => { setTilawahRecallMode(mode); setRevealedTilawahWords({}); }}
                    className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-black transition-all cursor-pointer disabled:opacity-50 ${tilawahRecallMode === mode ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-indigo-900 ring-1 ring-indigo-200 hover:bg-indigo-100'}`}
                  >
                    {label}
                  </button>
                ))}
                {tilawahRecallMode !== 'visible' && (
                  <span className="text-[11px] font-semibold text-indigo-800">
                    {tilawahRecallMode === 'timbul'
                      ? 'Ayat tertutup masker; lafalkan bacaan, ayat akan otomatis tampil seketika.'
                      : tilawahRecallMode === 'menghilang'
                        ? 'Ayat terbuka; lafalkan bacaan, kata akan otomatis menghilang.'
                        : 'Sentuh kata bertitik jika memerlukan intip bantuan.'}
                  </span>
                )}
              </div>
              {practiceScope === 'ayah' && (
              <select
                value={practiceAyahNumber}
                onChange={(event) => { setPracticeAyahNumber(Number(event.target.value)); setLiveMarker(null); }}
                disabled={practiceState === 'RECORDING' || sessionBusy}
                className="min-h-11 rounded-xl border border-[#C9E1ED] bg-white px-2.5 py-2 text-base font-bold text-[#164C68]"
                aria-label="Ayat untuk latihan tilawah"
              >
                {ayahs.map((ayah) => <option key={ayah.ayahNumber} value={ayah.ayahNumber}>Ayat {ayah.ayahNumber}</option>)}
              </select>
              )}
              {practiceState === 'RECORDING' ? (
                <button onClick={handleStopTilawahPractice} className="flex min-h-11 w-full sm:w-auto justify-center items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2 text-sm font-black text-white shadow-sm hover:bg-rose-600">
                  <Square size={13} fill="currentColor" /> Selesai merekam
                </button>
              ) : (
                <button
                  onClick={!isSignedIn ? onOpenLoginModal : handleStartTilawahPractice}
                  disabled={!authLoaded || (isSignedIn && (!recordingEnabled || recordingSettingLoading || sessionBusy || isLoadingAyahs || ayahs.length === 0))}
                  className="flex min-h-11 w-full sm:w-auto justify-center items-center gap-1.5 rounded-xl bg-[#08B9EF] px-3 py-2 text-sm font-black text-white shadow-sm hover:bg-[#079fce] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Mic size={14} /> {!authLoaded ? 'Memeriksa akun…' : !isSignedIn ? 'Masuk untuk merekam' : sessionBusy ? 'Menyiapkan sesi…' : 'Rekam bersama Coach'}
                </button>
              )}
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-600">{practiceScope === 'ayah' ? `Coach hanya mencocokkan ayat ${practiceAyahNumber}.` : `Coach mengikuti Surah ${activeSurah.nameLatin} mulai dari ayat ${practiceAyahNumber} hingga ayat ${activeSurah.ayahCount}. Hentikan saat selesai; rekaman akan berhenti otomatis setelah 115 menit.`}</p>
          {isSignedIn && !recordingEnabled && !recordingSettingLoading && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">Rekaman dimatikan secara default. Orang tua dapat mengaktifkannya di Dasbor Orang Tua → Keamanan & PIN. Membaca dan mendengar ayat tetap tersedia.</p>}
          {practiceState === 'RECORDING' && <div className="mt-2 flex items-center gap-2 text-[11px] font-bold text-rose-600"><span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" /> {liveMarker ? `Posisi terakhir terkonfirmasi: Ayat ${liveMarker.ayah} · kata ${liveMarker.wordIndex + 1}` : `Mulai dari Ayat ${practiceAyahNumber} · menunggu kata terdeteksi`}</div>}
          <p role="status" aria-live="polite" aria-atomic="true" className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">{practiceError ? 'Sesi memerlukan perhatian. Lihat pesan di bawah.' : coachConnection || 'Siap merekam. Pilih ayat awal untuk latihan.'}</p>
          {practiceState === 'RECORDING' && accountTier === 'pro' && (
            <div className={`mt-2 rounded-xl border px-3 py-2 text-[11px] ${liveEvent === 'word_mismatch' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 font-black"><span>Live Coach server · ASR window</span><span>{liveEvent === 'word_mismatch' ? 'Periksa kata/urutan' : liveEvent === 'in_order' ? 'Urutan sesuai' : 'Menunggu ASR server…'}</span></div>
              <p className="mt-1 truncate opacity-80">{liveTranscript || 'Hasil marker akan muncul setelah jendela audio dianalisis server.'}</p>
              <p className="mt-1 text-[10px] opacity-75">Marker ini berasal dari ASR/alignment server dan hanya menjadi observasi; tidak memengaruhi nilai, reward, atau mastery.</p>
            </div>
          )}
          {practiceResult && <div className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-700"><CheckCircle2 size={14} /> Rekaman {practiceResult.durationSeconds} detik selesai. {accountTier === 'pro' ? 'Menunggu hasil Coach server.' : 'Latihan lokal selesai; analisis ASR dan koreksi tersedia di PRO.'}</div>}
          {practiceResult && tilawahAudioQuality && (
            <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center justify-between gap-2 font-black text-slate-700"><span>Diagnostik rekaman</span><span className={tilawahAudioQuality.silenceRatio > 0.45 || tilawahAudioQuality.clippingRatio > 0.08 ? 'text-amber-700' : 'text-emerald-700'}>{tilawahAudioQuality.silenceRatio > 0.45 ? 'Banyak bagian hening' : tilawahAudioQuality.clippingRatio > 0.08 ? 'Sinyal terlalu keras' : 'Sinyal cukup terbaca'}</span></div>
              <div className="mt-1 flex flex-wrap gap-2"><span>Level {Math.round(tilawahAudioQuality.signalLevel * 100)}%</span><span>Hening {Math.round(tilawahAudioQuality.silenceRatio * 100)}%</span><span>Clipping {Math.round(tilawahAudioQuality.clippingRatio * 100)}%</span></div>
              <p className="mt-1 text-[10px] text-slate-500">Ini hanya pemeriksaan kualitas audio, bukan penilaian tajwid, makhraj, atau kebenaran bacaan.</p>
            </div>
          )}
          {coachPlaybackUrl && (
            <div className="mt-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-black uppercase tracking-[0.14em] text-indigo-700">Replay Coach</p><p className="text-[11px] font-bold text-indigo-900">Putar rekaman dan lihat kata aktif mengikuti waktu audio.</p></div><span className="rounded-full bg-white px-2 py-1 text-[10px] font-black text-indigo-600">{coachTimeline.length} timestamp</span></div>
              <audio
                ref={coachAudioRef}
                controls
                preload="metadata"
                src={coachPlaybackUrl}
                onPlay={() => {
                  setIsReplayingCoach(true);
                  if (coachAudioRef.current) {
                    GlobalAudioManager.registerRawAudio(coachAudioRef.current);
                    GlobalAudioManager.notifyPlayStarted(coachAudioRef.current);
                  }
                }}
                onPause={() => {
                  setIsReplayingCoach(false);
                  if (coachAudioRef.current) {
                    GlobalAudioManager.unregisterRawAudio(coachAudioRef.current);
                  }
                }}
                onEnded={() => {
                  setIsReplayingCoach(false);
                  if (coachAudioRef.current) {
                    GlobalAudioManager.unregisterRawAudio(coachAudioRef.current);
                  }
                }}
                onTimeUpdate={(event) => setCoachPlaybackTime(event.currentTarget.currentTime)}
                className="w-full"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">{coachTimeline.map((item, index) => { const active = coachPlaybackTime >= item.start && coachPlaybackTime <= item.end; return <span key={`${item.chunkIndex}-${item.start}-${index}`} className={`rounded-lg border px-2 py-1 text-[10px] transition-colors ${active ? 'border-indigo-500 bg-indigo-600 font-black text-white shadow-sm' : 'border-indigo-100 bg-white text-indigo-900'}`} title={`Chunk ${item.chunkIndex + 1} · ${item.start.toFixed(1)}–${item.end.toFixed(1)} detik`}>{item.word}</span>; })}</div>
            </div>
          )}
          {accountTier !== 'pro' && practiceResult && (
            <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
              Coach Tilawah PRO akan menampilkan transkrip ASR, ayat terdeteksi, confidence, urutan bacaan, dan rekomendasi koreksi setelah sesi terkirim ke server.
            </div>
          )}
          {accountTier === 'pro' && (tilawahFeedback || tilawahReviewStatus || tilawahFinalSummary) && (
            <div className="mt-2 space-y-3 rounded-2xl border border-cyan-200 bg-white/80 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#164C68]">
                <span>{practiceState === 'RECORDING' ? 'Coach mendengarkan' : sessionBusy ? 'Menyelesaikan sesi' : 'Hasil pengamatan'} · {tilawahUploadCount} bagian diterima</span>
                <span className={`rounded-full px-2 py-1 ${tilawahReviewStatus === 'finalized' ? 'bg-emerald-100 text-emerald-700' : tilawahReviewStatus === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                  {tilawahReviewStatus === 'finalized' ? 'Review privat disahkan' : tilawahReviewStatus === 'rejected' ? 'Review privat perlu diulang' : 'Pengamatan pribadi · tanpa review guru'}
                </span>
              </div>
              {tilawahFeedback && (
                <>
                  {(() => {
                    const status = getRecitationCoachGuidance({
                      eventType: tilawahFeedback.eventType,
                      positionCommitted: tilawahFeedback.matchedAyah != null,
                      matchedAyah: tilawahFeedback.matchedAyah,
                      matchedCount: coachWordStatusCounts.matched,
                      missingCount: coachWordStatusCounts.missing,
                      extraCount: coachWordStatusCounts.extra,
                      repeatedCount: coachWordStatusCounts.repeated,
                      substitutionCount: coachWordStatusCounts.substitution,
                      skippedAyahCount: tilawahFeedback.skippedAyahCount,
                      mode: tilawahFeedback.mode,
                    });
                    const statusClass = status.tone === 'emerald'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : status.tone === 'rose'
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : status.tone === 'amber'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700';
                    return <div className={`rounded-xl border px-3 py-2 ${statusClass}`}>
                      <div className="font-black">{status.headline}</div>
                      <p className="mt-1 font-semibold opacity-85">{status.finding}</p>
                      <p className="mt-1 font-semibold opacity-85">Langkah berikutnya: {status.nextStep}</p>
                    </div>;
                  })()}
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="rounded-xl bg-cyan-50 p-3">
                      <strong className="block text-cyan-900">Posisi bacaan</strong>
                      <span className="text-slate-700">{tilawahFeedback.matchedAyah ? `Ayat ${tilawahFeedback.matchedAyah} terdeteksi sementara` : 'Belum bisa dipastikan'}</span>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3">
                      <strong className="block text-amber-900">Yang perlu diperhatikan</strong>
                      <span className="text-slate-700">{tilawahFeedback.sequenceAlert ? 'Urutan atau kata perlu didengar ulang' : tilawahFeedback.matchedAyah ? 'Cocokkan bagian yang ditandai dengan mushaf' : 'Belum cukup bukti untuk menandai bacaan'}</span>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <strong className="block text-emerald-900">Langkah berikutnya</strong>
                      <span className="text-slate-700">{tilawahFeedback.matchedAyah ? `Putar bagian ayat ${tilawahFeedback.matchedAyah}, lalu lanjutkan dengan tempo nyaman.` : 'Putar rekaman, lalu coba lagi dari ayat awal dengan suara jelas.'}</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">Ini petunjuk latihan dari teks yang terdengar. Tajwid, makhraj, dan nilai hafalan belum dinilai otomatis.</p>
                  <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    <summary className="min-h-11 cursor-pointer font-bold text-[#164C68]">Lihat bukti kata dan detail analisis</summary>
                  <details className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-500">
                    <summary className="cursor-pointer font-bold text-slate-600">Bagaimana Coach membaca bagian ini?</summary>
                    <div className="mt-2 flex flex-wrap gap-2 text-slate-600">
                    <span className={`rounded-lg px-2 py-1 ${tilawahFeedback.asrStatus === 'completed' ? 'bg-cyan-50 text-cyan-800' : 'bg-slate-100'}`}>Mesin: {tilawahFeedback.asrStatus === 'completed' ? coachProviderLabel(tilawahFeedback.asrProvider) : 'belum tersedia'}</span>
                    <span className="rounded-lg bg-slate-100 px-2 py-1">Posisi: {tilawahFeedback.matchedAyah ? `ayat ${tilawahFeedback.matchedAyah} terdeteksi` : 'bagian terakhir belum pasti'}</span>
                    {tilawahFeedback.asrQuality && typeof tilawahFeedback.asrQuality.noSpeechProbability === 'number' && <span className="rounded-lg bg-slate-100 px-2 py-1">Deteksi suara: {tilawahFeedback.asrQuality.noSpeechProbability <= 0.2 ? 'suara terdeteksi' : 'suara belum jelas'}</span>}
                    {coachSkippedAyahs.length > 0 && <span className="rounded-lg bg-amber-100 px-2 py-1 font-bold text-amber-800">Ayat dilewati: {coachSkippedAyahs.length}</span>}
                    <span className={`rounded-lg px-2 py-1 font-bold ${tilawahFeedback.sequenceAlert ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                      {tilawahFeedback.sequenceAlert ? 'Perlu didengar ulang' : tilawahFeedback.eventType === 'in_order' ? 'Posisi teks ditemukan' : 'Posisi terakhir belum pasti'}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2 py-1">R2: {tilawahFeedback.storageReady ? 'tersimpan' : 'metadata saja'}</span>
                    <span className="rounded-lg bg-slate-100 px-2 py-1">Tajwid: {tilawahFeedback.tajwidScore == null ? 'belum dinilai' : `${tilawahFeedback.tajwidScore}%`}</span>
                    <span className="rounded-lg bg-slate-100 px-2 py-1">Makhraj: {tilawahFeedback.makhrajScore == null ? 'belum dinilai' : `${tilawahFeedback.makhrajScore}%`}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2"><span>ASR confidence: {tilawahFeedback.asrConfidence == null ? 'tidak disediakan provider' : `${Math.round(tilawahFeedback.asrConfidence * 100)}%`}</span><span>Ambang profil: {Math.round(tilawahFeedback.confidenceThreshold * 100)}%</span><span>Mode: {getRecitationCoachModeLabel(tilawahFeedback.mode)}</span><span>Temuan: {getRecitationCoachEventLabel(tilawahFeedback.eventType)}</span>{tilawahFeedback.mode === 'search' && <span>Retrieval: {tilawahFeedback.searchStrategy === 'quran_indexed' ? 'indeks Quran' : 'fallback halaman'}</span>}</div>
                  </details>
                  <p className="text-slate-500">
                    {tilawahFeedback.matchedAyah ? `Bagian terakhir mengarah ke ayat ${tilawahFeedback.matchedAyah}.` : coachWordDiagnostics.length > 0 ? 'Bagian terakhir belum pasti; penanda lama masih ditampilkan.' : 'Posisi bacaan belum ditemukan.'}
                    {' '}Warna kata menunjukkan kecocokan transkrip sementara, bukan nilai hafalan. Jika terasa berbeda dari yang dibaca, putar ulang rekamannya.
                  </p>
                  <p className="rounded-lg bg-amber-50 px-2 py-1 font-bold text-amber-800">Penilaian tajwid dan makhraj: {tilawahFeedback.scoringStatus === 'not_scored' ? 'belum tersedia; alignment teks tidak dianggap sebagai nilai tajwid/makhraj.' : tilawahFeedback.scoringStatus}</p>
                  {tilawahFeedback.transcript && <p className="rounded-lg bg-cyan-50 px-2 py-1 text-[#164C68]">Transkrip ASR: {tilawahFeedback.transcript}</p>}
                  {tilawahFeedback.unmatchedWords.length > 0 && (
                    <p className="rounded-lg bg-rose-50 px-2 py-1 font-bold text-rose-700">Kata perlu diperiksa: {tilawahFeedback.unmatchedWords.join(' · ')}</p>
                  )}
                  {coachWordDiagnostics.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                      <div className="mb-1 flex items-center justify-between gap-2 font-black text-slate-700"><span>Petunjuk kata dari transkrip</span><span className="text-[10px] font-semibold text-slate-400">{coachWordDiagnostics.length} kata sepanjang sesi</span></div>
                      <p className="mb-2 text-slate-500">Ini hasil bagian yang sempat terbaca, termasuk sebelum bagian terakhir yang mungkin belum jelas.</p>
                      <div className="mb-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="rounded-lg bg-emerald-50 px-2 py-1 text-emerald-800">Teks cocok {coachWordStatusCounts.matched || 0}</span>
                        <span className="rounded-lg bg-amber-50 px-2 py-1 text-amber-800">Belum terdengar {coachWordStatusCounts.missing || 0}</span>
                        <span className="rounded-lg bg-rose-50 px-2 py-1 text-rose-800">Tambahan {coachWordStatusCounts.extra || 0}</span>
                        <span className="rounded-lg bg-orange-50 px-2 py-1 text-orange-800">Pengulangan {coachWordStatusCounts.repeated || 0}</span>
                        <span className="rounded-lg bg-fuchsia-50 px-2 py-1 text-fuchsia-800">Terdengar berbeda {coachWordStatusCounts.substitution || 0}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {coachWordDiagnostics.map((item, index) => {
                          const label = item.status === 'matched' ? 'cocok' : item.status === 'missing' ? 'terlewat' : item.status === 'repeated' ? 'diulang' : item.status === 'substitution' ? 'berbeda' : 'tambahan';
                          const className = item.status === 'matched'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : item.status === 'missing'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : item.status === 'repeated'
                                ? 'border-orange-200 bg-orange-50 text-orange-800'
                                : 'border-rose-200 bg-rose-50 text-rose-800';
                          return <span key={`${item.status}-${item.expectedGlobalIndex ?? 'extra'}-${index}`} className={`rounded-lg border px-2 py-1 text-[10px] ${className}`}><b>{item.expectedWord || item.heardWord || '—'}</b>{item.heardWord && item.expectedWord && item.heardWord !== item.expectedWord ? <span className="mx-1">→ {item.heardWord}</span> : null}<span className="ml-1 font-semibold opacity-75">{label}</span></span>;
                        })}
                      </div>
                      {coachAyahSummaries.length > 0 && (
                        <details className="mt-3 rounded-xl border border-cyan-100 bg-cyan-50/60 p-2.5">
                          <summary className="cursor-pointer font-black text-cyan-900">Ringkasan per ayat</summary>
                          <p className="mt-1 text-[10px] text-slate-600">Ringkasan ini menunjukkan bagian yang terdengar pada transcript; ayat tanpa bukti tidak dianggap salah.</p>
                          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                            {coachAyahSummaries.map((item) => <div key={item.ayah} className={`rounded-lg border px-2 py-1.5 text-[10px] ${item.label === 'selaras' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}><b>Ayat {item.ayah}</b><span className="ml-2">{item.label === 'selaras' ? 'bagian terdengar selaras' : 'dengarkan ulang bagian ini'}</span><span className="ml-2 opacity-75">cocok {item.matched} · perlu cek {item.missing + item.extra + item.repeated + item.substitution}</span></div>)}
                          </div>
                        </details>
                      )}
                    </div>
                  )}
                  {tilawahFeedback.wordTimestamps.length > 0 && (
                    <details className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-2.5">
                      <summary className="cursor-pointer font-black text-indigo-800">Lihat waktu kata yang didengar Coach</summary>
                      <div className="mb-1 flex items-center justify-between gap-2 font-black text-indigo-800"><span>Timeline kata dari ASR</span><span className="text-[10px] font-bold text-indigo-500">chunk {tilawahFeedback.chunkIndex + 1}</span></div>
                      <div className="flex flex-wrap gap-1.5">{tilawahFeedback.wordTimestamps.map((item, index) => <span key={`${item.word}-${index}`} className="rounded-lg border border-indigo-100 bg-white px-2 py-1 text-[10px] text-indigo-900"><b>{item.word}</b><span className="ml-1 text-indigo-400">{item.start.toFixed(1)}–{item.end.toFixed(1)}s</span></span>)}</div>
                      <p className="mt-1 text-[10px] text-indigo-600">Timestamp berasal dari ASR dan bisa keliru; penanda hanya maju jika bukti posisi cukup.</p>
                    </details>
                  )}
                  </details>
                </>
              )}
              {tilawahFinalSummary && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1.5 font-black text-[#164C68]"><BarChart3 size={14} className="text-cyan-600" /> Hasil Coach Tilawah</div>
                  <p className="rounded-xl bg-indigo-50 px-3 py-2 font-semibold text-indigo-900">{tilawahFinalSummary.storedChunkCount} bagian audio tersimpan sementara untuk didengar orang tua, maksimal 3 hari. Review guru privat 1-on-1 adalah layanan terpisah.</p>
                  {(tilawahFinalSummary.pendingChunkCount > 0 || tilawahFinalSummary.failedChunkCount > 0) && <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 font-semibold text-amber-900">Analisis mesin belum lengkap: {tilawahFinalSummary.pendingChunkCount} bagian masih diproses, {tilawahFinalSummary.failedChunkCount} bagian menunggu percobaan ulang. Putar kembali rekaman untuk latihan.</p>}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-2.5 text-slate-600"><div className="mb-1 flex items-center gap-1 font-black text-emerald-800"><ListChecks size={13} /> Yang terlihat</div>{tilawahFinalSummary.alignedChunkCount === 0 ? 'Coach belum dapat memastikan posisi bacaan. Rekaman masih bisa didengarkan bersama orang tua.' : tilawahFinalSummary.sequenceAlertCount > 0 ? 'Ada bagian yang sebaiknya didengarkan lagi sambil melihat mushaf.' : 'Coach sempat mengikuti beberapa bagian bacaan. Ini masih petunjuk latihan.'}</div>
                    <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-2.5 text-slate-600"><div className="mb-1 flex items-center gap-1 font-black text-amber-800"><Target size={13} /> Coba berikutnya</div>{tilawahFinalSummary.alignedChunkCount === 0 ? 'Putar rekaman, lalu coba lagi dari ayat awal dengan tempo yang nyaman.' : 'Putar bagian yang ditandai, cocokkan dengan mushaf, lalu ulangi bila perlu.'}</div>
                  </div>
                  {tilawahFinalSummary.ayahFindings.length > 0 && <details className="rounded-xl border border-cyan-100 bg-cyan-50/60 p-2.5"><summary className="cursor-pointer font-bold text-cyan-900">Rincian per ayat</summary><div className="mt-2 grid gap-1.5 sm:grid-cols-2">{tilawahFinalSummary.ayahFindings.map((item) => { const issues = item.missing + item.extra + item.repeated + item.substitution + item.alerts.length; return <div key={item.ayah} className={`rounded-lg border px-2 py-1.5 text-[10px] ${issues ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}><div><b>Ayat {item.ayah}</b><span className="ml-2">{issues ? 'perlu didengar ulang' : 'terdengar selaras'}</span><span className="ml-2 opacity-75">cocok {item.matched} · temuan {issues}</span></div>{issues > 0 && <button type="button" onClick={() => focusCorrectionAyah(item.ayah)} className="mt-1 min-h-9 rounded-lg border border-amber-300 bg-white px-2 py-1 font-black text-amber-900">Latih ayat ini lagi</button>}</div>; })}</div></details>}
                  {tilawahFinalSummary.nextPracticeAyahs.length > 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"><b>Latihan berikutnya:</b> ulangi ayat {tilawahFinalSummary.nextPracticeAyahs.join(', ')}{tilawahFinalSummary.nextPracticeReason ? ` — ${tilawahFinalSummary.nextPracticeReason}` : ''}</p>}
                  <details className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <summary className="cursor-pointer font-bold text-slate-600">Lihat rincian analisis rekaman</summary>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-xl bg-cyan-50 p-2 text-center"><strong className="block text-base text-cyan-700">Tidak dinilai</strong><span className="text-[10px] text-slate-500">nilai bacaan</span></div>
                  <div className="rounded-xl bg-emerald-50 p-2 text-center"><strong className="block text-base text-emerald-700">{tilawahFinalSummary.alignedChunkCount}</strong><span className="text-[10px] text-slate-500">chunk selaras</span></div>
                  <div className="rounded-xl bg-amber-50 p-2 text-center"><strong className="block text-base text-amber-700">{tilawahFinalSummary.sequenceAlertCount}</strong><span className="text-[10px] text-slate-500">peringatan urutan</span></div>
                  <div className="rounded-xl bg-purple-50 p-2 text-center"><strong className="block text-base text-purple-700">{tilawahFinalSummary.asrChunkCount}/{tilawahFinalSummary.chunkCount}</strong><span className="text-[10px] text-slate-500">chunk dianalisis</span></div>
                  </div>
                  </details>
                </div>
              )}
            </div>
          )}
          {practiceError && <p role="alert" className="mt-2 text-sm font-bold text-rose-600">{practiceError}</p>}
          {accountTier === 'pro' && practiceResult && tilawahSessionRef.current && (
            <button type="button" onClick={handleRetryTilawahSubmission} disabled={sessionBusy} className="mt-2 rounded-xl bg-cyan-700 px-3 py-2 text-xs font-black text-white disabled:opacity-50">{sessionBusy ? 'Menyelesaikan sesi…' : practiceResult.blob.size > 8 * 1024 * 1024 ? 'Coba selesaikan sesi' : 'Coba simpan hasil rekaman'}</button>
          )}
        </div>
        )}

        {accountTier === 'pro' && practiceState === 'RECORDING' && (
          <div className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-white/95 px-3 py-2.5 shadow-2xl backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex items-end gap-0.5 h-4 px-1 shrink-0" title={`Volume mikrofon: ${audioVolume}%`}>
                <span className="w-1 bg-rose-500 rounded-full transition-all duration-75" style={{ height: `${Math.max(4, Math.min(16, 4 + audioVolume * 0.12))}px` }} />
                <span className="w-1 bg-rose-600 rounded-full transition-all duration-75" style={{ height: `${Math.max(4, Math.min(16, 4 + audioVolume * 0.18))}px` }} />
                <span className="w-1 bg-rose-500 rounded-full transition-all duration-75" style={{ height: `${Math.max(4, Math.min(16, 4 + audioVolume * 0.14))}px` }} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-rose-700">
                  {liveMarker ? `Merekam · Mengikuti Ayat ${liveMarker.ayah}` : `Merekam · mulai Ayat ${practiceAyahNumber}`}
                </p>
                <p className="truncate text-[10px] text-slate-500">
                  {audioVolume < 5
                    ? 'Mendengarkan... Mulailah melafalkan ayat'
                    : liveMarker
                      ? `Ayat ${liveMarker.ayah} · Kata ${liveMarker.wordIndex + 1} sedang dibaca`
                      : 'Suara terdeteksi, mencocokkan ayat...'}
                </p>
              </div>
            </div>
            <button onClick={handleStopTilawahPractice} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2 text-sm font-black text-white shadow-sm hover:bg-rose-600"><Square size={13} fill="currentColor" /> Stop</button>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoadingAyahs && (
          <div className="space-y-4 py-6 text-center">
            <div className="inline-block animate-spin text-[#08B9EF] mb-2 text-2xl">⏳</div>
            <p className="text-xs font-bold text-[#8C9BA7]">Memuat ayat-ayat Al-Qur'an...</p>
          </div>
        )}

        {/* Ayahs List */}
        {!isLoadingAyahs && (
          <div className="space-y-4">
            {/* Tarteel-Style Mistake & Mastery Filter Tabs */}
            {surahRecordingsMap.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xs">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Activity size={15} className="text-cyan-600" />
                  <span>Peta Riwayat Hafalan:</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAyahMistakeFilter('all')}
                    className={`rounded-xl px-2.5 py-1 text-xs font-bold transition-all ${
                      ayahMistakeFilter === 'all'
                        ? 'bg-[#164C68] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Semua ({ayahs.length})
                  </button>
                  {weakAyahNumbers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAyahMistakeFilter('needs_practice')}
                      className={`rounded-xl px-2.5 py-1 text-xs font-bold transition-all ${
                        ayahMistakeFilter === 'needs_practice'
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      ⚠️ Perlu Dilatih ({weakAyahNumbers.length})
                    </button>
                  )}
                  {masteredAyahNumbers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAyahMistakeFilter('mastered')}
                      className={`rounded-xl px-2.5 py-1 text-xs font-bold transition-all ${
                        ayahMistakeFilter === 'mastered'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      ✓ Mantap ({masteredAyahNumbers.length})
                    </button>
                  )}
                </div>
              </div>
            )}
            {displayedAyahs.map((ayah) => {
              const recordedInfo = surahRecordingsMap.get(ayah.ayahNumber);
              const isWeakRecorded = Boolean(recordedInfo && ((recordedInfo.missingWords && recordedInfo.missingWords.length > 0) || recordedInfo.needsReview || (recordedInfo.score > 0 && recordedInfo.score < 75)));
              const isMasteredRecorded = Boolean(recordedInfo && !isWeakRecorded);
              const isPlaying = currentPlayingAyah === ayah.ayahNumber;
              const isObserved = accountTier === 'pro' && tilawahFeedback?.matchedAyah === ayah.ayahNumber;
              const matchedWordIndex = isObserved && ayah.words?.length && tilawahFeedback?.matchedWords.length
                ? ayah.words.findIndex((word) => tilawahFeedback.matchedWords.some((matched) => normalizeArabicCoachWord(matched) === normalizeArabicCoachWord(word.arabic)))
                : -1;
              const replayWordIndex = isReplayingCoach && activeReplayWord && ayah.words?.length
                ? ayah.words.findIndex((word) => normalizeArabicCoachWord(word.arabic) === normalizeArabicCoachWord(activeReplayWord.word))
                : -1;
              const isCurrentReplayAyah = isReplayingCoach && replayWordIndex >= 0;
              const activeWordIndex = accountTier === 'pro' && practiceState === 'RECORDING' && liveMarker?.ayah === ayah.ayahNumber ? liveMarker.wordIndex : -1;
              const isActiveCoachAyah = accountTier === 'pro' && practiceState === 'RECORDING' && (liveMarker?.ayah ?? practiceAyahNumber) === ayah.ayahNumber;
              const diagnosticWordStatuses = accountTier === 'pro' && ayah.words?.length && coachWordDiagnostics.length
                ? ayah.words.map((_, wordIndex) => coachWordDiagnostics.find((item) => item.ayah === ayah.ayahNumber && item.ayahWordIndex === wordIndex)?.status)
                : undefined;
              const hasDiagnosticWordStatuses = diagnosticWordStatuses?.some(Boolean) === true;
              const isSkipped = accountTier === 'pro' && coachSkippedAyahs.includes(ayah.ayahNumber);
              const isWrongAyah = accountTier === 'pro' && coachWrongAyahs.includes(ayah.ayahNumber);
              const isBookmarked = bookmarkedAyahs.has(ayah.ayahNumber);
              const isTilawahMasking = accountTier === 'pro' && tilawahRecallMode !== 'visible';
              const totalAyahWords = ayah.words?.length || 0;
              const revealedWordsForAyah = revealedTilawahWords[`${activeSurah.number}:${ayah.ayahNumber}`] || new Set<number>();
              const visibleHiddenTilawahWords = (() => {
                if (!isTilawahMasking || totalAyahWords === 0) return new Set<number>();
                const hidden = new Set<number>();
                if (tilawahRecallMode === 'timbul' || tilawahRecallMode === '0%') {
                  for (let i = 0; i < totalAyahWords; i++) {
                    if (!revealedWordsForAyah.has(i)) hidden.add(i);
                  }
                } else if (tilawahRecallMode === 'menghilang') {
                  for (let i = 0; i < totalAyahWords; i++) {
                    if (revealedWordsForAyah.has(i)) hidden.add(i);
                  }
                } else if (tilawahRecallMode === '30%') {
                  const baseHidden = getDeterministicHiddenIndices(
                    `${childId}-${activeSurah.number}-${ayah.ayahNumber}-30%`,
                    totalAyahWords,
                    30,
                  );
                  for (const idx of baseHidden) {
                    if (!revealedWordsForAyah.has(idx)) hidden.add(idx);
                  }
                }
                return hidden;
              })();

              return (
                <div
                  key={ayah.ayahNumber}
                  id={`ayah-${ayah.ayahNumber}`}
                  tabIndex={-1}
                  style={{ scrollMarginTop: '9rem' }}
                  className={`bg-white border-2 rounded-3xl p-4 sm:p-5 shadow-xs transition-all ${
                    isCurrentReplayAyah
                      ? 'border-indigo-400 ring-4 ring-indigo-200 bg-indigo-50/40 shadow-lg shadow-indigo-100'
                    : isActiveCoachAyah
                      ? 'border-amber-400 ring-4 ring-amber-200 bg-amber-50/40 shadow-lg shadow-amber-100'
                    : isPlaying
                      ? 'border-[#08B9EF] ring-4 ring-cyan-200 bg-cyan-50/30 shadow-lg shadow-cyan-100'
                      : isWrongAyah
                        ? 'border-rose-400 ring-4 ring-rose-200 bg-rose-50/75 shadow-lg shadow-rose-100'
                      : isSkipped
                        ? 'border-amber-400 ring-4 ring-amber-200 bg-amber-50/70 shadow-lg shadow-amber-100'
                      : isObserved
                        ? 'border-amber-300 ring-2 ring-amber-100 bg-amber-50/30'
                        : isWeakRecorded
                          ? 'border-amber-300 bg-amber-50/20'
                          : 'border-[#C9E1ED]'
                  }`}
                >
                  {/* Ayah Header Row */}
                  <div className="flex flex-wrap items-center gap-3 pb-3 mb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (practiceState === 'RECORDING') return;
                          setPracticeAyahNumber(ayah.ayahNumber);
                          updateLiveMarker(null);
                        }}
                        className={`w-9 h-9 min-w-[36px] min-h-[36px] rounded-full border text-xs font-black flex items-center justify-center font-heading transition-all cursor-pointer ${
                          isPlaying
                            ? 'bg-[#08B9EF] text-white border-[#08B9EF]'
                            : practiceAyahNumber === ayah.ayahNumber
                              ? 'bg-amber-400 text-amber-950 border-amber-500 font-extrabold ring-2 ring-amber-200 shadow-xs'
                              : 'bg-[#EEF8FF] border-[#C9E1ED] text-[#164C68] hover:bg-[#d8eefc]'
                        }`}
                        title="Atur sebagai target awal tilawah"
                        aria-label={`Pilih ayat ${ayah.ayahNumber} sebagai target tilawah`}
                      >
                        {ayah.ayahNumber}
                      </button>
                      <button
                        onClick={() => handlePlayAyah(ayah.ayahNumber)}
                        className={`min-w-11 min-h-11 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          isPlaying
                            ? 'bg-[#08B9EF] text-white shadow-xs animate-pulse'
                            : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                        }`}
                        title={isPlaying ? 'Jeda Ayat' : 'Dengarkan Ayat Ini'}
                        aria-label={`${isPlaying ? 'Jeda' : 'Dengarkan'} ayat ${ayah.ayahNumber}`}
                        disabled={practiceState === 'RECORDING' || sessionBusy}
                      >
                        {isPlaying ? <Pause size={14} /> : <Play size={14} className="fill-current ml-0.5" />}
                      </button>
                      {isPlaying && (
                        <span className="flex items-center gap-1 rounded-full bg-cyan-100 px-2 py-1 text-[11px] font-black text-[#0789b3] animate-pulse">
                          <Volume2 size={12} /> Sedang diputar · Ayat {ayah.ayahNumber}
                        </span>
                      )}
                      {isActiveCoachAyah && (
                        <span className="rounded-full bg-amber-200 px-2 py-1 text-[11px] font-black text-amber-950" aria-current="location">
                          {liveMarker ? '● Posisi terakhir terkonfirmasi' : '● Mulai membaca di sini'}
                        </span>
                      )}
                      {!isPlaying && isObserved && (
                        <span className="text-[11px] font-bold text-amber-700 animate-pulse">
                          ● Terdeteksi dari bacaan
                        </span>
                      )}
                      {!isPlaying && isSkipped && (
                        <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-black text-amber-800 animate-pulse">● Ayat terlewati</span>
                      )}
                      {!isPlaying && isWrongAyah && (
                        <span className="rounded-full bg-rose-100 px-2 py-1 text-[11px] font-black text-rose-800 animate-pulse">● Ayat berbeda dari target</span>
                      )}
                      {isCurrentReplayAyah && (
                        <span className="flex items-center gap-1 rounded-full bg-indigo-200 px-2 py-1 text-[11px] font-black text-indigo-950 animate-pulse">
                          ● Replay Suaramu · Kata {replayWordIndex + 1}
                        </span>
                      )}
                      {!isPlaying && !isActiveCoachAyah && !isCurrentReplayAyah && isWeakRecorded && (
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <span>⚠️ Perlu Dilatih {recordedInfo?.missingWords?.length ? `(${recordedInfo.missingWords.length} kata)` : ''}</span>
                          {onOpenHafalan && (
                            <button
                              type="button"
                              onClick={() => onOpenHafalan(activeSurah.number, ayah.ayahNumber, 'correction')}
                              className="font-black text-amber-950 underline hover:text-amber-800"
                              title="Latih perbaikan ayat ini di Setoran Hafalan"
                            >
                              Latih
                            </button>
                          )}
                        </div>
                      )}
                      {!isPlaying && !isActiveCoachAyah && !isCurrentReplayAyah && isMasteredRecorded && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          ✓ Hafalan Mantap
                        </span>
                      )}
                    </div>

                    <div className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-1.5 sm:ml-auto sm:w-auto sm:grid-cols-[auto_auto_44px]">
                      <button type="button" onClick={() => saveReadingPosition(activeSurah.number, ayah.ayahNumber)} className="min-h-11 rounded-xl border border-cyan-200 bg-cyan-50 px-2 text-sm font-bold text-cyan-800" aria-label={`Simpan ayat ${ayah.ayahNumber} sebagai posisi terakhir membaca`}>
                        <span className="sm:hidden">{readingHistory[0]?.surahNumber === activeSurah.number && readingHistory[0]?.ayahNumber === ayah.ayahNumber ? 'Tersimpan' : 'Posisi baca'}</span>
                        <span className="hidden sm:inline">{readingHistory[0]?.surahNumber === activeSurah.number && readingHistory[0]?.ayahNumber === ayah.ayahNumber ? 'Posisi terakhir' : 'Sampai di sini'}</span>
                      </button>
                      {/* Tafsir Ayat Action Button */}
                      <button
                        onClick={() => handleOpenAyahTafsir(activeSurah.number, ayah.ayahNumber)}
                        className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-amber-50 px-2 text-amber-900 border border-amber-200 text-sm font-bold shadow-2xs transition-all cursor-pointer hover:bg-amber-100"
                        title="Pelajari Makna & Tafsir Ayat Ini"
                      >
                        <Lightbulb size={13} className="text-amber-600" />
                        <span>Tafsir</span>
                      </button>

                      <button
                        onClick={() => {
                          try {
                          const nowBookmarked = StorageService.toggleTilawahBookmark(childId, activeSurah.number, ayah.ayahNumber);
                          setSavedBookmarks(StorageService.getTilawahBookmarks(childId));
                          setBookmarkNotice(nowBookmarked ? `Ayat ${ayah.ayahNumber} disimpan ke penanda favorit.` : `Penanda ayat ${ayah.ayahNumber} dihapus. Posisi terakhir tetap tersimpan.`);
                          setBookmarkedAyahs((current) => {
                            const next = new Set(current);
                            if (nowBookmarked) next.add(ayah.ayahNumber); else next.delete(ayah.ayahNumber);
                            return next;
                          });
                          } catch { setBookmarkNotice('Penanda belum tersimpan. Periksa penyimpanan browser.'); }
                        }}
                        className={`flex min-h-11 min-w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                          isBookmarked ? 'text-[#08B9EF]' : 'text-[#8C9BA7] hover:text-[#164C68]'
                        }`}
                        title="Simpan ke penanda favorit"
                        aria-label={`${isBookmarked ? 'Hapus' : 'Simpan'} penanda favorit ayat ${ayah.ayahNumber}`}
                        aria-pressed={isBookmarked}
                      >
                        <Bookmark size={18} className={isBookmarked ? 'fill-current' : ''} />
                      </button>
                    </div>
                  </div>

                  {/* Authentic Quran Text with Ayah Marker */}
                  <div className="my-2">
                    <ArabicText
                      arabicText={ayah.arabicText}
                      ayahNumber={ayah.ayahNumber}
                      words={ayah.words}
                      activeWordIndex={activeWordIndex >= 0 ? activeWordIndex : (replayWordIndex >= 0 ? replayWordIndex : (matchedWordIndex >= 0 ? matchedWordIndex : null))}
                      wordStatuses={hasDiagnosticWordStatuses ? diagnosticWordStatuses : undefined}
                      hiddenWordIndices={visibleHiddenTilawahWords}
                      showWordMasking={isTilawahMasking}
                      onWordClick={isTilawahMasking ? (index) => {
                        if (tilawahRevealEventsRef.current.length < 200) {
                          tilawahRevealEventsRef.current.push({ ayah: ayah.ayahNumber, wordIndex: index, revealedAt: new Date().toISOString() });
                        }
                        const key = `${activeSurah.number}:${ayah.ayahNumber}`;
                        setRevealedTilawahWords((current) => {
                          const existingSet = current[key] ? new Set(current[key]) : new Set<number>();
                          if (tilawahRecallMode === 'menghilang') {
                            if (existingSet.has(index)) existingSet.delete(index);
                            else existingSet.add(index);
                          } else {
                            existingSet.add(index);
                          }
                          return { ...current, [key]: existingSet };
                        });
                      } : undefined}
                      mode={activeWordIndex >= 0 || replayWordIndex >= 0 || matchedWordIndex >= 0 || hasDiagnosticWordStatuses || isTilawahMasking ? 'words' : undefined}
                      fontSize={fontSize}
                      fontFamily={fontFamily}
                    />
                  </div>

                  {/* Transliteration */}
                  <a
                    href={`https://quran.kemenag.go.id/quran/per-ayat/surah/${activeSurah.number}?from=${ayah.ayahNumber}&to=${ayah.ayahNumber}`}
                    target="_blank" rel="noopener noreferrer"
                    className="flex min-h-11 items-center text-sm text-cyan-700 underline my-2"
                  >
                    Bandingkan ayat dengan Qur’an Kemenag (rujukan resmi)
                  </a>
                  {ayah.transliteration && (
                    <p className="text-sm text-[#08B9EF] font-semibold italic mt-2 text-left">
                      {ayah.transliteration}
                    </p>
                  )}

                  {/* Indonesian Translation */}
                  {ayah.translationId && (
                    <p className="text-sm text-[#164C68] font-medium leading-relaxed pt-2 mt-1 border-t border-slate-100 text-left">
                      {ayah.translationId}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Floating Mini Audio Bar while playing */}
        {currentPlayingAyah !== null && (
          <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 right-4 max-w-md mx-auto bg-[#164C68] text-white rounded-2xl p-3 shadow-xl flex items-center justify-between z-40 border border-cyan-400/30 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#08B9EF] flex items-center justify-center text-white shrink-0 animate-pulse">
                <Volume2 size={18} />
              </div>
              <div className="truncate">
                <h4 className="text-xs font-bold truncate">
                  {activeSurah.nameLatin} • Ayat {currentPlayingAyah}
                </h4>
                <p className="text-[10px] text-cyan-200">
                  {RECITERS.find((r) => r.id === reciterId)?.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={handlePrevAyah}
                className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white cursor-pointer"
                title="Ayat Sebelumnya"
                aria-label="Putar ayat sebelumnya"
              >
                <SkipBack size={15} />
              </button>
              <button
                onClick={() => handlePlayAyah(currentPlayingAyah)}
                aria-label="Jeda audio"
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-[#08B9EF] hover:bg-[#07a6d7] active:scale-95 flex items-center justify-center text-white cursor-pointer shadow-sm"
              >
                <Pause size={18} />
              </button>
              <button
                onClick={handleNextAyah}
                className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white cursor-pointer"
                title="Ayat Berikutnya"
                aria-label="Putar ayat berikutnya"
              >
                <SkipForward size={15} />
              </button>
            </div>
          </div>
        )}
        {/* Ayah Tafsir Modal Sheet */}
        {activeTafsirModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
            <div role="dialog" aria-modal="true" aria-label={`Tafsir ayat ${activeTafsirModal.ayahNumber}`} className="bg-white rounded-t-3xl sm:rounded-3xl border-2 border-amber-300 w-full max-w-lg max-h-[85dvh] overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 shadow-2xl space-y-4 animate-in slide-in-from-bottom-4">
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                    <Lightbulb size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-[#164C68] font-heading">
                      Tafsir Surah {activeTafsirModal.surahName} : Ayat {activeTafsirModal.ayahNumber}
                    </h3>
                    <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                      <ShieldCheck size={11} /> Rujukan Resmi Kemenag RI
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    SoundEffects.stopSpeaking();
                    setIsNarratingTafsir(false);
                    setActiveTafsirModal(null);
                  }}
                  aria-label="Tutup tafsir ayat"
                  className="min-w-11 min-h-11 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              {activeTafsirModal.isLoading ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-bold text-[#8C9BA7]">Memuat tafsir Kemenag RI...</p>
                </div>
              ) : activeTafsirModal.data ? (
                <div className="space-y-3.5">
                  {/* Arabic Text */}
                  {activeTafsirModal.data.arabicText && (
                    <div className="p-3 bg-amber-50/40 rounded-2xl border border-amber-200">
                      <ArabicText
                        arabicText={activeTafsirModal.data.arabicText}
                        ayahNumber={activeTafsirModal.ayahNumber}
                        fontSize="large"
                      />
                    </div>
                  )}

                  {/* Translation */}
                  {activeTafsirModal.data.translation && (
                    <div className="p-3 bg-[#EEF8FF] rounded-2xl border border-[#C9E1ED]">
                      <span className="text-[10px] font-bold text-[#8C9BA7] uppercase tracking-wider block mb-0.5">
                        TERJEMAHAN
                      </span>
                      <p className="text-xs text-[#164C68] font-medium leading-relaxed">
                        "{activeTafsirModal.data.translation}"
                      </p>
                    </div>
                  )}

                  {/* Tafsir Ringkas */}
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1">
                      <Lightbulb size={14} className="text-amber-600" />
                      <span>MAKNA & TAFSIR RINGKAS</span>
                    </span>
                    <p className="text-xs text-[#164C68] font-medium leading-relaxed bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200">
                      {activeTafsirModal.data.tafsirRingkas}
                    </p>
                  </div>

                  {/* Hikmah untuk Santri */}
                  <div className="space-y-1 bg-emerald-50/80 p-3.5 rounded-2xl border border-emerald-200">
                    <span className="text-xs font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles size={14} className="text-emerald-600" />
                      <span>🌱 HIKMAH UNTUK SANTRI</span>
                    </span>
                    <p className="text-xs text-emerald-950 font-semibold leading-relaxed">
                      {activeTafsirModal.data.hikmahAnak}
                    </p>
                  </div>

                  {/* Action Buttons: Dengar Tafsir & Buka Modul Tafsir */}
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleNarrateAyahTafsir(
                          activeTafsirModal.data!.tafsirRingkas,
                          activeTafsirModal.data!.hikmahAnak,
                          activeTafsirModal.surahName,
                          activeTafsirModal.ayahNumber
                        )
                      }
                      className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer ${
                        isNarratingTafsir
                          ? 'bg-rose-500 text-white animate-pulse font-black'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {isNarratingTafsir ? <VolumeX size={14} /> : <Volume2 size={14} />}
                      <span>{isNarratingTafsir ? 'Stop Penjelasan' : 'Dengar Tafsir 🔊'}</span>
                    </button>

                    {onOpenTafsir && (
                      <button
                        type="button"
                        onClick={() => {
                          SoundEffects.stopSpeaking();
                          setIsNarratingTafsir(false);
                          const sNum = activeTafsirModal.surahNumber;
                          const aNum = activeTafsirModal.ayahNumber;
                          setActiveTafsirModal(null);
                          onOpenTafsir(sNum, aNum);
                        }}
                        className="py-2.5 px-3 rounded-xl text-xs font-bold bg-[#08B9EF] hover:bg-[#07a6d7] text-white flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                      >
                        <span>Halaman Penuh</span>
                        <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- Render 2: 114 Surah Browser View ---
  return (
    <div className="space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200">
      <section aria-label="Bacaan tersimpan" className="rounded-3xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white p-5 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-cyan-700">Perjalanan tilawahmu</p>
        <h2 className="text-lg font-black text-[#164C68]">Lanjutkan dari ayat terakhir</h2>
        <p className="text-sm text-slate-600">Ketuk “Sampai di sini” untuk menyimpan tempat berhenti. Gunakan “Favorit” untuk ayat yang ingin dibuka lagi. Tersimpan per profil di browser ini.</p>
        {readingHistory[0] ? <button className="rounded-2xl bg-cyan-600 px-4 py-3 text-sm font-bold text-white hover:bg-cyan-700" onClick={() => openReadingPosition(readingHistory[0].surahNumber, readingHistory[0].ayahNumber)}>
          Lanjutkan {SURAHS_METADATA.find((surah) => surah.number === readingHistory[0].surahNumber)?.nameLatin} · Ayat {readingHistory[0].ayahNumber}
        </button> : <p className="text-sm text-slate-500">Belum ada bacaan tersimpan. Buka surah, lalu tandai ayat pilihanmu.</p>}
        {savedBookmarks.length > 0 && <details><summary className="cursor-pointer text-sm font-bold text-[#164C68]">Penanda saya ({savedBookmarks.length})</summary><div className="mt-3 flex flex-wrap gap-2">{savedBookmarks.map((item) => <button key={`${item.surahNumber}:${item.ayahNumber}`} onClick={() => openReadingPosition(item.surahNumber, item.ayahNumber)} className="rounded-xl border border-cyan-200 bg-white px-3 py-2 text-sm text-cyan-800">{SURAHS_METADATA.find((surah) => surah.number === item.surahNumber)?.nameLatin} · Ayat {item.ayahNumber}</button>)}</div></details>}
        {readingHistory.length > 0 && <details><summary className="cursor-pointer text-sm font-bold text-[#164C68]">Riwayat posisi bacaan</summary><div className="mt-2 space-y-2">{readingHistory.map((item) => <button key={`${item.surahNumber}:${item.ayahNumber}`} onClick={() => openReadingPosition(item.surahNumber, item.ayahNumber)} className="block w-full rounded-xl bg-white p-3 text-left text-sm text-[#164C68]">{SURAHS_METADATA.find((surah) => surah.number === item.surahNumber)?.nameLatin} · Ayat {item.ayahNumber}<span className="ml-2 text-xs text-slate-500">{new Date(item.timestamp).toLocaleString('id-ID')}</span></button>)}</div></details>}
      </section>
      <section aria-label="Pilih surah" className="space-y-3 rounded-3xl border border-[#C9E1ED] bg-slate-50/70 p-4">
        <div><h2 className="font-heading text-lg font-black text-[#164C68]">Pilih surah untuk Tilawah</h2><p className="text-sm text-slate-600">Cari surah, lalu pilih ayat atau seluruh surah saat membuka mushaf.</p></div>
        <SurahSearchField value={searchQuery} onChange={setSearchQuery} />
        <SurahCategoryTabs value={surahCategory} onChange={setSurahCategory} />
      </section>

      {/* 114 Surahs Directory */}
      <div className="space-y-2.5">
        {filteredSurahs.length === 0 && <p className="rounded-2xl border border-[#C9E1ED] bg-white p-6 text-center text-sm text-slate-600">Surah tidak ditemukan. Coba nama atau nomor lain.</p>}
        {filteredSurahs.map((surah) => (
          <button
            type="button"
            key={surah.number}
            onClick={() => {
              const previous = readingHistory.find((item) => item.surahNumber === surah.number);
              openReadingPosition(surah.number, previous?.ayahNumber || 1);
            }}
            className="w-full bg-white border border-[#C9E1ED] hover:border-[#08B9EF] rounded-2xl p-4 shadow-xs hover:shadow-md transition-all flex items-center justify-between cursor-pointer select-none group text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#EEF8FF] border border-[#C9E1ED] flex items-center justify-center font-black text-xs text-[#164C68] font-heading group-hover:bg-[#08B9EF] group-hover:text-white transition-colors shrink-0">
                {surah.number}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-[#164C68] font-heading group-hover:text-[#08B9EF] transition-colors truncate">
                  {surah.nameLatin}
                </h3>
                <p className="text-[11px] text-[#8C9BA7] font-medium truncate">
                  {surah.translation} • {surah.ayahCount} ayat • Juz {surah.juzNumber}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-quran text-2xl text-[#08B9EF]">
                {surah.nameArabic}
              </span>
              <ChevronRight size={18} className="text-[#8C9BA7] group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
