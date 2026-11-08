/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Ustadz AI observation engine. Browser/ASR evidence can inspect text coverage
 * and fluency, but it must not manufacture tajwid or makhraj scores.
 */

import { AiCorrectionResult, EvaluationGrade, ChildProfile } from '../types';

export interface AyahEvaluationContext {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  targetArabicText: string;
  targetTranslation: string;
  durationSeconds: number;
  audioLevel?: { peak?: number; avg?: number };
  spokenTranscript?: string;
  assistanceUsed?: string[];
  isSimulated?: boolean;
  // Child Profile Context for Age-Adaptive Pedagogy
  childName?: string;
  childAge?: number;
  learningLevel?: 'pemula' | 'menengah' | 'mahir';
}

/**
 * Makhorijul Huruf & Karakteristik Fonetik Huruf Al-Qur'an
 */
export interface LetterMakhrajGuide {
  letter: string;
  name: string;
  makhrajGroup: 'Al-Jauf' | 'Al-Halq' | 'Al-Lisan' | 'Asy-Syafatain' | 'Al-Khaisyum';
  description: string;
  childTip: string;
}

export const MAKHRAJ_REGISTRY: Record<string, LetterMakhrajGuide> = {
  'ء': {
    letter: 'ء',
    name: 'Hamzah',
    makhrajGroup: 'Al-Halq',
    description: 'Pangkal tenggorokan (Aqshal Halq)',
    childTip: 'Keluarkan bunyi "A" tegas dan bersih dari pangkal tenggorokan tanpa tersengal.',
  },
  'ه': {
    letter: 'ه',
    name: 'Ha',
    makhrajGroup: 'Al-Halq',
    description: 'Pangkal tenggorokan (Aqshal Halq)',
    childTip: 'Bunyikan huruf "Ha" dengan hembusan nafas ringan dari dalam tenggorokan.',
  },
  'ع': {
    letter: 'ع',
    name: '\'Ain',
    makhrajGroup: 'Al-Halq',
    description: 'Tengah tenggorokan (Wasathul Halq)',
    childTip: 'Keluarkan bunyi "\'Ain" dari tengah tenggorokan dengan menekan sedikit katup nafas, bedakan dari Hamzah.',
  },
  'ح': {
    letter: 'ح',
    name: 'Ha Halus',
    makhrajGroup: 'Al-Halq',
    description: 'Tengah tenggorokan (Wasathul Halq)',
    childTip: 'Hembuskan nafas bersih dan sejuk dari tengah tenggorokan (Ha pedas/halus).',
  },
  'غ': {
    letter: 'غ',
    name: 'Ghain',
    makhrajGroup: 'Al-Halq',
    description: 'Ujung tenggorokan (Adnal Halq)',
    childTip: 'Bunyikan huruf "Gha" tebal seperti suara berkumur ringan dari ujung tenggorokan.',
  },
  'خ': {
    letter: 'خ',
    name: 'Kha',
    makhrajGroup: 'Al-Halq',
    description: 'Ujung tenggorokan (Adnal Halq)',
    childTip: 'Lafalkan "Kha" dengan suara bergesek tebal khas di ujung tenggorokan.',
  },
  'ق': {
    letter: 'ق',
    name: 'Qaf',
    makhrajGroup: 'Al-Lisan',
    description: 'Pangkal lidah belakang menyentuh langit-langit lunak',
    childTip: 'Bunyikan "Qa" tebal dan bergetar kuat (qalqalah) saat sukun/waqaf.',
  },
  'ك': {
    letter: 'ك',
    name: 'Kaf',
    makhrajGroup: 'Al-Lisan',
    description: 'Pangkal lidah di bawah makhraj Qaf',
    childTip: 'Keluarkan desis nafas halus (hams) setelah membunyikan huruf "Ka".',
  },
  'ص': {
    letter: 'ص',
    name: 'Shad',
    makhrajGroup: 'Al-Lisan',
    description: 'Ujung lidah di atas gigi seri bawah',
    childTip: 'Tebalkan mulut (Isti\'la & Ithbaq) dan bunyikan desis siulan kuat (Sha).',
  },
  'ض': {
    letter: 'ض',
    name: 'Dhad',
    makhrajGroup: 'Al-Lisan',
    description: 'Tepi lidah kiri/kanan menyentuh gigi geraham atas',
    childTip: 'Rapatkan tepi lidah ke deretan gigi geraham atas, bunyikan memanjang (Istithalah).',
  },
  'ط': {
    letter: 'ط',
    name: 'Tha',
    makhrajGroup: 'Al-Lisan',
    description: 'Ujung lidah menyentuh pangkal gigi seri atas',
    childTip: 'Bunyikan "Tha" paling tebal dan mantap di antara huruf dal dan ta.',
  },
  'ظ': {
    letter: 'ظ',
    name: 'Zha',
    makhrajGroup: 'Al-Lisan',
    description: 'Ujung lidah menempel di ujung gigi seri atas',
    childTip: 'Keluarkan sedikit ujung lidah menyentuh ujung gigi seri atas dengan suara tebal.',
  },
  'ذ': {
    letter: 'ذ',
    name: 'Dzal',
    makhrajGroup: 'Al-Lisan',
    description: 'Ujung lidah menyentuh ujung gigi seri atas (tipis)',
    childTip: 'Sentuhkan sedikit ujung lidah ke ujung gigi seri atas dengan desis lembut.',
  },
  'ث': {
    letter: 'ث',
    name: 'Tsa',
    makhrajGroup: 'Al-Lisan',
    description: 'Ujung lidah menyentuh ujung gigi seri atas',
    childTip: 'Hembuskan nafas lembut dengan ujung lidah sedikit terlihat di ujung gigi.',
  },
};

