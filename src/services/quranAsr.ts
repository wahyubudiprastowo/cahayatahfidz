import { arabicTokens } from './recitationAlignment';
import type { AsrQuality } from './arabicAsr';

export type QuranAsrResult = {
  transcript: string | null;
  provider: string;
  modelVersion?: string;
  status: 'completed' | 'unavailable' | 'failed';
  reason: string | null;
  asrConfidence: number | null;
  asrQuality: AsrQuality | null;
  wordTimestamps: Array<{ word: string; start: number; end: number }>;
};

export type QuranAsrSettings = {
  url?: string;
  token?: string;
  model?: string;
  timeoutMs?: number;
  mode?: 'disabled' | 'prefer' | 'only';
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, Math.min(index + step, bytes.length)));
  }
  return btoa(binary);
}

function unavailable(provider: string, reason: string): QuranAsrResult {
  return {
    transcript: null,
    provider,
    status: reason === 'provider_not_configured' ? 'unavailable' : 'failed',
    reason,
    asrConfidence: null,
    asrQuality: null,
    wordTimestamps: [],
  };
}

function parseQuality(segments: unknown): AsrQuality | null {
  if (!Array.isArray(segments) || segments.length === 0) return null;
  const values = segments.map((segment) => segment as Record<string, unknown>);
  const readNullableNumber = (segment: Record<string, unknown>, key: string): { value: number | null; valid: boolean } => {
    const value = segment[key];
    const present = Object.prototype.hasOwnProperty.call(segment, key);
    return {
      value: value === null || value === undefined ? null : typeof value === 'number' && Number.isFinite(value) ? value : null,
      valid: present && (value === null || value === undefined || (typeof value === 'number' && Number.isFinite(value))),
    };
  };
  const noSpeechRead = values.map((segment) => readNullableNumber(segment, 'no_speech_prob'));
  const averageLogRead = values.map((segment) => readNullableNumber(segment, 'avg_logprob'));
  const compressionRead = values.map((segment) => readNullableNumber(segment, 'compression_ratio'));
  if ([...noSpeechRead, ...averageLogRead, ...compressionRead].some((item) => !item.valid)) return null;
  const noSpeech = noSpeechRead.map((item) => item.value);
  const averageLog = averageLogRead.map((item) => item.value);
  const compression = compressionRead.map((item) => item.value);
  const average = (items: Array<number | null>): number | null => {
    const numeric = items.filter((item): item is number => item !== null);
    return numeric.length ? Number((numeric.reduce((sum, item) => sum + item, 0) / numeric.length).toFixed(4)) : null;
  };
  return {
    noSpeechProbability: average(noSpeech),
    averageLogProbability: average(averageLog),
    compressionRatio: average(compression),
    segmentCount: values.length,
  };
}

function parseWords(words: unknown): Array<{ word: string; start: number; end: number }> {
  if (!Array.isArray(words)) return [];
  return words.flatMap((entry) => {
    const word = entry as Record<string, unknown>;
    const text = typeof word.word === 'string' ? word.word.trim() : '';
    const start = Number(word.start);
    const end = Number(word.end);
    return text && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= 0
      ? [{ word: text, start: Math.min(start, end), end: Math.max(start, end) }]
      : [];
  });
}

function validateResult(payload: unknown, provider: string, expectedModel?: string): QuranAsrResult {
  const body = (payload || {}) as Record<string, unknown>;
  const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : typeof body.text === 'string' ? body.text.trim() : '';
  const wordTimestamps = parseWords(body.wordTimestamps || body.words);
  const asrQuality = parseQuality(body.segments);
  const modelVersion = typeof body.modelVersion === 'string' ? body.modelVersion.trim() : '';
  // The Worker must be able to prove which checkpoint answered the request.
  // Without this echo, a misrouted general ASR endpoint could be labelled as
  // Quran-specific merely because its JSON shape looks compatible.
  if (body.status !== 'completed' || !transcript || !arabicTokens(transcript).length || !wordTimestamps.length || !asrQuality || !modelVersion || (expectedModel && modelVersion !== expectedModel)) {
    return unavailable(provider, 'invalid_provider_response');
  }
  const confidence = typeof body.asrConfidence === 'number' && Number.isFinite(body.asrConfidence) && body.asrConfidence >= 0 && body.asrConfidence <= 1
    ? body.asrConfidence
    : null;
  return {
    transcript,
    provider: typeof body.provider === 'string' && body.provider ? body.provider : provider,
    modelVersion,
    status: 'completed',
    reason: null,
    asrConfidence: confidence,
    asrQuality,
    wordTimestamps,
  };
}

/**
 * Adapter for an independently hosted Arabic/Quran ASR service. The service
 * must return timestamps and quality metadata; text-only responses are rejected
 * because they cannot support the live alignment contract.
 */
export async function transcribeWithQuranAsr(
  settings: QuranAsrSettings,
  audio: Uint8Array,
  mimeType: string,
  request: typeof fetch = fetch,
): Promise<QuranAsrResult> {
  if (!settings.url || settings.mode === 'disabled') return unavailable('quran_asr', 'provider_not_configured');
  if (!audio.length || audio.length > 12 * 1024 * 1024) return unavailable('quran_asr', 'invalid_audio');
  const controller = new AbortController();
  const timeoutMs = Number.isFinite(settings.timeoutMs) ? Math.max(1000, Math.min(30000, Number(settings.timeoutMs))) : 30000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await request(settings.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(settings.token ? { authorization: `Bearer ${settings.token}` } : {}) },
      body: JSON.stringify({
        audioBase64: bytesToBase64(audio),
        mimeType,
        model: settings.model || 'quran-asr-v1',
        language: 'ar',
        responseFormat: 'verbose_json',
        timestampGranularities: ['word', 'segment'],
        temperature: 0,
        protocolVersion: 'quran-asr-v1',
      }),
      signal: controller.signal,
    });
    if (!response.ok) return unavailable('quran_asr', `provider_http_${response.status}`);
    return validateResult(await response.json(), 'quran_asr', settings.model);
  } catch {
    return unavailable('quran_asr', controller.signal.aborted ? 'provider_timeout' : 'provider_request_failed');
  } finally {
    clearTimeout(timer);
  }
}

