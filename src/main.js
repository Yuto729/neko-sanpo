(function () {
const N = NEKO, T = 16, VW = 400, VH = 224, $ = document.getElementById('game'), ctx = $.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function fit() { const d = devicePixelRatio || 1, s = Math.max(1, Math.floor(Math.min(innerWidth * d / VW, innerHeight * d / VH) * 2) / 2); $.style.width = VW * s / d + 'px'; $.style.height = VH * s / d + 'px'; }
$.width = VW; $.height = VH; addEventListener('resize', fit); fit();
const R = (c, x, y, w, h, g = ctx) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const disc = (c, x, y, r, g = ctx) => { g.fillStyle = c; for (let j = -r; j <= r; j++) { const w = Math.floor(Math.sqrt(r * r + r * .8 - j * j)); if (w >= 0) g.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1); } };
const hash = n => { n = Math.sin(n * 127.1) * 43758.5; return n - Math.floor(n); };

// ---- 文字。小さく描いてから二値にして、ドット絵にそろえる ----
const memo = new Map();
function glyphs(s, size, col, out) {
  const k = size + col + out + s; if (memo.has(k)) return memo.get(k);
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), F = `${size >= 18 ? 800 : 600} ${size}px "Hiragino Maru Gothic ProN","Hiragino Sans","BIZ UDPGothic","Meiryo","Yu Gothic UI","Noto Sans JP",sans-serif`;
  g.font = F; c.width = Math.ceil(g.measureText(s).width) + 6; c.height = size + 8; g.font = F; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText(s, 3, 3 + Math.round(size * .88)); // 上端の決まりはフォントごとに違うので、下の線でそろえる
  const im = g.getImageData(0, 0, c.width, c.height), w = c.width, on = new Uint8Array(w * c.height); for (let i = 0; i < on.length; i++) on[i] = im.data[i * 4 + 3] > 105 ? 1 : 0;
  g.clearRect(0, 0, w, c.height);
  if (out) { g.fillStyle = out; for (let i = 0; i < on.length; i++) if (on[i]) g.fillRect(i % w - 1, (i / w | 0) - 1, 3, 3); }
  g.fillStyle = col; for (let i = 0; i < on.length; i++) if (on[i]) g.fillRect(i % w, i / w | 0, 1, 1);
  if (memo.size > 400) memo.clear(); memo.set(k, c); return c;
}
function text(s, x, y, o = {}) { const c = glyphs(String(s), o.size || 12, o.col || '#43302f', o.out || ''); const X = o.al === 'c' ? x - c.width / 2 : o.al === 'r' ? x - c.width + 3 : x - 3; ctx.drawImage(c, Math.round(X), Math.round(y - 3)); return c.width - 6; }
function panel(x, y, w, h, c = '#fff8ea') { R('#43302f', x + 1, y, w - 2, h); R('#43302f', x, y + 1, w, h - 2); R(c, x + 2, y + 2, w - 4, h - 4); R('#eadbc6', x + 2, y + h - 4, w - 4, 2); }

// ---- 音。すべてその場で合成する ----
const snd = { ac: null, mute: false, song: 0, n: 0, next: 0, on: false };
const SONG = [
  { bpm: 116, ch: [0, 5, 3, 4, 0, 5, 3, 4], key: 60, sc: [0, 2, 4, 5, 7, 9, 11], m: '4.2.4567 9.7.5... 3.5.7.65 4...6... 4.24.67. 97.9b... a.9.7.5. 7.......' },
  { bpm: 132, ch: [0, 3, 4, 0, 5, 1, 4, 4], key: 62, sc: [0, 2, 4, 5, 7, 9, 11], m: '2.4.7.4. 5.35.7.. 8.6.4.68 7.4.2... 5.7.9.75 8.5.3.5. 6.4.6.8. b.8.6...' },
  { bpm: 108, ch: [5, 3, 0, 4, 5, 3, 1, 4], key: 57, sc: [0, 2, 4, 5, 7, 9, 11], m: '9...7.5. 7...5.3. 4.5.7... 8...6... 9..b..c. a...7... 5.3.5.8. 6.......' },
  { bpm: 100, ch: [5, 1, 4, 0, 5, 1, 2, 5], key: 60, sc: [0, 2, 4, 5, 7, 9, 11], m: '5.7.9... 8...5... 6.8.b... 9.7.4... 5.7.c... a...8... 6.b.8.6. 5.......' }];
function tone(f, t, d, type, v, f2) { const a = snd.ac, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(snd.out); o.start(t); o.stop(t + d + .02); }
function noise(t, d, v, fq) { const a = snd.ac, b = a.createBuffer(1, a.sampleRate * d, a.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length); const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = fq; g.gain.value = v; s.connect(f).connect(g).connect(snd.out); s.start(t); }
function wake() { if (!snd.ac) { try { snd.ac = new AudioContext(); snd.out = snd.ac.createGain(); snd.out.gain.value = snd.mute ? 0 : .5; snd.out.connect(snd.ac.destination); } catch (e) { return; } } if (snd.ac.state === 'suspended') snd.ac.resume(); }
const nt = (s, d) => 440 * 2 ** ((s.key + 12 * Math.floor(d / 7) + s.sc[(d % 7 + 7) % 7] - 69) / 12);
function music() {
  if (!snd.ac || !snd.on || snd.ac.state !== 'running') return; const s = SONG[snd.song], m = s.m.replace(/ /g, ''), q = 30 / s.bpm / (W?.ch ? 1.35 : 1); if (snd.next < snd.ac.currentTime) snd.next = snd.ac.currentTime + .05;
  while (snd.next < snd.ac.currentTime + .15) {
    const i = snd.n % 64, c = s.ch[i >> 3], k = m[i]; if (k !== '.') tone(nt(s, parseInt(k, 16)), snd.next, q * 1.7, 'triangle', .17);
    if (i % 4 === 0) tone(nt(s, c - 14), snd.next, q * 2.6, 'triangle', .2); if (i % 2) tone(nt(s, c + [0, 2, 4, 2][(i >> 1) % 4]), snd.next, q * .7, 'square', .018); if (i % 4 === 2) noise(snd.next, .04, .09, 6000);
    snd.next += q; snd.n++;
  }
}
function meow(p = 1) { const t = snd.ac.currentTime; tone(520 * p, t, .12, 'sawtooth', .05, 880 * p); tone(880 * p, t + .1, .26, 'sawtooth', .06, 470 * p); tone(1760 * p, t + .1, .2, 'sine', .03, 940 * p); }
function sfx(k) {
  if (!snd.ac) return; const t = snd.ac.currentTime;
  ({ board: () => { tone(260, t, .12, 'square', .06, 390); tone(520, t + .1, .16, 'square', .05); }, pop: () => tone(700, t, .09, 'sine', .14, 1500), bell: () => { tone(1320, t, .3, 'sine', .12); tone(1980, t + .03, .22, 'sine', .06); }, tick: () => { tone(900, t, .05, 'square', .05); tone(1200, t + .07, .08, 'square', .05); }, key: () => [0, 7].forEach((s, i) => tone(1180 * 2 ** (s / 12), t + i * .06, .2, 'sine', .1)), open: () => [0, 4, 7, 12].forEach((s, i) => tone(660 * 2 ** (s / 12), t + i * .06, .18, 'square', .045)), boom: () => { noise(t, .2, .35, 220); tone(180, t, .25, 'square', .08, 700); }, jump: () => tone(300, t, .14, 'square', .05, 620), land: () => noise(t, .05, .12, 300), fish: () => { tone(1050, t, .07, 'square', .045); tone(1570, t + .06, .13, 'square', .045); }, melt: () => tone(420, t, .2, 'sine', .16, 130), puff: () => noise(t, .16, .1, 900), claw: () => { for (let i = 0; i < 3; i++) noise(t + i * .05, .04, .14, 2600); }, hurt: () => meow(1.25), tired: () => meow(.7), cuke: () => { meow(1.7); tone(200, t, .4, 'square', .05, 1200); }, bark: () => { tone(220, t, .1, 'sawtooth', .16, 110); tone(220, t + .16, .13, 'sawtooth', .16, 100); }, splash: () => noise(t, .35, .3, 1100), fall: () => tone(600, t, .4, 'triangle', .14, 90), crumb: () => noise(t, .1, .16, 500), cp: () => tone(780, t, .1, 'sine', .08), treat: () => [0, 4, 7, 12].forEach((s, i) => tone(520 * 2 ** (s / 12), t + i * .07, .14, 'square', .045)), clear: () => [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => tone(523 * 2 ** (s / 12), t + i * .11, .25, 'triangle', .17)), mid: () => [0, 4, 7, 11, 12].forEach((s, i) => tone(587 * 2 ** (s / 12), t + i * .08, .22, 'triangle', .17)), mata: () => [0, 7, 12].forEach((s, i) => tone(700 * 2 ** (s / 12), t + i * .04, .12, 'sine', .14)), chase: () => { tone(70, t, .9, 'sawtooth', .22, 130); noise(t, .9, .3, 400); }, escape: () => [0, 5, 9, 12].forEach((s, i) => tone(523 * 2 ** (s / 12), t + i * .07, .16, 'square', .045)), dash: () => { noise(t, .16, .2, 1800); tone(500, t, .12, 'sawtooth', .03, 1000); }, curl: () => tone(700, t, .13, 'square', .04, 350), slam: () => { noise(t, .18, .4, 160); tone(130, t, .2, 'sine', .3, 45); }, kick: () => { noise(t, .05, .2, 1500); tone(380, t, .12, 'square', .05, 760); }, rip: () => { noise(t, .22, .35, 3200); }, crack: () => { noise(t, .2, .35, 600); }, whee: () => tone(500, t, .3, 'triangle', .14, 1300), bop: () => { tone(620, t, .06, 'square', .06, 300); tone(900, t + .05, .1, 'square', .05, 1300); }, combo: () => [0, 4, 7].forEach((s, i) => tone(784 * 2 ** (s / 12), t + .08 + i * .05, .1, 'square', .04)), over: () => [7, 4, 2, 0].forEach((s, i) => tone(392 * 2 ** (s / 12), t + i * .18, .3, 'triangle', .17)), ui: () => tone(660, t, .06, 'square', .035) })[k]?.();
}

// ---- 背景 ----
const TH = [
  { sky: ['#f7e6cb', '#f3d9b8'], top: '#c98b57', hi: '#e2ab75', fill: '#a86b42', dk: '#8b5535', b1: '#e9b872', b2: '#c98f4e', b3: '#f6d59b' },
  { sky: ['#9fdcf0', '#e3f6ee'], top: '#a9b0b5', hi: '#cfd6d8', fill: '#848d95', dk: '#69727c', b1: '#d98873', b2: '#b3614f', b3: '#efae98' },
  { sky: ['#f58f6b', '#ffd998'], top: '#53708f', hi: '#7d9cba', fill: '#3e5775', dk: '#2f435e', b1: '#a9705c', b2: '#804e42', b3: '#cf9a80' },
  { sky: ['#182346', '#3d4f80'], top: '#4a5a86', hi: '#7f96c8', fill: '#323d63', dk: '#262e4e', b1: '#64699a', b2: '#474a78', b3: '#8d94c6' },
  { sky: ['#6db8ec', '#dff3fb'], top: '#7fb069', hi: '#a9d18e', fill: '#9a7656', dk: '#7a5a40', b1: '#e9c27a', b2: '#c4954a', b3: '#f8e0ae' }];
