import React, { useState, useEffect, useRef } from 'react';
import { USTADZ_AI_SCORING_ENABLED } from '../../config/recitationAvailability';
import {
  X,
  Play,
  Pause,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  Award,
  MessageSquare,
  Volume2,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  HardDrive,
  ExternalLink,
  ShieldAlert,
  RotateCcw,
  Layers,
  Settings2,
  Info,
  Star,
} from 'lucide-react';
import { AyahRecording, TeacherEvaluation, EvaluationGrade } from '../../types';
import { StorageService } from '../../services/storageService';
import { AudioDatabaseService } from '../../services/audioDatabaseService';
import { getAyahAudioUrl } from '../../data/recitersData';
import { EvaluationEngine } from '../../services/evaluationEngine';
import { GlobalAudioManager } from '../../services/audioService';

interface RiwayatEvaluasiModalProps {
  isOpen: boolean;
  onClose: () => void;
  childId: string;
  childName?: string;
  surahNumber: number;
  surahName: string;
  onRefreshParent?: () => void;
  onPracticeAyah?: (surahNumber: number, ayahNumber: number) => void;
}

export const RiwayatEvaluasiModal: React.FC<RiwayatEvaluasiModalProps> = ({
  isOpen,
  onClose,
  childId,
  childName = 'Santri',
  surahNumber,
  surahName,
  onRefreshParent,
  onPracticeAyah,
}) => {
  // Filter & scope state
  const [scopeFilter, setScopeFilter] = useState<'surah' | 'all'>('surah');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'evaluated'>('all');
  const [recordings, setRecordings] = useState<AyahRecording[]>([]);

  // Storage and settings state
  const [storageSettings, setStorageSettings] = useState(() =>
    StorageService.getAudioStorageSettings()
  );
  const [storageStats, setStorageStats] = useState(() =>
    StorageService.getAudioStorageStats(childId)
  );
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showDriveGuideModal, setShowDriveGuideModal] = useState<AyahRecording | null>(null);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);

  // Audio Playback State
  const [playingRecId, setPlayingRecId] = useState<string | null>(null);
  const [playingQariAyah, setPlayingQariAyah] = useState<{ surah: number; ayah: number } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Evaluation Form State
  const [activeEvalRecId, setActiveEvalRecId] = useState<string | null>(null);
  const [evalGrade, setEvalGrade] = useState<EvaluationGrade>('mumtaz');
  const [evalRole, setEvalRole] = useState<'parent' | 'teacher'>('parent');
  const [evaluatorName, setEvaluatorName] = useState<string>('Orang Tua / Wali');
  const [evalNotes, setEvalNotes] = useState<string>('');
  const [saveSuccessId, setSaveSuccessId] = useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<
    | { type: 'single'; rec: AyahRecording }
    | { type: 'surah'; surahNum: number; surahName: string; count: number }
    | { type: 'all'; count: number }
    | null
  >(null);

  // Re-load recordings whenever modal opens or props change
  const loadRecordings = () => {
    // 1. Run auto cleanup if scheduled
    const cleanupRes = StorageService.runAutoCleanupRecordings(childId);
    if (cleanupRes.deletedCount > 0) {
      setCleanupNotice(`${cleanupRes.deletedCount} rekaman kadaluarsa otomatis dibersihkan sesuai durasi retensi.`);
    }

    // 2. Fetch fresh recordings
    const all = StorageService.getRecordings(childId);
    setRecordings(all);
    setStorageStats(StorageService.getAudioStorageStats(childId));
    setStorageSettings(StorageService.getAudioStorageSettings());
  };

  useEffect(() => {
    if (isOpen) {
      loadRecordings();
    } else {
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        GlobalAudioManager.unregisterRawAudio(audioRef.current);
        try {
          audioRef.current.pause();
        } catch (e) {}
        audioRef.current = null;
      }
      setPlayingRecId(null);
      setPlayingQariAyah(null);
    }
  }, [isOpen, childId, surahNumber]);

  useEffect(() => {
    const unsubStop = GlobalAudioManager.addStopListener((source) => {
      if (source && audioRef.current && source === audioRef.current) {
        return;
      }
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        GlobalAudioManager.unregisterRawAudio(audioRef.current);
        try {
          audioRef.current.pause();
        } catch (e) {}
        audioRef.current = null;
      }
      setPlayingRecId(null);
      setPlayingQariAyah(null);
    });

    return () => {
      unsubStop();
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        GlobalAudioManager.unregisterRawAudio(audioRef.current);
        try {
          audioRef.current.pause();
        } catch (e) {}
        audioRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  // Filtered list according to Scope & Status
  const filteredRecordings = recordings.filter((r) => {
    if (scopeFilter === 'surah' && r.surahNumber !== surahNumber) {
      return false;
    }
    if (statusFilter === 'pending' && r.evaluation?.status === 'evaluated') {
      return false;
    }
    if (statusFilter === 'evaluated' && r.evaluation?.status !== 'evaluated') {
      return false;
    }
    return true;
  });

  const countForThisSurah = recordings.filter((r) => r.surahNumber === surahNumber).length;
  const countAllSurahs = recordings.length;
  const countPending = recordings.filter((r) => r.evaluation?.status !== 'evaluated').length;

  const handlePlayRecording = async (rec: AyahRecording) => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      GlobalAudioManager.unregisterRawAudio(audioRef.current);
      audioRef.current.pause();
      audioRef.current = null;
    }

    if (playingRecId === rec.id) {
      setPlayingRecId(null);
      return;
    }

    const audioUrl = await AudioDatabaseService.getAudioUrl(rec.id, rec.audioDataUrl || rec.audioBlobUrl);
    if (!audioUrl) {
      setCleanupNotice('File rekaman tidak ditemukan atau telah kedaluwarsa.');
      setTimeout(() => setCleanupNotice(null), 3500);
      return;
    }

    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    GlobalAudioManager.registerRawAudio(audio);
    GlobalAudioManager.notifyPlayStarted(audio);
    setPlayingRecId(rec.id);
    setPlayingQariAyah(null);

    audio.play().catch(() => {});
    audio.onended = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setPlayingRecId(null);
    };
    audio.onerror = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setPlayingRecId(null);
    };
  };

  const handlePlayQari = (recSurahNum: number, ayahNum: number) => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      GlobalAudioManager.unregisterRawAudio(audioRef.current);
      audioRef.current.pause();
      audioRef.current = null;
    }

    if (playingQariAyah?.surah === recSurahNum && playingQariAyah?.ayah === ayahNum) {
      setPlayingQariAyah(null);
      return;
    }

    const url = getAyahAudioUrl('alafasy', recSurahNum, ayahNum);
    const audio = new Audio(url);
    audioRef.current = audio;
    GlobalAudioManager.registerRawAudio(audio);
    GlobalAudioManager.notifyPlayStarted(audio);
    setPlayingQariAyah({ surah: recSurahNum, ayah: ayahNum });
    setPlayingRecId(null);

    audio.play().catch(() => {});
    audio.onended = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setPlayingQariAyah(null);
    };
    audio.onerror = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setPlayingQariAyah(null);
    };
  };

  const handleDownloadToDevice = async (rec: AyahRecording) => {
    const success = await AudioDatabaseService.downloadAudioFile({
      id: rec.id,
      surahName: rec.surahName || `Surah_${rec.surahNumber}`,
      ayahNumber: rec.ayahNumber,
      audioBlobUrl: rec.audioBlobUrl,
      audioDataUrl: rec.audioDataUrl,
      createdAt: rec.createdAt,
    });
    if (success) {
      setCleanupNotice(`File rekaman Ayat ${rec.ayahNumber} berhasil diunduh ke perangkat Anda!`);
      setTimeout(() => setCleanupNotice(null), 4000);
    }
  };

  const handleDeleteSingle = (rec: AyahRecording) => {
    setDeleteConfirmation({ type: 'single', rec });
  };

  const handleDeleteAllInSurah = () => {
    setDeleteConfirmation({
      type: 'surah',
      surahNum: surahNumber,
      surahName,
      count: countForThisSurah,
    });
  };

  const handleDeleteAllRecordings = () => {
    setDeleteConfirmation({
      type: 'all',
      count: countAllSurahs,
    });
  };

  const executeConfirmedDelete = () => {
    if (!deleteConfirmation) return;

    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlayingRecId(null);
    setPlayingQariAyah(null);

    if (deleteConfirmation.type === 'single') {
      const rec = deleteConfirmation.rec;
      StorageService.deleteRecording(childId, rec.id);
      AudioDatabaseService.deleteAudio(rec.id).catch(() => {});
      setCleanupNotice(`Alhamdulillah, rekaman Ayat ${rec.ayahNumber} berhasil dihapus dari memori.`);
    } else if (deleteConfirmation.type === 'surah') {
      StorageService.deleteAllRecordings(childId, deleteConfirmation.surahNum);
      setCleanupNotice(`Semua rekaman Surah ${deleteConfirmation.surahName} berhasil dihapus.`);
    } else if (deleteConfirmation.type === 'all') {
      StorageService.deleteAllRecordings(childId);
      AudioDatabaseService.clearAllAudio().catch(() => {});
      setCleanupNotice(`Semua rekaman santri berhasil dihapus.`);
    }

    setDeleteConfirmation(null);
    loadRecordings();
    onRefreshParent?.();
    setTimeout(() => setCleanupNotice(null), 3500);
  };

  const handleOpenEvalForm = (rec: AyahRecording) => {
    setActiveEvalRecId(rec.id === activeEvalRecId ? null : rec.id);
    if (rec.evaluation) {
      setEvalGrade(rec.evaluation.grade || 'mumtaz');
      setEvalRole(rec.evaluation.evaluatorRole || 'parent');
      setEvaluatorName(rec.evaluation.evaluatorName || 'Orang Tua / Wali');
      setEvalNotes(rec.evaluation.notes || '');
    } else {
      setEvalGrade(rec.aiCorrection?.grade || 'mumtaz');
      setEvalRole('parent');
      setEvaluatorName('Orang Tua / Wali');
      setEvalNotes(rec.aiCorrection?.feedback || 'Tuliskan catatan kelancaran, hafalan, dan latihan berikutnya.');
    }
  };

  const handleSaveEvaluation = (rec: AyahRecording) => {
    const evaluation: TeacherEvaluation = {
      status: 'evaluated',
      grade: evalGrade,
      evaluatorRole: evalRole,
      evaluatorName: evaluatorName.trim() || (evalRole === 'teacher' ? 'Ustadz Pembimbing' : 'Orang Tua'),
      notes: evalNotes.trim(),
      evaluatedAt: new Date().toISOString(),
    };

    StorageService.updateRecordingEvaluation(childId, rec.id, evaluation);
    loadRecordings();
    onRefreshParent?.();
    setSaveSuccessId(rec.id);
    setTimeout(() => setSaveSuccessId(null), 3000);
    setActiveEvalRecId(null);
  };

  const quickNotesTemplates = [
    'Makhraj & tajwid sangat fasih ✨',
    'Perhatikan panjang mad thobi\'i (2 harakat)',
    'Alhamdulillah tartil dan merdu, masya Allah!',
    'Perlu sedikit mengulang agar lebih lancar',
    'Lafal ghunnah sudah mantap, pertahankan!',
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden border border-[#C9E1ED]">
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border-b border-[#C9E1ED] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-xs shrink-0">
              <Award size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="font-heading font-black text-sm text-[#164C68] flex items-center gap-1.5 truncate">
                <span>Riwayat Rekaman & Penilaian Wali</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                  {filteredRecordings.length} Rekaman
                </span>
              </h3>
              <p className="text-xs text-[#8C9BA7] font-semibold truncate">
                {childName} • {scopeFilter === 'surah' ? `Surah ${surahName}` : 'Semua Surat'} • {storageStats.estimatedSizeFormatted} di memori lokal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setShowSettingsDrawer((prev) => !prev)}
              className={`min-h-10 px-2.5 py-2 rounded-2xl border transition-colors cursor-pointer text-xs font-bold flex items-center gap-1 ${
                showSettingsDrawer
                  ? 'bg-[#164C68] text-white border-[#164C68]'
                  : 'bg-white border-[#C9E1ED] text-[#164C68] hover:bg-slate-100'
              }`}
              title="Pengaturan Penyimpanan & Auto-Delete"
            >
              <Settings2 size={16} />
              <span className="hidden sm:inline">Penyimpanan</span>
            </button>

            <button
              onClick={() => {
                if (audioRef.current) {
                  audioRef.current.onended = null;
                  audioRef.current.onerror = null;
                  GlobalAudioManager.unregisterRawAudio(audioRef.current);
                  try {
                    audioRef.current.pause();
                  } catch (e) {}
                  audioRef.current = null;
                }
                onClose();
              }}
              aria-label="Tutup riwayat rekaman dan penilaian"
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-2xl bg-white border border-[#C9E1ED] hover:bg-slate-100 flex items-center justify-center text-[#8C9BA7] hover:text-[#164C68] transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Notice alert if any */}
        {cleanupNotice && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-800 flex items-center justify-between">
            <span>{cleanupNotice}</span>
            <button onClick={() => setCleanupNotice(null)} className="text-emerald-600 hover:text-emerald-900">
              <X size={14} />
            </button>
          </div>
        )}

        {/* SETTINGS DRAWER: RETENTION POLICY & MULTI-USER STORAGE */}
        {showSettingsDrawer && (
          <div className="bg-slate-50 border-b border-[#C9E1ED] p-4 text-xs space-y-3 animate-in slide-in-from-top-2 duration-150">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-bold text-[#164C68] flex items-center gap-1.5">
                  <HardDrive size={15} className="text-[#08B9EF]" />
                  <span>Manajemen Penyimpanan & Auto-Hapus Rekaman</span>
                </h4>
                <p className="text-[11px] text-[#8C9BA7] mt-0.5">
                  Rekaman suara disimpan di IndexedDB perangkat ini agar tidak membebani server database terpusat pada multi-user login.
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="font-mono font-black text-xs text-[#164C68] bg-white px-2 py-1 rounded-lg border border-[#C9E1ED]">
                  {storageStats.totalRecordings} file • {storageStats.estimatedSizeFormatted}
                </span>
              </div>
            </div>

            {/* Retention Selector */}
            <div className="bg-white p-3 rounded-2xl border border-[#C9E1ED] space-y-2">
              <label className="font-bold text-[#164C68] block text-[11px]">
                Durasi Hapus Otomatis (Mencegah Database/Memori Penuh):
              </label>
              <p className="text-xs font-bold text-[#164C68]">3 hari · otomatis</p>
              <p className="text-[10px] text-[#8C9BA7] italic">
                * Rekaman yang lebih lama dari batas waktu di atas akan otomatis dibersihkan saat aplikasi dibuka.
              </p>
            </div>

            {/* Storage Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const res = StorageService.runAutoCleanupRecordings(childId);
                  loadRecordings();
                  setCleanupNotice(
                    res.deletedCount > 0
                      ? `Berhasil membersihkan ${res.deletedCount} rekaman kadaluarsa.`
                      : 'Semua rekaman masih dalam batas durasi aktif.'
                  );
                }}
                className="py-1.5 px-3 rounded-xl bg-white hover:bg-slate-100 border border-[#C9E1ED] text-[#164C68] font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <RotateCcw size={13} />
                <span>Bersihkan Kadaluarsa Sekarang</span>
              </button>

              {countForThisSurah > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAllInSurah}
                  className="py-1.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Hapus Semua di {surahName} ({countForThisSurah})</span>
                </button>
              )}

              {countAllSurahs > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAllRecordings}
                  className="py-1.5 px-3 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <ShieldAlert size={13} />
                  <span>Hapus Semua Rekaman ({countAllSurahs})</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Baseline Consistency Summary Card from EvaluationEngine */}
        {(() => {
          const evalPerf = EvaluationEngine.getHistoricalPerformance(childId);
          return (
            <div className="px-4 py-2.5 bg-gradient-to-r from-teal-50/90 via-cyan-50/90 to-blue-50/90 border-b border-teal-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-base">🎯</span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-[#164C68] text-xs">
                      Histori Observasi AI: kecocokan teks {evalPerf.averageAccuracy}%
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                      {evalPerf.consistencyTrend === 'improving'
                        ? '📈 Meningkat'
                        : evalPerf.consistencyTrend === 'needs_practice'
                        ? '🎯 Butuh Latihan'
                        : '⚖️ Stabil'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-medium">
                    Tajwid/makhraj belum dinilai otomatis · {evalPerf.totalEvaluatedAyahs} ayat diamati
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-black text-slate-600 bg-white/80 px-2 py-1 rounded-lg border border-teal-200">
                  {evalPerf.totalEvaluatedAyahs} Ayat Dievaluasi
                </span>
              </div>
            </div>
          );
        })()}

        {/* FILTER BAR: SCOPE (SURAH vs ALL) & STATUS (ALL vs PENDING vs EVALUATED) */}
        <div className="p-3 bg-white border-b border-[#C9E1ED] flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Scope tabs */}
          <div className="flex items-center gap-1 bg-[#EEF8FF] p-1 rounded-xl border border-[#C9E1ED]">
            <button
              type="button"
              onClick={() => setScopeFilter('surah')}
              className={`py-1 px-2.5 rounded-lg font-bold transition-all cursor-pointer ${
                scopeFilter === 'surah'
                  ? 'bg-white text-[#164C68] shadow-2xs'
                  : 'text-[#8C9BA7] hover:text-[#164C68]'
              }`}
            >
              Surat Ini ({countForThisSurah})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`py-1 px-2.5 rounded-lg font-bold transition-all cursor-pointer ${
                scopeFilter === 'all'
                  ? 'bg-white text-[#164C68] shadow-2xs'
                  : 'text-[#8C9BA7] hover:text-[#164C68]'
              }`}
            >
              Semua Surat ({countAllSurahs})
            </button>
          </div>

          {/* Status filters */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`py-1 px-2 rounded-lg font-bold cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-[#164C68] text-white'
                  : 'bg-slate-100 text-[#8C9BA7] hover:text-[#164C68]'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`py-1 px-2 rounded-lg font-bold cursor-pointer flex items-center gap-1 ${
                statusFilter === 'pending'
                  ? 'bg-amber-500 text-white'
                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <span>Belum Dinilai</span>
              {countPending > 0 && <span className="text-[10px] bg-white/20 px-1 rounded-full">{countPending}</span>}
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('evaluated')}
              className={`py-1 px-2 rounded-lg font-bold cursor-pointer ${
                statusFilter === 'evaluated'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              Selesai
            </button>
          </div>
        </div>

        {/* Content list */}
        <div className="p-4 overflow-y-auto flex-1 space-y-3">
          {filteredRecordings.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center text-3xl shadow-inner">
                🎙️
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#164C68]">
                  {scopeFilter === 'surah'
                    ? `Belum ada rekaman suara tersimpan untuk Surah ${surahName}.`
                    : 'Belum ada rekaman suara tersimpan untuk Ananda.'}
                </p>
                <p className="text-[11px] text-[#8C9BA7] max-w-sm mx-auto leading-relaxed">
                  Lafalkan hafalan lalu klik tombol <strong>"Mulai Rekam Suara"</strong> di modul Hafalan. Setiap rekaman tersimpan aman di database perangkat untuk dinilai oleh Guru atau Orang Tua.
                </p>
              </div>

              {scopeFilter === 'surah' && countAllSurahs > 0 && (
                <button
                  type="button"
                  onClick={() => setScopeFilter('all')}
                  className="px-3 py-1.5 rounded-xl bg-[#EEF8FF] border border-[#C9E1ED] text-[#164C68] text-xs font-bold hover:bg-[#d8eefc] cursor-pointer"
                >
                  Lihat {countAllSurahs} rekaman di surat lainnya
                </button>
              )}
            </div>
          ) : (
            filteredRecordings.map((rec) => {
              const isRecPlaying = playingRecId === rec.id;
              const isQariPlaying =
                playingQariAyah?.surah === rec.surahNumber && playingQariAyah?.ayah === rec.ayahNumber;
              const isFormOpen = activeEvalRecId === rec.id;
              const isEvaluated = rec.evaluation && rec.evaluation.status === 'evaluated';

              return (
                <div
                  key={rec.id}
                  className="bg-[#F8FCFE] border border-[#C9E1ED] rounded-2xl p-4 space-y-3 transition-all hover:border-[#08B9EF]/50 shadow-2xs"
                >
                  {/* Top Bar: Ayat, Date, Evaluation Status, Action Buttons */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-[#08B9EF] text-white text-xs font-black flex items-center justify-center font-heading shrink-0">
                          {rec.ayahNumber}
                        </span>
                        <h4 className="font-heading font-black text-xs text-[#164C68] truncate">
                          {rec.surahName || `Surah ${rec.surahNumber}`} • Ayat {rec.ayahNumber} ({rec.durationSeconds} Detik)
                        </h4>
                      </div>
                      <p className="text-[10px] text-[#8C9BA7] mt-0.5 ml-9">
                        Direkam: {new Date(rec.createdAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto flex-wrap">
                      {isEvaluated ? (
                        <span
                          className={`text-[11px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                            rec.evaluation?.grade === 'mumtaz'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : rec.evaluation?.grade === 'jayyid'
                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {rec.evaluation?.grade === 'mumtaz'
                            ? '🌟 Mumtaz'
                            : rec.evaluation?.grade === 'jayyid'
                            ? '👍 Jayyid'
                            : '⚠️ Perlu Latihan'}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                          <Clock size={11} />
                          Menunggu Evaluasi
                        </span>
                      )}

                      {/* Download to Device button */}
                      <button
                        onClick={() => handleDownloadToDevice(rec)}
                        aria-label="Unduh rekaman audio"
                        className="min-h-9 min-w-9 p-2 rounded-xl bg-white border border-[#C9E1ED] hover:bg-slate-100 text-[#164C68] transition-colors cursor-pointer flex items-center justify-center"
                        title="Simpan / Download audio ke perangkat lokal (HP / Laptop)"
                      >
                        <Download size={14} />
                      </button>

                      {/* Backup to Google Drive modal trigger */}
                      <button
                        onClick={() => setShowDriveGuideModal(rec)}
                        aria-label="Simpan ke Google Drive"
                        className="min-h-9 min-w-9 p-2 rounded-xl bg-white border border-[#C9E1ED] hover:bg-slate-100 text-sky-600 transition-colors cursor-pointer flex items-center justify-center"
                        title="Simpan atau upload rekaman ke Google Drive"
                      >
                        <ExternalLink size={14} />
                      </button>

                      {/* Delete button */}
                      <button
                        onClick={() => handleDeleteSingle(rec)}
                        aria-label="Hapus rekaman ini"
                        className="min-h-9 min-w-9 p-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-500 hover:text-rose-700 transition-colors cursor-pointer flex items-center justify-center"
                        title="Hapus rekaman ini dari database perangkat"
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                    <button
                      onClick={() => handlePlayRecording(rec)}
                      className={`flex min-h-11 items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border shadow-2xs ${
                        isRecPlaying
                          ? 'bg-[#08B9EF] text-white border-[#08B9EF]'
                          : 'bg-white text-[#164C68] border-[#C9E1ED] hover:bg-[#EEF8FF]'
                      }`}
                    >
                      {isRecPlaying ? <Pause size={14} /> : <Play size={14} className="fill-current text-[#08B9EF]" />}
                      <span>{isRecPlaying ? 'Jeda Suara' : `Putar Suara Santri (${rec.durationSeconds}s)`}</span>
                    </button>

                    <button
                      onClick={() => handlePlayQari(rec.surahNumber, rec.ayahNumber)}
                      className={`flex min-h-11 items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border shadow-2xs ${
                        isQariPlaying
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white text-purple-700 border-purple-200 hover:bg-purple-50'
                      }`}
                    >
                      {isQariPlaying ? <Pause size={14} /> : <Volume2 size={14} className="text-purple-600" />}
                      <span>{isQariPlaying ? 'Jeda Qari' : 'Bandingkan Qari'}</span>
                    </button>
                  </div>

                  {/* Practice Ayah Again Action */}
                  {onPracticeAyah && (
                    <button
                      type="button"
                      onClick={() => {
                        if (audioRef.current) {
                          audioRef.current.pause();
                        }
                        setPlayingRecId(null);
                        setPlayingQariAyah(null);
                        onPracticeAyah(rec.surahNumber, rec.ayahNumber);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 shadow-2xs"
                    >
                      <RotateCcw size={13} />
                      <span>Latih & Perbaiki Ayat Ini Lagi</span>
                    </button>
                  )}

                  {/* AI Correction Result Display if available */}
                  {rec.aiCorrection && !USTADZ_AI_SCORING_ENABLED && <p className="text-sm text-slate-600">Skor AI lama tidak ditampilkan karena belum tervalidasi. Rekaman tetap tersedia untuk review manusia.</p>}
                  {USTADZ_AI_SCORING_ENABLED && rec.aiCorrection && (
                    <div className="p-3 bg-gradient-to-r from-sky-50 to-blue-50 border border-sky-200 rounded-2xl space-y-1.5 text-xs text-left">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 font-black text-[#164C68] text-[11px]">
                          <Sparkles size={13} className="text-amber-500 fill-amber-500" />
                          <span>Analisis Koreksi Otomatis AI</span>
                        </div>
                        <span className="font-mono font-black text-xs text-[#08B9EF]">
                          Skor: {rec.aiCorrection.scoreStatus === 'not_scored' || rec.aiCorrection.scoreStatus === 'audio_not_observable' || rec.aiCorrection.scoringStatus === 'not_scored' || !rec.aiCorrection.scoringStatus ? 'Belum dinilai' : `${rec.aiCorrection.overallScore}%`}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#164C68] leading-relaxed">
                        {rec.aiCorrection.feedback}
                      </p>

                      {rec.aiCorrection.tajwidNotes && rec.aiCorrection.tajwidNotes.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1">
                          {rec.aiCorrection.tajwidNotes.map((note, i) => (
                            <span
                              key={i}
                              className="text-[10px] font-semibold bg-white/90 text-sky-800 border border-sky-200 px-2 py-0.5 rounded-md"
                            >
                              💡 {note}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Evaluated Summary Card if already submitted */}
                  {isEvaluated && !isFormOpen && rec.evaluation && (
                    <div className="bg-white border border-emerald-200 rounded-xl p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between text-emerald-800 font-bold">
                        <span>
                          Evaluasi oleh {rec.evaluation.evaluatorRole === 'teacher' ? 'Ustadz / Guru' : 'Orang Tua'}:
                        </span>
                        <span className="text-[10px] text-emerald-600">
                          {rec.evaluation.evaluatorName}
                        </span>
                      </div>
                      <p className="text-emerald-950 italic">
                        "{rec.evaluation.notes}"
                      </p>
                    </div>
                  )}

                  {/* Toggle Evaluation Form Button */}
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEvalForm(rec)}
                      className="text-xs font-bold text-[#08B9EF] hover:text-[#0693be] flex items-center gap-1 cursor-pointer"
                    >
                      <span>{isEvaluated ? 'Ubah Catatan Penilaian' : 'Beri Catatan Penilaian Wali ✍️'}</span>
                      {isFormOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>

                    {saveSuccessId === rec.id && (
                      <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 animate-in fade-in">
                        <Check size={13} /> Evaluasi tersimpan!
                      </span>
                    )}
                  </div>

                  {/* Evaluation Form Accordion */}
                  {isFormOpen && (
                    <div className="bg-white border border-[#C9E1ED] rounded-2xl p-3 space-y-3 pt-3 animate-in fade-in duration-150 text-left">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] font-bold text-[#8C9BA7] block mb-1">Jalur penilaian:</label>
                          <div className="w-full rounded-xl border border-[#C9E1ED] bg-[#EEF8FF] px-2.5 py-1.5 text-xs font-semibold text-[#164C68]">
                            {evalRole === 'teacher' ? 'Review guru privat yang sudah tersimpan' : 'Catatan Orang Tua / Wali'}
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
                            placeholder="Nama Orang Tua / Wali"
                            className="w-full bg-[#EEF8FF] border border-[#C9E1ED] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#164C68] focus:outline-none focus:border-[#08B9EF]"
                          />
                        </div>
                      </div>

                      {/* Grade Selector */}
                      <div>
                        <label className="text-[10px] font-bold text-[#8C9BA7] block mb-1">
                          Nilai Predikat Hafalan:
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEvalGrade('mumtaz')}
                            className={`py-1.5 px-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${
                              evalGrade === 'mumtaz'
                                ? 'bg-emerald-500 text-white border-emerald-600 shadow-2xs'
                                : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                            }`}
                          >
                            🌟 Mumtaz (Sangat Baik)
                          </button>
                          <button
                            type="button"
                            onClick={() => setEvalGrade('jayyid')}
                            className={`py-1.5 px-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${
                              evalGrade === 'jayyid'
                                ? 'bg-blue-500 text-white border-blue-600 shadow-2xs'
                                : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                            }`}
                          >
                            👍 Jayyid (Baik)
                          </button>
                          <button
                            type="button"
                            onClick={() => setEvalGrade('perlu_ulang')}
                            className={`py-1.5 px-2 rounded-xl text-[11px] font-black border transition-all cursor-pointer ${
                              evalGrade === 'perlu_ulang'
                                ? 'bg-amber-500 text-white border-amber-600 shadow-2xs'
                                : 'bg-[#EEF8FF] text-[#164C68] border-[#C9E1ED]'
                            }`}
                          >
                            🔄 Perlu Latihan
                          </button>
                        </div>
                      </div>

                      {/* Notes & Quick Chips */}
                      <div>
                          <label className="text-[10px] font-bold text-[#8C9BA7] block mb-1">Catatan hafalan dan latihan berikutnya:</label>
                        <div className="flex flex-wrap gap-1 mb-1.5">
                          {quickNotesTemplates.map((t, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setEvalNotes((prev) => (prev ? `${prev}. ${t}` : t))}
                              className="text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-[#164C68] px-2 py-0.5 rounded-md border border-slate-200 transition-colors cursor-pointer"
                            >
                              + {t}
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={evalNotes}
                          onChange={(e) => setEvalNotes(e.target.value)}
                          placeholder="Tuliskan catatan hafalan, bagian yang perlu diulang, atau motivasi..."
                          className="w-full bg-[#EEF8FF] border border-[#C9E1ED] rounded-xl p-2 text-xs font-semibold text-[#164C68] focus:outline-none focus:border-[#08B9EF]"
                        />
                      </div>

                      {/* Submit buttons */}
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveEvalRecId(null)}
                          className="flex-1 py-2 rounded-xl text-xs font-bold bg-slate-100 text-[#8C9BA7] hover:bg-slate-200 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEvaluation(rec)}
                          className="flex-1 py-2 rounded-xl text-xs font-black bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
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

        {/* GOOGLE DRIVE & LOCAL SAVE GUIDE MODAL */}
        {showDriveGuideModal && (
          <div className="fixed inset-0 z-60 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
            <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-[#C9E1ED] max-h-[90dvh] overflow-y-auto my-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-500 text-white flex items-center justify-center">
                    <ExternalLink size={18} />
                  </div>
                  <h4 className="font-heading font-black text-sm text-[#164C68]">
                    Simpan ke Google Drive / Device
                  </h4>
                </div>
                <button
                  onClick={() => setShowDriveGuideModal(null)}
                  aria-label="Tutup panduan penyimpanan"
                  className="w-8 h-8 min-w-[32px] min-h-[32px] rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2.5 text-xs text-[#164C68] leading-relaxed">
                <p>
                  Agar rekaman hafalan ananda tersimpan abadi dan tidak membebani memori lokal perangkat, Anda dapat menyimpannya ke <strong>Google Drive</strong>:
                </p>

                <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3 space-y-2 text-[11px]">
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-sky-600 bg-sky-100 w-5 h-5 rounded-full flex items-center justify-center shrink-0">1</span>
                    <span>Klik <strong>"Unduh File Audio"</strong> di bawah untuk mengunduh rekaman Ayat {showDriveGuideModal.ayahNumber} ke HP/Komputer Anda.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-sky-600 bg-sky-100 w-5 h-5 rounded-full flex items-center justify-center shrink-0">2</span>
                    <span>Buka <strong>Google Drive</strong> lalu upload berkas tersebut ke folder arsip tahfiz ananda.</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    await handleDownloadToDevice(showDriveGuideModal);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#08B9EF] hover:bg-[#07a6d7] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
                >
                  <Download size={15} />
                  <span>Unduh File Audio Rekaman (.webm / .mp3)</span>
                </button>

                <a
                  href="https://drive.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 rounded-xl bg-white border border-[#C9E1ED] hover:bg-slate-50 text-[#164C68] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  <ExternalLink size={15} />
                  <span>Buka Google Drive di Tab Baru</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Custom In-App Delete Confirmation Dialog (Safe in Iframes) */}
        {deleteConfirmation && (
          <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
            <div className="bg-white rounded-3xl border border-rose-200 max-w-sm w-full p-5 space-y-4 shadow-2xl text-left max-h-[90dvh] overflow-y-auto my-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 size={20} />
                </div>
                <div>
                  <h4 className="font-heading font-black text-sm text-[#164C68]">
                    Konfirmasi Hapus Rekaman
                  </h4>
                  <p className="text-xs text-[#8C9BA7]">
                    Tindakan ini akan menghapus file audio dari memori perangkat.
                  </p>
                </div>
              </div>

              <div className="p-3 bg-rose-50 border border-rose-100 rounded-2xl text-xs text-rose-950">
                {deleteConfirmation.type === 'single' && (
                  <p>
                    Hapus rekaman suara <strong>{deleteConfirmation.rec.surahName || `Surah ${deleteConfirmation.rec.surahNumber}`} Ayat {deleteConfirmation.rec.ayahNumber}</strong> ({deleteConfirmation.rec.durationSeconds} Detik)?
                  </p>
                )}
                {deleteConfirmation.type === 'surah' && (
                  <p>
                    Hapus semua <strong>{deleteConfirmation.count} rekaman</strong> untuk Surah {deleteConfirmation.surahName}?
                  </p>
                )}
                {deleteConfirmation.type === 'all' && (
                  <p>
                    PERINGATAN: Hapus <strong>SEMUA ({deleteConfirmation.count}) rekaman</strong> suara ananda {childName} di perangkat ini?
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmation(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={executeConfirmedDelete}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  Ya, Hapus Sekarang
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-3.5 bg-slate-50 border-t border-[#C9E1ED] flex items-center justify-between gap-2 text-[11px] text-[#8C9BA7]">
          <div className="flex items-center gap-1.5">
            <Info size={14} className="text-[#08B9EF] shrink-0" />
            <span>Penyimpanan offline-first aman di browser (IndexedDB) • Tidak membebani server</span>
          </div>

          <span className="font-mono font-bold text-[#164C68]">
            Retensi: 3 Hari
          </span>
        </div>
      </div>
    </div>
  );
};
