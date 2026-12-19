import React, { useState, useEffect } from 'react';
import { USTADZ_AI_SCORING_ENABLED } from '../../config/recitationAvailability';
import {
  ShieldCheck,
  Lock,
  Play,
  Pause,
  Trash2,
  Download,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  X,
  CreditCard,
  UserCheck,
  CheckCircle2,
  BarChart3,
  TrendingUp,
  Share2,
  ChevronLeft,
  ChevronRight,
  Check,
  Award,
  MessageSquare,
  Clock,
  ChevronDown,
  ChevronUp,
  HardDrive,
  ExternalLink,
  Coins,
  Key,
  Crown,
} from 'lucide-react';
import { AiTokenTopupModal } from '../subscription/AiTokenTopupModal';
import { ChildProfile, UserAccount, AyahRecording, ChildAyahProgress, TeacherEvaluation, EvaluationGrade } from '../../types';
import { StorageService } from '../../services/storageService';
import { AudioDatabaseService } from '../../services/audioDatabaseService';
import { CompanionService } from '../../services/companionService';
import { getStageForXp } from '../../data/companionData';
import { getAyahAudioUrl } from '../../data/recitersData';
import { WeeklyReportService } from '../../services/weeklyReportService';
import { ProgressLoadBoundary } from '../progress/ProgressLoadBoundary';

import { lazyWithRetry } from '../common/RouteLoadBoundary';
const WeeklyProgressCharts = lazyWithRetry(() => import('../progress/WeeklyProgressCharts').then(module => ({ default: module.WeeklyProgressCharts })));
const DailyDurationBarChart = lazyWithRetry(() => import('../progress/DailyDurationBarChart').then(module => ({ default: module.DailyDurationBarChart })));
import { Button } from '../common/Button';
import { EvaluationEngine } from '../../services/evaluationEngine';
import { useAppAuth } from '../auth/ClerkAuthContext';

interface ParentDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  userAccount: UserAccount;
  activeChild: ChildProfile;
  childrenList: ChildProfile[];
  onSwitchChild: (childId: string) => void;
  onDeleteChild?: (childId: string) => void;
  isPro?: boolean;
  activeSubscription?: { plan_key: string; provider: string; starts_at: string | null; ends_at: string | null; status: string; is_current: boolean } | null;
  subscriptionLoading?: boolean;
  onOpenUpgrade?: () => void;
  onOpenTilawahAyah?: (surahNumber: number, ayahNumber: number) => void;
}