const LW = 640;
const layer = f => { const c = document.createElement('canvas'); c.width = LW; c.height = VH; f(c.getContext('2d')); return c; };
const cloud = (g, x, y, c) => { disc(c, x, y, 7, g); disc(c, x + 10, y - 4, 9, g); disc(c, x + 22, y, 7, g); R(c, x - 4, y + 2, 32, 6, g); };
const BG = [
  [[.15, layer(g => { for (let x = 0; x < LW; x += 32) { R('#f2dcbb', x, 0, 16, 150, g); for (let y = 12; y < 140; y += 28) { R('#e6c59a', x + 23, y, 2, 2, g); R('#e6c59a', x + 22, y + 3, 4, 2, g); } } R('#e8cda6', 0, 140, LW, 3, g); R('#ecd6b4', 0, 143, LW, 81, g); for (let x = 0; x < LW; x += 20) R('#e0c49c', x, 143, 1, 81, g); })],
   [.4, layer(g => { for (const x of [40, 360]) { R('#c9a27a', x - 4, 34, 80, 68, g); R('#bfe6ee', x, 38, 72, 60, g); disc('#fff3c4', x + 54, 52, 8, g); cloud(g, x + 12, 80, '#eefafa'); R('#d8b48c', x + 34, 38, 4, 60, g); R('#d8b48c', x, 66, 72, 3, g); R('#eeb7a4', x - 12, 30, 12, 78, g); R('#eeb7a4', x + 72, 30, 12, 78, g); R('#c48f6e', x - 16, 28, 104, 3, g); }
     R('#cfa67c', 170, 92, 90, 84, g); R('#b98e64', 174, 96, 82, 76, g); for (let r = 0; r < 3; r++) { R('#cfa67c', 174, 118 + r * 25, 82, 3, g); for (let i = 0; i < 9; i++) if (hash(r * 9 + i) > .2) R(['#d99a86', '#8fb5a5', '#e3c375', '#9aa9c4'][(i + r) % 4], 178 + i * 8, 102 + r * 25 + (i % 3), 6, 16 - i % 3, g); }
     R('#d7b58d', 292, 46, 34, 28, g); R('#fbf1da', 295, 49, 28, 22, g); disc('#d99a86', 308, 60, 5, g); R('#d99a86', 314, 57, 4, 7, g);
     R('#cf9a80', 500, 130, 110, 46, g); R('#dcae95', 506, 112, 98, 30, g); R('#c08a70', 494, 122, 14, 54, g); R('#c08a70', 602, 122, 14, 54, g); R('#8aa77a', 474, 112, 4, 40, g); disc('#9dbb8a', 468, 116, 9, g); disc('#8fae7c', 484, 106, 10, g); R('#c98b6a', 466, 150, 20, 26, g); })]],
  [[.1, layer(g => { cloud(g, 40, 40, '#f6fdfb'); cloud(g, 210, 24, '#f6fdfb'); cloud(g, 400, 48, '#f6fdfb'); cloud(g, 540, 30, '#f6fdfb'); for (let i = 0; i < 16; i++) { const h = 40 + hash(i) * 50; R('#b4dbe0', i * 40, 150 - h, 38, h + 30, g); for (let k = 0; k < 4; k++) R('#c9e7e8', i * 40 + 6 + k * 8, 158 - h, 4, 6, g); } })],
   [.4, layer(g => { for (let i = 0; i < 5; i++) { const x = i * 128, c = ['#e7a393', '#8fbfae', '#e8c987', '#a7b4d6', '#d8a6bd'][i]; R('#efe2cd', x + 4, 70, 118, 110, g); R('#dccbb2', x + 4, 66, 118, 5, g); R('#a9c9cf', x + 14, 78, 26, 18, g); R('#a9c9cf', x + 84, 78, 26, 18, g); for (let k = 0; k < 12; k++) { R(k % 2 ? '#fbf5ea' : c, x + 2 + k * 10, 104, 10, 13, g); disc(k % 2 ? '#fbf5ea' : c, x + 6 + k * 10, 116, 4, g); } R('#b9a78f', x + 14, 126, 60, 54, g); R('#cfe3e0', x + 18, 130, 52, 34, g); R('#a88f76', x + 84, 128, 26, 52, g); R(c, x + 20, 152, 12, 10, g); R('#e6d28f', x + 36, 150, 12, 12, g); R(c, x + 52, 154, 14, 8, g); } })]],
  [[.08, layer(g => { disc('#ffe9b0', 300, 104, 26, g); disc('#fff6d6', 300, 104, 20, g); for (let i = 0; i < 6; i++) R('#ffc58a', i * 110, 50 + hash(i) * 50, 70, 3, g); for (let i = 0; i < 24; i++) { const h = 20 + hash(i + 5) * 44; R('#d77f6c', i * 28, 166 - h, 27, h + 60, g); } })],
   [.35, layer(g => { for (let i = 0; i < 8; i++) { const x = i * 80, y = 128 + hash(i + 2) * 26; for (let k = 0; k < 16; k++) R('#a85f63', x + k * 2, y - k, 76 - k * 4, 1, g); R('#b97069', x + 6, y + 1, 64, 90, g); R('#ffd58c', x + 16, y + 14, 12, 12, g); R('#d18a78', x + 44, y + 14, 12, 12, g); if (i % 3 === 1) { R('#8d4f58', x + 36, y - 44, 2, 34, g); R('#8d4f58', x + 28, y - 40, 18, 2, g); R('#8d4f58', x + 31, y - 34, 12, 2, g); } } R('#8d4f58', 0, 60, LW, 1, g); })]],
  [[.05, layer(g => { for (let i = 0; i < 70; i++) R(i % 5 ? '#8fa3d8' : '#fff6cf', hash(i) * LW, hash(i + 99) * 130, 1 + (i % 9 === 0), 1 + (i % 9 === 0), g); for (let j = -18; j < 19; j++) for (let i = -18; i < 19; i++) if (i * i + j * j < 330 && (i - 8) ** 2 + (j + 6) ** 2 > 240) R('#fdf3c8', 330 + i, 46 + j, 1, 1, g); })],
   [.35, layer(g => { for (let i = 0; i < 12; i++) { const h = 60 + hash(i + 3) * 70, x = i * 54; R('#2b3661', x, 180 - h, 50, h + 50, g); R('#35427a', x, 180 - h, 50, 3, g); for (let a = 0; a < 5; a++) for (let b = 0; b < h / 14; b++) if (hash(i * 50 + a * 7 + b) > .62) R(hash(a + b + i) > .4 ? '#e8c675' : '#8ba0d6', x + 6 + a * 9, 188 - h + b * 14, 4, 6, g); } })]]];
const _sky = BG.push([   // 空だけの背景（特別コース用）
  [.06, layer(g => { disc('#fff6d0', 520, 44, 20, g); disc('#fffbe8', 520, 44, 15, g); for (let i = 0; i < 9; i++) cloud(g, i * 72 + hash(i) * 30, 60 + hash(i + 20) * 90, '#eaf6fd'); })],
  [.2, layer(g => { for (let i = 0; i < 6; i++) { const x = i * 106 + hash(i + 4) * 30, y = 30 + hash(i + 11) * 130; cloud(g, x, y, '#ffffff'); cloud(g, x + 20, y + 6, '#ffffff'); } for (const [x, y, c] of [[90, 70, '#e07a8b'], [330, 40, '#e6b34e'], [560, 100, '#7aa7d9']]) { disc(c, x, y, 13, g); R('#fff8ea', x - 2, y - 12, 4, 25, g); R('#8b5d3b', x - 4, y + 20, 9, 7, g); R('#8b5d3b', x - 6, y + 11, 1, 9, g); R('#8b5d3b', x + 6, y + 11, 1, 9, g); } })],
  [.45, layer(g => { for (let i = 0; i < 9; i++) { const x = i * 72, y = 196 + hash(i + 2) * 12; disc('#f6fcff', x + 12, y, 18, g); disc('#f6fcff', x + 44, y + 5, 22, g); } R('#f6fcff', 0, 208, LW, 16, g); })]]), skies = TH.map(t => { const c = document.createElement('canvas'); c.width = 1; c.height = VH; const g = c.getContext('2d'); const q = g.createLinearGradient(0, 0, 0, 190); q.addColorStop(0, t.sky[0]); q.addColorStop(1, t.sky[1]); g.fillStyle = q; g.fillRect(0, 0, 1, VH); return c; });
function backdrop(th, cx, al = 1) { ctx.globalAlpha = al; ctx.drawImage(skies[th], 0, 0, VW, VH); for (const [k, c] of BG[th]) { const x = -Math.round(cx * k) % LW; ctx.drawImage(c, x, 0); if (x + LW < VW) ctx.drawImage(c, x + LW, 0); } ctx.globalAlpha = 1; }

