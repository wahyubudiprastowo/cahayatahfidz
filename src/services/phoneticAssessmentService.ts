/**
 * Boundary for a real audio/phonetic recitation engine.
 *
 * The current Coach alignment is text-based (ASR transcript + Quran words).
 * Do not implement tajwid/makhraj scores in this file by reusing text
 * similarity: that would falsely present text accuracy as audio assessment.
 */
export type PhoneticAssessmentStatus = 'not_available' | 'ready' | 'failed';

export interface PhoneticAssessmentInput {
  audio: Blob;
  referenceArabic: string;
  age?: number | null;
  learningLevel?: string | null;
}

export interface PhoneticAssessmentResult {
  status: PhoneticAssessmentStatus;
  tajwidScore: number | null;
  makhrajScore: number | null;
  wordDiagnostics: Array<{
    referenceWord: string;
    status: 'not_scored' | 'correct' | 'needs_review';
    phonemeNotes?: string[];
  }>;
  provider: 'none' | 'phonetic_audio_model';
  reason: string;
}

/**
 * Safe default until a phoneme/audio model is installed and benchmarked.
 * This is intentionally not used to generate reward, mastery, or grades.
 */
export async function assessRecitationPhonetics(
  input: PhoneticAssessmentInput,
): Promise<PhoneticAssessmentResult> {
  void input;
  return {
    status: 'not_available',
    tajwidScore: null,
    makhrajScore: null,
    wordDiagnostics: [],
    provider: 'none',
    reason: 'Belum ada model audio fonetik tajwid/makhraj yang terpasang dan tervalidasi.',
  };
}

