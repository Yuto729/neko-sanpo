// solve.mjs が見つけた操作を本物の画面で再生し、クリアできるかを見る。node tools/replay.mjs <出力先> <ステージ> <操作.json>
import { spawn } from 'node:child_process'; import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'; import { resolve } from 'node:path';
const out = resolve(process.argv[2]); mkdirSync(out, { recursive: true }); const [st, half] = process.argv[3].split('-').map(Number), port = 9400 + st * 2 + half + process.pid % 400;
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
const tr = readFileSync(process.argv[4], 'utf8'); await ev(`GAME.start(${st},${half}),GAME.auto=${tr},0`);
let m = 'play', last = null, done = false; for (let i = 0; i < 80 && m === 'play' && !done; i++) { await zz(1000); m = await ev('GAME.mode'); last = await ev('JSON.stringify({t:GAME.w.t,miss:GAME.w.miss,clear:GAME.w.clear,fish:GAME.w.nfish,mid:GAME.w.midOn})'); done = half === 1 && JSON.parse(last).mid; if (m === 'play') if (!process.argv[5]) await shot('r' + String(i).padStart(2, '0')); }
console.log('stage', st + 1, half === 1 ? '前半' : '後半', m, last, 'errors', errs.length, errs[0] || ''); ws.close(); ch.kill(); process.exit((half === 1 ? JSON.parse(last).mid : JSON.parse(last).clear) && !errs.length ? 0 : 1);
