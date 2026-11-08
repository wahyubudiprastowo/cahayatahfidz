import assert from 'node:assert/strict';
import { findIqraVoice } from '../src/services/iqraVoice';

const voices = [
  { name: 'Arabic (Female)', lang: 'ar-SA' },
  { name: 'Arabic Male', lang: 'ar-SA' },
  { name: 'English Female', lang: 'en-US' },
  { name: 'Arabic', lang: 'ar-SA' },
];

assert.equal(findIqraVoice(voices, 'female')?.name, 'Arabic (Female)');
assert.equal(findIqraVoice(voices, 'male')?.name, 'Arabic Male');
assert.equal(findIqraVoice(voices, 'device')?.name, 'Arabic (Female)');
assert.equal(findIqraVoice([voices[1]], 'female'), null, 'A female choice must never fall back to a male voice.');
assert.equal(findIqraVoice([voices[0]], 'male'), null, 'The word female must not match male.');
assert.equal(findIqraVoice([voices[2]], 'female'), null, 'Non-Arabic voices must not be selected.');
console.log('Iqra voice routing passed.');
