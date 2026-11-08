import { AyahData, WordToken } from '../types';

/**
 * Canonical Quran source for the application.
 *
 * `public/data/quran.json` is the only runtime source. The service worker
 * caches that same verified asset for offline use, so a second 1 MB Quran
 * copy no longer needs to be embedded in every JavaScript build.
 */
export const CANONICAL_QURAN_SOURCE = '/data/quran.json' as const;
export const CANONICAL_QURAN_VERSION = 'quran-json-v1' as const;

const isStandaloneQuranMark = (text: string) => !/[\u0621-\u063A\u0641-\u064A]/.test(text.normalize('NFKC'));

/**
 * Converts Western digits to beautiful Arabic-Indic numerals for Mushaf ayah markers (١, ٢, ٣...)
 */
export function toArabicNumeral(n: number): string {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return n
    .toString()
    .split('')
    .map((d) => arabicDigits[parseInt(d, 10)] ?? d)
    .join('');
}

/**
 * Sanitizes words to ensure waqf symbols are merged into preceding words
 * so they are never rendered as standalone blank masks or floating pills.
 */
export function sanitizeWords(words?: WordToken[], rawArabicText?: string): WordToken[] {
  const source = words?.length ? words : (rawArabicText || '').split(' ').filter(Boolean).map((arabic, index) => ({
    index, arabic, transliteration: '', translation: '', startMs: index * 600, endMs: (index + 1) * 600,
  }));
  const result: WordToken[] = [];
  let leadingMarks = '';
  for (const w of source) {
    const text = (w.arabic || '').trim();
    if (!text) continue;
    if (isStandaloneQuranMark(text)) {
      if (result.length > 0) result[result.length - 1].arabic += ` ${text}`;
      else leadingMarks = [leadingMarks, text].filter(Boolean).join(' ');
    } else {
      result.push({
        ...w,
        index: result.length,
        arabic: leadingMarks ? `${leadingMarks} ${text}` : text,
      });
      leadingMarks = '';
    }
  }
  return result;
}

/**
 * Normalizes an array of AyahData ensuring proper words and metadata
 */
function normalizeAyahs(ayahs: any[], surahNumber: number): AyahData[] {
  return ayahs.map((a: any) => {
    const rawArabic = a.arabicText || a.teksArab || '';
    const words = sanitizeWords(a.words, rawArabic);

    return {
      surahNumber,
      ayahNumber: Number(a.ayahNumber || a.nomorAyat),
      arabicText: rawArabic,
      translationId: a.translationId || a.teksIndonesia || '',
      transliteration: a.transliteration || a.teksLatin || '',
      juz: Number(a.juz || 1),
      page: Number(a.page || 1),
      words,
    };
  });
}

/** Synchronous game cache, hydrated from the canonical Quran asset. */
export const VERIFIED_QURAN_DATA: Record<number, AyahData[]> = {};

// Initialize core cache
const FULL_QURAN_CACHE = new Map<number, AyahData[]>();

let canonicalQuranLoad: Promise<void> | null = null;
let canonicalQuranLoaded = false;

function isValidSurahNumber(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 114;
}

function validateCanonicalDataset(value: unknown): value is Record<string, any[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const dataset = value as Record<string, unknown>;
  const surahNumbers = Object.keys(dataset)
    .map(Number)
    .filter(isValidSurahNumber);

  // A canonical source must contain every surah. Returning a partial dataset
  // would silently create inconsistent content across modules.
  if (surahNumbers.length !== 114) return false;
  return surahNumbers.every((surahNumber) => {
    const ayahs = dataset[String(surahNumber)];
    return Array.isArray(ayahs) && ayahs.length > 0;
  });
}

async function loadCanonicalQuran(): Promise<void> {
  if (canonicalQuranLoaded) return;
  if (canonicalQuranLoad) return canonicalQuranLoad;

  canonicalQuranLoad = fetch(CANONICAL_QURAN_SOURCE, { headers: { Accept: 'application/json' } })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Canonical Quran source returned HTTP ${res.status}`);
      const dataset: unknown = await res.json();
      if (!validateCanonicalDataset(dataset)) {
        throw new Error('Canonical Quran source is incomplete or invalid');
      }

      Object.entries(dataset).forEach(([key, value]) => {
        const surahNumber = Number(key);
        FULL_QURAN_CACHE.set(surahNumber, normalizeAyahs(value, surahNumber));
      });
      canonicalQuranLoaded = true;
    })
    .finally(() => {
      canonicalQuranLoad = null;
    });

  return canonicalQuranLoad;
}

/**
 * Loads authentic ayahs for any of the 114 surahs.
 * Fast, reliable, never falls back to wrong surah.
 */
export async function getSurahAyahs(surahNumber: number): Promise<AyahData[]> {
  if (!isValidSurahNumber(surahNumber)) return [];

  // Normal reads always come from one canonical dataset. We intentionally do
  // not fall through to per-surah files or a third-party API: doing so can
  // produce different Arabic text, word boundaries, translations, and page
  // metadata for the same ayah.
  try {
    await loadCanonicalQuran();
    return FULL_QURAN_CACHE.get(surahNumber) || [];
  } catch (err) {
    // The PWA service worker caches the exact same canonical asset. Returning
    // an empty result is safer than silently substituting another Quran copy.
    console.warn(`[QuranData] Canonical source unavailable for surah ${surahNumber}`, err);
  }

  return [];
}

/** Loads and validates all 114 surahs for alignment/indexing work. */
export async function getCanonicalQuranData(): Promise<Record<number, AyahData[]>> {
  await loadCanonicalQuran();
  return Object.fromEntries(FULL_QURAN_CACHE.entries());
}

/**
 * Hydrates the legacy synchronous game catalog from the canonical source.
 * This keeps existing game APIs synchronous while ensuring they use the same
 * Quran dataset after the initial async load completes.
 */
export async function hydrateCanonicalQuranData(): Promise<void> {
  const data = await getCanonicalQuranData();
  Object.entries(data).forEach(([key, ayahs]) => {
    VERIFIED_QURAN_DATA[Number(key)] = ayahs;
  });
}
