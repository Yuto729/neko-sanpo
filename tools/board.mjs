// 手元で API（worker/index.js）と SQLite を動かし、ランキングの読み書きと画面を確かめる。node tools/board.mjs <出力先>
import { spawn } from 'node:child_process'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { createServer } from 'node:http'; import { DatabaseSync } from 'node:sqlite'; import worker from '../worker/index.js';
const out = resolve(process.argv[2]); mkdirSync(out, { recursive: true }); const port = 9392 + process.pid % 400;
const ch = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', `--remote-debugging-port=${port}`, `--user-data-dir=${out}/prof`, '--window-size=1200,672', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const zz = ms => new Promise(r => setTimeout(r, ms)); let tab; for (let i = 0; i < 50 && !tab; i++) { await zz(200); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const wait = {}, errs = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) wait[d.id]?.(d.result); if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description); };
const cmd = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async s => (await cmd('Runtime.evaluate', { expression: s, returnByValue: true })).result?.value;
const press = async (code, ms = 60) => { await cmd('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code }); await zz(ms); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code }); };
const shot = async n => writeFileSync(`${out}/${n}.png`, Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Emulation.setDeviceMetricsOverride', { width: 1200, height: 672, deviceScaleFactor: 1, mobile: false });
await cmd('Page.navigate', { url: new URL('../index.html', import.meta.url).href }); await zz(900);
const root = new URL('../', import.meta.url), sql = new DatabaseSync(':memory:'); sql.exec(readFileSync(new URL('migrations/0001_players.sql', root), 'utf8'));
const stmt = (q, a = []) => ({ bind: (...b) => stmt(q, b), all: async () => ({ results: sql.prepare(q).all(...a) }), first: async () => sql.prepare(q).get(...a) ?? null, run: async () => sql.prepare(q).run(...a) });
const S = { writes: 0, deny: false }, env = { DB: { prepare: stmt }, READS: { limit: async () => ({ success: true }) }, WRITES: { limit: async () => ({ success: !S.deny }) } };
const put = (id, name, t) => sql.prepare('INSERT INTO players VALUES (?,?,?,0)').run(id, name, JSON.stringify(t)), row = id => sql.prepare('SELECT * FROM players WHERE id=?').get(id);
const web = createServer(async (q, r) => {
  const u = new URL(q.url, 'http://localhost'); if (!u.pathname.startsWith('/api/')) { try { const f = u.pathname === '/' ? 'index.html' : u.pathname.slice(1), b = readFileSync(new URL(f, root)); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8', 'content-security-policy': /Content-Security-Policy: (.*)/.exec(readFileSync(new URL('worker/_headers', root), 'utf8'))[1] }); r.end(b); } catch { r.writeHead(404); r.end(); } return; }
  const c = []; for await (const x of q) c.push(x); if (q.method === 'PUT') S.writes++;
  const a = await worker.fetch(new Request(u, { method: q.method, headers: q.headers, body: c.length ? Buffer.concat(c) : undefined }), env); r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(await a.text());
}); await new Promise(r => web.listen(0, '127.0.0.1', r)); const site = `http://127.0.0.1:${web.address().port}/`;
const QUIET = `document.hasFocus=()=>true;navigator.getGamepads=()=>[];addEventListener('gamepaddisconnected',e=>e.stopImmediatePropagation(),true);`;   // 本物のコントローラーがつながっていても影響を受けないようにする
let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'NG  ', n); };
const until = async (js, ms = 15000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(js)) return; await zz(100); } };
const load = async src => { if (load.id) await cmd('Page.removeScriptToEvaluateOnNewDocument', { identifier: load.id }); load.id = (await cmd('Page.addScriptToEvaluateOnNewDocument', { source: src })).identifier; await cmd('Page.reload'); await zz(900); };
const clear = async i => { await ev(`GAME.start(${i});GAME.w.t=1000;GAME.w.p.inv=0;GAME.w.p.x=GAME.w.goal-30;GAME.w.p.y=100;0`); await press('ArrowRight', 700); await until('GAME.mode==="result"'); await zz(900); };
const down = async n => { for (let i = 0; i < n; i++) await press('ArrowDown'); };
await ev('localStorage.clear();0'); await cmd('Page.reload'); await zz(900); await shot('board_title'); await down(2); await press('Enter'); await zz(100); ok('タイトルから開く', await ev('GAME.mode') === 'rank'); await shot('board_off'); ok('ファイルから開いたら接続しない', await ev('BOARD.state') === 'off');
put('u9', '<b>みけ</b>ながいなまえです', { u0: 5000 }); put('u8', 'しろ', { u0: 9000, u1: 'x' }); put('u7', 'わる', { u0: -5 });
const PUTAPI = (tok, body) => fetch(site + 'api/scores/me', { method: 'PUT', headers: tok ? { authorization: 'Bearer ' + tok } : {}, body: typeof body === 'string' ? body : JSON.stringify(body) }), T = 'ab'.repeat(32);
ok('印が無いと書けない', (await PUTAPI('', { name: 'x', t: {} })).status === 401 && (await PUTAPI('u9', { name: 'x', t: {} })).status === 401);
ok('名前が無い、JSON でない、大きすぎるものは断る', (await PUTAPI(T, { name: ' \u200b ', t: {} })).status === 400 && (await PUTAPI(T, '{')).status === 400 && (await PUTAPI(T, 'x'.repeat(5000))).status === 413);
const r1 = await (await PUTAPI(T, { name: 'あいうえおかきくけこさし', t: { u0: 4000, u1: 1, u2: 1.5, zz: 900, __proto__: 5, u11: 900 } })).json(); ok('名前を10文字に切り、おかしなタイムを捨てる', r1.row.name === 'あいうえおかきくけこ' && JSON.stringify(r1.row.t) === '{"u0":4000}');
const r2 = await (await PUTAPI(T, { name: 'あ', t: { u0: 6000, t0: 700 } })).json(); ok('速いほうを残す', r2.row.t.u0 === 4000 && r2.row.t.t0 === 700 && r2.me === r1.me); ok('印は返さない', !(await (await fetch(site + 'api/scores')).text()).includes(T));
await fetch(site + 'api/scores/me', { method: 'DELETE', headers: { authorization: 'Bearer ' + T } }); ok('消せるのは自分の記録だけ', !row(r1.me) && !!row('u9')); S.writes = 0;
await cmd('Page.navigate', { url: site }); await zz(500); await load(QUIET); ok('つながる', await ev('BOARD.state') === 'on'); ok('おかしな記録は載せない', await ev('BOARD.list(0).length') === 2 && await ev('BOARD.list(1).length') === 0);
await clear(0); ok('クリア後の画面', await ev('GAME.mode') === 'result'); ok('名前を決めるまで送らない', S.writes === 0 && await ev(`localStorage.getItem('neko-sanpo-id')`) === null); await shot('board_result');
await press('ArrowDown'); await press('Enter'); await zz(100); ok('名前を聞く', await ev('GAME.mode') === 'name'); await cmd('Input.insertText', { text: 'くろ ZKM' }); await shot('board_name'); await press('KeyM'); ok('入力中のキーはゲームに届かない', await ev('GAME.mode') === 'name');
await ev(`document.querySelector('#name [type=submit]').click()`); await zz(300); const me = await ev('BOARD.me'); ok('1回だけ送る', S.writes === 1); ok('ランキングに載る', await ev('BOARD.rank(0)') === 1 && row(me)?.name === 'くろ ZKM'); ok('ランキングの画面へ', await ev('GAME.mode') === 'rank'); await shot('board_rank');
await press('Enter'); await zz(100); await ev(`document.getElementById('nameIn').value='';document.querySelector('#name [type=submit]').click()`); await zz(250); ok('名前を空にすると消える', !row(me) && await ev('BOARD.rank(0)===0&&GAME.mode==="rank"')); await press('Enter'); await zz(100); await cmd('Input.insertText', { text: 'くろ' }); await ev(`document.querySelector('#name [type=submit]').click()`); await zz(250); ok('また載せられる', await ev('BOARD.rank(0)===1')); S.writes = 1;
await press('ArrowRight'); await zz(60); await shot('board_rank2'); await press('ArrowDown'); await press('Enter'); await zz(60); ok('もどる', await ev('GAME.mode') === 'title');
await ev('GAME.start(0);GAME.w.t=99999;0'); await ev('GAME.w.p.inv=0;GAME.w.p.x=GAME.w.goal-30;GAME.w.p.y=100;0'); await press('ArrowRight', 700); await until('GAME.mode==="result"'); await zz(900); ok('遅い記録では上書きしない', S.writes === 1);
await cmd('Page.reload'); await zz(900); ok('開き直しても同じ人', await ev('BOARD.me') === me && await ev('BOARD.rank(0)') === 1 && S.writes === 1);
S.deny = true; await clear(1); ok('送れなかったと出す', await ev('BOARD.err') === 'fail'); await press('ArrowDown'); await press('Enter'); await zz(100); await shot('board_fail');
for (let i = 0; i < 20; i++) put('a' + i, 'ねこ' + i, { u0: 310 + i }); await load(QUIET + `navigator.getGamepads=()=>{throw new DOMException('x','SecurityError')};`); ok('コントローラー禁止でも動く', await ev('GAME.mode') === 'title'); await down(2); await press('Enter'); await zz(100); await shot('board_far');
console.log('errors', errs.length, errs[0] || ''); ws.close(); ch.kill(); process.exit(bad || errs.length ? 1 : 0);