export const ParentDashboardModal: React.FC<ParentDashboardModalProps> = ({
  isOpen,
  onClose,
  userAccount,
  activeChild,
  childrenList,
  onSwitchChild,
  onDeleteChild,
  isPro = false,
  activeSubscription = null,
  subscriptionLoading = false,
  onOpenUpgrade,
  onOpenTilawahAyah,
}) => {
  // Security Gate State (Parental Lock Challenge)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [parentPinInput, setParentPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  useEffect(() => {
    if (!isOpen) {
      setIsAuthenticated(false);
      setParentPinInput('');
      setPinError('');
    }
  }, [isOpen]);

  // Active Tab inside Parent Dashboard: 'summary' | 'weekly_report' | 'recordings' | 'weak_ayahs' | 'coach' | 'privacy' | 'subscription'
  const [activeTab, setActiveTab] = useState<'summary' | 'weekly_report' | 'recordings' | 'weak_ayahs' | 'coach' | 'privacy' | 'subscription'>('summary');
  const [reportWeekOffset, setReportWeekOffset] = useState<number>(0);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  // Audio Playback in Parent Audit
  const [playingRecId, setPlayingRecId] = useState<string | null>(null);
  const [playingQariAyah, setPlayingQariAyah] = useState<number | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const [recordings, setRecordings] = useState<AyahRecording[]>(() =>
    StorageService.getRecordings(activeChild.id)
  );

  // Evaluation Form State
  const [evaluatingRecId, setEvaluatingRecId] = useState<string | null>(null);
  const [evalGrade, setEvalGrade] = useState<EvaluationGrade>('mumtaz');
  const [evalRole, setEvalRole] = useState<'parent' | 'teacher'>('parent');
  const [evaluatorName, setEvaluatorName] = useState<string>(userAccount.parentName || 'Orang Tua');
  const [evalNotes, setEvalNotes] = useState<string>('');
  const [recordingsFilter, setRecordingsFilter] = useState<'all' | 'pending' | 'evaluated'>('all');
  const [saveToastRecId, setSaveToastRecId] = useState<string | null>(null);

  const [ayahProgress, setAyahProgress] = useState<ChildAyahProgress[]>(() =>
    StorageService.getAyahProgress(activeChild.id)
  );
  const [childToDeleteConfirm, setChildToDeleteConfirm] = useState<ChildProfile | null>(null);

  const [storageSettings, setStorageSettings] = useState(() =>
    StorageService.getAudioStorageSettings()
  );
  const [storageStats, setStorageStats] = useState(() =>
    StorageService.getAudioStorageStats(activeChild.id)
  );

  // AI Token and BYOK Management States
  const [isTokenModalOpen, setIsTokenModalOpen] = useState<boolean>(false);
  const [byokInput, setByokInput] = useState<string>(userAccount.customGeminiApiKey || '');
  const [byokMessage, setByokMessage] = useState<string>('');

  // Parent PIN Configuration States
  const [newPinInput, setNewPinInput] = useState<string>('');
  const [confirmPinInput, setConfirmPinInput] = useState<string>('');
  const [pinChangeError, setPinChangeError] = useState<string>('');
  const [pinChangeSuccess, setPinChangeSuccess] = useState<string>('');
  const [maxDailyMinutes, setMaxDailyMinutes] = useState<number>(activeChild.maxDailyMinutes || 60);
  const [screenTimeMessage, setScreenTimeMessage] = useState<string>('');
  const { getToken } = useAppAuth();
  const [cloudTilawahSessions, setCloudTilawahSessions] = useState<Array<{ id: string; module: string; review_mode: string; surah_number: number; start_ayah: number; end_ayah: number | null; status: string; review_status: string; human_review_status: string; audio_purged_at: string | null; audio_missing: boolean; audio_chunk_index: number | null; audio_chunk_indices: number[]; human_score: number | null; human_notes: string | null; created_at: string; completed_at: string | null; chunk_count: number; average_confidence: number; alert_count: number; asr_chunk_count: number; coach_mode?: string | null; recall_mode?: string | null; next_practice?: { mode?: string; ayahs?: number[]; reason?: string; source?: string } | null; adaptive_review_plan?: Array<{ ayah: number; priority: 'critical' | 'high' | 'normal' | 'maintenance'; issueCount: number; intervalDays: number; dueAt: string; reason: string; confidence: number | null }> | null; ayah_reviews?: Array<{ ayah: number; mistakes: number; mistakeWords: number; peeks: number; peekedWords: number; timestamp: string }>; session_mistakes?: Array<{ mistakeType: string; ayah: number | null; ayahWordIndex: number | null; expectedTranscript: string | null; receivedTranscript: string | null; reviewStatus: string }>; ayah_findings?: Array<{ ayah: number; chunks: number; matched: number; missing: number; extra: number; repeated: number; substitution: number; alerts: string[]; lastConfidence: number | null }> }>>([]);
  const [adaptiveSchedule, setAdaptiveSchedule] = useState<Array<{ id: string; surah_number: number; ayah_number: number; priority: 'critical' | 'high' | 'normal' | 'maintenance'; issue_count: number; interval_days: number; due_at: string; review_status: string; repetition_count: number }>>([]);
  const [coachAyahFilter, setCoachAyahFilter] = useState<'all' | 'needs_review' | 'most_issues'>('all');
  const [expandedCoachAyah, setExpandedCoachAyah] = useState<string | null>(null);
  const [coachAudioSessionId, setCoachAudioSessionId] = useState<string | null>(null);
  const [coachAudioError, setCoachAudioError] = useState('');
  const [deletingCoachSessionId, setDeletingCoachSessionId] = useState<string | null>(null);
  const coachAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const coachAudioObjectUrlRef = React.useRef<string | null>(null);
  const coachPlaybackRequestRef = React.useRef(0);
  const stopCoachAudio = () => {
    coachPlaybackRequestRef.current += 1;
    coachAudioRef.current?.pause();
    if (coachAudioRef.current) {
      coachAudioRef.current.onended = null;
      coachAudioRef.current.onerror = null;
      coachAudioRef.current.removeAttribute('src');
      coachAudioRef.current.load();
    }
    coachAudioRef.current = null;
    if (coachAudioObjectUrlRef.current) URL.revokeObjectURL(coachAudioObjectUrlRef.current);
    coachAudioObjectUrlRef.current = null;
    setCoachAudioSessionId(null);
  };
  useEffect(() => () => {
    coachPlaybackRequestRef.current += 1;
    coachAudioRef.current?.pause();
    if (coachAudioObjectUrlRef.current) URL.revokeObjectURL(coachAudioObjectUrlRef.current);
  }, []);
  useEffect(() => { if (!isOpen) stopCoachAudio(); }, [isOpen, activeChild.id]);
  const playCoachAudio = async (sessionId: string, chunkIndices: number[]) => {
    if (coachAudioSessionId === sessionId) { stopCoachAudio(); return; }
    stopCoachAudio();
    setCoachAudioError('');
    const requestId = coachPlaybackRequestRef.current;
    const orderedIndices = chunkIndices.includes(0) ? [0] : chunkIndices.filter((index) => index > 0).sort((a, b) => a - b);
    const audio = new Audio();
    coachAudioRef.current = audio;
    const playAt = async (index: number): Promise<void> => {
      if (requestId !== coachPlaybackRequestRef.current) return;
      if (index >= orderedIndices.length) { stopCoachAudio(); return; }
      const token = await getToken();
      if (!token) throw new Error('Masuk kembali untuk mendengarkan rekaman.');
      const response = await fetch(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}/chunks/${orderedIndices[index]}/audio`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(response.status === 410 ? 'Rekaman telah dihapus setelah 3 hari.' : 'Rekaman belum dapat diputar.');
      const blob = await response.blob();
      if (requestId !== coachPlaybackRequestRef.current) return;
      if (coachAudioObjectUrlRef.current) URL.revokeObjectURL(coachAudioObjectUrlRef.current);
      const url = URL.createObjectURL(blob);
      coachAudioObjectUrlRef.current = url;
      audio.src = url;
      audio.onended = () => { void playAt(index + 1).catch((error) => { stopCoachAudio(); setCoachAudioError(error instanceof Error ? error.message : 'Rekaman berikutnya belum dapat diputar.'); }); };
      audio.onerror = () => { stopCoachAudio(); setCoachAudioError('Format rekaman tidak dapat diputar di perangkat ini.'); };
      await audio.play();
      if (requestId === coachPlaybackRequestRef.current) setCoachAudioSessionId(sessionId);
    };
    try {
      await playAt(0);
    } catch (error) {
      stopCoachAudio();
      setCoachAudioError(error instanceof Error ? error.message : 'Rekaman belum dapat diputar.');
    }
  };

  const deleteCoachSession = async (session: { id: string; review_mode: string }) => {
    if (session.review_mode !== 'family_observation') {
      setCloudTilawahError('Sesi review privat tidak dapat dihapus dari menu wali.');
      return;
    }
    if (!window.confirm('Hapus rekaman, histori Coach, dan jadwal latihan dari sesi ini? Tindakan ini tidak dapat dibatalkan.')) return;
    setDeletingCoachSessionId(session.id);
    setCloudTilawahError('');
    try {
      const token = await getToken();
      if (!token) throw new Error('Masuk kembali untuk mengelola rekaman Coach.');
      const response = await fetch(`/api/parent/children/${encodeURIComponent(activeChild.id)}/tilawah-sessions/${encodeURIComponent(session.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Rekaman Coach belum dapat dihapus.');
      stopCoachAudio();
      setCloudTilawahSessions((previous) => previous.filter((item) => item.id !== session.id));
      setCloudTilawahError('');
    } catch (error) {
      setCloudTilawahError(error instanceof Error ? error.message : 'Rekaman Coach belum dapat dihapus.');
    } finally {
      setDeletingCoachSessionId(null);
    }
  };
  const [cloudTilawahLoading, setCloudTilawahLoading] = useState(false);
  const [cloudTilawahError, setCloudTilawahError] = useState('');
  const [tilawahRecordingEnabled, setTilawahRecordingEnabled] = useState(false);
  const [tilawahRecordingBusy, setTilawahRecordingBusy] = useState(false);
  const [tilawahRecordingLoading, setTilawahRecordingLoading] = useState(false);
  const [tilawahRecordingReload, setTilawahRecordingReload] = useState(0);
  const [tilawahRecordingError, setTilawahRecordingError] = useState('');

  useEffect(() => {
    if (!isOpen || !isAuthenticated) return;
    let cancelled = false;
    setTilawahRecordingEnabled(false);
    setTilawahRecordingError('');
    setTilawahRecordingLoading(true);
    void (async () => {
      try {
        const token = await getToken();
        if (!token) {
          if (!cancelled) setTilawahRecordingEnabled(StorageService.getTilawahRecordingEnabled(activeChild.id));
          return;
        }
        const response = await fetch(`/api/parent/children/${encodeURIComponent(activeChild.id)}/tilawah-recording`, { headers: { Authorization: `Bearer ${token}` } });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Pengaturan rekaman belum dapat dimuat.');
        if (!cancelled) {
          setTilawahRecordingEnabled(payload.enabled === true);
          StorageService.setTilawahRecordingEnabled(activeChild.id, payload.enabled === true);
        }
      } catch (error) {
        if (!cancelled) setTilawahRecordingError(error instanceof Error ? error.message : 'Pengaturan rekaman belum dapat dimuat.');
      } finally {
        if (!cancelled) setTilawahRecordingLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, isAuthenticated, activeChild.id, getToken, tilawahRecordingReload]);

  const toggleTilawahRecording = async () => {
    if (tilawahRecordingBusy || tilawahRecordingLoading) return;
    setTilawahRecordingBusy(true);
    setTilawahRecordingError('');
    try {
      const enabled = !tilawahRecordingEnabled;
      const token = await getToken();
      if (token) {
        const response = await fetch(`/api/parent/children/${encodeURIComponent(activeChild.id)}/tilawah-recording`, {
          method: 'PUT', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ enabled }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Pengaturan rekaman belum tersimpan.');
      } else if (isPro) throw new Error('Masuk kembali agar izin rekaman tersimpan di server.');
      StorageService.setTilawahRecordingEnabled(activeChild.id, enabled);
      setTilawahRecordingEnabled(enabled);
    } catch (error) {
      setTilawahRecordingError(error instanceof Error ? error.message : 'Pengaturan rekaman belum tersimpan.');
    } finally {
      setTilawahRecordingBusy(false);
    }
  };

  // Synchronize fresh recordings and progress whenever dashboard opens or active child changes
  useEffect(() => {
    if (isOpen) {
      StorageService.runAutoCleanupRecordings(activeChild.id);
      setRecordings(StorageService.getRecordings(activeChild.id));
      setAyahProgress(StorageService.getAyahProgress(activeChild.id));
      setStorageStats(StorageService.getAudioStorageStats(activeChild.id));
      setStorageSettings(StorageService.getAudioStorageSettings());
      setMaxDailyMinutes(activeChild.maxDailyMinutes || 60);
    }
  }, [isOpen, activeChild.id, activeTab]);

  useEffect(() => {
    let cancelled = false;
    async function loadCloudTilawah() {
      if (!isOpen || !isPro || !activeChild.id) {
        setCloudTilawahSessions([]);
        setAdaptiveSchedule([]);
        return;
      }
      setCloudTilawahLoading(true);
      setCloudTilawahError('');
      try {
        const token = await getToken();
        if (!token) throw new Error('Sesi login belum siap.');
        const response = await fetch(`/api/parent/children/${encodeURIComponent(activeChild.id)}/tilawah-sessions`, { headers: { Authorization: `Bearer ${token}` } });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Histori Coach belum dapat dimuat.');
        if (!cancelled) setCloudTilawahSessions(payload.sessions || []);
        const scheduleResponse = await fetch(`/api/parent/children/${encodeURIComponent(activeChild.id)}/tilawah-review-schedule`, { headers: { Authorization: `Bearer ${token}` } });
        const schedulePayload = await scheduleResponse.json().catch(() => ({}));
        if (!cancelled && scheduleResponse.ok) setAdaptiveSchedule(schedulePayload.schedule || []);
      } catch (error) {
        if (!cancelled) setCloudTilawahError(error instanceof Error ? error.message : 'Histori Coach belum dapat dimuat.');
      } finally {
        if (!cancelled) setCloudTilawahLoading(false);
      }
    }
    void loadCloudTilawah();
    return () => { cancelled = true; };
  }, [isOpen, isPro, activeChild.id, getToken]);

  if (!isOpen) return null;
  const registeredChildren = childrenList.filter((child) => child.id !== 'guest-child');

  // Handle Parent PIN Verification
  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    const savedPin = StorageService.getUserAccount().pin || userAccount.pin || '2026';
    if (parentPinInput === savedPin) {
      setIsAuthenticated(true);
      setPinError('');
    } else {
      setPinError('PIN atau kata sandi wali belum sesuai. Coba lagi.');
    }
  };

  const handlePlayRecording = async (rec: AyahRecording) => {
    if (audioRef.current) audioRef.current.pause();

    if (playingRecId === rec.id) {
      setPlayingRecId(null);
      return;
    }

    const audioUrl = await AudioDatabaseService.getAudioUrl(rec.id, rec.audioDataUrl || rec.audioBlobUrl);
    if (!audioUrl) {
      setPlayingRecId(null);
      return;
    }

    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    setPlayingRecId(rec.id);
    setPlayingQariAyah(null);

    audio.play().catch(() => {});
    audio.onended = () => setPlayingRecId(null);
    audio.onerror = () => setPlayingRecId(null);
  };

  const handleOpenEvaluationForm = (rec: AyahRecording) => {
    if (evaluatingRecId === rec.id) {
      setEvaluatingRecId(null);
      return;
    }
    setEvaluatingRecId(rec.id);
    if (rec.evaluation) {
      setEvalGrade(rec.evaluation.grade || 'mumtaz');
      setEvalRole(rec.evaluation.evaluatorRole || 'parent');
      setEvaluatorName(rec.evaluation.evaluatorName || userAccount.parentName || 'Orang Tua');
      setEvalNotes(rec.evaluation.notes || '');
    } else {
      setEvalGrade('mumtaz');
      setEvalRole('parent');
      setEvaluatorName(userAccount.parentName || 'Orang Tua');
      setEvalNotes('Tuliskan hasil simakan tajwid, makhraj, kelancaran, dan tindak lanjut.');
    }
  };

  const handleSaveEvaluation = (rec: AyahRecording) => {
    const evaluation: TeacherEvaluation = {
      status: 'evaluated',
      grade: evalGrade,
      evaluatorRole: evalRole,
      evaluatorName: evaluatorName.trim() || (evalRole === 'teacher' ? 'Ustadz Pembimbing' : (userAccount.parentName || 'Orang Tua')),
      notes: evalNotes.trim(),
      evaluatedAt: new Date().toISOString(),
    };
    StorageService.updateRecordingEvaluation(activeChild.id, rec.id, evaluation);
    setRecordings(StorageService.getRecordings(activeChild.id));
    setEvaluatingRecId(null);
    setSaveToastRecId(rec.id);
    setTimeout(() => setSaveToastRecId(null), 3000);
  };

  const handlePlayQari = (surahNum: number, ayahNum: number) => {
    if (audioRef.current) audioRef.current.pause();

    if (playingQariAyah === ayahNum) {
      setPlayingQariAyah(null);
      return;
    }

    const url = getAyahAudioUrl('alafasy', surahNum, ayahNum);
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingQariAyah(ayahNum);
    setPlayingRecId(null);

    audio.play().catch(() => {});
    audio.onended = () => setPlayingQariAyah(null);
    audio.onerror = () => setPlayingQariAyah(null);
  };

  const handleDeleteRecording = (recId: string) => {
    StorageService.deleteRecording(activeChild.id, recId);
    AudioDatabaseService.deleteAudio(recId).catch(() => {});
    setRecordings(StorageService.getRecordings(activeChild.id));
    setStorageStats(StorageService.getAudioStorageStats(activeChild.id));
  };

  const handleExportData = () => {
    const data = {
      parent: userAccount,
      child: activeChild,
      recordings,
      ayahProgress,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cahaya_tahfiz_${activeChild.name}_data.json`;
    a.click();
  };

  // Weak ayahs needing parental attention
  const weakAyahs = ayahProgress.filter((a) => a.needsReview);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4 sm:pt-[calc(1rem+env(safe-area-inset-top))] sm:pb-[calc(1rem+env(safe-area-inset-bottom))] bg-black/60 backdrop-blur-xs overflow-hidden animate-in fade-in duration-200">
      <div role="dialog" aria-modal="true" aria-label="Dasbor Orang Tua" className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-5 sm:p-6 max-w-lg w-full max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain shadow-2xl relative animate-in zoom-in-95 duration-200">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Dasbor Orang Tua"
          className="sticky top-0 z-20 ml-auto flex w-11 h-11 rounded-full bg-[#EEF8FF] text-[#164C68] items-center justify-center hover:bg-slate-200 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        {/* Security Gate if not authenticated */}
        {!isAuthenticated ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-cyan-50 border border-cyan-200 text-[#08B9EF] flex items-center justify-center mx-auto text-2xl shadow-xs">
              <Lock size={30} />
            </div>

            <div>
              <h2 className="text-xl font-black text-[#164C68] font-heading">
                Verifikasi Orang Tua
              </h2>
              <p className="text-xs text-[#8C9BA7] font-medium mt-1">
                Masukkan PIN Orang Tua untuk mengakses laporan dan rekaman anak.
              </p>
            </div>

            <form onSubmit={handleVerifyPin} className="max-w-xs mx-auto space-y-3">
              <input
                type="password"
                maxLength={32}
                value={parentPinInput}
                onChange={(e) => setParentPinInput(e.target.value)}
                placeholder="PIN atau kata sandi wali"
                autoComplete="off"
                className="w-full text-center tracking-widest text-lg font-black bg-[#EEF8FF] border border-[#C9E1ED] focus:border-[#08B9EF] rounded-2xl py-3 px-4 focus:outline-none text-[#164C68]"
                autoFocus
              />
              <p className="text-left text-xs leading-relaxed text-slate-600">{!(StorageService.getUserAccount().pin || userAccount.pin) ? <>PIN awal: <strong>2026</strong>. </> : ''}Setelah masuk, ubah PIN di tab Keamanan & PIN. PIN ini hanya mengunci tampilan pada perangkat ini; keamanan akun diatur melalui Clerk.</p>

              {pinError && <p className="text-xs text-rose-500 font-bold">{pinError}</p>}

              <Button variant="primary" size="md" fullWidth type="submit">
                Buka Dashboard Orang Tua
              </Button>
            </form>
          </div>
        ) : (
          /* Authenticated Parent Dashboard */
          <div className="relative">
          <div className={`space-y-4 ${!isPro ? 'pointer-events-none select-none blur-[5px]' : ''}`}>
            {/* Header with Child Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="text-2xl">{activeChild.avatar}</span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-black text-[#164C68] font-heading" title={`Dashboard Orang Tua: ${activeChild.name}`}>
                    Dashboard Orang Tua: {activeChild.name}
                  </h2>
                  <p className="truncate text-xs text-[#8C9BA7] font-semibold" title={`${userAccount.parentName} (${userAccount.email})`}>
                    Akun: {userAccount.parentName} ({userAccount.email})
                  </p>
                </div>
              </div>

              {/* Child Switcher dropdown for parents with >1 child */}
              {registeredChildren.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={activeChild.id}
                    onChange={(e) => onSwitchChild(e.target.value)}
                    className="bg-[#EEF8FF] text-xs font-bold text-[#164C68] rounded-xl px-2 py-1 border border-[#C9E1ED]"
                  >
                    {registeredChildren.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.avatar} {c.name}
                      </option>
                    ))}
                  </select>
                  {onDeleteChild && (
                    <button
                      type="button"
                      onClick={() => setChildToDeleteConfirm(activeChild)}
                      title={`Hapus profil ${activeChild.name}`}
                      className="w-7 h-7 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Navigation Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-1 bg-[#EEF8FF] rounded-2xl border border-[#C9E1ED]">
              <button
                onClick={() => setActiveTab('summary')}
                className={`min-h-11 min-w-0 py-1.5 px-2 rounded-xl text-sm font-bold transition-all ${
                  activeTab === 'summary' ? 'bg-white text-[#164C68] shadow-xs' : 'text-[#8C9BA7]'
                }`}
              >
                Ringkasan
              </button>
              <button
                onClick={() => setActiveTab('weekly_report')}
                className={`min-h-11 min-w-0 py-1.5 px-2 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-1 ${
                  activeTab === 'weekly_report' ? 'bg-white text-[#164C68] shadow-xs' : 'text-[#8C9BA7]'
                }`}
              >
                <BarChart3 size={13} className="text-[#08B9EF]" />
                <span>Rapor Mingguan</span>
              </button>
              <button
                onClick={() => setActiveTab('recordings')}
                className={`min-h-11 min-w-0 py-1.5 px-2 rounded-xl text-sm font-bold transition-all ${
                  activeTab === 'recordings' ? 'bg-white text-[#164C68] shadow-xs' : 'text-[#8C9BA7]'
                }`}
              >
                Rekaman ({recordings.length})
              </button>
              <button
                onClick={() => setActiveTab('weak_ayahs')}
                className={`min-h-11 min-w-0 py-1.5 px-2 rounded-xl text-sm font-bold transition-all ${
                  activeTab === 'weak_ayahs' ? 'bg-white text-[#164C68] shadow-xs' : 'text-[#8C9BA7]'
                }`}
              >
                Evaluasi ({weakAyahs.length})
              </button>
              <button
                onClick={() => setActiveTab('coach')}
                className={`min-h-11 min-w-0 py-1.5 px-2 rounded-xl text-sm font-bold transition-all ${
                  activeTab === 'coach' ? 'bg-white text-[#164C68] shadow-xs' : 'text-[#8C9BA7]'
                }`}
              >
                Coach ({cloudTilawahSessions.length})
              </button>
              <button
                onClick={() => setActiveTab('privacy')}
                className={`min-h-11 min-w-0 py-1.5 px-2 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-1 ${
                  activeTab === 'privacy' ? 'bg-white text-[#164C68] shadow-xs' : 'text-[#8C9BA7]'
                }`}
              >
                <Lock size={12} />
                <span>Keamanan & PIN</span>
              </button>
              <button
                onClick={() => setActiveTab('subscription')}
                className={`min-h-11 min-w-0 py-1.5 px-2 rounded-xl text-sm font-bold transition-all ${
                  activeTab === 'subscription' ? 'bg-white text-[#164C68] shadow-xs' : 'text-[#8C9BA7]'
                }`}
              >
                Langganan
              </button>
            </div>

            {/* TAB 1: SUMMARY */}
            {activeTab === 'summary' && (() => {
              const summaryReport = WeeklyReportService.getWeeklyReport(activeChild.id, 0);

              return (
                <div className="space-y-3.5">
                  {/* Daily Memorization Duration Bar Chart */}
                  <ProgressLoadBoundary><React.Suspense fallback={<p role="status" className="min-h-60 py-4 text-center text-sm">Memuat grafik belajar…</p>}><DailyDurationBarChart
                    report={summaryReport}
                    onOpenReport={() => setActiveTab('weekly_report')}
                    title="Tren Durasi Belajar Sepekan"
                    subtitle="Waktu hafalan & murojaah harian santri (Senin – Minggu)"
                    compact={true}
                    showSummaryCards={false}
                  /></React.Suspense></ProgressLoadBoundary>

                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 bg-cyan-50 rounded-2xl border border-cyan-200">
                      <span className="text-[11px] font-bold text-cyan-800 uppercase block">Total Menit Belajar</span>
                      <span className="text-2xl font-black text-[#08B9EF] font-heading mt-1 block">
                        {summaryReport.totalMenitBelajar} Menit
                      </span>
                      <span className="text-[10px] text-cyan-700 font-semibold mt-0.5 block">
                        {summaryReport.hariAktif} dari 7 hari aktif minggu ini
                      </span>
                    </div>

                    <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200">
                      <span className="text-[11px] font-bold text-amber-800 uppercase block">Total Bintang</span>
                      <span className="text-2xl font-black text-amber-600 font-heading mt-1 block">
                        {activeChild.totalStars} ⭐
                      </span>
                      <span className="text-[10px] text-amber-700 font-semibold mt-0.5 block">
                        Streak: {activeChild.streakDays} hari berturut
                      </span>
                    </div>
                  </div>

                {/* Baseline & Tajwid/Makhraj Consistency Card (EvaluationEngine) */}
                {(() => {
                  const evalPerf = EvaluationEngine.getHistoricalPerformance(activeChild.id);
                  return (
                    <div className="p-4 bg-gradient-to-r from-teal-50 via-cyan-50 to-emerald-50 border border-teal-200 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="text-base">🎯</span>
                          <h4 className="text-xs font-black text-[#164C68] uppercase tracking-wider font-heading">
                            Histori Observasi Bacaan
                          </h4>
                        </div>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-300">
                          {evalPerf.consistencyTrend === 'improving' ? '📈 Tren Meningkat' : '⚖️ Stabil'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="bg-white/90 p-2 rounded-xl border border-teal-100">
                          <span className="text-[9px] font-bold text-slate-500 uppercase block">Kecocokan Teks</span>
                          <span className="text-sm font-black text-purple-700">{evalPerf.averageAccuracy}%</span>
                          <span className="text-[9px] text-slate-400 block">Observasi AI, bukan nilai resmi</span>
                        </div>
                        <div className="bg-white/90 p-2 rounded-xl border border-teal-100">
                          <span className="text-[9px] font-bold text-slate-500 uppercase block">Tajwid / Makhraj</span>
                          <span className="text-sm font-black text-amber-700">belum dinilai</span>
                          <span className="text-[9px] text-slate-400 block">Perlu guru / engine fonetik</span>
                        </div>
                        <div className="bg-white/90 p-2 rounded-xl border border-teal-100">
                          <span className="text-[9px] font-bold text-slate-500 uppercase block">Sesi Diamati</span>
                          <span className="text-sm font-black text-teal-700">{evalPerf.totalEvaluatedAyahs}</span>
                          <span className="text-[9px] text-slate-400 block">{evalPerf.totalEvaluatedAyahs} Ayat Dievaluasi</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="p-4 bg-white border border-[#C9E1ED] rounded-2xl space-y-2">
                  <h4 className="text-xs font-black text-[#164C68] uppercase tracking-wider">
                    Kemajuan Kurikulum Mandiri
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-[#8C9BA7]">
                      <span>Iqra & Huruf Hijaiyah:</span>
                      <strong className="text-emerald-600">80% Tuntas</strong>
                    </div>
                    <div className="flex justify-between text-[#8C9BA7]">
                      <span>Tajwid Juz 30:</span>
                      <strong className="text-cyan-600">5 Hukum Dikuasai</strong>
                    </div>
                    <div className="flex justify-between text-[#8C9BA7]">
                      <span>Kosakata Bahasa Qur'an:</span>
                      <strong className="text-purple-600">8 Kata Hafal</strong>
                    </div>
                  </div>
                </div>

                {/* Companion & Gamification Motivation Layer Status */}
                {(() => {
                  const companion = CompanionService.getCompanionData(activeChild.id);
                  const stage = getStageForXp(companion.xp);
                  const bloomedDays = (companion.gardenDays || []).filter(Boolean).length;
                  const narratorMsg = CompanionService.getCurriculumNarratorDialogue(activeChild.id);
                  const evalStage = CompanionService.evaluateMaterialStage(activeChild.id, companion);

                  return (
                    <div className="p-4 bg-gradient-to-r from-sky-50 to-cyan-50 border border-cyan-200 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="text-base">🐾</span>
                          <h4 className="text-xs font-black text-[#164C68] uppercase tracking-wider font-heading">
                            Kondisi Sahabat = Cermin Kondisi Belajar
                          </h4>
                        </div>
                        <span className="text-[10px] font-bold text-[#08B9EF] bg-white px-2 py-0.5 rounded-full border border-cyan-200">
                          Satu Bahasa Orang Tua
                        </span>
                      </div>

                      <div className="p-3 bg-white/90 rounded-xl border border-cyan-100 text-xs text-[#164C68] space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold flex items-center gap-1.5">
                            <span className="text-lg">{stage.avatarIcon}</span>
                            <span>{companion.name} ({stage.name})</span>
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            Fase: {evalStage.stage.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#556977] leading-relaxed">
                          <strong>Kunci Evolusi Nyata:</strong> {evalStage.reason}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="bg-white/80 p-2 rounded-xl border border-cyan-100 text-center">
                          <span className="text-[9px] text-[#8C9BA7] font-bold block uppercase">Energi & Hati</span>
                          <span className="font-black text-rose-600 text-sm">
                            ❤️ {companion.happiness}%
                          </span>
                        </div>
                        <div className="bg-white/80 p-2 rounded-xl border border-cyan-100 text-center">
                          <span className="text-[9px] text-[#8C9BA7] font-bold block uppercase">Kenyang (Adab)</span>
                          <span className="font-black text-amber-600 text-sm">
                            🍖 {companion.hunger}%
                          </span>
                        </div>
                        <div className="bg-white/80 p-2 rounded-xl border border-cyan-100 text-center">
                          <span className="text-[9px] text-[#8C9BA7] font-bold block uppercase">Kebun Mekar</span>
                          <span className="font-black text-emerald-600 text-sm">
                            🌿 {bloomedDays}/7 Hari
                          </span>
                        </div>
                        <div className="bg-white/80 p-2 rounded-xl border border-cyan-100 text-center">
                          <span className="text-[9px] text-[#8C9BA7] font-bold block uppercase">Level Karakter</span>
                          <span className="font-black text-cyan-700 text-sm">
                            Lvl {companion.level}
                          </span>
                        </div>
                      </div>

                      {/* Curriculum Narrator Insight */}
                      <div className="p-2.5 bg-amber-50/80 border border-amber-200 rounded-xl text-left">
                        <span className="text-[10px] font-bold text-amber-900 block mb-0.5">
                          🗣️ Yang Disuarakan Sahabat ke Santri Saat Ini:
                        </span>
                        <p className="text-[11px] text-amber-950 italic font-medium">
                          "{narratorMsg}"
                        </p>
                      </div>

                      <p className="text-[10px] text-[#8C9BA7] font-medium pt-1 border-t border-cyan-100 leading-relaxed">
                        *Prinsip Tanpa Hukuman: Sahabat Qur'an hanya mencerminkan frekuensi mengaji santri. Jika santri belum sempat belajar beberapa hari, sahabat tetap setia menunggu tanpa mengurangi skor atau materi yang sudah pernah dihafal.
                      </p>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

            {/* TAB: WEEKLY REPORT WITH RECHARTS */}
            {activeTab === 'weekly_report' && (() => {
              const report = WeeklyReportService.getWeeklyReport(activeChild.id, reportWeekOffset);

              const handleShareReport = () => {
                const text = WeeklyReportService.generateShareableSummary(report);
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(text);
                  setCopiedReport(true);
                  setTimeout(() => setCopiedReport(false), 3000);
                }
              };

              return (
                <div className="space-y-4">
                  {/* Week Selector Bar */}
                  <div className="flex items-center justify-between bg-[#EEF8FF] p-2 rounded-2xl border border-[#C9E1ED]">
                    <button
                      onClick={() => setReportWeekOffset((prev) => prev - 1)}
                      disabled={reportWeekOffset <= -2}
                      className={`p-1.5 rounded-xl border transition-all flex items-center gap-1 text-xs font-bold cursor-pointer ${
                        reportWeekOffset <= -2
                          ? 'text-slate-300 border-transparent cursor-not-allowed'
                          : 'bg-white text-[#164C68] border-[#C9E1ED] hover:bg-slate-50'
                      }`}
                    >
                      <ChevronLeft size={15} />
                      <span>Pekan Lalu</span>
                    </button>

                    <div className="text-center px-1">
                      <span className="text-xs font-black text-[#164C68] block">
                        {report.weekLabel}
                      </span>
                      <span className="text-[10px] text-[#8C9BA7]">
                        {reportWeekOffset === 0 ? 'Pekan Sedang Berjalan' : 'Arsip Pekan Lalu'}
                      </span>
                    </div>

                    <button
                      onClick={() => setReportWeekOffset((prev) => prev + 1)}
                      disabled={reportWeekOffset >= 0}
                      className={`p-1.5 rounded-xl border transition-all flex items-center gap-1 text-xs font-bold cursor-pointer ${
                        reportWeekOffset >= 0
                          ? 'text-slate-300 border-transparent cursor-not-allowed'
                          : 'bg-white text-[#164C68] border-[#C9E1ED] hover:bg-slate-50'
                      }`}
                    >
                      <span>Pekan Ini</span>
                      <ChevronRight size={15} />
                    </button>
                  </div>

                  {/* Recognition & Predicate */}
                  <div className="p-3.5 bg-gradient-to-r from-amber-500 to-orange-500 rounded-2xl text-white shadow-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold tracking-wider bg-white/20 px-2 py-0.5 rounded-full">
                        Predikat Sepekan
                      </span>
                      <span className="text-xs font-bold bg-white text-amber-900 px-2 py-0.5 rounded-full">
                        ⭐ {report.totalBintangMingguan} Bintang
                      </span>
                    </div>
                    <h4 className="text-base font-black font-heading flex items-center gap-1.5">
                      <span>{report.badgeIcon}</span>
                      <span>{report.titleBadge}</span>
                    </h4>
                    <p className="text-xs text-amber-100 font-medium leading-relaxed">
                      "{report.encouragementMessage}"
                    </p>
                  </div>

                  {/* 4 Summary Stat Metrics */}
                  <div className="grid grid-cols-4 gap-2">
                    <div className="bg-[#EEF8FF]/80 p-2 rounded-2xl border border-[#C9E1ED] text-center">
                      <span className="text-[9px] font-bold text-[#8C9BA7] uppercase block">Ziadah</span>
                      <span className="text-base font-black text-emerald-600 font-heading block mt-0.5">
                        +{report.totalAyatHafalBaru}
                      </span>
                      <span className="text-[9px] text-[#8C9BA7]">Ayat Baru</span>
                    </div>

                    <div className="bg-[#EEF8FF]/80 p-2 rounded-2xl border border-[#C9E1ED] text-center">
                      <span className="text-[9px] font-bold text-[#8C9BA7] uppercase block">Murojaah</span>
                      <span className="text-base font-black text-[#08B9EF] font-heading block mt-0.5">
                        {report.totalAyatMurojaah}
                      </span>
                      <span className="text-[9px] text-[#8C9BA7]">Ayat Diulang</span>
                    </div>

                    <div className="bg-[#EEF8FF]/80 p-2 rounded-2xl border border-[#C9E1ED] text-center">
                      <span className="text-[9px] font-bold text-[#8C9BA7] uppercase block">Mutqin</span>
                      <span className="text-base font-black text-purple-600 font-heading block mt-0.5">
                        {report.rataRataSkor}%
                      </span>
                      <span className="text-[9px] text-[#8C9BA7]">Akurasi</span>
                    </div>

                    <div className="bg-[#EEF8FF]/80 p-2 rounded-2xl border border-[#C9E1ED] text-center">
                      <span className="text-[9px] font-bold text-[#8C9BA7] uppercase block">Durasi</span>
                      <span className="text-base font-black text-amber-600 font-heading block mt-0.5">
                        {report.totalMenitBelajar}m
                      </span>
                      <span className="text-[9px] text-[#8C9BA7]">{report.hariAktif}/7 Hari</span>
                    </div>
                  </div>

                  {/* Visual Recharts Section */}
                  <ProgressLoadBoundary><React.Suspense fallback={<p role="status" className="min-h-60 py-4 text-center text-sm">Memuat grafik rapor…</p>}><WeeklyProgressCharts report={report} /></React.Suspense></ProgressLoadBoundary>

                  {/* Parent Guidance & Strengths */}
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-2 text-xs">
                    <h5 className="font-black text-emerald-900 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                      <CheckCircle2 size={14} className="text-emerald-600" />
                      Analisis Kelancaran & Rekomendasi
                    </h5>
                    <p className="text-emerald-800 text-[11px] leading-relaxed">
                      {report.parentReviewNote}
                    </p>
                    <ul className="space-y-1 text-emerald-900 text-[11px] pt-1 border-t border-emerald-200/60">
                      {report.recommendations.map((rec, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-emerald-600 font-bold shrink-0">•</span>
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Share button */}
                  <button
                    onClick={handleShareReport}
                    className="w-full py-2.5 px-3 rounded-2xl bg-[#EEF8FF] hover:bg-[#d9effc] text-[#164C68] border border-[#C9E1ED] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {copiedReport ? (
                      <>
                        <Check size={15} className="text-emerald-600" />
                        <span className="text-emerald-700 font-bold">Ringkasan Rapor Berhasil Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Share2 size={15} className="text-[#08B9EF]" />
                        <span>Salin / Bagikan Rapor Mingguan ke WhatsApp</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })()}

            {/* TAB 2: RECORDINGS & EVALUATION AUDIT */}
            {activeTab === 'recordings' && (() => {
              const pendingCount = recordings.filter((r) => !r.evaluation || r.evaluation.status === 'pending').length;
              const evaluatedCount = recordings.filter((r) => r.evaluation && r.evaluation.status === 'evaluated').length;

              const filteredRecordings = recordings.filter((r) => {
                if (recordingsFilter === 'pending') {
                  return !r.evaluation || r.evaluation.status === 'pending';
                }
                if (recordingsFilter === 'evaluated') {
                  return r.evaluation && r.evaluation.status === 'evaluated';
                }
                return true;
              });

              const quickFeedbackChips = [
                'Makhraj & tajwid sangat fasih ✨',
                'Perhatikan mad thobi\'i (2 harakat)',
                'Alhamdulillah tartil dan merdu',
                'Perlu mengulang agar lebih lancar',
                'Panjang ghunnah sudah tepat 👍',
              ];

              return (
                <div className="space-y-3">
                  {/* Storage Info & Auto Retention Control */}
                  <div className="p-3 bg-white border border-[#C9E1ED] rounded-2xl space-y-2 text-xs shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-[#164C68]">
                        <HardDrive size={14} className="text-[#08B9EF]" />
                        <span>Penyimpanan Lokal: {storageStats.totalRecordings} Rekaman ({storageStats.estimatedSizeFormatted})</span>
                      </div>
                      <span className="text-[10px] bg-slate-100 text-[#8C9BA7] px-2 py-0.5 rounded-md font-semibold">
                        Retensi: 3 Hari
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[11px] pt-1 border-t border-slate-100">
                      <span className="text-[#8C9BA7]">Audio lokal dihapus otomatis setelah 3 hari saat aplikasi dibuka.</span>
                    </div>
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-1.5 p-1 bg-white border border-[#C9E1ED] rounded-2xl shadow-2xs">
                    <button
                      onClick={() => setRecordingsFilter('all')}
                      className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        recordingsFilter === 'all'
                          ? 'bg-[#08B9EF] text-white shadow-2xs'
                          : 'text-[#8C9BA7] hover:text-[#164C68]'
                      }`}
                    >
                      Semua ({recordings.length})
                    </button>
                    <button
                      onClick={() => setRecordingsFilter('pending')}
                      className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        recordingsFilter === 'pending'
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'text-[#8C9BA7] hover:text-[#164C68]'
                      }`}
                    >
                      Menunggu ({pendingCount})
                    </button>
                    <button
                      onClick={() => setRecordingsFilter('evaluated')}
                      className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        recordingsFilter === 'evaluated'
                          ? 'bg-emerald-500 text-white shadow-2xs'
                          : 'text-[#8C9BA7] hover:text-[#164C68]'
                      }`}
                    >
                      Sudah Dinilai ({evaluatedCount})
                    </button>
                  </div>

                  {filteredRecordings.length === 0 ? (
                    <div className="text-center py-10 space-y-2">
                      <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center text-xl">
                        🎙️
                      </div>
                      <p className="text-xs font-bold text-[#8C9BA7]">
                        {recordings.length === 0
                          ? `Belum ada rekaman tersimpan untuk ${activeChild.name}.`
                          : 'Tidak ada rekaman untuk filter yang dipilih.'}
                      </p>
                    </div>
                  ) : (
                    filteredRecordings.map((rec) => {
                      const isRecPlaying = playingRecId === rec.id;
                      const isQariPlaying = playingQariAyah === rec.ayahNumber;
                      const isFormOpen = evaluatingRecId === rec.id;
                      const isEvaluated = rec.evaluation && rec.evaluation.status === 'evaluated';

                      return (
                        <div
                          key={rec.id}
                          className="p-3.5 bg-[#EEF8FF]/60 border border-[#C9E1ED] rounded-2xl space-y-2.5 transition-all hover:border-[#08B9EF]/50 shadow-2xs"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-xs font-black text-[#164C68]">
                                {rec.surahName ? `Surah ${rec.surahName}` : rec.surahNumber === 1 ? 'Surah Al-Fatihah' : rec.surahNumber === 18 ? 'Surah Al-Kahf' : 'Juz 30'} : Ayat {rec.ayahNumber}
                              </span>
                              <p className="text-[10px] text-[#8C9BA7]">
                                {new Date(rec.createdAt).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {isEvaluated ? (
                                <span
                                  className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                                    rec.evaluation?.grade === 'mumtaz'
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : rec.evaluation?.grade === 'jayyid'
                                      ? 'bg-blue-100 text-blue-800 border-blue-300'
                                      : 'bg-amber-100 text-amber-800 border-amber-300'
                                  }`}
                                >
                                  {rec.evaluation?.grade === 'mumtaz'
                                    ? '🌟 Mumtaz'
                                    : rec.evaluation?.grade === 'jayyid'
                                    ? '👍 Jayyid'
                                    : '⚠️ Perlu Latihan'}
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                                  <Clock size={10} />
                                  Menunggu Evaluasi
                                </span>
                              )}

                              <button
                                onClick={() => AudioDatabaseService.downloadAudioFile(rec)}
                                className="text-sky-500 hover:text-sky-700 p-1 transition-colors cursor-pointer"
                                title="Unduh Rekaman Audio ke Perangkat"
                              >
                                <Download size={14} />
                              </button>

                              <button
                                onClick={() => handleDeleteRecording(rec.id)}
                                className="text-rose-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                                title="Hapus Rekaman"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Student note if any */}
                          {rec.studentNote && (
                            <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-2 text-[11px] text-amber-900 flex items-start gap-1.5">
                              <span className="text-amber-600 font-bold shrink-0">💬</span>
                              <span>
                                <strong>Catatan Santri:</strong> "{rec.studentNote}"
                              </span>
                            </div>
                          )}

                          {/* Dual Audio Player */}
                          <div className="grid grid-cols-2 gap-2 pt-0.5">
                            <button
                              onClick={() => handlePlayRecording(rec)}
                              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                isRecPlaying
                                  ? 'bg-[#08B9EF] text-white border-[#08B9EF]'
                                  : 'bg-white text-[#164C68] border-[#C9E1ED] hover:bg-[#EEF8FF]'
                              }`}
                            >
                              {isRecPlaying ? <Pause size={13} /> : <Play size={13} className="fill-current" />}
                              <span>Suara Anak ({rec.durationSeconds}s)</span>
                            </button>

                            <button
                              onClick={() => handlePlayQari(rec.surahNumber, rec.ayahNumber)}
                              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                isQariPlaying
                                  ? 'bg-purple-500 text-white border-purple-600'
                                  : 'bg-white text-purple-700 border-purple-200 hover:bg-purple-50'
                              }`}
                            >
                              {isQariPlaying ? <Pause size={13} /> : <Play size={13} className="fill-current" />}
                              <span>Qari ({rec.referenceDurationSeconds}s)</span>
                            </button>
                          </div>

                          {/* AI Correction Summary */}
                          {!USTADZ_AI_SCORING_ENABLED && rec.aiCorrection && <p className="text-xs text-slate-600">Hasil AI lama belum tervalidasi dan tidak dipakai sebagai nilai resmi. Silakan tinjau rekamannya.</p>}
                          {USTADZ_AI_SCORING_ENABLED && rec.aiCorrection && (
                            <div className="p-2.5 bg-sky-50/90 border border-sky-200 rounded-xl space-y-1 text-xs">
                              <div className="flex items-center justify-between text-[10px] font-black text-[#164C68]">
                                <span className="flex items-center gap-1 text-[#08B9EF]">
                                  <Sparkles size={11} className="text-amber-500 fill-amber-500" />
                                  Observasi AI: kecocokan teks {rec.aiCorrection.scoreStatus === 'not_scored' || rec.aiCorrection.scoreStatus === 'audio_not_observable' || rec.aiCorrection.scoringStatus === 'not_scored' || !rec.aiCorrection.scoringStatus ? 'belum tersedia' : `${rec.aiCorrection.overallScore}%`} · menunggu review resmi
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  Tajwid/makhraj: belum dinilai • Kecocokan teks: {rec.aiCorrection.scoreStatus === 'not_scored' || rec.aiCorrection.scoreStatus === 'audio_not_observable' || rec.aiCorrection.scoringStatus === 'not_scored' || !rec.aiCorrection.scoringStatus ? 'belum tersedia' : `${rec.aiCorrection.accuracyScore}%`}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-700 italic">
                                "{rec.aiCorrection.feedback}"
                              </p>
                            </div>
                          )}

                          {/* Teacher / Parent Evaluation Card if already evaluated */}
                          {isEvaluated && !isFormOpen && (
                            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-extrabold text-emerald-900 text-[10px] uppercase tracking-wider flex items-center gap-1">
                                  <CheckCircle2 size={12} className="text-emerald-600" />
                                  Evaluasi {rec.evaluation?.evaluatorRole === 'teacher' ? 'Ustadz / Guru' : 'Orang Tua'}:
                                </span>
                                <span className="text-[10px] text-emerald-700 font-semibold">
                                  {rec.evaluation?.evaluatorName}
                                </span>
                              </div>
                              <p className="text-[11px] text-emerald-900 italic">
                                "{rec.evaluation?.notes || 'Bagus dan lancar.'}"
                              </p>
                            </div>
                          )}

                          {/* Toggle Evaluation Form Button */}
                          <div className="pt-1 flex items-center justify-between border-t border-slate-100">
                            <button
                              onClick={() => handleOpenEvaluationForm(rec)}
                              className="text-xs font-bold text-[#08B9EF] hover:text-[#0693bd] flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare size={13} />
                              <span>{isEvaluated ? 'Ubah Catatan & Nilai Guru/Orang Tua' : 'Beri Nilai & Evaluasi Guru/Orang Tua ✍️'}</span>
                              {isFormOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            </button>

                            {saveToastRecId === rec.id && (
                              <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                                <Check size={13} /> Tersimpan!
                              </span>
                            )}
                          </div>

                          {/* Evaluation Form */}
                          {isFormOpen && (
                            <div className="p-3 bg-white border border-emerald-200 rounded-2xl space-y-2.5 animate-in fade-in duration-150">
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <div>
                                  <label className="text-[10px] font-bold text-[#8C9BA7] block mb-1">
                                    Peran Penilai:
                                  </label>
                                  <div className="flex gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEvalRole('parent');
                                        setEvaluatorName(userAccount.parentName || 'Orang Tua');
                                      }}
                                      className={`flex-1 py-1 rounded-lg font-bold text-[10px] border cursor-pointer ${
                                        evalRole === 'parent'
                                          ? 'bg-emerald-600 text-white border-emerald-600'
                                          : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                                      }`}
                                    >
                                      Orang Tua
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEvalRole('teacher');
                                        setEvaluatorName('Ustadz Pembimbing');
                                      }}
                                      className={`flex-1 py-1 rounded-lg font-bold text-[10px] border cursor-pointer ${
                                        evalRole === 'teacher'
                                          ? 'bg-purple-600 text-white border-purple-600'
                                          : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                                      }`}
                                    >
                                      Ustadz/Guru
                                    </button>
                                  </div>
                                </div>

                                <div>
                                  <label className="text-[10px] font-bold text-[#8C9BA7] block mb-1">
                                    Nama Penilai:
                                  </label>
                                  <input
                                    type="text"
                                    value={evaluatorName}
                                    onChange={(e) => setEvaluatorName(e.target.value)}
                                    className="w-full bg-[#EEF8FF] border border-[#C9E1ED] rounded-lg px-2 py-1 text-xs font-bold text-[#164C68]"
                                  />
                                </div>
                              </div>

                              {/* Predikat */}
                              <div>
                                <label className="text-[10px] font-bold text-[#8C9BA7] block mb-1">
                                  Predikat Kelulusan Ayat:
                                </label>
                                <div className="grid grid-cols-3 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEvalGrade('mumtaz')}
                                    className={`py-1 rounded-xl text-[10px] font-black border cursor-pointer ${
                                      evalGrade === 'mumtaz'
                                        ? 'bg-emerald-500 text-white border-emerald-600'
                                        : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                                    }`}
                                  >
                                    🌟 Mumtaz
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEvalGrade('jayyid')}
                                    className={`py-1 rounded-xl text-[10px] font-black border cursor-pointer ${
                                      evalGrade === 'jayyid'
                                        ? 'bg-blue-500 text-white border-blue-600'
                                        : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                                    }`}
                                  >
                                    👍 Jayyid
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEvalGrade('perlu_ulang')}
                                    className={`py-1 rounded-xl text-[10px] font-black border cursor-pointer ${
                                      evalGrade === 'perlu_ulang'
                                        ? 'bg-amber-500 text-white border-amber-600'
                                        : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                                    }`}
                                  >
                                    🔄 Perlu Latihan
                                  </button>
                                </div>
                              </div>

                              {/* Feedback notes */}
                              <div>
                                <label className="text-[10px] font-bold text-[#8C9BA7] block mb-1">
                                  Catatan Evaluasi Tajwid & Makhraj:
                                </label>
                                <div className="flex flex-wrap gap-1 mb-1">
                                  {quickFeedbackChips.map((t, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setEvalNotes((prev) => (prev ? `${prev}. ${t}` : t))}
                                      className="text-[9px] font-semibold bg-slate-100 hover:bg-slate-200 text-[#164C68] px-1.5 py-0.5 rounded border border-slate-200"
                                    >
                                      + {t}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={2}
                                  value={evalNotes}
                                  onChange={(e) => setEvalNotes(e.target.value)}
                                  placeholder="Tuliskan catatan tajwid, apresiasi, atau saran..."
                                  className="w-full bg-[#EEF8FF] border border-[#C9E1ED] rounded-xl p-2 text-xs font-semibold text-[#164C68]"
                                />
                              </div>

                              {/* Form action buttons */}
                              <div className="flex gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setEvaluatingRecId(null)}
                                  className="flex-1 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-[#8C9BA7] hover:bg-slate-200 cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEvaluation(rec)}
                                  className="flex-1 py-1.5 rounded-xl text-xs font-black bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                                >
                                  <Check size={14} />
                                  <span>Simpan Evaluasi 💾</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })()}

            {/* TAB 3: EVALUATION & WEAK AYAHS */}
            {activeTab === 'coach' && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div><h3 className="font-black text-[#164C68]">Rekaman Coach untuk keluarga</h3><p className="mt-1 text-xs leading-relaxed text-[#5F7890]">Di sini orang tua dapat memutar ulang bacaan anak dan melihat petunjuk latihan. Rekaman Coach tersimpan maksimal 3 hari dan bisa dihapus kapan saja dari daftar ini untuk segera membersihkan audio serta histori server. Ini bukan nilai hafalan dan tidak otomatis dikirim ke guru.</p></div>
                  </div>
                  <button type="button" onClick={() => setActiveTab('privacy')} className="mt-3 rounded-xl bg-cyan-700 px-3 py-2 text-xs font-bold text-white">Atur izin rekam</button>
                </div>
                {adaptiveSchedule.length > 0 && <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950"><b>Jadwal murajaah berikutnya</b><p className="mt-1 text-indigo-800">Terbentuk dari beberapa sesi Coach dan berubah setelah review guru. Ini rekomendasi latihan, bukan nilai otomatis.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{adaptiveSchedule.slice(0, 6).map((item) => <div key={item.id} className="rounded-xl bg-white px-3 py-2"><b>Surah {item.surah_number} · ayat {item.ayah_number}</b><div className="mt-1 text-[11px] text-indigo-700">{item.priority} · {item.interval_days} hari · {new Date(item.due_at).toLocaleDateString('id-ID')}</div></div>)}</div></div>}
                {cloudTilawahSessions.length > 0 && (() => {
                  const latest = cloudTilawahSessions[0];
                  const previous = cloudTilawahSessions.slice(1).find((item) => item.surah_number === latest.surah_number && item.module === latest.module);
                  return <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2"><div><b className="text-indigo-950">Ringkasan perkembangan Coach</b><p className="mt-1 text-indigo-800">Bandingkan sesi terbaru dengan sesi sebelumnya pada surah yang sama. Ini observasi latihan, bukan nilai resmi.</p></div><BarChart3 size={18} className="text-indigo-600" /></div>
                    <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => setCoachAyahFilter('all')} aria-pressed={coachAyahFilter === 'all'} className={`min-h-10 rounded-xl px-3 py-2 font-bold ${coachAyahFilter === 'all' ? 'bg-indigo-700 text-white' : 'bg-white text-indigo-800'}`}>Semua ayat</button><button type="button" onClick={() => setCoachAyahFilter('needs_review')} aria-pressed={coachAyahFilter === 'needs_review'} className={`min-h-10 rounded-xl px-3 py-2 font-bold ${coachAyahFilter === 'needs_review' ? 'bg-amber-600 text-white' : 'bg-white text-amber-800'}`}>Perlu diulang</button><button type="button" onClick={() => setCoachAyahFilter('most_issues')} aria-pressed={coachAyahFilter === 'most_issues'} className={`min-h-10 rounded-xl px-3 py-2 font-bold ${coachAyahFilter === 'most_issues' ? 'bg-rose-600 text-white' : 'bg-white text-rose-800'}`}>Temuan terbanyak</button></div>
                    {previous ? <p className="mt-3 text-indigo-900">Sesi terbaru: {latest.alert_count} peringatan urutan · kecocokan posisi {(Number(latest.average_confidence || 0) * 100).toFixed(0)}%. Sebelumnya: {previous.alert_count} · {(Number(previous.average_confidence || 0) * 100).toFixed(0)}%.</p> : <p className="mt-3 text-indigo-900">Belum ada sesi sebelumnya pada surah yang sama untuk dibandingkan.</p>}
                  </div>;
                })()}
                {cloudTilawahError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">{cloudTilawahError}</div>}
                {coachAudioError && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{coachAudioError}</p>}
                {cloudTilawahLoading ? (
                  <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Memuat rekaman anak…</div>
                ) : cloudTilawahSessions.length === 0 ? (
                  <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Belum ada latihan Coach dalam tiga hari terakhir untuk {activeChild.name}. Rekaman baru muncul di sini setelah orang tua mengizinkan rekam dan sesi selesai.</div>
                ) : cloudTilawahSessions.map((session) => (
                  <div key={session.id} className="rounded-2xl border border-[#C9E1ED] bg-white p-4 shadow-2xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <b className="text-sm text-[#164C68]">Surah {session.surah_number} · {session.end_ayah === session.start_ayah ? `ayat ${session.start_ayah}` : session.end_ayah ? `ayat ${session.start_ayah}–${session.end_ayah}` : `mulai ayat ${session.start_ayah}`}</b>
                        <p className="mt-1 text-[11px] text-[#8C9BA7]">{new Date(session.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} · {session.module === 'hafalan' ? 'Latihan hafalan' : 'Latihan tilawah'}</p>
                        {(session.coach_mode || session.recall_mode) && <p className="mt-1 text-[11px] font-semibold text-cyan-700">{session.coach_mode === 'search' ? 'Cari posisi' : session.coach_mode === 'test' ? 'Uji hafalan' : 'Ikuti bacaan'}{session.recall_mode && session.recall_mode !== 'visible' ? ` · teks ${session.recall_mode === '0%' ? 'disembunyikan' : 'sebagian'}` : ''}</p>}
                      </div>
                      <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">
                        {session.human_review_status === 'approved' ? 'Review privat disahkan' : session.human_review_status === 'needs_revision' ? 'Review privat: ulangi' : 'Latihan keluarga'}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-slate-600">{session.audio_chunk_index != null && !session.audio_missing && !session.audio_purged_at ? 'Dengarkan kembali bersama anak dan cocokkan bagian yang ditandai dengan mushaf.' : 'Audio tidak lagi tersedia. Latihan keluarga dapat dibuat lagi dari mushaf.'}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {session.audio_chunk_index != null && !session.audio_missing && !session.audio_purged_at && (
                        <button type="button" onClick={() => void playCoachAudio(session.id, session.audio_chunk_indices || [session.audio_chunk_index!])} className="inline-flex items-center gap-2 rounded-xl bg-cyan-700 px-3 py-2 text-xs font-bold text-white">
                          {coachAudioSessionId === session.id ? <Pause size={14} /> : <Play size={14} />}
                          {coachAudioSessionId === session.id ? 'Hentikan rekaman' : 'Dengarkan rekaman'}
                        </button>
                      )}
                      {session.review_mode === 'family_observation' && (
                        <button
                          type="button"
                          onClick={() => void deleteCoachSession(session)}
                          disabled={deletingCoachSessionId === session.id}
                          className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50"
                          title="Hapus audio dan histori Coach dari server"
                        >
                          <Trash2 size={14} />
                          {deletingCoachSessionId === session.id ? 'Menghapus…' : 'Hapus histori'}
                        </button>
                      )}
                    </div>
                    {session.human_notes && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600"><b>Catatan review privat:</b> {session.human_notes}{session.human_score != null ? ` · Nilai ${session.human_score}/100` : ''}</p>}
                    <details className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                      <summary className="cursor-pointer font-bold">Lihat rincian pengamatan mesin</summary>
                      <p className="mt-2">{session.chunk_count} bagian audio diterima · {session.asr_chunk_count} bagian dianalisis · {session.alert_count} petunjuk urutan. Pengamatan ini tidak menjadi nilai hafalan.</p>
                      {session.ayah_findings?.length ? (
                        <div className="mt-3 space-y-2">
                          <p className="font-bold text-[#164C68]">Temuan per ayat</p>
                          <div className="flex flex-wrap gap-2">
                            {(coachAyahFilter === 'most_issues'
                              ? [...session.ayah_findings].sort((a, b) => (b.missing + b.extra + b.repeated + b.substitution + b.alerts.length) - (a.missing + a.extra + a.repeated + a.substitution + a.alerts.length))
                              : session.ayah_findings
                            ).filter((finding) => coachAyahFilter !== 'needs_review' || finding.missing + finding.extra + finding.repeated + finding.substitution + finding.alerts.length > 0).slice(0, 12).map((finding) => {
                              const issueCount = finding.missing + finding.extra + finding.repeated + finding.substitution;
                              const label = issueCount > 0 ? `${issueCount} kata perlu dicek` : finding.alerts.length ? 'urutan perlu dicek' : 'selaras';
                              const findingKey = `${session.id}:${finding.ayah}`;
                              return <div key={findingKey} className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${issueCount > 0 || finding.alerts.length ? 'border-amber-200 bg-amber-100 text-amber-800' : 'border-emerald-200 bg-emerald-100 text-emerald-800'}`}><button type="button" onClick={() => { setExpandedCoachAyah(expandedCoachAyah === findingKey ? null : findingKey); void handlePlayQari(session.surah_number, finding.ayah); }} className="min-h-9 text-left underline-offset-2 hover:underline">Ayat {finding.ayah}: {label}</button>{expandedCoachAyah === findingKey && <div className="mt-1 border-t border-current/20 pt-1 text-[10px] font-semibold">Cocok {finding.matched} · hilang {finding.missing} · tambahan {finding.extra} · diulang {finding.repeated} · berbeda {finding.substitution}{finding.lastConfidence != null ? ` · keyakinan posisi ${(finding.lastConfidence * 100).toFixed(0)}%` : ''}<br />Audio Qari diputar sebagai bantuan membuka ulang ayat ini.{onOpenTilawahAyah && <button type="button" onClick={() => { onClose(); onOpenTilawahAyah(session.surah_number, finding.ayah); }} className="mt-2 min-h-9 rounded-lg bg-cyan-700 px-2 py-1 text-[10px] font-black text-white">Latih ayat ini lagi</button>}</div>}</div>;
                            })}
                          </div>
                          {session.ayah_findings.length > 12 && <p className="text-[11px] text-slate-500">Menampilkan maksimal 12 ayat sesuai filter; rincian lengkap tetap tersimpan di server.</p>}
                          {coachAyahFilter === 'needs_review' && !session.ayah_findings.some((finding) => finding.missing + finding.extra + finding.repeated + finding.substitution + finding.alerts.length > 0) && <p className="text-[11px] text-slate-500">Tidak ada ayat yang memiliki temuan pada sesi ini.</p>}
                        </div>
                      ) : <p className="mt-2 text-slate-500">Belum ada temuan per ayat dari sesi ini.</p>}
                      {session.next_practice && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-[11px] font-semibold text-amber-900"><b>Latihan berikutnya:</b> {session.next_practice.ayahs?.length ? `ulang ayat ${session.next_practice.ayahs.join(', ')}` : 'ulangi dengan tempo nyaman'}{session.next_practice.reason ? ` — ${session.next_practice.reason}` : ''}</p>}
                      {session.adaptive_review_plan?.length ? <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 p-2 text-[11px] text-indigo-900"><b>Rencana murajaah adaptif</b><p className="mt-1">Urutan ini berasal dari observasi sesi, bukan nilai resmi. Guru atau orang tua dapat mengubah keputusan latihan.</p><div className="mt-2 flex flex-wrap gap-1.5">{session.adaptive_review_plan.slice(0, 5).map((item) => <span key={`${session.id}:adaptive:${item.ayah}`} className={`rounded-lg px-2 py-1 font-bold ${item.priority === 'critical' ? 'bg-rose-100 text-rose-800' : item.priority === 'high' ? 'bg-amber-100 text-amber-800' : 'bg-white text-indigo-800'}`}>Ayat {item.ayah} · {item.intervalDays} hari</span>)}</div></div> : null}
                      {session.ayah_reviews?.length ? <p className="mt-2 text-[11px] text-slate-500">Riwayat per ayat: {session.ayah_reviews.filter((review) => review.mistakes > 0).length} ayat memiliki temuan · {session.ayah_reviews.reduce((total, review) => total + review.peeks, 0)} bantuan kata dibuka.</p> : null}
                      {session.session_mistakes?.length ? <p className="mt-1 text-[11px] text-slate-500">Bukti tersimpan: {session.session_mistakes.filter((mistake) => mistake.mistakeType !== 'peeked_words').length} temuan kata · {session.session_mistakes.filter((mistake) => mistake.mistakeType === 'peeked_words').length} bantuan. Semua berstatus observasi.</p> : null}
                    </details>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'weak_ayahs' && (
              <div className="space-y-3">
                {weakAyahs.length === 0 ? (
                  <div className="text-center py-8 space-y-2">
                    <CheckCircle2 size={36} className="text-emerald-500 mx-auto" />
                    <p className="text-xs font-bold text-emerald-800">
                      Alhamdulillah! Tidak ada ayat yang tergolong lemah saat ini.
                    </p>
                  </div>
                ) : (
                  weakAyahs.map((w, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-2xl flex items-center justify-between"
                    >
                      <div>
                        <span className="text-xs font-black text-[#164C68]">
                          Surah {w.surahNumber === 1 ? 'Al-Fatihah' : w.surahNumber === 18 ? 'Al-Kahf' : 'Juz 30'} : Ayat {w.ayahNumber}
                        </span>
                        <p className="text-[11px] text-amber-800 mt-0.5 font-medium">
                          Skor Terakhir: {w.scoreStatus === 'observed' ? `${w.score}%` : 'Belum dinilai'} • Perlu Murojaah Terarah
                        </p>
                      </div>

                      <button
                        onClick={() => handlePlayQari(w.surahNumber, w.ayahNumber)}
                        className="px-3 py-1.5 bg-white border border-amber-300 rounded-xl text-xs font-bold text-amber-800 hover:bg-amber-100 flex items-center gap-1"
                      >
                        <Play size={12} className="fill-current" />
                        <span>Dengar Qari</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 4: KEAMANAN, PRIVASI & PENGATURAN PIN ORANG TUA */}
            {activeTab === 'privacy' && (
              <div className="space-y-4 text-sm text-left">
                {isPro && <div className="rounded-2xl border border-cyan-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div><h4 className="font-black text-[#164C68]">Izin rekam Coach Tilawah · {activeChild.name}</h4><p className="mt-1 text-slate-600">Awalnya mati. Aktifkan bila ingin anak merekam untuk latihan dan orang tua mendengarkan hasilnya. Audio tidak dapat diakses setelah 3 hari; berkasnya dibersihkan terjadwal. Rekaman biasa tidak masuk antrean guru.</p></div>
                    <button type="button" role="switch" aria-checked={tilawahRecordingEnabled} aria-label={`Izin rekam Coach Tilawah untuk ${activeChild.name}`} disabled={tilawahRecordingBusy || tilawahRecordingLoading || Boolean(tilawahRecordingError)} onClick={() => void toggleTilawahRecording()} className={`shrink-0 rounded-full px-4 py-2 font-black text-white disabled:opacity-50 ${tilawahRecordingEnabled ? 'bg-emerald-600' : 'bg-slate-500'}`}>{tilawahRecordingLoading ? 'Memuat…' : tilawahRecordingBusy ? 'Menyimpan…' : tilawahRecordingEnabled ? 'Aktif' : 'Mati'}</button>
                  </div>
                  {tilawahRecordingError && <p role="alert" className="mt-2 text-rose-700">{tilawahRecordingError} <button type="button" onClick={() => setTilawahRecordingReload((value) => value + 1)} className="underline">Coba lagi</button></p>}
                  <p className="mt-2 text-slate-500">Review guru privat 1-on-1 adalah layanan terpisah dan belum termasuk dalam Coach PRO.</p>
                </div>}
                {/* Form Ubah PIN Orang Tua */}
                <div className="p-4 bg-gradient-to-r from-cyan-50 to-blue-50 rounded-2xl border border-cyan-200 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-[#164C68] text-white flex items-center justify-center shadow-xs">
                      <Lock size={16} />
                    </div>
                    <div>
                      <h4 className="font-black text-[#164C68] text-xs font-heading">
                        Atur / Ganti Password & PIN Keamanan Orang Tua
                      </h4>
                      <p className="text-[10px] text-slate-500">
                        PIN ini hanya mengunci tampilan dasbor di perangkat ini. Gunakan pengaturan keamanan akun untuk melindungi login.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">
                          Password/PIN Baru (min. 4 karakter):
                        </label>
                        <input
                          type="password"
                          maxLength={12}
                          value={newPinInput}
                          onChange={(e) => {
                            setNewPinInput(e.target.value);
                            setPinChangeError('');
                          }}
                          placeholder="Misal: 2026 atau sandi"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-center tracking-widest font-mono font-bold text-xs bg-white focus:border-[#08B9EF] outline-hidden"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-600 block mb-1">
                          Konfirmasi Password/PIN:
                        </label>
                        <input
                          type="password"
                          maxLength={12}
                          value={confirmPinInput}
                          onChange={(e) => {
                            setConfirmPinInput(e.target.value);
                            setPinChangeError('');
                          }}
                          placeholder="Ketik ulang password/PIN"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-center tracking-widest font-mono font-bold text-xs bg-white focus:border-[#08B9EF] outline-hidden"
                        />
                      </div>
                    </div>

                    {pinChangeError && (
                      <p className="text-xs text-rose-500 font-bold">{pinChangeError}</p>
                    )}

                    {pinChangeSuccess && (
                      <div className="p-2 bg-emerald-100 border border-emerald-300 rounded-xl text-emerald-800 text-xs font-bold text-center">
                        {pinChangeSuccess}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (!newPinInput.trim() || newPinInput.trim().length < 4) {
                          setPinChangeError('Password/PIN minimal 4 karakter.');
                          return;
                        }
                        if (newPinInput !== confirmPinInput) {
                          setPinChangeError('Konfirmasi Password/PIN tidak cocok.');
                          return;
                        }
                        StorageService.updateParentPin(newPinInput);
                        setPinChangeSuccess('✅ Password & PIN Keamanan Orang Tua berhasil disimpan!');
                        setNewPinInput('');
                        setConfirmPinInput('');
                        setTimeout(() => setPinChangeSuccess(''), 3500);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#164C68] hover:bg-[#113a50] text-white font-black text-xs cursor-pointer shadow-xs transition-all"
                    >
                      Simpan Password / PIN Baru
                    </button>
                  </div>
                </div>

                {/* Info Keamanan Privasi Rekaman */}
                <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="font-black text-indigo-950">Batas waktu belajar anak</h4>
                      <p className="text-[10px] text-indigo-700">Fitur PRO. Aplikasi menghitung sesi belajar harian di perangkat ini.</p>
                    </div>
                    <Clock size={18} className="text-indigo-600" />
                  </div>
                  {isPro ? (
                    <div className="flex items-center gap-2">
                      <input type="number" min={15} max={480} step={5} value={maxDailyMinutes} onChange={(e) => setMaxDailyMinutes(Math.max(15, Math.min(480, Number(e.target.value) || 15)))} className="w-24 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-center font-black text-indigo-950" />
                      <span className="text-xs font-bold text-indigo-800">menit per hari</span>
                      <button type="button" onClick={() => { StorageService.updateChild(activeChild.id, { maxDailyMinutes }); setScreenTimeMessage('Batas waktu belajar berhasil disimpan.'); setTimeout(() => setScreenTimeMessage(''), 2500); }} className="ml-auto rounded-xl bg-indigo-700 px-3 py-2 text-xs font-black text-white">Simpan</button>
                    </div>
                  ) : (
                    <button type="button" onClick={onOpenUpgrade} className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-amber-950">Upgrade untuk mengatur batas waktu</button>
                  )}
                  <p className="text-[10px] font-bold text-indigo-700">Terpakai hari ini: {StorageService.getDailyStudyMinutes(activeChild.id)} menit {screenTimeMessage && `• ${screenTimeMessage}`}</p>
                </div>

                {/* Info Keamanan Privasi Rekaman */}
                <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-1">
                  <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <ShieldCheck size={16} /> Keamanan & Perlindungan Privasi Anak
                  </span>
                  <p className="text-emerald-800 leading-relaxed text-[11px]">
                    Seluruh rekaman suara anak disimpan secara lokal & terenkripsi di perangkat ini dan hanya dapat diakses melalui verifikasi PIN orang tua terdaftar.
                  </p>
                </div>

                {/* Ekspor Salinan Data */}
                <div className="space-y-2 pt-1">
                  <Button
                    variant="outline"
                    size="md"
                    fullWidth
                    onClick={handleExportData}
                    icon={<Download size={16} />}
                  >
                    Ekspor Salinan Data Anak (JSON)
                  </Button>
                </div>
              </div>
            )}

            {/* TAB 5: SUBSCRIPTION, TOKENS & AI GOVERNANCE */}
            {activeTab === 'subscription' && (
              <div className="space-y-3.5 text-sm text-left">
                {/* Plan Card */}
                <div className="p-4 bg-gradient-to-r from-cyan-50 via-sky-50 to-blue-50 border border-cyan-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">👑</span>
                      <div>
                        <span className="font-black text-[#164C68] text-sm font-heading block">
                          {StorageService.isProAccount(userAccount) ? 'Cahaya Tahfiz Premium PRO' : 'Paket Cahaya Tahfiz Free'}
                        </span>
                        <span className="text-[10px] text-slate-500 font-semibold">
                          Status: {StorageService.isProAccount(userAccount) ? 'Aktif Penuh' : 'Akses Dasar'}
                        </span>
                      </div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                      StorageService.isProAccount(userAccount) ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-slate-100 text-slate-700'
                    }`}>
                      {StorageService.isProAccount(userAccount) ? 'PRO' : 'FREE'}
                    </span>
                  </div>
                  <p className="text-slate-600 font-medium leading-relaxed text-[11px]">
                    {StorageService.isProAccount(userAccount)
                      ? 'Coach Tilawah tersedia untuk latihan keluarga. Rekaman baru disimpan bila orang tua memberi izin, lalu dihapus sesuai kebijakan tiga hari. Review guru privat merupakan layanan terpisah.'
                      : 'Paket dasar gratis mencakup surat-surat pilihan, rekaman lokal, dan 1x uji coba koreksi AI/hari.'}
                  </p>
                  <div className="text-[11px] text-[#164C68] font-bold pt-1 border-t border-cyan-100 flex items-center justify-between">
                    <span>{!isPro ? 'Akun Free' : subscriptionLoading ? 'Memeriksa masa aktif langganan…' : activeSubscription?.is_current ? `Aktif sampai ${activeSubscription.ends_at ? new Date(activeSubscription.ends_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : 'tanpa batas waktu'}` : activeSubscription ? 'Paket terakhir tidak aktif; periksa riwayat pembayaran' : 'Tanggal akhir belum tercatat di server'}</span>
                  </div>
                  {isPro && activeSubscription && <p className="text-[11px] text-slate-600">Paket dibeli: {activeSubscription.plan_key.replaceAll('_', ' ')} · sumber {activeSubscription.provider}.</p>}
                </div>

                {/* AI Token & Quota Balance Card */}
                <div className="p-4 bg-gradient-to-r from-amber-50/70 via-orange-50/50 to-yellow-50/70 border border-amber-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
                        <Coins size={16} />
                      </div>
                      <div>
                        <h4 className="font-black text-amber-950 text-xs">
                          Saldo Token & Kuota AI Guru
                        </h4>
                        <p className="text-[10px] text-amber-800">
                          Observasi kecocokan bacaan berbasis teks; tajwid/makhraj belum dinilai otomatis
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTokenModalOpen(true)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs shadow-xs cursor-pointer flex items-center gap-1 transition-all"
                    >
                      <Coins size={13} />
                      <span>Top-Up Token</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-center">
                    <div className="p-2.5 bg-white/90 rounded-xl border border-amber-200">
                      <span className="text-[10px] font-bold text-slate-500 block">Kuota AI Harian</span>
                      <span className="text-sm font-black text-[#164C68]">
                        {StorageService.getDailyAiUsageCount(activeChild.id)} / {StorageService.isProAccount(userAccount) ? 20 : 1}
                      </span>
                      <span className="text-[9px] text-slate-400 block">Reset otomatis tiap hari</span>
                    </div>
                    <div className="p-2.5 bg-white/90 rounded-xl border border-amber-200">
                      <span className="text-[10px] font-bold text-slate-500 block">Saldo Token Tambahan</span>
                      <span className="text-sm font-black text-amber-600">
                        {userAccount.aiTokensBalance || 0} Token
                      </span>
                      <span className="text-[9px] text-slate-400 block">Tanpa kedaluwarsa</span>
                    </div>
                  </div>
                </div>

                {/* BYOK: Bring Your Own Key */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Key size={16} className="text-[#08B9EF]" />
                    <h4 className="font-black text-[#164C68] text-xs">
                      Opsi Lanjutan: Gunakan Google Gemini API Key Sendiri
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Bagi ustadz, sekolah, atau orang tua yang memiliki akun Google, Anda dapat membuat Google Gemini API Key gratis di Google AI Studio. Jika diisi, permintaan dapat memakai kuota provider Anda sendiri dan tidak memotong kuota aplikasi.
                  </p>
                  <div className="space-y-1.5">
                    <input
                      type="password"
                      value={byokInput}
                      onChange={(e) => setByokInput(e.target.value)}
                      placeholder="Masukkan AIzaSy... (kosongkan untuk pakai server)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono bg-white focus:border-[#08B9EF] outline-hidden"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          StorageService.setCustomGeminiApiKey(byokInput);
                          setByokMessage('✅ API Key berhasil disimpan!');
                          setTimeout(() => setByokMessage(''), 3000);
                        }}
                        className="py-1.5 px-3 rounded-lg bg-[#164C68] hover:bg-[#113a50] text-white font-bold text-xs cursor-pointer transition-all"
                      >
                        Simpan Key
                      </button>
                      {userAccount.customGeminiApiKey && (
                        <button
                          type="button"
                          onClick={() => {
                            setByokInput('');
                            StorageService.setCustomGeminiApiKey('');
                            setByokMessage('API Key dihapus (kembali ke kuota server).');
                            setTimeout(() => setByokMessage(''), 3000);
                          }}
                          className="py-1.5 px-2.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                      {byokMessage && (
                        <span className="text-xs text-emerald-700 font-bold">{byokMessage}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          {!isPro && (
            <div className="absolute inset-0 z-10 flex items-center justify-center p-5">
              <div className="pointer-events-auto max-w-xs rounded-3xl border-2 border-amber-300 bg-white/95 p-5 text-center shadow-2xl">
                <Crown className="mx-auto mb-2 text-amber-500" size={30} />
                <h3 className="font-black text-[#164C68]">Laporan wali adalah fitur PRO</h3>
                <p className="mt-1 text-xs font-medium text-slate-500">Dashboard tetap bisa dibuka, tetapi detail progres, rekaman, dan analitik dikunci agar data anak tetap terlindungi.</p>
                <button type="button" onClick={onOpenUpgrade} className="mt-3 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-amber-950">Upgrade ke PRO</button>
              </div>
            </div>
          )}
          </div>
        )}

        {/* Top-Up AI Token Modal */}
        {isTokenModalOpen && (
          <AiTokenTopupModal
            isOpen={isTokenModalOpen}
            onClose={() => setIsTokenModalOpen(false)}
            userAccount={userAccount}
            onSuccess={() => {
              // Refresh
            }}
          />
        )}

        {/* Child Deletion Confirmation Modal */}
        {childToDeleteConfirm && (
          <div className="fixed inset-0 z-60 bg-black/60 flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl p-5 max-w-xs w-full text-center space-y-3 shadow-2xl border-2 border-rose-300 animate-in zoom-in-95">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <Trash2 size={22} />
              </div>
              <h4 className="font-heading font-black text-slate-800 text-sm">
                Hapus Profil {childToDeleteConfirm.name}?
              </h4>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                Riwayat hafalan, rekaman suara, dan bintang santri ini akan dihapus permanen dari perangkat.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setChildToDeleteConfirm(null)}
                  className="py-2.5 px-3 rounded-xl border border-slate-300 font-bold text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idToDelete = childToDeleteConfirm.id;
                    setChildToDeleteConfirm(null);
                    onDeleteChild?.(idToDelete);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-xs"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