// ---- 地形 ----
const O = '#43302f';
function tiles(w, cam) {
  const a = Math.floor(cam / T) - 1;
  const r0 = Math.floor(camY / T);
  for (let c = a; c < a + 28; c++) for (let r = Math.min(0, r0); r < Math.min(N.H, r0 + 16); r++) {
    const k = N.tile(w, c, r); if (k === ' ' || c < 0) continue; const x = c * T - cam, y = r * T, t = TH[w.th[Math.min(c, w.th.length - 1)] || 0], at = (i, j) => N.tile(w, c + i, r + j);
    if (k === '#') {
      const ab = at(0, -1), up = ab !== '#' && ab !== '/' && ab !== '\\'; R(t.fill, x, y, 16, 16); R(t.dk, x + (r % 2 ? 0 : 8), y + 8, 1, 8); R(t.dk, x, y + 15, 16, 1);
      if (hash(c * 31 + r) > .6) R(t.dk, x + 4, y + 5, 4, 1);
      if (up) { R(O, x, y, 16, 1); R(t.hi, x, y + 1, 16, 2); R(t.top, x, y + 3, 16, 4); R(t.dk, x, y + 7, 16, 1); }
      if (at(-1, 0) !== '#') R(O, x, y, 1, 16); if (at(1, 0) !== '#') R(O, x + 15, y, 1, 16);
    } else if (k === '=') {
      R(t.b1, x, y, 16, 16); R(t.b3, x + 1, y + 1, 14, 1); R(t.b2, x, y + 14, 16, 2); R(t.b2, x + 15, y, 1, 16); if ((c + r) % 3 === 0) { R(t.b2, x + 5, y + 5, 5, 5); R(t.b3, x + 6, y + 6, 3, 3); }
      if (r > 0 && at(0, -1) !== '=') R(O, x, y, 16, 1); if (at(0, 1) !== '=' && at(0, 1) !== '#') R(O, x, y + 15, 16, 1); if (at(-1, 0) !== '=') R(O, x, y, 1, 16); if (at(1, 0) !== '=') R(O, x + 15, y, 1, 16);
    } else if (k === 'S') {
      R(O, x, y, 16, 16); R('#d9b98a', x + 1, y, 14, 16); for (let j = 0; j < 16; j += 4) { R('#b08a5c', x + 1, y + j, 14, 1); R('#ecd3a8', x + 2, y + j + 1, 9, 1); } if (at(0, -1) !== 'S') { R(O, x - 1, y, 18, 6); R('#d8736b', x, y + 1, 16, 4); R('#eb9a90', x, y + 1, 16, 1); }
    } else if (k === '1' || k === '2') {
      const on = N.blinkOn(w, k), left = N.BLINK - w.t % N.BLINK, [A, D] = k === '1' ? ['#f08d95', '#c25562'] : ['#7db4e6', '#4a7cb5'], L = at(-1, 0) !== k, E = at(1, 0) !== k;
      if (on && !(left < 26 && (w.t >> 2) % 2)) { R(O, x, y, 16, 9); R(A, x + (L ? 1 : 0), y + 1, 16 - (L ? 1 : 0) - (E ? 1 : 0), 7); R('#fff8ea', x + (L ? 1 : 0), y + 1, 16 - (L ? 1 : 0) - (E ? 1 : 0), 1); R(D, x, y + 6, 16, 2); R('#ffe06a', x + 7, y + 3, 2, 2); } else { for (let i = 0; i < 16; i += 4) R(A, x + i, y, 2, 1), R(A, x + i, y + 8, 2, 1); if (L) R(A, x, y, 1, 9); if (E) R(A, x + 15, y, 1, 9); }
    } else if (k === '3' || k === '4' || k === 'T') {   // 跳ぶと入れかわる板と、タイマーの足場
      const on = k === 'T' ? N.timed(w) && !(w.tm.t + w.tm.d - w.t < 70 && (w.t >> 2) % 2) : w.jf % 2 === (k === '3' ? 0 : 1), [A, D] = k === '3' ? ['#ef8f5a', '#b85f35'] : k === '4' ? ['#5fb8a8', '#35786c'] : ['#ffd95e', '#c98f2a'];
      if (on) { R(O, x, y, 16, 8); R(A, x, y + 1, 16, 6); R('#fff8ea', x, y + 1, 16, 1); R(D, x, y + 5, 16, 2); if (k !== 'T') { R('#fff8ea', x + 5, y + 3, 6, 1); R('#fff8ea', x + 7, y + 2, 2, 3); } } else { R(A, x + 1, y + 3, 4, 1); R(A, x + 9, y + 3, 4, 1); R(A, x + 1, y + 6, 4, 1); R(A, x + 9, y + 6, 4, 1); }
    } else if (k === 'o' || k === 'q') {   // スイッチで入れかわる積み木
      const on = (k === 'o') === !w.sw, [A, D, H] = k === 'o' ? ['#e06262', '#a33f45', '#ff9a8f'] : ['#4f8fd0', '#32639a', '#9cc8f0'];
      if (on) { R(O, x, y, 16, 16); R(A, x + 1, y + 1, 14, 14); R(H, x + 1, y + 1, 14, 2); R(D, x + 1, y + 13, 14, 2); if (k === 'o') disc(H, x + 8, y + 8, 3); else { R(H, x + 5, y + 5, 6, 6); R(A, x + 7, y + 7, 2, 2); } } else { for (let i = 0; i < 16; i += 5) { R(A, x + i, y, 3, 1); R(A, x + i, y + 15, 3, 1); R(A, x, y + i, 1, 3); R(A, x + 15, y + i, 1, 3); } }
    } else if (k === 'L') {
      if (N.opened(w, c)) { R('#c98f5a', x + 13, y, 3, 16); continue; } R(O, x, y, 16, 16); R('#b9784a', x + 1, y, 14, 16); R('#d99a68', x + 2, y, 2, 16); R('#8b5636', x + 8, y, 1, 16); if (at(0, 1) === '#') { const ids = w.lock[c] || []; ids.forEach((q, i) => disc(w.st[q] ? '#ffe06a' : '#6b4630', x + 8, y - 28 + i * 10, 3)); }
    } else if (k === 'i') { R('#a8d8e8', x, y, 16, 16); R(O, x, y, 16, 1); R('#ffffff', x, y + 1, 16, 2); R('#d8f3fa', x, y + 3, 16, 4); const q = (c * 7) % 11; R('#ffffff', x + q, y + 9, 4, 1); R('#ffffff', x + q - 2, y + 11, 4, 1); R('#7fb8cf', x, y + 14, 16, 2); }
    else if (k === '>' || k === '<') { R(O, x, y, 16, 16); R('#6b7480', x, y + 1, 16, 6); R('#444b55', x, y + 8, 16, 7); const m = (w.t >> 1) % 8 * (k === '>' ? 1 : -1); for (let i = -8; i < 24; i += 8) for (let q = 0; q < 5; q++) { const X = i + m + (k === '>' ? (q < 3 ? q : 4 - q) : (q < 3 ? 2 - q : q - 2)); if (X >= 0 && X < 15) R('#ffe06a', x + X, y + 2 + q, 2, 1); } disc('#8d96a3', x + 8, y + 11, 2); }
    else if (k === 'z') { // いばらの茂み。となりとつながり、外側にだけトゲが出る
      const u = at(0, -1) === 'z' || r === 0, d = at(0, 1) === 'z', l = at(-1, 0) === 'z', e = at(1, 0) === 'z', x0 = l ? 0 : 3, x1 = e ? 16 : 13, y0 = u ? 0 : 3, y1 = d ? 16 : 13, S = '#f3ead0';
      R('#2f4a33', x + x0, y + y0, x1 - x0, y1 - y0); for (let i = 0; i < 5; i++) { const h = hash(c * 17 + r * 31 + i * 5), h2 = hash(c * 5 + r * 11 + i * 9); R(i % 2 ? '#4f7d49' : '#3f6640', x + x0 + Math.floor(h * (x1 - x0 - 4)), y + y0 + Math.floor(h2 * (y1 - y0 - 2)), 4, 2); }
      if (hash(c * 7 + r * 13) > .8) { R('#e88a9a', x + 6, y + 6, 4, 4); R('#ffe06a', x + 7, y + 7, 2, 2); }
      for (const i of [2, 7, 12]) { if (!u) { R(O, x + i, y, 3, 4); R(S, x + i + 1, y, 1, 4); } if (!d) { R(O, x + i, y + 12, 3, 4); R(S, x + i + 1, y + 12, 1, 4); } if (!l) { R(O, x, y + i, 4, 3); R(S, x, y + i + 1, 4, 1); } if (!e) { R(O, x + 12, y + i, 4, 3); R(S, x + 12, y + i + 1, 4, 1); } } }
    else if (k === '-') { R(O, x, y, 16, 6); R(t.b3, x, y + 1, 16, 2); R(t.b1, x, y + 3, 16, 2); if (at(-1, 0) !== '-') R(t.b2, x + 2, y + 6, 2, 5); if (at(1, 0) !== '-') R(t.b2, x + 12, y + 6, 2, 5); }
    else if (k === '~') { const f = Math.floor(w.t / 14) + c, up = at(0, -1) !== '~'; R('#4a93c8', x, y, 16, 16); R('#3b7db3', x, y + 10, 16, 6); if (up) { R('#d8f3fa', x, y + (f % 2), 8, 2); R('#d8f3fa', x + 8, y + (f % 2 ? 0 : 1), 8, 2); R('#7cc0e4', x, y + 3, 16, 1); } }
    else if (k === '/' || k === '\\') { for (let i = 0; i < 16; i++) { const h = k === '/' ? 15 - i : i; R(t.fill, x + i, y + h, 1, 16 - h); R(O, x + i, y + h, 1, 1); R(t.hi, x + i, y + h + 1, 1, 2); R(t.top, x + i, y + h + 3, 1, 3); } }
    else if (k === 'P') { R('#8b5d3b', x + 1, y, 14, 16); R('#fdf6e4', x + 3, y, 10, 16); R('#c99e6e', x + 7, y, 1, 16); R('#c99e6e', x + 3, y + 7, 10, 1); if (at(0, -1) !== 'P') R(O, x, y, 16, 2); if (at(0, 1) !== 'P') R('#8b5d3b', x + 1, y + 13, 14, 3); }
    else if (k === 'K') { R(t.b1, x, y, 16, 16); R(O, x, y, 16, 1); R(t.b3, x, y + 1, 16, 2); R(O, x, y + 15, 16, 1); for (const [i, j, a, b] of [[7, 3, 1, 4], [8, 6, 4, 1], [4, 7, 4, 1], [4, 7, 1, 4], [11, 7, 1, 5], [8, 9, 1, 4], [13, 3, 1, 3]]) R(O, x + i, y + j, a, b); }
    else if (k === 'x') { R(O, x + 3, y + 1, 10, 11); R('#6aa35b', x + 4, y + 2, 8, 9); R('#8dc476', x + 5, y + 2, 2, 9); R('#f7ecc8', x + 1, y + 4, 3, 1); R('#f7ecc8', x + 12, y + 6, 3, 1); R('#f7ecc8', x + 7, y - 1, 1, 3); R('#f7ecc8', x + 9, y + 5, 1, 2); R('#ef8fa0', x + 9, y, 3, 3); R(O, x + 2, y + 10, 12, 6); R('#d0764f', x + 3, y + 11, 10, 4); }
    else if (k === 'B') { const s = w.crumb[c * 100 + r]; if (s !== undefined && w.t - s > 34) continue; const j = s !== undefined && !calm ? (w.t >> 1) % 2 : 0, d = s !== undefined ? Math.min(3, (w.t - s) >> 3) : 0; R(O, x + j, y + d, 16, 16 - d); R('#d9ab72', x + 1 + j, y + 1 + d, 14, 14 - d); R('#efcb96', x + 1 + j, y + 1 + d, 14, 3); R('#b98650', x + 7 + j, y + 1 + d, 2, 14 - d); }
  }
}
function wave(x, y0, y1, c, t) { for (let y = y0; y < y1; y += 4) R(c, x + Math.sin(y * .2 + t * .3) * 2, y, 2, 3); }
const vehAt = (w, x) => w.vz.find(z => x >= z.a && x < z.b)?.k;
function rails(w, cam) {
  for (const g of w.rail) {
    if (g.x1 - cam < -20 || g.x0 - cam > VW + 20) continue; const st = w.st[g.id], d = g.trig === null || st === undefined ? 0 : w.t - st, off = d > 24 ? (d - 24) ** 2 * .12 : 0; if (off > 260) continue; const j = d && d <= 24 && !calm ? (w.t % 2 ? 1 : -1) : 0, car = vehAt(w, g.x0) === 'car', warn = g.trig !== null;
    for (let X = g.x0; X < g.x1; X += 2) { const sx = X - cam; if (sx < -4 || sx > VW) continue; const y = Math.round(g.y0 + (g.y1 - g.y0) * (X - g.x0) / (g.x1 - g.x0) + off + j), n = (X - g.x0) % 16;
      if (car) { R(O, sx, y, 2, 12); R(warn ? '#c98f5a' : '#6b7480', sx, y + 1, 2, 9); R('#a9b3bf', sx, y + 1, 2, 1); if (n < 8) R('#ffe9a8', sx, y + 5, 2, 1); } else { if (n < 6) { R(O, sx, y + 3, 2, 6); R(warn ? '#d98873' : '#a86b42', sx, y + 4, 2, 4); } R(O, sx, y, 2, 4); R(warn ? '#f0b13e' : '#c3ccd1', sx, y + 1, 2, 2); }
      if (!warn && X % 64 < 2) { R(O, sx, y + 9, 4, 240); R('#8b5d3b', sx + 1, y + 9, 2, 240); }
    }
  }
}
function wheel(x, y, c) { disc(O, x, y, 4); disc(c, x, y, 2); const a = W.t * .5; R('#fff', x + Math.cos(a) * 2, y + Math.sin(a) * 2, 1, 1); }
function vehicle(x, f) {
  const p = W.p, k = p.veh; ctx.save(); ctx.translate(x, Math.round(k === 'plane' ? p.y + 8 : f)); ctx.rotate(k === 'plane' ? Math.max(-.35, Math.min(.35, p.vy * .13)) : p.g ? Math.atan(p.sl) : Math.max(-.25, Math.min(.3, p.vy * .05)));
  if (k === 'plane') {
    CAT.draw(ctx, 'idle', (W.t >> 4) % 4, -2, 5, 1, wear); R(O, -17, 0, 34, 11); R('#d9ab72', -16, 1, 32, 9); R('#efcb96', -16, 1, 32, 2); R('#b98650', -1, 3, 2, 7); R(O, -21, -7, 8, 10); R('#e06262', -20, -6, 6, 8); R(O, -9, 5, 18, 5); R('#e06262', -8, 6, 16, 3); R(O, 17, 3, 3, 4); const q = (W.t >> 1) % 2; R('#ffffffcc', 20, q ? -5 : 0, 2, q ? 20 : 10);
    if (key.j && W.t % 3 === 0) parts.push({ x: p.x - 20, y: p.y + 14, vx: -1, vy: .3, l: 14, c: '#fff8ea', s: 2 });
  } else if (k === 'cart') { CAT.draw(ctx, p.melt ? 'melt' : p.g ? 'idle' : 'jump', p.melt ? 0 : (W.t >> 4) % 4, 0, p.melt ? -5 : -7, 1, wear); R(O, -17, -13, 34, 11); R('#8a6a9a', -16, -12, 32, 9); R('#b592c6', -16, -12, 32, 2); for (const i of [-11, 0, 11]) R('#5f4570', i, -10, 2, 7); wheel(-9, -2, '#c3ccd1'); wheel(9, -2, '#c3ccd1'); }
  else { CAT.draw(ctx, 'idle', (W.t >> 4) % 4, -3, -7, 1, wear); R(O, -19, -13, 38, 11); R('#e06262', -18, -12, 36, 9); R('#ff9a8f', -18, -12, 36, 2); R('#a33f45', -18, -5, 36, 2); R('#ffe06a', 16, -10, 3, 4); R('#bfe6ee', 9, -18, 2, 6); wheel(-10, -2, '#fff8ea'); wheel(10, -2, '#fff8ea'); if (p.run) { R('#ffb35c', -26 - W.t % 4, -8, 7, 3); R('#ffe06a', -23, -7, 4, 1); } }
  ctx.restore();
}
function ents(w, cam, front) {
  for (const e of w.ents) {
    if (e.r - cam < -40 || e.l - cam > VW + 40) continue; const b = N.pos(e, w.t, w), f = w.t;
    if (front !== (e.k === 'spr' || e.k === 'pot' || e.k === 'crow' || e.k === 'shut' || e.k === 'spin' || e.k === 'drop')) continue;
    if ('l' in e && ['mouse', 'kuri', 'ball', 'crow'].includes(e.k) && !N.alive(w, e)) { const d = w.t - w.dead[e.i]; if (d < 34 && e.k !== 'ball') { const q = N.pos(e, w.dead[e.i], w), x = q.x - cam, y = q.y - d * 1.6 + d * d * .12; R(O, x - 7, y + 3, 14, 7); R({ mouse: '#c9ced3', kuri: '#8f6238', crow: '#3a3950' }[e.k], x - 6, y + 4, 12, 5); R(O, x - 3, y + 5, 2, 2); R(O, x + 2, y + 5, 2, 2); } continue; }
    if (e.k === 'mouse') { const x = Math.round(b.x - cam), y = b.y, s = b.dir; R(O, x - 7, y + 1, 14, 9); R('#c9ced3', x - 6, y + 2, 12, 6); R('#eef1f3', x - 5, y + 2, 9, 2); disc(O, x + s * 3, y, 3); disc('#f4a9a8', x + s * 3, y, 2); R(O, x + s * 5, y + 4, 2, 2); R('#ee8f93', x + s * 7 - 1, y + 6, 2, 2); R(O, x - 5 + (f >> 3) % 2, y + 9, 3, 1); R(O, x + 2 + (f >> 3) % 2, y + 9, 3, 1); const g = (f >> 2) % 4; R('#ffd95e', x - s * 9 - (g % 2 ? 1 : 2), y + 3 - (g % 2 ? 2 : 0), g % 2 ? 2 : 5, g % 2 ? 6 : 2); }
    if (e.k === 'kuri') { const x = Math.round(b.x - cam), y = b.y; for (let i = 0; i < 9; i++) { const a = Math.PI + i / 8 * Math.PI; for (let q = 6; q < 11; q++) R(q > 8 ? O : '#6b7f35', x + Math.cos(a) * q, y + 7 + Math.sin(a) * q, 1, 1); } disc(O, x, y + 4, 7); disc('#8a9c46', x, y + 4, 6); R('#a9bb62', x - 4, y, 5, 2); R('#fff', x - 4, y + 3, 3, 3); R('#fff', x + 2, y + 3, 3, 3); R(O, x - 3 + (b.dir > 0), y + 4, 1, 2); R(O, x + 2 + (b.dir > 0), y + 4, 1, 2); R(O, x - 4, y + 2, 3, 1); R(O, x + 2, y + 2, 3, 1); }
    if (e.k === 'ball') { const x = Math.round(b.x - cam), y = Math.round(b.y); R('#fff8ea', x, y + 8, 1, 9); disc(O, x, y, 9); disc('#f47f5f', x, y, 8); disc('#ff9d7a', x - 1, y - 2, 5); R('#fff', x - 4, y - 6, 3, 2); R(O, x + 9, y - 5, 5, 10); R('#f8b19a', x + 9, y - 4, 4, 8); R('#fff', x - 6, y - 2, 4, 4); R(O, x - 5, y - 1, 2, 3); R(O, x - 8, y + 3, 3, 1); R('#fff8ea', x - 2, y + 2, 4, 3); }
    if (e.k === 'leap' && N.alive(w, e)) { const x = Math.round(e.x - cam), y = Math.round(b.y); if (!b.on) { if ((f >> 3) % 2) R('#d8f3fa', x - 4, 191, 8, 2); } else { const s = b.up ? 1 : -1; disc(O, x, y, 7); disc('#5f9fd0', x, y, 6); R('#d9eefa', x - 3, y + (s > 0 ? 1 : -4), 6, 3); R(O, x - 12, y - 2, 8, 5); R('#a9d4ee', x - 11, y - 1, 7, 3); R(O, x + 5, y - 2, 8, 5); R('#a9d4ee', x + 5, y - 1, 7, 3); R('#fff', x - 4, y - 4 * s - 1, 3, 3); R('#fff', x + 2, y - 4 * s - 1, 3, 3); R(O, x - 3, y - 4 * s, 1, 1); R(O, x + 3, y - 4 * s, 1, 1); } }
    if (e.k === 'bee' && N.alive(w, e)) { const x = Math.round(b.x - cam), y = Math.round(b.y), s = b.dir; if (e.R > 4) for (let i = 0; i < 12; i++) R('#ffffff55', e.x - cam + Math.cos(i * .524) * e.R, e.y + Math.sin(i * .524) * e.R, 1, 1); R('#ffffffcc', x - 4, y - 10 - (f >> 1) % 2, 4, 6); R('#ffffffcc', x + 1, y - 10 - (f >> 1) % 2, 4, 6); disc(O, x, y, 7); disc('#ffd23e', x, y, 6); R(O, x - 3, y - 5, 2, 11); R(O, x + 1, y - 6, 2, 12); R('#fff', x + s * 5 - 1, y - 3, 3, 3); R(O, x + s * 6, y - 2, 1, 2); R(O, x - s * 9, y, 3, 1); }
    if (e.k === 'burr' && N.alive(w, e)) { const x = Math.round(b.x - cam), y = Math.round(b.y); disc(O, x, y - 19, 7); disc('#c78fd0', x, y - 19, 6); R('#fff', x - 3, y - 23, 2, 2); R('#fff8ea', x, y - 12, 1, 5); for (let i = 0; i < 14; i++) { const a = i * .45; R(i % 2 ? O : '#6b7f35', x + Math.cos(a) * 8, y + Math.sin(a) * 8, 2, 2); } disc(O, x, y, 6); disc('#8a9c46', x, y, 5); R('#fff', x - 4, y - 2, 3, 3); R('#fff', x + 1, y - 2, 3, 3); R(O, x - 3, y - 1, 1, 2); R(O, x + 2, y - 1, 1, 2); }
    if (e.k === 'bell') { const x = Math.round(e.x - cam), y = e.y + (w.st[e.i] && !calm ? (f % 4 < 2 ? 1 : -1) : 0), c = w.sw ? '#4f8fd0' : '#e06262'; R(O, x, 0, 1, y - 8); disc(O, x, y, 8); disc(c, x, y, 7); disc('#ffe06a', x, y, 5); R(O, x - 4, y + 1, 9, 1); R(O, x - 1, y + 2, 2, 3); R('#fff', x - 3, y - 3, 3, 2); }
    if (e.k === 'btn') { const x = e.x - cam, y = e.y, on = N.timed(w), n = on ? Math.ceil((w.tm.t + w.tm.d - f) / 60) : 0; R(O, x + 1, y - (on ? 3 : 7), 14, on ? 3 : 7); R('#e06262', x + 2, y - (on ? 2 : 6), 12, on ? 2 : 5); if (!on) R('#ff9a8f', x + 2, y - 6, 12, 1); if (on) text('のこり ' + n, VW / 2, 40, { al: 'c', size: 14, col: n < 2 ? '#ff8f7a' : '#ffe06a', out: O }); }
    if (e.k === 'key' && !w.st[e.i]) { const x = Math.round(e.x - cam), y = Math.round(e.y + Math.sin(f * .08 + e.i) * 2); disc(O, x, y, 6); disc('#ffd23e', x, y, 5); R('#fff3a8', x - 3, y - 3, 3, 2); R(O, x - 3, y + 1, 7, 1); R(O, x, y + 2, 1, 3); R('#e06262', x - 4, y - 7, 9, 2); }
    if (e.k === 'kine') { const x = Math.round(b.x - cam) + (b.shake && !calm ? (f % 2 ? 1 : -1) : 0), y = Math.round(b.y); R('#8b5d3b', x + 13, 0, 6, y); R('#b9784a', x + 14, 0, 2, y); R(O, x, y, 32, 24); R('#d9a56c', x + 1, y + 1, 30, 22); R('#f0c891', x + 1, y + 1, 30, 3); R('#a8733f', x + 1, y + 19, 30, 4); for (const i of [7, 21]) { R('#fff', x + i, y + 9, 4, 4); R(O, x + i + 1, y + 10 + (b.fall ? 1 : 0), 2, 2); R(O, x + i - (i < 9 ? 0 : 1), y + 7, 5, 1); } R(O, x + 13, y + 15, 6, 1); }
    if (e.k === 'duck') { const x = Math.round(b.x - cam), y = Math.round(b.y); disc(O, x + 14, y + 7, 9); R(O, x, y, 28, 11); R('#ffd95e', x + 1, y + 1, 26, 9); R('#fff0a8', x + 1, y + 1, 26, 2); disc('#ffd95e', x + 14, y + 7, 8); R(O, x + 24, y - 8, 9, 9); R('#ffd95e', x + 25, y - 7, 7, 8); R(O, x + 29, y - 5, 2, 2); R('#f08a3c', x + 32, y - 3, 4, 3); }
    if (e.k === 'bal') { const x = Math.round(b.x - cam), y = Math.round(b.y), X = e.o - cam; if (e.s > 0) { R(O, x + 15, 24, X - x + 2, 3); R('#c98f5a', x + 15, 25, X - x + 2, 1); disc(O, x + 16, 25, 5); disc('#c98f5a', x + 16, 25, 3); disc(O, X + 16, 25, 5); disc('#c98f5a', X + 16, 25, 3); } R('#f4e6cd', x + 15, 28, 1, y - 28); R(O, x, y, 32, 9); R('#c78fd0', x + 1, y + 1, 30, 7); R('#ecc4f2', x + 1, y + 1, 30, 2); R('#95609e', x + 1, y + 6, 30, 2); }
    if (e.k === 'whl') { const x = Math.round(b.x - cam), y = Math.round(b.y), X = e.x - cam; for (let i = 0; i < 14; i++) R('#fff8ea99', X + (x + 16 - X) * i / 14, e.y + (y - e.y) * i / 14, 2, 2); if (e.hub) { disc(O, X, e.y, 5); disc('#ffe06a', X, e.y, 4); } R(O, x, y, 32, 10); R(['#e07a8b', '#7aa7d9', '#8ac763'][e.i % 3], x + 1, y + 1, 30, 8); R('#ffffff99', x + 1, y + 1, 30, 2); }
    if (e.k === 'rope') { const X = e.x - cam; for (let i = 0; i < e.L; i += 2) R(i % 8 < 4 ? '#e8c987' : '#b98650', X + (b.x - e.x) * i / e.L - 1, b.y * i / e.L, 3, 2); const x = b.x - cam; disc(O, x, b.y, 5); disc('#e06262', x, b.y, 4); R('#ff9a8f', x - 2, b.y - 3, 3, 2); }
    if (e.k === 'box') { const x = Math.round(e.x - cam), y = e.y, me = w.p.hang === e.i + 1; for (let i = 2; i < 6; i++) disc(me ? '#ffe06a' : '#fff8ea', x + Math.cos(b.a) * (10 + i * 5), y + Math.sin(b.a) * (10 + i * 5), i === 5 ? 2 : 1); if (me) { for (const i of [-1, 1]) { R(O, x + i * 5 - 3, y - 15, 6, 5); R('#a98f7a', x + i * 5 - 2, y - 14, 4, 5); } } R(O, x - 11, y - 10, 22, 20); R('#d9ab72', x - 10, y - 9, 20, 18); R('#efcb96', x - 10, y - 9, 20, 4); R('#b98650', x - 1, y - 9, 2, 18); if (me) { R(O, x - 6, y - 2, 2, 3); R(O, x + 4, y - 2, 2, 3); } }
    if (e.k === 'gho') { const x = Math.round(b.x - cam), y = Math.round(b.y + Math.sin(f * .07) * 2), d = b.dir || -1; ctx.globalAlpha = b.on ? .95 : .55; disc(O, x, y, 9); disc('#f4f1ff', x, y, 8); for (const i of [-6, 0, 6]) disc('#f4f1ff', x + i, y + 7, 2); R(O, x - 8, y - 11, 4, 5); R(O, x + 4, y - 11, 4, 5); R('#f4f1ff', x - 7, y - 10, 2, 5); R('#f4f1ff', x + 5, y - 10, 2, 5); if (b.on) { R(O, x + d * 3 - 3, y - 3, 2, 4); R(O, x + d * 3 + 2, y - 3, 2, 4); R('#d8434a', x + d * 3 - 2, y + 3, 5, 3); } else { R(O, x - 5, y - 1, 4, 1); R(O, x + 2, y - 1, 4, 1); } ctx.globalAlpha = 1; }
    if (e.k === 'gun') { const X = e.x1 - cam; R(O, X - 2, e.y - 8, 20, 16); R('#8b5d3b', X - 1, e.y - 7, 18, 14); R('#2a1f2e', X - 1, e.y - 4, 6, 8); for (const q of b) if (N.alive(w, { k: 'plane', i: q.i })) { const x = Math.round(q.x - cam), y = Math.round(q.y); for (let i = 0; i < 9; i++) { const h = Math.ceil(i / 2); R(O, x - 10 + i * 2, y - h - 1, 2, h * 2 + 2); } for (let i = 1; i < 9; i++) { const h = Math.ceil(i / 2); R(i < 5 ? '#ffffff' : '#dbe6f2', x - 10 + i * 2, y - h, 2, h * 2); } R('#9fb4cc', x - 6, y, 13, 1); } }
    if (e.k === 'gust') { const n = 26; if (b.on || b.warn) for (let i = 0; i < n; i++) { const x = ((hash(i) * VW + f * e.dir * (4 + hash(i + 7) * 3)) % VW + VW) % VW; if (x + cam < e.l || x + cam > e.r) continue; R(b.on ? '#ffffffcc' : '#ffffff55', x, 24 + hash(i + 40) * 150, b.on ? 18 : 7, 1); } }
    if (e.k === 'moon') { for (let i = 0; i < 18; i++) { const x = e.l + hash(i + e.i) * (e.r - e.l) - cam, y = 190 - (f * (.2 + hash(i + 3) * .3) + hash(i + 9) * 200) % 190; R(i % 3 ? '#fff6cf99' : '#b9c8ff99', x, y, 2, 2); } }
    if (e.k === 'snk') { const n = N.snakeAt(w, e), go = w.trig[e.i] !== undefined; for (const i in e.at) { const q = e.at[i], [c, k] = e.cells[q], x = c * T - cam, y = k * T; if (x < -16 || x > VW) continue; if (q > n - e.L && q <= n) { R(O, x, y, 16, 13); const h = q === n; R(q % 2 ? '#e9a15e' : '#f3bd7c', x, y + 1, 16, 11); R('#ffe0b0', x, y + 1, 16, 2); if (h) { R(O, x + 9, y + 4, 2, 3); R(O, x + 13, y + 4, 2, 3); } } else if (q > n) R('#ffffff66', x + 7, y + 5, 2, 2); } if (!go) text('のってね', e.cells[2][0] * T - cam, e.cells[0][1] * T - 34 + Math.sin(f * .1) * 2, { al: 'c', col: '#fff', out: O }); }
    if (e.k === 'cuke') { const x = e.x - cam, y = e.y; R(O, x + 1, y - 7, 14, 7); R('#5f9e46', x + 2, y - 6, 12, 5); R('#8ac763', x + 3, y - 6, 10, 1); R('#3f7a35', x + 5, y - 4, 1, 1); R('#3f7a35', x + 9, y - 3, 1, 1); R('#f3d65f', x + 13, y - 5, 2, 2); }
    if (e.k === 'vac') { const x = b.x - cam, y = b.y; R(O, x + 1, y, 22, 9); R('#eef1f2', x + 2, y + 1, 20, 4); R('#b6c0c6', x + 2, y + 5, 20, 3); R(O, x + 4, y + 9, 3, 1); R(O, x + 17, y + 9, 3, 1); R((f >> 4) % 2 ? '#62d18b' : '#d7f5e0', x + 11, y + 2, 2, 2); const s = b.dir > 0 ? x + 18 : x + 3; R('#e06262', s, y + 5, 3, 2); }
    if (e.k === 'bask') { const x = b.x - cam, y = b.y; { const t0 = Math.max(Math.min(0, Math.round(camY)), w.tall ? Math.round(y) - 150 : 0); R('#ffffff99', x + 15, t0, 1, y - 9 - t0); } R(O, x + 4, y - 9, 24, 1); R('#c79a63', x + 4, y - 8, 1, 8); R('#c79a63', x + 27, y - 8, 1, 8); R(O, x, y, 32, 12); R('#dcb37a', x + 1, y + 1, 30, 10); for (let i = 0; i < 7; i++) R('#b98c55', x + 3 + i * 4, y + 4, 2, 6); R('#f0d2a0', x + 1, y + 1, 30, 2); }
    if (e.k === 'yarn') { const X = e.x1 - cam; R(O, X - 14, e.y - 26, 26, 26); R('#c98f5a', X - 13, e.y - 25, 24, 24); R('#8b5d3b', X - 13, e.y - 19, 16, 18); R('#e2b27c', X - 13, e.y - 25, 24, 2); for (const q of b) { const x = q.x - cam, y = q.y, c = ['#e07a8b', '#7aa7d9', '#e6b34e'][Math.floor((f * e.v - q.s) / 97 % 3 + 3) % 3]; disc(O, x, y, 8); disc(c, x, y, 7); const a = -q.s / 8; for (let i = -1; i < 2; i++) for (let k = -5; k < 6; k++) { const u = Math.cos(a) * k - Math.sin(a) * (i * 3), v = Math.sin(a) * k + Math.cos(a) * (i * 3); if (u * u + v * v < 40) R('#ffffff88', x + u, y + v, 1, 1); } R(c, x + 8, y + 7, 9, 1); } }
    if (e.k === 'train') { const x = Math.round(b.x - cam), y = Math.round(b.y); for (let i = 0; i < e.pts.length - 1; i++) { const [p0, p1] = [e.pts[i], e.pts[i + 1]]; for (let X = p0[0]; X < p1[0] + (i === e.pts.length - 2 ? 48 : 0); X += 4) { const sx = X - cam; if (sx < -8 || sx > VW) continue; const Y = p0[1] + (p1[1] - p0[1]) * Math.min(1, (X - p0[0]) / (p1[0] - p0[0])) + 15; R('#8b5d3b', sx, Y + 1, 2, 5); R(O, sx, Y, 4, 2); } }
      const q = b.run && !calm ? (w.t >> 2) % 2 : 0; R(O, x, y - q, 48, 13); R('#e06262', x + 1, y + 1 - q, 46, 11); R('#ff9a8f', x + 1, y + 1 - q, 46, 2); R('#fff8ea', x + 1, y + 7 - q, 46, 2); for (const i of [6, 18, 30]) { R(O, x + i, y + 3 - q, 8, 5); R('#bfe6ee', x + i + 1, y + 4 - q, 6, 3); } R('#ffe06a', x + 43, y + 5 - q, 4, 4); for (const i of [6, 16, 30, 40]) { disc(O, x + i, y + 13, 3); disc('#8d96a3', x + i, y + 13, 1); } if (!b.run && w.trig[e.i] === undefined) text('のってね', x + 24, y - 40 + Math.sin(w.t * .1) * 2, { al: 'c', col: '#fff', out: O }); }
    if (e.k === 'spin') { const x = e.x - cam, y = e.y; for (let k = 0; k < e.n; k++) { const q = b[k * b.length / e.n]; for (let i = 0; i < 12; i++) R('#fff8ea', x + (q.x - e.x) * i / 12, y + (q.y - e.y) * i / 12, 1, 1); } for (const q of b) { disc(O, q.x - cam, q.y, 6); disc('#e07a8b', q.x - cam, q.y, 5); R('#ffd0d8', q.x - cam - 3, q.y - 3, 3, 1); R('#b04c60', q.x - cam - 2, q.y + 2, 5, 1); } disc(O, x, y, 4); disc('#c98f5a', x, y, 3); }
    if (e.k === 'drop') { if (b.on) { const x = Math.round(b.x - cam) + (b.shake ? (w.t % 2 ? 1 : -1) : 0), y = Math.round(b.y); R(O, x - 7, y - 5, 14, 12); R('#d0764f', x - 6, y - 4, 12, 10); R('#eb9a72', x - 6, y - 4, 12, 3); disc('#5f9e46', x, y - 8, 4); if (w.trig[e.i] === undefined) text('！', x, y + 8, { al: 'c', col: '#ffe06a', out: O }); } }
    if (e.k === 'mata') { const x = Math.round(b.x - cam), y = Math.round(b.y); if (N.alive(w, e)) { const g = (w.t >> 3) % 8; for (let i = 0; i < 4; i++) { const a = i * 1.57 + w.t * .04; R('#ffe9a8', x + Math.cos(a) * 11, y + Math.sin(a) * 11, 2, 2); } disc(O, x, y, 7); disc('#7fbd5e', x, y, 6); R('#a9dc84', x - 3, y - 4, 4, 2); R('#fff', x - 2, y - 1, 5, 5); R('#ffe06a', x, y + 1, 1, 1); R(O, x, y - 10, 1, 4); R('#5f9e46', x + 1, y - 10, 4, 2); } else for (let i = 0; i < 8; i++) R('#ffffff88', x + Math.cos(i * .785) * 7, y + Math.sin(i * .785) * 7, 1, 1); }
    if (e.k === 'fan') { const x = e.x - cam, y = e.y; R(O, x + 2, y - 8, 28, 8); R('#dfe7ea', x + 3, y - 7, 26, 6); for (let i = 0; i < 4; i++) R('#7e97a5', x + 5 + (i * 7 + (f >> 1)) % 24, y - 6, 3, 3); if (y > 200) { R(O, x + 4, y, 4, 40); R(O, x + 24, y, 4, 40); } for (let i = 0; i < 7; i++) { const u = (f * 1.8 + i * 37) % (y - e.top); ctx.globalAlpha = .75 * (1 - u / (y - e.top)); R('#ffffff', x + 3 + (i * 11) % 26, y - 10 - u, 1, 9); } ctx.globalAlpha = 1; }
    if (e.k === 'dog') {
      const d = w.dog[e.id], x = e.x - cam, y = e.y, aw = d.a > 0, sus = d.n > 22; R(O, x - 1, y - 14, 38, 14); disc(O, x + 5, y - 12, 9); R('#c58a55', x, y - 13, 36, 12); disc('#c58a55', x + 5, y - 12, 8); R('#f3dfc0', x + 4, y - 4, 26, 3); R('#8a5a37', x + 9, y - 19, 5, 9); R('#f3dfc0', x - 4, y - 10, 8, 6); R(O, x - 5, y - 10, 3, 3); R('#d8434a', x + 13, y - 13, 3, 11); R('#c58a55', x + 34, y - 17 + (aw ? (f >> 2) % 3 : 0), 4, 8);
      if (aw || sus) { R('#fff', x + 2, y - 15, 4, 4); R(O, x + 2, y - 14, 2, 2); } else R(O, x + 1, y - 13, 5, 1); if (aw) R('#8c2f35', x - 4, y - 6, 7, 4);
      if (!aw) text(sus ? '？' : 'z', x + 10 + Math.sin(f * .05) * 2, y - 36 - (f >> 4) % 4, { col: '#fff', out: O, size: 12 }); else text('ワン！', x + 4, y - 40, { col: '#ffe06a', out: O, size: 14, al: 'c' });
      R(O, x - 1, y - 45, 36, 5); R('#fff8ea', x, y - 44, 34, 3); R(d.n > 28 ? '#e05555' : '#f0b13e', x, y - 44, Math.round(34 * Math.min(1, d.n / 44)), 3);
    }
    if (e.k === 'spr') { const x = e.x - cam, y = e.y; if (b.on) { const h = Math.min(80, b.m * 9); R('#bfe8f7', x + 5, y - h, 6, h); R('#ffffff', x + 7, y - h, 2, h); for (let i = 0; i < 6; i++) R('#dff5fc', x + 3 + (i * 5 + f) % 11, y - ((f * 5 + i * 15) % Math.max(1, h)), 2, 3); R('#dff5fc', x, y - h, 16, 3); } else if (b.warn) { R('#bfe8f7', x + 6 + f % 3, y - 10 - f % 5, 2, 4); } R(O, x + 3, y - 6, 10, 6); R('#8aa3ad', x + 4, y - 5, 8, 4); }
    if (e.k === 'crow') { const x = Math.round(b.x - cam), y = Math.round(b.y), s = b.dir, up = (f >> 3) % 2; R('#e9e4f5', x - 8, y - 5, 16, 10); R('#e9e4f5', x + s * 7 - 4, y - 8, 9, 9); R('#e9e4f5', x - 6, up ? y - 13 : y + 1, 10, 10); R('#2b2a3a', x - 7, y - 4, 14, 8); R('#4d4c66', x - 6, y - 4, 11, 2); R('#2b2a3a', x + s * 7 - 3, y - 7, 7, 7); R('#f0b13e', x + (s > 0 ? 11 : -14), y - 4, 4, 2); R('#fff', x + s * 8, y - 6, 2, 2); R('#2b2a3a', x - s * 9 - 3, y - 1, 6, 3); R('#3a3950', x - 5, up ? y - 12 : y + 2, 8, 8); }
    if (e.k === 'pot') { const x0 = e.x - cam, x = b.x - cam; for (let i = 0; i < e.L; i += 3) R('#f4e6cd', x0 + (x - x0) * i / e.L, b.y * i / e.L, 1, 2); const y = b.y; R(O, x - 8, y - 5, 16, 13); R('#d0764f', x - 7, y - 4, 14, 11); R('#eb9a72', x - 7, y - 4, 14, 3); disc('#5f9e46', x - 4, y - 8, 4); disc('#7fbd5e', x + 4, y - 9, 4); R('#f7a9b8', x - 1, y - 13, 3, 3); }
    if (e.k === 'shut') { const x = e.x - cam, y1 = e.y - b.gap, y0 = e.y - 64; R(O, x + 1, y0, 14, y1 - y0); for (let y = y1 - 5; y > y0 - 4; y -= 4) R((y1 - y) % 8 < 5 ? '#c3ccd1' : '#9aa7af', x + 2, Math.max(y, y0), 12, 3); R('#f0b13e', x + 2, y1 - 3, 12, 2); }
  }
}

