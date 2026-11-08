import { AudioDatabaseService } from './audioDatabaseService';

const OUTBOX_DB = 'cahaya_tahfiz_sync_outbox';
const OUTBOX_VERSION = 1;
const OUTBOX_STORE = 'recording_uploads';
const MAX_RETENTION_MS = 3 * 24 * 60 * 60 * 1000;

export type RecordingSyncPayload = {
  recordingId: string;
  childId: string;
  sessionId?: string | null;
  module: 'hafalan' | 'tilawah';
  surahNumber: number;
  ayahNumber: number;
  mimeType: string;
  byteSize: number;
  durationSeconds: number;
  score?: number | null;
};

type RecordingOutboxEntry = RecordingSyncPayload & {
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  lastError?: string;
};

export type RecordingOutboxFlushResult = {
  uploaded: number;
  pending: number;
  expired: number;
};

/**
 * Durable, per-device upload outbox. Authentication is intentionally supplied
 * at flush time; Clerk tokens are never persisted in IndexedDB.
 */
export class RecordingSyncOutbox {
  private static dbPromise: Promise<IDBDatabase> | null = null;
  private static flushing: Promise<RecordingOutboxFlushResult> | null = null;

  private static open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) return reject(new Error('IndexedDB tidak tersedia'));
      const request = window.indexedDB.open(OUTBOX_DB, OUTBOX_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(OUTBOX_STORE)) db.createObjectStore(OUTBOX_STORE, { keyPath: 'recordingId' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Outbox tidak dapat dibuka'));
    });
    return this.dbPromise;
  }

  private static async put(entry: RecordingOutboxEntry) {
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(OUTBOX_STORE, 'readwrite').objectStore(OUTBOX_STORE).put(entry);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  private static async entries(): Promise<RecordingOutboxEntry[]> {
    const db = await this.open();
    return await new Promise((resolve, reject) => {
      const request = db.transaction(OUTBOX_STORE, 'readonly').objectStore(OUTBOX_STORE).getAll();
      request.onsuccess = () => resolve((request.result || []) as RecordingOutboxEntry[]);
      request.onerror = () => reject(request.error);
    });
  }

  static async remove(recordingId: string) {
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(OUTBOX_STORE, 'readwrite').objectStore(OUTBOX_STORE).delete(recordingId);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  static async enqueue(payload: RecordingSyncPayload) {
    const existing = (await this.entries()).find((entry) => entry.recordingId === payload.recordingId);
    await this.put({
      ...payload,
      createdAt: existing?.createdAt || Date.now(),
      attempts: existing?.attempts || 0,
      nextAttemptAt: existing?.nextAttemptAt || 0,
      lastError: existing?.lastError,
    });
  }

  static async count(): Promise<number> {
    return (await this.entries()).length;
  }

  static flush(getToken: () => Promise<string | null>, force = false): Promise<RecordingOutboxFlushResult> {
    if (this.flushing) return this.flushing;
    this.flushing = this.flushInternal(getToken, force).finally(() => { this.flushing = null; });
    return this.flushing;
  }

  private static async flushInternal(getToken: () => Promise<string | null>, force: boolean): Promise<RecordingOutboxFlushResult> {
    let uploaded = 0;
    let expired = 0;
    const now = Date.now();
    const entries = (await this.entries()).sort((left, right) => left.createdAt - right.createdAt);
    if (!entries.length) return { uploaded, pending: 0, expired };

    const token = await getToken().catch(() => null);
    if (!token) return { uploaded, pending: entries.length, expired };

    for (const entry of entries) {
      if (now - entry.createdAt >= MAX_RETENTION_MS) {
        await this.remove(entry.recordingId);
        expired += 1;
        continue;
      }
      if (!force && entry.nextAttemptAt > now) continue;

      try {
        const blob = await AudioDatabaseService.getAudioBlob(entry.recordingId);
        if (!blob) throw new Error('Audio lokal tidak ditemukan');
        const audioDataUrl = await AudioDatabaseService.blobToDataUrl(blob);
        const response = await fetch('/api/recordings/register', {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...entry, audioDataUrl, score: entry.score ?? null }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(String(payload.error || `Sinkronisasi gagal (HTTP ${response.status})`));

        const eventBase = `${entry.childId}:${entry.surahNumber}:${entry.ayahNumber}:${entry.recordingId}`;
        const eventResponse = await fetch('/api/learning-events', {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            childId: entry.childId,
            eventType: 'audio_recording',
            featureKey: entry.module,
            resourceKey: entry.recordingId,
            valueNumeric: null,
            eventKey: `audio:${eventBase}`,
            metadata: {
              surahNumber: entry.surahNumber,
              ayahNumber: entry.ayahNumber,
              durationSeconds: entry.durationSeconds,
              scoreStatus: 'not_scored',
              source: 'tilawah_coach_observation',
            },
          }),
        });
        if (!eventResponse.ok && eventResponse.status !== 409) throw new Error(`Event belajar gagal (HTTP ${eventResponse.status})`);
        await this.remove(entry.recordingId);
        uploaded += 1;
      } catch (error) {
        const attempts = entry.attempts + 1;
        const delay = Math.min(30 * 60 * 1000, 5_000 * (2 ** Math.min(attempts, 8)));
        await this.put({
          ...entry,
          attempts,
          nextAttemptAt: Date.now() + delay,
          lastError: error instanceof Error ? error.message.slice(0, 240) : 'Sinkronisasi gagal',
        });
      }
    }

    return { uploaded, pending: await this.count(), expired };
  }
}
