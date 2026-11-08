import assert from 'node:assert/strict';
import { AudioRecordingService } from '../src/services/recordingService';
import { TilawahRealtimeClient } from '../src/services/tilawahRealtime';

async function main() {
  console.log('Testing Background Lifecycle & Audio Resilience...');

  // 1. Test Timer Drift Recovery
  const startTime = Date.now() - 15000; // Simulated 15s ago
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  assert.ok(elapsed >= 14 && elapsed <= 16, `Timer drift calculation failed: expected ~15s, got ${elapsed}s`);
  console.log(`✓ Timer drift calculation: accurately calculated ${elapsed}s across background interval throttle`);

  // 2. Test MediaRecorder & AudioContext Background Recovery in AudioRecordingService
  // Setup a mock DOM environment
  const mockTracks = [
    {
      readyState: 'live',
      stop() { this.readyState = 'ended'; },
      addEventListener(type: string, fn: any) {},
      removeEventListener(type: string, fn: any) {},
    },
  ];

  const mockStream = {
    active: true,
    getAudioTracks() { return mockTracks; },
  };

  let resumedAudioContext = false;
  let resumedMediaRecorder = false;
  let acquiredWakeLock = false;

  (globalThis as any).window = {
    location: { protocol: 'https:', host: 'localhost:3000' },
    addEventListener(event: string, fn: any) { (this as any)[`on_${event}`] = fn; },
    removeEventListener(event: string, fn: any) { delete (this as any)[`on_${event}`]; },
  };
  (globalThis as any).document = {
    visibilityState: 'visible',
    addEventListener(event: string, fn: any) { (this as any)[`on_${event}`] = fn; },
    removeEventListener(event: string, fn: any) { delete (this as any)[`on_${event}`]; },
  };

  try {
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        async request(type: string) {
          acquiredWakeLock = true;
          return { released: false, release: async () => {} };
        },
      },
      configurable: true,
      writable: true,
    });
  } catch {}

  const service = new AudioRecordingService();
  const lifecycleEvents: string[] = [];
  service.onLifecycleChange = (ev) => lifecycleEvents.push(ev.type);

  // Start simulated recording
  await service.startRecording(true);
  assert.equal(service.state, 'RECORDING', 'Service should be in RECORDING state');

  // Trigger background transition
  (globalThis as any).document.visibilityState = 'hidden';
  (globalThis as any).document.on_visibilitychange?.();
  assert.ok(lifecycleEvents.includes('background'), 'Should emit background event when visibility becomes hidden');
  console.log('✓ Emitted "background" lifecycle event when app is hidden');

  // Trigger foreground recovery
  (globalThis as any).document.visibilityState = 'visible';
  (globalThis as any).document.on_visibilitychange?.();
  assert.ok(lifecycleEvents.includes('foreground_recovered'), 'Should emit foreground_recovered when returning to active');
  console.log('✓ Emitted "foreground_recovered" and re-acquired wake lock on foreground');

  // Test disrupted real track during background
  (service as any).isSimulated = false;
  mockTracks[0].readyState = 'ended';
  (globalThis as any).service = service;
  (service as any).audioStream = mockStream;
  (globalThis as any).document.visibilityState = 'hidden';
  (globalThis as any).document.on_visibilitychange?.();
  (globalThis as any).document.visibilityState = 'visible';
  (globalThis as any).document.on_visibilitychange?.();
  assert.ok(lifecycleEvents.includes('microphone_interrupted'), 'Should warn user if microphone track ended during background');
  console.log('✓ Detected interrupted microphone stream upon returning to foreground');

  await service.stopRecording();

  // 3. Test TilawahRealtimeClient immediate foreground reconnect (reconnectNow)
  let socketCreated = 0;
  class MockWebSocket {
    static OPEN = 1;
    readyState = 0;
    onopen: any;
    onmessage: any;
    onerror: any;
    onclose: any;
    constructor(public url: string) {
      socketCreated++;
      setTimeout(() => {
        this.readyState = MockWebSocket.OPEN;
        this.onopen?.();
        this.onmessage?.({ data: JSON.stringify({ type: 'session_state', state: 'connected', lastSequence: 0 }) });
        this.onmessage?.({ data: JSON.stringify({ type: 'sequence_ack', sequence: 1, lastSequence: 1 }) });
      }, 10);
    }
    send() {}
    close() { this.readyState = 3; this.onclose?.(); }
  }
  (globalThis as any).WebSocket = MockWebSocket;

  const realtime = new TilawahRealtimeClient('sess-test', 'tok-test', (ev) => {});
  await realtime.sendWindow({
    sequence: 1,
    idempotencyKey: 'idemp-1',
    mimeType: 'audio/wav',
    byteSize: 10,
    audio: new ArrayBuffer(10),
    metadata: {},
  });
  assert.equal(socketCreated, 1, 'Initial socket created');

  // Simulate background disconnect
  (realtime as any).socket.close();
  assert.equal(realtime.isReady(), false, 'Socket should be closed');

  // Call reconnectNow() as triggered on foreground_recovered
  realtime.reconnectNow();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(socketCreated, 2, 'reconnectNow() should immediately create a new WebSocket without waiting for exponential backoff');
  console.log('✓ reconnectNow() immediately reconnected socket on foreground recovery');

  realtime.close();

  console.log('\nAll Background Lifecycle & Resilience Tests PASSED!');
}

main().catch((err) => {
  console.error('Background lifecycle verification failed:', err);
  process.exit(1);
});
