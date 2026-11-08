export type RecitationCoachGuidanceTone = 'emerald' | 'amber' | 'rose' | 'slate';

export type RecitationCoachWordStatus = 'matched' | 'missing' | 'extra' | 'repeated' | 'substitution';

export type RecitationCoachGuidanceInput = {
  eventType?: string | null;
  positionCommitted?: boolean;
  matchedAyah?: number | null;
  matchedWordIndex?: number | null;
  matchedCount?: number;
  missingCount?: number;
  extraCount?: number;
  repeatedCount?: number;
  substitutionCount?: number;
  skippedAyahCount?: number;
  transcriptWordCount?: number;
  mode?: 'tracking' | 'search' | 'follow_along' | 'test' | null;
};

export type RecitationCoachGuidance = {
  headline: string;
  finding: string;
  nextStep: string;
  tone: RecitationCoachGuidanceTone;
};

export type RecitationCoachWordCounts = Record<RecitationCoachWordStatus, number>;

export const getRecitationCoachEventLabel = (eventType?: string | null): string => ({
  in_order: 'bacaan mengikuti urutan',
  word_mismatch: 'ada kata yang perlu dicek ulang',
  skip_ayah: 'mungkin ada ayat yang terlewat',
  wrong_ayah: 'ayatnya belum cocok',
  backward_reading: 'urutan bacaan belum cocok',
  page_mismatch: 'posisi halaman belum cocok',
  low_confidence: 'posisi belum bisa dipastikan',
}[String(eventType || 'low_confidence')] || 'belum bisa dipastikan');

export const getRecitationCoachModeLabel = (mode?: string | null): string => ({
  tracking: 'mengikuti bacaan',
  follow_along: 'mengikuti bacaan',
  search: 'mencari posisi bacaan',
  detection: 'menemukan ayat',
  correction: 'mengulang bagian',
  test: 'uji hafalan',
}[String(mode || '')] || 'pengamatan bacaan');

export type RecitationCoachAyahSummary = RecitationCoachWordCounts & {
  ayah: number;
  label: 'selaras' | 'perlu_diulang' | 'belum_cukup_data';
};

export const countRecitationCoachWords = (
  diagnostics: Array<{ status?: string }> | null | undefined,
): RecitationCoachWordCounts => {
  const counts: RecitationCoachWordCounts = {
    matched: 0,
    missing: 0,
    extra: 0,
    repeated: 0,
    substitution: 0,
  };

  for (const item of diagnostics || []) {
    if (item.status && item.status in counts) {
      counts[item.status as RecitationCoachWordStatus] += 1;
    }
  }
  return counts;
};

export const summarizeRecitationCoachAyahs = (
  diagnostics: Array<{ ayah?: number | null; status?: string }> | null | undefined,
): RecitationCoachAyahSummary[] => {
  const grouped = new Map<number, RecitationCoachWordCounts>();
  for (const item of diagnostics || []) {
    if (!Number.isInteger(item.ayah) || !item.status || !(item.status in {
      matched: true,
      missing: true,
      extra: true,
      repeated: true,
      substitution: true,
    })) continue;
    const ayah = Number(item.ayah);
    const current = grouped.get(ayah) || { matched: 0, missing: 0, extra: 0, repeated: 0, substitution: 0 };
    current[item.status as RecitationCoachWordStatus] += 1;
    grouped.set(ayah, current);
  }

  return [...grouped.entries()].sort(([a], [b]) => a - b).map(([ayah, counts]) => ({
    ayah,
    ...counts,
    label: counts.missing + counts.extra + counts.repeated + counts.substitution > 0
      ? 'perlu_diulang'
      : counts.matched > 0 ? 'selaras' : 'belum_cukup_data',
  }));
};

/**
 * Human-facing practice guidance only. This deliberately never presents an
 * ASR/alignment result as a tajwid, makhraj, or official memorisation score.
 */
