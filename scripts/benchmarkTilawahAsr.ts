import 'dotenv/config';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import process from 'node:process';
import { transcribeArabicAudio } from '../src/services/arabicAsr';
import { transcribeWithQuranAsr } from '../src/services/quranAsr';
import { arabicTokens } from '../src/services/recitationAlignment';

type BenchmarkItem = {
  id: string;
  audioPath: string;
  reference: string;
  tags: string[];
  mimeType?: string;
  license: string;
  consent: 'documented';
  referenceReviewed: true;
};

type BenchmarkDataset = {
  schemaVersion: 'quran-asr-benchmark-v1';
  dataOwner: string;
  retentionPolicy: string;
  items: BenchmarkItem[];
};

type ItemResult = {
  id: string;
  tags: string[];
  status: 'completed' | 'unavailable' | 'failed';
  reason: string | null;
  latencyMs: number | null;
  wordErrorRate: number | null;
  characterErrorRate: number | null;
  referenceWordCount: number;
  referenceCharacterCount: number;
  errorCount: number | null;
  characterErrorCount: number | null;
  exactMatch: boolean | null;
  asrQuality: ReturnType<typeof transcribeArabicAudio> extends Promise<infer Result> ? Result extends { asrQuality: infer Quality } ? Quality : unknown : unknown;
};

const mimeByExtension: Record<string, string> = {
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.mp4': 'audio/mp4',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
};

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function usage(): never {
  console.error('Usage: npm run benchmark:asr -- dataset.json [--provider groq|quran] [--out result.json] [--dry-run]');
  process.exit(2);
}

function validateDataset(value: unknown): BenchmarkDataset {
  const dataset = value as Partial<BenchmarkDataset>;
  if (dataset.schemaVersion !== 'quran-asr-benchmark-v1' || !dataset.dataOwner || !dataset.retentionPolicy || !Array.isArray(dataset.items) || dataset.items.length === 0) {
    throw new Error('Dataset harus memakai schema quran-asr-benchmark-v1, dataOwner, retentionPolicy, dan items; audio tanpa provenance/retensi ditolak.');
  }
  return {
    schemaVersion: 'quran-asr-benchmark-v1',
    dataOwner: String(dataset.dataOwner),
    retentionPolicy: String(dataset.retentionPolicy),
    items: dataset.items.map((item, index) => {
    const candidate = item as Partial<BenchmarkItem>;
    if (!candidate.id || !candidate.audioPath || !candidate.reference || !Array.isArray(candidate.tags) || !candidate.tags.length) throw new Error(`Item ${index + 1} wajib memiliki id, audioPath, reference, dan tags.`);
    if (candidate.audioPath.startsWith('/') || candidate.audioPath.includes('..')) throw new Error(`audioPath item ${candidate.id} harus relatif di dalam folder dataset.`);
    if (candidate.license !== 'documented') throw new Error(`Item ${candidate.id} wajib memiliki license: documented.`);
    if (candidate.consent !== 'documented') throw new Error(`Item ${candidate.id} wajib memiliki consent: documented.`);
    if (candidate.referenceReviewed !== true) throw new Error(`Reference item ${candidate.id} harus ditinjau manusia.`);
    if (!arabicTokens(candidate.reference).length) throw new Error(`Reference item ${candidate.id} tidak memiliki token Arab.`);
    return {
      id: String(candidate.id),
      audioPath: String(candidate.audioPath),
      reference: String(candidate.reference),
      tags: candidate.tags.map(String),
      mimeType: candidate.mimeType ? String(candidate.mimeType) : undefined,
      license: 'documented',
      consent: 'documented',
      referenceReviewed: true,
    };
    }),
  };
}

function editDistance(reference: string[], hypothesis: string[]): number {
  const previous = Array.from({ length: hypothesis.length + 1 }, (_, index) => index);
  for (let row = 1; row <= reference.length; row += 1) {
    let diagonal = previous[0];
    previous[0] = row;
    for (let column = 1; column <= hypothesis.length; column += 1) {
      const above = previous[column];
      previous[column] = reference[row - 1] === hypothesis[column - 1]
        ? diagonal
        : 1 + Math.min(diagonal, previous[column], previous[column - 1]);
      diagonal = above;
    }
  }
  return previous[hypothesis.length];
}

