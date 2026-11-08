import assert from 'node:assert/strict';
import { alignTilawah, expectedPositionFromCursor } from '../src/services/tilawahAlignment';
import { alignRecitation } from '../src/services/recitationAlignment';
import { transcribeArabicAudio } from '../src/services/arabicAsr';
import { isNearSilentPcmWav } from '../src/services/audioQualityGate';
import { transcribeWithQuranAsr } from '../src/services/quranAsr';
import { mergePcmWav, selectIncrementalWords } from '../src/services/audioWindow';
import { encodeTilawahAudioFrame } from '../src/services/tilawahRealtime';
import { resolveTilawahMarker } from '../src/services/tilawahMarker';
import { shouldAdvanceTilawahPosition } from '../src/services/tilawahPositionGate';

const target = 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ';
const canonicalWords = ['قل', 'اعوذ', 'برب', 'الناس'].map((text, globalIndex) => ({ text, globalIndex, ayah: 1 }));
assert.equal(alignTilawah(canonicalWords, 'قل اعوذ برب الناس', null, 1).confidence, 1);
assert.ok(alignTilawah(canonicalWords, 'قل اعوذ برب الناس', null, 1).wordDiagnostics.every((item) => item.status === 'matched'));
assert.equal(alignTilawah(canonicalWords, 'الناس برب اعوذ قل', null, 1).end, null);
const repeated = alignTilawah(canonicalWords, 'قل قل اعوذ برب الناس', null, 1);
assert.equal(repeated.confidence, 0.75);
assert.ok(repeated.wordDiagnostics.some((item) => item.status === 'repeated'));
const substitution = alignTilawah(canonicalWords, 'قل اعوذ برب الفلق', null, 1);
assert.ok(substitution.wordDiagnostics.some((item) => item.status === 'substitution' && item.expectedWord === 'الناس' && item.heardWord === 'الفلق'));
const missing = alignTilawah(canonicalWords, 'قل اعوذ الناس', null, 1);
assert.ok(missing.wordDiagnostics.some((item) => item.status === 'missing' && item.expectedWord === 'برب'));
assert.ok(missing.wordDiagnostics.some((item) => item.status === 'matched' && item.expectedWord === 'الناس'));
assert.equal(alignTilawah(canonicalWords, 'قل اعوذ برب الناس', null, 99).end, null);
const recoveryWords = [
  { text: 'الف', globalIndex: 0, ayah: 1 },
  { text: 'باء', globalIndex: 1, ayah: 1 },
  { text: 'جيم', globalIndex: 2, ayah: 2 },
  { text: 'دال', globalIndex: 3, ayah: 2 },
  { text: 'هاء', globalIndex: 4, ayah: 3 },
  { text: 'واو', globalIndex: 5, ayah: 3 },
];
const recovered = alignTilawah(recoveryWords, 'هاء واو', 1, 2, { consecutiveLowConfidence: 3 });
assert.equal(recovered.mode, 'search');
assert.equal(recovered.searchStrategy, 'quran_indexed');
assert.equal(recovered.matchedAyah, 3);
assert.equal(recovered.skippedAyahCount, 1);
assert.deepEqual(recovered.skippedAyahs, [2]);
assert.equal(recovered.eventType, 'skip_ayah');
const wrongAyah = alignTilawah(recoveryWords, 'هاء واو', null, 1);
assert.equal(wrongAyah.mode, 'tracking');
assert.equal(wrongAyah.eventType, 'wrong_ayah');
assert.deepEqual(wrongAyah.wrongAyahs, [3]);
const backward = alignTilawah(recoveryWords, 'الف', 3, 1);
assert.equal(backward.eventType, 'backward_reading');
const waqafWindow = alignTilawah(canonicalWords, 'قل', null, 1);
assert.equal(waqafWindow.matchedAyah, 1);
assert.equal(waqafWindow.eventType, 'in_order');
assert.equal(alignTilawah(canonicalWords, 'ق', null, 1).end, null);
assert.equal(alignTilawah(canonicalWords, '', null, 1).eventType, 'low_confidence');
const crossingWords = [
  { text: 'إذا', globalIndex: 100, ayah: 1, page: 603 },
  { text: 'جاء', globalIndex: 101, ayah: 1, page: 603 },
  { text: 'نصر', globalIndex: 102, ayah: 1, page: 603 },
  { text: 'الله', globalIndex: 103, ayah: 1, page: 603 },
  { text: 'والفتح', globalIndex: 104, ayah: 1, page: 603 },
  { text: 'ورأيت', globalIndex: 105, ayah: 2, page: 604 },
  { text: 'الناس', globalIndex: 106, ayah: 2, page: 604 },
];
assert.deepEqual(expectedPositionFromCursor(crossingWords, null, 1, 603), { ayah: 1, page: 603 });
assert.deepEqual(expectedPositionFromCursor(crossingWords, 104, 1, 603), { ayah: 2, page: 604 });
assert.equal(alignTilawah(crossingWords, 'الله والفتح ورأيت الناس', 102, 1).eventType, 'in_order');
assert.equal(alignTilawah(crossingWords, 'ورأيت الناس', 104, 2).eventType, 'in_order');
const incompleteAyah = alignTilawah(crossingWords, 'ورأيت الناس', 102, 1);
assert.deepEqual(incompleteAyah.skippedAyahs, []);
assert.notEqual(incompleteAyah.eventType, 'skip_ayah');
// A window beginning mid-ayah must preserve the canonical index, not restart at zero.
const midAyah = alignTilawah(canonicalWords, 'برب الناس', 1, 1);
assert.deepEqual(midAyah.wordDiagnostics.filter((word) => word.status === 'matched').map((word) => word.ayahWordIndex), [2, 3]);
assert.deepEqual(resolveTilawahMarker(midAyah), { ayah: 1, wordIndex: 3 });
assert.deepEqual(resolveTilawahMarker(recovered), { ayah: 3, wordIndex: 1 });
assert.equal(resolveTilawahMarker({ ...midAyah, eventType: 'low_confidence' }), null);
assert.equal(resolveTilawahMarker({ ...midAyah, end: 999 }), null);
const baseEvidence = { eventType: 'in_order', confidence: 0.92, threshold: 0.8, matchedCount: 2, previousGlobalWord: null, endGlobalWord: 3 };
assert.equal(shouldAdvanceTilawahPosition(baseEvidence), true);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, matchedCount: 1 }), false);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, eventType: 'low_confidence' }), false);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, eventType: 'wrong_ayah' }), false);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, eventType: 'backward_reading', previousGlobalWord: 5 }), false);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, confidence: 0.5 }), false);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, previousGlobalWord: 2, matchedCount: 1 }), true);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, previousGlobalWord: 0, matchedCount: 1 }), false);
assert.equal(shouldAdvanceTilawahPosition({ ...baseEvidence, previousGlobalWord: 4, matchedCount: 2 }), false);
assert.deepEqual(resolveTilawahMarker({ ...midAyah, end: (midAyah.end ?? 0) + 1 }), { ayah: 1, wordIndex: 3 });
const repeatedPositions = [
  { text: 'قل', globalIndex: 0, ayah: 1 },
  { text: 'اعوذ', globalIndex: 1, ayah: 1 },
  { text: 'قل', globalIndex: 2, ayah: 1 },
  { text: 'الناس', globalIndex: 3, ayah: 1 },
];
assert.deepEqual(resolveTilawahMarker(alignTilawah(repeatedPositions, 'اعوذ قل', 0, 1)), { ayah: 1, wordIndex: 2 });
assert.equal(alignRecitation(target, 'قل اعوذ برب الناس').overallScore, 100);
assert.ok(alignRecitation(target, 'الناس برب اعوذ قل').overallScore < 100);
assert.deepEqual(alignRecitation(target, 'قل اعوذ الناس').missingWords, ['برب']);
assert.deepEqual(alignRecitation(target, 'قل قل اعوذ برب الناس').extraWords, ['قل']);
assert.equal(alignRecitation(target, 'قل اعوذ برب الفلق').substitutions.length, 1);
assert.equal(alignRecitation(target, '').scoreStatus, 'not_scored');
assert.equal(alignRecitation(target, 'hello').scoreStatus, 'not_scored');
assert.equal(alignRecitation(target, 'قل اعوذ برب الناس').tajwidScore, null);
assert.throws(() => alignRecitation('قل '.repeat(513), 'قل'), /TOO_LONG/);