/**
 * Extracts letter-specific makhraj tips based on target Arabic text
 */
export function extractMakhrajTipsForAyah(arabicText: string): string[] {
  const tips: string[] = [];
  const chars = Array.from(arabicText);

  // Look for prominent letters
  for (const [letter, guide] of Object.entries(MAKHRAJ_REGISTRY)) {
    if (chars.includes(letter) && tips.length < 3) {
      tips.push(`Huruf ${guide.name} (${guide.letter}): ${guide.childTip}`);
    }
  }

  if (tips.length === 0) {
    tips.push('Jaga panjang bacaan Mad Thabi\'i tepat 2 harakat (jangan terburu-buru).');
    tips.push('Lafalkan harakat fathah, kasrah, dan dhammah dengan membuka mulut sempurna.');
  }

  return tips;
}

/**
 * Age-Adaptive Pedagogy Calibration
 */
export function getAgeAdaptiveCalibration(age: number = 8, level: string = 'pemula'): {
  toleranceFactor: number;
  tempoPace: string;
  pedagogyGuidance: string;
} {
  if (age <= 7 || level === 'pemula') {
    return {
      toleranceFactor: 1.25,
      tempoPace: 'Perlahan & tenang (1.4x - 2.0x durasi standar qari dewasa)',
      pedagogyGuidance:
        'SANTRI USIA DINI (4-7 TAHUN / PEMULA): Prioritaskan kelengkapan lafal ayat, harakat pokok, dan mad thabi\'i. Maklumi keterbatasan fisiologi pita suara anak dan pelafalan huruf yang masih dalam masa pertumbuhan lisan. Berikan dorongan kasih sayang dan apresiasi tinggi.',
    };
  }

  if (age <= 11 || level === 'menengah') {
    return {
      toleranceFactor: 1.1,
      tempoPace: 'Sedang & tartil teratur (1.1x - 1.5x durasi standar)',
      pedagogyGuidance:
        'SANTRI USIA SEKOLAH (8-11 TAHUN / MENENGAH): Evaluasi konsistensi panjang mad 2 harakat, dengung ghunnah (nun/mim tasydid), dan pantulan qolqolah. Koreksi makhraj tipis/tebal dengan bahasa yang bersahabat.',
    };
  }

  return {
    toleranceFactor: 1.0,
    tempoPace: 'Tartil mutqin standar (1.0x - 1.3x durasi standar)',
    pedagogyGuidance:
      'SANTRI USIA MAHIR / REMAJA (12+ TAHUN): Terapkan standar tahsin tajwid mutqin lengkap, termasuk kesempurnaan shifatul huruf, tafkhim/tarqiq, dan wakaf/ibtida\'.',
  };
}