// ---- 状態 ----
let mode = 'title', sel = 0, W = null, stageNo = 0, cam = 0, camY = 0, parts = [], pops = [], ghosts = [], shake = 0, tick = 0, banner = 0, bname = '', endT = 0, stT = 0, best = {}, wear = 0, far = 0, hits = [], newRec = false, mx = -1, my = -1;
try { best = JSON.parse(localStorage.getItem('neko-sanpo') || '{}') || {}; wear = best.wear || 0; snd.mute = !!best.mute; } catch (e) {}
const save = () => { best.wear = wear; best.mute = snd.mute; try { localStorage.setItem('neko-sanpo', JSON.stringify(best)); } catch (e) {} };
const WEAR = ['なし', 'サンタ帽', 'マフラー', 'お花'];
const TITLE = () => ['ステージで あそぶ', 'どこまでも さんぽ', 'ランキング', 'きせかえ：' + WEAR[wear], 'コントローラー せってい'];
const time = f => { const s = f / 60; return (s / 60 | 0) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + '.' + Math.floor(s * 10 % 10); };
function start(i, half) { stageNo = i; W = i < 0 ? N.endless(Date.now() & 0xffffff | 1) : N.stage(i, half); mode = 'play'; cam = W.tall ? 0 : Math.max(0, W.p.x - 150); camY = W.tall ? Math.min(0, W.p.y - 124) : 0; parts = []; pops = []; ghosts = []; far = 0; stT = 0; endT = 0; banner = 0; newRec = false; snd.song = W.th[0] % 4 + (W.th[0] === 4); snd.n = 0; snd.on = true; }
function go(m, s = 0) { mode = m; sel = s; if (m === 'title') { snd.song = 0; snd.on = true; W = null; } }
function finish() {
  if (stageNo < 0) { const d = Math.floor(far / T); if (d > (best.far || 0)) { best.far = d; newRec = true; } } else { const k = 'v4s' + stageNo, o = best[k] || {}; if (!o.t || W.t < o.t) { o.t = W.t; newRec = true; } o.f = Math.max(o.f || 0, W.nfish); best[k] = o; } save(); BOARD.sync(); mode = 'result'; sel = 0; tick = 0;
}
const key = {}, MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowDown: 'd', KeyS: 'd', Space: 'j', ArrowUp: 'j', KeyW: 'j', KeyZ: 'j', KeyK: 'j', KeyX: 'k', KeyJ: 'k', ShiftLeft: 'k', ShiftRight: 'k', StickDown: 's', StickDeep: 'h' };
const pauseItems = () => ['つづける', ...(W?.midOn ? ['ちゅうかん地点から'] : []), 'さいしょから', 'タイトルへ'];
const count = () => mode === 'title' ? 5 : mode === 'stages' ? ORDER.length + 2 : mode === 'special' ? SPECIAL.length + 1 : mode === 'pause' ? pauseItems().length : mode === 'result' ? resultItems().length : mode === 'rank' ? 2 : 0;
// ---- ランキング ----
const resultItems = () => [stageNo >= 0 && nextOf(stageNo) !== stageNo ? 'つぎの ステージ' : 'もういちど', ...(stageNo < 0 || stageNo === INTRO ? [] : [best.name || BOARD.state === 'off' ? 'ランキング' : 'ランキングに のせる']), 'タイトルへ'];
let rankNo = 0; const INTRO = 6, ORDER = [INTRO, 0, 1, 2, 3, 4, 5], SPECIAL = [7, 8, 9, 10], RANKS = [0, 1, 2, 3, 4, 5, ...SPECIAL], nextOf = i => i === INTRO ? 0 : i === 5 || i === 10 ? i : i + 1;   // 入門コースはランキングの対象外
const numOf = i => i === INTRO ? 'にゅうもん　' : i > INTRO ? 'とくべつ ' + (i - INTRO) + '. ' : i + 1 + '. ';
const myTimes = () => N.STAGES.map((s, i) => best['v4s' + i]?.t || 0);
const turn = d => { rankNo = RANKS[(RANKS.indexOf(rankNo) + d + RANKS.length) % RANKS.length]; };
function openRank(i) { rankNo = i; go('rank'); BOARD.refresh(); }
const form = document.getElementById('name'), box = document.getElementById('nameIn');
function askName(then) { const from = mode; mode = 'name'; form.hidden = false; box.value = best.name || ''; box.focus(); box.select(); const end = ok => { form.hidden = true; form.onsubmit = null; box.blur(); $.focus(); for (const k in key) key[k] = 0; mode = from; tick = 30; if (ok) then?.(); };
  form.onsubmit = e => { e.preventDefault(); const n = BOARD.clean(box.value); if (!n) { if (!best.name) { box.focus(); return; } delete best.name; save(); BOARD.leave(); end(false); return; } best.name = n; save(); BOARD.sync(); end(true); }; document.getElementById('nameNo').onclick = () => end(false); box.onkeydown = e => { if (e.key === 'Escape' && !e.isComposing) end(false); }; }
