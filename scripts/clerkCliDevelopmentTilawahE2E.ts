/**
 * Development-only authenticated Tilawah transport E2E.
 *
 * Identity comes from an active Clerk development session and every JWT is
 * minted just-in-time through Clerk CLI. No bearer token is read from .env or
 * written by this script. Synthetic PCM verifies transport/storage/recovery;
 * it is never reported as Quran ASR accuracy evidence.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import WebSocket from 'ws';
import { encodeTilawahAudioFrame } from '../src/services/tilawahRealtime';

const email = process.argv[2] || 'cahaya.tarteelimp.pro@example.com';
const baseUrl = (process.argv.find((value) => /^https?:\/\//.test(value)) || 'https://cahayatahfidz-dev.wahyubudiprastowo.workers.dev').replace(/\/$/, '');

function clerkJson(args: string[]): any {
  return JSON.parse(execFileSync('npx', ['-y', 'clerk@latest', ...args], {
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }));
}

function mintSessionToken(userId: string): string {
  const sessions = clerkJson(['api', `/sessions?user_id=${encodeURIComponent(userId)}&limit=10`, '--instance', 'dev']);
  const session = sessions.find((item: any) => item.user_id === userId && item.status === 'active');
  if (!session) throw new Error('Akun E2E development belum memiliki sesi Clerk aktif. Buat sesi lewat Clerk CLI sign-in token terlebih dahulu.');
  const issued = clerkJson(['api', `/sessions/${session.id}/tokens`, '--instance', 'dev', '-X', 'POST', '-d', '{}', '--yes']);
  const token = issued.jwt || issued.token;
  if (typeof token !== 'string' || !token) throw new Error('Clerk CLI tidak mengembalikan token sesi sementara.');
  return token;
}

const doctor = clerkJson(['doctor', '--json']);
if (doctor.some((check: any) => check.status === 'fail')) throw new Error('Clerk CLI doctor gagal.');
const listed = clerkJson(['users', 'list', '--instance', 'dev', '--email-address', email, '--json']);
const user = listed.data?.find((item: any) => item.email_addresses?.some((address: any) => address.email_address?.toLowerCase() === email.toLowerCase()));
if (!user) throw new Error('Akun E2E PRO tidak ditemukan pada Clerk development.');

type Waiter = {
  predicate: (event: any) => boolean;
  resolve: (event: any) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

const socketStates = new WeakMap<WebSocket, { events: any[]; waiters: Set<Waiter> }>();

function monitor(socket: WebSocket) {
  const state = { events: [] as any[], waiters: new Set<Waiter>() };
  socketStates.set(socket, state);
  socket.on('message', (raw) => {
    let event: any;
    try { event = JSON.parse(raw.toString()); } catch { return; }
    for (const waiter of state.waiters) {
      if (!waiter.predicate(event)) continue;
      clearTimeout(waiter.timer);
      state.waiters.delete(waiter);
      waiter.resolve(event);
      return;
    }
    state.events.push(event);
    if (state.events.length > 100) state.events.shift();
  });
}

function waitFor(socket: WebSocket, predicate: (event: any) => boolean, timeoutMs = 30000): Promise<any> {
  const state = socketStates.get(socket);
  if (!state) throw new Error('Monitor WebSocket belum terpasang.');
  const buffered = state.events.findIndex(predicate);
  if (buffered >= 0) return Promise.resolve(state.events.splice(buffered, 1)[0]);
  return new Promise((resolve, reject) => {
    const waiter: Waiter = {
      predicate,
      resolve,
      reject,
      timer: setTimeout(() => {
        state.waiters.delete(waiter);
        reject(new Error(`Timeout event realtime: ${state.events.map((event) => `${event.type}:${event.state || event.event || ''}`).slice(-8).join(', ')}`));
      }, timeoutMs),
    };
    state.waiters.add(waiter);
  });
}

function syntheticWav(seconds = 2): Uint8Array {
  const sampleRate = 16000;
  const sampleCount = sampleRate * seconds;
  const output = new Uint8Array(44 + sampleCount * 2);
  const view = new DataView(output.buffer);
  const text = (offset: number, value: string) => [...value].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, output.byteLength - 8, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, sampleCount * 2, true);
  for (let index = 0; index < sampleCount; index += 1) view.setInt16(44 + index * 2, Math.round(Math.sin(2 * Math.PI * 220 * index / sampleRate) * 1200), true);
  return output;
}

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

let token = mintSessionToken(user.id);
const api = async (path: string, init: RequestInit = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
};

const entitlement = await api('/api/me/entitlements');
assert.equal(entitlement.response.status, 200);
assert.equal(entitlement.body.tier, 'pro');
const children = await api('/api/children');
const childId = children.body.children?.[0]?.id;
if (!childId) throw new Error('Akun E2E PRO belum memiliki profil anak development.');
const settingPath = `/api/parent/children/${encodeURIComponent(childId)}/tilawah-recording`;
const schedule = await api(`/api/parent/children/${encodeURIComponent(childId)}/tilawah-review-schedule`);
assert.equal(schedule.response.status, 200);
assert.ok(Array.isArray(schedule.body.schedule));
assert.ok(['ready', 'schema_unavailable'].includes(String(schedule.body.availability || 'ready')));
const initialSetting = await api(settingPath);
const originalEnabled = initialSetting.body.enabled === true;

let sessionId = '';
let socket: WebSocket | null = null;
try {
  await api(settingPath, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: true }) });
  const created = await api('/api/tilawah/sessions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ childId, module: 'tilawah', surahNumber: 1, startAyah: 1, endAyah: 7, source: 'clerk_cli_dev_realtime_e2e', metadata: { syntheticTransportOnly: true } }),
  });
  assert.equal(created.response.status, 201);
  sessionId = created.body.session?.id;
  assert.ok(sessionId);

  const connect = async (lastAckSequence: number) => {
    token = mintSessionToken(user.id);
    const wsUrl = `${baseUrl.replace(/^http/, 'ws')}/api/tilawah/sessions/${encodeURIComponent(sessionId)}/realtime`;
    const next = new WebSocket(wsUrl);
    monitor(next);
    await new Promise<void>((resolve, reject) => {
      next.once('open', () => { next.send(JSON.stringify({ type: 'auth', token, lastAckSequence })); resolve(); });
      next.once('error', reject);
    });
    await waitFor(next, (event) => event.type === 'session_state' && event.state === 'connected');
    return next;
  };

  const audio = syntheticWav();
  const latencies: number[] = [];
  socket = await connect(0);
  for (let sequence = 1; sequence <= 5; sequence += 1) {
    if (sequence === 3) {
      socket.close();
      await new Promise((resolve) => setTimeout(resolve, 350));
      socket = await connect(0);
      await waitFor(socket, (event) => event.type === 'position_recovered' && Number(event.recoveredSequence) >= 2);
    }
    const startedAt = Date.now();
    socket.send(encodeTilawahAudioFrame({
      sequence,
      idempotencyKey: `${sessionId}:dev-e2e:${sequence}`,
      mimeType: 'audio/wav',
      byteSize: audio.byteLength,
      audio,
      metadata: { liveMarker: true, syntheticTransportOnly: true, chunkStartMs: (sequence - 1) * 2000, chunkEndMs: sequence * 2000 },
    }));
    await waitFor(socket, (event) => event.type === 'sequence_ack' && event.sequence === sequence);
    await waitFor(socket, (event) => event.type === 'word_update' && event.sequence === sequence);
    latencies.push(Date.now() - startedAt);
  }

  token = mintSessionToken(user.id);
  await api(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'complete' }) });
  const finalized = await api(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'finalize', coachPractice: { mode: 'test', recallMode: '0%', revealCount: 0, revealedWords: [] } }),
  });
  assert.equal(finalized.response.status, 200);
  assert.equal(finalized.body.session?.review_status, 'observed');
  assert.equal(Number(finalized.body.summary?.stored_chunk_count), 5);
  const discarded = await api(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'discard_audio' }),
  });
  assert.equal(discarded.response.status, 200);
  assert.equal(discarded.body.session?.metadata?.audioUnavailable, true);
  const afterDiscard = await api(`/api/tilawah/sessions/${encodeURIComponent(sessionId)}`);
  assert.equal(afterDiscard.response.status, 200);
  assert.equal(afterDiscard.body.chunks?.length, 0);
  const parentHistory = await api(`/api/parent/children/${encodeURIComponent(childId)}/tilawah-sessions`);
  assert.equal(parentHistory.response.status, 200);
  assert.equal(parentHistory.body.sessions?.some((item: any) => item.id === sessionId), false);
  console.log(JSON.stringify({
    ok: true,
    sampleKind: 'synthetic_transport_only',
    windows: latencies.length,
    reconnectRecovered: true,
    p50EndToEndMs: percentile(latencies, 0.5),
    p95EndToEndMs: percentile(latencies, 0.95),
    maxEndToEndMs: Math.max(...latencies),
    reviewStatus: finalized.body.session.review_status,
    ephemeralAudioDeleted: true,
    adaptiveScheduleAvailability: schedule.body.availability || 'ready',
    note: 'Transport/latency evidence only; not WER, CER, tajwid, makhraj, or human-device evidence.',
  }, null, 2));
} finally {
  socket?.close();
  token = mintSessionToken(user.id);
  await api(settingPath, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: originalEnabled }) }).catch(() => undefined);
}
