import { AyahData } from '../types';
import { VoiceSttService } from './voiceSttService';

export interface ScoreAnalysisResult {
  overallScore: number;
  wordCoverageScore: number;
  timingScore: number;
  fluencyScore: number;
  missingWords: string[];
  extraWords: string[];
  durationSeconds: number;
  referenceDurationSeconds: number;
  needsReview: boolean;
  scoreLabel: string;
  scoreStatus: 'observed' | 'not_scored' | 'audio_not_observable';
}

export interface AudioScoringContext {
  peakVolume?: number;
  avgVolume?: number;
  spokenTranscript?: string;
  isSimulated?: boolean;
}

/**
 * Child-friendly scoring engine evaluating recitation coverage,
 * acoustic dynamics, pacing duration vs target reference Qari, and fluency.
 */
export function analyzeAyahRecitation(
  childDurationSeconds: number,
  ayah: AyahData,
  assistanceUsed: string[] = [],
  audioInfo?: AudioScoringContext
): ScoreAnalysisResult {
  const words = ayah.words || [];
  const wordCount = words.length > 0 ? words.length : (ayah.arabicText.split(' ').length || 4);

  // Approximate reference duration based on words count (averages 1.3s per word in Tartil)
  const referenceDurationSeconds = Math.max(3, Math.round(wordCount * 1.3));

  // 1. Strict Simulation Check (Mic was not active)
  if (audioInfo?.isSimulated) {
    return {
      overallScore: 0,
      wordCoverageScore: 0,
      timingScore: 0,
      fluencyScore: 0,
      missingWords: [],
      extraWords: [],
      durationSeconds: childDurationSeconds,
      referenceDurationSeconds,
      needsReview: true,
      scoreLabel: 'Belum dapat dinilai: mode simulasi tidak menggunakan mikrofon asli',
      scoreStatus: 'not_scored',
    };
  }

  // 2. Audio quality gate. Lack of a usable signal is not a pronunciation
  // score; it must never be shown as accuracy=20 or overall=25.
  if (audioInfo?.peakVolume !== undefined && audioInfo.peakVolume < 12) {
    return {
      overallScore: 0,
      wordCoverageScore: 0,
      timingScore: 0,
      fluencyScore: 0,
      missingWords: words.map((w) => w.arabic || ''),
      extraWords: [],
      durationSeconds: childDurationSeconds,
      referenceDurationSeconds,
      needsReview: true,
      scoreLabel: 'Belum dapat dinilai: suara tidak tertangkap jelas',
      scoreStatus: 'audio_not_observable',
    };
  }

  // 3. Strict Speech Recognition Sanity Check (if child chatted in Indonesian/English/noise)
  if (audioInfo?.spokenTranscript && audioInfo.spokenTranscript.trim().length > 3) {
    const transcript = audioInfo.spokenTranscript.trim();
    const hasArabic = /[\u0600-\u06FF]/.test(transcript);
    if (!hasArabic) {
      return {
        overallScore: 0,
        wordCoverageScore: 0,
        timingScore: 0,
        fluencyScore: 0,
        missingWords: [],
        extraWords: [],
        durationSeconds: childDurationSeconds,
        referenceDurationSeconds,
        needsReview: true,
        scoreLabel: 'Belum dapat dinilai: pengenal suara belum menghasilkan transkrip Arab',
        scoreStatus: 'not_scored',
      };
    }
  }

  // 4. Strict Too-Short Duration Check (e.g. 1 second click on a long ayah)
  if (childDurationSeconds < 1.8 && wordCount >= 3) {
    return {
      overallScore: 0,
      wordCoverageScore: 0,
      timingScore: 0,
      fluencyScore: 0,
      missingWords: [],
      extraWords: [],
      durationSeconds: childDurationSeconds,
      referenceDurationSeconds,
      needsReview: true,
      scoreLabel: 'Belum dapat dinilai: rekaman terlalu singkat, coba rekam ulang',
      scoreStatus: 'not_scored',
    };
  }

  // Pacing / Timing similarity (ideal child pace is ±35% of reference)
  const durationRatio = childDurationSeconds / referenceDurationSeconds;
  let timingScore = 65;
  if (durationRatio < 0.45) {
    timingScore = Math.max(30, Math.round(timingScore - (0.45 - durationRatio) * 80));
  } else if (durationRatio > 2.2) {
    timingScore = Math.max(40, Math.round(timingScore - (durationRatio - 2.2) * 20));
  } else if (durationRatio >= 0.7 && durationRatio <= 1.4) {
    timingScore = Math.min(75, timingScore + 8);
  }

  // Word coverage estimation. When browser STT is available, compare the
  // actual Arabic transcript with the target ayah. The previous implementation
  // always started at 65, so correct and incorrect recitations looked alike.
  let wordCoverageScore = 65;
  let missingWords: string[] = [];
  let extraWords: string[] = [];

  const transcript = audioInfo?.spokenTranscript?.trim() || '';
  // Without transcript evidence, local browser heuristics cannot judge the
  // words. Let the server ASR or a teacher provide the actual observation.
  if (transcript.length <= 3) {
    return {
      overallScore: 0,
      wordCoverageScore: 0,
      timingScore,
      fluencyScore: 0,
      missingWords: [],
      extraWords: [],
      durationSeconds: childDurationSeconds,
      referenceDurationSeconds,
      needsReview: true,
      scoreLabel: 'Belum dapat dinilai: transkrip bacaan belum tersedia',
      scoreStatus: 'not_scored',
    };
  }
  if (transcript.length > 3 && /[\u0600-\u06FF]/.test(transcript)) {
    const evaluation = VoiceSttService.evaluateRecitation(ayah.arabicText, transcript);
    wordCoverageScore = evaluation.accuracyScore;
    missingWords = evaluation.wordEvaluations
      .filter((word) => word.status === 'missing')
      .map((word) => word.targetWord);
    const normalizedTarget = ayah.arabicText
      .split(/\s+/)
      .map((word) => word.trim())
      .filter(Boolean)
      .map((word) => word.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, ''));
    const normalizedSpoken = transcript
      .split(/\s+/)
      .map((word) => word.trim())
      .filter(Boolean)
      .map((word) => word.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, ''));
    extraWords = normalizedSpoken.filter((word) => !normalizedTarget.includes(word)).slice(0, 8);
  }

  if (assistanceUsed.includes('lihat_ayah')) {
    wordCoverageScore -= 18;
  } else if (assistanceUsed.includes('play_ayah')) {
    wordCoverageScore -= 12;
  } else if (assistanceUsed.includes('lihat_awalan')) {
    wordCoverageScore -= 6;
  }

  // Fluency score
  const fluencyScore = Math.min(
    70,
    Math.max(35, Math.round(timingScore * 0.5 + wordCoverageScore * 0.5))
  );

  // Initial provisional score awaiting AI verification. A real transcript can
  // distinguish a likely-correct reading, but it is still provisional until
  // the server/AI or a teacher verifies it.
  const overallScore = Math.min(
    transcript.length > 3 ? 85 : 55,
    Math.max(20, Math.round(wordCoverageScore * 0.5 + timingScore * 0.25 + fluencyScore * 0.25))
  );

  // ALWAYS needsReview until verified by AI or Teacher/Parent
  const needsReview = true;
  const scoreLabel = transcript.length > 3
    ? (wordCoverageScore >= 70 ? 'Bacaan terdeteksi, menunggu verifikasi AI...' : 'Ada kata yang perlu dilatih kembali...')
    : 'Sedang Menganalisis dengan AI Tartil...';

  return {
    overallScore,
    wordCoverageScore,
    timingScore,
    fluencyScore,
    missingWords,
    extraWords,
    durationSeconds: childDurationSeconds,
    referenceDurationSeconds,
    needsReview,
    scoreLabel,
    scoreStatus: 'observed',
  };
}
