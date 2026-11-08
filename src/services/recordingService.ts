export type RecordingState =
  | 'IDLE'
  | 'REQUESTING_PERMISSION'
  | 'READY'
  | 'RECORDING'
  | 'RECORDED'
  | 'ERROR';

export interface RecordingResult {
  blob: Blob;
  blobUrl: string;
  durationSeconds: number;
  peakVolume?: number;
  avgVolume?: number;
  isSimulated?: boolean;
  spokenTranscript?: string;
  audioQuality?: AudioQualityDiagnostics;
}

export interface AudioQualityDiagnostics {
  /** RMS-like signal level measured locally; not a pronunciation score. */
  signalLevel: number;
  silenceRatio: number;
  clippingRatio: number;
  sampleCount: number;
}

export type RecordingChunkHandler = (chunk: Blob, chunkIndex: number, timing?: { startMs: number; endMs: number; audioQuality?: AudioQualityDiagnostics }) => void | Promise<void>;
export type PcmChunkHandler = (chunk: Blob, chunkIndex: number, timing: { startMs: number; endMs: number; audioQuality?: AudioQualityDiagnostics }) => void | Promise<void>;

export type RecordingLifecycleEvent =
  | { type: 'wake_lock_active' }
  | { type: 'wake_lock_unavailable' }
  | { type: 'background'; message: string }
  | { type: 'foreground_recovered'; message: string }
  | { type: 'microphone_interrupted'; message: string }
  | { type: 'page_exit'; message: string };

type WakeLockSentinelLike = {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
};

export class AudioRecordingService {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private audioStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private animFrameId: number | null = null;
  private simIntervalId: any = null;
  private startTime: number = 0;
  private volumeSum: number = 0;
  private volumeCount: number = 0;
  private peakVolumeRecorded: number = 0;
  private qualityFrameCount = 0;
  private silentFrameCount = 0;
  private clippedFrameCount = 0;
  private rmsSum = 0;
  private pcmProcessor: ScriptProcessorNode | null = null;
  private pcmMuteGain: GainNode | null = null;
  private pcmSamples: number[] = [];
  private pcmSampleRate = 44100;
  private pcmChunkSamples = 88200;
  private pcmEmittedSamples = 0;
  private pcmChunkIndex = 0;
  private wakeLock: WakeLockSentinelLike | null = null;
  private lifecycleListenersAttached = false;

  public state: RecordingState = 'IDLE';
  public errorMessage: string | null = null;
  public isSimulated: boolean = false;
  public onStateChange?: (state: RecordingState) => void;
  public onVolumeChange?: (volume: number) => void; // 0 to 100
  /** Optional progressive upload hook. Errors are isolated from recording. */
  public onChunk?: RecordingChunkHandler;
  /** Optional server-live audio hook. Chunks are standalone PCM WAV files. */
  public onPcmChunk?: PcmChunkHandler;
  /** Browser/PWA lifecycle signal. It never claims native background recording support. */
  public onLifecycleChange?: (event: RecordingLifecycleEvent) => void;
  private chunkIndex = 0;

  private setState(newState: RecordingState) {
    this.state = newState;
    this.onStateChange?.(newState);
  }

