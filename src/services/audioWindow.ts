export type WordTimestamp = { word: string; start: number; end: number };

type ParsedPcmWav = {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  data: Uint8Array;
};

export type MergedPcmWav = {
  audio: Uint8Array;
  sampleRate: number;
  durationMs: number;
};

const readFourCc = (view: DataView, offset: number) => String.fromCharCode(
  view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3),
);

function parsePcmWav(input: Uint8Array): ParsedPcmWav | null {
  if (input.byteLength < 44) return null;
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (readFourCc(view, 0) !== 'RIFF' || readFourCc(view, 8) !== 'WAVE') return null;

  let offset = 12;
  let sampleRate = 0;
  let channels = 0;
  let bitsPerSample = 0;
  let audioFormat = 0;
  let data: Uint8Array | null = null;
  while (offset + 8 <= input.byteLength) {
    const chunkId = readFourCc(view, offset);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkSize;
    if (chunkEnd > input.byteLength) return null;
    if (chunkId === 'fmt ' && chunkSize >= 16) {
      audioFormat = view.getUint16(chunkStart, true);
      channels = view.getUint16(chunkStart + 2, true);
      sampleRate = view.getUint32(chunkStart + 4, true);
      bitsPerSample = view.getUint16(chunkStart + 14, true);
    } else if (chunkId === 'data') {
      data = input.slice(chunkStart, chunkEnd);
    }
    offset = chunkEnd + (chunkSize % 2);
  }

  if (audioFormat !== 1 || channels < 1 || !sampleRate || bitsPerSample !== 16 || !data?.byteLength) return null;
  return { sampleRate, channels, bitsPerSample, data };
}

function writeFourCc(view: DataView, offset: number, value: string) {
  for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
}

function encodePcmWav(data: Uint8Array, sampleRate: number, channels: number, bitsPerSample: number): Uint8Array {
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = channels * bytesPerSample;
  const output = new Uint8Array(44 + data.byteLength);
  const view = new DataView(output.buffer);
  writeFourCc(view, 0, 'RIFF');
  view.setUint32(4, 36 + data.byteLength, true);
  writeFourCc(view, 8, 'WAVE');
  writeFourCc(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeFourCc(view, 36, 'data');
  view.setUint32(40, data.byteLength, true);
  output.set(data, 44);
  return output;
}

/** Merge standalone PCM WAV chunks into one valid, bounded context window. */
export function mergePcmWav(chunks: Uint8Array[], maxDurationMs = 8000): MergedPcmWav | null {
  if (!chunks.length) return null;
  const parsed = chunks.map(parsePcmWav);
  if (parsed.some((item) => !item)) return null;
  const first = parsed[0]!;
  if (parsed.some((item) => item!.sampleRate !== first.sampleRate || item!.channels !== first.channels || item!.bitsPerSample !== first.bitsPerSample)) return null;
  const bytesPerSecond = first.sampleRate * first.channels * (first.bitsPerSample / 8);
  const blockAlign = first.channels * (first.bitsPerSample / 8);
  const totalBytes = parsed.reduce((total, item) => total + item!.data.byteLength, 0);
  const maxBytes = Math.max(blockAlign, Math.floor((Math.max(1, maxDurationMs) / 1000) * bytesPerSecond / blockAlign) * blockAlign);
  const outputBytes = Math.min(totalBytes, maxBytes);
  const data = new Uint8Array(outputBytes);
  const keepStart = totalBytes - outputBytes;
  let sourceOffset = 0;
  let destinationOffset = 0;
  for (const item of parsed) {
    const itemStart = sourceOffset;
    const itemEnd = sourceOffset + item!.data.byteLength;
    const copyStart = Math.max(keepStart, itemStart);
    const copyEnd = Math.min(totalBytes, itemEnd);
    if (copyEnd > copyStart) {
      const sourceStart = copyStart - itemStart;
      const copyLength = copyEnd - copyStart;
      data.set(item!.data.slice(sourceStart, sourceStart + copyLength), destinationOffset);
      destinationOffset += copyLength;
    }
    sourceOffset += item!.data.byteLength;
  }
  return {
    audio: encodePcmWav(data, first.sampleRate, first.channels, first.bitsPerSample),
    sampleRate: first.sampleRate,
    durationMs: Math.round((data.byteLength / bytesPerSecond) * 1000),
  };
}

/** Convert ASR timestamps to absolute session time and keep only new words. */
export function selectIncrementalWords(
  words: WordTimestamp[],
  windowStartMs: number,
  lastProcessedAudioMs: number,
  fallbackTranscript: string | null,
) {
  if (!words.length) {
    return { hasTimestamps: false, transcript: fallbackTranscript || '', wordTimestamps: [] as WordTimestamp[] };
  }
  const absoluteWords = words
    .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && item.start >= 0 && item.end >= 0)
    .map((item) => ({
      word: item.word,
      start: Number((Math.min(item.start, item.end) + windowStartMs / 1000).toFixed(3)),
      end: Number((Math.max(item.start, item.end) + windowStartMs / 1000).toFixed(3)),
    }));
  const incremental = absoluteWords.filter((item) => item.end * 1000 > lastProcessedAudioMs + 1);
  return { hasTimestamps: true, transcript: incremental.map((item) => item.word).join(' '), wordTimestamps: incremental };
}