function pick() {
  sfx('ui');
  if (mode === 'title') { if (sel === 0) go('stages'); else if (sel === 1) start(-1); else if (sel === 2) openRank(0); else if (sel === 4) beginSetup(); else { wear = (wear + 1) % 4; save(); } }
  else if (mode === 'stages') sel === ORDER.length ? go('special') : sel > ORDER.length ? go('title') : start(ORDER[sel]);
  else if (mode === 'special') sel === SPECIAL.length ? go('stages') : start(SPECIAL[sel]);
  else if (mode === 'pause') { const it = pauseItems()[sel]; if (it === 'つづける') mode = 'play'; else if (it === 'ちゅうかん地点から') { N.retry(W); W.tries++; mode = 'play'; } else if (it === 'さいしょから') start(stageNo); else go('title'); }
  else if (mode === 'result') { const it = resultItems()[sel]; if (it === 'タイトルへ') go('title'); else if (it === 'ランキング') openRank(stageNo); else if (it === 'ランキングに のせる') askName(() => openRank(stageNo)); else start(stageNo < 0 ? -1 : nextOf(stageNo)); }
  else if (mode === 'rank') { if (sel === 0) askName(); else if (sel === 1) go('title'); else { turn(sel === 2 ? -1 : 1); sel = 1; } }
}
addEventListener('keydown', e => {
  if (mode === 'name') return; if (e.metaKey || e.ctrlKey || e.altKey) return; const k = MAP[e.code]; if (k || e.code === 'Enter') e.preventDefault(); wake(); if (k) key[k] = 1; if (e.repeat) return;
  if (e.code === 'KeyM') { snd.mute = !snd.mute; if (snd.out) snd.out.gain.value = snd.mute ? 0 : .5; save(); return; }
  if (e.code === 'KeyF') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()?.catch(() => {}); return; }
  if (mode === 'play') { if (e.code === 'Escape' || e.code === 'KeyP') { mode = 'pause'; sel = 0; } if (e.code === 'KeyR' && !W.clear && !W.over && !W.down && !W.endless) { N.retry(W); W.tries++; } if (e.code === 'KeyC') { wear = (wear + 1) % 4; save(); } return; }
  if (mode === 'setup') { if (e.code === 'Escape') { setup = null; go('title'); } return; } if (mode === 'result' && tick < 30) return; const n = count();
  if (mode === 'rank' && (MAP[e.code] === 'l' || MAP[e.code] === 'r')) { turn(MAP[e.code] === 'l' ? -1 : 1); sfx('ui'); return; }
  if (e.code === 'ArrowUp' || e.code === 'KeyW') { sel = (sel + n - 1) % n; sfx('ui'); } else if (e.code === 'ArrowDown' || e.code === 'KeyS') { sel = (sel + 1) % n; sfx('ui'); }
  else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyZ') { key.j = 0; pick(); } else if (e.code === 'Escape' && mode !== 'title') { if (mode === 'pause') mode = 'play'; else go('title'); }
});
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) key[k] = 0; });
addEventListener('blur', () => { for (const k in key) key[k] = 0; if (mode === 'play' && !W.clear && !W.over) { mode = 'pause'; sel = 0; } });
// ---- コントローラー。押した・離したをキー操作に置きかえる ----
let padOn = false; const held = {};
// 押したボタンを1つずつ覚える設定。Joy-Con 1本のように、番号や向きが決まらないもの用
const STEPS = [['ArrowRight', 'スティックを 右へ'], ['ArrowLeft', 'スティックを 左へ'], ['ArrowDown', 'スティックを 下へ'], ['ArrowUp', 'スティックを 上へ'], ['Space', 'ジャンプに つかう ボタン'], ['Space2', 'ジャンプ ふたつめの ボタン'], ['KeyX', 'ダッシュに つかう ボタン'], ['melt', 'とろける・ドスンの ボタン'], ['start', 'ひとやすみの ボタン']];
let setup = null;
let padNo = false;   // 埋めこみ先がコントローラーを許していないと、読もうとしただけでエラーになる
const pads = () => { try { return [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected); } catch (e) { padNo = true; return []; } };
const single = p => /joy-?con|product: 200[67]|057e-200[67]/i.test(p.id) && !/l\s*[+\/]\s*r|\(l\/r\)|200e/i.test(p.id);
const mapOf = p => best.pads?.[p.id];
const nextStep = m => STEPS.findIndex(s => !m[s[0]]);
function beginSetup(old = {}) { setup = { i: nextStep(old), id: null, rest: null, calm: 0, map: { ...old }, msg: '' }; mode = 'setup'; for (const c in held) if (held[c]) { dispatchEvent(new KeyboardEvent('keyup', { code: held[c] })); held[c] = ''; } }
function reads(p, m) { // 覚えた入力が、いま入っているか
  if (!m) return false; if ('b' in m) return !!p.buttons[m.b]?.pressed; const v = p.axes[m.a] ?? 0;
  if (Math.abs(m.r) > 1.05) { const d = Math.abs(v - m.v); return Math.abs(v) <= 1.05 && (d < .3 || (d > 1.9 && d < 2.1)); } // 方向が1つの数字で来る形
  return (v - m.r) * Math.sign(m.v - m.r) > .4;
}
// スティックの向きを、持ち手から見た x（右が正）と y（下が正）にそろえる
function stick(p, m) {
  if (!m) return [p.axes[0] || 0, p.axes[1] || 0]; const { ArrowRight: R, ArrowLeft: L, ArrowDown: D, ArrowUp: U } = m, an = o => o && 'a' in o && Math.abs(o.r) <= 1.05;
  if (!an(R) || !an(D) || R.a === D.a) return [reads(p, R) - reads(p, L), reads(p, D) - reads(p, U)];
  const X = v => v[R.a] * Math.sign(R.v - R.r), Y = v => v[D.a] * Math.sign(D.v - D.r), x = X(p.axes) - R.r * Math.sign(R.v - R.r), y = Y(p.axes) - D.r * Math.sign(D.v - D.r);
  let t = 0; if (R.w) { const c = X(R.w) - (L?.w ? X(L.w) : 0), q = Y(R.w) - (L?.w ? Y(L.w) : 0); t = Math.max(-.7, Math.min(.7, Math.atan2(q, c))); }   // 設定のときの「右」の傾きを、まっすぐと見なす
  return [x * Math.cos(t) + y * Math.sin(t), y * Math.cos(t) - x * Math.sin(t)];
}
function dirs(on, x, y) {
  if (x < -.4) on.ArrowLeft = 1; if (x > .4) on.ArrowRight = 1;
  if (mode !== 'play') { if (Math.abs(y) > .55 && Math.abs(y) > Math.abs(x)) on[y > 0 ? 'ArrowDown' : 'ArrowUp'] = 1; return; }
  // とろけ始めるのは、ほぼ真下のときだけ。とろけたあとは、ななめ下でもそのまま進める
  if (held.StickDown ? y > .35 && y > Math.abs(x) * .6 : y > .6 && Math.abs(x) < y * .6) on.StickDown = 1;
  if (y > .75 && Math.abs(x) < .4) on.StickDeep = 1;
}
function setupTick() {
  const S = setup, all = pads(); if (!all.length) { S.rest = null; S.calm = 0; return; }
  if (!S.id) { const p = all.find(p => p.buttons.some(b => b.pressed)) || all[0]; if (all.length === 1 || p.buttons.some(b => b.pressed)) S.id = p.id; else return; }
  const p = all.find(p => p.id === S.id); if (!p) return; const down = p.buttons.findIndex(b => b.pressed);
  if (S.calm < 12) { // いったん手を離すのを待つ
    const still = down < 0 && (!S.last || p.axes.every((v, i) => Math.abs(v - (S.rest || S.last)[i]) < .25)); S.last = [...p.axes]; S.calm = still ? S.calm + 1 : 0; if (S.calm === 12 && !S.rest) S.rest = [...p.axes]; return;
  }
  let m = null; if (down >= 0) m = { b: down }; else { let k = -1, d = .55; p.axes.forEach((v, i) => { if (Math.abs(v - S.rest[i]) > d) { d = Math.abs(v - S.rest[i]); k = i; } }); if (k >= 0) { S.hold = (S.hold || 0) + 1; if (S.hold < 5) return; m = { a: k, v: p.axes[k], r: S.rest[k], w: p.axes.map((v, i) => +(v - S.rest[i]).toFixed(3)) }; } }
  S.hold = 0; if (!m) return; S.calm = 0;
  if (Object.values(S.map).some(o => 'b' in m ? o.b === m.b : Math.abs(m.r) > 1.05 ? reads(p, o) : o.a === m.a && Math.sign(o.v - o.r) === Math.sign(m.v - m.r))) { S.msg = 'それは もう つかっています'; return; }
  S.map[STEPS[S.i][0]] = m; S.msg = ''; sfx('fish'); S.i = nextStep(S.map); if (S.i < 0) { best.pads = Object.assign({}, best.pads, { [S.id]: S.map }); save(); sfx('treat'); setup = null; go('title'); for (const c of ['Escape', 'Enter']) held[c] = ''; settle = 20; }
}
let settle = 0;
function pad() {
  const g = pads(), on = {}; padOn = g.length > 0;
  if (mode === 'setup') { setupTick(); return; } if (settle > 0) { settle--; return; }
  if (mode === 'title') { const q = g.find(p => single(p) && nextStep(mapOf(p) || {}) >= 0 && p.buttons.some(b => b.pressed)); if (q) { beginSetup(mapOf(q)); setup.id = q.id; return; } }
  for (const p of g) {
    const mm = mapOf(p); if (mm) {
      dirs(on, ...stick(p, mm)); for (const c of ['Space', 'Space2', 'KeyX', 'melt', 'start']) if (reads(p, mm[c])) { if (c === 'Space2') on.Space = 1; else if (c === 'melt') { if (mode === 'play') on.ArrowDown = 1; } else if (c !== 'KeyX' || mode === 'play') on[c] = 1; }
      continue;
    }
    const b = i => !!p.buttons[i]?.pressed, std = p.mapping === 'standard'; dirs(on, ...stick(p));
    if (std) { if (b(14)) on.ArrowLeft = 1; if (b(15)) on.ArrowRight = 1; if (b(13)) on.ArrowDown = 1; if (b(12) && mode !== 'play') on.ArrowUp = 1; }
    if (mode === 'play' && (b(4) || b(5) || b(6) || b(7))) on.ArrowDown = 1;
    if (b(0) || b(1)) on.Space = 1; if (mode === 'play' && (b(2) || b(3))) on.KeyX = 1; if (b(9)) on.start = 1; if (b(8)) on.KeyC = 1;
  }
  if (mode !== 'play' && held.StickDown && on.ArrowDown) { delete on.ArrowDown; on.StickDown = 1; }   // 倒したまま一時停止しても、選択は動かさない
  for (const c of ['StickDown', 'StickDeep', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space', 'KeyX', 'start', 'KeyC']) if (!!on[c] !== !!held[c]) {
    if (on[c]) held[c] = c === 'start' ? (mode === 'play' || mode === 'pause' ? 'Escape' : 'Enter') : c;
    dispatchEvent(new KeyboardEvent(on[c] ? 'keydown' : 'keyup', { code: held[c], cancelable: true })); if (!on[c]) held[c] = '';
  }
}
addEventListener('gamepaddisconnected', () => { if (mode === 'play' && !W.clear && !W.over) { mode = 'pause'; sel = 0; } });
const at = e => { const b = $.getBoundingClientRect(); mx = (e.clientX - b.left) * VW / b.width; my = (e.clientY - b.top) * VH / b.height; return hits.findIndex(h => mx >= h[0] && mx < h[0] + h[2] && my >= h[1] && my < h[1] + h[3]); };
$.addEventListener('mousemove', e => { const i = at(e); if (i >= 0) sel = i; $.style.cursor = i >= 0 ? 'pointer' : 'default'; });
$.addEventListener('click', e => { wake(); const i = at(e); if (i >= 0) { sel = i; pick(); } });

function puff(x, y, n, c, v = 1) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - .5) * 2 * v, vy: -Math.random() * 1.6 * v, l: 18 + Math.random() * 16, c, s: 1 + (Math.random() * 2 | 0) }); }
function events() {
  for (const [k, x, y, z] of W.ev) {
    if (k === 'mata') puff(x, y, 14, '#a9dc84', 1.6); if (k === 'bell') puff(x, y, 14, W.sw ? '#9cc8f0' : '#ff9a8f', 1.6); if (k === 'key') puff(x, y, 14, '#ffe06a', 1.6); if (k === 'open') { puff(x, y, 24, '#ffe9a8', 2); pops.push({ x, y: y - 20, s: 'ひらいた！', l: 60, big: 1 }); } if (k === 'pop') puff(x, y, 20, '#dff5fc', 2); if (k === 'boom') { shake = 6; puff(x, y, 18, '#fff8ea', 2.2); } if (k === 'mid') { puff(x, y, 30, '#ffe06a', 2.2); } if (k === 'chase') shake = 26; if (k === 'escape') { pops.push({ x: W.p.x, y: W.p.y - 14, s: 'にげきった！', l: 70, big: 1 }); shake = 14; } if (k === 'dash') puff(x, y + 6, 8, '#fff8ea', 1); if (k === 'kick') puff(x, y, 7, '#fff8ea', 1.1); if (k === 'rip') puff(x, y, 26, '#fffaf0', 2.4); if (k === 'crack') puff(x, y, 18, '#b9a89c', 2); if (k === 'slam') { shake = 7; for (let i = 0; i < 14; i++) parts.push({ x, y: y - 2, vx: (i - 6.5) * .5, vy: -Math.random() * .9, l: 22, c: '#fff8ea', s: 2 }); } if (k === 'whee') puff(x, y, 10, '#ffe06a', 1.4); if (k === 'bop') { puff(x, y, 12, { mouse: '#c9ced3', kuri: '#b98650', ball: '#ff9d7a', crow: '#4d4c66', plane: '#dbe6f2', leap: '#a9d4ee', bee: '#ffd23e', burr: '#8a9c46' }[z], 1.7); pops.push({ x, y: y - 6, s: z === 'ball' ? 'ポヨン' : 'ぺちっ', l: 36 }); } if (k === 'combo') pops.push({ x, y: y - 14, s: z + ' れんぞく！' + (z === 4 ? ' 肉球＋1' : ''), l: 60, big: 1 });
    sfx(k); if (k === 'jump' || k === 'land') puff(x, y, 4, '#fff8ea', .6); if (k === 'fish') puff(x, y, 6, '#ffe06a'); if (k === 'hurt') { puff(x, y, 12, '#fffaf0', 1.6); shake = 8; } if (k === 'splash') puff(x, y, 18, '#bfe8f7', 2); if (k === 'crumb') puff(x, y, 4, '#d9ab72', .7); if (k === 'puff') puff(x, y + 12, 5, '#fff', .8); if (k === 'cuke') { puff(x, y + 20, 10, '#8ac763', 1.4); } if (k === 'treat') puff(x, y, 14, '#f7a9b8', 1.4); if (k === 'bark') shake = 6; if (k === 'cp') { banner = 110; bname = W.cps[W.cp].name; } if (k === 'clear' || k === 'over') endT = 1;
  } W.ev.length = 0;
}
function update() {
  tick++; if (document.hasFocus()) pad(); music(); if (mode !== 'play') return;
  if (stT < 60) stT++;
  N.step(W, GAME.auto ? GAME.auto[W.t >> 3] || {} : { l: key.l, r: key.r, d: key.d || key.s, soft: !key.d, deep: key.h, j: key.j, k: key.k }); far = Math.max(far, W.p.x); events();
  const p = W.p, want = Math.max(0, p.x - (p.veh ? 104 : 150) + p.dir * 14 + p.vx * 8); cam += (want - cam) * .1; cam = Math.max(0, Math.min(cam, W.goal ? W.cols.length * T - VW : 1e9));
  if (W.tall) { camY += (Math.min(0, p.y - 124) - camY) * .12; }
  parts = parts.filter(q => (q.l--, q.x += q.vx, q.y += q.vy, q.vy += .07, q.l > 0)); pops = pops.filter(q => (q.y -= .4, --q.l > 0)); ghosts = ghosts.filter(q => --q.l > 0); if (!p.hang && (p.dash || p.fly || Math.abs(p.vx) > 2.6) && W.t % 3 === 0) ghosts.push({ x: p.x, f: p.y + (p.melt ? 9 : 22), m: p.melt, d: p.dir, n: (W.t >> 2) % 2, l: 12 }); if (W.ch && W.t % 24 === 0) { shake = Math.max(shake, 3); if (snd.ac) noise(snd.ac.currentTime, .3, .12, 200); } if (shake) shake--; if (banner) banner--;
  if (W.t % 60 === 0) { const q = W.th[Math.min(W.th.length - 1, Math.floor(p.x / T))]; snd.song = q === 4 ? 1 : q; }
  if (endT && ++endT > (W.clear ? 150 : 70)) finish();
}