/**
 * Generates the standardized Gemini prompt under the Ustadz AI Evaluation Rubric
 */
export function buildUstadzAiPrompt(ctx: AyahEvaluationContext): string {
  const words = ctx.targetArabicText.trim().split(/\s+/);
  const wordCount = Math.max(1, words.length);
  const referenceDuration = Math.max(3, Math.round(wordCount * 1.3));
  const childAge = ctx.childAge || 8;
  const childName = ctx.childName || 'Ananda';
  const calibration = getAgeAdaptiveCalibration(childAge, ctx.learningLevel);
  const makhrajHighlights = extractMakhrajTipsForAyah(ctx.targetArabicText);

  return `Anda adalah "Dewan Penguji Ustadz AI Cahaya Tahfiz" — Ahli Qira'at dan Tajwid bersanad yang bersikap adil, teliti, amanah, mendidik, dan penuh kasih sayang kepada anak-anak.

PROFIL SANTRI:
- Nama: ${childName}
- Usia: ${childAge} tahun
- Tingkat Belajar: ${ctx.learningLevel || 'pemula'}
- Pedoman Kalibrasi Usia: ${calibration.pedagogyGuidance}
- Tempo Wajar: ${calibration.tempoPace}

TARGET SETORAN AYAT AL-QUR'AN:
- Surat: ${ctx.surahName} (Surat ke-${ctx.surahNumber})
- Ayat: ${ctx.ayahNumber}
- Teks Wajib: "${ctx.targetArabicText}"
- Terjemahan: "${ctx.targetTranslation}"
- Jumlah Kata: ${wordCount} kata
- Durasi Rekaman Santri: ${ctx.durationSeconds} detik (durasi wajar: ~${referenceDuration} detik)
- Bantuan yang digunakan: ${ctx.assistanceUsed && ctx.assistanceUsed.length > 0 ? ctx.assistanceUsed.join(', ') : 'Mandiri tanpa bantuan'}
${ctx.spokenTranscript ? `- Deteksi Suara (Transkrip Fonetik): "${ctx.spokenTranscript}"` : ''}

RUBRIK PENILAIAN STANDAR TAHFIZ (WAJIB DIIKUTI):
1. VALIDASI KEASLIAN LAFAL AYAT:
   - Pastikan rekaman suara benar-benar berisi pelafalan ayat Quran target ("${ctx.targetArabicText}").
   - Jika audio berupa: suara hening, obrolan bahasa selain Arab, candaan, gumaman tanpa ayat, atau surah lain:
     * status: "not_scored" (audio tidak dapat diamati; jangan mengubahnya menjadi nilai pelafalan)
     * grade: "perlu_ulang"
     * isPassed: false
     * encouragementEmoji: "🤲"
     * feedback: "Afwan ${childName}, rekaman suara belum melafalkan Ayat ${ctx.ayahNumber}. Yuk dengarkan contoh qari dan rekam kembali dengan membaca: ${ctx.targetArabicText}."

2. EVALUASI BACAAN SANTRI:
   - Kelengkapan kata & harakat (Accuracy, bobot 40%): seluruh kata dalam ayat terbaca tanpa tertinggal.
   - Tajwid dan makhraj: JANGAN memberi skor atau menyimpulkan kualitas audio. Jika relevan, tampilkan sebagai belum dinilai dan arahkan ke guru.
   - Kelancaran & Nafas (Fluency, bobot 25%): tempo membaca tartil dan ritme teratur sesuai usia ${childAge} tahun.

3. STANDAR KELULUSAN:
   - overallScore hanya observasi kecocokan teks dan kelancaran; bukan nilai resmi.
   - isPassed harus false sampai hasil disahkan guru atau engine fonetik tervalidasi.

Kembalikan jawaban HANYA dalam format JSON:
{
  "overallScore": number (0-100),
  "grade": "mumtaz" | "jayyid" | "perlu_ulang",
  "accuracyScore": number (0-100),
  "tajwidScore": null,
  "fluencyScore": number (0-100),
  "feedback": string (ulasan hangat berbahasa Indonesia mendidik menyebut nama santri),
  "tajwidNotes": string[] (catatan tajwid spesifik pada ayat ini),
  "makhrajTips": string[] (opsional; panduan belajar berbasis teks, bukan hasil audio),
  "encouragementEmoji": string (emoji semangat santri),
  "correctedLafal": string (opsional),
  "isPassed": boolean (true jika score >= 70)
}`;
}

