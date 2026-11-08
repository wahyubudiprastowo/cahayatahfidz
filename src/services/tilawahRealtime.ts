export type TilawahRealtimeEvent = {
  type: 'sequence_ack' | 'word_update' | 'sequence_alert' | 'position_recovered' | 'processing_lag' | 'session_state';
  sequence?: number;
  lastSequence?: number;
  latencyMs?: number;
  [key: string]: unknown;
};

type RealtimeWindow = {
  sequence: number;
  idempotencyKey: string;
  mimeType: string;
  byteSize: number;
  audio: ArrayBuffer | Uint8Array;
  metadata: Record<string, unknown>;
};

type PendingWindow = {
  window: RealtimeWindow;
  resolve: () => void;
  reject: (error: Error) => void;
  sent: boolean;
  attempts: number;
};

const realtimeEncoder = new TextEncoder();

/**
 * Binary frame format:
 * [4 bytes big-endian header length][UTF-8 JSON metadata][raw audio bytes]
 *
 * Auth/control messages remain JSON. Audio never gets base64 encoded, which
 * removes roughly one third of the payload overhead on every live window.
 */
export function encodeTilawahAudioFrame(window: RealtimeWindow): ArrayBuffer {
  const audio = window.audio instanceof Uint8Array ? window.audio : new Uint8Array(window.audio);
  const header = realtimeEncoder.encode(JSON.stringify({
    type: 'audio_window',
    protocolVersion: 'tilawah-binary-v1',
    sequence: window.sequence,
    idempotencyKey: window.idempotencyKey,
    mimeType: window.mimeType,
    byteSize: audio.byteLength,
    metadata: window.metadata,
  }));
  if (header.byteLength > 0xfffffff0) throw new Error('Realtime metadata terlalu besar.');
  const frame = new Uint8Array(4 + header.byteLength + audio.byteLength);
  new DataView(frame.buffer).setUint32(0, header.byteLength, false);
  frame.set(header, 4);
  frame.set(audio, 4 + header.byteLength);
  return frame.buffer;
}

/**
 * Ordered WebSocket transport with durable-server sequence recovery. The
 * HTTP uploader remains the caller's fallback when this transport cannot
 * reconnect quickly enough.
 */
export class TilawahRealtimeClient {
  private socket: WebSocket | null = null;
  private connectPromise: Promise<boolean> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private closed = false;
  private authenticated = false;
  private lastAckSequence = 0;
  private pending = new Map<number, PendingWindow>();

  constructor(
    private readonly sessionId: string,
    private readonly token: string,
    private readonly onEvent: (event: TilawahRealtimeEvent) => void,
  ) {}

  isReady() {
    return this.authenticated && this.socket?.readyState === WebSocket.OPEN;
  }

  isClosed(): boolean {
    return this.closed;
  }

