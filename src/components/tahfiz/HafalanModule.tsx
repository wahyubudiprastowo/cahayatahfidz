import React, { useState, useEffect, useRef, useMemo } from 'react';
import { TILAWAH_COACH_ENABLED, USTADZ_AI_SCORING_ENABLED } from '../../config/recitationAvailability';
import {
  Mic,
  Square,
  Play,
  Pause,
  Eye,
  EyeOff,
  RotateCcw,
  CheckCircle,
  CheckCircle2,
  HelpCircle,
  Volume2,
  Sparkles,
  ArrowRight,
  X,
  Award,
  MessageSquare,
  Clock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Bot,
  AlertCircle,
  Layers,
  BookOpen,
  Download,
  Trash2,
  Activity,
  History,
  Crown,
  Coins,
  Key,
  Lock,
} from 'lucide-react';
import { AiTokenTopupModal } from '../subscription/AiTokenTopupModal';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { filterSurahs, type SurahCategory } from '../../services/surahSearch';
import { SurahSearchField } from '../common/SurahSearchField';
import { SurahCategoryTabs } from '../common/SurahCategoryTabs';
import { getSurahAyahs } from '../../data/quranData';
import { getAyahAudioUrl } from '../../data/recitersData';
import { AudioRecordingService, RecordingState } from '../../services/recordingService';
import { postTilawahChunk } from '../../services/tilawahTransport';
import { TilawahRealtimeClient, TilawahRealtimeEvent } from '../../services/tilawahRealtime';
import { analyzeAyahRecitation, ScoreAnalysisResult } from '../../services/scoringEngine';
import { StorageService } from '../../services/storageService';
import { AudioDatabaseService } from '../../services/audioDatabaseService';
import { RecordingSyncOutbox } from '../../services/recordingSyncOutbox';
import { AyahData, SurahMetadata, AyahRecording, AiCorrectionResult, UserAccount } from '../../types';
import { ArabicText } from '../common/ArabicText';
import { Button } from '../common/Button';
import { SetoranResultModal, RecordedAyahItem } from './SetoranResultModal';
import { RiwayatEvaluasiModal } from './RiwayatEvaluasiModal';
import { InstantAiFeedbackCard } from './InstantAiFeedbackCard';
import { GlobalAudioManager } from '../../services/audioService';
import { CompanionService } from '../../services/companionService';
import { SubtleCompanionReaction } from '../companion/SubtleCompanionReaction';
import { evaluateOfflineUstadzRubric } from '../../services/ustadzAiEvaluationEngine';
import { EvaluationEngine } from '../../services/evaluationEngine';
import { GuestRestrictionModal } from '../common/GuestRestrictionModal';
import { useAppAuth } from '../auth/ClerkAuthContext';
import { countRecitationCoachWords, getRecitationCoachEventLabel, getRecitationCoachGuidance, getRecitationCoachModeLabel, summarizeRecitationCoachAyahs } from '../../services/recitationCoachGuidance';

interface HafalanModuleProps {
  childId: string;
  initialSurahNumber?: number;
  initialAyahNumber?: number;
  initialCoachMode?: 'follow_along' | 'search' | 'detection' | 'correction' | 'test';
  onFinishHafalan: () => void;
  onMurojaahWeakAyahs?: (surahNumber: number, weakAyahNumbers: number[]) => void;
  onBack: () => void;
  onOpenPlanModal?: () => void;
  userAccount?: UserAccount;
  onOpenRegisterModal?: () => void;
}

export type AyahDisplayMode = 'awalan' | 'sebagian' | 'tertutup' | 'lengkap' | 'menghilang';

type HafalanCoachFeedback = {
  state: 'observed' | 'finalized' | 'rejected';
  storageReady: boolean;
  asrStatus: string;
  asrConfidence: number | null;
  asrQuality: { noSpeechProbability: number | null; averageLogProbability: number | null; compressionRatio: number | null; segmentCount: number } | null;
  transcript: string;
  matchedAyah: number | null;
  matchedWordIndex: number | null;
  positionCommitted: boolean;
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
  tajwidScore: number | null;
  makhrajScore: number | null;
  scoringStatus: string;
  calibratedConfidence: number;
  confidenceThreshold: number;
  mode: 'tracking' | 'search';
  practiceMode: 'follow_along' | 'search' | 'detection' | 'correction' | 'test';
  segmentScore: number;
  skippedAyahCount: number;
  audioQuality: { signalLevel: number; silenceRatio: number; clippingRatio: number; sampleCount: number } | null;
};