/**
 * Offline & Fallback Evaluator utilizing phonetic matching and child-age calibrated rubric
 */
export function evaluateOfflineUstadzRubric(ctx: AyahEvaluationContext): AiCorrectionResult {
  const words = ctx.targetArabicText.trim().split(/\s+/);
  const wordCount = Math.max(1, words.length);
  const referenceDuration = Math.max(3, Math.round(wordCount * 1.3));
  const childAge = ctx.childAge || 8;
  const childName = ctx.childName || 'Ananda';
  const makhrajTips = extractMakhrajTipsForAyah(ctx.targetArabicText);

  // Use the same target-vs-transcript comparison as the browser feedback when
  // the hosted AI is unavailable. This prevents the offline fallback from
  // passing an unrelated Arabic recording merely because it has sound.
  let transcriptAccuracy: number | null = null;
  if (ctx.spokenTranscript && /[\u0600-\u06FF]/.test(ctx.spokenTranscript)) {
    const targetWords = ctx.targetArabicText.trim().split(/\s+/).filter(Boolean);
    const spokenWords = ctx.spokenTranscript.trim().split(/\s+/).filter(Boolean);
    const normalize = (value: string) => value
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[إأآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
    let matched = 0;
    const used = new Set<number>();
    for (const target of targetWords) {
      const normalizedTarget = normalize(target);
      let found = -1;
      for (let index = 0; index < spokenWords.length; index += 1) {
        if (!used.has(index) && normalize(spokenWords[index]) === normalizedTarget) {
          found = index;
          break;
        }
      }
      if (found >= 0) {
        used.add(found);
        matched += 1;
      }
    }
    transcriptAccuracy = Math.round((matched / Math.max(1, targetWords.length)) * 100);
  }

  // 1. Simulation Check
  if (ctx.isSimulated) {
    return {
      overallScore: 0,
      grade: 'perlu_ulang',
      accuracyScore: 0,
      tajwidScore: null,
      scoringStatus: 'not_scored',
      fluencyScore: 0,
      encouragementEmoji: '🎙️',
      makhrajTips,
      feedback: `Mode latihan mandiri santri. Nilai kelulusan mutqin memerlukan rekaman suara asli melalui mikrofon santri ya ${childName}.`,
      tajwidNotes: ['Tajwid dan makhraj belum dinilai otomatis; minta verifikasi guru bila diperlukan.'],
      isPassed: false,
      scoreStatus: 'not_scored',
      evaluatedAt: new Date().toISOString(),
      modelUsed: 'ustadz-ai-offline-sim',
    };
  }

  // 2. Volume & Empty check
  const peak = ctx.audioLevel?.peak;
  if ((peak !== undefined && peak < 12) || ctx.durationSeconds < 1) {
    return {
      overallScore: 0,
      grade: 'perlu_ulang',
      accuracyScore: 0,
      tajwidScore: null,
      scoringStatus: 'not_scored',
      fluencyScore: 0,
      encouragementEmoji: '🗣️',
      makhrajTips,
      feedback: `Suara belum terdengar jelas pada mikrofon. Mohon dekatkan perangkat dan bacakan Ayat ${ctx.ayahNumber} dengan suara lantang ya ${childName}.`,
      tajwidNotes: ['Tajwid dan makhraj belum dinilai otomatis; hasil ini hanya observasi rekaman.'],
      isPassed: false,
      scoreStatus: 'audio_not_observable',
      evaluatedAt: new Date().toISOString(),
      modelUsed: 'ustadz-ai-offline-silence',
    };
  }

  // 3. Duration pacing check
  const ratio = ctx.durationSeconds / referenceDuration;
  let timingScore = 75;
  if (ratio < 0.45 && wordCount >= 3) {
    timingScore = 30;
  } else if (ratio > 2.5) {
    timingScore = 55;
  } else if (ratio >= 0.7 && ratio <= 1.8) {
    timingScore = 88;
  }

  // Sound level and duration alone cannot prove that the requested ayah was
  // recited. Without an Arabic transcript, keep this as an observation gap
  // instead of manufacturing a numeric pronunciation score.
  if (transcriptAccuracy === null) {
    return {
      overallScore: 0,
      grade: 'perlu_ulang',
      accuracyScore: 0,
      tajwidScore: null,
      scoringStatus: 'not_scored',
      fluencyScore: 0,
      encouragementEmoji: '📝',
      makhrajTips,
      feedback: `Rekaman Ayat ${ctx.ayahNumber} tersimpan, tetapi transkrip Arab belum tersedia untuk memvalidasi kelengkapan bacaan ${childName}. Rekam ulang saat ASR tersedia atau minta verifikasi guru.`,
      tajwidNotes: ['Tajwid dan makhraj belum dinilai otomatis dari hasil ini.'],
      isPassed: false,
      scoreStatus: 'not_scored',
      evaluatedAt: new Date().toISOString(),
      modelUsed: 'ustadz-ai-no-transcript',
    };
  }

  // Assistance penalty and transcript evidence
  // Without a transcript, the offline fallback cannot prove that the child
  // recited the requested ayah. It must remain a review result rather than
  // silently awarding a passing score from volume and duration alone.
  let accuracyScore = transcriptAccuracy;
  const assistance = ctx.assistanceUsed || [];
  if (assistance.includes('lihat_ayah')) accuracyScore -= 18;
  if (assistance.includes('play_ayah')) accuracyScore -= 12;
  if (assistance.includes('lihat_awalan')) accuracyScore -= 6;

  if (transcriptAccuracy !== null && transcriptAccuracy < 45) {
    accuracyScore = Math.min(accuracyScore, 35);
  }

  // Age tolerance
  if (childAge <= 7) {
    accuracyScore = Math.min(95, accuracyScore + 8);
    timingScore = Math.min(95, timingScore + 6);
  }

  const fluencyScore = Math.round(timingScore * 0.95);
  const overallScore = Math.round(accuracyScore * 0.65 + fluencyScore * 0.35);
  const isPassed = false;
  const grade: EvaluationGrade = overallScore >= 85 ? 'mumtaz' : overallScore >= 70 ? 'jayyid' : 'perlu_ulang';

  return {
    overallScore,
    grade,
    accuracyScore,
    tajwidScore: null,
    scoringStatus: 'text_alignment_only',
    fluencyScore,
    encouragementEmoji: grade === 'mumtaz' ? '🌟' : isPassed ? '👍' : '💪',
    makhrajTips,
    feedback: transcriptAccuracy === null
      ? `Rekaman Ayat ${ctx.ayahNumber} sudah tersimpan, tetapi transkrip Arab belum tersedia untuk memvalidasi kelengkapan ayat. Rekam ulang saat koneksi/ASR tersedia atau minta verifikasi guru.`
      : isPassed
      ? `Masya Allah ${childName}! Kecocokan teks Ayat ${ctx.ayahNumber} terlihat baik. Penilaian tajwid dan makhraj tetap memerlukan guru atau engine fonetik tervalidasi.`
      : `Alhamdulillah ${childName} sudah berusaha merekam Ayat ${ctx.ayahNumber}. Yuk dengarkan contoh qari sekali lagi dan lafalkan dengan tenang secara tuntas!`,
    tajwidNotes: [
      'Jaga ketukan tempo tartil secara stabil.',
      'Tajwid dan makhraj belum dinilai otomatis dari hasil ini.',
    ],
    isPassed,
    scoreStatus: 'observed',
    evaluatedAt: new Date().toISOString(),
    modelUsed: 'ustadz-ai-rubric-v2',
  };
}