const good = { text: 'قل اعوذ برب الناس', segments: [{ no_speech_prob: 0.01, avg_logprob: -0.2, compression_ratio: 1.2 }], words: [{ word: 'قل', start: 0, end: 0.4 }] };
let calls = 0;
const mock = (payload: unknown, status = 200): typeof fetch => async (_url, init) => {
  calls++;
  const form = init!.body as FormData;
  assert.equal(form.get('prompt'), null);
  assert.equal(form.get('language'), 'ar');
  assert.deepEqual(form.getAll('timestamp_granularities[]'), ['word', 'segment']);
  assert.equal((form.get('file') as File).name, 'recitation.ogg');
  return new Response(JSON.stringify(payload), { status });
};
const bytes = new Uint8Array([1, 2, 3]); // Mock transport only, NOT a real audio benchmark.
const silentWav = new Uint8Array(44 + 32000);
const silentView = new DataView(silentWav.buffer);
const setTag = (offset: number, value: string) => [...value].forEach((char, index) => silentView.setUint8(offset + index, char.charCodeAt(0)));
setTag(0, 'RIFF'); silentView.setUint32(4, silentWav.length - 8, true); setTag(8, 'WAVE'); setTag(12, 'fmt ');
silentView.setUint32(16, 16, true); silentView.setUint16(20, 1, true); silentView.setUint16(22, 1, true);
silentView.setUint32(24, 16000, true); silentView.setUint32(28, 32000, true);
silentView.setUint16(32, 2, true); silentView.setUint16(34, 16, true);
setTag(36, 'data'); silentView.setUint32(40, 32000, true);
assert.equal(isNearSilentPcmWav(silentWav), true);
const priorCalls = calls;
assert.equal((await transcribeArabicAudio('test', silentWav, 'audio/wav', mock(good))).reason, 'silent_audio');
assert.equal(calls, priorCalls, 'Silence must not call ASR provider');
silentView.setInt16(44, 8000, true);
assert.equal(isNearSilentPcmWav(silentWav), false, 'Audible samples must reach ASR');
assert.equal((await transcribeArabicAudio('test', bytes, 'audio/ogg;codecs=opus', mock(good))).status, 'completed');
assert.equal((await transcribeArabicAudio('test', bytes, 'audio/ogg', mock(good))).asrConfidence, null);
assert.equal((await transcribeArabicAudio('test', bytes, 'audio/ogg', mock(good))).asrQuality?.segmentCount, 1);
assert.equal((await transcribeArabicAudio('test', bytes, 'audio/ogg', mock({ ...good, segments: [] }))).status, 'completed');
assert.equal((await transcribeArabicAudio('test', bytes, 'audio/ogg', mock({ ...good, segments: [] }))).asrQuality, null);
assert.equal((await transcribeArabicAudio('test', bytes, 'audio/ogg', mock({ ...good, segments: [{ ...good.segments[0], no_speech_prob: 0.9 }] }))).reason, 'likely_silence');
assert.equal((await transcribeArabicAudio('test', bytes, 'audio/ogg', mock({}, 429))).status, 'failed');
const before = calls;
assert.equal((await transcribeArabicAudio(undefined, bytes, 'audio/ogg', mock(good))).status, 'unavailable');
assert.equal((await transcribeArabicAudio('test', bytes, 'text/plain', mock(good))).reason, 'invalid_audio');
assert.equal(calls, before);

