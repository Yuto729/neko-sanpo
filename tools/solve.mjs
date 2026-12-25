// 全部の部品とステージが本当に通り抜けられるかを、総当たりに近い探索で確かめる。
// 引数 margin: 速さとジャンプ力を弱めても通れるか（人が遊ぶときの余裕を見る）
import '../src/engine.js'; import { writeFileSync } from 'node:fs';
const N = globalThis.NEKO, acts = [{ r: 1 }, { r: 1, j: 1 }, {}, { r: 1, d: 1 }, { l: 1 }, { j: 1 }, { l: 1, j: 1 }, { r: 1, k: 1 }, { r: 1, j: 1, k: 1 }, { d: 1 }];
function solve(w, goal, width = 220, hold = 8, limit = 1200) {
  w.nofish = true; let beam = [w], best = 0;
  for (let n = 0; n < limit; n++) {
    const seen = new Map();
    for (const s of beam) for (const a of acts) {
      const c = N.clone(s), m = c.miss; c.lx = c.lx || 0; let dead = false;
      for (let k = 0; k < hold && !dead; k++) { N.step(c, a); if (c.miss > m) dead = true; if (c.clear || (c.p.x > goal && !(what === 'stage' && !c.p.g))) { const tr = [a]; for (let q = s.tr; q; q = q.up) tr.unshift(q.a); return { ok: true, frames: c.t, tr }; } }
      if (dead) continue; c.tr = { a, up: s.tr };
      const p = c.p, key = [p.x / 6 | 0, p.y / 6 | 0, Math.sign(p.vy), p.melt, p.ride, p.gl / 16 | 0, p.pj, p.pk, p.dok, p.slam > 0, Math.round(p.vx), c.sw, c.jf % 2, p.hang, p.fly > 0, c.tm ? 1 : 0, Object.values(c.st).filter(v => v === 1).length].join();
      if (!seen.has(key)) seen.set(key, c); best = Math.max(best, p.x);
    }
    beam = [...seen.values()];
    // 前に進んだもの半分、残りは散らして残す（待つ動きも消さない）
    // 扉の鈴を取り残しているあいだは、その鈴に近いほど前進とみなす
    const val = c => { for (const d in c.lock) for (const i of c.lock[d]) if (!c.st[i] && c.p.x < d * 16) { const e = c.ents[i]; return c.p.x < e.x - 200 ? c.p.x : e.x - Math.hypot(c.p.x - e.x, c.p.y + 11 - e.y); } return c.p.x; };
    beam.sort((a, b) => val(b) - val(a)); if (beam.length > width) { const h = width / 2 | 0, rest = beam.slice(h), st = rest.length / h; beam = beam.slice(0, h).concat(Array.from({ length: h }, (_, i) => rest[i * st | 0])); }
    if (!beam.length) break;
  }
  return { ok: false, best: (best / 16).toFixed(1) };
}
// 使い方: node tools/solve.mjs [chunks A/N | stage I [保存先.json]]。引数なしは全部
const [what, sub, file] = process.argv.slice(2), [A, M] = (what === 'skip' || what === 'chunks' || what === 'needs' || what === 'hard' || what === 'tune' ? sub || '0/1' : '0/1').split('/').map(Number);
if (what === 'needs') {   // どの動きが無いと通れないか
  const all = acts.slice(), drop = { ダッシュ: a => a.k, 'とろける・ドスン': a => a.d, 滞空: null };
  for (const id of Object.keys(N.CH).filter((_, i) => i % M === A)) { const need = []; for (const d in drop) { acts.length = 0; acts.push(...all.filter(a => !drop[d]?.(a))); const w = N.world([id], 0); if (d === '滞空') w.P = { ...N.PHYS, glideMax: 0 }; const g = w.cols.length * 16 + 16; N.blank(w, 8, 0); if (!solve(w, g, 120, 8, 200).ok) need.push(d); } if (need.length) console.log(id, need.join(' ')); }
  process.exit(0);
}
if (what === 'tune') {   // まわる毛糸の向きを変えて、いつ来ても早く抜けられる組み合わせを探す
  let i = 0; for (const n of [1, 2]) for (const a of [0, 28, 56, 84, 112, 140]) for (const b of [0, 42, 84, 126]) { if (i++ % M !== A) continue; const t = [0, 56, 112].map(t0 => { const w = N.world(['blinkspin'], 0); w.t = t0; let k = 0; for (const e of w.ents) if (e.k === 'spin') { e.n = n; e.per = 168; e.ph = (a + b * k++) % 168; } const g = w.cols.length * 16 + 16; N.blank(w, 8, 0); const r = solve(w, g, 90, 8, 90); return r.ok ? r.frames - t0 : 9999; }); console.log(String(Math.max(...t)).padStart(5), n, a, b, t.join()); }
  process.exit(0);
}
if (what === 'hard') {   // 難しさの目安: ずれ = 正解の操作の切り替えを最大4コマずらしても無傷で抜ける割合、適当 = 走りながら一定の間で跳ぶだけで抜ける割合
  for (const id of file ? file.split(',') : Object.keys(N.CH).filter((_, i) => i % M === A)) {
    const mk = () => { const w = N.world([id], 0); w.nofish = true; const g = w.cols.length * 16 + 16; N.blank(w, 8, 0); return [w, g]; }, [w0, g] = mk(), r = solve(w0, g, 160, 8, 500); if (!r.ok) { console.log('NG', id); continue; }
    let a = 0, b = 0; for (let n = 0; n < 60; n++) { const [w] = mk(), at = r.tr.map((_, i) => i ? i * 8 + Math.round(Math.random() * 8 - 4) : 0); let k = 0; for (let f = 0; f < r.tr.length * 8 + 30 && !w.miss; f++) { while (k + 1 < at.length && f >= at[k + 1]) k++; N.step(w, r.tr[k]); if (w.p.x > g) { a++; break; } } }
    for (let n = 0; n < 60; n++) { const [w] = mk(), per = 24 + n % 12 * 6, len = [4, 12, 20, 40, 60][n % 5]; for (let f = 0; f < 1500 && !w.miss; f++) { N.step(w, { r: 1, k: f % 97 > 2, j: (f + n * 7) % per < Math.min(len, per - 3) }); if (w.p.x > g) { b++; break; } } }
    console.log(String(N.CH[id].diff), id.padEnd(11), 'ずれ', String(Math.round(a / .6)).padStart(3) + '%', '適当', String(Math.round(b / .6)).padStart(3) + '%', (r.frames / 60).toFixed(1) + 's');
  } process.exit(0);
}
if (what === 'skip') {   // からくりの部品から仕掛けを抜いても通れてしまわないか
  const off = { keys: ['key'], bell: ['bell'], kine: ['kine'], ducks: ['duck'], flip: '34', planes: ['gun'], balance: ['bal'], timer: ['btn'], wheels: ['whl'], ropes: ['rope'], cannon: ['box'], snake: ['snk'], bellchase: ['bell'], ropebox: ['rope', 'box'], gusts: ['gust'], ice: 'i', moon: ['moon'], ghosts: ['gho'] }; let n = 0;
  for (const id of (file ? file.split(',') : Object.keys(off))) { if (n++ % M !== A && !file) continue; const w = N.world([id], 0), g = w.cols.length * 16 + 16, o = off[id]; N.blank(w, 8, 0); if (Array.isArray(o)) { for (const e of w.ents) if (o.includes(e.k)) { e.l = e.r = -9999; e.k = 'none'; } w.snk = []; } else for (const c of w.cols) for (let q = 0; q < 14; q++) if (o.includes(c[q])) c[q] = ' '; const q = solve(w, g, 160, 8, 260); console.log(q.ok ? 'BYPASS' : 'needed', id, q.ok ? (q.frames / 60).toFixed(1) + 's' : 'tile ' + q.best); }
  process.exit(0);
}
let bad = 0; const weak = { ...N.PHYS, max: N.PHYS.max * .92, jump: N.PHYS.jump * .95, glideMax: 38, cuke: N.PHYS.cuke * .96 };
if (what !== 'stage') for (const id of file ? file.split(',') : Object.keys(N.CH).filter((_, i) => i % M === A)) for (const [nm, P] of [['normal', N.PHYS], ['weak', weak]]) for (const t0 of nm === 'weak' ? [0] : [0, 97]) {
  const w = N.world([id], 0); w.P = P; w.t = t0; const goal = w.cols.length * 16 + 16; N.blank(w, 8, 0);
  const r = solve(w, goal); if (!r.ok) bad++;
  if (!r.ok || nm === 'normal' && !t0) console.log(r.ok ? 'ok  ' : 'NG  ', id, nm, 't0=' + t0, r.ok ? (r.frames / 60).toFixed(1) + 's' : 'reached tile ' + r.best);
}
if (what !== 'chunks') for (let i = 0; i < N.STAGES.length; i++) for (const half of [1, 2]) { // sub は 0-1（ステージ0の前半）のように書く
  if (sub !== undefined && sub !== `${i}-${half}`) continue; const w = N.stage(i, half), r = solve(w, half === 1 ? w.cps[w.mid].x + 20 : 1e9, 120, 8, 3000); if (!r.ok) bad++; else if (file) writeFileSync(file, JSON.stringify(r.tr)); console.log(r.ok ? 'ok  ' : 'NG  ', 'stage', i + 1, half === 1 ? '前半' : '後半', r.ok ? (r.frames / 60).toFixed(1) + 's' : 'reached ' + r.best);
}
console.log(bad ? bad + ' FAILED' : 'all passable'); process.exit(bad ? 1 : 0);
