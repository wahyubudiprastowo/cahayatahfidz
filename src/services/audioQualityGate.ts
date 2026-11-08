/** Detect clear silence in the standalone 16-bit PCM WAV windows produced by
 * the recorder. This gate is intentionally narrow: quiet real speech must
 * still reach ASR, and unsupported formats are left to the provider. */
export function isNearSilentPcmWav(audio: Uint8Array): boolean {
  if (audio.byteLength < 44) return false;
  const bytes = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  const tag = (offset: number) => String.fromCharCode(audio[offset], audio[offset + 1], audio[offset + 2], audio[offset + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return false;
  let pcm16 = false;
  let dataOffset = -1;
  let dataBytes = 0;
  for (let offset = 12; offset + 8 <= audio.byteLength;) {
    const size = bytes.getUint32(offset + 4, true);
    const start = offset + 8;
    if (size > audio.byteLength - start) return false;
    if (tag(offset) === 'fmt ' && size >= 16) {
      pcm16 = bytes.getUint16(start, true) === 1 && bytes.getUint16(start + 14, true) === 16;
    }
    if (tag(offset) === 'data') {
      dataOffset = start;
      dataBytes = size;
      break;
    }
    offset = start + size + (size & 1);
  }
  if (!pcm16 || dataOffset < 0 || dataBytes < 2 || (dataBytes & 1)) return false;
  const samples = dataBytes / 2;
  let sumSquares = 0;
  let peak = 0;
  for (let offset = dataOffset; offset < dataOffset + dataBytes; offset += 2) {
    const normalized = Math.abs(bytes.getInt16(offset, true)) / 32768;
    peak = Math.max(peak, normalized);
    sumSquares += normalized * normalized;
  }
  return peak < 0.01 && Math.sqrt(sumSquares / samples) < 0.0015;
}