// ---- 画面 ----
function catNow() {
  const p = W.p, f = p.y + (p.melt ? N.MH : N.BH), x = p.x - Math.round(cam); if (p.inv && (W.t >> 2) % 2 && !p.lock) return;
  if (W.down) { if (W.down > 20) { const u = 60 - W.down; CAT.draw(ctx, 'hurt', 0, x, f - 34 * Math.sin(Math.min(1, u / 34) * Math.PI) + (u > 24 ? (u - 24) * 3 : 0), p.dir, wear); } return; }
  if (W.clear) { const g = W.goal; if (endT > 24) CAT.draw(ctx, 'sleep', (W.t >> 5) % 2, x, f - 5, 1, wear); else CAT.draw(ctx, 'idle', 8, x, f, 1, wear); return; }
  if (p.veh) { vehicle(x, f); return; }
  if (p.bub) { CAT.draw(ctx, 'float', (W.t >> 3) % 2, x, f, p.dir, wear); ctx.globalAlpha = .35; disc('#bfe8f7', x, p.y + 11, 21); ctx.globalAlpha = 1; for (let i = 0; i < 40; i++) R('#ffffff', x + Math.cos(i * .157) * 21, p.y + 11 + Math.sin(i * .157) * 21, 1, 1); R('#fff', x - 12, p.y, 5, 3); if ((W.t >> 5) % 2) text(say('{j}で とびだす'), x, p.y - 34, { al: 'c', col: '#fff', out: O }); return; }
  if (p.hang) { if (W.ents[p.hang - 1].k === 'rope') CAT.draw(ctx, 'climb', 0, x, f, p.dir, wear); return; }
  let s = 'idle', n = W.t % 200 > 192 ? 8 : (W.t >> 4) % 4;
  if (p.lock > 9) [s, n] = ['hurt', 0]; else if (p.slam) [s, n] = ['slam', 0]; else if ((p.dash || p.fly) && !p.melt) [s, n] = ['dash', (W.t >> 2) % 2]; else if (p.wall) [s, n] = ['climb', 0]; else if (p.melt) [s, n] = ['melt', Math.abs(p.vx) > .2 ? (W.t >> 3) % 4 : (W.t >> 5) % 4]; else if (p.climb) [s, n] = ['climb', (W.t >> 3) % 2]; else if (p.puff) [s, n] = ['puff', 0]; else if (p.gliding) [s, n] = ['float', (W.t >> 3) % 2]; else if (!p.g) [s, n] = ['jump', 0]; else if (Math.abs(p.vx) > .3) [s, n] = ['run', (W.t >> (p.run ? 1 : 2)) % 4]; else if (p.idle > 600) [s, n] = ['sleep', (W.t >> 5) % 2];
  if (p.wall && W.t % 4 === 0) parts.push({ x: p.x + p.wall * 8, y: p.y + 6, vx: 0, vy: -.6, l: 12, c: '#fff8ea', s: 2 });
  if (p.melt && p.slope) { ctx.save(); ctx.translate(x, Math.round(f)); ctx.rotate(p.slope * Math.PI / 4); CAT.draw(ctx, s, n, 0, 2, p.dir, wear); ctx.restore(); return; }
  CAT.draw(ctx, s, n, x, f, p.dir, wear);
}
const FISH = ['.....ooo.....', '..oooBBBoo.oo', '.oBBBBBBBBoBo', 'oBkBLBBBBBBBo', 'oLLLLLLLLBBBo', '.oLLLLLLLLoLo', '..ooooooooooo'];
function fishIcon(x, y) { FISH.forEach((l, j) => [...l].forEach((c, i) => { if (c !== '.') R({ o: O, k: O, B: '#6f9fc0', L: '#e4f1f5' }[c], x - 6 + i, y - 3 + j, 1, 1); })); }
function paw(x, y, on) { const c = on ? '#f08d95' : '#b9a89c'; disc(O, x, y + 2, 5); [[-5, -3], [0, -5], [5, -3]].forEach(([i, j]) => disc(O, x + i, y + j, 2)); disc(c, x, y + 2, 4); [[-5, -3], [0, -5], [5, -3]].forEach(([i, j]) => disc(c, x + i, y + j, 1)); }
// 看板の {m}{j}{k}{d} を、つながっている操作機器の呼び名にする
const WORD = { key: { m: '← → キー', j: 'スペースキー', k: 'X キー', d: '↓ キー' }, std: { m: 'スティック', j: 'A ボタン', k: 'X ボタン', d: 'スティック下' }, own: { m: 'スティック', j: 'ジャンプボタン', k: 'ダッシュボタン', d: 'スティック下' } };
const say = s => s.replace(/\{(\w)\}/g, (_, c) => WORD[!padOn ? 'key' : pads().some(mapOf) ? 'own' : 'std'][c]);
function scene() {
  const c = Math.round(cam), mid = Math.min(W.th.length - 1, Math.floor((c + 200) / T)), th = W.th[mid]; let a = 0, o = th; for (let i = 1; i < 12; i++) if (W.th[mid - i] !== undefined && W.th[mid - i] !== th) { o = W.th[mid - i]; a = 1 - i / 12; break; }
  backdrop(th, c); if (a) backdrop(o, c, a);
  ctx.save(); ctx.translate(0, -Math.round(camY));
  for (const s of W.signs) { const x = s.x - c, Y = s.dy || 0; if (x < -200 || x > VW + 200) continue; R(O, x - 1, 160 + Y, 3, 16); R(O, x - 8, 148 + Y, 18, 13); R('#fff8ea', x - 7, 149 + Y, 16, 11); R('#d98873', x - 4, 152 + Y, 10, 1); R('#d98873', x - 4, 155 + Y, 7, 1); }
  rails(W, c); tiles(W, c); ents(W, c, false);
  W.fish.forEach((q, i) => { if (!W.got[i] && q.x > c - 10 && q.x < c + VW + 10) fishIcon(q.x - c, q.y + Math.sin(W.t * .07 + i) * 2); });
  for (const s of W.treats) if (!s.got) { const x = s.x - c, y = s.y + Math.sin(W.t * .06) * 2; R(O, x - 4, y - 8, 8, 17); R('#f08d95', x - 3, y - 7, 6, 15); R('#fff8ea', x - 3, y - 2, 6, 5); }
  if (W.mid > 0) { const x = Math.round(W.cps[W.mid].x - c + (W.tall ? 60 : 16)), y = W.tall ? W.cps[W.mid].y + 22 : 176, on = W.midOn; if (x > -80 && x < VW + 80) { R(O, x - 25, y - 17, 50, 17); R(on ? '#e06262' : '#9a8f96', x - 24, y - 13, 48, 12); for (let i = 0; i < 6; i++) R(on ? '#ffb3a8' : '#b8aeb4', x - 22 + i * 8, y - 11 + i % 2 * 4, 4, 3); R('#c98f5a', x - 26, y - 19, 52, 5); R('#e2b27c', x - 26, y - 19, 52, 2); R(O, x - 26, y - 20, 52, 1); disc('#f0953e', x - 4, y - 24, 3); disc('#f0953e', x + 4, y - 24, 3); disc('#ffb35c', x, y - 28, 3); if (on) { ctx.globalAlpha = .16 + Math.sin(W.t * .06) * .05; disc('#ffd07a', x, y - 14, 36); ctx.globalAlpha = 1; } text(on ? 'ちゅうかん OK' : 'ちゅうかん地点', x, y - 52, { al: 'c', col: on ? '#ffe06a' : '#fff', out: O }); } }
  if (W.goal) { ctx.save(); if (W.tall) ctx.translate(0, W.gy - 154); const x = W.goal - c + 6; ctx.globalAlpha = .28; for (let i = 0; i < 60; i++) R('#fff2b0', x - 40 + i * .4, i * 3, 78, 3); ctx.globalAlpha = 1; R(O, x - 26, 167, 54, 9); R('#d8736b', x - 25, 168, 52, 7); R('#eb9a90', x - 25, 168, 52, 2); R('#ffe06a', x - 27, 170, 3, 4); R('#ffe06a', x + 26, 170, 3, 4); if (!W.clear) text(W.th[0] === 3 ? 'つきあかりの ざぶとん' : 'ひなたの ざぶとん', x, 128, { al: 'c', col: '#fff', out: O }); ctx.restore(); }
  for (const q of ghosts) { ctx.globalAlpha = q.l / 34; CAT.draw(ctx, q.m ? 'melt' : 'dash', q.n, q.x - c, q.f, q.d, wear); } ctx.globalAlpha = 1;
  if (W.ch) { const x = Math.round(W.ch.x - c) - 6, j = calm ? 0 : (W.t >> 1) % 3; R(O, x - 220, 10 + j, 200, 170); R('#7d8794', x - 220, 14 + j, 197, 160); R('#a5b0bd', x - 220, 14 + j, 197, 14); disc(O, x - 48, 96 + j, 78); disc('#98a4b2', x - 48, 96 + j, 75); disc('#59626e', x - 40, 104 + j, 58); disc('#2a1f2e', x - 34, 108 + j, 48); for (let i = 0; i < 26; i++) { const a = i * .7 + W.t * .16, q = 46 - (W.t * 1.4 + i * 9) % 46; R(i % 3 ? '#6b5f78' : '#ffe9a8', x - 34 + Math.cos(a) * q, 108 + j + Math.sin(a) * q, 3, 3); } for (const i of [-88, -26]) { disc('#fff', x + i, 44 + j, 11); disc(O, x + i + 4, 46 + j, 5); R(O, x + i - 11, 30 + j + (i < -50 ? 0 : 4), 24, 4); } for (let i = 0; i < 9; i++) { const q = (W.t * 5 + i * 31) % 90; ctx.globalAlpha = .6 * q / 90; R('#fff', x + 100 - q, 60 + i * 13, 12, 1); ctx.globalAlpha = 1; } }
  catNow(); ents(W, c, true); for (const q of pops) text(q.s, q.x - c, q.y, { al: 'c', col: q.big ? '#ffe06a' : '#fff', out: O }); for (const q of parts) R(q.c, q.x - c, q.y, q.s, q.s);
  if (W.ry?.y) { const y = Math.round(W.ry.y); for (let x = 0; x < VW; x += 8) { R('#d8f3fa', x, y + ((x >> 3) + (W.t >> 4)) % 2, 8, 3); } ctx.globalAlpha = .8; R('#4a93c8', 0, y + 3, VW, 400); ctx.globalAlpha = 1; }
  ctx.restore();
  if (W.clear && endT > 30) text('すやぁ……', W.p.x - c + 26, (W.tall ? W.gy - camY - 32 : 122) - (W.t >> 4) % 4, { col: '#fff', out: O });
  for (const s of W.signs) { const x = s.x - c; if (Math.abs(W.p.x - s.x) < (W.p.veh ? 170 : 110) && (W.tall ? W.p.y > s.dy + 50 && W.p.y < s.dy + 190 : W.p.y > 84 || W.p.bub || W.p.veh)) { const S = say(s.s), g = glyphs(S, 12, O, '').width; const X = Math.max(4, Math.min(VW - g - 8, x - g / 2)); panel(X, 44, g + 6, 21); text(S, X + 6, 48); } }
  // 上の表示
  for (let i = 0; i < 3; i++) paw(14 + i * 19, 14, i < W.paws || W.easy); fishIcon(80, 13); text(W.nfish + (W.goal ? ' / ' + W.fish.length : ''), 91, 7, { col: '#fff', out: O });
  text(stageNo < 0 ? Math.floor(far / T) + ' m' : time(W.t), VW - 8, 7, { col: '#fff', out: O, al: 'r' });
  if ((W.ch || W.ry) && W.t % 40 < 26) text('にげろ！', VW / 2, 70, { al: 'c', size: 18, col: '#ff8f7a', out: O }); if (banner && bname) { const u = Math.min(1, banner / 12, (110 - banner) / 12); text(bname, VW / 2, -14 + 30 * u, { al: 'c', col: '#ffe9a8', out: O, size: 14 }); }
  if (stT < 60 && stageNo >= 0) text(N.STAGES[stageNo].name, VW / 2, 84, { al: 'c', size: 24, col: '#fff', out: O });
  if (W.tries) text('やりなおし ' + W.tries, VW - 8, snd.mute ? 40 : 24, { al: 'r', col: '#fff', out: O });
  if (W.down) { const u = W.down < 26 ? 1 - (W.down - 1) / 25 : 0; if (u > 0) { const R0 = Math.max(0, 1 - u) * 260, X = W.p.x - c, Y = Math.min(190, W.p.y - camY); ctx.fillStyle = '#2a1f2e'; ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.moveTo(X + R0, Y); ctx.arc(X, Y, R0, 0, Math.PI * 2); ctx.fill('evenodd'); } text(W.midOn ? 'ちゅうかん地点から！' : 'はじめから！', VW / 2, 96, { al: 'c', size: 18, col: '#ffe9a8', out: O }); }
  if (snd.mute) text('おとなし', VW - 8, 24, { al: 'r', col: '#fff', out: O });
}
const line = i => { const b = best['v4s' + i]; return numOf(i) + N.STAGES[i].name + (b ? `　${time(b.t)}　にぼし ${b.f}` : ''); };
function menu(items, x, y, w, h = 20) { hits = []; items.forEach((s, i) => { const Y = y + i * (h + 3), on = i === sel; panel(x, Y, w, h, on ? '#ffe39a' : '#fff8ea'); text(s, x + w / 2, Y + (h - 14) / 2 + (h > 17 ? 1 : 0), { al: 'c' }); hits.push([x, Y, w, h]); if (on) paw(x - 10, Y + h / 2, true); }); }
function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; hits = [];
  if (mode === 'title' || mode === 'stages' || mode === 'setup' || mode === 'rank' || mode === 'special') {
    const c = tick * .5; backdrop(Math.floor(tick / 900) % 4, c); const t = TH[Math.floor(tick / 900) % 4]; for (let x = -(c % 16); x < VW; x += 16) { R(t.fill, x, 192, 17, 32); R(O, x, 192, 17, 1); R(t.hi, x, 193, 17, 2); R(t.top, x, 195, 17, 4); R(t.dk, x, 204, 1, 20); }
  }
  if (mode === 'title') {
    text('とろけるネコさんぽ', VW / 2, 22, { al: 'c', size: 34, col: '#fff8ea', out: O }); const k = tick % 520;
    if (k < 240) CAT.draw(ctx, 'run', (tick >> 2) % 4, 76, 192, 1, wear); else if (k < 300) CAT.draw(ctx, 'jump', 0, 76, 192 - Math.sin((k - 240) / 60 * Math.PI) * 44, 1, wear); else if (k < 420) CAT.draw(ctx, 'melt', (tick >> 3) % 4, 76, 192, 1, wear); else CAT.draw(ctx, 'float', (tick >> 3) % 2, 76, 192 - Math.sin((k - 420) / 100 * Math.PI) * 50, 1, wear);
    menu(TITLE(), 150, 64, 150); text(!document.hasFocus() ? 'がめんを クリックすると はじまります' : padOn ? (pads().some(mapOf) ? 'スティックで えらぶ　ジャンプで けってい' : 'スティックで えらぶ　A か B で けってい') : '↑↓ えらぶ　Enter けってい　M おと　F ぜんがめん', VW / 2, 206, { al: 'c', col: '#fff', out: O }); if (best.far) text('さんぽ記録 ' + best.far + ' m', VW / 2, 184, { al: 'c', col: '#fff', out: O });
  } else if (mode === 'rank') {
    const L = BOARD.list(rankNo), me = BOARD.rank(rankNo), b = best['v4s' + rankNo], st = BOARD.state; text('ランキング', VW / 2, 6, { al: 'c', size: 22, col: '#fff8ea', out: O });
    panel(70, 36, 260, 134); text(numOf(rankNo) + N.STAGES[rankNo].name, VW / 2, 41, { al: 'c', size: 14 });
    const row = (r, n, y) => { const c = r.id === BOARD.me ? '#d8434a' : O; text(n, 98, y, { al: 'r', col: c }); text(r.name, 110, y, { col: c }); text(time(r.t[rankNo]), 318, y, { al: 'r', col: c }); };
    const far6 = me > 6, top = L.slice(0, far6 ? 5 : 6); top.forEach((r, i) => row(r, i + 1, 60 + i * 15)); if (far6) row(L[me - 1], me, 135);
    if (!L.length) text(st === 'load' ? 'よみこみちゅう…' : st === 'slow' ? 'つながるのを まっています…' : st === 'dead' ? 'ランキングに つながりません' : st === 'off' ? 'ここでは じぶんの きろくだけです' : 'まだ だれも いません', VW / 2, 88, { al: 'c' });
    text(BOARD.err === 'readonly' ? 'このブラウザでは のせられません' : BOARD.err === 'fail' ? 'きろくを おくれませんでした' : b ? 'じぶんの さいそく　' + time(b.t) : 'まだ クリアしていません', VW / 2, 152, { al: 'c', col: BOARD.err ? '#d8434a' : '#8b5d3b' });
    menu(['なまえ：' + (best.name || 'まだ'), 'もどる'], 130, 174, 140, 19); for (const [x, s] of [[44, '◀'], [336, '▶']]) { panel(x, 88, 20, 26); text(s, x + 10, 94, { al: 'c' }); hits.push([x, 88, 20, 26]); }
  } else if (mode === 'setup') {
    const S = setup, st = STEPS[S.i], n = pads().length, bl = (tick >> 4) % 2, c = '#ffe06a'; text('コントローラー せってい', VW / 2, 10, { al: 'c', size: 22, col: '#fff8ea', out: O }); panel(50, 42, 300, 142);
    text(padNo ? 'このページでは つかえません' : !n ? 'コントローラーの ボタンを おしてね' : !S.rest ? 'いったん 手を はなしてね' : `${S.i + 1}/${STEPS.length}　${st[1]}`, VW / 2, 52, { al: 'c', size: 14 });
    const x = 120, y = 88, w = 160, on = k => S.rest && st[0] === k && bl; // Joy-Con (L) を横に持った絵
    R(O, x + 30, y - 5, 28, 6); R(O, x + 102, y - 5, 28, 6); R(on('melt') ? c : '#9fb0ba', x + 31, y - 4, 26, 5); R(on('melt') ? c : '#9fb0ba', x + 103, y - 4, 26, 5);
    R(O, x + 6, y, w - 12, 60); R(O, x, y + 6, w, 48); R('#3aa7d6', x + 7, y + 1, w - 14, 58); R('#3aa7d6', x + 1, y + 7, w - 2, 46); R('#63c2e8', x + 8, y + 2, w - 16, 3);
    const dx = on('ArrowRight') ? 6 : on('ArrowLeft') ? -6 : 0, dy = on('ArrowDown') ? 6 : on('ArrowUp') ? -6 : 0; disc(O, x + 42, y + 32, 15); disc('#5b5560', x + 42, y + 32, 13); disc(O, x + 42 + dx, y + 32 + dy, 10); disc(S.i < 4 ? c : '#8b8592', x + 42 + dx, y + 32 + dy, 9);
    for (const [i, j, k] of [[0, 13, 'Space'], [-13, 0, 'KeyX'], [13, 0, 'Space2'], [0, -13, '']]) { disc(O, x + 112 + i, y + 31 + j, 6); disc(k && on(k) ? c : '#5b5560', x + 112 + i, y + 31 + j, 5); } R(O, x + 10, y + 9, 9, 5); R(on('start') ? c : '#5b5560', x + 11, y + 10, 7, 3);
    text(S.msg || (S.i < 4 ? 'いつもの もちかたの まま たおしてね' : 'ひかっている ボタンが おすすめ'), VW / 2, 154, { al: 'c', col: S.msg ? '#d8434a' : O }); text('Esc で やめる', VW / 2, 206, { al: 'c', col: '#fff', out: O });
  } else if (mode === 'stages') {
    text('どこへ いく？', VW / 2, 7, { al: 'c', size: 22, col: '#fff8ea', out: O }); menu([...ORDER.map(line), 'とくべつ コース ▶', 'もどる'], 50, 36, 300, 17);
  } else if (mode === 'special') {
    text('とくべつ コース', VW / 2, 12, { al: 'c', size: 22, col: '#fff8ea', out: O }); menu([...SPECIAL.map(line), 'もどる'], 40, 52, 320, 22);
  } else if (W && mode !== 'name') {
    if (shake && !calm) ctx.translate((Math.random() * 4 | 0) - 2, (Math.random() * 3 | 0) - 1); scene(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (mode === 'pause') { R('#2a1f2eaa', 0, 0, VW, VH); text('ひとやすみ', VW / 2, 16, { al: 'c', size: 24, col: '#fff8ea', out: O }); menu(pauseItems(), 130, 50, 140); (pads().some(mapOf) ? ['スティック あるく　ジャンプは 長押しで ふわふわ', '下 とろける・坂すべり　空中で ぐっと下 ドスン', 'ボタンは タイトルの せっていで かえられます'] : padOn ? ['スティック あるく　A・B ジャンプ（長押しで ふわふわ）', 'X・Y ダッシュ（長押しで はしる）　下・L・R とろける／空中で ドスン', '－ きせかえ　＋ ひとやすみ'] : ['←→ あるく　スペース・K ジャンプ（長押しで ふわふわ）', 'X・Shift・J ダッシュ（長押しで はしる）　↓ とろける／空中で ドスン', 'R ちゅうかん地点から　C きせかえ　M おと']).forEach((l, i) => text(l, VW / 2, 152 + i * 18, { al: 'c', col: '#fff', out: O })); }
    if (mode === 'result') {
      R('#2a1f2eaa', 0, 0, VW, VH); panel(90, 22, 220, 104); const e = stageNo < 0; text(e ? 'おさんぽ おしまい' : 'ざぶとんに とうちゃく！', VW / 2, 30, { al: 'c', size: 18 });
      text(e ? 'あるいた きょり' : 'タイム', 110, 58); text(e ? Math.floor(far / T) + ' m' : time(W.t), 290, 58, { al: 'r' }); text('にぼし', 110, 76); text(W.nfish + (e ? '' : ' / ' + W.fish.length), 290, 76, { al: 'r' }); text(e ? 'さいこうきろく' : 'ダメージ ／ やりなおし', 110, 94); text(e ? best.far + ' m' : W.miss + ' ／ ' + W.tries, 290, 94, { al: 'r' }); const rk = e || stageNo === INTRO ? 0 : BOARD.rank(stageNo); if (newRec || rk) text([newRec ? 'しんきろく' : '', rk ? 'ランキング ' + rk + 'い' : ''].filter(Boolean).join('　'), 200, 109, { al: 'c', col: '#d8434a' });
      menu(resultItems(), 130, 136, 140);
    }
  }
}
let last = 0, acc = 0;
function loop(now) { acc += Math.min(100, now - last); last = now; let n = 0; while (acc >= 1000 / 60 - .5 && n < 6) { update(); acc -= 1000 / 60; n++; } draw(); requestAnimationFrame(loop); }
BOARD.connect(() => ({ name: best.name, times: myTimes() })); snd.on = true; requestAnimationFrame(t => { last = t; loop(t); });
window.GAME = { auto: null, get w() { return W; }, get mode() { return mode; }, start, go, key, cam: x => { cam = x; }, draw };
})();
