import assert from 'node:assert/strict';
import { countRecitationCoachWords, getRecitationCoachEventLabel, getRecitationCoachGuidance, getRecitationCoachModeLabel, summarizeRecitationCoachAyahs } from '../src/services/recitationCoachGuidance';

const counts = countRecitationCoachWords([
  { status: 'matched' },
  { status: 'matched' },
  { status: 'missing' },
  { status: 'substitution' },
  { status: 'repeated' },
  { status: 'extra' },
]);
assert.deepEqual(counts, { matched: 2, missing: 1, extra: 1, repeated: 1, substitution: 1 });

const ayahs = summarizeRecitationCoachAyahs([
  { ayah: 2, status: 'matched' },
  { ayah: 2, status: 'matched' },
  { ayah: 2, status: 'missing' },
  { ayah: 4, status: 'matched' },
]);
assert.deepEqual(ayahs.map(({ ayah, label, matched, missing }) => ({ ayah, label, matched, missing })), [
  { ayah: 2, label: 'perlu_diulang', matched: 2, missing: 1 },
  { ayah: 4, label: 'selaras', matched: 1, missing: 0 },
]);

const correct = getRecitationCoachGuidance({ eventType: 'in_order', positionCommitted: true, matchedAyah: 3, matchedWordIndex: 2, matchedCount: 5 });
assert.equal(correct.tone, 'emerald');
assert.match(correct.nextStep, /tempo/);

const skipped = getRecitationCoachGuidance({ eventType: 'skip_ayah', positionCommitted: true, matchedAyah: 5, skippedAyahCount: 1 });
assert.equal(skipped.tone, 'amber');
assert.match(skipped.headline, /terlewat/);

const uncertain = getRecitationCoachGuidance({ eventType: 'low_confidence', positionCommitted: false });
assert.equal(uncertain.tone, 'slate');
assert.match(uncertain.nextStep, /satu ayat/);
assert.equal(getRecitationCoachEventLabel('backward_reading'), 'urutan bacaan belum cocok');
assert.equal(getRecitationCoachModeLabel('search'), 'mencari posisi bacaan');
assert.equal(getRecitationCoachModeLabel('detection'), 'menemukan ayat');
assert.equal(getRecitationCoachModeLabel('correction'), 'mengulang bagian');

console.log('Recitation Coach guidance verification passed.');
