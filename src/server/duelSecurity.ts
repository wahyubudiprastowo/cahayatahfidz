import { isUuid } from '../services/requestValidation';

export interface DuelIdentity { id: string; userId: string; name: string; avatar: string; schoolName: string; expiresAt: number }
type Peer = { send(data: string): unknown; close(code: number, reason: string): unknown };
export type DuelFrame = { type: string; payload: Record<string, any> };

export async function authenticateDuelIdentity(
  token: string, childId: string,
  verify: (token: string) => Promise<{ sub?: string; exp?: number }>,
  query: (text: string, params: unknown[]) => Promise<Record<string, any>[]>,
  clock = Date.now,
): Promise<DuelIdentity | null> {
  if (!isUuid(childId)) return null;
  const claims = await verify(token);
  if (!claims.sub || !Number.isFinite(claims.exp) || claims.exp! * 1000 <= clock()) return null;
  const rows = await query(`select c.id, c.name, u.id as user_id
    from children c join users u on u.id=c.user_id
    where c.id=$1 and u.clerk_user_id=$2 and u.is_suspended=false limit 1`, [childId, claims.sub]);
  if (!rows[0]) return null;
  return { id: rows[0].id, userId: rows[0].user_id, name: String(rows[0].name || 'Santri').slice(0, 80), avatar: '🌟', schoolName: 'Cahaya Tahfiz', expiresAt: Math.min(claims.exp! * 1000, clock() + 5 * 60_000) };
}

/** Bounded process-local protection for the standalone Express transport. */
export class DuelRateWindow {
  private buckets = new Map<string, { start: number; hits: number }>();
  constructor(private clock = Date.now, private capacity = 4096) {}
  allow(key: string, limit: number, windowMs = 60_000): boolean {
    const now = this.clock();
    for (const [id, bucket] of this.buckets) if (now - bucket.start >= windowMs) this.buckets.delete(id);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.capacity) return false;
      this.buckets.set(key, bucket = { start: now, hits: 0 });
    }
    return ++bucket.hits <= limit;
  }
}

export class DuelSocketGate {
  identity: DuelIdentity | null = null;
  private authenticating = false;
  private closed = false;
  private frames = new DuelRateWindow();
  constructor(private peer: Peer, private authenticate: (token: string, childId: string) => Promise<DuelIdentity | null>, private sharedRates: DuelRateWindow, private clock = Date.now) {}

  private reject(message: string, code = 1008): null {
    this.closed = true;
    this.peer.close(code, message);
    return null;
  }

  async accept(raw: Uint8Array, binary = false): Promise<DuelFrame | null> {
    if (this.closed) return null;
    if (binary || raw.byteLength > 8192) return this.reject('Payload tidak valid', 1009);
    if (!this.frames.allow('messages', 120)) return this.reject('Terlalu banyak pesan');
    let frame: DuelFrame;
    try { frame = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); }
    catch { return this.reject('JSON tidak valid'); }
    if (!frame || typeof frame !== 'object' || typeof frame.type !== 'string' || !frame.payload || typeof frame.payload !== 'object' || Array.isArray(frame.payload)) return this.reject('Pesan tidak valid');
    if (!this.identity || frame.type === 'AUTH') {
      if (this.authenticating || frame.type !== 'AUTH' || typeof frame.payload.token !== 'string' || !frame.payload.token || frame.payload.token.length > 6000 || !isUuid(frame.payload.childId)) return this.reject('Autentikasi diperlukan');
      this.authenticating = true;
      try {
        const identity = await this.authenticate(frame.payload.token, frame.payload.childId.toLowerCase());
        if (this.closed) return null;
        if (!identity || identity.expiresAt <= this.clock()) return this.reject('Autentikasi ditolak');
        if (this.identity && (identity.id !== this.identity.id || identity.userId !== this.identity.userId)) return this.reject('Profil sesi tidak dapat diganti');
        if (!this.sharedRates.allow(`auth:${identity.userId}`, 20)) return this.reject('Terlalu banyak koneksi');
        this.identity = identity;
        this.peer.send(JSON.stringify({ type: 'AUTHENTICATED', payload: { childId: identity.id, expiresAt: identity.expiresAt } }));
      } catch { return this.reject('Autentikasi tidak tersedia', 1011); }
      finally { this.authenticating = false; }
      return null;
    }
    if (this.authenticating) return this.reject('Tunggu autentikasi');
    if (this.identity.expiresAt <= this.clock()) return this.reject('Sesi berakhir', 4001);
    if (!this.sharedRates.allow(`messages:${this.identity.userId}`, 240)) return this.reject('Terlalu banyak pesan');
    if (frame.payload.id != null && frame.payload.id !== this.identity.id) return this.reject('Profil tidak sesuai');
    const { type, payload } = frame;
    if (['CREATE_ROOM', 'JOIN_ROOM', 'QUICK_MATCH'].includes(type)) {
      if (!this.sharedRates.allow(`rooms:${this.identity.userId}`, 20)) return this.reject('Terlalu banyak permintaan ruangan');
      if (type === 'JOIN_ROOM' && (typeof payload.roomCode !== 'string' || !/^SANTRI-[A-Z0-9-]{3,48}$/.test(payload.roomCode))) return this.reject('Kode ruangan tidak valid');
      if (payload.category != null && (typeof payload.category !== 'string' || payload.category.length > 80)) return this.reject('Kategori tidak valid');
    } else if (type === 'TOGGLE_READY') {
      if (typeof payload.isReady !== 'boolean') return this.reject('Status siap tidak valid');
    } else if (type === 'SUBMIT_ANSWER') {
      if (!Number.isInteger(payload.roundIndex) || payload.roundIndex < 0 || !Number.isInteger(payload.optionIndex) || payload.optionIndex < -1 || payload.optionIndex > 10 || (payload.timeSpent != null && (typeof payload.timeSpent !== 'number' || !Number.isFinite(payload.timeSpent) || payload.timeSpent < 0 || payload.timeSpent > 600))) return this.reject('Jawaban tidak valid');
    } else if (type === 'SEND_EMOTE') {
      if (typeof payload.emote !== 'string' || !payload.emote || payload.emote.length > 80 || !this.frames.allow('emotes', 12)) return this.reject('Emote tidak valid atau terlalu sering');
    } else if (type !== 'LEAVE_ROOM') return this.reject('Jenis pesan tidak didukung');
    if (payload.roomCode != null && (typeof payload.roomCode !== 'string' || payload.roomCode.length > 64)) return this.reject('Kode ruangan tidak valid');
    return frame;
  }
}

/** Never infer guest membership merely from a socket not being the host. */
export function duelMembership<T extends { host: { ws: unknown }; guest?: { ws: unknown } }>(socket: unknown, suppliedCode: unknown, mappedCode: string | undefined, rooms: Map<string, T>): T | null {
  if (!mappedCode || (suppliedCode != null && suppliedCode !== mappedCode)) return null;
  const room = rooms.get(mappedCode);
  return room && (room.host.ws === socket || room.guest?.ws === socket) ? room : null;
}

export function publicDuelQuestion(question: Record<string, any> | undefined) {
  if (!question) return undefined;
  const { correctIndex: _correctIndex, explanation: _explanation, ...publicQuestion } = question;
  return publicQuestion;
}