  private handleVisibilityChange = () => {
    if (this.state !== 'RECORDING') return;
    if (document.visibilityState === 'hidden') {
      this.onLifecycleChange?.({
        type: 'background',
        message: 'Aplikasi berada di latar belakang. Biarkan layar tetap aktif agar mikrofon web tidak dihentikan perangkat.',
      });
      return;
    }

    void this.audioContext?.resume().catch(() => {});
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      try {
        this.mediaRecorder.resume();
      } catch (err) {
        console.warn('Failed to resume MediaRecorder on foreground:', err);
      }
    }
    void this.acquireWakeLock();
    const trackIsLive = this.isSimulated || this.audioStream?.getAudioTracks().some((track) => track.readyState === 'live') === true;
    this.onLifecycleChange?.(trackIsLive
      ? { type: 'foreground_recovered', message: 'Aplikasi aktif kembali dan mikrofon masih tersambung.' }
      : { type: 'microphone_interrupted', message: 'Mikrofon berhenti saat aplikasi di latar belakang. Akhiri sesi dan mulai rekaman baru.' });
  };

  private handlePageExit = () => {
    if (this.state !== 'RECORDING') return;
    this.onLifecycleChange?.({
      type: 'page_exit',
      message: 'Halaman akan ditutup saat rekaman masih berjalan. Audio yang belum terkirim dapat tetap tersimpan di perangkat.',
    });
  };

  private handleTrackEnded = () => {
    if (this.state !== 'RECORDING') return;
    this.onLifecycleChange?.({
      type: 'microphone_interrupted',
      message: 'Aliran mikrofon terputus. Akhiri sesi lalu periksa izin mikrofon sebelum merekam kembali.',
    });
  };

  private attachLifecycleListeners() {
    if (this.lifecycleListenersAttached || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageExit);
    window.addEventListener('beforeunload', this.handlePageExit);
    this.audioStream?.getAudioTracks().forEach((track) => track.addEventListener('ended', this.handleTrackEnded));
    this.lifecycleListenersAttached = true;
  }

  private detachLifecycleListeners() {
    if (!this.lifecycleListenersAttached || typeof document === 'undefined') return;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageExit);
    window.removeEventListener('beforeunload', this.handlePageExit);
    this.audioStream?.getAudioTracks().forEach((track) => track.removeEventListener('ended', this.handleTrackEnded));
    this.lifecycleListenersAttached = false;
  }

  private async acquireWakeLock() {
    if (this.state !== 'RECORDING' || document.visibilityState !== 'visible') return;
    const request = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock?.request;
    if (!request) {
      this.onLifecycleChange?.({ type: 'wake_lock_unavailable' });
      return;
    }
    if (this.wakeLock && !this.wakeLock.released) return;
    try {
      this.wakeLock = await request.call((navigator as any).wakeLock, 'screen');
      this.wakeLock?.addEventListener?.('release', () => { this.wakeLock = null; });
      this.onLifecycleChange?.({ type: 'wake_lock_active' });
    } catch {
      this.wakeLock = null;
      this.onLifecycleChange?.({ type: 'wake_lock_unavailable' });
    }
  }

  private releaseWakeLock() {
    const lock = this.wakeLock;
    this.wakeLock = null;
    if (lock && !lock.released) void lock.release().catch(() => {});
  }

  async checkOrRequestPermission(): Promise<boolean> {
    this.errorMessage = null;
    try {
      this.setState('REQUESTING_PERMISSION');

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Browser atau lingkungan ini belum mendukung perekaman mikrofon navigator.mediaDevices.getUserMedia');
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
            sampleRate: 44100,
          },
        });
      } catch (constraintErr) {
        // Fallback to basic audio constraint if enhanced constraints are unsupported
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      this.audioStream = stream;
      this.isSimulated = false;
      this.setState('READY');
      return true;
    } catch (err: any) {
      console.warn('Microphone permission or device issue:', err);
      const isNotAllowed = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      const isNotFound = err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError';

      if (isNotAllowed) {
        this.errorMessage = 'Izin mikrofon browser belum aktif. Silakan klik ikon gembok/izin di bilah browser untuk mengaktifkan mikrofon, atau gunakan Mode Latihan Mandiri.';
      } else if (isNotFound) {
        this.errorMessage = 'Perangkat mikrofon fisik tidak ditemukan. Silakan sambungkan headset/mikrofon atau gunakan Mode Latihan Mandiri.';
      } else {
        this.errorMessage = err?.message || 'Gagal mengakses mikrofon browser.';
      }

      this.setState('ERROR');
      return false;
    }
  }

  async startRecording(forceSimulation: boolean = false): Promise<boolean> {
    this.errorMessage = null;

    if (forceSimulation) {
      return this.startSimulatedRecording();
    }

    // Check if current stream is alive
    const isStreamLive = !!(
      this.audioStream &&
      this.audioStream.active &&
      this.audioStream.getAudioTracks().some((t) => t.readyState === 'live')
    );

    if (!isStreamLive) {
      const ok = await this.checkOrRequestPermission();
      if (!ok) {
        // DO NOT silently switch to fake simulation!
        // Return false so user gets the permission prompt with action buttons.
        return false;
      }
    }

    this.audioChunks = [];
    this.volumeSum = 0;
    this.volumeCount = 0;
    this.peakVolumeRecorded = 0;
    this.qualityFrameCount = 0;
    this.silentFrameCount = 0;
    this.clippedFrameCount = 0;
    this.rmsSum = 0;
    this.chunkIndex = 0;
    this.pcmSamples = [];
    this.pcmEmittedSamples = 0;
    this.pcmChunkIndex = 0;

    try {
      let mimeType = '';
      if (typeof MediaRecorder !== 'undefined') {
        const candidateTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus',
          'audio/ogg',
          'audio/wav',
        ];
        for (const t of candidateTypes) {
          if (MediaRecorder.isTypeSupported(t)) {
            mimeType = t;
            break;
          }
        }
      }

      this.mediaRecorder = mimeType
        ? new MediaRecorder(this.audioStream!, { mimeType })
        : new MediaRecorder(this.audioStream!);

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.audioChunks.push(event.data);
          const index = this.chunkIndex++;
          const startMs = Math.max(0, Date.now() - this.startTime - 2000);
          const endMs = Math.max(startMs, Date.now() - this.startTime);
          void Promise.resolve(this.onChunk?.(event.data, index, { startMs, endMs, audioQuality: this.getAudioQuality() })).catch(() => {
            // Progressive upload is best-effort; never interrupt microphone recording.
          });
        }
      };

      this.startTime = Date.now();
      this.isSimulated = false;
      this.mediaRecorder.start(2000); // 2s chunks for optional progressive upload
      this.setState('RECORDING');
      this.attachLifecycleListeners();
      void this.acquireWakeLock();

      // Start these observers only after the state is RECORDING. The previous
      // order caused the first volume callback to see READY and terminate,
      // leaving peakVolume at zero for otherwise valid recordings.
      this.setupVolumeMonitor(this.audioStream!);
      return true;
    } catch (err: any) {
      console.error('Failed to start real MediaRecorder:', err);
      this.errorMessage = err?.message || 'Gagal memulai perekaman mikrofon.';
      this.setState('ERROR');
      return false;
    }
  }

  private startSimulatedRecording(): boolean {
    this.isSimulated = true;
    this.startTime = Date.now();
    this.volumeSum = 0;
    this.volumeCount = 0;
    this.peakVolumeRecorded = 50;
    this.setState('RECORDING');
    this.attachLifecycleListeners();
    void this.acquireWakeLock();

    // Simulate sound wave volume changes
    if (this.simIntervalId) clearInterval(this.simIntervalId);
    this.simIntervalId = setInterval(() => {
      if (this.state === 'RECORDING') {
        const fakeVol = Math.floor(35 + Math.random() * 45);
        this.volumeSum += fakeVol;
        this.volumeCount++;
        this.peakVolumeRecorded = Math.max(this.peakVolumeRecorded, fakeVol);
        this.onVolumeChange?.(fakeVol);
      }
    }, 150);

    return true;
  }

  private setupVolumeMonitor(stream: MediaStream) {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      this.audioContext = new AudioCtx();
      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume().catch(() => {});
      }

      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);

      // Capture short, standalone PCM WAV windows for server-live ASR. This
      // avoids sending MediaRecorder's continuation WebM fragments, which may
      // not be independently decodable by the ASR provider.
      this.pcmSampleRate = this.audioContext.sampleRate;
      this.pcmChunkSamples = Math.round(this.pcmSampleRate * 2);
      if (this.onPcmChunk) {
        const processor = this.audioContext.createScriptProcessor(4096, 1, 1);
        const muteGain = this.audioContext.createGain();
        muteGain.gain.value = 0;
        source.connect(processor);
        processor.connect(muteGain);
        muteGain.connect(this.audioContext.destination);
        processor.onaudioprocess = (event) => {
          if (this.state !== 'RECORDING') return;
          const input = event.inputBuffer.getChannelData(0);
          for (let index = 0; index < input.length; index += 1) this.pcmSamples.push(input[index]);
          this.emitPcmChunks(false);
        };
        this.pcmProcessor = processor;
        this.pcmMuteGain = muteGain;
      }

      const timeData = new Uint8Array(this.analyser.fftSize);

      const checkVolume = () => {
        if (this.state === 'RECORDING' && this.analyser) {
          this.analyser.getByteTimeDomainData(timeData);
          let sumSquares = 0;
          let framePeak = 0;
          for (let i = 0; i < timeData.length; i += 1) {
            const sample = (timeData[i] - 128) / 128;
            sumSquares += sample * sample;
            framePeak = Math.max(framePeak, Math.abs(sample));
          }
          const rms = Math.sqrt(sumSquares / Math.max(1, timeData.length));
          this.qualityFrameCount += 1;
          this.rmsSum += rms;
          if (rms < 0.025) this.silentFrameCount += 1;
          if (framePeak >= 0.98) this.clippedFrameCount += 1;
          // Use time-domain amplitude for the meter. Averaging frequency-bin
          // bytes made normal speech look silent because most bins are quiet.
          const amplitudeToLevel = (amplitude: number) => {
            const db = 20 * Math.log10(Math.max(0.001, amplitude));
            return Math.max(0, Math.min(100, Math.round(((db + 60) / 60) * 100)));
          };
          const normalized = amplitudeToLevel(rms);
          const peakNormalized = amplitudeToLevel(framePeak);

          this.volumeSum += normalized;
          this.volumeCount++;
          this.peakVolumeRecorded = Math.max(this.peakVolumeRecorded, peakNormalized);

          this.onVolumeChange?.(normalized);
          this.animFrameId = requestAnimationFrame(checkVolume);
        }
      };
      checkVolume();
    } catch (e) {
      console.warn('Volume meter could not be initialized:', e);
    }
  }

  private encodePcmWav(samples: number[], sampleRate: number): Blob {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeString = (offset: number, value: string) => {
      for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
    };
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    for (let index = 0; index < samples.length; index += 1) {
      const sample = Math.max(-1, Math.min(1, samples[index]));
      view.setInt16(44 + index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  private emitPcmChunks(force: boolean) {
    const minimumFinalSamples = Math.round(this.pcmSampleRate * 0.75);
    while (this.pcmSamples.length >= this.pcmChunkSamples || (force && this.pcmSamples.length >= minimumFinalSamples)) {
      const count = this.pcmSamples.length >= this.pcmChunkSamples ? this.pcmChunkSamples : this.pcmSamples.length;
      const samples = this.pcmSamples.splice(0, count);
      const startMs = Math.round((this.pcmEmittedSamples / this.pcmSampleRate) * 1000);
      this.pcmEmittedSamples += samples.length;
      const endMs = Math.round((this.pcmEmittedSamples / this.pcmSampleRate) * 1000);
      const chunkIndex = this.pcmChunkIndex++;
      const chunk = this.encodePcmWav(samples, this.pcmSampleRate);
      void Promise.resolve(this.onPcmChunk?.(chunk, chunkIndex, { startMs, endMs, audioQuality: this.getAudioQuality() })).catch(() => {});
    }
  }

  private disposePcmCapture() {
    if (this.pcmProcessor) {
      this.pcmProcessor.onaudioprocess = null;
      try { this.pcmProcessor.disconnect(); } catch (e) {}
      this.pcmProcessor = null;
    }
    if (this.pcmMuteGain) {
      try { this.pcmMuteGain.disconnect(); } catch (e) {}
      this.pcmMuteGain = null;
    }
    this.pcmSamples = [];
  }

  private getAudioQuality(): AudioQualityDiagnostics {
    const frames = Math.max(1, this.qualityFrameCount);
    return {
      signalLevel: Number(Math.min(1, this.rmsSum / frames).toFixed(4)),
      silenceRatio: Number((this.silentFrameCount / frames).toFixed(4)),
      clippingRatio: Number((this.clippedFrameCount / frames).toFixed(4)),
      sampleCount: this.qualityFrameCount,
    };
  }

  // Generates an audible simulated audio wave if mic is absent
  private createAudibleFallbackBlob(durationSeconds: number): Blob {
    const sampleRate = 22050;
    const numChannels = 1;
    const numSamples = sampleRate * durationSeconds;
    const bytesPerSample = 2;
    const blockAlign = numChannels * bytesPerSample;
    const byteRate = sampleRate * blockAlign;
    const dataSize = numSamples * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeString = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, dataSize, true);

    // Warm harmonic tones simulating vocal recitation cadence
    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      // Cadence modulation
      const envelope = 0.5 + 0.4 * Math.sin(2 * Math.PI * 0.8 * t);
      const fundamental = Math.sin(2 * Math.PI * 220 * t);
      const harmonic = 0.4 * Math.sin(2 * Math.PI * 440 * t);
      const sample = (fundamental + harmonic) * envelope * 4500;
      view.setInt16(offset, Math.floor(Math.max(-32000, Math.min(32000, sample))), true);
      offset += 2;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  stopRecording(): Promise<RecordingResult> {
    return new Promise((resolve, reject) => {
      if (this.state !== 'RECORDING') {
        return reject(new Error('Recorder is not recording'));
      }

      if (this.simIntervalId) clearInterval(this.simIntervalId);
      if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
      this.detachLifecycleListeners();
      this.releaseWakeLock();

      const durationSeconds = Math.max(1, Math.round((Date.now() - this.startTime) / 1000));
      // An unavailable analyser must not be interpreted as a silent recording.
      const peakVol = this.qualityFrameCount > 0 ? this.peakVolumeRecorded : undefined;
      const avgVol = this.volumeCount > 0 ? Math.round(this.volumeSum / this.volumeCount) : undefined;

      if (this.isSimulated || !this.mediaRecorder) {
        const blob = this.createAudibleFallbackBlob(durationSeconds);
        const blobUrl = URL.createObjectURL(blob);
        this.setState('RECORDED');
        return resolve({
          blob,
          blobUrl,
          durationSeconds,
          peakVolume: peakVol,
          avgVolume: avgVol,
          isSimulated: true,
          audioQuality: this.getAudioQuality(),
        });
      }

      // Emit the final partial standalone WAV window before MediaRecorder
      // changes state and stops the audio graph.
      this.emitPcmChunks(true);

      // Flush buffered recorder frames before stopping
      if (this.mediaRecorder.state === 'recording') {
        try {
          this.mediaRecorder.requestData();
        } catch (e) {}
      }

      this.mediaRecorder.onstop = () => {
        this.disposePcmCapture();
        if (this.audioContext && this.audioContext.state !== 'closed') {
          this.audioContext.close().catch(() => {});
        }

        const mime = this.mediaRecorder?.mimeType || 'audio/webm';
        let blob = new Blob(this.audioChunks, { type: mime });

        let wasEmptyBlob = false;
        // If recorded chunks were empty for any reason, use audible fallback
        if (blob.size === 0) {
          blob = this.createAudibleFallbackBlob(durationSeconds);
          wasEmptyBlob = true;
        }

        const blobUrl = URL.createObjectURL(blob);
        this.setState('RECORDED');
        resolve({
          blob,
          blobUrl,
          durationSeconds,
          peakVolume: peakVol,
          avgVolume: avgVol,
          isSimulated: this.isSimulated || wasEmptyBlob,
          audioQuality: this.getAudioQuality(),
        });
      };

      try {
        this.mediaRecorder.stop();
      } catch (e) {
        const blob = this.createAudibleFallbackBlob(durationSeconds);
        const blobUrl = URL.createObjectURL(blob);
        this.setState('RECORDED');
        resolve({
          blob,
          blobUrl,
          durationSeconds,
          peakVolume: peakVol,
          avgVolume: avgVol,
          isSimulated: true,
          audioQuality: this.getAudioQuality(),
        });
      }
    });
  }

  cancelRecording(): void {
    if (this.simIntervalId) clearInterval(this.simIntervalId);
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    this.detachLifecycleListeners();
    this.releaseWakeLock();
    this.disposePcmCapture();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
    }
    if (this.mediaRecorder && this.state === 'RECORDING') {
      try {
        this.mediaRecorder.stop();
      } catch (e) {}
    }
    this.audioChunks = [];
    this.onPcmChunk = undefined;
    this.setState('READY');
  }

  cleanup(): void {
    this.cancelRecording();
    if (this.audioStream) {
      this.audioStream.getTracks().forEach((track) => track.stop());
      this.audioStream = null;
    }
    this.setState('IDLE');
  }
}
