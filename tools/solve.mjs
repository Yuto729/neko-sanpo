// 全部の部品とステージが本当に通り抜けられるかを、総当たりに近い探索で確かめる。
// 引数 margin: 速さとジャンプ力を弱めても通れるか（人が遊ぶときの余裕を見る）
import '../src/engine.js'; import { writeFileSync } from 'node:fs';
const N = globalThis.NEKO, acts = [{ r: 1 }, { r: 1, j: 1 }, {}, { r: 1, d: 1 }, { l: 1 }, { j: 1 }, { l: 1, j: 1 }, { r: 1, k: 1 }, { r: 1, j: 1, k: 1 }, { d: 1 }];
const prog = c => c.tall ? 10000 - c.p.y : c.p.x;   // 縦のコースは高さで進み具合を見る
// 縦の部品の道順 [x, 高さ]。順にたどれた数と、次までの近さで進み具合を見る
const ROUTE = { y_shelf: [[5, 3], [11, 5], [18, 7], [22, 10], [15, 12], [8, 14]], y_shaft: [[12.5, 3], [12.5, 9], [12.5, 15]], y_ball: [[7.5, 2], [11.5, 4.5], [15.5, 7], [19.5, 9.5], [15.5, 12], [11.5, 14.5], [7.5, 17]], y_bask: [[5, 1], [5, 8], [13, 8], [19, 8], [21, 9], [21, 16], [16, 18]], y_blink: [[7, 3], [12, 6], [17, 9], [12, 12], [7, 15], [12, 18]], y_cuke: [[15.5, 1], [13, 9], [9, 9], [5.5, 10], [7, 17], [11, 19]], y_box: [[12.5, 3], [6.5, 11], [16.5, 18]], y_flip: [[7, 3], [13, 6], [19, 9], [13, 12], [7, 15], [13, 18]], y_post: [[6.6, 3], [6.6, 8], [11.2, 9], [11.2, 13], [18.2, 14], [18.2, 18], [15, 19]], y_fan: [[6, 5], [7, 11], [12, 12], [18, 13], [18, 20], [15, 22]], y_rise: [[6, 3], [12, 6], [20, 8], [14, 10], [7.5, 12], [11.5, 14.5], [11, 22], [15, 23], [19, 25], [14, 27], [9.5, 29], [14.5, 31], [19, 33], [16.5, 35.5], [13, 38]] };
const climb = c => { const cp = c.cps[c.cp], R = ROUTE[cp.id]; if (!R) return prog(c); if (c.wcp !== c.cp) { c.wcp = c.cp; c.wi = 0; } const f = ([x, h]) => [x * 16, cp.y + 22 - h * 16], ft = c.p.y + (c.p.melt ? 9 : 22); while (c.wi < R.length) { const [x, y] = f(R[c.wi]); if (cp.id === 'y_ball' ? c.p.combo > c.wi : Math.abs(c.p.x - x) < 26 && ft <= y + 10) c.wi++; else break; } if (cp.id === 'y_ball' && c.p.g) c.wi = 0; const q = c.wi < R.length ? f(R[c.wi]) : [200, cp.y + 22 - N.CH[cp.id].w * 16]; return (c.cp * 40 + c.wi) * 1000 - Math.hypot(c.p.x - q[0], ft - q[1]) - (!c.p.g && c.p.ride < 0 && !c.p.climb && c.p.vy > 0 && ft > q[1] + 12 ? 90 : 0); };
// 部品1つの世界と、抜けたとみなす位置
function one(id) { if (N.CH[id].id[1] === '_' && id[0] === 'y') { const w = N.tower([id], 0); return [w, 10000 - w.gy - 1]; } const w = N.world([id], 0), g = w.cols.length * 16 + 16; N.blank(w, 8, 0); if (w.cps[1].air) { w.cp = 1; N.back(w); } return [w, g]; }
function solve(w, goal, width = 220, hold = 8, limit = 1200) {
  w.nofish = true; let beam = [w], best = 0;
  for (let n = 0; n < limit; n++) {
    const seen = new Map();
    for (const s of beam) for (const a of acts) {
      const c = N.clone(s), m = c.miss; c.val = null; c.lx = c.lx || 0; let dead = false;
      for (let k = 0; k < hold && !dead; k++) { N.step(c, a); if (c.miss > m) dead = true; if (c.clear || (prog(c) > goal && !((what === 'stage' || c.tall) && !c.p.g))) { const tr = [a]; for (let q = s.tr; q; q = q.up) tr.unshift(q.a); return { ok: true, frames: c.t, tr }; } }
      if (dead) continue; c.tr = { a, up: s.tr };
      const p = c.p, key = [p.x / 6 | 0, p.y / 6 | 0, Math.sign(p.vy), p.melt, p.ride, p.gl / 16 | 0, p.pj, p.pk, p.dok, p.slam > 0, Math.round(p.vx), c.sw, c.jf % 2, p.hang, p.fly > 0, c.tm ? 1 : 0, p.bub, Object.values(c.st).filter(v => v === 1).length].join();
      if (!seen.has(key)) seen.set(key, c); best = Math.max(best, prog(c));
    }
    beam = [...seen.values()];
    // 前に進んだもの半分、残りは散らして残す（待つ動きも消さない）
    // 扉の鈴を取り残しているあいだは、その鈴に近いほど前進とみなす
    const val = c => { if (c.tall) return c.val ??= climb(c); for (const d in c.lock) for (const i of c.lock[d]) if (!c.st[i] && c.p.x < d * 16) { const e = c.ents[i]; return c.p.x < e.x - 200 ? c.p.x : e.x - Math.hypot(c.p.x - e.x, c.p.y + 11 - e.y); } return prog(c); };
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
    const mk = () => { const q = one(id); q[0].nofish = true; return q; }, [w0, g] = mk(), r = solve(w0, g, 160, 8, 500); if (!r.ok) { console.log('NG', id); continue; }
    let a = 0, b = 0; for (let n = 0; n < 60; n++) { const [w] = mk(), at = r.tr.map((_, i) => i ? i * 8 + Math.round(Math.random() * 8 - 4) : 0); let k = 0; for (let f = 0; f < r.tr.length * 8 + 30 && !w.miss; f++) { while (k + 1 < at.length && f >= at[k + 1]) k++; N.step(w, r.tr[k]); if (prog(w) > g) { a++; break; } } }
    for (let n = 0; n < 60; n++) { const [w] = mk(), per = 24 + n % 12 * 6, len = [4, 12, 20, 40, 60][n % 5]; for (let f = 0; f < 1500 && !w.miss; f++) { N.step(w, { r: 1, k: f % 97 > 2, j: (f + n * 7) % per < Math.min(len, per - 3) }); if (prog(w) > g) { b++; break; } } }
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
  const [w, goal] = one(id); w.P = P; w.t = t0;
  const r = solve(w, goal); if (!r.ok) bad++;
  if (!r.ok || nm === 'normal' && !t0) console.log(r.ok ? 'ok  ' : 'NG  ', id, nm, 't0=' + t0, r.ok ? (r.frames / 60).toFixed(1) + 's' : 'reached tile ' + r.best);
}
if (what !== 'chunks') for (let i = 0; i < N.STAGES.length; i++) for (const half of [1, 2]) { // sub は 0-1（ステージ0の前半）のように書く
  if (sub !== undefined && sub !== `${i}-${half}`) continue; const w = N.stage(i, half), r = solve(w, half === 1 ? (w.tall ? 10000 - w.cps[w.mid].y - 1 : w.cps[w.mid].x + 20) : 1e9, 120, 8, 3000); if (!r.ok) bad++; else if (file) writeFileSync(file, JSON.stringify(r.tr)); console.log(r.ok ? 'ok  ' : 'NG  ', 'stage', i + 1, half === 1 ? '前半' : '後半', r.ok ? (r.frames / 60).toFixed(1) + 's' : 'reached ' + r.best);
}
console.log(bad ? bad + ' FAILED' : 'all passable'); process.exit(bad ? 1 : 0);
