import { isUuid } from './requestValidation';
import { SURAHS_METADATA } from '../data/surahsMetadata';

export class LearningRequestError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}

/** Bound actual streamed bytes, including requests without Content-Length. */
export async function readLearningBody(request: Request, maxBytes = 16 * 1024): Promise<Record<string, any>> {
  const declared = request.headers.get('content-length');
  if (declared && Number(declared) > maxBytes) throw new LearningRequestError('Data permintaan terlalu besar', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new LearningRequestError('Body JSON wajib diisi');
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new LearningRequestError('Data permintaan terlalu besar', 413);
      }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new LearningRequestError('Body JSON tidak valid'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new LearningRequestError('Body JSON harus berupa objek');
  return body as Record<string, any>;
}

function boundedText(value: unknown, max: number, name: string, fallback = ''): string {
  if (value == null) return fallback;
  if (typeof value !== 'string' || value.length > max) throw new LearningRequestError(`${name} tidak valid`);
  return value.trim();
}

export interface MasteryInput { childId: string; nodeId: string; sourceEventId: string; version: number | null }

export function validateMasteryInput(body: Record<string, any>): MasteryInput {
  if (!isUuid(body.childId)) throw new LearningRequestError('ID profil anak tidak valid');
  const nodeId = boundedText(body.nodeId, 160, 'Node mastery');
  if (!/^ayah:[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(nodeId)) throw new LearningRequestError('Node mastery harus berasal dari ayat terverifikasi');
  const [, surah, ayah] = nodeId.split(':');
  if (canonicalAyah(Number(surah), Number(ayah)) !== nodeId) throw new LearningRequestError('Ayat mastery tidak valid');
  if (body.sourceEventId == null || body.sourceEventId === '') throw new LearningRequestError('Mastery memerlukan event server terverifikasi', 409);
  if (!isUuid(body.sourceEventId)) throw new LearningRequestError('ID event mastery tidak valid');
  if (body.version != null && (typeof body.version !== 'number' || !Number.isSafeInteger(body.version) || body.version < 0)) throw new LearningRequestError('Versi mastery tidak valid');
  for (const [key, min, max] of [['score', 0, 100], ['deltaMastery', -100, 100]] as const) {
    if (body[key] != null && (typeof body[key] !== 'number' || !Number.isFinite(body[key]) || body[key] < min || body[key] > max)) throw new LearningRequestError('Nilai mastery tidak valid');
  }
  return { childId: body.childId.toLowerCase(), nodeId, sourceEventId: body.sourceEventId.toLowerCase(), version: body.version ?? null };
}

function canonicalAyah(surah: number, ayah: number): string | null {
  const metadata = SURAHS_METADATA.find((item) => item.number === surah);
  return metadata && Number.isInteger(ayah) && ayah >= 1 && ayah <= metadata.ayahCount ? `ayah:${surah}:${ayah}` : null;
}

/** Only existing authoritative ayah producers can bind a score to a node. */
export function masteryNodeForEvent(event: { event_type: string; source: string; resource_key: string; metadata?: any }): string | null {
  const human = event.event_type === 'tilawah_review' && event.source === 'human_review';
  const server = ['ayah_completed', 'ai_correction'].includes(event.event_type) && event.source === 'server_groq_alignment';
  if (!human && !server) return null;
  const resource = /^(\d{1,3}):(\d{1,3})$/.exec(event.resource_key || '');
  if (resource) return canonicalAyah(Number(resource[1]), Number(resource[2]));
  // Legacy server corrections used the recording UUID as resource_key.
  if (server && event.event_type === 'ai_correction' && isUuid(event.resource_key)) {
    return canonicalAyah(Number(event.metadata?.surahNumber), Number(event.metadata?.ayahNumber));
  }
  return null;
}

export function validateDuelInput(body: Record<string, any>) {
  if (!isUuid(body.childId)) throw new LearningRequestError('ID profil anak tidak valid');
  const clientEventKey = boundedText(body.clientEventKey, 180, 'Kunci event');
  const outcome = boundedText(body.outcome, 16, 'Hasil duel');
  if (!clientEventKey || !['win', 'loss', 'draw', 'abandoned'].includes(outcome)) throw new LearningRequestError('Hasil duel tidak valid');
  const score = (value: unknown, max: number) => {
    const numeric = value == null ? 0 : value;
    if (typeof numeric !== 'number' || !Number.isFinite(numeric)) throw new LearningRequestError('Skor duel tidak valid');
    return Math.max(0, Math.min(max, Math.floor(numeric)));
  };
  const date = (value: unknown): string | null => {
    if (value == null || value === '') return null;
    if (typeof value !== 'string' || value.length > 40 || !Number.isFinite(Date.parse(value))) throw new LearningRequestError('Waktu duel tidak valid');
    return new Date(value).toISOString();
  };
  const metadata = body.metadata ?? {};
  if (typeof metadata !== 'object' || Array.isArray(metadata) || new TextEncoder().encode(JSON.stringify(metadata)).byteLength > 4096) throw new LearningRequestError('Metadata duel tidak valid');
  const startedAt = date(body.startedAt);
  const finishedAt = date(body.finishedAt) || new Date().toISOString();
  if (startedAt && startedAt > finishedAt) throw new LearningRequestError('Urutan waktu duel tidak valid');
  return {
    childId: body.childId.toLowerCase(), clientEventKey, outcome,
    category: boundedText(body.category, 80, 'Kategori', 'mix') || 'mix',
    opponentName: boundedText(body.opponentName, 120, 'Nama lawan') || null,
    roomCode: boundedText(body.roomCode, 80, 'Kode ruangan') || null,
    source: boundedText(body.source, 40, 'Sumber', 'websocket') || 'websocket',
    selfScore: score(body.selfScore, 10000), opponentScore: score(body.opponentScore, 10000), pointsAwarded: score(body.pointsAwarded, 100),
    metadata: JSON.stringify(metadata), startedAt, finishedAt,
  };
}
