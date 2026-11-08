import assert from 'node:assert/strict';
import { postTilawahChunk } from '../src/services/tilawahTransport';
import { encodeTilawahAudioFrame } from '../src/services/tilawahRealtime';

const pcmBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x01, 0x02, 0x03, 0x04]);
const binaryFrame = encodeTilawahAudioFrame({
  sequence: 7,
  idempotencyKey: 'session:7',
  mimeType: 'audio/wav',
  byteSize: pcmBytes.byteLength,
  audio: pcmBytes,
  metadata: { coachMode: 'test', recallMode: '0%', liveMarker: true },
});
const frameView = new DataView(binaryFrame);
const headerLength = frameView.getUint32(0, false);
const header = JSON.parse(new TextDecoder().decode(new Uint8Array(binaryFrame, 4, headerLength)));
const decodedAudio = new Uint8Array(binaryFrame, 4 + headerLength);
assert.equal(header.protocolVersion, 'tilawah-binary-v1');
assert.equal(header.sequence, 7);
assert.equal(header.metadata.coachMode, 'test');
assert.equal(header.metadata.recallMode, '0%');
assert.deepEqual([...decodedAudio], [...pcmBytes]);
assert.equal(JSON.stringify(header).includes('UklGRg'), false, 'binary audio must not be embedded as base64 JSON');

const originalFetch = globalThis.fetch;
const requests: Array<{ key: string | null; attempt: number; hasAbortSignal: boolean }> = [];
globalThis.fetch = (async (_input, init) => {
  const body = JSON.parse(String(init?.body));
  requests.push({
    key: new Headers(init?.headers).get('Idempotency-Key'),
    attempt: body.metadata.uploadAttempt,
    hasAbortSignal: init?.signal instanceof AbortSignal,
  });
  return new Response(JSON.stringify(requests.length === 1 ? { error: 'temporary' } : { chunk: { id: 'ok' } }), {
    status: requests.length === 1 ? 503 : 201,
    headers: { 'content-type': 'application/json' },
  });
}) as typeof fetch;

try {
  const result = await postTilawahChunk('/api/tilawah/sessions/test/chunks', 'test-token', 'session:1', {
    chunkIndex: 1,
    metadata: { liveMarker: true },
  });
  assert.equal(result.attempts, 2);
  assert.equal(result.payload.chunk.id, 'ok');
  assert.deepEqual(requests, [
    { key: 'session:1', attempt: 1, hasAbortSignal: true },
    { key: 'session:1', attempt: 2, hasAbortSignal: true },
  ]);
  console.log('Tilawah binary frame and HTTP retry preserve raw audio, ordering metadata, idempotency, and bounded requests.');
} finally {
  globalThis.fetch = originalFetch;
}
