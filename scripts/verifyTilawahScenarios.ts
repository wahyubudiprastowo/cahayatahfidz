import assert from 'node:assert/strict';
import { alignTilawah, type CanonicalWord } from '../src/services/tilawahAlignment';
import { scopeTilawahWords } from '../src/services/tilawahWordScope';

const words: CanonicalWord[] = [
  { text: 'بسم', ayah: 1, globalIndex: 100, page: 1 },
  { text: 'الله', ayah: 1, globalIndex: 101, page: 1 },
  { text: 'الرحمن', ayah: 1, globalIndex: 102, page: 1 },
  { text: 'الحمد', ayah: 2, globalIndex: 103, page: 1 },
  { text: 'لله', ayah: 2, globalIndex: 104, page: 1 },
  { text: 'رب', ayah: 2, globalIndex: 105, page: 1 },
  { text: 'العالمين', ayah: 3, globalIndex: 106, page: 1 },
  { text: 'الرحيم', ayah: 3, globalIndex: 107, page: 1 },
];

function statuses(transcript: string, previous: number | null = null, expectedAyah = 1, options = {}) {
  return alignTilawah(words, transcript, previous, expectedAyah, options).wordDiagnostics.map((item) => item.status);
}

const correct = alignTilawah(words, 'بسم الله الرحمن', null, 1);
assert.equal(correct.eventType, 'in_order');
assert.deepEqual(statuses('بسم الله الرحمن'), ['matched', 'matched', 'matched']);

assert.ok(statuses('بسم الرحمن').includes('missing'), 'one omitted word must be visible');
assert.ok(statuses('بسم النور الرحمن').includes('substitution'), 'one wrong word must be visible');
assert.ok(statuses('بسم الله الله الرحمن').includes('repeated'), 'repeated word must be distinguished from extra noise');

const skipped = alignTilawah(words, 'العالمين الرحيم', 101, 1, { consecutiveLowConfidence: 3 });
assert.equal(skipped.mode, 'search');
assert.equal(skipped.eventType, 'skip_ayah');
assert.deepEqual(skipped.skippedAyahs, [2]);

const backward = alignTilawah(words, 'الله', 102, 1, { backwardMargin: 15 });
assert.equal(backward.eventType, 'backward_reading');

const longPause = alignTilawah(words, 'بسم', null, 1);
assert.equal(longPause.scoringStatus, 'not_scored');
assert.equal(longPause.tajwidScore, null);
assert.equal(longPause.makhrajScore, null);

const tooShort = alignTilawah(words, '', null, 1);
assert.equal(tooShort.eventType, 'low_confidence');
assert.equal(tooShort.confidence, 0);

// Search/detection sessions deliberately retain the complete selected-surah
// scope. Tracking/test sessions may restrict themselves to one selected ayah.
assert.deepEqual(scopeTilawahWords(words, 1, 1).map((word) => word.ayah), [1, 1, 1]);
assert.deepEqual(scopeTilawahWords(words, 1, 3).map((word) => word.ayah), [1, 1, 1, 2, 2, 2, 3, 3]);

console.log('Tilawah scenario regression passed: correct, substitution, missing, repetition, skipped ayah, backward reading, long-pause-safe observation, and empty transcript.');
