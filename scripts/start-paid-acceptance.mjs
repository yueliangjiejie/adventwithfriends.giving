// Local manual acceptance only. No credentials, fixtures or identity bootstrap enter public/.
import { cpSync, mkdtempSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { getPlatformProxy } from 'wrangler';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'advent-paid-acceptance-'));
const port = 8791, origin = `http://localhost:${port}`, state = join(root, 'state');
const cli = join(project, 'node_modules/wrangler/bin/wrangler.js');
const env = { ...process.env, WRANGLER_LOG_PATH: join(root, 'wrangler.log') };
for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_API_KEY', 'WAFFO_MERCHANT_ID', 'WAFFO_PRIVATE_KEY']) delete env[key];
for (const directory of ['public', 'functions', 'config', 'migrations']) cpSync(join(project, directory), join(root, directory), { recursive: true });
symlinkSync(join(project, 'node_modules'), join(root, 'node_modules'), 'dir');
writeFileSync(join(root, 'wrangler.toml'), `name = "advent-paid-local-acceptance"
compatibility_date = "2026-12-02"
compatibility_flags = ["nodejs_compat"]
pages_build_output_dir = "public"
[vars]
WAFFO_SALES_ENABLED = "false"
WAFFO_ENVIRONMENT = "test"
PUBLIC_ORIGIN = "${origin}"
[[d1_databases]]
binding = "DB"
database_name = "advent-paid-local-acceptance"
database_id = "${randomUUID()}"
migrations_dir = "migrations"
[[r2_buckets]]
binding = "VOICE"
bucket_name = "advent-paid-local-voice"
`);
execFileSync(process.execPath, [cli, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { cwd: root, env, stdio: 'pipe' });
const proxy = await getPlatformProxy({ configPath: join(root, 'wrangler.toml'), persist: { path: join(state, 'v3') }, remoteBindings: false });
const db = proxy.env.DB, token = () => randomBytes(32).toString('hex');
const owner = token(), writer = token(), sampleWriter = token();
const hash = value => createHash('sha256').update(value).digest('hex');
const ids = { write: randomBytes(8).toString('hex'), write2: randomBytes(8).toString('hex'), reveal: randomBytes(8).toString('hex'), gold: randomBytes(8).toString('hex') };
const now = new Date().toISOString(), year = new Date().getUTCFullYear();
const calendar = (id, name, season) => db.prepare('INSERT INTO calendars(id,owner_name,theme,calendar_year,timezone,owner_token_hash,created_at) VALUES(?,?,?,?,?,?,?)').bind(id, name, 'gingerbread', season, 'America/New_York', hash(owner), now);
await db.batch([
  calendar(ids.write, 'Write a Christmas surprise', year), calendar(ids.write2, 'One more little surprise', year),
  calendar(ids.reveal, 'Nine gifts to unwrap', year - 1), calendar(ids.gold, 'Velvet & Gold test', year - 1)
]);
async function grant(sku, units, actor = writer, calendarId = '') {
  const order = `local-qa-${randomUUID()}`;
  const catalog = JSON.parse(readFileSync(join(project, 'public/shop-catalog.json'), 'utf8'));
  const item = [...catalog.snowflakePacks, ...catalog.noteStyles, ...catalog.calendarGifts].find(item => item.id === sku);
  const statements = [db.prepare("INSERT INTO shop_orders(id,calendar_id,sku,environment,amount_cents,status,created_at,actor_hash) VALUES(?,?,?,'test',?,'paid',?,?)").bind(order, calendarId, sku, item.amountCents, now, hash(actor))];
  statements.push(sku === 'calendar_gold'
    ? db.prepare("INSERT INTO calendar_entitlements(calendar_id,sku,environment,order_id,active) VALUES(?,'calendar_gold','test',?,1)").bind(calendarId, order)
    : db.prepare("INSERT INTO shop_grants(order_id,actor_hash,environment,sku,units) VALUES(?,?,'test',?,?)").bind(order, hash(actor), sku, units));
  await db.batch(statements); return order;
}
for (const [sku, units] of [['snowflakes_20', 20], ['snowflakes_45', 45], ['snowflakes_100', 100], ['wrap_gold', 1], ['wrap_frosted', 1], ['wrap_aurora', 1], ['wrap_deluxe', 1]]) await grant(sku, units);
await grant('calendar_gold', 1, writer, ids.gold);
const scenes = ['snow_globe', 'gingerbread_house', 'royal_gift', 'flying_reindeer', 'hot_cocoa', 'candle_wreath'];
for (let i = 0; i < 9; i++) {
  const sku = i < 3 ? ['wrap_gold', 'wrap_frosted', 'wrap_aurora'][i] : 'wrap_deluxe';
  const order = await grant(sku, 1, sampleWriter), note = randomUUID();
  await db.batch([
    db.prepare('INSERT INTO notes(id,calendar_id,door_number,sticker,body,author_name,writer_token_hash,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(note, ids.reveal, i + 1, '🎁', 'Remember our cocoa night? Here is a little Christmas magic, just for you.', `Sample friend ${i + 1}`, hash(`${sampleWriter}:${i}`), now),
    db.prepare("INSERT INTO note_wraps(note_id,sku,scene,environment) VALUES(?,?,?,'test')").bind(note, sku, i < 3 ? null : scenes[i - 3]),
    db.prepare('INSERT INTO shop_spends(id,note_id,order_id,units) VALUES(?,?,?,1)').bind(randomUUID(), note, order)
  ]);
}
await proxy.dispose();
const controls = [
  ['friend', ids.write, '1 · 我当好友，填门送礼', '165 枚测试雪花；四种包装各 1 张券。填第 1 扇门可立即让主人拆，第 24 扇仍然保密。'],
  ['owner', ids.write, '2 · 我当主人，拆刚才的礼物', '与第 1 步是同一本日历。检验留言、包装动画、回应和约定，主人不能自己填门。'],
  ['owner', ids.reveal, '3 · 连拆九扇示例门', '第 1–3 扇：金箔、冰霜、极光；第 4–9 扇：六种 Deluxe 场景。均已解锁，可重复播放。'],
  ['owner', ids.gold, '4 · 查看整本 Velvet & Gold', '检验全日历 24 个礼物的统一包装，与单封高级包装分开。'],
  ['friend', 'wallet', '5 · 检查测试钱包', '查看雪花扣除、未用券、测试订单和恢复密钥；购买按钮保持关闭。'],
  ['friend', ids.write2, '6 · 再试一本空白日历', '继续使用同一钱包；验证每本日历每位好友最多三封，余额跨日历共用。']
];
writeFileSync(join(root, 'public/paid-test.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>付费功能 · 本地验收</title><link rel="stylesheet" href="/qa.css"><body><main class="qa-home"><p class="qa-label">LOCAL ACCEPTANCE · 仅本机</p><h1>亲手试一遍圣诞礼物</h1><p class="qa-warning">没有真实付款。余额和订单是本地测试数据，不代表 Waffo 已收款；正式站与正式数据库不受影响。</p><p>建议先填门，再切换主人拆礼物。角色切换会刷新页面；未发送的文字草稿仍保存在本机。测试入口不需要登录。</p><div class="qa-grid">${controls.map(([role, target, title, copy]) => `<button data-qa-role="${role}" data-qa-target="${target}"><strong>${title}</strong><span>${copy}</span></button>`).join('')}</div><h2>你可以重点检查</h2><ol><li>选包装不扣余额，发送成功才扣。金箔 5、冰霜 8、极光 12；也可改用包装券。</li><li>留言和约定在未来门中保密；付费不会提前开门。</li><li>拆礼物后看留言，关闭后能重读及重播动画，减少动态效果设置仍可使用。</li><li>第 4 封留言被拦截时，不应消耗雪花或包装券。</li><li>恢复密钥会恢复同一个写作者身份。请只用这里的测试密钥，不要粘贴正式站密钥。</li></ol><p>真实付款、Waffo 签名回调及真实退款仍需另行验收。本页没有模拟“付款成功”的按钮。</p></main><script src="/qa-client.js"></script></body></html>`);
writeFileSync(join(root, 'public/qa-client.js'), `const qa=${JSON.stringify({ owner, writer, ids })};
document.querySelectorAll('[data-qa-role]').forEach(button=>button.onclick=()=>{
 for(const id of Object.values(qa.ids))localStorage.removeItem('hf-owner-'+id);
 localStorage.setItem('hf-writer',button.dataset.qaRole==='owner'?'${token()}':qa.writer);
 if(button.dataset.qaRole==='owner')for(const id of Object.values(qa.ids))localStorage.setItem('hf-owner-'+id,qa.owner);
 location.href=button.dataset.qaTarget==='wallet'?'/wallet':'/calendar/'+button.dataset.qaTarget;
});
if(!location.pathname.startsWith('/paid-test')){const bar=document.createElement('div');bar.className='qa-bar';bar.innerHTML='<a href="/paid-test.html">返回验收入口 / 切换角色</a><span>仅本机测试 · 无真实付款</span>';document.body.append(bar);}
`);
writeFileSync(join(root, 'public/qa.css'), `.qa-home{max-width:960px;margin:36px auto;padding:24px;font:17px/1.65 system-ui;color:#f8edcf}body:has(.qa-home){background:#0c3027}.qa-label{color:#e8c873;letter-spacing:2px}.qa-warning{border:1px solid #e8c873;padding:18px;border-radius:12px}.qa-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:28px 0}.qa-grid button{background:#fff8e7;color:#163a2e;border:2px solid #d5b871;border-radius:14px;padding:24px;text-align:left;cursor:pointer;font:inherit}.qa-grid strong,.qa-grid span{display:block}.qa-grid span{margin-top:10px;font-size:15px}.qa-grid button:hover{background:#f3dd9e}.qa-bar{position:fixed;bottom:0;left:0;right:0;z-index:9999;display:flex;justify-content:center;gap:20px;background:#fff2c6;color:#342b13;padding:10px 16px;font:14px/1.5 system-ui;border-top:2px solid #bd8a29}.qa-bar a{color:#9a2033;font-weight:700}body:has(.qa-bar){padding-bottom:62px}`);
for (const file of ['index.html', 'pricing.html']) {
  const path = join(root, 'public', file);
  writeFileSync(path, readFileSync(path, 'utf8').replace('</head>', '<link rel="stylesheet" href="/qa.css"></head>').replace('</body>', '<script src="/qa-client.js"></script></body>'));
}
console.log(`Local test only: ${origin}/paid-test.html\nIsolated files and data: ${root}\nNo real Waffo credentials or payments. Ctrl+C stops the test server.`);
const child = spawn(process.execPath, [cli, 'pages', 'dev', 'public', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state], { cwd: root, env, stdio: 'inherit' });
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
child.on('exit', code => { process.exitCode = code || 0; });
