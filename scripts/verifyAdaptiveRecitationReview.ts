import assert from 'node:assert/strict';
import { buildAdaptiveRecitationReview } from '../src/services/adaptiveRecitationReview';

const now = new Date('2026-10-30T00:00:00.000Z');
const plan = buildAdaptiveRecitationReview([
  { ayah: 3, missing: 2, extra: 1, repeated: 0, substitution: 1, alerts: ['skip_ayah'], lastConfidence: 0.8 },
  { ayah: 4, missing: 0, extra: 0, repeated: 0, substitution: 0, alerts: [], lastConfidence: 0.2 },
  { ayah: 5, missing: 0, extra: 0, repeated: 0, substitution: 0, alerts: [], lastConfidence: 0.95 },
], now);

assert.equal(plan[0].ayah, 3);
assert.equal(plan[0].priority, 'critical');
assert.equal(plan[0].intervalDays, 1);
assert.equal(plan[0].source, 'session_observation');
assert.equal(plan[1].ayah, 4);
assert.equal(plan[1].priority, 'normal');
assert.match(plan[1].reason, /bukan kesalahan yang dipastikan/);
assert.equal(plan[2].priority, 'maintenance');
assert.equal(plan[2].intervalDays, 7);
console.log('Adaptive recitation review verification passed.');