const quranMock: typeof fetch = async (_url, init) => {
  const request = JSON.parse(String(init?.body));
  assert.equal(request.language, 'ar');
  assert.deepEqual(request.timestampGranularities, ['word', 'segment']);
  assert.equal(request.protocolVersion, 'quran-asr-v1');
  assert.equal(typeof request.audioBase64, 'string');
  return new Response(JSON.stringify({
    status: 'completed', provider: 'test-quran-gpu', modelVersion: 'test-1', text: 'قل اعوذ برب الناس',
    segments: [{ no_speech_prob: 0.01, avg_logprob: -0.2, compression_ratio: 1.2 }],
    words: [{ word: 'قل', start: 0, end: 0.4 }],
  }));
};
const quranAsr = await transcribeWithQuranAsr({ url: 'https://gpu.example.test/asr', token: 'test', mode: 'only' }, bytes, 'audio/wav', quranMock);
assert.equal(quranAsr.status, 'completed');
assert.equal(quranAsr.provider, 'test-quran-gpu');
assert.equal(quranAsr.modelVersion, 'test-1');
assert.equal((await transcribeWithQuranAsr({ url: 'https://gpu.example.test/asr', token: 'test', model: 'expected-model', mode: 'only' }, bytes, 'audio/wav', quranMock)).reason, 'invalid_provider_response');
const quranCtcMock: typeof fetch = async () => new Response(JSON.stringify({
  status: 'completed', provider: 'abdou-quran-asr-small-sherpa', modelVersion: 'Abdou/quran-asr-small@5d36fbd',
  transcript: 'قل اعوذ برب الناس',
  segments: [{ no_speech_prob: null, avg_logprob: -0.35, compression_ratio: null }],
  words: [{ word: 'قل', start: 0, end: 0.4 }],
  asrConfidence: null,
}));
const quranCtc = await transcribeWithQuranAsr({ url: 'https://gpu.example.test/asr', token: 'test', mode: 'only' }, bytes, 'audio/wav', quranCtcMock);
assert.equal(quranCtc.status, 'completed');
assert.equal(quranCtc.asrConfidence, null);
assert.equal(quranCtc.asrQuality?.noSpeechProbability, null);
assert.equal(quranCtc.asrQuality?.averageLogProbability, -0.35);
assert.equal((await transcribeWithQuranAsr({ url: 'https://gpu.example.test/asr', token: 'test', model: 'Abdou/quran-asr-small@5d36fbd', mode: 'only' }, bytes, 'audio/wav', quranCtcMock)).status, 'completed');
assert.equal((await transcribeWithQuranAsr({ url: 'https://gpu.example.test/asr', mode: 'only' }, bytes, 'audio/wav', async () => new Response(JSON.stringify({ status: 'completed', text: 'teks tanpa timestamp' })))).reason, 'invalid_provider_response');
assert.equal((await transcribeWithQuranAsr({ mode: 'disabled' }, bytes, 'audio/wav')).status, 'unavailable');

