import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { hashRecoveryPassword, verifyRecoveryPassword } from '../functions/_lib/password.js';

const password = 'Snowy café test password';
const salt = 'random-salt-fixture-only';
const legacy = pbkdf2Sync(password, salt, 120000, 32, 'sha256').toString('hex');
assert(await verifyRecoveryPassword(password, salt, legacy), 'old local passwords must remain readable');
assert.equal(await verifyRecoveryPassword('wrong password', salt, legacy), false);

// Simulate the production limit that local workerd does not enforce.
const subtle = crypto.subtle;
const original = subtle.deriveBits;
subtle.deriveBits = function (algorithm, ...args) {
  assert(algorithm.iterations <= 100000, 'production PBKDF2 iteration limit exceeded');
  return original.call(this, algorithm, ...args);
};
try {
  const stored = await hashRecoveryPassword(password, salt);
  assert.equal(stored, 'pbkdf2-sha256:100000:' + pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex'));
  assert(await verifyRecoveryPassword(password, salt, stored));
  assert.equal(await verifyRecoveryPassword('wrong password', salt, stored), false);
  assert.equal(await verifyRecoveryPassword(password, salt, 'broken-hash'), false);
  console.log('PASS: production iteration cap, Node-compatible hash, new recovery, wrong password and legacy local recovery.');
} finally {
  subtle.deriveBits = original;
}
