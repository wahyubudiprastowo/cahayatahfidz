import 'dotenv/config';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { encodeTilawahAudioFrame } from '../src/services/tilawahRealtime';
import { clerkSmokeToken } from './clerkSmokeToken';

const baseUrl = (process.env.SMOKE_BASE_URL || 'https://cahayatahfidz.brightacademy.sch.id').replace(/\/$/, '');
const token = await clerkSmokeToken('CLERK_TEST_BEARER_TOKEN_PRO');

const headers = { Authorization: `Bearer ${token}` };
const request = async (path: string, init?: RequestInit) => {
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  let body: any = text;
  try { body = JSON.parse(text); } catch { /* preserve text */ }
  return { response, body };
};

function wavSilence(seconds = 1): Uint8Array {
  const sampleRate = 16000;
  const data = new Uint8Array(sampleRate * seconds * 2);
  const output = new Uint8Array(44 + data.byteLength);
  const view = new DataView(output.buffer);
  const fourCc = (offset: number, value: string) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  fourCc(0, 'RIFF'); view.setUint32(4, 36 + data.byteLength, true); fourCc(8, 'WAVE'); fourCc(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); fourCc(36, 'data'); view.setUint32(40, data.byteLength, true);
  output.set(data, 44);
  return output;
}

type EventWaiter = { predicate: (event: any) => boolean; resolve: (event: any) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };
const monitors = new WeakMap<WebSocket, { events: any[]; waiters: Set<EventWaiter> }>();
function monitor(socket: WebSocket) {
  const state = { events: [] as any[], waiters: new Set<EventWaiter>() };
  monitors.set(socket, state);
  socket.on('message', (data: WebSocket.RawData) => {
    let event: any;
    try { event = JSON.parse(data.toString()); } catch { return; }
    for (const waiter of state.waiters) {
      if (event.type === 'session_state' && (event.state === 'failed' || event.state === 'protocol_error')) {
        clearTimeout(waiter.timer); state.waiters.delete(waiter);
        waiter.reject(new Error(`Realtime ${event.state}: ${String(event.message || event.httpStatus || 'unknown')}`));
      } else if (waiter.predicate(event)) {
        clearTimeout(waiter.timer); state.waiters.delete(waiter); waiter.resolve(event);
        return;
      }
    }
    state.events.push(event);
    if (state.events.length > 80) state.events.shift();
  });
}
function waitForEvent(socket: WebSocket, predicate: (event: any) => boolean, timeoutMs = 30000): Promise<any> {
  const state = monitors.get(socket);
  if (!state) throw new Error('Realtime monitor belum terpasang');
  const buffered = state.events.findIndex(predicate);
  if (buffered >= 0) return Promise.resolve(state.events.splice(buffered, 1)[0]);
  const failed = state.events.find((event) => event.type === 'session_state' && (event.state === 'failed' || event.state === 'protocol_error'));
  if (failed) return Promise.reject(new Error(`Realtime ${failed.state}: ${String(failed.message || failed.httpStatus || 'unknown')}`));
  return new Promise((resolve, reject) => {
    const waiter = { predicate, resolve, reject, timer: setTimeout(() => { state.waiters.delete(waiter); reject(new Error(`Realtime event timeout; received: ${state.events.map((event) => `${event.type}:${event.state || event.event || ''}`).slice(-8).join(', ')}`)); }, timeoutMs) };
    state.waiters.add(waiter);
  });
}

async function connect(sessionId: string, lastAckSequence: number) {
  const realtimeUrl = `${baseUrl.replace(/^http/, 'ws')}/api/tilawah/sessions/${encodeURIComponent(sessionId)}/realtime`;
  const socket = new WebSocket(realtimeUrl);
  monitor(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('open', () => { socket.send(JSON.stringify({ type: 'auth', token, lastAckSequence })); resolve(); });
    socket.once('error', reject);
  });
  await waitForEvent(socket, (event) => event.type === 'session_state' && event.state === 'connected');
  return socket;
}

const entitlements = await request('/api/me/entitlements', { headers });
if (entitlements.response.status === 401) throw new Error('CLERK_TEST_BEARER_TOKEN_PRO ditolak production (401); buat session JWT PRO baru dari Clerk production instance yang sama.');
assert.equal(entitlements.response.status, 200, `PRO entitlements expected 200, got ${entitlements.response.status}`);
assert.equal(entitlements.body?.tier, 'pro', `PRO token resolved to ${String(entitlements.body?.tier)}`);
const children = await request('/api/children', { headers });
assert.equal(children.response.status, 200, `children expected 200, got ${children.response.status}`);
const childId = children.body?.children?.[0]?.id;
if (!childId) throw new Error('PRO test account has no child profile.');
const settingPath = `/api/parent/children/${encodeURIComponent(childId)}/tilawah-recording`;
const initialSetting = await request(settingPath, { headers });
assert.equal(initialSetting.response.status, 200);
const originalRecordingEnabled = initialSetting.body?.enabled === true;

