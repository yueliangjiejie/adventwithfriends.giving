import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const fixture = mkdtempSync(join(tmpdir(), 'advent-release-'));
const script = resolve('scripts/check-deploy.mjs');
const run = () => spawnSync(process.execPath, [script], { cwd: fixture, encoding: 'utf8' });
try {
  mkdirSync(join(fixture, 'public'));
  const config = readFileSync('wrangler.toml', 'utf8');
  const writeConfig = value => writeFileSync(join(fixture, 'wrangler.toml'), value);
  writeConfig(config.split('[env.preview.vars]')[0]);
  assert.equal(run().status, 1, 'preview must not inherit live storage');
  const ids = [...config.matchAll(/^database_id = "([^"]+)"/gm)].map(match => match[1]);
  assert.equal(ids.length, 2);
  writeConfig(config.replace(ids[1], ids[0]));
  assert.equal(run().status, 1, 'shared event database must be blocked even with a separate voice bucket');
  writeConfig(config.replace('advent-friends-voice-preview', 'advent-friends-voice'));
  assert.equal(run().status, 1, 'shared voice storage must be blocked');
  writeConfig(config.replace('WAFFO_SALES_ENABLED = "false"', 'WAFFO_SALES_ENABLED = "true"'));
  assert.equal(run().status, 1, 'preview checkout must stay closed');
  writeConfig(config);
  assert.equal(run().status, 0, 'configured clean release must pass');
  writeFileSync(join(fixture, 'public/_seed.html'), 'temporary owner bootstrap fixture');
  const unsafe = run();
  assert.equal(unsafe.status, 1);
  assert.match(unsafe.stderr, /Refusing to deploy public\/_seed\.html/);
  rmSync(join(fixture, 'public/_seed.html'));
  writeFileSync(join(fixture, 'wrangler.toml'), 'database_id="00000000-0000-0000-0000-000000000000"');
  assert.equal(run().status, 1, 'placeholder database must still be blocked');
  console.log('PASS: isolated release accepted; shared DB/VOICE, preview sales, owner bootstrap and placeholder D1 blocked.');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