function characterErrorRate(reference: string, hypothesis: string): number {
  const expected = [...arabicTokens(reference).join('')];
  const actual = [...arabicTokens(hypothesis).join('')];
  return expected.length ? editDistance(expected, actual) / expected.length : 0;
}

function percentile(values: number[], fraction: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

const requiredConditions = ['child_voice', 'adult_voice', 'noise', 'accent', 'slow_tempo', 'long_waqaf', 'repetition', 'skipped_ayah', 'backward_reading', 'mobile_microphone', 'network_retry'];

function summarize(results: ItemResult[]) {
  const completed = results.filter((result) => result.status === 'completed' && result.wordErrorRate !== null);
  const latencies = completed.flatMap((result) => result.latencyMs == null ? [] : [result.latencyMs]);
  const byCondition: Record<string, { itemCount: number; evaluatedCount: number; unavailableCount: number; status: 'evaluated' | 'not_evaluated'; wordErrorRate: number | null; characterErrorRate: number | null; exactMatchRate: number | null; p50LatencyMs: number | null; p95LatencyMs: number | null }> = {};
  for (const condition of requiredConditions) byCondition[condition] = { itemCount: 0, evaluatedCount: 0, unavailableCount: 0, status: 'not_evaluated', wordErrorRate: null, characterErrorRate: null, exactMatchRate: null, p50LatencyMs: null, p95LatencyMs: null };
  for (const result of results) {
    for (const tag of result.tags) {
      const bucket = byCondition[tag] || { itemCount: 0, evaluatedCount: 0, unavailableCount: 0, status: 'not_evaluated' as const, wordErrorRate: null, characterErrorRate: null, exactMatchRate: null, p50LatencyMs: null, p95LatencyMs: null };
      bucket.itemCount += 1;
      if (result.status === 'completed') bucket.evaluatedCount += 1;
      else bucket.unavailableCount += 1;
      byCondition[tag] = bucket;
    }
  }
  for (const [tag, bucket] of Object.entries(byCondition)) {
    const tagged = completed.filter((result) => result.tags.includes(tag));
    const totalErrors = tagged.reduce((sum, result) => sum + Number(result.errorCount || 0), 0);
    const totalReferenceWords = tagged.reduce((sum, result) => sum + result.referenceWordCount, 0);
    const exact = tagged.filter((result) => result.exactMatch).length;
    bucket.status = tagged.length ? 'evaluated' : 'not_evaluated';
    bucket.wordErrorRate = totalReferenceWords ? Number((totalErrors / totalReferenceWords).toFixed(4)) : null;
    const totalReferenceCharacters = tagged.reduce((sum, result) => sum + result.referenceCharacterCount, 0);
    const totalCharacterErrors = tagged.reduce((sum, result) => sum + Number(result.characterErrorCount || 0), 0);
    bucket.characterErrorRate = totalReferenceCharacters ? Number((totalCharacterErrors / totalReferenceCharacters).toFixed(4)) : null;
    bucket.exactMatchRate = tagged.length ? Number((exact / tagged.length).toFixed(4)) : null;
    bucket.p50LatencyMs = percentile(tagged.flatMap((result) => result.latencyMs == null ? [] : [result.latencyMs]), 0.5);
    bucket.p95LatencyMs = percentile(tagged.flatMap((result) => result.latencyMs == null ? [] : [result.latencyMs]), 0.95);
  }
  const totalErrors = completed.reduce((sum, result) => sum + Number(result.errorCount || 0), 0);
  const totalReferenceWords = completed.reduce((sum, result) => sum + result.referenceWordCount, 0);
  const totalReferenceCharacters = completed.reduce((sum, result) => sum + result.referenceCharacterCount, 0);
  const totalCharacterErrors = completed.reduce((sum, result) => sum + Number(result.characterErrorCount || 0), 0);
  return {
    itemCount: results.length,
    evaluatedCount: completed.length,
    unavailableOrFailedCount: results.length - completed.length,
    wordErrorRate: totalReferenceWords ? Number((totalErrors / totalReferenceWords).toFixed(4)) : null,
    characterErrorRate: totalReferenceCharacters ? Number((totalCharacterErrors / totalReferenceCharacters).toFixed(4)) : null,
    averageItemWer: completed.length ? Number((completed.reduce((sum, result) => sum + Number(result.wordErrorRate || 0), 0) / completed.length).toFixed(4)) : null,
    exactMatchRate: completed.length ? Number((completed.filter((result) => result.exactMatch).length / completed.length).toFixed(4)) : null,
    p50LatencyMs: percentile(latencies, 0.5),
    p95LatencyMs: percentile(latencies, 0.95),
    byCondition,
  };
}

const datasetPath = process.argv[2];
if (!datasetPath || datasetPath.startsWith('--')) usage();
const provider = arg('--provider') || 'groq';
if (!['groq', 'quran'].includes(provider)) usage();
const dataset = validateDataset(JSON.parse(await readFile(resolve(datasetPath), 'utf8')));
const items = dataset.items;
if (hasFlag('--dry-run')) {
  for (const item of items) {
    const filePath = resolve(datasetPath, '..', item.audioPath);
    const fileInfo = await stat(filePath);
    if (fileInfo.size > 12 * 1024 * 1024) throw new Error(`Audio item ${item.id} melebihi batas 12 MB.`);
  }
  console.log(JSON.stringify({ ready: true, provider, schemaVersion: dataset.schemaVersion, dataOwner: dataset.dataOwner, itemCount: items.length, tags: [...new Set(items.flatMap((item) => item.tags))] }, null, 2));
  process.exit(0);
}
if (provider === 'groq' && !process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY belum tersedia; benchmark audio tidak boleh berjalan tanpa provider nyata.');
if (provider === 'quran' && !process.env.QURAN_ASR_ENGINE_URL) throw new Error('QURAN_ASR_ENGINE_URL belum tersedia; gunakan --dry-run atau konfigurasi GPU ASR terlebih dahulu.');

const baseDirectory = resolve(datasetPath, '..');
const results: ItemResult[] = [];
for (const item of items) {
  const filePath = resolve(baseDirectory, item.audioPath);
  const file = await readFile(filePath);
  const fileInfo = await stat(filePath);
  const mimeType = item.mimeType || mimeByExtension[extname(filePath).toLowerCase()];
  if (!mimeType) throw new Error(`Mime type audio item ${item.id} tidak dikenali.`);
  if (fileInfo.size > 12 * 1024 * 1024) throw new Error(`Audio item ${item.id} melebihi batas 12 MB.`);
  const startedAt = Date.now();
  const asr = provider === 'quran'
    ? await transcribeWithQuranAsr({ url: process.env.QURAN_ASR_ENGINE_URL, token: process.env.QURAN_ASR_ENGINE_TOKEN, model: process.env.QURAN_ASR_ENGINE_MODEL, mode: 'only' }, new Uint8Array(file), mimeType)
    : await transcribeArabicAudio(process.env.GROQ_API_KEY, new Uint8Array(file), mimeType);
  const latencyMs = Date.now() - startedAt;
  const referenceWords = arabicTokens(item.reference);
  const hypothesisWords = asr.transcript ? arabicTokens(asr.transcript) : [];
  const errors = asr.status === 'completed' ? editDistance(referenceWords, hypothesisWords) : null;
  const characterErrors = asr.status === 'completed' ? Math.round(characterErrorRate(item.reference, asr.transcript || '') * [...arabicTokens(item.reference).join('')].length) : null;
  results.push({
    id: item.id,
    tags: item.tags || ['untagged'],
    status: asr.status,
    reason: asr.reason,
    latencyMs: asr.status === 'completed' ? latencyMs : null,
    wordErrorRate: errors === null ? null : Number((errors / Math.max(1, referenceWords.length)).toFixed(4)),
    characterErrorRate: characterErrors === null ? null : Number((characterErrors / Math.max(1, [...arabicTokens(item.reference).join('')].length)).toFixed(4)),
    referenceWordCount: referenceWords.length,
    errorCount: errors,
    referenceCharacterCount: [...arabicTokens(item.reference).join('')].length,
    characterErrorCount: characterErrors,
    exactMatch: asr.status === 'completed' ? errors === 0 : null,
    asrQuality: asr.asrQuality,
  });
}

const output = {
  generatedAt: new Date().toISOString(),
  provider,
  dataset: { schemaVersion: dataset.schemaVersion, dataOwner: dataset.dataOwner, itemCount: items.length },
  results,
  summary: summarize(results),
  note: 'ASR/WER evidence only. This output does not score tajwid, makhraj, reward, mastery, or official memorization results.',
};
const outputPath = arg('--out');
if (outputPath) await writeFile(resolve(outputPath), `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(output, null, 2));

