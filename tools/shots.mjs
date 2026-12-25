// 本物の Chrome でゲームを開き、キー入力で動かして画面を撮る。node tools/shots.mjs <出力先>
import { spawn } from 'node:child_process'; import { mkdirSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path';
const out = resolve(process.argv[2]); mkdirSync(out, { recursive: true }); const port = 9377 + process.pid % 400;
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
await shot('00_title'); await press('Enter'); await zz(200); await shot('01_stages'); await press('Enter'); await zz(300);
const x0 = await ev('GAME.w.p.x'); await press('ArrowRight', 700); const x1 = await ev('GAME.w.p.x'); await cmd('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ' }); await zz(700); const gl = await ev('GAME.w.p.gliding'); await shot('02_float'); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ' }); await zz(500);
await cmd('Input.dispatchKeyEvent', { type: 'keyDown', code: 'ArrowDown', key: 'ArrowDown' }); await zz(150); const me = await ev('GAME.w.p.melt'); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ArrowDown', key: 'ArrowDown' });
console.log('walk', x0, '->', x1, 'float', gl, 'melt', me); await press('Escape'); await zz(100); await shot('03_pause');
// 各部品の手前に猫を置いて撮る
const w_ = { 7: 900, 8: 1500, 9: 330, 10: 900 }, n = (process.argv[3] || "0,1,2,3,4,5,6,7,8,9,10").split(",").map(Number); for (const s of n) { const k = await ev(`GAME.start(${s}), GAME.w.cps.length`); for (let i = 1; i < k; i++) { await ev(`(()=>{const w=GAME.w,c=w.cps[${i}];w.cp=${i};NEKO.back(w);if(!w.tall&&!c.air){w.p.x=c.x+30;w.p.y=100}w.p.inv=0;w.paws=3;GAME.cam(w.tall?0:c.x-20)})()`); await zz(w_[s] || 330); await shot(`s${s + 1}_${i}_` + await ev(`GAME.w.cps[${i}].id`)); } }
await ev(`(()=>{GAME.start(2,2);const w=GAME.w,i=w.cps.findIndex(c=>c.id==='chase1');w.cp=i;w.p.x=w.cps[i].x+120;GAME.cam(w.p.x-150)})()`); await zz(900); await shot('80_chase');
await ev('GAME.w.paws=1;GAME.w.p.y=400'); await zz(330); await shot('81_down'); await zz(380); await shot('82_wipe'); await zz(600); await shot('83_mid'); await press('Escape'); await zz(120); await shot('84_pause'); console.log('mid restart', await ev('GAME.w.cp===GAME.w.mid&&GAME.w.paws===3'), 'tries', await ev('GAME.w.tries'));
await ev('GAME.start(5)'); await ev('GAME.w.p.inv=0,GAME.w.p.x=GAME.w.goal-30,GAME.w.p.y=100'); await press('ArrowRight', 700); await zz(1300); await shot('90_goal'); await zz(1800); console.log('after goal', await ev('GAME.mode')); await shot('91_result');
await ev('GAME.start(-1)'); await zz(200); await ev('for(let i=0;i<3;i++){GAME.w.p.y=400;NEKO.step(GAME.w,{})}'); await zz(1700); console.log('endless over', await ev('GAME.mode')); await shot('92_over');
console.log('frame ms', await ev('(()=>{GAME.start(3);const t=performance.now();for(let i=0;i<200;i++)GAME.draw();return ((performance.now()-t)/200).toFixed(2)})()')); console.log('errors', errs.length, errs[0] || ''); ws.close(); ch.kill(); process.exit(errs.length ? 1 : 0);