type HafalanCoachSummary = {
  chunkCount: number;
  asrChunkCount: number;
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

const hafalanCoachStatusLabel = (status: string | null) => {
  if (status === 'recording') return 'Mendengarkan bacaan';
  if (status === 'reconnecting') return 'Menyambungkan kembali';
  if (status === 'position_recovered') return 'Posisi bacaan dipulihkan';
  if (status === 'processing_lag') return 'Analisis sedang menyusul';
  if (status === 'http_fallback') return 'Mengirim lewat jalur cadangan';
  if (status === 'failed') return 'Sebagian hasil belum tersedia';
  if (status === 'observed') return 'Hasil latihan siap';
  return 'Pengamatan latihan';
};

export const HafalanModule: React.FC<HafalanModuleProps> = ({
  childId,
  initialSurahNumber = 1,
  initialAyahNumber,
  initialCoachMode,
  onFinishHafalan,
  onMurojaahWeakAyahs,
  onBack,
  onOpenPlanModal,
  userAccount: propUserAccount,
  onOpenRegisterModal,
}) => {
  const { getToken } = useAppAuth();
  // Active child profile - dynamically reactive to childId
  const activeChild = useMemo(() => {
    return StorageService.getChildren().find((c) => c.id === childId) || StorageService.getActiveChild();
  }, [childId]);

  // Surah selection state - initialized with active child's target or last session
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(() => {
    const childSession = StorageService.getLastSession(childId);
    const child = StorageService.getChildren().find((c) => c.id === childId);
    if (initialSurahNumber && initialSurahNumber >= 1 && initialSurahNumber <= 114) {
      return initialSurahNumber;
    }
    return childSession?.surahNumber || child?.targetSurahNumber || 1;
  });

  // Automatically update selected surah when child switches or initialSurahNumber changes
  useEffect(() => {
    if (initialSurahNumber && initialSurahNumber >= 1 && initialSurahNumber <= 114) {
      setSelectedSurahNumber(initialSurahNumber);
      return;
    }
    const childSession = StorageService.getLastSession(childId);
    const child = StorageService.getChildren().find((c) => c.id === childId);
    const targetSurah = childSession?.surahNumber || child?.targetSurahNumber || 1;
    setSelectedSurahNumber(targetSurah);
  }, [childId, initialSurahNumber]);

  // Surah Picker modal state
  const [isSurahPickerOpen, setIsSurahPickerOpen] = useState<boolean>(false);
  const [surahSearchQuery, setSurahSearchQuery] = useState<string>('');
  const [surahPickerTab, setSurahPickerTab] = useState<SurahCategory>('juz30');

  // Ayah navigation and data
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [currentAyahIndex, setCurrentAyahIndex] = useState<number>(0);

  // Default display mode for verses: 'awalan' by default as requested!
  const [ayahDisplayMode, setAyahDisplayMode] = useState<AyahDisplayMode>('awalan');
  const [temporaryPeek, setTemporaryPeek] = useState<boolean>(false);

  // Recorded audio results mapping: ayahNumber -> RecordedAyahItem
  const [recordedAyahs, setRecordedAyahs] = useState<Map<number, RecordedAyahItem>>(new Map());

  // Assistance tracked per ayah
  const [assistanceUsedMap, setAssistanceUsedMap] = useState<Map<number, string[]>>(new Map());

  // Voice recording state
  const [recordingState, setRecordingState] = useState<RecordingState>('IDLE');
  const [recordingDuration, setRecordingDuration] = useState<number>(0);
  const [audioVolume, setAudioVolume] = useState<number>(0);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewPlaybackTime, setPreviewPlaybackTime] = useState<number>(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [micErrorMessage, setMicErrorMessage] = useState<string | null>(null);

  // AI Automatic Correction states
  const [isAiAnalyzing, setIsAiAnalyzing] = useState<boolean>(false);
  const [latestAiCorrection, setLatestAiCorrection] = useState<AiCorrectionResult | null>(null);
  const [aiQuotaExhausted, setAiQuotaExhausted] = useState<boolean>(false);
  const [isAiTokenModalOpen, setIsAiTokenModalOpen] = useState<boolean>(false);

  // Tilawah Coach is server-side observation for PRO setoran. It is kept
  // separate from the official AI score gate and never awards mastery/reward.
  const [tilawahCoachFeedback, setTilawahCoachFeedback] = useState<HafalanCoachFeedback | null>(null);
  const [tilawahCoachSummary, setTilawahCoachSummary] = useState<HafalanCoachSummary | null>(null);
  const [tilawahCoachStatus, setTilawahCoachStatus] = useState<string | null>(null);
  const [tilawahCoachError, setTilawahCoachError] = useState<string | null>(null);
  const [hafalanCoachMode, setHafalanCoachMode] = useState<'follow_along' | 'search' | 'detection' | 'correction' | 'test'>(initialCoachMode || 'test');

  useEffect(() => {
    if (initialCoachMode) {
      setHafalanCoachMode(initialCoachMode);
      if (initialCoachMode === 'correction') {
        setAyahDisplayMode('lengkap');
      }
    }
  }, [initialCoachMode]);
  const [coachFollowedAyah, setCoachFollowedAyah] = useState<number | null>(null);
  // A candidate is deliberately separate from a committed position. It lets
  // the mushaf react while the server gathers more evidence, without claiming
  // that an uncertain ASR result is a confirmed reading position.
  const [coachCandidateAyah, setCoachCandidateAyah] = useState<number | null>(null);
  // Coach may analyse a live session without retaining its audio. Saving a
  // replay for the family is an explicit, per-recording choice instead of an
  // invisible storage side effect.
  const [saveCoachRecording, setSaveCoachRecording] = useState(false);
  const [coachWordDiagnostics, setCoachWordDiagnostics] = useState<HafalanCoachFeedback['wordDiagnostics']>([]);
  const [revealedHafalanWords, setRevealedHafalanWords] = useState<Record<number, Set<number>>>({});
  const [peekedWordIndices, setPeekedWordIndices] = useState<Set<number>>(new Set());
  const recordingStartTimeRef = useRef<number>(0);

  // Rekam Suara Database & Evaluation states
  const [studentNote, setStudentNote] = useState<string>('');
  const [isSavedToDb, setIsSavedToDb] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [deleteConfirmRec, setDeleteConfirmRec] = useState<AyahRecording | null>(null);
  const [isPlayingSavedAudio, setIsPlayingSavedAudio] = useState<boolean>(false);
  const savedAudioRef = useRef<HTMLAudioElement | null>(null);

  // Result modal state
  const [showResultModal, setShowResultModal] = useState<boolean>(false);
  const [companionPulseTrigger, setCompanionPulseTrigger] = useState<number>(0);
  const companion = CompanionService.getCompanionData(childId);

  const recorderRef = useRef<AudioRecordingService | null>(null);
  const timerRef = useRef<any>(null);
  const audioAssistRef = useRef<HTMLAudioElement | null>(null);
  const tilawahSessionRef = useRef<string | null>(null);
  const tilawahSessionTokenRef = useRef<string | null>(null);
  const tilawahRealtimeRef = useRef<TilawahRealtimeClient | null>(null);
  const tilawahLiveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const tilawahLivePendingRef = useRef<Set<Promise<void>>>(new Set());
  const tilawahLiveSucceededRef = useRef(0);
  const coachSaveRecordingRef = useRef(false);
  const currentAyahIndexRef = useRef(currentAyahIndex);
  currentAyahIndexRef.current = currentAyahIndex;
  const ayahsRef = useRef(ayahs);
  ayahsRef.current = ayahs;

  const surahMeta = SURAHS_METADATA.find((s) => s.number === selectedSurahNumber) || SURAHS_METADATA[0];
  const currentAyah = ayahs[currentAyahIndex];
  const currentAyahWords = useMemo(() => (currentAyah?.arabicText || '').trim().split(/\s+/).filter(Boolean), [currentAyah?.arabicText]);
  const currentAyahOpening = useMemo(() => {
    const openingCount = Math.max(1, Math.ceil(currentAyahWords.length * 0.2));
    return currentAyahWords.slice(0, openingCount).join(' ');
  }, [currentAyahWords]);
  const isPositionSearchMode = hafalanCoachMode === 'search' || hafalanCoachMode === 'detection';
  // Search is a whole-surah workflow. Restricting this to a few contextual
  // ayahs made it look like the Coach had lost the mushaf and prevented the
  // learner from following the marker naturally through the surah.
  const searchMushafAyahs = ayahs;

  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const flushPendingRecordings = () => {
      void RecordingSyncOutbox.flush(getToken, true).then((result) => {
        if (result.uploaded > 0) setSaveToast(`${result.uploaded} rekaman tertunda berhasil disinkronkan.`);
      }).catch(() => {});
    };
    flushPendingRecordings();
    window.addEventListener('online', flushPendingRecordings);
    return () => window.removeEventListener('online', flushPendingRecordings);
  }, [getToken]);

  // Account Tier & AI Quota Access
  const userAccount = useMemo(() => propUserAccount || StorageService.getUserAccount(), [propUserAccount, refreshVersion]);
  const accountTier = useMemo(() => StorageService.getAccountTier(userAccount), [userAccount]);
  const isPro = accountTier === 'pro';
  const aiAccess = useMemo(() => StorageService.checkAiEvaluationAccess(childId), [childId, refreshVersion]);

  const [showGuestSurahModal, setShowGuestSurahModal] = useState<boolean>(false);
  const [showProSurahModal, setShowProSurahModal] = useState<boolean>(false);
  const [lockedSurahTitle, setLockedSurahTitle] = useState<string>('');
  const [showRubricDetails, setShowRubricDetails] = useState<boolean>(false);

  // Existing saved recording from database for active ayah (reactive with refreshVersion)
  const existingSavedRecording = useMemo(() => {
    return currentAyah
      ? StorageService.getRecordingByAyah(childId, selectedSurahNumber, currentAyah.ayahNumber)
      : undefined;
  }, [childId, selectedSurahNumber, currentAyah?.ayahNumber, refreshVersion]);

  const totalSavedCount = useMemo(() => {
    return StorageService.getRecordings(childId).filter(
      (r) => r.surahNumber === selectedSurahNumber
    ).length;
  }, [childId, selectedSurahNumber, refreshVersion]);

  // Sync existing recording & AI correction when changing ayah or surah
  useEffect(() => {
    if (savedAudioRef.current) {
      GlobalAudioManager.unregisterRawAudio(savedAudioRef.current);
      savedAudioRef.current.pause();
    }
    if (audioAssistRef.current) {
      audioAssistRef.current.onended = null;
      audioAssistRef.current.onerror = null;
      GlobalAudioManager.unregisterRawAudio(audioAssistRef.current);
      try {
        audioAssistRef.current.pause();
        audioAssistRef.current.currentTime = 0;
      } catch (e) {}
      audioAssistRef.current = null;
    }
    setIsPlayingSavedAudio(false);
    setIsSavedToDb(false);
    setSaveToast(null);
    setTemporaryPeek(false);
    setMicErrorMessage(null);
    if (recordingState !== 'RECORDING') {
      setPreviewBlobUrl(null);
      setTilawahCoachFeedback(null);
      setTilawahCoachSummary(null);
      setTilawahCoachStatus(null);
      setTilawahCoachError(null);
      setCoachFollowedAyah(null);
      setCoachCandidateAyah(null);
    }

    const existing = currentAyah
      ? StorageService.getRecordingByAyah(childId, selectedSurahNumber, currentAyah.ayahNumber)
      : undefined;

    setStudentNote(existing?.studentNote || '');
    setLatestAiCorrection(existing?.aiCorrection || null);
  }, [currentAyahIndex, selectedSurahNumber]);

  useEffect(() => {
    if (!isPositionSearchMode) return;
    const markerAyah = coachFollowedAyah ?? coachCandidateAyah;
    if (!markerAyah) return;
    const marker = document.getElementById(`coach-search-ayah-${markerAyah}`);
    if (!marker) return;
    marker.scrollIntoView({
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [coachCandidateAyah, coachFollowedAyah, isPositionSearchMode]);

  // Initialize Recorder & Audio Stop Listeners
  useEffect(() => {
    const recorder = new AudioRecordingService();
    recorderRef.current = recorder;

    recorder.onStateChange = (state) => {
      setRecordingState(state);
      if (state === 'ERROR' && recorder.errorMessage) {
        setMicErrorMessage(recorder.errorMessage);
      }
    };
    recorder.onVolumeChange = (vol) => setAudioVolume(vol);
    recorder.onLifecycleChange = (event) => {
      if (event.type === 'foreground_recovered') {
        tilawahRealtimeRef.current?.reconnectNow();
        if (recordingStartTimeRef.current > 0) {
          setRecordingDuration(Math.max(0, Math.floor((Date.now() - recordingStartTimeRef.current) / 1000)));
        }
      }
      if (event.type === 'background' || event.type === 'foreground_recovered') setSaveToast(event.message);
      if (event.type === 'microphone_interrupted' || event.type === 'page_exit') setMicErrorMessage(event.message);
    };

    const unsubStop = GlobalAudioManager.addStopListener((source) => {
      if (source && audioAssistRef.current && source === audioAssistRef.current) {
        return;
      }
      if (source && savedAudioRef.current && source === savedAudioRef.current) {
        return;
      }
      if (audioAssistRef.current) {
        audioAssistRef.current.onended = null;
        audioAssistRef.current.onerror = null;
        GlobalAudioManager.unregisterRawAudio(audioAssistRef.current);
        try {
          audioAssistRef.current.pause();
          audioAssistRef.current.currentTime = 0;
        } catch (e) {}
        audioAssistRef.current = null;
      }
      if (savedAudioRef.current) {
        try {
          savedAudioRef.current.pause();
        } catch (e) {}
        setIsPlayingSavedAudio(false);
      }
    });

    return () => {
      unsubStop();
      tilawahRealtimeRef.current?.close();
      tilawahRealtimeRef.current = null;
      const sessionId = tilawahSessionRef.current;
      const sessionToken = tilawahSessionTokenRef.current;
      tilawahSessionRef.current = null;
      tilawahSessionTokenRef.current = null;
      if (sessionId && sessionToken) {
        void fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${sessionToken}` },
          body: JSON.stringify({ action: 'cancel' }),
        }).catch(() => {});
      }
      recorder.cleanup();
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioAssistRef.current) {
        audioAssistRef.current.onended = null;
        audioAssistRef.current.onerror = null;
        GlobalAudioManager.unregisterRawAudio(audioAssistRef.current);
        try {
          audioAssistRef.current.pause();
          audioAssistRef.current.src = '';
        } catch (e) {}
        audioAssistRef.current = null;
      }
      if (savedAudioRef.current) {
        savedAudioRef.current.pause();
      }
    };
  }, []);

  // Load Surah Ayahs & Sync existing recordings
  useEffect(() => {
    let isMounted = true;
    getSurahAyahs(selectedSurahNumber).then((data) => {
      if (!isMounted) return;
      setAyahs(data);

      // Determine initial ayah index: prioritize explicit initialAyahNumber, child's last session, or last practiced ayah
      const childSession = StorageService.getLastSession(childId);
      const child = StorageService.getChildren().find((c) => c.id === childId);
      let targetAyah = 1;

      if (initialAyahNumber && initialAyahNumber >= 1 && initialAyahNumber <= data.length) {
        targetAyah = initialAyahNumber;
      } else if (childSession && childSession.surahNumber === selectedSurahNumber && childSession.startAyah) {
        targetAyah = childSession.startAyah;
      } else if (child && child.targetSurahNumber === selectedSurahNumber && child.lastPracticedAyah) {
        targetAyah = child.lastPracticedAyah;
      }

      const foundIdx = data.findIndex((a) => a.ayahNumber === targetAyah);
      setCurrentAyahIndex(foundIdx !== -1 ? foundIdx : 0);
      setAssistanceUsedMap(new Map());
      setPreviewBlobUrl(null);
      setLatestAiCorrection(null);

      // Populate recordedAyahs map from existing StorageService records
      const existingRecords = StorageService.getRecordings(childId).filter(
        (r) => r.surahNumber === selectedSurahNumber
      );
      const recMap = new Map<number, RecordedAyahItem>();
      for (const r of existingRecords) {
        recMap.set(r.ayahNumber, {
          ayahNumber: r.ayahNumber,
          audioBlobUrl: r.audioBlobUrl,
          durationSeconds: r.durationSeconds,
          scoreResult: {
            durationSeconds: r.durationSeconds,
            overallScore: r.score,
            timingScore: r.timingScore,
            wordCoverageScore: r.wordCoverageScore,
            fluencyScore: r.fluencyScore,
            referenceDurationSeconds: r.referenceDurationSeconds,
            missingWords: r.missingWords || [],
            extraWords: r.extraWords || [],
            needsReview: r.needsReview,
            scoreLabel: '',
            // Legacy records had no status and must not be shown as verified.
            scoreStatus: r.scoreStatus || 'not_scored',
          },
        });
      }
      setRecordedAyahs(recMap);
    });

    return () => {
      isMounted = false;
    };
  }, [selectedSurahNumber, childId, surahMeta.nameLatin, surahMeta.ayahCount, initialAyahNumber]);

  useEffect(() => {
    if (initialAyahNumber && ayahs.length > 0) {
      const idx = ayahs.findIndex((a) => a.ayahNumber === initialAyahNumber);
      if (idx !== -1 && idx !== currentAyahIndex) {
        setCurrentAyahIndex(idx);
      }
    }
  }, [initialAyahNumber, ayahs]);

  useEffect(() => {
    setPeekedWordIndices(new Set());
  }, [currentAyahIndex, selectedSurahNumber]);

  useEffect(() => {
    if (!currentAyah) return;
    const tabEl = document.getElementById(`hafalan-ayah-tab-${currentAyah.ayahNumber}`);
    if (tabEl) {
      tabEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    if (recordingState === 'RECORDING') {
      const cardEl = document.getElementById('hafalan-current-ayah-card');
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [currentAyahIndex, currentAyah?.ayahNumber, recordingState]);

  // Synchronize active ayah to child profile & last session in real-time
  useEffect(() => {
    if (!currentAyah) return;
    StorageService.setLastSession(childId, {
      surahNumber: selectedSurahNumber,
      surahName: surahMeta.nameLatin,
      blockNumber: 1,
      startAyah: currentAyah.ayahNumber,
      endAyah: currentAyah.ayahNumber,
      mode: 'hafalan',
      timestamp: new Date().toISOString(),
    });
    StorageService.updateChild(childId, {
      targetSurahNumber: selectedSurahNumber,
      targetSurahName: surahMeta.nameLatin,
      lastPracticedAyah: currentAyah.ayahNumber,
    });
  }, [currentAyahIndex, selectedSurahNumber, childId, currentAyah?.ayahNumber, surahMeta.nameLatin]);

  // Keep recordedAyahs map in sync with StorageService whenever refreshVersion triggers
  useEffect(() => {
    const existingRecords = StorageService.getRecordings(childId).filter(
      (r) => r.surahNumber === selectedSurahNumber
    );
    const recMap = new Map<number, RecordedAyahItem>();
    for (const r of existingRecords) {
      recMap.set(r.ayahNumber, {
        ayahNumber: r.ayahNumber,
        audioBlobUrl: r.audioBlobUrl,
        durationSeconds: r.durationSeconds,
        scoreResult: {
          durationSeconds: r.durationSeconds,
          overallScore: r.score,
          timingScore: r.timingScore,
          wordCoverageScore: r.wordCoverageScore,
          fluencyScore: r.fluencyScore,
          referenceDurationSeconds: r.referenceDurationSeconds,
          missingWords: r.missingWords || [],
          extraWords: r.extraWords || [],
          needsReview: r.needsReview,
          scoreLabel: '',
          // Legacy records had no status and must not be shown as verified.
          scoreStatus: r.scoreStatus || 'not_scored',
        },
      });
    }
    setRecordedAyahs(recMap);
  }, [refreshVersion, selectedSurahNumber, childId]);

  // Record assistance used
  const addAssistance = (type: string) => {
    if (!currentAyah) return;
    setAssistanceUsedMap((prev) => {
      const next = new Map(prev);
      const list = next.get(currentAyah.ayahNumber) || [];
      if (!list.includes(type)) {
        list.push(type);
      }
      next.set(currentAyah.ayahNumber, list);
      return next;
    });
  };

  // --- Automatic AI Recitation Correction via Dedicated EvaluationEngine ---
  const evaluateRecitationWithAi = async (
    blob: Blob,
    durationSecs: number,
    ayahItem: AyahData,
    recId: string,
    audioLevel?: { peak?: number; avg?: number },
    spokenTranscript?: string,
    isSimulated?: boolean
  ): Promise<AiCorrectionResult | null> => {
    if (!USTADZ_AI_SCORING_ENABLED) return null;
    setIsAiAnalyzing(true);
    setAiQuotaExhausted(false);

    try {
      const aiResult = await EvaluationEngine.processHafalanEvaluation({
        childId,
        blob,
        durationSeconds: durationSecs,
        ayah: ayahItem,
        surahNumber: selectedSurahNumber,
        surahName: surahMeta.nameLatin,
        assistanceUsed: assistanceUsedMap.get(ayahItem.ayahNumber) || [],
        audioLevel,
        spokenTranscript: spokenTranscript || '',
        isSimulated: !!isSimulated,
        recordingId: recId,
        customApiKey: userAccount.customGeminiApiKey,
      });

      setLatestAiCorrection(aiResult);

      const isPassed = !!aiResult.isPassed && aiResult.overallScore >= 70;

      // Play soft celebratory or encouragement audio chime via Web Audio API
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const now = ctx.currentTime;
          if (isPassed) {
            // Cheerful ascending chime (C5 -> E5 -> G5)
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, now);
            osc.frequency.setValueAtTime(659.25, now + 0.12);
            osc.frequency.setValueAtTime(783.99, now + 0.24);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.52);
          } else {
            // Gentle encouragement chime (G4 -> C5)
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(392.0, now);
            osc.frequency.setValueAtTime(523.25, now + 0.15);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.46);
          }
        }
      } catch (e) {}

      // Update state so UI reflects the true AI score immediately
      setRecordedAyahs((prev) => {
        const next = new Map(prev);
        const existing = next.get(ayahItem.ayahNumber);
        if (existing) {
          next.set(ayahItem.ayahNumber, {
            ...existing,
            scoreResult: {
              ...existing.scoreResult,
              overallScore: aiResult.overallScore,
              timingScore: aiResult.fluencyScore,
              wordCoverageScore: aiResult.accuracyScore,
              fluencyScore: aiResult.fluencyScore,
              needsReview: !isPassed,
              scoreStatus: aiResult.scoreStatus || (aiResult.scoringStatus === 'not_scored' ? 'not_scored' : 'observed'),
              scoreLabel:
                isPassed && aiResult.grade === 'mumtaz'
                  ? '🌟 Mumtaz (Lulus Sempurna)'
                  : isPassed && aiResult.grade === 'jayyid'
                  ? '👍 Jayyid (Lulus Baik)'
                  : '📝 Observasi AI (Menunggu Review)',
            },
          });
        }
        return next;
      });

      setRefreshVersion((prev) => prev + 1);
      return aiResult;
    } catch (err: any) {
      if (err?.message === 'AI_QUOTA_EXHAUSTED') {
        setAiQuotaExhausted(true);
        return null;
      }
      console.warn('EvaluationEngine process error in HafalanModule:', err);
      return null;
    } finally {
      setIsAiAnalyzing(false);
    }
  };

  // --- Voice Recording Handlers ---
  const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca audio'));
    reader.readAsDataURL(blob);
  });

  const applyHafalanCoachPayload = (payload: any) => {
    const wordTimestamps = Array.isArray(payload.asr?.wordTimestamps) ? payload.asr.wordTimestamps : [];
    const positionCommitted = payload.alignment?.positionCommitted === true;
    const wordDiagnostics = Array.isArray(payload.alignment?.wordDiagnostics)
      ? payload.alignment.wordDiagnostics as HafalanCoachFeedback['wordDiagnostics']
      : [];
    const rawMatchedAyah = Number.isInteger(payload.alignment?.matchedAyah)
      ? Number(payload.alignment.matchedAyah)
      : null;
    const matchedAyah = rawMatchedAyah != null
      ? rawMatchedAyah
      : null;
    const currentActiveAyahNumber = matchedAyah ?? currentAyah?.ayahNumber;
    const committedWordIndexes = wordDiagnostics
      .filter((item: HafalanCoachFeedback['wordDiagnostics'][number]) => item.status === 'matched' && Number.isInteger(item.ayahWordIndex) && (item.ayah == null || item.ayah === currentActiveAyahNumber))
      .map((item: HafalanCoachFeedback['wordDiagnostics'][number]) => Number(item.ayahWordIndex));
    const isSearch = hafalanCoachMode === 'search' || hafalanCoachMode === 'detection';
    if (isSearch && rawMatchedAyah != null) {
      setCoachCandidateAyah(rawMatchedAyah);
    }
    if (matchedAyah != null) {
      if (hafalanCoachMode === 'search' || hafalanCoachMode === 'detection' || hafalanCoachMode === 'follow_along') {
        setCoachFollowedAyah(matchedAyah);
      }
      const targetIdx = ayahs.findIndex((a) => a.ayahNumber === matchedAyah);
      if (targetIdx !== -1 && targetIdx !== currentAyahIndex) {
        setCurrentAyahIndex(targetIdx);
      }
    }
    if (wordDiagnostics.length > 0) {
      setCoachWordDiagnostics((prev) => {
        const merged = new Map<string, HafalanCoachFeedback['wordDiagnostics'][number]>();
        [...prev, ...wordDiagnostics].forEach((item) => {
          const key = item.expectedGlobalIndex != null
            ? `expected:${item.expectedGlobalIndex}`
            : (item.ayah != null && item.ayahWordIndex != null
                ? `ayah:${item.ayah}:${item.ayahWordIndex}`
                : `heard:${item.status}:${item.heardWord || ''}`);
          merged.set(key, item);
        });
        return [...merged.values()].slice(-400);
      });
      // Tarteel auto-reveal: unmask words verified by the AI
      setRevealedHafalanWords((prev) => {
        const next = { ...prev };
        wordDiagnostics.forEach((diag: any) => {
          if (diag.status === 'matched' && typeof diag.ayah === 'number' && typeof diag.ayahWordIndex === 'number') {
            const set = new Set(next[diag.ayah] || []);
            set.add(diag.ayahWordIndex);
            next[diag.ayah] = set;
          }
        });
        return next;
      });
    }
    setTilawahCoachFeedback({
      state: payload.state || 'observed',
      storageReady: Boolean(payload.storageReady),
      asrStatus: payload.asr?.status || 'unavailable',
      asrConfidence: typeof payload.asr?.asrConfidence === 'number' ? payload.asr.asrConfidence : null,
      asrQuality: payload.asr?.asrQuality && typeof payload.asr.asrQuality === 'object' ? payload.asr.asrQuality : null,
      transcript: payload.chunk?.transcript || '',
      matchedAyah,
      matchedWordIndex: committedWordIndexes.length > 0 ? Math.max(...committedWordIndexes) : null,
      positionCommitted,
      confidence: positionCommitted ? Number(payload.alignment?.confidence || 0) : 0,
      eventType: positionCommitted ? payload.alignment?.eventType || 'low_confidence' : 'low_confidence',
      matchedWords: positionCommitted ? payload.alignment?.matchedWords || [] : [],
      unmatchedWords: positionCommitted ? payload.alignment?.unmatchedWords || [] : [],
      wordDiagnostics,
      wordTimestamps,
      tajwidScore: payload.alignment?.tajwidScore ?? null,
      makhrajScore: payload.alignment?.makhrajScore ?? null,
      scoringStatus: payload.alignment?.scoringStatus || 'not_scored',
      calibratedConfidence: positionCommitted ? Number(payload.alignment?.calibratedConfidence ?? payload.alignment?.confidence ?? 0) : 0,
      confidenceThreshold: Number(payload.alignment?.confidenceThreshold ?? 0.45),
      mode: payload.alignment?.mode === 'search' ? 'search' : 'tracking',
      practiceMode: hafalanCoachMode,
      segmentScore: Number(payload.alignment?.segmentScore || 0),
      skippedAyahCount: positionCommitted ? Number(payload.alignment?.skippedAyahCount || 0) : 0,
      audioQuality: payload.audioQuality && typeof payload.audioQuality === 'object' ? {
        signalLevel: Number(payload.audioQuality.signalLevel || 0),
        silenceRatio: Number(payload.audioQuality.silenceRatio || 0),
        clippingRatio: Number(payload.audioQuality.clippingRatio || 0),
        sampleCount: Number(payload.audioQuality.sampleCount || 0),
      } : null,
    });
    setTilawahCoachStatus('observed');
  };

  const handleStartRecording = async (forceSim: boolean = false) => {
    if (!recorderRef.current) return;
    // Keep the decision stable for this recording. The checkbox is disabled
    // while recording, but the ref also protects the async stop path.
    coachSaveRecordingRef.current = isPro && saveCoachRecording;
    setMicErrorMessage(null);
    setCoachWordDiagnostics([]);
    setRevealedHafalanWords({});
    setPeekedWordIndices(new Set());

    // Stop any active assistance, saved audio, or qari playback and halt global audio
    if (savedAudioRef.current) {
      GlobalAudioManager.unregisterRawAudio(savedAudioRef.current);
      savedAudioRef.current.pause();
      setIsPlayingSavedAudio(false);
    }
    if (audioAssistRef.current) {
      audioAssistRef.current.onended = null;
      audioAssistRef.current.onerror = null;
      GlobalAudioManager.unregisterRawAudio(audioAssistRef.current);
      try {
        audioAssistRef.current.pause();
        audioAssistRef.current.currentTime = 0;
      } catch (e) {}
      audioAssistRef.current = null;
    }
    GlobalAudioManager.stopAll();
    setPreviewBlobUrl(null);
    setRecordingDuration(0);
    setIsSavedToDb(false);
    setSaveToast(null);
    setTilawahCoachFeedback(null);
    setTilawahCoachSummary(null);
    setTilawahCoachStatus(null);
    setTilawahCoachError(null);
    setCoachFollowedAyah(null);
    setCoachCandidateAyah(null);
    tilawahRealtimeRef.current?.close();
    tilawahRealtimeRef.current = null;
    tilawahSessionTokenRef.current = null;
    tilawahLiveQueueRef.current = Promise.resolve();
    tilawahLivePendingRef.current.clear();
    tilawahLiveSucceededRef.current = 0;

    let sessionToken: string | null = null;
    try {
      try {
        sessionToken = await getToken();
      } catch {
        // Authentication is optional for the local recording experience.
      }
      if (TILAWAH_COACH_ENABLED && isPro && !forceSim && !sessionToken) {
        const message = 'Akun PRO perlu login Clerk aktif agar Setoran Hafalan dapat dianalisis Tilawah Coach server.';
        setTilawahCoachError(message);
        setMicErrorMessage(message);
        return;
      }
      // Create a server session for authenticated PRO audio. This is an
      // observation session and intentionally does not depend on the official
      // Ustadz AI scoring release gate.
      if (TILAWAH_COACH_ENABLED && isPro && sessionToken && !forceSim && !tilawahSessionRef.current) {
        // Search and detection need a real search area. Follow along also scopes to the end of the surah
        // so the student can recite continuously across verses without being cut off.
        const searchWholeSurah = hafalanCoachMode === 'search' || hafalanCoachMode === 'detection';
        const isFollowAlong = hafalanCoachMode === 'follow_along';
        const startAyah = searchWholeSurah ? 1 : (currentAyah?.ayahNumber || 1);
        const endAyah = (searchWholeSurah || isFollowAlong) ? surahMeta.ayahCount : (currentAyah?.ayahNumber || 1);
        const response = await fetch('/api/tilawah/sessions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${sessionToken}` },
          body: JSON.stringify({
            childId,
            module: 'hafalan',
            surahNumber: selectedSurahNumber,
            startAyah,
            endAyah,
            source: 'browser_recorder',
            metadata: {
              recitationMode: hafalanCoachMode,
              coachMode: hafalanCoachMode,
              targetAyah: currentAyah?.ayahNumber,
              searchScope: searchWholeSurah ? 'surah' : 'ayah',
              recallMode: ayahDisplayMode,
              saveAudioForFamily: coachSaveRecordingRef.current,
              transport: 'binary_websocket_with_http_fallback',
            },
          }),
        });
        if (response.ok) {
          const payload = await response.json();
          tilawahSessionRef.current = payload.session?.id || null;
          tilawahSessionTokenRef.current = sessionToken;
          if (!tilawahSessionRef.current) {
            throw new Error('Sesi Tilawah Coach tidak memiliki ID yang valid.');
          }
          setTilawahCoachStatus('recording');

          const realtimeClient = new TilawahRealtimeClient(tilawahSessionRef.current, sessionToken, (event: TilawahRealtimeEvent) => {
            if (event.type === 'word_update') {
              applyHafalanCoachPayload({
                state: 'observed',
                storageReady: true,
                chunk: event.chunk,
                asr: event.asr,
                alignment: event.alignment,
                audioWindow: event.audioWindow,
              });
              setTilawahCoachStatus('recording');
            } else if (event.type === 'processing_lag') {
              setTilawahCoachStatus('processing_lag');
            } else if (event.type === 'position_recovered') {
              setTilawahCoachStatus('position_recovered');
            } else if (event.type === 'session_state' && event.state === 'reconnecting') {
              setTilawahCoachStatus('reconnecting');
            } else if (event.type === 'session_state' && event.state === 'connected') {
              setTilawahCoachStatus('recording');
              setTilawahCoachError(null);
            } else if (event.type === 'session_state' && (event.state === 'failed' || event.state === 'auth_failed')) {
              setTilawahCoachError(String(event.message || 'Koneksi langsung terputus; audio akan dikirim lewat jalur cadangan.'));
            }
          });
          tilawahRealtimeRef.current = realtimeClient;
          if (!(await realtimeClient.connect())) {
            realtimeClient.close();
            tilawahRealtimeRef.current = null;
            setTilawahCoachStatus('http_fallback');
          }
        } else {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.error || 'Sesi Tilawah Coach tidak dapat dibuat. Silakan login ulang.');
        }
      }

      // Do not upload MediaRecorder's 2-second WebM fragments here. A later
      // fragment may not contain a standalone container header. The complete
      // blob is uploaded once after stop, which makes server decoding and
      // idempotent retry reliable.
      recorderRef.current.onChunk = undefined;
      recorderRef.current.onPcmChunk = undefined;
      if (tilawahSessionRef.current && sessionToken) {
        const liveSessionId = tilawahSessionRef.current;
        const liveSessionToken = sessionToken;
        recorderRef.current.onPcmChunk = (chunk, chunkIndex, timing) => {
          const promise = tilawahLiveQueueRef.current.then(async () => {
            const serverChunkIndex = chunkIndex + 1;
            const idempotencyKey = `${liveSessionId}:${serverChunkIndex}:${chunk.size}:${timing.startMs}:${timing.endMs}`;
            const activeLiveAyah = ayahsRef.current[currentAyahIndexRef.current] || currentAyah;
            const metadata = {
              module: 'hafalan',
              surahNumber: selectedSurahNumber,
              ayahNumber: activeLiveAyah?.ayahNumber,
              pageNumber: activeLiveAyah?.page,
              chunkStartMs: timing.startMs,
              chunkEndMs: timing.endMs,
              audioQuality: timing.audioQuality,
              liveMarker: true,
              coachMode: hafalanCoachMode,
              recallMode: ayahDisplayMode,
            };
            const realtimeClient = tilawahRealtimeRef.current;
            if (realtimeClient && !realtimeClient.isClosed()) {
              try {
                await realtimeClient.sendWindow({
                  sequence: serverChunkIndex,
                  idempotencyKey,
                  mimeType: 'audio/wav',
                  byteSize: chunk.size,
                  audio: await chunk.arrayBuffer(),
                  metadata,
                });
                tilawahLiveSucceededRef.current += 1;
                return;
              } catch {
                setTilawahCoachStatus('http_fallback');
              }
            }

            const audioDataUrl = await blobToDataUrl(chunk);
            const { payload } = await postTilawahChunk(
              `/api/tilawah/sessions/${encodeURIComponent(liveSessionId)}/chunks`,
              liveSessionToken,
              idempotencyKey,
              { chunkIndex: serverChunkIndex, idempotencyKey, mimeType: 'audio/wav', byteSize: chunk.size, audioDataUrl, metadata },
            );
            realtimeClient?.acknowledgeExternally(serverChunkIndex);
            tilawahLiveSucceededRef.current += 1;
            applyHafalanCoachPayload(payload);
          }).catch((error) => {
            setTilawahCoachError(error instanceof Error ? error.message : 'Marker live belum berhasil dikirim ke server.');
            setTilawahCoachStatus('failed');
            throw error;
          });
          tilawahLiveQueueRef.current = promise.catch(() => undefined);
          tilawahLivePendingRef.current.add(promise);
          void promise.finally(() => tilawahLivePendingRef.current.delete(promise));
          return promise;
        };
      }

      const started = await recorderRef.current.startRecording(forceSim);
      if (started) {
        recordingStartTimeRef.current = Date.now();
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          setRecordingDuration(Math.max(0, Math.floor((Date.now() - recordingStartTimeRef.current) / 1000)));
        }, 1000);
      } else {
        if (recorderRef.current.errorMessage) {
          setMicErrorMessage(recorderRef.current.errorMessage);
        }
        const abandonedSessionId = tilawahSessionRef.current;
        tilawahRealtimeRef.current?.close();
        tilawahRealtimeRef.current = null;
        tilawahSessionRef.current = null;
        tilawahSessionTokenRef.current = null;
        if (abandonedSessionId && sessionToken) {
          void fetch(`/api/tilawah/sessions/${encodeURIComponent(abandonedSessionId)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: `Bearer ${sessionToken}` },
            body: JSON.stringify({ action: 'cancel' }),
          }).catch(() => {});
        }
      }
    } catch (err: any) {
      console.error('Failed to start recording:', err);
      setMicErrorMessage(err?.message || 'Gagal memulai perekaman audio.');
      const abandonedSessionId = tilawahSessionRef.current;
      tilawahRealtimeRef.current?.close();
      tilawahRealtimeRef.current = null;
      tilawahSessionRef.current = null;
      tilawahSessionTokenRef.current = null;
      if (abandonedSessionId && sessionToken) {
        void fetch(`/api/tilawah/sessions/${encodeURIComponent(abandonedSessionId)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${sessionToken}` },
          body: JSON.stringify({ action: 'cancel' }),
        }).catch(() => {});
      }
    }
  };

  const handleStopRecording = async () => {
    if (!recorderRef.current) return;
    if (timerRef.current) clearInterval(timerRef.current);
    recordingStartTimeRef.current = 0;
    const coachSessionId = tilawahSessionRef.current;
    const coachSessionToken = tilawahSessionTokenRef.current;

    try {
      const res = await recorderRef.current.stopRecording();
      setPreviewBlobUrl(res.blobUrl);

      // 1. Local child scoring heuristic with real acoustic & transcript validation
      const assistance = assistanceUsedMap.get(currentAyah.ayahNumber) || [];
      const score = USTADZ_AI_SCORING_ENABLED ? analyzeAyahRecitation(res.durationSeconds, currentAyah, assistance, {
        peakVolume: res.peakVolume,
        avgVolume: res.avgVolume,
        spokenTranscript: res.spokenTranscript,
        isSimulated: res.isSimulated,
      }) : {
        overallScore: 0, timingScore: 0, wordCoverageScore: 0, fluencyScore: 0,
        missingWords: [], extraWords: [], durationSeconds: res.durationSeconds,
        referenceDurationSeconds: 0, needsReview: true,
        scoreStatus: 'not_scored' as const, scoreLabel: 'Menunggu review guru',
      };

      const recId = `rec-${Date.now()}-${currentAyah.ayahNumber}`;
      // Free practice keeps its established three-day local replay. For PRO
      // Coach, audio is ephemeral by default: it is analysed live and then
      // deleted unless the learner/parent explicitly opted into a replay.
      const keepRecording = !isPro || coachSaveRecordingRef.current;
      let storedAudioUrl = res.blobUrl;
      let storedAudioDataUrl: string | undefined;

      if (keepRecording) {
        const { objectUrl, dataUrl } = await AudioDatabaseService.saveAudioBlob(recId, res.blob);
        storedAudioUrl = objectUrl || res.blobUrl;
        storedAudioDataUrl = dataUrl;
        const recordedItem: RecordedAyahItem = {
          ayahNumber: currentAyah.ayahNumber,
          audioBlobUrl: storedAudioUrl,
          durationSeconds: res.durationSeconds,
          scoreResult: score,
        };
        setRecordedAyahs((prev) => {
          const next = new Map(prev);
          next.set(currentAyah.ayahNumber, recordedItem);
          return next;
        });
        StorageService.saveRecording({
          id: recId,
          sessionId: coachSessionId || undefined,
          childId,
          surahNumber: selectedSurahNumber,
          surahName: surahMeta.nameLatin,
          ayahNumber: currentAyah.ayahNumber,
          audioBlobUrl: storedAudioUrl,
          audioDataUrl: storedAudioDataUrl,
          durationSeconds: res.durationSeconds,
          referenceDurationSeconds: score.referenceDurationSeconds,
          score: score.overallScore,
          timingScore: score.timingScore,
          wordCoverageScore: score.wordCoverageScore,
          fluencyScore: score.fluencyScore,
          missingWords: score.missingWords,
          extraWords: score.extraWords,
          scoreStatus: score.scoreStatus,
          assistanceUsed: assistance as any,
          createdAt: new Date().toISOString(),
          needsReview: score.needsReview,
          studentNote: studentNote.trim() || undefined,
          evaluation: {
            status: 'pending',
            evaluatorRole: 'parent',
            evaluatorName: 'Orang Tua / Guru',
            notes: '',
            evaluatedAt: '',
          },
        });
      }

      // Only explicitly retained PRO recordings enter the durable outbox.
      // An ephemeral Coach analysis must never later reappear in server
      // history merely because connectivity returns.
      if (isPro && keepRecording) {
        await RecordingSyncOutbox.enqueue({
          recordingId: recId,
          childId,
          sessionId: coachSessionId,
          module: 'hafalan',
          surahNumber: selectedSurahNumber,
          ayahNumber: currentAyah.ayahNumber,
          mimeType: res.blob.type || 'audio/webm',
          byteSize: res.blob.size,
          durationSeconds: res.durationSeconds,
          score: score.overallScore,
        });
      }

      // Observed alignment must not enter the local ayah-score/mastery cache.
      // Keep it on the recording/session as evidence only; official progress
      // is written by a verified teacher review or another approved source.

      setIsSavedToDb(keepRecording);
      setSaveToast(keepRecording
        ? `Rekaman Ayat ${currentAyah.ayahNumber} disimpan untuk diputar ulang maksimal 3 hari.`
        : 'Audio sedang dipakai sementara untuk Coach. Hasil latihan tetap tampil, tetapi rekamannya tidak masuk histori.');
      if (keepRecording) setRefreshVersion((prev) => prev + 1);

      let authToken: string | null = null;
      try {
        authToken = await getToken();
      } catch {
        authToken = coachSessionToken;
      }
      authToken = authToken || coachSessionToken;

      // Upload the complete, decodeable recording to Tilawah Coach. The
      // server returns observed alignment and word timestamps; this is not an
      // official score and remains outside reward/mastery until human review.
      let coachUploadSucceeded = false;
      const realtimeClient = tilawahRealtimeRef.current;
      if (realtimeClient) await realtimeClient.flush();
      realtimeClient?.close();
      tilawahRealtimeRef.current = null;
      await Promise.allSettled(Array.from(tilawahLivePendingRef.current));
      if (TILAWAH_COACH_ENABLED && isPro && coachSessionId && authToken && !res.isSimulated) {
        if (tilawahLiveSucceededRef.current > 0) {
          // The standalone PCM windows are the server-live analysis stream.
          // The complete recording is still preserved by recordings/register.
          coachUploadSucceeded = true;
        } else {
          try {
            const audioDataUrl = storedAudioDataUrl || await blobToDataUrl(res.blob);
            const durationMs = Math.round(res.durationSeconds * 1000);
            const idempotencyKey = `${coachSessionId}:0:${res.blob.size}:0:${durationMs}`;
            const coachResponse = await fetch(`/api/tilawah/sessions/${encodeURIComponent(coachSessionId)}/chunks`, {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                Authorization: `Bearer ${authToken}`,
                'Idempotency-Key': idempotencyKey,
              },
              body: JSON.stringify({
                chunkIndex: 0,
                idempotencyKey,
                mimeType: res.blob.type || 'audio/webm',
                byteSize: res.blob.size,
                audioDataUrl,
                metadata: {
                  module: 'hafalan',
                  surahNumber: selectedSurahNumber,
                  ayahNumber: currentAyah.ayahNumber,
                  pageNumber: currentAyah.page,
                  chunkStartMs: 0,
                  chunkEndMs: durationMs,
                  audioQuality: res.audioQuality,
                  recordingId: recId,
                  liveMarker: false,
                  coachMode: hafalanCoachMode,
                  uploadAttempt: 1,
                },
              }),
            });
            const coachPayload = await coachResponse.json().catch(() => ({}));
            if (!coachResponse.ok) throw new Error(coachPayload.error || `Analisis Coach gagal (HTTP ${coachResponse.status}).`);
            applyHafalanCoachPayload(coachPayload);
            coachUploadSucceeded = true;
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Audio belum berhasil dianalisis Coach.';
            setTilawahCoachError(message);
            setTilawahCoachStatus('failed');
          }
        }
      }

      if (isPro && keepRecording && authToken) {
        const syncResult = await RecordingSyncOutbox.flush(async () => authToken, true).catch(() => ({ uploaded: 0, pending: 1, expired: 0 }));
        setSaveToast(syncResult.pending > 0
          ? 'Rekaman aman di perangkat dan akan dikirim otomatis saat koneksi pulih.'
          : 'Rekaman tersimpan di perangkat dan sudah tersinkron ke server.');
      } else if (keepRecording) {
        setSaveToast(isPro
          ? 'Rekaman aman di perangkat. Masuk kembali untuk melanjutkan sinkronisasi server.'
          : 'Rekaman latihan tersimpan di perangkat maksimal 3 hari. Coach server tersedia di PRO.');
      }

      const sessionId = coachSessionId;
      tilawahSessionRef.current = null;
      tilawahSessionTokenRef.current = null;
      if (sessionId) {
        if (authToken && coachUploadSucceeded) {
          try {
            await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
              method: 'POST',
              headers: { 'content-type': 'application/json', Authorization: `Bearer ${authToken}` },
              body: JSON.stringify({ action: 'complete' }),
            });
            const assistance = assistanceUsedMap.get(currentAyah.ayahNumber) || [];
            const finalizeResponse = await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
              method: 'POST',
              headers: { 'content-type': 'application/json', Authorization: `Bearer ${authToken}` },
              body: JSON.stringify({
                action: 'finalize',
                coachPractice: {
                  mode: hafalanCoachMode,
                  recallMode: ayahDisplayMode === 'lengkap' ? 'visible' : ayahDisplayMode === 'tertutup' ? '0%' : ayahDisplayMode === 'menghilang' ? 'hide_on_recite' : ayahDisplayMode === 'awalan' ? '20%' : '30%',
                  revealCount: assistance.length,
                  revealedWords: [],
                },
              }),
            });
            const finalized = await finalizeResponse.json().catch(() => ({}));
            if (!finalizeResponse.ok) throw new Error(finalized.error || 'Hasil pengamatan sesi belum berhasil disiapkan.');
            setTilawahCoachStatus(finalized.session?.review_status || 'observed');
            const summary = finalized.summary || {};
            const machineReview = finalized.session?.metadata?.machineReview || {};
            const ayahFindings = Array.isArray(machineReview.ayahFindings) ? machineReview.ayahFindings : [];
            const nextPractice = machineReview.nextPractice || {};
            setTilawahCoachSummary({
              chunkCount: Number(summary.chunk_count || 0),
              asrChunkCount: Number(summary.asr_chunk_count || 0),
              alignedChunkCount: Number(summary.aligned_chunk_count || 0),
              sequenceAlertCount: Number(summary.sequence_alert_count || 0),
              lowConfidenceCount: Number(summary.low_confidence_count || 0),
              averageConfidence: Number(summary.average_confidence || 0),
              ayahFindings: ayahFindings.filter((item: any) => Number.isInteger(Number(item?.ayah))).slice(0, 300).map((item: any) => ({ ayah: Number(item.ayah), matched: Number(item.matched || 0), missing: Number(item.missing || 0), extra: Number(item.extra || 0), repeated: Number(item.repeated || 0), substitution: Number(item.substitution || 0), alerts: Array.isArray(item.alerts) ? item.alerts.map(String).slice(0, 5) : [] })),
              nextPracticeAyahs: Array.isArray(nextPractice.ayahs) ? nextPractice.ayahs.map(Number).filter(Number.isInteger).slice(0, 5) : [],
              nextPracticeReason: typeof nextPractice.reason === 'string' ? nextPractice.reason : '',
            });
          } catch (error) {
            setTilawahCoachError(error instanceof Error ? error.message : 'Hasil pengamatan Coach belum berhasil disiapkan.');
            setTilawahCoachStatus('observed');
          }
        } else if (authToken && !coachUploadSucceeded) {
          setTilawahCoachStatus('failed');
        }
      }

      // The server needs the live windows only until analysis/finalisation is
      // finished. Remove R2 objects and chunk rows for an unsaved session,
      // while retaining the non-audio observation needed by the current UI
      // and optional adaptive practice plan.
      if (sessionId && isPro && !keepRecording && authToken) {
        try {
          const discardResponse = await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: `Bearer ${authToken}` },
            body: JSON.stringify({ action: 'discard_audio' }),
          });
          if (!discardResponse.ok) {
            const payload = await discardResponse.json().catch(() => ({}));
            throw new Error(payload.error || 'Audio sementara belum dapat dihapus.');
          }
          setSaveToast('Hasil Coach siap. Audio latihan tidak disimpan dan sudah dihapus dari server.');
        } catch (error) {
          // Do not hide a retention failure: the scheduled cleanup still
          // applies, but the learner deserves a clear retryable message.
          setTilawahCoachError(error instanceof Error ? error.message : 'Audio sementara belum dapat dihapus dari server.');
        }
      }
      coachSaveRecordingRef.current = false;
      setSaveCoachRecording(false);

      // 3. Trigger the official AI path only when its release gate is open.
      if (USTADZ_AI_SCORING_ENABLED) {
        void evaluateRecitationWithAi(
          res.blob,
          res.durationSeconds,
          currentAyah,
          recId,
          {
            peak: res.peakVolume,
            avg: res.avgVolume,
          },
          res.spokenTranscript,
          res.isSimulated
        );
      }

      // Record activity in Companion service
      CompanionService.recordActivity(childId, 'hafalan', 35, 5);
      setCompanionPulseTrigger((prev) => prev + 1);
    } catch (err) {
      console.error('Error stopping recording:', err);
      tilawahRealtimeRef.current?.close();
      tilawahRealtimeRef.current = null;
      setTilawahCoachError(err instanceof Error ? err.message : 'Rekaman tersimpan lokal, tetapi hasil Coach belum selesai diproses.');
    }
  };

  const handleDeleteExistingRecording = (rec: AyahRecording) => {
    setDeleteConfirmRec(rec);
  };

  const executeDeleteRecording = async () => {
    if (!deleteConfirmRec) return;
    if (savedAudioRef.current) {
      savedAudioRef.current.pause();
      savedAudioRef.current = null;
    }
    setIsPlayingSavedAudio(false);

    // Hapus juga observasi Coach di server bila rekaman ini terhubung ke
    // sesi latihan keluarga. Rekaman lokal dan histori server harus konsisten.
    if (isPro && deleteConfirmRec.sessionId) {
      try {
        const token = await getToken();
        if (!token) throw new Error('Sesi login berakhir. Masuk kembali untuk menghapus histori Coach.');
        const response = await fetch(`/api/parent/children/${encodeURIComponent(childId)}/tilawah-sessions/${encodeURIComponent(deleteConfirmRec.sessionId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Histori Coach belum dapat dihapus.');
      } catch (error) {
        setSaveToast(error instanceof Error ? error.message : 'Histori Coach belum dapat dihapus.');
        setTimeout(() => setSaveToast(null), 4000);
        return;
      }
    }

    // 1. Delete from StorageService & IndexedDB
    StorageService.deleteRecording(childId, deleteConfirmRec.id);
    StorageService.deleteRecordingByAyah(childId, selectedSurahNumber, deleteConfirmRec.ayahNumber);
    AudioDatabaseService.deleteAudio(deleteConfirmRec.id).catch(() => {});

    // 2. Remove immediately from local state
    setRecordedAyahs((prev) => {
      const next = new Map(prev);
      next.delete(deleteConfirmRec.ayahNumber);
      return next;
    });
    setPreviewBlobUrl(null);
    setLatestAiCorrection(null);
    setIsSavedToDb(false);
    if (currentAyah && deleteConfirmRec.ayahNumber === currentAyah.ayahNumber) {
      setTilawahCoachFeedback(null);
      setTilawahCoachSummary(null);
      setTilawahCoachStatus(null);
      setTilawahCoachError(null);
      setStudentNote('');
    }

    // 3. Bump refresh version
    setRefreshVersion((prev) => prev + 1);
    setSaveToast(`Rekaman Ayat ${deleteConfirmRec.ayahNumber} berhasil dihapus.`);
    setDeleteConfirmRec(null);
    setTimeout(() => setSaveToast(null), 3000);
  };

  const handleCancelRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    const sessionId = tilawahSessionRef.current;
    const sessionToken = tilawahSessionTokenRef.current;
    tilawahRealtimeRef.current?.close();
    tilawahRealtimeRef.current = null;
    tilawahSessionRef.current = null;
    tilawahSessionTokenRef.current = null;
    if (sessionId && sessionToken) {
      void fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${sessionToken}` },
        body: JSON.stringify({ action: 'cancel' }),
      }).catch(() => {});
    }
    tilawahLivePendingRef.current.clear();
    tilawahLiveSucceededRef.current = 0;
    recorderRef.current?.cancelRecording();
    recordingStartTimeRef.current = 0;
    setPreviewBlobUrl(null);
    setRecordingDuration(0);
    setIsSavedToDb(false);
  };

  const handlePlaySavedAudio = async (recording: AyahRecording) => {
    if (recordingState === 'RECORDING') return;

    if (savedAudioRef.current) {
      GlobalAudioManager.unregisterRawAudio(savedAudioRef.current);
      savedAudioRef.current.pause();
    }
    if (isPlayingSavedAudio) {
      setIsPlayingSavedAudio(false);
      return;
    }

    const audioUrl = await AudioDatabaseService.getAudioUrl(
      recording.id,
      recording.audioDataUrl || recording.audioBlobUrl
    );
    if (!audioUrl) return;

    const audio = new Audio(audioUrl);
    savedAudioRef.current = audio;
    GlobalAudioManager.registerRawAudio(audio);
    GlobalAudioManager.notifyPlayStarted(audio);
    setIsPlayingSavedAudio(true);
    audio.play().catch(() => {});
    audio.onended = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setIsPlayingSavedAudio(false);
    };
    audio.onerror = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setIsPlayingSavedAudio(false);
    };
  };

  const handleUpdateStudentNote = (newNote: string) => {
    setStudentNote(newNote);
    if (!currentAyah) return;
    const existing = StorageService.getRecordingByAyah(childId, selectedSurahNumber, currentAyah.ayahNumber);
    if (existing) {
      existing.studentNote = newNote.trim();
      StorageService.saveRecording(existing);
      setSaveToast('Catatan santri berhasil disimpan ke database!');
      setTimeout(() => setSaveToast(null), 3000);
    }
  };

  // Assistance handlers
  const handlePlayAyah = () => {
    if (recordingState === 'RECORDING') return;
    addAssistance('play_ayah');
    if (audioAssistRef.current) {
      GlobalAudioManager.unregisterRawAudio(audioAssistRef.current);
      audioAssistRef.current.pause();
    }
    const audioUrl = getAyahAudioUrl('alafasy', selectedSurahNumber, currentAyah.ayahNumber);
    const audio = new Audio(audioUrl);
    audioAssistRef.current = audio;
    GlobalAudioManager.registerRawAudio(audio);
    GlobalAudioManager.notifyPlayStarted(audio);
    audio.play().catch(() => {});
    audio.onended = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
    };
  };

  const handlePlayAwalan = () => {
    if (recordingState === 'RECORDING') return;
    addAssistance('play_awalan');
    if (audioAssistRef.current) {
      GlobalAudioManager.unregisterRawAudio(audioAssistRef.current);
      audioAssistRef.current.pause();
    }
    const audioUrl = getAyahAudioUrl('alafasy', selectedSurahNumber, currentAyah.ayahNumber);
    const audio = new Audio(audioUrl);
    audioAssistRef.current = audio;
    GlobalAudioManager.registerRawAudio(audio);
    GlobalAudioManager.notifyPlayStarted(audio);
    audio.play().catch(() => {});
    setTimeout(() => {
      audio.pause();
      GlobalAudioManager.unregisterRawAudio(audio);
    }, 1800);
  };

  const handleNextAyah = () => {
    setPreviewBlobUrl(null);
    setTemporaryPeek(false);

    if (currentAyahIndex < ayahs.length - 1) {
      setCurrentAyahIndex((prev) => prev + 1);
    } else {
      handleCompleteSetoran();
    }
  };

  const handlePrevAyah = () => {
    if (currentAyahIndex > 0) {
      setPreviewBlobUrl(null);
      setTemporaryPeek(false);
      setCurrentAyahIndex((prev) => prev - 1);
    }
  };

  const handleCompleteSetoran = () => {
    // Completing a recording session is not an official pass. XP/stars are
    // awarded only after a verified teacher/parent review or server event.
    setShowResultModal(true);
  };

  // Filtered surahs for the Surah Picker modal
  const filteredSurahs = useMemo(() => filterSurahs(SURAHS_METADATA, surahSearchQuery, surahPickerTab), [surahPickerTab, surahSearchQuery]);

  const recordedCount = recordedAyahs.size;
  const totalCount = ayahs.length;

  const hafalanCoachWordCounts = useMemo(
    () => countRecitationCoachWords(coachWordDiagnostics.length > 0 ? coachWordDiagnostics : tilawahCoachFeedback?.wordDiagnostics),
    [coachWordDiagnostics, tilawahCoachFeedback?.wordDiagnostics],
  );
  const hafalanCoachAyahSummaries = useMemo(
    () => summarizeRecitationCoachAyahs(coachWordDiagnostics.length > 0 ? coachWordDiagnostics : tilawahCoachFeedback?.wordDiagnostics),
    [coachWordDiagnostics, tilawahCoachFeedback?.wordDiagnostics],
  );

  const currentAyahWordStatuses = useMemo(() => {
    if (!currentAyah?.words || !coachWordDiagnostics.length) return undefined;
    const diags = coachWordDiagnostics.filter((d) => d.ayah === currentAyah.ayahNumber);
    if (diags.length === 0) return undefined;
    return currentAyah.words.map((_, idx) => diags.find((d) => d.ayahWordIndex === idx)?.status);
  }, [currentAyah?.ayahNumber, currentAyah?.words, coachWordDiagnostics]);

  const previewActiveWordIndex = useMemo(() => {
    if (!isPreviewPlaying || !tilawahCoachFeedback?.wordTimestamps?.length || !currentAyah?.words) return null;
    const item = tilawahCoachFeedback.wordTimestamps.find(
      (w) => previewPlaybackTime >= w.start && previewPlaybackTime <= w.end
    );
    if (!item) return null;
    return currentAyah.words.findIndex(
      (w) => normalizeArabicCoachWord(w.arabic) === normalizeArabicCoachWord(item.word)
    );
  }, [isPreviewPlaying, tilawahCoachFeedback?.wordTimestamps, previewPlaybackTime, currentAyah?.words]);

  const currentAyahHiddenIndices = useMemo(() => {
    if (!currentAyah?.words || currentAyah.words.length === 0) return new Set<number>();
    if (temporaryPeek || ayahDisplayMode === 'lengkap') return new Set<number>();
    const total = currentAyah.words.length;
    const revealed = revealedHafalanWords[currentAyah.ayahNumber] || new Set<number>();
    const hidden = new Set<number>();

    if (ayahDisplayMode === 'tertutup') {
      for (let i = 0; i < total; i++) {
        if (!revealed.has(i)) hidden.add(i);
      }
    } else if (ayahDisplayMode === 'menghilang') {
      for (let i = 0; i < total; i++) {
        if (revealed.has(i) && !peekedWordIndices.has(i)) hidden.add(i);
      }
    } else if (ayahDisplayMode === 'awalan') {
      const visibleCount = Math.max(1, Math.ceil(total * 0.2));
      for (let i = visibleCount; i < total; i++) {
        if (!revealed.has(i)) hidden.add(i);
      }
    } else if (ayahDisplayMode === 'sebagian') {
      const startVisible = total > 4 ? 2 : 1;
      const endVisible = 1;
      for (let i = startVisible; i < total - endVisible; i++) {
        if (!revealed.has(i)) hidden.add(i);
      }
    }
    return hidden;
  }, [currentAyah, ayahDisplayMode, temporaryPeek, revealedHafalanWords, peekedWordIndices]);

  const handleWordPeek = (wordIdx: number) => {
    addAssistance('kata');
    if (!currentAyah?.ayahNumber) return;
    if (ayahDisplayMode === 'menghilang') {
      setPeekedWordIndices((prev) => {
        const next = new Set(prev);
        if (next.has(wordIdx)) next.delete(wordIdx);
        else next.add(wordIdx);
        return next;
      });
      return;
    }
    setRevealedHafalanWords((prev) => {
      const next = { ...prev };
      const set = new Set(next[currentAyah.ayahNumber] || []);
      set.add(wordIdx);
      next[currentAyah.ayahNumber] = set;
      return next;
    });
  };
  const hafalanCoachGuidance = useMemo(() => tilawahCoachFeedback
    ? getRecitationCoachGuidance({
      eventType: tilawahCoachFeedback.eventType,
      positionCommitted: tilawahCoachFeedback.positionCommitted,
      matchedAyah: tilawahCoachFeedback.matchedAyah,
      matchedWordIndex: tilawahCoachFeedback.matchedWordIndex,
      matchedCount: hafalanCoachWordCounts.matched,
      missingCount: hafalanCoachWordCounts.missing,
      extraCount: hafalanCoachWordCounts.extra,
      repeatedCount: hafalanCoachWordCounts.repeated,
      substitutionCount: hafalanCoachWordCounts.substitution,
      skippedAyahCount: tilawahCoachFeedback.skippedAyahCount,
      transcriptWordCount: tilawahCoachFeedback.transcript.trim().split(/\s+/).filter(Boolean).length,
      mode: tilawahCoachFeedback.mode,
    })
    : null, [hafalanCoachWordCounts, tilawahCoachFeedback]);

  return (
    <div className="space-y-4 pb-[calc(7rem+env(safe-area-inset-bottom))] animate-in fade-in duration-200">
      {/* Top Header Card with Quick Surah Switcher */}
      <div className="bg-white border border-[#C9E1ED] rounded-3xl p-3.5 sm:p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => {
              if (recordingState !== 'RECORDING') onBack();
            }}
            disabled={recordingState === 'RECORDING'}
            className="w-10 h-10 rounded-2xl bg-[#EEF8FF] hover:bg-[#d8eefc] text-[#164C68] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
            title="Kembali ke Beranda Tahfiz"
          >
            <ChevronLeft size={20} />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-[#164C68] font-heading truncate">
                {surahMeta.nameLatin}
              </h2>
              <span className="font-quran text-lg text-[#08B9EF]">
                {surahMeta.nameArabic}
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-cyan-50 text-[#08B9EF] border border-cyan-200">
                Surat ke-{surahMeta.number}
              </span>
            </div>
            <p className="text-xs text-[#8C9BA7] font-semibold mt-0.5 truncate">
              Hafalan Mandiri • {surahMeta.translation} ({totalCount} ayat)
            </p>
          </div>
        </div>

        {/* Action Buttons: Choose Surah & View Parent Review History */}
        <div className="flex items-center justify-end gap-2 w-full sm:w-auto shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
          <button
            onClick={() => {
              if (recordingState !== 'RECORDING') setIsSurahPickerOpen(true);
            }}
            disabled={recordingState === 'RECORDING'}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 min-h-10 px-3.5 py-2 bg-[#08B9EF] hover:bg-[#07a6d7] active:scale-95 text-white rounded-2xl text-xs font-bold transition-all cursor-pointer shadow-xs disabled:cursor-not-allowed disabled:opacity-40"
            title="Pilih dan ganti surat Al-Qur'an"
          >
            <BookOpen size={15} />
            <span>Pilih Surat</span>
            <ChevronDown size={14} className="opacity-80" />
          </button>

          <button
            onClick={() => setShowHistoryModal(true)}
            disabled={recordingState === 'RECORDING'}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 min-h-10 px-3 py-2 bg-[#EEF8FF] hover:bg-[#d8eefc] border border-[#C9E1ED] text-[#164C68] rounded-2xl text-xs font-bold transition-all cursor-pointer shadow-2xs disabled:cursor-not-allowed disabled:opacity-40"
            title="Lihat riwayat rekaman dan catatan penilaian wali"
          >
            <History size={15} className="text-amber-500" />
            <span className="hidden sm:inline">Histori Wali</span>
            <span className="sm:hidden">Histori</span>
            <span className="font-black text-amber-600">({totalSavedCount})</span>
          </button>
        </div>
      </div>

      {/* Surah Stepper bar (Quick Jump to Prev/Next Surah) */}
      <div className="flex items-center justify-between px-2 text-xs font-bold text-[#8C9BA7]">
        <button
          disabled={selectedSurahNumber <= 1 || recordingState === 'RECORDING'}
          onClick={() => {
            if (selectedSurahNumber > 1) setSelectedSurahNumber((prev) => prev - 1);
          }}
          className="flex items-center gap-1 hover:text-[#08B9EF] disabled:opacity-30 disabled:hover:text-[#8C9BA7] cursor-pointer"
        >
          <ChevronLeft size={16} />
          <span>Surat Sebelumnya</span>
        </button>

        <span className="text-[#164C68]">
          Juz {surahMeta.juzNumber} • {surahMeta.revelationType}
        </span>

        <button
          disabled={selectedSurahNumber >= 114 || recordingState === 'RECORDING'}
          onClick={() => {
            if (selectedSurahNumber < 114) setSelectedSurahNumber((prev) => prev + 1);
          }}
          className="flex items-center gap-1 hover:text-[#08B9EF] disabled:opacity-30 disabled:hover:text-[#8C9BA7] cursor-pointer"
        >
          <span>Surat Berikutnya</span>
          <ChevronRight size={16} />
        </button>
      </div>

      {/* One-surah ayah tabs only belong to focused ayah practice. In search
          mode they duplicated the moving mushaf and suggested a false scope. */}
      {!isPositionSearchMode ? <div className="bg-white border border-[#C9E1ED] rounded-3xl p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold gap-2">
          <span className="text-[#8C9BA7] uppercase tracking-wider">AYAT DALAM SURAH INI</span>
          <div className="flex items-center gap-2">
            <span className="text-[#08B9EF]">
              {recordedCount}/{totalCount} ayat direkam
            </span>
            {recordedCount > 0 && (
              <button
                type="button"
                disabled={recordingState === 'RECORDING'}
                onClick={handleCompleteSetoran}
                className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[11px] font-bold cursor-pointer transition-colors shadow-2xs"
                title="Selesaikan dan lihat hasil setoran sekarang"
              >
                Lihat Hasil ({recordedCount})
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#8C9BA7] font-semibold pb-1">
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-slate-200 inline-block" /> Belum
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" /> Sekarang
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Sudah direkam
          </span>
        </div>

        <div
          role="tablist"
          aria-label={`Pilih ayat Surah ${surahMeta.nameLatin}`}
          className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 pt-1 no-scrollbar [-webkit-overflow-scrolling:touch]"
        >
          {ayahs.map((a, idx) => {
            const isRecorded = recordedAyahs.has(a.ayahNumber);
            const isCurrent = idx === currentAyahIndex;

            return (
              <button
                key={a.ayahNumber}
                id={`hafalan-ayah-tab-${a.ayahNumber}`}
                role="tab"
                aria-selected={isCurrent}
                onClick={() => {
                  if (recordingState === 'RECORDING') return;
                  setCurrentAyahIndex(idx);
                  setCoachFollowedAyah(null);
                  setCoachCandidateAyah(null);
                  setPreviewBlobUrl(null);
                }}
                className={`min-h-11 shrink-0 rounded-2xl px-4 font-black text-sm transition-all duration-150 flex items-center justify-center cursor-pointer ${
                  isCurrent
                    ? 'border-2 border-amber-400 bg-amber-50 text-amber-900 shadow-sm scale-105'
                    : isRecorded
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                }`}
              >
                Ayat {a.ayahNumber}
              </button>
            );
          })}
        </div>
      </div> : <div className="flex items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-sm">
        <div>
          <p className="font-black text-violet-950">Cari posisi di seluruh Surah {surahMeta.nameLatin}</p>
          <p className="mt-0.5 text-xs font-medium text-violet-800">{surahMeta.ayahCount} ayat akan dicocokkan dari bacaanmu. Tidak perlu memilih ayat dulu.</p>
        </div>
        <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-black text-violet-800">Mushaf aktif</span>
      </div>}

      {/* CORE FEATURE: CARD TAMPILAN AYAT HAFALAN (Default Awalan / Sebagian) */}
      {currentAyah && (
        <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-5 shadow-sm space-y-3.5">
          {/* Header & Display Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-amber-100 text-amber-900 border border-amber-300 rounded-full font-black text-xs">
                {isPositionSearchMode ? `Cari di ${surahMeta.nameLatin}` : `Ayat ${currentAyah.ayahNumber}`}
              </span>
              <span className="text-xs text-[#8C9BA7] font-semibold">
                {isPositionSearchMode ? 'Posisi akan dicari dari suara:' : 'Bantuan saat menghafal:'}
              </span>
            </div>

            {/* Mode Selector Chips */}
            {!isPositionSearchMode && <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => {
                  setAyahDisplayMode('awalan');
                  setTemporaryPeek(false);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                  ayahDisplayMode === 'awalan'
                    ? 'bg-[#08B9EF] text-white shadow-xs'
                    : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                }`}
                title="Tampilkan 20% kata awal ayat sebagai pengingat"
              >
                🌱 Awal Ayat (20%)
              </button>

              <button
                onClick={() => {
                  setAyahDisplayMode('sebagian');
                  setTemporaryPeek(false);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                  ayahDisplayMode === 'sebagian'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                }`}
                title="Lihat kata awal dan waqaf akhir ayat"
              >
                🌓 Sebagian
              </button>

              <button
                onClick={() => {
                  setAyahDisplayMode('tertutup');
                  setTemporaryPeek(false);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                  ayahDisplayMode === 'tertutup'
                    ? 'bg-slate-700 text-white shadow-xs'
                    : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                }`}
                title="Teks ditutup penuh, kata akan timbul otomatis seketika saat dilafalkan dengan benar (Reveal on Recite)"
              >
                🔒 Timbul
              </button>

              <button
                onClick={() => {
                  setAyahDisplayMode('menghilang');
                  setTemporaryPeek(false);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                  ayahDisplayMode === 'menghilang'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                }`}
                title="Teks terbuka, kata akan otomatis menghilang seketika saat dilafalkan dengan benar (Hide on Recite)"
              >
                👻 Menghilang
              </button>

              <button
                onClick={() => {
                  setAyahDisplayMode('lengkap');
                  setTemporaryPeek(false);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                  ayahDisplayMode === 'lengkap'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                }`}
                title="Lihat teks ayat lengkap tanpa penutupan kata"
              >
                📖 Lengkap
              </button>
            </div>}
          </div>

          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-black text-indigo-950">Cara latihan Coach</p>
                <p className="mt-0.5 text-[11px] text-indigo-800">Pilih cara yang sesuai sebelum merekam. Hasilnya membantu latihan, bukan nilai tajwid atau makhraj.</p>
              </div>
              {!isPro && <button type="button" onClick={onOpenPlanModal} className="min-h-9 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-black text-white hover:bg-amber-600">Buka Coach PRO</button>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Cara latihan hafalan">
              {([
                ['follow_along', 'Ikuti mushaf', 'Baca sambil melihat teks.'],
                ['search', 'Cari posisi', 'Mulai dari bagian yang kamu ingat.'],
                ['detection', 'Temukan ayat', 'Coach mencoba mengenali ayat awal.'],
                ['correction', 'Ulangi bagian', 'Fokus pada ayat yang ingin dicek lagi.'],
                ['test', 'Uji hafalan', 'Baca tanpa melihat teks.'],
              ] as const).map(([mode, label, description]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={hafalanCoachMode === mode}
                  disabled={recordingState === 'RECORDING'}
                  onClick={() => {
                    setHafalanCoachMode(mode);
                    setTemporaryPeek(false);
                    setCoachFollowedAyah(null);
                    setCoachCandidateAyah(null);
                    setAyahDisplayMode(mode === 'follow_along' ? 'lengkap' : mode === 'correction' ? 'awalan' : 'tertutup');
                  }}
                  title={description}
                  className={`min-h-10 rounded-xl px-3 py-2 text-xs font-black transition-colors disabled:opacity-50 ${hafalanCoachMode === mode ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-indigo-900 ring-1 ring-indigo-100 hover:bg-indigo-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] font-semibold text-indigo-900">
              {hafalanCoachMode === 'follow_along' ? 'Ikuti ayat yang sedang tampil; penanda kata membantu melihat posisi bacaan.' : hafalanCoachMode === 'search' ? `Mulai dari bagian mana pun di Surah ${surahMeta.nameLatin}. Semua ayat ditampilkan dan penanda akan bergerak saat posisi bacaan cukup yakin.` : hafalanCoachMode === 'detection' ? `Baca satu ayat utuh dari mana saja di Surah ${surahMeta.nameLatin}. Semua ayat ditampilkan; Coach menandai kandidat lebih dulu, lalu menguncinya setelah cukup yakin.` : hafalanCoachMode === 'correction' ? 'Ulangi pelan-pelan bagian yang ingin kamu dengarkan dan cek lagi.' : 'Teks ditutup agar kamu bisa mencoba dari ingatan.'}
            </p>
          </div>

          {/* Verses Content Rendering Based On Mode */}
          <div className="py-2 min-h-24 flex flex-col justify-center items-center text-center">
            {isPositionSearchMode && !temporaryPeek && (
              <div className="w-full max-w-3xl space-y-3 animate-in fade-in duration-150" aria-live="polite">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-200 bg-violet-50/70 px-3 py-2.5 text-left">
                  <div>
                    <p className="text-sm font-black text-violet-950">Mushaf mengikuti bacaan</p>
                    <p className="mt-0.5 text-xs text-violet-900">{coachFollowedAyah ? `Coach sedang mengikuti ayat ${coachFollowedAyah}.` : coachCandidateAyah ? `Suaramu sedang dicocokkan dengan ayat ${coachCandidateAyah}.` : 'Mulai baca dari ayat mana pun; penanda akan bergerak saat Coach menerima cukup kata.'}</p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-violet-800">{coachFollowedAyah ? `Ayat ${coachFollowedAyah} ditemukan` : coachCandidateAyah ? `Mencocokkan ayat ${coachCandidateAyah}` : 'Mencari posisi'}</span>
                </div>
                <div className="space-y-2">
                  {searchMushafAyahs.map((ayah) => {
                    const isFollowed = coachFollowedAyah === ayah.ayahNumber;
                    const isCandidate = !isFollowed && coachCandidateAyah === ayah.ayahNumber;
                    const isSelected = !coachFollowedAyah && !coachCandidateAyah && ayah.ayahNumber === currentAyah.ayahNumber;
                    return (
                      <article id={`coach-search-ayah-${ayah.ayahNumber}`} key={ayah.ayahNumber} aria-current={isFollowed ? 'true' : undefined} className={`scroll-mt-24 rounded-2xl border px-4 py-3 text-right transition-colors ${isFollowed ? 'border-amber-400 bg-amber-50 shadow-sm ring-2 ring-amber-200/60' : isCandidate ? 'border-cyan-400 bg-cyan-50 shadow-sm ring-2 ring-cyan-100' : isSelected ? 'border-slate-200 bg-slate-50' : 'border-slate-100 bg-white'}`}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-left">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${isFollowed ? 'bg-amber-200 text-amber-950' : isCandidate ? 'bg-cyan-200 text-cyan-950' : 'bg-slate-100 text-slate-600'}`}>Ayat {ayah.ayahNumber}</span>
                          {isFollowed && <span className="text-[10px] font-black text-amber-900">Sedang diikuti</span>}
                          {isCandidate && <span className="text-[10px] font-black text-cyan-900">Sedang dicocokkan</span>}
                        </div>
                        <ArabicText
                          arabicText={ayah.arabicText}
                          ayahNumber={ayah.ayahNumber}
                          words={ayah.words}
                          activeWordIndex={isFollowed && tilawahCoachFeedback?.matchedAyah === ayah.ayahNumber ? tilawahCoachFeedback.matchedWordIndex : null}
                          mode={isFollowed && tilawahCoachFeedback?.matchedWordIndex != null ? 'words' : 'mushaf'}
                          fontSize="normal"
                        />
                      </article>
                    );
                  })}
                </div>
                <p className="text-[11px] font-semibold text-violet-800">Biru berarti Coach masih mencocokkan. Kuning berarti posisi sudah cukup yakin untuk diikuti. Jika penanda belum bergerak, baca satu ayat utuh dengan tempo nyaman; ini bukan nilai bacaan atau penilaian tajwid.</p>
              </div>
            )}
            {/* Tarteel AI Interactive Ayah View (Memorize & Reveal Modes) */}
            {!isPositionSearchMode && (
              <div id="hafalan-current-ayah-card" className="w-full space-y-3 animate-in fade-in duration-150">
                {temporaryPeek ? (
                  <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 text-xs text-amber-900">
                    <span className="font-bold flex items-center gap-1.5"><Eye size={14} /> Mode Intip Sementara</span>
                    <button
                      type="button"
                      onClick={() => setTemporaryPeek(false)}
                      className="text-amber-800 hover:text-amber-950 font-black text-xs cursor-pointer"
                    >
                      Tutup Intip ✕
                    </button>
                  </div>
                ) : ayahDisplayMode === 'awalan' ? (
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#08B9EF] bg-cyan-50 px-3 py-0.5 rounded-full border border-cyan-200 inline-flex items-center gap-1">
                      🌱 Tampilkan 20% Awal Ayat
                    </span>
                    <span className="text-[11px] text-slate-400">Lafalkan kelanjutannya, kata akan terbuka otomatis</span>
                  </div>
                ) : ayahDisplayMode === 'sebagian' ? (
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-purple-700 bg-purple-50 px-3 py-0.5 rounded-full border border-purple-200 inline-flex items-center gap-1">
                      🌓 Sebagian: Awalan & Akhir Ayat
                    </span>
                    <span className="text-[11px] text-slate-400">Hubungkan awalan dan akhir hafalanmu</span>
                  </div>
                ) : ayahDisplayMode === 'tertutup' ? (
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-3 py-0.5 rounded-full border border-slate-300 inline-flex items-center gap-1">
                      🔒 Timbul Saat Dibaca (Tertutup Penuh)
                    </span>
                    <span className="text-[11px] text-slate-400">Kata cocok akan timbul seketika saat dilafalkan</span>
                  </div>
                ) : ayahDisplayMode === 'menghilang' ? (
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-3 py-0.5 rounded-full border border-amber-200 inline-flex items-center gap-1">
                      👻 Menghilang Saat Dibaca (Hide on Recite)
                    </span>
                    <span className="text-[11px] text-slate-400">Kata yang benar dilafalkan akan otomatis menghilang</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-0.5 rounded-full border border-emerald-200 inline-flex items-center gap-1">
                      📖 Teks Lengkap
                    </span>
                    <span className="text-[11px] text-slate-400">Kata aktif disorot langsung saat dilafalkan</span>
                  </div>
                )}

                <div className="my-2">
                  <ArabicText
                    arabicText={currentAyah.arabicText}
                    ayahNumber={currentAyah.ayahNumber}
                    words={currentAyah.words}
                    activeWordIndex={previewActiveWordIndex !== null && previewActiveWordIndex >= 0 ? previewActiveWordIndex : (tilawahCoachFeedback?.matchedAyah === currentAyah.ayahNumber ? tilawahCoachFeedback.matchedWordIndex : null)}
                    wordStatuses={currentAyahWordStatuses}
                    showWordMasking={ayahDisplayMode !== 'lengkap' && !temporaryPeek}
                    hiddenWordIndices={currentAyahHiddenIndices}
                    onWordClick={handleWordPeek}
                    mode={ayahDisplayMode !== 'lengkap' && !temporaryPeek ? 'words' : (previewActiveWordIndex !== null || tilawahCoachFeedback?.matchedWordIndex != null || currentAyahWordStatuses ? 'words' : 'mushaf')}
                    fontSize="normal"
                  />
                </div>

                {ayahDisplayMode !== 'lengkap' && !temporaryPeek && (
                  <div className="flex items-center justify-center gap-2 pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        addAssistance('lihat_ayah');
                        setTemporaryPeek(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-all shadow-sm"
                    >
                      <Eye size={14} />
                      <span>Intip Seluruh Ayat</span>
                    </button>
                    <span className="text-[11px] text-slate-400">atau sentuh tanda •••• untuk intip 1 kata</span>
                  </div>
                )}

                <p className="text-xs text-slate-600 font-medium italic">
                  "{currentAyah.translationId}"
                </p>
              </div>
            )}
          </div>

          {/* Quick Audio Assistance Controls */}
          {!isPositionSearchMode && <div className="flex items-center justify-center gap-2 pt-1 border-t border-slate-100">
            <button
              onClick={handlePlayAwalan}
              disabled={recordingState === 'RECORDING'}
              className="px-3 py-1.5 rounded-xl bg-[#EEF8FF] hover:bg-[#d8eefc] text-[#164C68] font-bold text-xs border border-[#C9E1ED] flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95"
              title="Dengarkan bunyi qari untuk awalan ayat saja"
            >
              <Volume2 size={14} className="text-amber-500" />
              <span>Dengar Awalan</span>
            </button>

            <button
              onClick={handlePlayAyah}
              disabled={recordingState === 'RECORDING'}
              className="px-3 py-1.5 rounded-xl bg-[#EEF8FF] hover:bg-[#d8eefc] text-[#164C68] font-bold text-xs border border-[#C9E1ED] flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95"
              title="Dengarkan qari membaca ayat penuh"
            >
              <Play size={14} className="text-[#08B9EF] fill-current" />
              <span>Dengar Ayat Penuh</span>
            </button>
          </div>}
        </div>
      )}

      {/* Mic Permission / Error Alert Banner */}
      {micErrorMessage && (
        <div className="bg-rose-50 border border-rose-200 rounded-3xl p-4 text-left space-y-2.5 animate-in fade-in duration-150">
          <div className="flex items-start gap-2.5 text-rose-900 text-xs">
            <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-rose-950">Kendala Akses Mikrofon Browser:</p>
              <p className="leading-relaxed">{micErrorMessage}</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
            <button
              onClick={() => handleStartRecording(false)}
              className="min-h-11 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition-colors flex items-center justify-center"
            >
              Coba Lagi Izin Mikrofon
            </button>

            <button
              onClick={() => handleStartRecording(true)}
              className="min-h-11 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors flex items-center justify-center"
            >
              Gunakan Mode Latihan Mandiri (Simulasi Rekaman)
            </button>
          </div>
        </div>
      )}

      {/* Existing Saved Recording Card from Database */}
      {existingSavedRecording && !previewBlobUrl && recordingState !== 'RECORDING' && (
        <div className="bg-gradient-to-r from-teal-50/80 to-emerald-50/80 border border-emerald-200 rounded-3xl p-4 space-y-3 text-left shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
              <CheckCircle className="text-emerald-600" size={16} />
              Rekaman Ayat {currentAyah?.ayahNumber} Tersimpan · Retensi 3 Hari
            </span>

            {existingSavedRecording.evaluation?.status === 'evaluated' ? (
              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                {existingSavedRecording.evaluation.grade === 'mumtaz'
                  ? '🌟 Mumtaz'
                  : existingSavedRecording.evaluation.grade === 'jayyid'
                  ? '👍 Jayyid'
                  : '⚠️ Perlu Latihan'}
              </span>
            ) : (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1">
                <Clock size={12} />
                Belum ada catatan penilaian wali
              </span>
            )}
          </div>

          {existingSavedRecording.evaluation?.status === 'evaluated' && existingSavedRecording.evaluation.notes && (
            <div className="p-2.5 bg-white/90 rounded-2xl border border-emerald-200 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold text-emerald-700">
                <span>Catatan {existingSavedRecording.evaluation.evaluatorRole === 'teacher' ? 'Ustadz / Guru' : 'Orang Tua'}:</span>
                <span>{existingSavedRecording.evaluation.evaluatorName}</span>
              </div>
              <p className="text-xs text-emerald-900 italic">
                "{existingSavedRecording.evaluation.notes}"
              </p>
            </div>
          )}

          {existingSavedRecording.studentNote && (
            <p className="text-[11px] text-[#164C68] bg-white/70 px-2.5 py-1.5 rounded-xl border border-teal-100">
              <strong>Catatan Santri:</strong> "{existingSavedRecording.studentNote}"
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={() => handlePlaySavedAudio(existingSavedRecording)}
              className="flex-1 min-h-11 py-2 px-3 rounded-2xl bg-white border border-[#C9E1ED] hover:bg-slate-50 text-xs font-bold text-[#164C68] flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
            >
              {isPlayingSavedAudio ? <Pause size={14} /> : <Play size={14} className="fill-current text-[#08B9EF]" />}
              <span>{isPlayingSavedAudio ? 'Jeda Audio' : `Putar Suara (${existingSavedRecording.durationSeconds}s)`}</span>
            </button>

            <button
              onClick={() => AudioDatabaseService.downloadAudioFile(existingSavedRecording)}
              aria-label="Unduh file rekaman audio"
              className="min-h-11 min-w-11 p-2 rounded-2xl bg-white border border-[#C9E1ED] hover:bg-slate-50 text-[#164C68] flex items-center justify-center cursor-pointer shadow-2xs"
              title="Unduh file rekaman audio ke perangkat lokal"
            >
              <Download size={15} />
            </button>

            <button
              onClick={() => handleDeleteExistingRecording(existingSavedRecording)}
              aria-label="Hapus rekaman ayat ini"
              className="min-h-11 min-w-11 p-2 rounded-2xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-500 hover:text-rose-700 flex items-center justify-center cursor-pointer shadow-2xs"
              title="Hapus rekaman ayat ini dari perangkat"
            >
              <Trash2 size={15} />
            </button>

            <button
              onClick={() => setShowHistoryModal(true)}
              className="px-3.5 py-2 rounded-2xl bg-[#08B9EF] hover:bg-[#07a6d7] text-white text-xs font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
              title="Buka histori rekaman dan penilaian Orang Tua"
            >
              <History size={14} />
              <span>Histori Wali</span>
            </button>
          </div>

        </div>
      )}

      {/* AI QUOTA EXHAUSTED PRO CONVERSION / TOP-UP CARD & STANDARD RUBRIC NOTICE */}
      {aiQuotaExhausted && !latestAiCorrection && !isAiAnalyzing && (
        <div className="bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 border-2 border-amber-300 rounded-3xl p-5 space-y-4 text-left shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-xs text-2xl shrink-0">
                💡
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-black text-amber-950 uppercase tracking-wider">
                    Kuota Observasi AI Hari Ini Habis
                  </h4>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 border border-amber-300">
                    {aiAccess.dailyLimit}x / hari
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/90 font-semibold mt-0.5">
                  Observasi AI dibatasi <strong>{aiAccess.dailyLimit} sesi/hari</strong> untuk paket ini. Kuota ananda telah digunakan ({aiAccess.usedToday}/{aiAccess.dailyLimit} sesi).
                </p>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-700 leading-relaxed bg-white/95 p-4 rounded-2xl border border-amber-200/80 space-y-2">
            <p className="font-bold text-[#164C68] flex items-center gap-1.5">
              <span>✅</span>
              <span>Rekaman suara hafalan ananda tetap 100% tersimpan aman di perangkat!</span>
            </p>
            <p className="text-slate-600 text-[11px]">
              Orang tua atau ustadz tetap dapat memutar rekaman suara anak dan memberi penilaian tahfiz mandiri secara langsung melalui <strong>Dasbor Wali</strong>.
            </p>
            <div className="pt-1 flex flex-wrap gap-2 text-[11px] text-slate-600">
              <span className="px-2.5 py-1 rounded-xl bg-slate-100 font-semibold">
                🔄 Kuota preview reset otomatis: Esok pukul 00:00 WIB
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-slate-100 font-semibold">
                🎯 Observasi kecocokan teks; penilaian tajwid/makhraj tetap melalui guru
              </span>
            </div>
          </div>

          {/* STANDAR NILAI & RUBRIK USTADZ AI (GAK NGACO) ACCORDION */}
          <div className="bg-white/80 rounded-2xl border border-amber-200/90 overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setShowRubricDetails(!showRubricDetails)}
              className="w-full px-4 py-2.5 flex items-center justify-between font-black text-[#164C68] hover:bg-amber-50/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <span>📐</span>
                <span>Standar & Rubrik Penilaian Ustadz AI (Objektif & Akurat)</span>
              </div>
              <ChevronDown
                size={16}
                className={`transition-transform duration-200 ${showRubricDetails ? 'rotate-180 text-amber-600' : 'text-slate-400'}`}
              />
            </button>

            {showRubricDetails && (
              <div className="px-4 pb-4 pt-1 space-y-2.5 text-[11px] text-slate-700 border-t border-amber-100 animate-in fade-in">
                <p className="text-slate-600 leading-relaxed">
                  Hasil ini adalah observasi kecocokan teks dan kelancaran, bukan nilai resmi tajwid/makhraj:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="font-black text-emerald-800 block text-[10px] uppercase">
                      1. Kecocokan Teks
                    </span>
                    <span className="text-slate-600 text-[10px] leading-tight block mt-0.5">
                      Kecocokan kata, bagian yang terlewat, dan urutan berdasarkan transkrip.
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200">
                    <span className="font-black text-purple-800 block text-[10px] uppercase">
                      2. Tajwid & Makhraj
                    </span>
                    <span className="text-slate-600 text-[10px] leading-tight block mt-0.5">
                      Belum dinilai otomatis; minta review guru atau engine fonetik tervalidasi.
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                    <span className="font-black text-sky-800 block text-[10px] uppercase">
                      3. Kelancaran
                    </span>
                    <span className="text-slate-600 text-[10px] leading-tight block mt-0.5">
                      Indikasi tempo dan kelancaran umum dari durasi/transkrip.
                    </span>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950 font-medium">
                  <strong>Status resmi:</strong> observasi AI tidak otomatis meluluskan hafalan, mastery, atau reward. Guru/wali tetap mengesahkan hasil.
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsAiTokenModalOpen(true)}
              className="py-3 px-4 rounded-2xl bg-gradient-to-r from-[#08B9EF] to-[#164C68] hover:from-sky-500 hover:to-[#113a50] text-white font-black text-xs shadow-md shadow-sky-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98"
            >
              <Coins size={15} />
              <span>Gunakan Token Tambahan AI (Mulai Rp 15rb) 🪙</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAiTokenModalOpen(true)}
              className="py-3 px-4 rounded-2xl border border-amber-300 bg-white hover:bg-amber-100/70 text-amber-900 font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-all shadow-2xs"
            >
              <Key size={14} />
              <span>Pakai Google API Key Pribadi (kuota mengikuti provider)</span>
            </button>
          </div>
        </div>
      )}

      {/* AI AUTOMATIC CORRECTION RESULT CARD */}
      {!USTADZ_AI_SCORING_ENABLED && (
        <section className="rounded-3xl border border-cyan-200 bg-cyan-50 p-5 text-left" role="status">
          <h4 className="font-black text-cyan-900">{isPro ? 'Coach PRO aktif untuk setoran ini' : 'Rekaman setoran tersimpan'}</h4>
          <p className="mt-2 text-sm text-slate-700">Rekaman ini dapat diputar ulang dan diperiksa oleh Orang Tua dari histori wali. {isPro ? 'Coach PRO sedang memberikan observasi posisi bacaan, transkrip, urutan ayat, dan kata yang perlu diulang.' : 'Pada akun FREE, rekaman tetap lokal di perangkat selama maksimal 3 hari dan Coach server belum dijalankan.'}</p>
          <p className="mt-2 text-xs text-slate-600">{isPro ? 'Observasi Coach bukan nilai resmi hafalan dan tidak otomatis memberi reward atau mengubah mastery. Tajwid dan makhraj tetap memerlukan penilaian manusia yang tervalidasi.' : 'Belum ada skor otomatis resmi, reward, atau perubahan mastery. Tajwid dan makhraj tetap memerlukan penilaian manusia yang tervalidasi.'}</p>
          {!isPro && onOpenPlanModal && (
            <button type="button" onClick={onOpenPlanModal} className="mt-3 min-h-11 rounded-xl bg-amber-500 px-4 py-2 text-sm font-black text-white shadow-sm hover:bg-amber-600">
              Buka PRO untuk Coach server & analisis bacaan
            </button>
          )}
        </section>
      )}
      {TILAWAH_COACH_ENABLED && isPro && (tilawahCoachStatus || tilawahCoachFeedback || tilawahCoachError) && (
        <section className="rounded-3xl border border-indigo-200 bg-indigo-50/70 p-5 text-left shadow-sm" role="status">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="font-black text-indigo-950 flex items-center gap-2"><Activity size={17} /> Coach Hafalan · Hasil Latihan</h4>
              <p className="mt-1 text-xs text-indigo-800">Rekaman PRO dianalisis server untuk membantu melihat posisi bacaan, kata yang perlu diulang, dan urutan ayat.</p>
            </div>
            <span className="rounded-full border border-indigo-200 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-indigo-800">
              {hafalanCoachStatusLabel(tilawahCoachStatus)}
            </span>
          </div>
          {tilawahCoachFeedback && (
            <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
              {hafalanCoachGuidance && (
                <div className={`rounded-xl border p-3 sm:col-span-2 ${hafalanCoachGuidance.tone === 'emerald' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : hafalanCoachGuidance.tone === 'amber' ? 'border-amber-200 bg-amber-50 text-amber-900' : hafalanCoachGuidance.tone === 'rose' ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-slate-200 bg-slate-50 text-slate-800'}`}>
                  <div className="font-black">{hafalanCoachGuidance.headline}</div>
                  <p className="mt-1 font-semibold">{hafalanCoachGuidance.finding}</p>
                  <p className="mt-1 font-semibold">Langkah berikutnya: {hafalanCoachGuidance.nextStep}</p>
                </div>
              )}
              <div className="rounded-xl border border-indigo-100 bg-white p-2.5"><b>Posisi bacaan:</b> {tilawahCoachFeedback.positionCommitted && tilawahCoachFeedback.matchedAyah ? `Ayat ${tilawahCoachFeedback.matchedAyah}${tilawahCoachFeedback.matchedWordIndex == null ? '' : ` · kata ${tilawahCoachFeedback.matchedWordIndex + 1}`}` : 'belum cukup yakin'}</div>
              <div className="rounded-xl border border-indigo-100 bg-white p-2.5"><b>Petunjuk Coach:</b> {tilawahCoachFeedback.positionCommitted ? `posisi cocok ${(tilawahCoachFeedback.calibratedConfidence * 100).toFixed(0)}%` : 'kata sudah didengar, tetapi belum cukup aman untuk menandai ayat'} · <b>Mode:</b> {getRecitationCoachModeLabel(tilawahCoachFeedback.practiceMode)}{tilawahCoachFeedback.skippedAyahCount > 0 ? ` · Ayat dilewati: ${tilawahCoachFeedback.skippedAyahCount}` : ''}</div>
              {tilawahCoachFeedback.audioQuality && tilawahCoachFeedback.audioQuality.silenceRatio >= 0.45 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-amber-900 sm:col-span-2"><b>Rekaman banyak jeda hening.</b> Coach hanya memakai bagian yang terdengar; ini bukan tanda bacaan salah. Coba rekam satu ayat dengan jeda alami dan mikrofon dekat.</div>}
              {tilawahCoachFeedback.transcript && <div className="rounded-xl border border-indigo-100 bg-white p-2.5 sm:col-span-2"><b>Transkrip:</b> {tilawahCoachFeedback.transcript}</div>}
              {tilawahCoachFeedback.unmatchedWords.length > 0 && <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-800 sm:col-span-2"><b>Kata perlu diperiksa:</b> {tilawahCoachFeedback.unmatchedWords.join(' · ')}</div>}
              {(coachWordDiagnostics.length > 0 || tilawahCoachFeedback.wordDiagnostics.length > 0) && (
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between gap-2 font-black text-slate-700"><span>Diagnosis kata</span><span className="text-[10px] font-semibold text-slate-400">bukti teks ASR · bukan skor tajwid</span></div>
                  <div className="flex flex-wrap gap-1.5">
                    {(coachWordDiagnostics.length > 0 ? coachWordDiagnostics : tilawahCoachFeedback.wordDiagnostics).map((item, index) => {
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
                  {hafalanCoachAyahSummaries.length > 0 && (
                    <details className="mt-3 rounded-xl border border-cyan-100 bg-cyan-50/60 p-2.5">
                      <summary className="cursor-pointer font-black text-cyan-900">Ringkasan ayat untuk setoran</summary>
                      <p className="mt-1 text-[10px] text-slate-600">Gunakan sebagai panduan memilih bagian yang diulang. Ini bukan nilai hafalan resmi.</p>
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {hafalanCoachAyahSummaries.map((item) => <div key={item.ayah} className={`rounded-lg border px-2 py-1.5 text-[10px] ${item.label === 'selaras' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}><b>Ayat {item.ayah}</b><span className="ml-2">{item.label === 'selaras' ? 'terdengar selaras' : 'perlu diulang'}</span><span className="ml-2 opacity-75">cocok {item.matched} · perlu cek {item.missing + item.extra + item.repeated + item.substitution}</span></div>)}
                      </div>
                    </details>
                  )}
                </div>
              )}
              {tilawahCoachFeedback.wordTimestamps.length > 0 && (
                <div className="rounded-xl border border-indigo-100 bg-white p-2.5 sm:col-span-2">
                  <b className="text-indigo-950">Timeline kata:</b>
                  <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                    {tilawahCoachFeedback.wordTimestamps.map((item, index) => (
                      <span key={`${item.word}-${index}`} className="rounded-lg border border-indigo-100 bg-indigo-50 px-2 py-1 text-[10px] text-indigo-900">
                        <b>{item.word}</b><span className="ml-1 text-indigo-500">{item.start.toFixed(1)}–{item.end.toFixed(1)}s</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {tilawahCoachSummary && (
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-indigo-900">
              <span className="rounded-lg bg-white px-2 py-1">Bagian suara terbaca: {tilawahCoachSummary.asrChunkCount}/{tilawahCoachSummary.chunkCount}</span>
              <span className="rounded-lg bg-white px-2 py-1">Posisi yang berhasil ditandai: {tilawahCoachSummary.alignedChunkCount}</span>
              <span className="rounded-lg bg-white px-2 py-1">Bagian yang perlu dicek: {tilawahCoachSummary.sequenceAlertCount}</span>
              <span className="rounded-lg bg-white px-2 py-1">Kecocokan posisi rata-rata: {(tilawahCoachSummary.averageConfidence * 100).toFixed(0)}%</span>
            </div>
          )}
          {tilawahCoachSummary?.ayahFindings.length ? <details className="mt-3 rounded-xl border border-cyan-100 bg-cyan-50/60 p-2.5 text-xs"><summary className="cursor-pointer font-black text-cyan-900">Rincian ayat setoran</summary><p className="mt-1 text-[10px] text-slate-600">Ayat tanpa bukti transcript tidak diberi nilai salah. Gunakan daftar ini untuk menentukan pengulangan berikutnya.</p><div className="mt-2 grid gap-1.5 sm:grid-cols-2">{tilawahCoachSummary.ayahFindings.map((item) => { const issues = item.missing + item.extra + item.repeated + item.substitution + item.alerts.length; return <div key={item.ayah} className={`rounded-lg border px-2 py-1.5 ${issues ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}><div><b>Ayat {item.ayah}</b><span className="ml-2">{issues ? 'perlu diulang' : 'terdengar selaras'}</span><span className="ml-2 opacity-75">cocok {item.matched} · temuan {issues}</span></div>{issues > 0 && <button type="button" onClick={() => { const index = ayahs.findIndex((ayah) => ayah.ayahNumber === item.ayah); if (index >= 0) setCurrentAyahIndex(index); setHafalanCoachMode('correction'); setAyahDisplayMode('lengkap'); setPreviewBlobUrl(null); setTilawahCoachFeedback(null); setTilawahCoachError(null); }} className="mt-1 min-h-9 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[10px] font-black text-amber-900">Latih ayat ini lagi</button>}</div>; })}</div></details> : null}
          {tilawahCoachSummary?.nextPracticeAyahs.length ? <p className="mt-3 rounded-xl bg-amber-50 p-2.5 text-xs font-semibold text-amber-900"><b>Latihan berikutnya:</b> ulangi ayat {tilawahCoachSummary.nextPracticeAyahs.join(', ')}{tilawahCoachSummary.nextPracticeReason ? ` — ${tilawahCoachSummary.nextPracticeReason}` : ''}</p> : null}
          {tilawahCoachError && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-semibold text-amber-900">{tilawahCoachError}</p>}
          <p className="mt-3 text-[11px] font-semibold text-indigo-900">Ini hasil latihan otomatis, bukan nilai tajwid/makhraj dan tidak memberi reward atau mastery. Orang tua dapat memeriksa rekaman; review guru privat adalah layanan terpisah.</p>
        </section>
      )}
      {USTADZ_AI_SCORING_ENABLED && (isAiAnalyzing || latestAiCorrection) && (
        <div className="bg-gradient-to-r from-cyan-50/90 via-sky-50/90 to-blue-50/90 border-2 border-[#08B9EF]/40 rounded-3xl p-4.5 space-y-3 text-left shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#08B9EF] text-white flex items-center justify-center shadow-xs">
                <Bot size={18} />
              </div>
              <div>
                <h4 className="text-xs font-black text-[#164C68] uppercase tracking-wider flex items-center gap-1.5">
                  <span>{USTADZ_AI_SCORING_ENABLED ? 'Koreksi Otomatis AI' : 'Status Penilaian Otomatis'}</span>
                  <Sparkles size={13} className="text-amber-500 fill-amber-500" />
                </h4>
                <p className="text-[11px] text-[#8C9BA7]">
                  {USTADZ_AI_SCORING_ENABLED ? 'Observasi kecocokan teks, urutan, dan kelancaran' : 'Belum aktif; rekaman tidak menghasilkan skor otomatis'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {aiAccess.hasCustomApiKey ? (
                <button
                  type="button"
                  onClick={() => setIsAiTokenModalOpen(true)}
                  className="text-[10px] font-black px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1 cursor-pointer hover:bg-emerald-200 transition-colors"
                  title="Klik untuk kelola API Key Pribadi"
                >
                  <Key size={11} className="text-emerald-700" />
                  <span>API Key Pribadi (kuota provider)</span>
                </button>
              ) : aiAccess.tokenBalance > 0 ? (
                <button
                  type="button"
                  onClick={() => setIsAiTokenModalOpen(true)}
                  className="text-[10px] font-black px-2.5 py-1 rounded-full bg-sky-100 text-sky-900 border border-sky-300 flex items-center gap-1 cursor-pointer hover:bg-sky-200 transition-colors"
                  title="Klik untuk top-up token"
                >
                  <Coins size={11} className="text-[#08B9EF]" />
                  <span>{aiAccess.tokenBalance} Token AI</span>
                </button>
              ) : isPro ? (
                <button
                  type="button"
                  onClick={() => setIsAiTokenModalOpen(true)}
                  className="text-[10px] font-black px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1 cursor-pointer hover:bg-amber-200 transition-colors"
                  title="Klik untuk top-up token tambahan"
                >
                  <Crown size={11} className="text-amber-600" />
                  <span>PRO ({aiAccess.remainingDaily}/{aiAccess.dailyLimit} hari ini)</span>
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onOpenPlanModal?.()}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 border border-slate-300 transition-colors cursor-pointer flex items-center gap-1"
                    title="Klik untuk upgrade ke PRO"
                  >
                    <span>Free ({aiAccess.remainingDaily}/{aiAccess.dailyLimit}x)</span>
                    <span className="text-amber-600 font-extrabold">• PRO 👑</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAiTokenModalOpen(true)}
                    className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 transition-colors cursor-pointer flex items-center gap-1"
                    title="Top-Up Token Koreksi AI"
                  >
                    <Coins size={10} className="text-[#08B9EF]" />
                    <span>Top-up AI</span>
                  </button>
                </div>
              )}

              {latestAiCorrection && (
                <span
                  className={`text-xs font-black px-3 py-1 rounded-full border ${
                    latestAiCorrection.isPassed && latestAiCorrection.grade === 'mumtaz'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : latestAiCorrection.isPassed && latestAiCorrection.grade === 'jayyid'
                      ? 'bg-blue-100 text-blue-800 border-blue-300'
                      : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}
                >
                  {latestAiCorrection.isPassed && latestAiCorrection.grade === 'mumtaz'
                    ? '🌟 Mumtaz'
                    : latestAiCorrection.isPassed && latestAiCorrection.grade === 'jayyid'
                    ? '👍 Jayyid'
                    : '📝 Observasi · Menunggu Review'}
                </span>
              )}
            </div>
          </div>

          {isAiAnalyzing ? (
            <div className="py-6 px-4 flex flex-col items-center justify-center gap-3 text-center bg-white/95 rounded-3xl border-2 border-[#08B9EF]/40 shadow-sm animate-pulse">
              <div className="relative">
                <div className="w-12 h-12 border-4 border-[#08B9EF] border-t-transparent rounded-full animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center text-lg">
                  🤖
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-black text-[#164C68]">
                  Ustadz AI sedang mendengarkan & menganalisis rekaman hafalanmu...
                </p>
                <p className="text-xs text-slate-500 font-semibold">
                  Mencocokkan teks, urutan bacaan, dan tempo secara terbatas
                </p>
              </div>
            </div>
          ) : latestAiCorrection ? (
            <div className="space-y-3">
              <InstantAiFeedbackCard
                correction={latestAiCorrection}
                ayahNumber={currentAyah?.ayahNumber || 1}
                surahName={surahMeta.nameLatin}
                targetArabicText={currentAyah?.arabicText || ''}
                onPlayQari={handlePlayAyah}
                onPlayChildAudio={
                  existingSavedRecording
                    ? () => handlePlaySavedAudio(existingSavedRecording)
                    : previewBlobUrl
                    ? () => {
                        if (recordingState === 'RECORDING') return;
                        if (savedAudioRef.current) {
                          GlobalAudioManager.unregisterRawAudio(savedAudioRef.current);
                          savedAudioRef.current.pause();
                        }
                        if (isPlayingSavedAudio) {
                          setIsPlayingSavedAudio(false);
                          return;
                        }
                        const aud = new Audio(previewBlobUrl);
                        savedAudioRef.current = aud;
                        GlobalAudioManager.registerRawAudio(aud);
                        GlobalAudioManager.notifyPlayStarted(aud);
                        setIsPlayingSavedAudio(true);
                        aud.play().catch(() => {});
                        aud.onended = () => {
                          GlobalAudioManager.unregisterRawAudio(aud);
                          setIsPlayingSavedAudio(false);
                        };
                        aud.onerror = () => {
                          GlobalAudioManager.unregisterRawAudio(aud);
                          setIsPlayingSavedAudio(false);
                        };
                      }
                    : undefined
                }
                isPlayingChildAudio={isPlayingSavedAudio}
                onRetryRecording={() => {
                  setPreviewBlobUrl(null);
                  setLatestAiCorrection(null);
                  handleStartRecording(false);
                }}
                onNextAyah={handleNextAyah}
                isLastAyah={currentAyahIndex === ayahs.length - 1}
              />
            </div>
          ) : null}
        </div>
      )}

      {/* VOICE RECORDING CONTROL AREA */}
      <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-5 shadow-sm text-center space-y-4">
        {/* State Display: Idle vs Recording vs Recorded */}
        {recordingState === 'RECORDING' ? (
          <div className="space-y-3 py-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-center gap-2 text-rose-600 font-extrabold text-sm">
              <span className="w-3.5 h-3.5 rounded-full bg-rose-600 animate-ping inline-block" />
              <span>Merekam Hafalan Ayat {currentAyah?.ayahNumber}...</span>
            </div>

            {/* Timer */}
            <div className="text-3xl font-black font-mono text-[#164C68]">
              00:{recordingDuration.toString().padStart(2, '0')}
            </div>

            {/* Live Audio Visualizer Bar */}
            <div className="w-52 mx-auto bg-slate-100 h-3 rounded-full overflow-hidden p-0.5 border border-slate-200">
              <div
                className="bg-rose-500 h-full rounded-full transition-all duration-75"
                style={{ width: `${Math.max(0, Math.min(100, audioVolume))}%` }}
              />
            </div>

            {/* Stop Recording Button */}
            <Button
              variant="coral"
              size="lg"
              fullWidth
              onClick={handleStopRecording}
              icon={<Square size={20} className="fill-white" />}
            >
              Selesai & Lihat Hasil Coach
            </Button>
          </div>
        ) : previewBlobUrl ? (
          /* Child preview & actions */
          <div className="space-y-3 py-2 animate-in fade-in duration-150 text-left">
            <div className="flex items-center justify-center gap-2 text-emerald-600 font-bold text-sm text-center">
              <CheckCircle size={18} />
              <span>Ayat {currentAyah?.ayahNumber} selesai direkam{isSavedToDb ? ' dan disimpan.' : '.'}</span>
            </div>

            {/* Audio Playback of Child's Voice with Live Word Karaoke Sync */}
            {isPreviewPlaying && (
              <div className="text-xs font-black text-indigo-700 animate-pulse flex items-center gap-1.5">
                <Volume2 size={14} /> Memutar rekaman hafalanmu · kata sedang diucapkan tersorot otomatis di atas
              </div>
            )}
            <audio
              controls
              src={previewBlobUrl}
              onPlay={() => setIsPreviewPlaying(true)}
              onPause={() => setIsPreviewPlaying(false)}
              onEnded={() => setIsPreviewPlaying(false)}
              onTimeUpdate={(e) => setPreviewPlaybackTime(e.currentTarget.currentTime)}
              className="w-full h-10 mt-2"
            />

            {/* Persistence & Evaluation Badge */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-2.5 text-xs text-emerald-900 flex items-center gap-2">
              <Check size={14} className="text-emerald-600 shrink-0" />
              <span>{isSavedToDb ? 'Tersimpan maksimal 3 hari • Dapat diputar dan ditinjau Orang Tua. Review guru privat 1-on-1 adalah layanan terpisah.' : 'Audio hanya tersedia di halaman ini selama masih terbuka. Hasil Coach tetap tampil, tetapi audio tidak masuk histori atau penyimpanan server.'}</span>
            </div>

            {/* Optional Student Note */}
            {isSavedToDb && <div className="space-y-1 pt-1">
              <label className="text-[11px] font-bold text-[#8C9BA7] flex items-center gap-1">
                <MessageSquare size={13} />
                <span>Pesan / Catatan untuk Guru atau Orang Tua (Opsional):</span>
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={studentNote}
                  onChange={(e) => setStudentNote(e.target.value)}
                  placeholder="Misal: Sudah lancar tanpa melihat teks, mohon koreksi..."
                  className="flex-1 bg-[#EEF8FF] border border-[#C9E1ED] rounded-xl px-3 py-2 text-xs font-semibold text-[#164C68] focus:outline-none focus:border-[#08B9EF]"
                />
                <button
                  onClick={() => handleUpdateStudentNote(studentNote)}
                  className="px-3 py-2 bg-[#164C68] hover:bg-[#113d54] text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs"
                >
                  Simpan
                </button>
              </div>
            </div>}

            {saveToast && (
              <div className="text-xs font-bold text-emerald-700 bg-emerald-50 p-2 rounded-xl border border-emerald-200 text-center">
                {saveToast}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-2 items-stretch sm:items-center">
              <div className="flex gap-2 items-center flex-1">
                <button
                  type="button"
                  onClick={() => {
                    const rec = StorageService.getRecordingByAyah(childId, selectedSurahNumber, currentAyah.ayahNumber);
                    if (rec) {
                      setDeleteConfirmRec(rec);
                    } else {
                      setPreviewBlobUrl(null);
                      setLatestAiCorrection(null);
                    }
                  }}
                  className="min-h-11 px-3.5 py-2.5 rounded-2xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition-colors shrink-0"
                  title="Hapus rekaman ayat ini"
                >
                  <Trash2 size={16} />
                  <span className="sm:hidden text-xs">Hapus</span>
                  <span className="hidden sm:inline">Hapus</span>
                </button>

                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  onClick={() => handleStartRecording(false)}
                  icon={<RotateCcw size={16} />}
                >
                  Rekam Ulang
                </Button>
              </div>

              <div className="flex-1">
                <Button
                  variant="green"
                  size="md"
                  fullWidth
                  onClick={handleNextAyah}
                  icon={<ArrowRight size={18} />}
                >
                  {currentAyahIndex < ayahs.length - 1 ? 'Ayat Berikutnya' : 'Lihat Hasil Setoran'}
                </Button>
              </div>
            </div>

            {/* Early finish action when santri has recorded ayahs and wants to see result now */}
            {recordedCount > 0 && currentAyahIndex < ayahs.length - 1 && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={handleCompleteSetoran}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-700 underline cursor-pointer"
                >
                  Selesaikan setoran sekarang ({recordedCount} ayat sudah direkam)
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Ready to Record State */
          <div className="space-y-3 py-1">
            <div>
              <h4 className="font-heading font-black text-sm text-[#164C68] flex items-center justify-center gap-1.5">
                <Mic size={18} className="text-[#08B9EF]" />
                <span>Fitur Rekam Suara Hafalan</span>
              </h4>
              <p className="text-xs text-[#8C9BA7] font-semibold mt-0.5">
                Mulai lafalkan dari <strong className="text-[#164C68]">Ayat {currentAyah?.ayahNumber}</strong>{isPro ? ' • Coach memberi petunjuk latihan saat sesi selesai' : ' • rekaman tersimpan maksimal 3 hari untuk latihan keluarga'}
              </p>
            </div>

            {isPro && TILAWAH_COACH_ENABLED && (
              <label className="flex cursor-pointer items-start gap-2 rounded-2xl border border-cyan-200 bg-cyan-50/70 p-3 text-left">
                <input
                  type="checkbox"
                  checked={saveCoachRecording}
                  onChange={(event) => setSaveCoachRecording(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-cyan-400 text-cyan-600 focus:ring-cyan-500"
                />
                <span>
                  <span className="block text-xs font-black text-cyan-950">Simpan rekaman untuk keluarga selama 3 hari</span>
                  <span className="mt-0.5 block text-[11px] font-medium text-cyan-900">Opsional. Jika tidak dicentang, audio hanya dipakai sementara untuk Coach lalu dihapus dari server setelah hasil tampil. Tidak masuk histori wali.</span>
                </span>
              </label>
            )}

            <Button
              variant="green"
              size="lg"
              fullWidth
              onClick={() => handleStartRecording(false)}
              icon={<Mic size={22} />}
            >
              Mulai Rekam Suara
            </Button>
          </div>
        )}
      </div>

      {/* SURAH PICKER MODAL (Full 114 Surahs, Juz 30, and Popular Short Surahs) */}
      {isSurahPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden border border-[#C9E1ED] my-4">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-[#08B9EF]">
                  <BookOpen size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#164C68] font-heading">
                    Pilih Surat untuk Hafalan
                  </h3>
                  <p className="text-xs text-[#8C9BA7] font-medium">
                    Pilih surat yang ingin kamu hafal & setorkan
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsSurahPickerOpen(false)}
                aria-label="Tutup pilihan surat"
                className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-3 border-b border-slate-100 space-y-2.5 bg-slate-50/50">
              <SurahSearchField value={surahSearchQuery} onChange={setSurahSearchQuery} />
              <SurahCategoryTabs value={surahPickerTab} onChange={setSurahPickerTab} />
            </div>

            {/* Surah List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredSurahs.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8C9BA7]">
                  Surat tidak ditemukan dengan kata kunci "{surahSearchQuery}".
                </div>
              ) : (
                filteredSurahs.map((surah) => {
                  const isSelected = surah.number === selectedSurahNumber;
                  const isUnlocked = StorageService.isSurahUnlockedForTahfiz(surah.number, accountTier);
                  const recordingsCount = StorageService.getRecordings(childId).filter(
                    (r) => r.surahNumber === surah.number
                  ).length;

                  const handleClickSurah = () => {
                    if (!isUnlocked) {
                      setLockedSurahTitle(`Surah ${surah.nameLatin}`);
                      if (accountTier === 'guest') {
                        setShowGuestSurahModal(true);
                      } else {
                        setShowProSurahModal(true);
                      }
                      return;
                    }
                    setSelectedSurahNumber(surah.number);
                    setIsSurahPickerOpen(false);
                  };

                  return (
                    <button
                      key={surah.number}
                      onClick={handleClickSurah}
                      className={`w-full p-3 rounded-2xl border transition-all text-left flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'border-[#08B9EF] bg-cyan-50/70 shadow-xs ring-2 ring-[#08B9EF]/20'
                          : !isUnlocked
                          ? 'border-dashed border-amber-200 bg-amber-50/30 hover:bg-amber-50/70 opacity-90'
                          : 'border-[#C9E1ED] bg-white hover:bg-[#EEF8FF]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[#08B9EF] text-white'
                              : !isUnlocked
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : 'bg-[#EEF8FF] text-[#164C68]'
                          }`}
                        >
                          {!isUnlocked ? <Lock size={14} className="text-amber-700" /> : surah.number}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-[#164C68] font-heading truncate">
                              {surah.nameLatin}
                            </span>
                            {!isUnlocked ? (
                              <span className="text-[9px] font-black px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                                {accountTier === 'guest' ? '🔒 Daftar' : '👑 PRO'}
                              </span>
                            ) : recordingsCount > 0 ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                                {recordingsCount} rekaman
                              </span>
                            ) : null}
                          </div>
                          <span className="text-xs text-[#8C9BA7] truncate block">
                            {surah.translation} • {surah.ayahCount} ayat • Juz {surah.juzNumber}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0 ml-2">
                        <span className="font-quran text-lg text-[#164C68] block">
                          {surah.nameArabic}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-bold text-[#08B9EF] flex items-center justify-end gap-0.5">
                            <Check size={12} /> Terpilih
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Setoran Results Modal */}
      <SetoranResultModal
        isOpen={showResultModal}
        onClose={() => {
          setShowResultModal(false);
          onFinishHafalan();
        }}
        surahNumber={selectedSurahNumber}
        surahName={surahMeta.nameLatin}
        reciterId="alafasy"
        results={Array.from(recordedAyahs.values())}
        onRetry={() => {
          setShowResultModal(false);
          setRecordedAyahs(new Map());
          setCurrentAyahIndex(0);
          setPreviewBlobUrl(null);
          setTemporaryPeek(false);
          setLatestAiCorrection(null);
          setAssistanceUsedMap(new Map());
          setTilawahCoachFeedback(null);
          setTilawahCoachSummary(null);
          setTilawahCoachStatus(null);
          setTilawahCoachError(null);
          setCoachFollowedAyah(null);
          setCoachCandidateAyah(null);
          setStudentNote('');
        }}
        onMurojaahWeakAyahs={(weakNums) => {
          setShowResultModal(false);
          if (onMurojaahWeakAyahs && weakNums.length > 0) {
            onMurojaahWeakAyahs(selectedSurahNumber, weakNums);
          } else {
            onFinishHafalan();
          }
        }}
      />

      {/* Riwayat Rekaman & Penilaian Wali Modal */}
      <RiwayatEvaluasiModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        childId={childId}
        surahNumber={selectedSurahNumber}
        surahName={surahMeta.nameLatin}
        onRefreshParent={() => setRefreshVersion((prev) => prev + 1)}
        onPracticeAyah={(surahNum, ayahNum) => {
          setShowHistoryModal(false);
          if (surahNum !== selectedSurahNumber) {
            setSelectedSurahNumber(surahNum);
          }
          const targetIndex = ayahs.findIndex((a) => a.ayahNumber === ayahNum);
          if (targetIndex !== -1) {
            setCurrentAyahIndex(targetIndex);
          }
          setHafalanCoachMode('correction');
          setAyahDisplayMode('lengkap');
          setPreviewBlobUrl(null);
          setTilawahCoachFeedback(null);
          setTilawahCoachError(null);
        }}
      />

      {/* Delete Confirmation In-App Modal (Safe in Iframes) */}
      {deleteConfirmRec && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-3xl border border-rose-200 max-w-sm w-full p-5 space-y-4 shadow-2xl text-left max-h-[90dvh] overflow-y-auto my-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 size={20} />
              </div>
              <div>
                <h4 className="font-heading font-black text-sm text-[#164C68]">
                  Hapus Rekaman Ayat {deleteConfirmRec.ayahNumber}?
                </h4>
                <p className="text-xs text-[#8C9BA7]">
                File rekaman suara akan dihapus dari perangkat. Jika tersedia, histori Coach server untuk sesi ini juga ikut dihapus.
                </p>
              </div>
            </div>

            <div className="p-3 bg-rose-50 border border-rose-100 rounded-2xl text-xs text-rose-950">
              Apakah Anda yakin ingin menghapus rekaman suara untuk Surah {surahMeta.nameLatin} Ayat {deleteConfirmRec.ayahNumber} ({deleteConfirmRec.durationSeconds} Detik)?
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmRec(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeDeleteRecording}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                Ya, Hapus Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top-up AI Token Modal */}
      {isAiTokenModalOpen && (
        <AiTokenTopupModal
          isOpen={isAiTokenModalOpen}
          onClose={() => setIsAiTokenModalOpen(false)}
          userAccount={userAccount}
          onSuccess={(updated) => {
            setRefreshVersion((v) => v + 1);
          }}
          onOpenProModal={onOpenPlanModal}
        />
      )}

      {/* Subtle Companion Reaction in corner */}
      <SubtleCompanionReaction
        companion={companion}
        pulseTrigger={companionPulseTrigger}
        message="Lumi mendengarkan hafalanmu! Tetap semangat ✨"
      />

      {/* GUEST SURAH RESTRICTION MODAL */}
      <GuestRestrictionModal
        isOpen={showGuestSurahModal}
        onClose={() => setShowGuestSurahModal(false)}
        title={`Buka ${lockedSurahTitle || 'Surah Al-Qur\'an'}`}
        description="Saat ini kamu berada di Mode Tamu. Mode Tamu mencakup 3 surah awal coba (An-Nas, Al-Falaq, Al-Ikhlas) dan Al-Fatihah. Yuk daftar gratis dalam 5 detik via Google atau WhatsApp untuk membuka 22 Surah Juz 30 dan menyimpan hafalanmu!"
        featureName="Akses Hafalan Akun Terdaftar"
        onOpenAuth={(mode) => {
          setShowGuestSurahModal(false);
          onOpenRegisterModal?.();
        }}
      />

      {/* PRO SURAH RESTRICTION MODAL */}
      {showProSurahModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto animate-in fade-in"
          onClick={() => setShowProSurahModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl border-2 border-amber-300 shadow-2xl p-5 sm:p-6 text-center space-y-4 max-h-[90dvh] overflow-y-auto my-4 animate-in zoom-in-95 font-sans"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-amber-400 to-yellow-400 text-white flex items-center justify-center text-3xl mx-auto shadow-md">
              👑
            </div>

            <div className="space-y-1.5">
              <span className="inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                Fitur Santri PRO
              </span>
              <h3 className="text-lg font-black text-[#164C68] font-heading">
                {lockedSurahTitle || 'Surah Al-Qur\'an'} (Eksklusif PRO)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Akun Free mencakup 60% Juz 30 (22 Surah terpendek dari Adh-Dhuha sampai An-Nas). Untuk membuka seluruh surah panjang Juz 30 dan 30 Juz Al-Qur'an lengkap (114 Surah), tingkatkan ke Santri PRO!
              </p>
            </div>

            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3 text-left space-y-2 text-xs text-amber-950 font-bold">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-amber-600 shrink-0" />
                <span>Seluruh 114 Surah 30 Juz Al-Qur'an lengkap</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-amber-600 shrink-0" />
                <span>Buka Iqra Jilid 1 sampai 6 (semua 180+ halaman)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-amber-600 shrink-0" />
                <span>Semua 8 Arena Game edukasi islami interaktif</span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowProSurahModal(false);
                  onOpenPlanModal?.();
                }}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs shadow-md shadow-amber-500/25 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98"
              >
                <span>Lihat Pilihan Paket Santri PRO 👑</span>
              </button>

              <button
                type="button"
                onClick={() => setShowProSurahModal(false)}
                className="w-full py-2 px-3 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                Kembali ke Surah Terbuka
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
