/**
 * Duel WebSocket Service - Real-Time Multiplayer Client for Duel Kuis Santri
 * Handles WebSocket connection, room synchronization, quick matching, and local fallback.
 */
import { StorageService } from './storageService';

export interface DuelPlayer {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  isReady: boolean;
  hp: number;
  score: number;
  comboStreak: number;
  schoolName?: string;
}

export interface DuelRoomState {
  roomCode: string;
  status: 'waiting' | 'countdown' | 'in_game' | 'round_result' | 'game_over';
  category: string;
  host: DuelPlayer;
  guest?: DuelPlayer;
  currentRound: number;
  totalRounds: number;
  timeLeft: number;
  winnerId?: string;
  isDraw?: boolean;
}

export type DuelSocketEventHandler = (event: string, data: any) => void;

export class DuelWebSocketService {
  private socket: WebSocket | null = null;
  private listeners: Set<DuelSocketEventHandler> = new Set();
  private reconnectTimeout: any = null;
  private isConnecting: boolean = false;
  private url: string = '';
  private authenticated = false;
  private pending: Array<{ type: string; payload: any }> = [];
  private authRefresh: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly getToken = () => StorageService.getCloudToken(),
    private readonly getChildId = () => StorageService.getActiveChild()?.id,
  ) {
    if (typeof window !== 'undefined') {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.url = `${protocol}//${window.location.host}/ws/duel`;
    }
  }

  private async authenticateSocket(socket: WebSocket, expectedChildId?: string): Promise<void> {
    try {
      const token = await this.getToken();
      const childId = this.getChildId();
      if (this.socket !== socket || socket.readyState !== WebSocket.OPEN) return;
      if (!token || !childId || (expectedChildId && childId !== expectedChildId)) {
        this.notify('ERROR', { error: 'Masuk dan pilih profil anak untuk duel online.' });
        socket.close(1000, 'Autentikasi diperlukan');
        return;
      }
      // Tokens travel only in a frame, never in a URL or logs.
      socket.send(JSON.stringify({ type: 'AUTH', payload: { token, childId } }));
    } catch {
      this.notify('ERROR', { error: 'Autentikasi duel tidak tersedia.' });
      socket.close(1000, 'Autentikasi tidak tersedia');
    }
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.isConnecting = true;
    try {
      const socket = new WebSocket(this.url);
      this.socket = socket;
      this.authenticated = false;

      socket.onopen = () => { void this.authenticateSocket(socket); };

      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (this.socket !== socket) return;
          if (parsed?.type === 'ERROR') {
            this.notify('ERROR', { error: typeof parsed.payload?.error === 'string' ? parsed.payload.error.slice(0, 240) : 'Autentikasi atau layanan duel belum tersedia.' });
            return;
          }
          if (parsed?.type === 'AUTHENTICATED') {
            if (this.authRefresh) clearTimeout(this.authRefresh);
            this.authenticated = true;
            this.isConnecting = false;
            this.notify('CONNECTED', { status: 'connected', childId: parsed.payload?.childId });
            for (const frame of this.pending.splice(0)) socket.send(JSON.stringify(frame));
            const delay = Number(parsed.payload?.expiresAt) - Date.now();
            if (Number.isFinite(delay) && delay > 0) {
              this.authRefresh = setTimeout(() => {
                if (this.socket !== socket) return;
                this.authenticated = false;
                this.isConnecting = true;
                void this.authenticateSocket(socket, parsed.payload.childId);
              }, Math.max(1_000, Math.min(delay - 15_000, 5 * 60_000)));
            }
            return;
          }
          if (!this.authenticated) return;
          if (parsed && parsed.type) {
            this.notify(parsed.type, parsed.payload);
          }
        } catch (e) {
          console.warn('[Duel WS Message Parse Error]', e);
        }
      };

      socket.onerror = () => {
        if (this.socket !== socket) return;
        this.notify('ERROR', { error: 'Gagal terhubung ke server duel' });
      };

      socket.onclose = (event) => {
        if (this.socket !== socket) return;
        if (this.authRefresh) clearTimeout(this.authRefresh);
        this.authRefresh = null;
        this.authenticated = false;
        this.isConnecting = false;
        this.socket = null;
        this.pending = [];
        this.notify('DISCONNECTED', { status: 'disconnected' });
        if (event.code === 4001) this.reconnectTimeout = setTimeout(() => this.connect(), 500);
      };
    } catch (e) {
      this.isConnecting = false;
      this.notify('ERROR', { error: 'Koneksi WebSocket tidak tersedia' });
    }
  }

  public disconnect(): void {
    this.isConnecting = false;
    if (this.authRefresh) clearTimeout(this.authRefresh);
    this.authRefresh = null;
    this.authenticated = false;
    this.pending = [];
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }

  public isConnected(): boolean {
    return this.authenticated && !!this.socket && this.socket.readyState === WebSocket.OPEN;
  }

  public send(type: string, payload: any = {}): boolean {
    if (!this.isConnected()) {
      if (this.isConnecting && this.pending.length < 8) {
        this.pending.push({ type, payload });
        return true;
      }
      return false;
    }
    try {
      this.socket!.send(JSON.stringify({ type, payload }));
      return true;
    } catch (e) {
      console.warn('[Duel WS Send Error]', e);
      return false;
    }
  }

  public createRoom(player: { id: string; name: string; avatar: string; schoolName?: string }, category: string = 'mix'): boolean {
    return this.send('CREATE_ROOM', { ...player, category });
  }

  public joinRoom(roomCode: string, player: { id: string; name: string; avatar: string; schoolName?: string }): boolean {
    return this.send('JOIN_ROOM', { roomCode: roomCode.trim().toUpperCase(), ...player });
  }

  public quickMatch(player: { id: string; name: string; avatar: string; schoolName?: string }): boolean {
    return this.send('QUICK_MATCH', player);
  }

  public toggleReady(roomCode: string, isReady: boolean): boolean {
    return this.send('TOGGLE_READY', { roomCode, isReady });
  }

  public submitAnswer(roomCode: string, roundIndex: number, optionIndex: number, timeSpent: number): boolean {
    return this.send('SUBMIT_ANSWER', { roomCode, roundIndex, optionIndex, timeSpent });
  }

  public sendEmote(roomCode: string, emote: string): boolean {
    return this.send('SEND_EMOTE', { roomCode, emote });
  }

  public leaveRoom(roomCode: string): boolean {
    return this.send('LEAVE_ROOM', { roomCode });
  }

  public subscribe(handler: DuelSocketEventHandler): () => void {
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  private notify(event: string, data: any): void {
    this.listeners.forEach((fn) => {
      try {
        fn(event, data);
      } catch (err) {
        console.error('[Duel Listener Error]', err);
      }
    });
  }
}

// Global Singleton Instance
export const globalDuelSocket = new DuelWebSocketService();
