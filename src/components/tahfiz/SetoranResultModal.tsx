import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  Play,
  Pause,
  Star,
  Sparkles,
  AlertTriangle,
  RotateCcw,
  BookOpen,
  CheckCircle2,
  X,
  Volume2,
} from 'lucide-react';
import { ScoreAnalysisResult } from '../../services/scoringEngine';
import { getAyahAudioUrl } from '../../data/recitersData';
import { GlobalAudioManager } from '../../services/audioService';
import { Button } from '../common/Button';
import { CardShareButton } from '../common/CardShareButton';
import { ShareModal } from '../common/ShareModal';

export interface RecordedAyahItem {
  ayahNumber: number;
  audioBlobUrl: string;
  durationSeconds: number;
  scoreResult: ScoreAnalysisResult;
}

interface SetoranResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  surahNumber: number;
  surahName: string;
  reciterId: string;
  results: RecordedAyahItem[];
  onRetry: () => void;
  onMurojaahWeakAyahs: (weakAyahNumbers: number[]) => void;
}

export const SetoranResultModal: React.FC<SetoranResultModalProps> = ({
  isOpen,
  onClose,
  surahNumber,
  surahName,
  reciterId,
  results,
  onRetry,
  onMurojaahWeakAyahs,
}) => {
  const [playingChildAyah, setPlayingChildAyah] = useState<number | null>(null);
  const [playingQariAyah, setPlayingQariAyah] = useState<number | null>(null);
  const audioPlayerRef = React.useRef<HTMLAudioElement | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);

  // Calculate Overall Average Score
  const scoredResults = results.filter((r) => r.scoreResult.scoreStatus === 'observed');
  const totalScore = scoredResults.reduce((acc, r) => acc + r.scoreResult.overallScore, 0);
  const overallPercentage = scoredResults.length > 0 ? Math.round(totalScore / scoredResults.length) : null;
  const weakAyahs = results.filter((r) =>
    r.scoreResult.scoreStatus === 'observed'
      ? r.scoreResult.needsReview || r.scoreResult.overallScore < 70
      : (r.scoreResult.missingWords && r.scoreResult.missingWords.length > 0) ||
        (r.scoreResult.extraWords && r.scoreResult.extraWords.length > 0)
  );

  useEffect(() => {
    if (isOpen && scoredResults.length > 0) {
      try {
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.5 },
          colors: ['#08B9EF', '#FFD83E', '#81E850', '#B797F6'],
        });
      } catch (e) {}
    }
  }, [isOpen]);

  const stopAllAudio = () => {
    if (audioPlayerRef.current) {
      GlobalAudioManager.unregisterRawAudio(audioPlayerRef.current);
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    setPlayingChildAyah(null);
    setPlayingQariAyah(null);
  };

  useEffect(() => {
    const unsub = GlobalAudioManager.addStopListener((source) => {
      if (source && audioPlayerRef.current && source === audioPlayerRef.current) return;
      stopAllAudio();
    });
    return () => {
      unsub();
      stopAllAudio();
    };
  }, []);

  if (!isOpen) return null;

  const playAudio = (url: string, isChild: boolean, ayahNum: number) => {
    stopAllAudio();
    const audio = new Audio(url);
    audioPlayerRef.current = audio;

    if (isChild) {
      setPlayingChildAyah(ayahNum);
      setPlayingQariAyah(null);
    } else {
      setPlayingQariAyah(ayahNum);
      setPlayingChildAyah(null);
    }

    GlobalAudioManager.registerRawAudio(audio);
    GlobalAudioManager.notifyPlayStarted(audio);

    audio.play().catch(() => {});
    audio.onended = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setPlayingChildAyah(null);
      setPlayingQariAyah(null);
    };
    audio.onerror = () => {
      GlobalAudioManager.unregisterRawAudio(audio);
      setPlayingChildAyah(null);
      setPlayingQariAyah(null);
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl relative my-8 max-h-[90dvh] overflow-y-auto animate-in zoom-in-95 duration-200">
        {/* Share Button & Close Button */}
        <div className="absolute top-4 right-4 flex items-center gap-1.5 z-10">
          <CardShareButton
            variant="inline"
            size="md"
            onShare={() => setIsShareModalOpen(true)}
            title="Bagikan Hasil Setoran"
            className="w-10 h-10 min-w-[40px] min-h-[40px] bg-[#EEF8FF] text-[#164C68] hover:bg-[#08B9EF] hover:text-white border border-[#C9E1ED]"
          />
          <button
            onClick={() => {
              stopAllAudio();
              onClose();
            }}
            aria-label="Tutup hasil setoran"
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-[#EEF8FF] text-[#164C68] flex items-center justify-center hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Header */}
        <div className="text-center mb-5">
          <span className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider">
            SETORAN SELESAI
          </span>
          <h2 className="text-2xl font-black text-[#164C68] font-heading mt-0.5">
            {surahName}
          </h2>
          <p className="text-xs text-[#8C9BA7] font-medium">
            {overallPercentage == null ? 'Rekaman tersimpan. Hasil observasi Coach dapat dilihat di sesi dan Histori Wali.' : 'Alhamdulillah! Rekaman hafalanmu sudah memiliki hasil observasi.'}
          </p>
        </div>

        {/* Overall Score Circle Card */}
        <div className="bg-gradient-to-r from-cyan-50 to-blue-50 border-2 border-[#C9E1ED] rounded-3xl p-5 mb-5 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-[#8C9BA7] uppercase">Hasil bacaan</span>
            <div className="text-4xl font-black text-[#08B9EF] font-heading mt-1">
              {overallPercentage == null ? '—' : `${overallPercentage}%`}
            </div>
            <p className="text-xs font-bold text-emerald-600 mt-1">
              {overallPercentage == null ? 'Belum dinilai otomatis' : overallPercentage >= 80 ? 'Masya Allah, Sangat Baik!' : 'Bagus! Perlu Sedikit Murojaah'}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-3 border border-[#C9E1ED] text-center shadow-xs">
            <span className="text-[11px] font-bold text-amber-600 block">Reward</span>
            <div className="flex items-center gap-1 text-lg font-black text-amber-700 font-heading">
              <Star size={18} className="fill-yellow-400 text-yellow-500" />
              <span>Tidak otomatis</span>
            </div>
            <span className="text-[10px] text-cyan-600 font-bold block">Review diperlukan</span>
          </div>
        </div>

        {/* Ayah Breakdown List */}
        <div className="space-y-3 mb-6 max-h-[300px] overflow-y-auto pr-1">
          <span className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider block">
            DETAIL PER AYAT & BANDINGKAN SUARA
          </span>

          {results.map((item) => {
            const isChildPlaying = playingChildAyah === item.ayahNumber;
            const isQariPlaying = playingQariAyah === item.ayahNumber;
            const qariAudioUrl = getAyahAudioUrl(reciterId, surahNumber, item.ayahNumber);
            const score = item.scoreResult.overallScore;

            return (
              <div
                key={item.ayahNumber}
                className={`p-3.5 rounded-2xl border transition-all ${
                  item.scoreResult.needsReview
                    ? 'bg-amber-50/50 border-amber-200'
                    : 'bg-[#EEF8FF]/50 border-[#C9E1ED]'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#164C68] text-white text-xs font-black flex items-center justify-center">
                      {item.ayahNumber}
                    </span>
                    <span className="text-xs font-bold text-[#164C68]">
                      Ayat {item.ayahNumber}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-black px-2 py-0.5 rounded-full ${
                        score >= 80
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.scoreResult.scoreStatus === 'observed' ? `${score}%` : '—'}
                    </span>
                  </div>
                </div>

                {/* Compare Audio Listeners: Child vs Qari */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => playAudio(item.audioBlobUrl, true, item.ayahNumber)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      isChildPlaying
                        ? 'bg-cyan-500 text-white border-cyan-600'
                        : 'bg-white text-[#164C68] border-[#C9E1ED] hover:bg-slate-50'
                    }`}
                  >
                    {isChildPlaying ? <Pause size={14} /> : <Play size={14} className="fill-current" />}
                    <span>Rekamanmu ({item.durationSeconds}s)</span>
                  </button>

                  <button
                    onClick={() => playAudio(qariAudioUrl, false, item.ayahNumber)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      isQariPlaying
                        ? 'bg-purple-500 text-white border-purple-600'
                        : 'bg-white text-purple-700 border-purple-200 hover:bg-purple-50'
                    }`}
                  >
                    {isQariPlaying ? <Pause size={14} /> : <Volume2 size={14} />}
                    <span>Qari ({item.scoreResult.referenceDurationSeconds}s)</span>
                  </button>
                </div>

                {item.scoreResult.needsReview && (
                  <p className="text-[11px] text-amber-700 font-semibold mt-2 flex items-center gap-1">
                    <AlertTriangle size={12} /> {item.scoreResult.scoreStatus === 'not_scored' ? 'Belum ada skor otomatis. Orang Tua dapat menambahkan catatan latihan dari Histori Wali.' : 'Disarankan untuk murojaah lagi ayat ini'}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-1 border-t border-slate-100">
          {weakAyahs.length > 0 && (
            <Button
              variant="purple"
              size="md"
              fullWidth
              onClick={() => {
                stopAllAudio();
                onMurojaahWeakAyahs(weakAyahs.map((w) => w.ayahNumber));
              }}
              icon={<RotateCcw size={18} />}
            >
              Murojaah {weakAyahs.length} Ayat yang Perlu Dilatih
            </Button>
          )}

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="md"
              fullWidth
              onClick={() => {
                stopAllAudio();
                onRetry();
              }}
              icon={<RotateCcw size={16} />}
            >
              Ulangi Setoran
            </Button>

            <Button
              variant="green"
              size="md"
              fullWidth
              onClick={() => {
                stopAllAudio();
                onClose();
              }}
              icon={<CheckCircle2 size={18} />}
            >
              Selesai ✓
            </Button>
          </div>
        </div>

        {/* Share Modal */}
        <ShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          payload={{
            title: `Setoran Hafalan: Surah ${surahName}`,
            text: `Alhamdulillah! Ananda berhasil menuntaskan setoran hafalan Surah ${surahName} dengan skor kelancaran ${overallPercentage}% di aplikasi Cahaya Tahfiz!`,
            category: "Prestasi Tahfiz Anak",
            badge: `${overallPercentage}% Kelancaran`,
          }}
        />
      </div>
    </div>
  );
};
