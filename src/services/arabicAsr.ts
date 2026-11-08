import { arabicTokens } from './recitationAlignment';
import { isNearSilentPcmWav } from './audioQualityGate';

export type AsrQuality = {
  noSpeechProbability: number | null;
  averageLogProbability: number | null;
  compressionRatio: number | null;
  segmentCount: number;
};

export async function transcribeArabicAudio(
  apiKey: string | undefined, audio: Uint8Array, mimeType: string,
  request: typeof fetch = fetch,
) {
  const empty = (status: 'unavailable' | 'failed', reason: string) => ({
    transcript: null, provider: apiKey ? 'groq' : 'none', status, reason,
    // Groq Whisper verbose_json does not expose a calibrated confidence
    // percentage. Keep this separate from alignment confidence instead of
    // inventing a score from log-probability heuristics.
    asrConfidence: null as number | null,
    asrQuality: null as AsrQuality | null,
    wordTimestamps: [] as Array<{ word: string; start: number; end: number }>,
  });
  if (!apiKey) return empty('unavailable', 'provider_not_configured');
  const type = mimeType.split(';')[0].trim().toLowerCase();
  const extension = ({ 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac' } as Record<string, string>)[type];
  if (!extension || !audio.length || audio.length > 12 * 1024 * 1024) return empty('failed', 'invalid_audio');
  if (type === 'audio/wav' && isNearSilentPcmWav(audio)) return empty('unavailable', 'silent_audio');
  const form = new FormData();
  form.append('file', new Blob([audio.slice().buffer as ArrayBuffer], { type }), `recitation.${extension}`);
  form.append('model', 'whisper-large-v3-turbo');
  form.append('language', 'ar');
  form.append('temperature', '0');
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  form.append('timestamp_granularities[]', 'segment');
  // Never supply the reference ayah as a prompt: that can bias the transcript.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await request('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal: controller.signal,
    });
    if (!response.ok) return empty('failed', `provider_http_${response.status}`);
    const payload = await response.json();
    const transcript = typeof payload.text === 'string' ? payload.text.trim() : '';
    if (!arabicTokens(transcript).length || transcript.length > 10000) return empty('failed', 'no_arabic_transcript');
    const segments = Array.isArray(payload.segments) ? payload.segments : [];
    const numericSegments = segments.filter((segment: any) =>
      typeof segment?.no_speech_prob === 'number' && Number.isFinite(segment.no_speech_prob) &&
      typeof segment?.avg_logprob === 'number' && Number.isFinite(segment.avg_logprob) &&
      typeof segment?.compression_ratio === 'number' && Number.isFinite(segment.compression_ratio),
    );
    // Whisper's log-probability and compression values are provider diagnostics,
    // not calibrated Quran-recitation confidence. The previous per-segment gate
    // discarded an entire valid recitation whenever it contained one waqaf or
    // quiet segment. Keep the transcript as *unconfirmed evidence* instead;
    // the Quran-position gate is responsible for deciding whether it can move
    // the reader position or create a practice finding.
    if (numericSegments.length > 0 && numericSegments.every((segment: any) => segment.no_speech_prob > 0.85)) {
      return empty('unavailable', 'likely_silence');
    }
    const asrQuality: AsrQuality | null = numericSegments.length > 0 ? {
      noSpeechProbability: Number((numericSegments.reduce((sum: number, segment: any) => sum + Number(segment.no_speech_prob), 0) / numericSegments.length).toFixed(4)),
      averageLogProbability: Number((numericSegments.reduce((sum: number, segment: any) => sum + Number(segment.avg_logprob), 0) / numericSegments.length).toFixed(4)),
      compressionRatio: Number((numericSegments.reduce((sum: number, segment: any) => sum + Number(segment.compression_ratio), 0) / numericSegments.length).toFixed(4)),
      segmentCount: numericSegments.length,
    } : null;
    const wordTimestamps: Array<{ word: string; start: number; end: number }> = Array.isArray(payload.words) ? payload.words.flatMap((w: any) => {
      const word = typeof w.word === 'string' ? w.word.trim() : '';
      return word && typeof w.start === 'number' && typeof w.end === 'number' &&
        Number.isFinite(w.start) && Number.isFinite(w.end) && w.start >= 0 && w.end >= 0
        ? [{ word, start: Math.min(w.start, w.end), end: Math.max(w.start, w.end) }] : [];
    }) : [];
    return { transcript, provider: 'groq', status: 'completed' as const, reason: null, asrConfidence: null, asrQuality, wordTimestamps };
  } catch {
    return empty('failed', controller.signal.aborted ? 'provider_timeout' : 'provider_request_failed');
  } finally { clearTimeout(timer); }
}