  async connect(): Promise<boolean> {
    if (this.isReady()) return true;
    if (this.closed) return false;
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = new Promise<boolean>((resolve) => {
      const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${scheme}//${window.location.host}/api/tilawah/sessions/${encodeURIComponent(this.sessionId)}/realtime`;
      const socket = new WebSocket(url);
      this.socket = socket;
      const connectTimeout = setTimeout(() => {
        resolve(false);
        socket.close();
      }, 10000);
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'auth', token: this.token, lastAckSequence: this.lastAckSequence }));
      };
      socket.onmessage = (message) => {
        let event: TilawahRealtimeEvent;
        try {
          event = JSON.parse(String(message.data)) as TilawahRealtimeEvent;
        } catch {
          return;
        }
        this.onEvent(event);
        if (event.type === 'session_state' && event.state === 'connected') {
          clearTimeout(connectTimeout);
          this.reconnectAttempts = 0;
          this.authenticated = true;
          this.reconcileCommitted(Number(event.lastSequence || 0));
          this.sendPending();
          resolve(true);
        }
        if (event.type === 'sequence_ack' && Number.isInteger(event.sequence)) {
          this.reconcileCommitted(Number(event.lastSequence || event.sequence));
        }
        if (event.type === 'position_recovered' && Number.isInteger(event.recoveredSequence)) {
          this.reconcileCommitted(Number(event.recoveredSequence));
          this.sendPending();
        }
        if (event.type === 'sequence_alert' && event.event === 'sequence_gap') {
          const expected = Number(event.expectedSequence);
          if (Number.isInteger(expected)) {
            this.pending.forEach((pending, seq) => {
              if (seq >= expected) {
                pending.sent = false;
              }
            });
            this.sendPending();
          }
        }
        if (event.type === 'sequence_alert' && event.event === 'processing_failed' && Number.isInteger(event.sequence)) {
          const pending = this.pending.get(Number(event.sequence));
          if (!pending) return;
          if (event.retryable === true && pending.attempts < 3) {
            pending.sent = false;
            setTimeout(() => this.sendPending(), 250 * pending.attempts);
          } else {
            this.pending.delete(Number(event.sequence));
            pending.reject(new Error('Realtime audio window gagal diproses.'));
          }
        }
        if (event.type === 'session_state' && event.state === 'auth_failed') resolve(false);
      };
      socket.onerror = () => {
        clearTimeout(connectTimeout);
        this.authenticated = false;
        resolve(false);
      };
      socket.onclose = () => {
        clearTimeout(connectTimeout);
        resolve(false);
        this.authenticated = false;
        this.pending.forEach((pending) => { pending.sent = false; });
        this.socket = null;
        this.connectPromise = null;
        if (!this.closed) {
          this.onEvent({ type: 'session_state', state: 'reconnecting' });
          this.scheduleReconnect();
        }
      };
    }).finally(() => {
      this.connectPromise = null;
    });
    return this.connectPromise;
  }

  async sendWindow(window: RealtimeWindow): Promise<void> {
    if (window.sequence <= this.lastAckSequence) return;
    const pendingPromise = new Promise<void>((resolve, reject) => {
      if (!this.pending.has(window.sequence)) this.pending.set(window.sequence, { window, resolve, reject, sent: false, attempts: 0 });
      else resolve();
    });
    if (!(await this.connect())) throw new Error('Realtime Tilawah belum tersambung.');
    this.sendPending();
    await pendingPromise;
  }

  async flush(timeoutMs = 12000): Promise<boolean> {
    const started = Date.now();
    while (this.pending.size > 0 && Date.now() - started < timeoutMs) {
      if (!this.isReady()) await this.connect();
      this.sendPending();
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return this.pending.size === 0;
  }

  /** Mark a window committed by the HTTP fallback so reconnect will not resend it. */
  acknowledgeExternally(sequence: number) {
    this.lastAckSequence = Math.max(this.lastAckSequence, sequence);
    const pending = this.pending.get(sequence);
    if (pending) {
      this.pending.delete(sequence);
      pending.resolve();
    }
    if (this.isReady()) {
      this.socket?.send(JSON.stringify({ type: 'position_sync', requestedSequence: this.lastAckSequence }));
    }
  }

  /** Immediately attempt to reconnect on foreground recovery, resetting backoff delay. */
  reconnectNow() {
    if (this.closed || this.isReady()) return;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    void this.connect();
  }

  close() {
    this.closed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.pending.forEach((pending) => pending.reject(new Error('Realtime Tilawah ditutup.')));
    this.pending.clear();
    if (this.socket && this.socket.readyState === WebSocket.OPEN) this.socket.close(1000, 'session complete');
    this.socket = null;
    this.authenticated = false;
  }

  private sendPending() {
    if (!this.isReady() || !this.socket) return;
    [...this.pending.values()]
      .sort((left, right) => left.window.sequence - right.window.sequence)
      .filter((pending) => pending.window.sequence > this.lastAckSequence && !pending.sent)
      .forEach((pending) => {
        pending.sent = true;
        pending.attempts += 1;
        this.socket?.send(encodeTilawahAudioFrame(pending.window));
      });
  }

  /**
   * Reconcile every locally pending window covered by the server's durable
   * sequence. Reconnect can recover more than one window at a time, so
   * resolving only the event's exact sequence would leave older promises
   * dangling until flush() times out.
   */
  private reconcileCommitted(committedSequence: number) {
    if (!Number.isInteger(committedSequence) || committedSequence < 0) return;
    this.lastAckSequence = Math.max(this.lastAckSequence, committedSequence);
    for (const [sequence, pending] of this.pending) {
      if (sequence <= this.lastAckSequence) {
        this.pending.delete(sequence);
        pending.resolve();
      }
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.closed) return;
    if (this.reconnectAttempts >= 8) {
      this.pending.forEach((pending) => pending.reject(new Error('Realtime Tilawah gagal tersambung kembali.')));
      this.pending.clear();
      return;
    }
    const delay = Math.min(5000, 250 * 2 ** this.reconnectAttempts) + Math.round(Math.random() * 150);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }
}
