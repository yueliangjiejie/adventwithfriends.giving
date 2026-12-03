import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const fixture = mkdtempSync(join(tmpdir(), 'advent-release-'));
const script = resolve('scripts/check-deploy.mjs');
const run = () => spawnSync(process.execPath, [script], { cwd: fixture, encoding: 'utf8' });
try {
  mkdirSync(join(fixture, 'public'));
  writeFileSync(join(fixture, 'wrangler.toml'), 'database_id="11111111-1111-1111-1111-111111111111"');
  assert.equal(run().status, 0, 'configured clean release must pass');
  writeFileSync(join(fixture, 'public/_seed.html'), 'temporary owner bootstrap fixture');
  const unsafe = run();
  assert.equal(unsafe.status, 1);
  assert.match(unsafe.stderr, /Refusing to deploy public\/_seed\.html/);
  rmSync(join(fixture, 'public/_seed.html'));
  writeFileSync(join(fixture, 'wrangler.toml'), 'database_id="00000000-0000-0000-0000-000000000000"');
  assert.equal(run().status, 1, 'placeholder database must still be blocked');
  console.log('PASS: clean release accepted; owner bootstrap and placeholder D1 blocked.');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