let sessionId: string | undefined;
let fullSurahSessionId: string | undefined;
let socket: WebSocket | undefined;
try {
  const enabled = await request(settingPath, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ enabled: true }) });
  assert.equal(enabled.response.status, 200);
  const created = await request('/api/tilawah/sessions', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ childId, module: 'tilawah', surahNumber: 1, startAyah: 1, endAyah: 1, source: 'production_realtime_smoke', metadata: { practiceScope: 'ayah' } }),
  });
  assert.equal(created.response.status, 201, `Tilawah session expected 201, got ${created.response.status}`);
  sessionId = created.body?.session?.id;
  if (!sessionId) throw new Error('Production Tilawah session did not return an id.');
  assert.equal(Number(created.body.session.end_ayah), 1, 'One-ayah scope must persist the same end ayah');
  const fullSurah = await request('/api/tilawah/sessions', {
    method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ childId, module: 'tilawah', surahNumber: 1, startAyah: 1, endAyah: 7, source: 'production_realtime_smoke', metadata: { practiceScope: 'surah' } }),
  });
  assert.equal(fullSurah.response.status, 201, `Full-surah session expected 201, got ${fullSurah.response.status}`);
  fullSurahSessionId = fullSurah.body?.session?.id;
  assert.equal(Number(fullSurah.body?.session?.end_ayah), 7, 'Full-surah scope must persist the final ayah');

  const audio = wavSilence();
  console.log('Realtime smoke: connecting first window');
  socket = await connect(sessionId, 0);
  console.log('Realtime smoke: first window connected');
  socket.send(encodeTilawahAudioFrame({ sequence: 1, idempotencyKey: `${sessionId}:smoke:1`, mimeType: 'audio/wav', byteSize: audio.byteLength, audio, metadata: { liveMarker: true, smoke: true } }));
  await waitForEvent(socket, (event) => event.type === 'sequence_ack' && event.sequence === 1);
  console.log('Realtime smoke: first window acknowledged');
  const firstObservation = await waitForEvent(socket, (event) => event.type === 'word_update' && event.sequence === 1);
  assert.equal(firstObservation.asr?.status, 'unavailable', 'Synthetic silence must not become an ASR transcript');
  assert.equal(firstObservation.chunk?.transcript || '', '');
  socket.close();
  await new Promise((resolve) => setTimeout(resolve, 500));

  socket = await connect(sessionId, 0);
  console.log('Realtime smoke: reconnected');
  await waitForEvent(socket, (event) => event.type === 'position_recovered' && Number(event.recoveredSequence) >= 1);
  console.log('Realtime smoke: position recovered');
  socket.send(encodeTilawahAudioFrame({ sequence: 2, idempotencyKey: `${sessionId}:smoke:2`, mimeType: 'audio/wav', byteSize: audio.byteLength, audio, metadata: { liveMarker: true, smoke: true } }));
  await waitForEvent(socket, (event) => event.type === 'sequence_ack' && event.sequence === 2);
  console.log('Realtime smoke: second window acknowledged');
  const secondObservation = await waitForEvent(socket, (event) => event.type === 'word_update' && event.sequence === 2);
  assert.equal(secondObservation.asr?.status, 'unavailable', 'Repeated silence must not become an ASR transcript');
  const history = await request(`/api/parent/children/${encodeURIComponent(childId)}/tilawah-sessions`, { headers });
  assert.equal(history.response.status, 200);
  const historySession = history.body?.sessions?.find((session: any) => session.id === sessionId);
  assert.deepEqual(historySession?.audio_chunk_indices, [1, 2], 'Parent replay must receive both standalone audio windows in order');
  const replay = await fetch(`${baseUrl}/api/tilawah/sessions/${encodeURIComponent(sessionId)}/chunks/1/audio`, { headers });
  assert.equal(replay.status, 200, 'The first standalone audio window must be replayable');
  assert.equal((await replay.arrayBuffer()).byteLength, audio.byteLength);
  console.log('Production Tilawah realtime transport smoke passed: authenticated session, binary audio, ack, reconnect, recovery, and ordered sequence. Audio is synthetic silence; this is not an acoustic accuracy benchmark.');
} finally {
  try {
    socket?.close();
    if (sessionId) await request(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'cancel' }) });
    if (fullSurahSessionId) await request(`/api/tilawah/sessions/${encodeURIComponent(fullSurahSessionId)}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'cancel' }) });
  } finally {
    const restored = await request(settingPath, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ enabled: originalRecordingEnabled }) });
    assert.equal(restored.response.status, 200);
  }
}
