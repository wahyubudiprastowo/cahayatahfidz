/** Real loopback HTTP/WebSocket + in-memory PostgreSQL tests. No .env or remote services. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import express from 'express';
import { WebSocket } from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { attachDuelServer } from '../src/server/duelServer';
import { authenticateDuelIdentity, DuelRateWindow, DuelSocketGate, duelMembership } from '../src/server/duelSecurity';
import { mountLocalDuelHttp } from '../src/server/duelHttp';
import { DUEL_QUESTIONS_CATALOG } from '../src/data/duelQuestionsData';
import { DuelWebSocketService } from '../src/services/duelWebSocketService';

const pg = new PGlite();
const sockets: WebSocket[] = [];
const app = express();
const server = createServer(app);
let wss: ReturnType<typeof attachDuelServer> | undefined;
const query = async (text: string, params: unknown[] = []) => (await pg.query(text, params)).rows as Record<string, any>[];
try {
  for (const migration of ['001_initial_schema.sql', '014_observability_events.sql', '022_learning_event_integrity.sql']) {
    await pg.exec((await readFile(new URL(`../db/${migration}`, import.meta.url), 'utf8')).replace('create extension if not exists pgcrypto;', ''));
  }
  const identities: Array<{ user: string; child: string; token: string; name: string }> = [];
  for (let i = 0; i < 3; i++) {
    const [user] = await query('insert into users(clerk_user_id) values($1) returning id', [`duel-user-${i}`]);
    const [child] = await query('insert into children(user_id,name) values($1,$2) returning id', [user.id, `Database Child ${i}`]);
    identities.push({ user: user.id, child: child.id, token: `fixture-token-${i}`, name: `Database Child ${i}` });
  }
  const verify = async (token: string) => {
    const index = identities.findIndex((identity) => identity.token === token);
    if (index < 0) throw new Error('Invalid fixture token');
    return { sub: `duel-user-${index}`, exp: Math.floor(Date.now() / 1000) + 3600 };
  };
  const authenticate = (token: string, childId: string) => authenticateDuelIdentity(token, childId, verify, query);
  assert.equal(await authenticate(identities[0].token, identities[1].child), null, 'foreign child denied by real SQL');
  await query('update users set is_suspended=true where id=$1', [identities[0].user]);
  assert.equal(await authenticate(identities[0].token, identities[0].child), null, 'suspended users denied');
  await query('update users set is_suspended=false where id=$1', [identities[0].user]);
  assert.equal(await authenticateDuelIdentity('expired', identities[0].child, async () => ({ sub: 'duel-user-0', exp: 1 }), query), null);

  mountLocalDuelHttp(app, async (req, res) => {
    const identity = identities.find((item) => req.headers.authorization === `Bearer ${item.token}`);
    if (!identity) { res.status(401).json({ error: 'Authentication required' }); return null; }
    return { id: identity.user };
  }, query);
  wss = attachDuelServer(server, { production: true, authenticate });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  assert.equal((await fetch(`${base}/api/world3d/presence`)).status, 401);
  assert.equal((await fetch(`${base}/api/world3d/presence`, { method: 'POST', headers: { Authorization: `Bearer ${identities[0].token}` } })).status, 503);
  assert.equal((await fetch(`${base}/api/duel/live-matches`)).status, 401);
  for (const [userIndex, childIndex, status] of [[0, 0, 'verified'], [0, 0, 'observed'], [1, 1, 'verified'], [0, 1, 'verified']] as const) {
    await query(`insert into learning_events(user_id,child_id,event_type,status,metadata) values($1,$2,'tilawah_review',$3,'{"notes":"PRIVATE REVIEW","sessionId":"PRIVATE ID"}')`, [identities[userIndex].user, identities[childIndex].child, status]);
  }
  const activityResponse = await fetch(`${base}/api/duel/live-matches`, { headers: { Authorization: `Bearer ${identities[0].token}` } });
  const activities = await activityResponse.json() as any;
  assert.equal(activities.matches.length, 1, 'both event and child must belong to caller; observed events excluded');
  assert.ok(!JSON.stringify(activities).includes('PRIVATE'));

  const open = async () => {
    const socket = new WebSocket(base.replace('http:', 'ws:') + '/ws/duel');
    sockets.push(socket);
    socket.on('error', () => {});
    const messages: any[] = [];
    socket.on('message', (raw) => messages.push(JSON.parse(raw.toString())));
    const send = (type: string, payload: Record<string, unknown> = {}) => socket.send(JSON.stringify({ type, payload }));
    const wait = (type: string, from = 0): Promise<any> => new Promise((resolve, reject) => {
      const check = () => {
        const message = messages.slice(from).find((item) => item.type === type);
        if (message) { clearTimeout(timeout); socket.off('message', check); resolve(message.payload); }
      };
      const timeout = setTimeout(() => { socket.off('message', check); reject(new Error(`Missing ${type}`)); }, 6000);
      socket.on('message', check);
      check();
    });
    await once(socket, 'open');
    return { socket, send, messages, wait };
  };
  const login = async (index: number) => {
    const peer = await open();
    peer.send('AUTH', { token: identities[index].token, childId: identities[index].child });
    await peer.wait('AUTHENTICATED');
    return peer;
  };
  const anonymous = await open();
  const anonymousClosed = once(anonymous.socket, 'close');
  anonymous.send('CREATE_ROOM');
  assert.equal((await anonymousClosed)[0], 1008);
  const foreign = await open();
  const foreignClosed = once(foreign.socket, 'close');
  foreign.send('AUTH', { token: identities[0].token, childId: identities[1].child });
  assert.equal((await foreignClosed)[0], 1008);
  const oversized = await open();
  const oversizedClosed = once(oversized.socket, 'close');
  oversized.socket.send(' '.repeat(9000));
  assert.equal((await oversizedClosed)[0], 1009);

  const host = await login(0);
  host.send('CREATE_ROOM', { id: identities[0].child, name: 'SPOOFED', avatar: 'SPOOFED' });
  const room = await host.wait('ROOM_CREATED');
  assert.equal(room.host.name, identities[0].name);
  assert.equal(room.host.avatar, '🌟');
  assert.match(room.roomCode, /^SANTRI-[A-F0-9-]{36}$/);
  const extraCreate = host.messages.length;
  host.send('CREATE_ROOM');
  await host.wait('JOIN_ERROR', extraCreate);

  const guest = await login(1);
  guest.send('JOIN_ROOM', { roomCode: room.roomCode, id: identities[1].child });
  await guest.wait('ROOM_UPDATED');
  const outsider = await login(2);
  outsider.send('CREATE_ROOM');
  await outsider.wait('ROOM_CREATED');
  outsider.send('TOGGLE_READY', { roomCode: room.roomCode, isReady: true });
  outsider.send('SUBMIT_ANSWER', { roomCode: room.roomCode, roundIndex: 0, optionIndex: 0 });
  outsider.send('SEND_EMOTE', { roomCode: room.roomCode, emote: 'SPOOFED' });
  outsider.send('LEAVE_ROOM', { roomCode: room.roomCode });
  const outsiderMark = outsider.messages.length;
  outsider.send('CREATE_ROOM');
  await outsider.wait('JOIN_ERROR', outsiderMark); // barrier: preceding frames were processed
  assert.ok(!host.messages.some((message) => message.type === 'EMOTE_RECEIVED'));
  host.send('TOGGLE_READY', { roomCode: room.roomCode, isReady: true });
  guest.send('TOGGLE_READY', { roomCode: room.roomCode, isReady: true });
  await host.wait('COUNTDOWN_START');
  host.send('TOGGLE_READY', { roomCode: room.roomCode, isReady: true });
  guest.send('TOGGLE_READY', { roomCode: room.roomCode, isReady: true });
  const started = await host.wait('MATCH_STARTED');
  assert.equal(host.messages.filter((message) => message.type === 'COUNTDOWN_START').length, 1);
  assert.equal(started.currentQuestion.correctIndex, undefined);
  assert.equal(started.currentQuestion.explanation, undefined);
  assert.equal(started.guest.score, 0, 'outsider never answered as guest');

  // Token renewal keeps the same room and socket; cannot change child identity.
  const refreshMark = host.messages.length;
  host.send('AUTH', { token: identities[0].token, childId: identities[0].child });
  await host.wait('AUTHENTICATED', refreshMark);
  host.send('TOGGLE_READY', { roomCode: room.roomCode, isReady: true });
  host.send('SUBMIT_ANSWER', { roomCode: room.roomCode, roundIndex: 10, optionIndex: 0 });
  const correct = DUEL_QUESTIONS_CATALOG.find((question) => question.id === started.currentQuestion.id)!.correctIndex;
  host.send('SUBMIT_ANSWER', { roomCode: room.roomCode, roundIndex: 0, optionIndex: correct });
  host.send('SUBMIT_ANSWER', { roomCode: room.roomCode, roundIndex: 0, optionIndex: correct });
  const round = await host.wait('ROUND_RESULT');
  assert.equal(round.room.host.score, 30);
  await new Promise((resolve) => setTimeout(resolve, 2700));
  assert.equal(host.messages.filter((message) => message.type === 'ROUND_RESULT').length, 1, 'duplicate/stale answer rejected');
  assert.ok(!host.messages.some((message) => message.type === 'NEXT_ROUND'), 'wait for both participants');
  guest.send('SUBMIT_ANSWER', { roomCode: room.roomCode, roundIndex: 0, optionIndex: -1 });
  const next = await host.wait('NEXT_ROUND');
  assert.equal(next.currentRound, 1);
  assert.equal(host.messages.filter((message) => message.type === 'MATCH_STARTED').length, 1);
  const leaveMark = host.messages.length;
  guest.send('LEAVE_ROOM', { roomCode: room.roomCode });
  await host.wait('OPPONENT_DISCONNECTED', leaveMark);
  host.send('CREATE_ROOM');
  await host.wait('ROOM_CREATED', leaveMark);

  const spam = await login(2);
  const spamClosed = once(spam.socket, 'close');
  for (let i = 0; i < 14; i++) spam.send('SEND_EMOTE', { emote: 'spam' });
  assert.equal((await spamClosed)[0], 1008);
  const changed = await login(0);
  const changedClosed = once(changed.socket, 'close');
  changed.send('AUTH', { token: identities[1].token, childId: identities[1].child });
  assert.equal((await changedClosed)[0], 1008);

  let clock = 0;
  const rate = new DuelRateWindow(() => clock, 1);
  assert.equal(rate.allow('one', 1), true);
  assert.equal(rate.allow('one', 1), false);
  assert.equal(rate.allow('two', 1), false, 'bounded key capacity fails closed');
  clock = 60_001;
  assert.equal(rate.allow('two', 1), true);
  const socket = {};
  const guestSocket = {};
  const rooms = new Map([['room', { host: { ws: socket }, guest: { ws: guestSocket } }]]);
  assert.ok(duelMembership(socket, 'room', 'room', rooms));
  assert.equal(duelMembership({}, 'room', 'room', rooms), null);
  assert.equal(duelMembership(guestSocket, 'other', 'room', rooms), null);

  // Browser client queues commands until AUTHENTICATED; no tokens in URLs.
  const originalWindow = globalThis.window;
  const originalWebSocket = globalThis.WebSocket;
  class FakeSocket {
    static OPEN = 1; static CONNECTING = 0;
    static instance: FakeSocket;
    readyState = 0; sent: any[] = []; onopen?: () => void; onmessage?: (event: any) => void; onclose?: (event: any) => void;
    constructor(public url: string) { FakeSocket.instance = this; }
    send(text: string) { this.sent.push(JSON.parse(text)); }
    close(code = 1000) { this.readyState = 3; this.onclose?.({ code }); }
  }
  try {
    (globalThis as any).window = { location: { protocol: 'https:', host: 'local.test' } };
    (globalThis as any).WebSocket = FakeSocket;
    const client = new DuelWebSocketService(async () => 'fixture-only-token', () => identities[0].child);
    const events: Array<{event:string;data:any}> = [];
    client.subscribe((event,data) => events.push({event,data}));
    client.connect();
    assert.equal(client.createRoom({ id: identities[0].child, name: 'local', avatar: '🌟' }), true);
    const transport = FakeSocket.instance;
    assert.equal(transport.url, 'wss://local.test/ws/duel');
    transport.readyState = 1;
    transport.onopen?.();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(transport.sent.length, 1);
    assert.equal(transport.sent[0].type, 'AUTH');
    assert.equal(client.isConnected(), false);
    transport.onmessage?.({ data: JSON.stringify({type:'ERROR',payload:{error:'Session expired'}}) });
    assert.equal(events.at(-1)?.data.error,'Session expired','Authentication rejection must reach the UI before AUTHENTICATED');
    assert.equal(client.isConnected(),false);
    transport.onmessage?.({ data: JSON.stringify({ type: 'AUTHENTICATED', payload: { childId: identities[0].child, expiresAt: Date.now() + 60_000 } }) });
    assert.equal(client.isConnected(), true);
    assert.equal(transport.sent[1].type, 'CREATE_ROOM');
    client.disconnect();
    assert.equal(client.createRoom({id:identities[0].child,name:'local',avatar:'🌟'}),false,'Disconnected client must not queue a command indefinitely');
  } finally {
    (globalThis as any).window = originalWindow;
    (globalThis as any).WebSocket = originalWebSocket;
  }
  console.log('PASS duel security: real PostgreSQL ownership, loopback HTTP privacy/presence, authenticated WebSockets, membership, readiness, replay, renewal, limits and browser handshake.');
} finally {
  for (const socket of sockets) socket.terminate();
  if (wss) await new Promise<void>((resolve) => wss!.close(() => resolve()));
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pg.close();
}