const wavChunk = (sampleRate: number, sampleCount: number, value: number) => {
  const data = new Uint8Array(sampleCount * 2);
  const view = new DataView(data.buffer);
  for (let index = 0; index < sampleCount; index += 1) view.setInt16(index * 2, value, true);
  const output = new Uint8Array(44 + data.byteLength);
  const header = new DataView(output.buffer);
  const text = (offset: number, valueText: string) => [...valueText].forEach((char, charIndex) => header.setUint8(offset + charIndex, char.charCodeAt(0)));
  text(0, 'RIFF'); header.setUint32(4, 36 + data.byteLength, true); text(8, 'WAVE'); text(12, 'fmt ');
  header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true); header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true); header.setUint16(32, 2, true); header.setUint16(34, 16, true); text(36, 'data'); header.setUint32(40, data.byteLength, true); output.set(data, 44);
  return output;
};
const merged = mergePcmWav([wavChunk(16000, 1600, 100), wavChunk(16000, 1600, 200)]);
assert.equal(merged?.durationMs, 200);
assert.equal(merged?.audio.byteLength, 44 + 6400);
const boundedContext = mergePcmWav([
  wavChunk(16000, 48000, 100),
  wavChunk(16000, 48000, 200),
  wavChunk(16000, 48000, 300),
  wavChunk(16000, 48000, 400),
]);
assert.equal(boundedContext?.durationMs, 8000);
assert.equal(boundedContext?.audio.byteLength, 44 + 16000 * 2 * 8);
const incremental = selectIncrementalWords(
  [{ word: 'قديم', start: 0.2, end: 0.8 }, { word: 'جديد', start: 1.7, end: 2.2 }],
  0,
  1000,
  'fallback',
);
assert.equal(incremental.hasTimestamps, true);
assert.deepEqual(incremental.wordTimestamps.map((item) => item.word), ['جديد']);
assert.equal(incremental.transcript, 'جديد');
const binaryFrame = encodeTilawahAudioFrame({
  sequence: 7,
  idempotencyKey: 'test:7',
  mimeType: 'audio/wav',
  byteSize: 3,
  audio: new Uint8Array([1, 2, 3]),
  metadata: { liveMarker: true },
});
const binaryView = new Uint8Array(binaryFrame);
const binaryHeaderLength = new DataView(binaryFrame).getUint32(0, false);
const binaryHeader = JSON.parse(new TextDecoder().decode(binaryView.slice(4, 4 + binaryHeaderLength)));
assert.equal(binaryHeader.protocolVersion, 'tilawah-binary-v1');
assert.equal(binaryHeader.sequence, 7);
assert.deepEqual([...binaryView.slice(4 + binaryHeaderLength)], [1, 2, 3]);
console.log('Ordered alignment and ASR transport/quality regressions passed; real-audio accuracy not measured.');
