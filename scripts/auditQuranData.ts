import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { sanitizeWords } from '../src/data/quranData';

type RawAyah = {
  ayahNumber?: number;
  arabicText?: string;
  translationId?: string;
  words?: Array<{ arabic: string }>;
};

const filePath = resolve(process.cwd(), 'public/data/quran.json');
const raw = JSON.parse(await readFile(filePath, 'utf8')) as Record<string, RawAyah[]>;
const surahNumbers = Object.keys(raw).map(Number).sort((a, b) => a - b);
const missing = Array.from({ length: 114 }, (_, index) => index + 1).filter((number) => !Array.isArray(raw[String(number)]) || raw[String(number)].length === 0);
const malformed = surahNumbers.flatMap((surahNumber) =>
  (raw[String(surahNumber)] || []).flatMap((ayah, index) => {
    const errors: string[] = [];
    if (!Number.isInteger(ayah.ayahNumber) || ayah.ayahNumber !== index + 1) errors.push('ayahNumber');
    if (!ayah.arabicText?.trim()) errors.push('arabicText');
    if (!ayah.translationId?.trim()) errors.push('translationId');
    if (ayah.words?.map(w => w.arabic).join(' ').replace(/\s+/g, ' ').trim() !== ayah.arabicText?.replace(/\s+/g, ' ').trim()) errors.push('wordTextMismatch');
    if (ayah.words) {
      const canonicalWordCount = ayah.words.filter((word) => /[\u0621-\u063A\u0641-\u064A]/.test(word.arabic.normalize('NFKC'))).length;
      if (sanitizeWords(ayah.words as any, ayah.arabicText).length !== canonicalWordCount) errors.push('coachWordIndexMismatch');
    }
    return errors.length ? [`${surahNumber}:${index + 1}(${errors.join(',')})`] : [];
  })
);

const ayahCount = Object.values(raw).reduce((sum, ayahs) => sum + ayahs.length, 0);
// Sample checked against Qur'an Kemenag, An-Nisa 4:1. Do not replace kasrah
// or shaddah based on their visual placement by a font.
const nisaOpening = raw['4']?.[0]?.arabicText || '';
if (!nisaOpening.includes('خَلَقَكُمْ مِّنْ نَّفْسٍ')) throw new Error('An-Nisa 4:1 regression: expected mim with kasrah, shaddah and nun sukun');
if (surahNumbers.length !== 114 || ayahCount !== 6236 || missing.length > 0 || malformed.length > 0) {
  console.error(JSON.stringify({ source: 'public/data/quran.json', surahCount: surahNumbers.length, missing, malformed: malformed.slice(0, 20) }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  source: 'public/data/quran.json',
  surahCount: surahNumbers.length,
  ayahCount: surahNumbers.reduce((total, number) => total + raw[String(number)].length, 0),
  status: 'structurally_valid',
  note: 'Structural and word-text checks only; not full official-source certification. An-Nisa 4:1 phrase checked against Quran Kemenag.',
}, null, 2));