export const getRecitationCoachGuidance = (input: RecitationCoachGuidanceInput): RecitationCoachGuidance => {
  const matched = input.matchedCount || 0;
  const missing = input.missingCount || 0;
  const extra = input.extraCount || 0;
  const repeated = input.repeatedCount || 0;
  const substitution = input.substitutionCount || 0;
  const skipped = input.skippedAyahCount || 0;
  const transcriptWordCount = input.transcriptWordCount || 0;
  const hasPosition = input.positionCommitted === true && input.matchedAyah != null;
  const position = hasPosition
    ? `Ayat ${input.matchedAyah}${input.matchedWordIndex == null ? '' : `, sekitar kata ${input.matchedWordIndex + 1}`}`
    : 'posisi belum cukup pasti';

  if (input.eventType === 'skip_ayah' || skipped > 0) {
    return {
      headline: 'Ada bagian yang mungkin terlewat',
      finding: `Coach terakhir menemukan ${position}. Ini petunjuk dari transkrip, jadi dengarkan ulang ayat yang ditandai sebelum menyimpulkan bacaan salah.`,
      nextStep: 'Ulangi dari satu ayat sebelum tanda terakhir, lalu lanjutkan perlahan agar urutannya mudah diikuti.',
      tone: 'amber',
    };
  }

  if (input.eventType === 'backward_reading' || input.eventType === 'wrong_ayah') {
    return {
      headline: 'Posisi bacaan perlu ditemukan lagi',
      finding: 'Urutan yang terdengar belum cukup cocok dengan ayat aktif. Bisa terjadi karena mulai dari ayat lain, jeda panjang, atau suara belum jelas.',
      nextStep: 'Mulai dari awal ayat yang dipilih dengan satu tarikan suara yang jelas; Coach akan mencoba mencari posisi kembali.',
      tone: 'amber',
    };
  }

  if (input.eventType === 'word_mismatch' || substitution > 0 || missing > 0 || extra > 0 || repeated > 0) {
    const details: string[] = [];
    if (substitution > 0) details.push(`${substitution} kata terdengar berbeda`);
    if (missing > 0) details.push(`${missing} kata belum terdengar`);
    if (extra > 0) details.push(`${extra} kata tambahan`);
    if (repeated > 0) details.push(`${repeated} pengulangan`);
    return {
      headline: 'Ada bagian yang baiknya didengar ulang',
      finding: `${details.join(', ')}. Hasil ini adalah petunjuk teks dari ASR, bukan vonis bacaan atau penilaian tajwid.`,
      nextStep: hasPosition
        ? `Putar ulang ${position}, cek mushaf, lalu ulangi hanya bagian yang ditandai.`
        : 'Putar ulang rekaman dan coba lagi dengan tempo nyaman serta jarak mikrofon yang konsisten.',
      tone: 'amber',
    };
  }

  if (input.eventType === 'in_order' && matched > 0) {
    return {
      headline: 'Posisi bacaan berhasil diikuti',
      finding: `${matched} kata terdengar selaras pada ${position}.`,
      nextStep: 'Lanjutkan dengan tempo yang nyaman. Setelah selesai, dengarkan ulang bagian yang ingin diperkuat.',
      tone: 'emerald',
    };
  }

  return {
    headline: 'Bacaan sudah terdengar, tapi posisinya belum ketemu',
    finding: matched > 0
      ? `${matched} kata sempat terdengar, tetapi ${position} belum cukup kuat untuk dipastikan.`
      : transcriptWordCount > 0
        ? `Transkrip ${transcriptWordCount} kata sudah diterima, tetapi posisi Quran belum dikunci. Ini belum berarti bacaanmu salah.`
        : 'Belum ada cukup kata yang dapat dipakai untuk memastikan posisi bacaan.',
    nextStep: transcriptWordCount > 0
      ? 'Lanjutkan satu ayat dengan tempo nyaman. Jika hasil ini terasa tidak sesuai, putar ulang rekaman dan coba lagi; hasil ASR dapat keliru.'
      : 'Baca satu ayat dengan suara sedikit lebih jelas dan jeda alami; jangan mengulang terlalu cepat saat Coach sedang mencari posisi.',
    tone: 'slate',
  };
};
