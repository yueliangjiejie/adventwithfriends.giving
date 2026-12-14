// Operator-only. Wrangler authenticates against Cloudflare for --remote.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const remote = args[0] === '--remote';
if (remote) args.shift();
const [action = 'list', id] = args;
const valid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
let query;
if (action === 'list' && !id) {
  query = 'SELECT id, reason, created_at FROM reports WHERE reviewed_at IS NULL ORDER BY created_at LIMIT 50';
} else if (valid && action === 'show' && args.length === 2) {
  query = `SELECT r.id, r.reason, r.created_at, r.reviewed_at, n.body, n.promise, n.playlist_url,
    EXISTS(SELECT 1 FROM note_audio a WHERE a.note_id=n.id AND a.ready=1) AS has_voice
    FROM reports r JOIN notes n ON n.id=r.note_id WHERE r.id='${id}'`;
} else if (valid && action === 'reviewed' && args.length === 2) {
  query = `UPDATE reports SET reviewed_at=datetime('now') WHERE id='${id}' AND reviewed_at IS NULL RETURNING id,reviewed_at`;
} else {
  throw new Error('Usage: node scripts/review-reports.mjs [--remote] list | show UUID | reviewed UUID');
}
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url));
const output = execFileSync(process.execPath,[wrangler,'d1','execute','DB',remote?'--remote':'--local','--command',query,'--json'],{encoding:'utf8'});
console.log(JSON.stringify(JSON.parse(output)[0].results,null,2));
