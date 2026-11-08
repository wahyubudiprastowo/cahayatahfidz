import assert from 'node:assert/strict';
import { isUuid } from '../src/services/requestValidation';

assert.equal(isUuid('00000000-0000-4000-8000-000000000000'), true);
assert.equal(isUuid('e2e-readonly-invalid-child'), false);
assert.equal(isUuid('00000000-0000-0000-0000-000000000000'), false);
assert.equal(isUuid('00000000-0000-9000-8000-000000000000'), false);
assert.equal(isUuid(null), false);

console.log('UUID request validation rejects malformed database identifiers before SQL.');
