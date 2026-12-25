// ゲームの中身。描画も音も持たないので、node からそのまま動かして検査できる。
(function (root) {
const T = 16, H = 14, G = 11;               // タイルの大きさ、縦のタイル数、地面の行
const PHYS = { acc: .2, dec: .26, air: .15, max: 1.9, melt: 1.2, g: .28, jump: 5.4, fall: 5, glide: .75, glideMax: 46, climb: 1.4, cuke: 7.8, dash: 4.3, dashT: 13, run: 2.9, slide: 4.4 };
const BW = 14, BH = 22, MH = 9;             // 猫の当たり判定（ふつう／とろけたとき）

// ---- コース部品。h は地面からの高さ（0 = 地面のすぐ上のタイル） ----
const CH = {};
function chunk(id, name, w, diff, f) { CH[id] = { id, name, w, diff, f }; }
class B {
  constructor(w, n, b = 0) { this.w = w; this.n = n; this.b = b; }   // b は底上げ（縦のコースで使う）
  put(ch, x, h, w = 1, hh = 1) { for (let i = 0; i < w; i++) for (let j = 0; j < hh; j++) { const r = 10 - h - j - this.b; if ((r >= 0 || this.w.tall) && r < H) this.w.cols[this.n + x + i][r] = ch; } }
  pit(a, b, water) { for (let x = a; x <= b; x++) for (let r = G; r < H; r++) this.w.cols[this.n + x][r] = water && r > G ? '~' : ' '; }
  fish(x, h, n = 1, dx = 1, dh = 0) { for (let i = 0; i < n; i++) this.w.fish.push({ x: (this.n + x + i * dx) * T + 8, y: (10 - this.b - h - i * dh) * T + 8 }); }
  arc(x, h, n) { for (let i = 0; i < n; i++) this.w.fish.push({ x: (this.n + x + i) * T + 8, y: (10 - this.b - h) * T + 8 - Math.sin(Math.PI * i / (n - 1)) * 20 }); }
  sign(x, s) { this.w.signs.push({ x: (this.n + x) * T + 8, s, dy: -this.b * T }); }
  e(k, o) { this.w.ents.push(Object.assign({ k, ph: 0, i: this.w.ents.length }, o)); }
  // 坂。x から n 段のぼり、flat だけ平らで、n 段くだる
  hill(x, n, flat, down = n) {
    for (let i = 0; i < n; i++) { this.put('#', x + i, 0, 1, i); this.put('/', x + i, i); }
    this.put('#', x + n, 0, flat, n);
    for (let i = 0; i < down; i++) { const h = n - 1 - i; this.put('#', x + n + flat + i, 0, 1, h); this.put('\\', x + n + flat + i, h); }
  }
  foe(k, a, b, per, h = 0, ph = 0) { this.e(k, { a: this.X(a) + 8, b: this.X(b) + 8, y: this.Y(h), per, ph, l: this.X(a), r: this.X(b + 1) }); }
  mouse(a, b, per, h, ph) { this.foe('mouse', a, b, per, h, ph); }
  kuri(a, b, per, h, ph) { this.foe('kuri', a, b, per, h, ph); }
  thorn(x, h, w = 1, hh = 1) { this.put('z', x, h, w, hh); }
  roof(a, b, h) { for (let x = a; x <= b; x++) this.put('z', x, h, 1, 11 - h); }
  train(x0, v, pts) { const q = pts.map(([x, h]) => [this.X(x), this.Y(h)]); this.e('train', { x0: this.X(x0), v, pts: q, len: q[q.length - 1][0] - this.X(x0), l: this.X(x0), r: q[q.length - 1][0] + 48 }); }
  drop(x, lead, h = 0) { this.e('drop', { x: this.X(x), y0: 8, y: this.Y(h), lead, l: this.X(x) - lead, r: this.X(x + 1) }); }
  spin(x, h, R, per, n = 1, ph = 0) { this.e('spin', { x: this.X(x) + 8, y: this.Y(h) - 8, R, per, n, ph, l: this.X(x) - R, r: this.X(x + 1) + R }); }
  mata(x, h) { this.e('mata', { x: this.X(x) + 8, y: this.Y(h) - 8, l: this.X(x), r: this.X(x + 1) }); }
  chase(a, b, v) { this.w.chs.push({ a: this.X(a), b: this.X(b), v }); }
  ball(x, h, ph = 0) { this.foe('ball', x, x, 150, h, ph); }
  // からくり。x と h はタイル、w.st に状態を持つ
  at(k, x, h, o) { this.e(k, Object.assign({ x: this.X(x) + 8, y: this.Y(h) - 8, l: this.X(x), r: this.X(x + 1) }, o)); }
  // 乗り物。区間に入ると自動で乗る。レールは [x, 高さ] の折れ線
  drive(k, w, v) { this.w.vz.push({ k, v, a: this.X(0), b: this.X(w) }); if (k !== 'plane') this.pit(0, w - 1); }
  rail(pts, trig) { for (let i = 0; i + 1 < pts.length; i++) this.w.rail.push({ x0: this.X(pts[i][0]), y0: this.Y(pts[i][1]), x1: this.X(pts[i + 1][0]), y1: this.Y(pts[i + 1][1]), trig: trig === undefined ? null : this.X(trig), id: 'r' + this.w.rail.length }); }
  gate(x, h, win) { this.put('z', x, -2, 1, h + 2); this.roof(x, x, h + win); }
  air(w) { this.pit(0, w - 1, 1); this.w.cps[this.w.cps.length - 1].air = true; }
  leap(x, top, per, ph = 0) { this.e('leap', { x: this.X(x) + 8, y: this.Y(-2), top: this.Y(top), per, ph, l: this.X(x), r: this.X(x + 1) }); }
  bee(x, h, R, per, ph = 0) { this.e('bee', { x: this.X(x) + 8, y: this.Y(h) - 8, R, per, ph, l: this.X(x) - R, r: this.X(x + 1) + R }); }
  burr(x, h, amp, per, ph = 0) { this.e('burr', { x: this.X(x) + 8, y: this.Y(h) - 8, amp, per, ph, l: this.X(x), r: this.X(x + 1) }); }
  bell(x, h) { this.at('bell', x, h); }
  btn(x, h, dur) { this.e('btn', { x: this.X(x), y: this.Y(h), dur, l: this.X(x), r: this.X(x + 1) }); }
  keys(door, hh, list) { const ids = list.map(([x, h]) => { this.at('key', x, h); return this.w.ents.length - 1; }); this.put('L', door, 0, 1, hh); this.put('=', door, hh, 1, 11 - hh); this.w.lock[this.n + door] = ids; }
  kine(x, h, lead = 34) { this.e('kine', { x: this.X(x), y0: this.Y(h), y: this.Y(0) - 24, lead, l: this.X(x) - lead, r: this.X(x + 2) + lead }); }
  duck(x, h = 0) { this.e('duck', { x: this.X(x), y: this.Y(h), l: this.X(x), r: this.X(x + 2) }); }
  bal(x1, x2, h, M) { const g = this.w.ents.length, o = { y: this.Y(h), M, g, l: this.X(x1), r: this.X(x2 + 2) }; this.e('bal', { ...o, x: this.X(x1), s: 1, o: this.X(x2) }); this.e('bal', { ...o, x: this.X(x2), s: -1, o: this.X(x1) }); }
  wheel(x, h, R, per, n = 3) { for (let i = 0; i < n; i++) this.e('whl', { x: this.X(x) + 8, y: this.Y(h), R, per, ph: Math.abs(per) * i / n, hub: !i, l: this.X(x) - R - 16, r: this.X(x) + R + 32 }); }
  rope(x, L, A, per, ph = 0) { this.e('rope', { x: this.X(x) + 8, L, A, per, ph, l: this.X(x) - L, r: this.X(x) + L }); }
  box(x, h, a, sw, per, ph = 0) { this.at('box', x, h, { a, sw, per, ph }); }   // a を中心に ±sw 度ふれる。0 が右、-90 が上
  ghost(x, h, a, b, v = 1.45) { this.e('gho', { x: this.X(x) + 8, y: this.Y(h) - 8, v, l: this.X(a), r: this.X(b) }); }
  gun(x, h, x0, v, per, ph = 0) { this.e('gun', { x1: this.X(x), x0: this.X(x0), y: this.Y(h) - 8, v, per, ph, l: this.X(x0), r: this.X(x + 1) }); }
  gust(a, b, dir, per, on, ph = 0) { this.e('gust', { dir, per, on, ph, l: this.X(a), r: this.X(b) }); }
  moon(a, b) { this.e('moon', { l: this.X(a), r: this.X(b) }); }
  snake(L, v, pts) { const cells = []; let [x, h] = pts[0]; cells.push([this.n + x, 10 - h]); for (const [X, Y] of pts.slice(1)) while (x !== X || h !== Y) { if (x !== X) x += Math.sign(X - x); else h += Math.sign(Y - h); cells.push([this.n + x, 10 - h]); } const at = {}; cells.forEach(([c, q], i) => { at[c * 100 + q] = i; }); this.e('snk', { cells, at, L, v, l: this.X(pts[0][0]) - 100, r: this.X(pts[pts.length - 1][0]) + 100 }); this.w.snk.push(this.w.ents[this.w.ents.length - 1]); }
  X(x) { return (this.n + x) * T; }
  Y(h) { return (11 - h - this.b) * T; }              // 高さ h のタイルの底
  cuke(x, h = 0) { this.e('cuke', { x: this.X(x), y: this.Y(h), l: this.X(x), r: this.X(x + 1) }); }
  vac(a, b, per, ph = 0) { this.e('vac', { a: this.X(a), b: this.X(b), y: this.Y(0), per, ph, l: this.X(a), r: this.X(b + 2) }); }
  bask(x1, h1, x2, h2, per, ph = 0) { this.e('bask', { x1: this.X(x1), y1: this.Y(h1), x2: this.X(x2), y2: this.Y(h2), per, ph, l: this.X(Math.min(x1, x2)), r: this.X(Math.max(x1, x2) + 2) }); }
  crow(a, b, h, amp, per, ph = 0) { this.e('crow', { a: this.X(a), b: this.X(b), y: this.Y(h) - 8, amp, per, ph, l: this.X(a), r: this.X(b + 1) }); }
  pot(x, L, A, per, ph = 0) { this.e('pot', { x: this.X(x) + 8, L, A, per, ph, l: this.X(x) - L, r: this.X(x) + L }); }
  yarn(x1, x0, v, per) { this.e('yarn', { x1: this.X(x1), x0: this.X(x0), y: this.Y(0), v, per, l: this.X(x0), r: this.X(x1 + 1) }); }
  spr(x, ph, per = 150, on = 64) { this.e('spr', { x: this.X(x), y: this.Y(0), per, on, ph, l: this.X(x), r: this.X(x + 1) }); }
  shut(x, per, ph) { this.put('=', x, 4, 1, 7); this.e('shut', { x: this.X(x), y: this.Y(0), per, ph, l: this.X(x), r: this.X(x + 1) }); }
  fan(x, h, top) { this.e('fan', { x: this.X(x), y: this.Y(h), top: this.Y(top), l: this.X(x), r: this.X(x + 2) }); }
  dog(x) { this.e('dog', { x: this.X(x), y: this.Y(0), id: this.w.dog.length, l: this.X(x) - 80, r: this.X(x) + 112 }); this.w.dog.push({ n: 0, a: 0 }); }
}

chunk('steps', 'つみきの段々', 24, 0, c => { c.sign(3, '{m}で あるく　{j}で ジャンプ'); c.put('=', 7, 0, 2, 1); c.put('=', 9, 0, 2, 2); c.put('=', 11, 0, 2, 3); c.put('=', 17, 0, 2, 2); c.fish(7, 1, 2); c.fish(9, 2, 2); c.fish(11, 3, 2); c.arc(13, 3, 4); });
chunk('gaps', 'とびとびの床', 25, 0, c => { c.pit(5, 7); c.pit(11, 14); c.pit(18, 20); c.arc(4, 1, 5); c.arc(10, 1, 6); c.arc(17, 1, 5); });
chunk('float', 'ふわふわジャンプ', 24, 0, c => { c.sign(3, 'ジャンプを 押しつづけると ふわふわ とぶ'); c.pit(7, 13, 1); c.arc(6, 2, 9); c.put('-', 17, 2, 3); c.fish(17, 3, 3); });
chunk('squeeze', 'せまいすきま', 26, 0, c => { c.sign(3, '{d}で とろける　せまい すきまも とおれる'); c.put('=', 8, 1, 6, 10); c.fish(8, 0, 6); c.put('=', 18, 1, 3, 10); c.fish(18, 0, 3); });
chunk('post', 'つめとぎ柱', 28, 0, c => { c.sign(3, 'なわの柱は 押しつけると のぼれる'); c.put('S', 8, 0, 1, 6); c.put('=', 9, 0, 4, 6); c.fish(7, 1, 5, 0, 1); c.fish(9, 6, 4); c.put('S', 19, 0, 1, 4); c.put('=', 20, 0, 2, 4); c.fish(19, 4, 3); });
chunk('cactus', 'サボテン畑', 27, 0, c => { c.put('x', 6, 0); c.put('x', 10, 0, 2); c.put('-', 14, 2, 4); c.put('x', 14, 0, 4); c.put('x', 21, 0, 2); c.arc(5, 1, 3); c.fish(14, 3, 4); c.arc(20, 1, 4); });
chunk('cuke', 'きゅうりだ！', 25, 1, c => { c.sign(3, 'きゅうりに さわると びっくり大ジャンプ'); c.cuke(8); c.put('=', 11, 0, 3, 5); c.fish(8, 2, 4, 0, 1); c.fish(11, 5, 3); c.cuke(18); c.fish(18, 2, 5, 0, 1); });
chunk('vac', 'おそうじロボ', 27, 1, c => { c.sign(3, 'おそうじロボは 上に のれる　よこは いたい'); c.vac(6, 13, 260); c.vac(15, 21, 220, 60); c.put('=', 14, 0); c.put('-', 9, 3, 3); c.fish(9, 4, 3); c.fish(16, 2, 4); });
chunk('bask', 'せんたくかご', 29, 1, c => { c.pit(5, 23, 1); c.bask(6, 0, 12, 0, 260); c.bask(21, 0, 15, 0, 260); c.fish(8, 2, 5); c.fish(16, 2, 5); });
chunk('lift', 'かごエレベーター', 24, 1, c => { c.pit(9, 11, 1); c.bask(9, 0, 9, 7, 300); c.put('=', 12, 0, 3, 8); c.fish(10, 3, 5, 0, 1); c.fish(12, 8, 3); });
chunk('yarn', 'ころがる毛糸玉', 30, 1, c => { c.yarn(27, 4, 1.15, 125); c.put('-', 12, 2, 3); c.put('-', 19, 2, 3); c.fish(12, 3, 3); c.fish(19, 3, 3); });
chunk('spr', 'スプリンクラー', 27, 1, c => { c.spr(7, 0); c.spr(13, 50); c.spr(19, 100); c.fish(9, 0, 3); c.fish(15, 0, 3); c.fish(21, 0, 2); });
chunk('crumb', 'へこむ段ボール', 28, 1, c => { c.pit(6, 21, 1); c.put('B', 6, -1, 4); c.put('B', 12, -1, 3); c.put('B', 17, 0, 3); c.fish(6, 0, 4); c.fish(12, 0, 3); c.fish(17, 1, 3); });
chunk('dog', 'いねむり犬', 28, 1, c => { c.sign(3, 'いぬが ねてる……　とろけて そーっと とおろう'); c.dog(13); c.fish(8, 0, 4); c.fish(17, 0, 4); });
chunk('shut', 'がたがたシャッター', 28, 2, c => { c.shut(8, 170, 0); c.shut(14, 170, 60); c.shut(20, 170, 120); c.fish(10, 0, 3); c.fish(16, 0, 3); });
chunk('crow', 'カラスの通り道', 28, 2, c => { c.crow(6, 21, 2, 22, 300); c.crow(7, 22, 4, 26, 380, 150); c.pit(12, 14); c.arc(11, 1, 5); });
chunk('pots', 'ゆれる植木鉢', 29, 2, c => { c.pot(8, 150, .55, 150); c.pot(14, 150, .55, 150, 50); c.pot(20, 150, .55, 150, 100); c.fish(10, 0, 3); c.fish(16, 0, 3); });
chunk('fan', 'せんぷうきの谷', 29, 2, c => { c.sign(3, 'かぜの上で ふわふわすると 上に あがれる'); c.pit(7, 21); c.fan(10, -2, 6); c.fan(16, -2, 6); c.fish(10, 4, 2); c.fish(16, 4, 2); c.fish(13, 3, 2); });
chunk('fanwall', 'せんぷうき登り', 25, 2, c => { c.fan(8, 0, 10); c.put('=', 11, 0, 3, 8); c.fish(8, 3, 5, 0, 1); c.fish(9, 3, 5, 0, 1); c.fish(11, 8, 3); });
chunk('posts', '柱から柱へ', 29, 2, c => { c.pit(6, 22, 1); c.put('S', 9, -3, 1, 8); c.put('S', 14, -3, 1, 10); c.put('S', 19, -3, 1, 8); c.fish(8, 1, 4, 0, 1); c.fish(13, 3, 4, 0, 1); c.arc(15, 5, 4); });
chunk('crumbcrow', '段ボールとカラス', 30, 3, c => { c.pit(6, 23, 1); c.put('B', 6, -1, 4); c.put('B', 12, 0, 3); c.put('B', 17, 1, 3); c.put('B', 22, -1, 2); c.crow(8, 21, 4, 24, 340); c.fish(12, 1, 3); c.fish(17, 2, 3); });
chunk('cukepost', 'きゅうりで柱へ', 27, 3, c => { c.cuke(6); c.pit(8, 10); c.put('=', 11, 0, 3, 8); c.put('S', 11, 3, 1, 5); c.fish(6, 2, 4, 0, 1); c.fish(10, 4, 4, 0, 1); c.fish(11, 8, 3); c.put('x', 18, 0, 2); });
chunk('sprmelt', '水びたしの抜け道', 28, 3, c => { c.put('=', 5, 1, 4, 10); c.spr(11, 0, 150, 60); c.put('=', 13, 1, 3, 10); c.spr(18, 70, 150, 60); c.put('=', 20, 1, 4, 10); c.fish(5, 0, 4); c.fish(13, 0, 3); c.fish(20, 0, 4); });
chunk('baskpot', 'かごと植木鉢', 30, 3, c => { c.pit(5, 24, 1); c.bask(6, 0, 12, 0, 280); c.bask(22, 0, 16, 0, 280); c.pot(14, 140, .5, 170); c.fish(8, 2, 4); c.fish(18, 2, 4); });
chunk('fancrow', '風とカラス', 30, 3, c => { c.pit(7, 22); c.fan(10, -2, 6); c.fan(17, -2, 6); c.crow(8, 20, 2, 14, 330, 40); c.fish(10, 5, 2); c.fish(17, 5, 2); });
chunk('postpot', '柱と植木鉢', 29, 3, c => { c.pit(6, 22, 1); c.put('S', 9, -3, 1, 6); c.put('S', 14, -3, 1, 8); c.put('S', 19, -3, 1, 6); c.pot(17, 60, .9, 160); c.fish(13, 1, 4, 0, 1); });

// ---- 新しい動きを使う部品 ----
chunk('mice', 'ぜんまいネズミ', 27, 0, c => { c.sign(3, 'ネズミの おもちゃは ふんづけよう'); c.mouse(8, 12, 240); c.put('=', 14, 0, 2, 2); c.mouse(17, 21, 220); c.mouse(18, 22, 260, 0, 130); c.fish(9, 2, 3); c.fish(14, 2, 2); c.fish(18, 2, 4); });
chunk('slope', 'すべりだい', 29, 0, c => { c.sign(2, '坂の上で {d}を いれると すべる　そのまま ジャンプ！'); c.hill(6, 4, 3); c.pit(20, 24); c.fish(10, 4, 3); c.arc(18, 2, 8); });
chunk('shoji', 'しょうじ やぶり', 27, 1, c => { c.sign(3, 'ダッシュは おしっぱなしで はしる　しょうじも やぶれる'); for (const x of [9, 15, 21]) { c.put('P', x, 0, 1, 4); c.put('=', x, 4, 1, 7); } c.fish(11, 0, 3); c.fish(17, 0, 3); });
chunk('dashgap', 'ダッシュで とびこえ', 27, 1, c => { c.sign(3, 'ジャンプ中の ダッシュで もっと とおくへ'); c.pit(7, 17, 1); c.fish(8, 3, 4); c.fish(13, 2, 4); });
chunk('slam', 'もちドスン', 28, 1, c => { c.sign(4, 'ジャンプして {d}で ドスン！　ひびの ゆかを ぬける'); c.pit(11, 12); c.put('#', 11, -3, 2); c.put('K', 11, -1, 2); c.put(' ', 13, -2, 9); c.put(' ', 20, -1, 3); c.put(' ', 22, -2); c.put('=', 15, 0, 3, 11); c.fish(14, -2, 6); c.fish(21, 1, 2); });
chunk('wallkick', 'かべキックの すきま', 27, 1, c => { c.sign(3, 'かべに くっついて ジャンプで かべキック'); c.put('=', 9, 2, 1, 9); c.put('=', 13, 0, 3, 8); c.fish(10, 3, 1); c.fish(12, 4, 1); c.fish(10, 6, 1); c.fish(12, 7, 1); c.fish(13, 8, 3); c.mouse(18, 22, 220); });
chunk('ball', 'ふうせん金魚', 30, 1, c => { c.sign(2, 'ふうせんを ふむと ポヨンと はねる'); c.pit(6, 23, 1); c.ball(9, 1); c.ball(13, 2, 50); c.ball(17, 2, 100); c.ball(21, 1, 20); c.fish(11, 4); c.fish(15, 5); c.fish(19, 4); });
chunk('kuri', 'いがぐり ころころ', 28, 1, c => { c.sign(3, 'いがぐりは ふむと いたい　ドスンか ダッシュで'); c.kuri(8, 12, 320); c.put('=', 14, 0, 2, 2); c.kuri(17, 20, 260); c.kuri(19, 23, 300, 0, 90); c.fish(8, 3, 4); c.fish(18, 3, 4); });
chunk('bigslide', 'ながーい坂', 38, 2, c => { c.hill(4, 7, 2); c.mouse(20, 21, 130); c.pit(23, 32, 1); c.fish(11, 7, 2); c.arc(22, 3, 11); });
chunk('slidedoor', 'すべって やぶって', 36, 2, c => { c.hill(4, 6, 2); for (const x of [21, 24]) { c.put('P', x, 0, 1, 3); c.put('=', x, 3, 1, 8); } c.pit(28, 31); c.fish(10, 6, 2); c.fish(19, 0, 2); c.arc(27, 1, 6); });
chunk('superkyu', 'ドスンきゅうり', 27, 2, c => { c.sign(2, 'きゅうりに ドスンすると 超大ジャンプ'); c.cuke(9); c.put('=', 12, 0, 3, 9); c.fish(9, 3, 6, 0, 1); c.fish(12, 9, 3); c.kuri(18, 22, 280); });
chunk('tower', 'かべキックの塔', 34, 3, c => { c.pit(6, 9); c.put('=', 11, 2, 1, 9); c.put('=', 15, 0, 1, 7); c.put('=', 16, 0, 4, 7); c.mouse(17, 18, 200, 7); c.pit(20, 26, 1); c.ball(22, 4); c.ball(25, 3, 60); c.fish(12, 5); c.fish(14, 6); c.fish(16, 9, 4); });
chunk('undou', '障子と金魚', 36, 3, c => { c.put('P', 6, 0, 1, 4); c.put('=', 6, 4, 1, 7); c.pit(9, 25, 1); c.ball(12, 1); c.ball(16, 2, 40); c.crow(13, 23, 4, 16, 320); c.ball(21, 2, 90); c.put('P', 29, 0, 1, 4); c.put('=', 29, 4, 1, 7); c.fish(14, 4); c.fish(18, 5); c.fish(24, 3); });
chunk('slamrun', 'ぬけ道と犬', 40, 3, c => { c.pit(7, 8); c.put('#', 7, -3, 2); c.put('K', 7, -1, 2); c.put(' ', 9, -2, 7); c.put('=', 10, 0, 3, 11); c.put(' ', 14, -1, 2); c.fish(10, -2, 4); c.dog(25); c.fish(20, 0, 3); c.fish(29, 0, 3); });

// ---- 難しい部品 ----
chunk('blink1', 'ちかちか ざぶとん', 33, 3, c => { c.sign(2, 'ざぶとんは かわりばんこに きえる'); c.pit(6, 28, 1); c.put('1', 7, 0, 3); c.put('2', 12, 1, 3); c.put('1', 17, 2, 3); c.put('2', 22, 1, 3); c.put('1', 26, 0, 2); c.roof(5, 28, 6); c.fish(13, 2); c.fish(18, 3); c.fish(23, 2); });
chunk('blinkclimb', 'ちかちか のぼり', 29, 4, c => { c.thorn(12, 0, 6); c.put('1', 7, 1, 3); c.put('2', 12, 3, 3); c.put('1', 7, 5, 3); c.put('2', 12, 6, 3); c.put('=', 18, 0, 3, 9); c.crow(5, 16, 6, 14, 300); c.fish(8, 2); c.fish(13, 4); c.fish(8, 6); c.fish(18, 9, 3); });
chunk('thorns', 'いばらの ろうか', 34, 3, c => { c.sign(2, 'ジャンプは ちょんと おすと ひくく とべる'); c.roof(6, 29, 3); c.thorn(10, 0); c.pit(14, 15); c.thorn(19, 0); c.thorn(20, 0); c.pit(24, 26); c.fish(10, 1); c.fish(14, 1, 2); c.fish(19, 1, 2); c.fish(24, 1, 3); });
chunk('spin1', 'まわる毛糸', 34, 3, c => { c.spin(9, 2, 44, 150); c.pit(13, 14); c.spin(18, 2, 44, 130, 1, 60); c.pit(22, 23); c.spin(27, 2, 44, 170, 2); c.fish(8, 0, 3); c.fish(17, 0, 3); c.fish(26, 0, 3); });
chunk('spin2', '毛糸の とび石', 38, 5, c => { c.pit(5, 33, 1); for (const [x, h] of [[8, 0], [14, 1], [20, 2], [26, 1]]) c.put('=', x, h - 1, 2, 1); c.spin(11, 2, 44, 120, 2); c.spin(17, 3, 44, 140, 2, 30); c.spin(23, 3, 44, 120, 2, 60); c.spin(30, 2, 44, 150, 2, 10); c.roof(5, 33, 8); c.fish(8, 1, 2); c.fish(14, 2, 2); c.fish(20, 3, 2); c.fish(26, 2, 2); });
chunk('drop1', 'おちてくる うえきばち', 34, 3, c => { c.sign(2, 'うえに ちゅうい！'); for (const [x, l] of [[7, 60], [11, 92], [15, 60], [18, 96], [25, 70], [28, 100]]) c.drop(x, l); c.pit(20, 22); c.thorn(13, 0); c.fish(9, 0, 2); c.fish(16, 0, 2); c.fish(26, 0, 2); });
chunk('belt1', 'さかさまベルト', 34, 3, c => { c.put('<', 6, -1, 9); c.pit(15, 17); c.put('<', 18, -1, 10); c.thorn(9, 0); c.thorn(12, 0, 2); c.thorn(21, 0, 2); c.thorn(25, 0); c.drop(19, 80); c.drop(23, 80); c.roof(6, 27, 5); c.fish(10, 0, 2); c.fish(23, 0, 2); });
chunk('beltshut', 'ベルトとシャッター', 36, 4, c => { c.put('>', 6, -1, 7); c.shut(10, 150, 0); c.pit(13, 15); c.put('<', 16, -1, 6); c.shut(19, 130, 40); c.pit(22, 23); c.put('>', 24, -1, 7); c.shut(28, 140, 90); c.thorn(30, 0); c.fish(11, 0); c.fish(17, 0, 2); c.fish(26, 0, 2); });
chunk('train1', 'おもちゃの でんしゃ', 58, 3, c => { c.sign(2, 'でんしゃは のると はしりだす'); c.pit(7, 51, 1); c.train(7, 1.7, [[7, 0], [49, 0]]); c.thorn(16, 0); c.roof(22, 23, 1); c.thorn(28, 0, 1, 2); c.roof(33, 35, 1); c.thorn(40, 0); c.crow(36, 48, 2, 14, 260); c.roof(45, 46, 1); c.fish(16, 2); c.fish(22, 0, 2); c.fish(28, 3); c.fish(33, 0, 3); });
chunk('train2', 'あばれ でんしゃ', 66, 5, c => { c.pit(6, 60, 1); c.train(6, 2.1, [[6, 0], [14, 0], [20, 3], [27, 3], [32, 0]]); c.thorn(12, 0, 1, 2); c.roof(17, 18, 4); c.spin(24, 6, 44, 90, 2); c.train(38, 2.3, [[38, 0], [46, 0], [51, 2], [57, 2]]); c.roof(29, 30, 4); c.roof(43, 44, 1); c.thorn(48, 1, 1, 2); c.roof(53, 54, 3); c.fish(12, 3); c.fish(24, 3); c.arc(34, 2, 4); c.fish(43, 0, 2); });
chunk('mata1', 'またたび わたり', 42, 4, c => { c.sign(2, 'またたびで ダッシュと ふわふわが もどる'); c.pit(6, 36, 1); c.mata(15, 3); c.mata(22, 4); c.mata(29, 3); c.fish(12, 3); c.fish(19, 4); c.fish(26, 4); c.fish(33, 2); });
chunk('mata2', 'いばらの まど', 48, 5, c => { c.pit(6, 42, 1); const gate = (x, h) => { c.put('z', x, -2, 1, h + 2); c.roof(x, x, h + 5); }; gate(13, 1); c.mata(17, 3); gate(21, 3); c.mata(25, 4); gate(29, 2); c.mata(33, 3); gate(37, 0); c.fish(13, 2); c.fish(21, 5); c.fish(29, 3); c.fish(37, 2); });
chunk('vacs', 'そうじロボの むれ', 36, 4, c => { c.roof(5, 30, 4); c.vac(6, 13, 190); c.vac(12, 20, 170, 40); c.vac(18, 25, 150, 90); c.vac(24, 29, 130, 20); c.thorn(15, 0); c.thorn(23, 0); c.fish(9, 2, 2); c.fish(16, 2, 2); c.fish(22, 2, 2); });
chunk('wallthorn', 'いばらの かべキック', 30, 4, c => { c.sign(3, 'ひだりの かべから　くっついたら すぐ けろう'); c.put('=', 9, 2, 1, 9); c.put('=', 14, 0, 3, 9); c.thorn(13, 2); c.thorn(10, 6); c.fish(11, 3); c.fish(12, 5); c.fish(11, 7); c.fish(14, 9, 3); c.kuri(20, 24, 240); });
chunk('goldrun', '金魚の つりばし', 50, 4, c => { c.pit(6, 44, 1); c.roof(6, 44, 8); for (const [x, h, p] of [[10, 1, 0], [15, 2, 40], [20, 1, 80], [31, 1, 10], [36, 2, 50], [41, 1, 90]]) c.ball(x, h, p); c.put('B', 25, 0, 2); c.crow(12, 22, 4, 12, 260); c.crow(30, 42, 5, 14, 240, 70); c.fish(12, 4); c.fish(17, 4); c.fish(25, 1, 2); c.fish(33, 4); c.fish(38, 4); });
chunk('slidejump', '大すべり 大ジャンプ', 50, 4, c => { c.sign(1, 'すべった いきおいで とびこえろ'); c.hill(4, 7, 2); c.pit(23, 37, 1); c.thorn(30, 0, 1, 2); c.put('z', 30, -2, 1, 2); c.arc(23, 4, 9); });
chunk('crumbrun', 'くずれる ながい橋', 44, 4, c => { c.pit(6, 37, 1); c.put('B', 6, -1, 8); c.put('B', 16, -1, 7); c.put('B', 25, 0, 5); c.put('B', 32, -1, 6); c.thorn(10, 0); c.thorn(19, 0, 2); c.drop(13, 90, -2); c.drop(22, 90, -2); c.drop(28, 80, -2); c.drop(35, 90, -2); c.roof(6, 37, 6); c.fish(8, 0); c.fish(17, 0); c.fish(27, 1); c.fish(34, 0); });
chunk('postspin', '柱と まわる毛糸', 38, 5, c => { c.pit(6, 32, 1); c.put('S', 9, -3, 1, 8); c.put('S', 17, -3, 1, 10); c.put('S', 25, -3, 1, 8); c.spin(13, 4, 44, 130, 2); c.spin(21, 5, 44, 120, 2, 40); c.spin(29, 3, 44, 140, 2, 20); c.fish(8, 2, 3, 0, 1); c.fish(16, 3, 4, 0, 1); c.fish(24, 2, 3, 0, 1); });
chunk('blinkspin', 'ちかちか ぐるぐる', 42, 5, c => { c.pit(5, 37, 1); c.put('1', 7, 0, 3); c.put('2', 13, 1, 3); c.put('1', 19, 2, 3); c.put('2', 25, 1, 3); c.put('1', 31, 0, 3); c.spin(11, 3, 30, 168, 1, 112); c.spin(17, 4, 30, 168, 1, 154); c.spin(23, 4, 30, 168, 1, 28); c.spin(29, 3, 30, 168, 1, 70); c.roof(5, 37, 8); c.fish(8, 1); c.fish(14, 2); c.fish(20, 3); c.fish(26, 2); });
chunk('chase1', 'きょだい そうじき', 74, 4, c => { c.sign(1, 'にげろ！！'); c.chase(5, 68, 2.25); c.put('=', 10, 0, 2, 2); c.pit(15, 18); c.put('P', 22, 0, 1, 4); c.put('=', 22, 4, 1, 7); c.thorn(26, 0, 2); c.put('=', 31, 1, 4, 10); c.pit(38, 41); c.put('=', 44, 0, 1, 2); c.put('=', 47, 0, 1, 3); c.thorn(50, 0, 2); c.put('P', 54, 0, 1, 4); c.put('=', 54, 4, 1, 7); c.pit(57, 61); c.thorn(65, 0); c.fish(16, 2, 2); c.fish(32, 0, 2); c.fish(39, 2, 2); c.fish(58, 2, 3); });
chunk('chase2', 'そうじきと さか', 84, 5, c => { c.chase(4, 78, 2.6); c.hill(8, 4, 1); c.pit(18, 26); c.put('B', 27, -1, 1); c.mouse(29, 31, 150); c.put('=', 34, 0, 2, 2); c.put('=', 38, 1, 3, 10); c.drop(43, 100); c.drop(47, 100); c.hill(50, 5, 1); c.pit(62, 71, 1); c.thorn(74, 0, 2); c.arc(18, 3, 8); c.fish(38, 0, 3); c.arc(62, 3, 9); });

// ---- からくりの部品 ----
chunk('keys', 'すずの とびら', 36, 3, c => { c.sign(2, 'すずを 3つ あつめると とびらが ひらく'); c.put('-', 7, 2, 3); c.thorn(10, 0, 5); c.put('-', 13, 4, 3); c.put('=', 18, 1, 5, 3); c.kuri(24, 28, 260); c.keys(30, 4, [[8, 3], [14, 7], [20, 0]]); c.fish(8, 5, 2); c.fish(18, 4, 4); });
chunk('bell', 'からくり スイッチ', 42, 3, c => { c.sign(2, 'スズに さわると 赤と青が いれかわる'); c.bell(6, 3); c.pit(9, 14); c.put('q', 9, -1, 6); c.put('o', 18, 0, 1, 11); c.bell(22, 3); c.pit(25, 31); c.put('o', 25, -1, 7); c.thorn(28, 0); c.put('q', 35, 0, 1, 11); c.fish(10, 1, 4); c.fish(26, 2, 4); });
chunk('kine', 'きねの エレベーター', 38, 3, c => { c.sign(2, 'きねは うえに のれる　もどるとき いっしょに あがろう'); c.kine(8, 6); c.kine(16, 8, 24); c.put('=', 19, 0, 3, 8); c.kine(26, 6); c.kine(30, 6); c.fish(17, 3, 5, 0, 1); c.fish(19, 8, 3); c.fish(28, 0, 2); });
chunk('ducks', 'しずむ あひる', 38, 3, c => { c.sign(2, 'あひるは のると しずむ'); c.pit(6, 31, 1); for (const x of [7, 12, 17, 22, 27]) c.duck(x); c.thorn(15, 0, 1, 1); c.thorn(25, 0, 1, 2); c.crow(10, 28, 4, 12, 300); c.roof(6, 31, 7); c.fish(10, 2, 2); c.fish(15, 3, 1); c.fish(20, 2, 2); });
chunk('flip', 'うらがえる ざぶとん', 44, 3, c => { c.sign(2, 'ジャンプするたび オレンジと みどりが いれかわる'); c.pit(6, 37, 1); c.put('4', 7, 0, 3); c.put('3', 12, 1, 3); c.put('4', 17, 3, 3); c.put('4', 20, 1, 4); c.put('3', 27, 2, 3); c.put('4', 32, 1, 4); c.roof(6, 37, 9); c.fish(8, 1); c.fish(13, 2); c.fish(18, 4); c.fish(21, 2, 2); c.fish(28, 3); });
chunk('planes', 'かみひこうき', 42, 4, c => { c.sign(2, 'かみひこうきは ふんで わたれる'); c.pit(8, 31, 1); c.gun(37, 2, 5, 1.5, 58); c.gun(37, 5, 14, 1.7, 120, 30); c.put('=', 37, 0, 2, 3); c.fish(12, 4, 2); c.fish(18, 4, 2); c.fish(25, 4, 2); });
chunk('balance', 'てんびん かご', 44, 4, c => { c.sign(2, 'のったほうが さがり むこうが あがる'); c.pit(6, 37, 1); c.bal(8, 14, 1, 40); c.bal(21, 27, 2, 48); c.thorn(18, -2, 1, 3); c.thorn(33, -2, 1, 4); c.roof(6, 37, 9); c.fish(8, 2, 2); c.fish(14, 3, 2); c.fish(21, 4, 2); c.fish(27, 5, 2); });
chunk('timer', 'キッチンタイマー', 48, 4, c => { c.sign(2, 'スイッチを ふむと すこしのあいだ 足場が でる'); c.btn(7, 0, 270); c.pit(10, 39, 1); for (const [x, h, n] of [[11, 0, 3], [16, 2, 2], [21, 4, 2], [26, 2, 2], [31, 3, 2], [36, 1, 3]]) c.put('T', x, h, n); c.spin(24, 6, 30, 120); c.fish(12, 1); c.fish(16, 3, 2); c.fish(21, 5, 2); c.fish(31, 4, 2); });
chunk('wheels', 'かんらんしゃ', 42, 4, c => { c.pit(6, 35, 1); c.wheel(12, 2, 44, 330); c.wheel(22, 4, 44, -330); c.wheel(31, 3, 36, 280); c.crow(16, 30, 7, 10, 300); c.fish(12, 5, 2); c.fish(22, 7, 2); c.fish(31, 6, 2); });
chunk('ropes', 'カーテンの ひも', 46, 4, c => { c.sign(1, 'ひもに とびついて　ゆれに あわせて ジャンプ'); c.pit(6, 37, 1); c.rope(10, 124, .75, 150); c.rope(19, 120, .8, 150, 75); c.rope(28, 116, .8, 150); c.thorn(14, -2, 1, 3); c.thorn(23, -2, 1, 4); c.fish(14, 3); c.fish(23, 4); c.fish(33, 3, 2); });
chunk('gusts', 'とっぷう ベランダ', 46, 4, c => { c.sign(2, 'とっぷうは とろけると とばされない'); c.pit(6, 38, 1); for (const x of [8, 14, 20, 26, 32]) c.put('=', x, -1, 3); c.gust(5, 39, -1, 190, 90); c.thorn(12, 0); c.thorn(24, 0, 1, 2); c.roof(6, 38, 7); c.fish(9, 0, 1); c.fish(15, 0, 1); c.fish(21, 0, 1); c.fish(33, 0, 1); });
chunk('ice', 'つるつる ゆか', 46, 4, c => { c.sign(2, 'ワックスの ゆかは きゅうに とまれない'); c.put('i', 5, -1, 36); c.pit(11, 13); c.thorn(18, 0); c.pit(22, 25); c.kuri(28, 32, 220); c.thorn(35, 0, 2); c.drop(20, 80); c.drop(33, 80); c.pit(39, 40); c.fish(8, 0, 2); c.fish(15, 0, 2); c.fish(23, 2, 2); });
chunk('moon', 'つきの おへや', 56, 4, c => { c.sign(1, 'つきの へやでは からだが かるい'); c.moon(4, 50); c.pit(6, 49); const gate = (x, h) => { c.put('z', x, -2, 1, h + 2); c.roof(x, x, h + 4); }; for (const x of [10, 21, 32, 43]) c.put('=', x, -1, 2); gate(16, 5); gate(27, 1); gate(38, 6); gate(48, 0); c.fish(16, 6, 2, 0, 1); c.fish(27, 2, 2, 0, 1); c.fish(38, 7, 2, 0, 1); });
chunk('ghosts', 'うしろの おばけ', 58, 4, c => { c.sign(1, 'おばけは みていると うごかない'); c.ghost(13, 1, 4, 54); c.thorn(9, 0); c.pit(18, 20); c.put('=', 24, 1, 4, 3); c.thorn(31, 0, 2); c.ghost(36, 2, 28, 56, 1.3); c.pit(40, 43); c.thorn(47, 0); c.roof(6, 52, 7); c.fish(15, 0, 2); c.fish(24, 0, 4); c.fish(41, 2, 2); });
chunk('cannon', 'だんボール たいほう', 60, 5, c => { c.sign(1, 'はこに はいって ジャンプで はっしゃ！'); c.pit(6, 53, 1); c.box(9, 2, -45, 35, 130); c.box(21, 4, -30, 40, 140); c.box(32, 4, -40, 40, 120); c.box(44, 5, -10, 50, 120); c.thorn(15, -2, 1, 4); c.thorn(27, -2, 1, 5); c.thorn(38, -2, 1, 5); c.roof(6, 53, 10); c.fish(15, 5); c.fish(27, 6); c.fish(39, 6); });
chunk('snake', 'のびる しっぽ', 64, 5, c => { c.sign(1, 'しっぽは のると みちを すすむ'); c.pit(6, 57, 1); c.snake(5, 9, [[6, 0], [17, 0], [17, 3], [28, 3], [28, 1], [38, 1], [38, 4], [46, 4], [46, 0], [57, 0]]); c.thorn(13, 1); c.thorn(22, 4); c.roof(25, 26, 6); c.thorn(33, 2, 1, 2); c.spin(42, 7, 30, 110); c.roof(51, 52, 3); c.fish(13, 3); c.fish(22, 6); c.fish(33, 5); c.fish(51, 1, 2); });
chunk('bellchase', 'すずと そうじき', 78, 5, c => { c.sign(1, 'スズに さわるか　さけるか'); c.chase(5, 72, 2.05); c.bell(12, 2); c.put('o', 17, 0, 1, 11); c.pit(22, 27); c.put('q', 22, -1, 6); c.thorn(25, 0); c.bell(33, 2); c.put('q', 38, 0, 1, 11); c.pit(43, 49); c.put('o', 43, -1, 7); c.bell(53, 0); c.pit(57, 62); c.put('o', 57, -1, 6); c.thorn(66, 0, 2); c.fish(23, 2, 2); c.fish(45, 1, 3); c.fish(58, 1, 3); });
chunk('ropebox', 'ひもと たいほう', 56, 5, c => { c.pit(6, 47, 1); c.rope(10, 122, .8, 140); c.box(19, 3, -30, 45, 120); c.rope(31, 118, .8, 140, 70); c.box(40, 3, -35, 45, 110); c.thorn(15, -2, 1, 4); c.thorn(25, -2, 1, 5); c.thorn(36, -2, 1, 4); c.fish(15, 4); c.fish(25, 6); c.fish(36, 4); });

// ---- 入門コースの部品。文中の {m}{j}{k}{d} は、使っている操作機器の呼び名に置きかわる。難しさ9 は「どこまでも」に出さない印 ----
chunk('t_walk', 'あるく と ジャンプ', 34, 9, c => { c.sign(3, '{m}で あるく'); c.fish(5, 0, 4); c.sign(12, '{j}で ジャンプ　ながく おすと たかい'); c.put('=', 15, 0, 3, 1); c.put('=', 18, 0, 3, 2); c.put('=', 26, 0, 3, 2); c.fish(15, 1, 3); c.fish(18, 2, 3); c.arc(21, 2, 5); });
chunk('t_glide', 'ふわふわ', 30, 9, c => { c.sign(3, '{j}を おしつづけると ふわふわ とぶ'); c.pit(9, 11); c.pit(17, 22); c.arc(8, 1, 5); c.arc(16, 2, 8); });
chunk('t_melt', 'とろける', 30, 9, c => { c.sign(3, '{d}で とろける　{m}で そのまま すすむ'); c.put('=', 9, 1, 4, 10); c.put('=', 19, 1, 5, 10); c.fish(9, 0, 4); c.fish(19, 0, 5); });
chunk('t_run', 'はしる', 36, 9, c => { c.sign(3, '{k}を おしっぱなしで はしる'); c.fish(8, 0, 6); c.put('P', 18, 0, 1, 4); c.put('=', 18, 4, 1, 7); c.sign(14, 'はしったまま しょうじに ぶつかると やぶれる'); c.pit(26, 29); c.arc(25, 2, 6); });
chunk('t_stomp', 'ふむ', 32, 9, c => { c.sign(3, 'ネズミは うえから ふもう　よこから ふれると いたい'); c.mouse(11, 14, 300); c.put('=', 18, 0, 2, 1); c.mouse(22, 26, 300); c.fish(11, 2, 3); c.fish(22, 2, 4); });
chunk('t_slide', 'さかを すべる', 36, 9, c => { c.sign(3, 'さかの うえで {d}を いれると すべる'); c.hill(8, 3, 4); c.fish(11, 3, 4); c.sign(19, 'すべって {j}で とおくへ とべる'); c.hill(21, 3, 1); c.pit(30, 32); c.arc(28, 1, 6); });
chunk('t_post', 'はしらを のぼる', 30, 9, c => { c.sign(3, 'なわの はしらに {m}で おしつけると のぼる'); c.put('S', 9, 0, 1, 4); c.put('=', 10, 0, 4, 4); c.put('S', 20, 0, 1, 6); c.put('=', 21, 0, 3, 6); c.fish(8, 1, 3, 0, 1); c.fish(10, 4, 4); c.fish(21, 6, 3); });
chunk('t_slam', 'ドスン', 34, 9, c => { c.sign(3, 'ジャンプして {d}で ドスン！'); c.kuri(9, 11, 320); c.sign(16, 'ひびの ゆかも ドスンで ぬける'); c.pit(19, 20); c.put('#', 19, -3, 2); c.put('K', 19, -1, 2); c.put(' ', 21, -2, 6); c.put(' ', 25, -1, 2); c.put('=', 22, 0, 2, 11); c.fish(20, -2, 5); });
chunk('t_kick', 'かべキック', 32, 9, c => { c.sign(3, 'かべに おしつけて くっつき {j}で かべキック'); c.put('=', 10, 2, 1, 9); c.put('=', 14, 0, 4, 6); c.fish(11, 3, 1); c.fish(13, 4, 1); c.fish(11, 5, 1); c.fish(14, 6, 4); });
chunk('t_dash', 'くうちゅう ダッシュ', 34, 9, c => { c.sign(3, 'ジャンプちゅうに {k}で もっと とおくへ'); c.pit(9, 16); c.arc(9, 2, 8); c.put('=', 22, 0, 2, 2); c.fish(22, 2, 2); });
chunk('t_all', 'おさらい', 48, 9, c => { c.sign(2, 'おさらい！　おちついて いこう'); c.pit(7, 9); c.mouse(12, 15, 300); c.put('=', 18, 1, 3, 10); c.put('P', 25, 0, 1, 4); c.put('=', 25, 4, 1, 7); c.put('S', 31, 0, 1, 4); c.put('=', 32, 0, 3, 4); c.pit(39, 43); c.arc(6, 1, 5); c.fish(18, 0, 3); c.fish(32, 4, 3); c.arc(38, 2, 7); });

// ---- 特別コース: トロッコと車 ----
chunk('k_go', 'しゅっぱつ しんこう', 50, 9, c => { c.drive('cart', 50, 2.5); c.sign(2, 'トロッコは とまらない　{j}で ジャンプ'); c.rail([[0, 0], [15, 0]]); c.rail([[18, 0], [28, 0]]); c.rail([[32, 0], [50, 0]]); c.thorn(24, 0); c.thorn(40, 0); c.arc(14, 2, 5); c.arc(28, 2, 5); c.fish(38, 2, 5); });
chunk('k_hill', 'のぼって くだって', 60, 9, c => { c.drive('cart', 60, 2.6); c.rail([[0, 0], [6, 0], [13, 4], [17, 4], [24, 0], [29, 0]]); c.rail([[33, 1], [38, 1], [43, 4]]); c.rail([[49, 2], [54, 0], [60, 0]]); c.thorn(15, 4); c.fish(8, 3, 4, 1, .6); c.arc(28, 3, 6); c.arc(43, 6, 7); });
chunk('k_duck', 'ふせて くぐる', 58, 9, c => { c.drive('cart', 58, 2.6); c.sign(2, '{d}で ふせる'); c.rail([[0, 0], [23, 0]]); c.rail([[27, 0], [58, 0]]); c.put('z', 12, 1, 4, 10); c.put('z', 31, 1, 2, 10); c.thorn(38, 0); c.put('z', 45, 1, 6, 10); c.fish(12, 0, 4); c.arc(22, 2, 6); c.fish(45, 0, 6); });
chunk('k_break', 'こわれる せんろ', 70, 9, c => { c.drive('cart', 70, 2.6); c.sign(2, 'ゆれている せんろは すぐ おちる'); c.rail([[0, 0], [20, 0]]); c.rail([[20, 0], [30, 0]], 11); c.rail([[18, 2], [31, 2]]); c.rail([[33, 0], [42, 0]]); c.rail([[42, 0], [54, 0]]); c.rail([[41, 2.5], [53, 2.5]], 36); c.thorn(47, 0); c.rail([[54, 0], [57, 0]], 50); c.rail([[60, 0], [70, 0]]); c.fish(20, 3, 8); c.fish(43, 1, 3); c.arc(56, 2, 5); });
chunk('k_mice', 'せんろの ネズミ', 66, 9, c => { c.drive('cart', 66, 2.7); c.rail([[0, 0], [30, 0]]); c.mouse(12, 13, 90); c.mouse(20, 21, 80); c.mouse(24, 25, 90); c.ball(33, 1); c.ball(38, 2, 50); c.ball(43, 2, 90); c.rail([[46, 0], [66, 0]]); c.kuri(54, 55, 100); c.fish(12, 2, 2); c.fish(35, 4, 2); c.fish(40, 5, 2); });
chunk('k_kine', 'きねの トンネル', 64, 9, c => { c.drive('cart', 64, 2.7); c.rail([[0, 0], [28, 0]]); c.rail([[31, 0], [64, 0]]); c.kine(13, 7, 96); c.kine(22, 7, 30); c.kine(37, 7, 96); c.kine(46, 7, 92); c.put('z', 53, 1, 3, 10); c.fish(13, 3, 2); c.fish(37, 3, 2); c.fish(53, 0, 3); });
chunk('r_go', 'くるまに のりかえ', 64, 9, c => { c.drive('car', 64, 2.5); c.sign(2, '{m}で はやさが かわる'); c.rail([[0, 0], [28, 0]]); c.rail([[32, 0], [64, 0]]); c.shut(20, 150, 0); c.shut(40, 140, 60); c.shut(52, 130, 20); c.fish(15, 0, 3); c.arc(27, 2, 6); c.fish(45, 0, 4); });
chunk('r_ramp', 'ジャンプだい', 78, 9, c => { c.drive('car', 78, 2.6); c.sign(2, 'はやいほど とおくへ とびだす'); c.rail([[0, 0], [10, 0], [15, 2.5]]); c.rail([[23, 0], [34, 0], [40, 3]]); c.thorn(23, 0); c.rail([[48, 1], [56, 0], [62, 0], [66, 2.5]]); c.rail([[73, 0], [78, 0]]); c.arc(15, 4, 7); c.arc(40, 5, 10); c.arc(66, 4, 6); });
chunk('r_mice', 'はねとばせ！', 66, 9, c => { c.drive('car', 66, 2.6); c.sign(2, 'スピードが あれば てきを はねとばせる'); c.rail([[0, 0], [26, 0]]); c.rail([[30, 0], [66, 0]]); c.mouse(14, 16, 120); c.kuri(19, 21, 130); c.mouse(34, 36, 110); c.kuri(38, 40, 100); c.thorn(45, 0); c.kuri(51, 53, 90); c.thorn(58, 0, 2); c.arc(25, 2, 6); c.fish(45, 2); });
chunk('r_bridge', 'おちる はし', 72, 9, c => { c.drive('car', 72, 2.6); c.rail([[0, 0], [12, 0]]); for (let i = 0; i < 9; i++) if (i !== 4) c.rail([[12 + i * 4, i % 3 ? .5 : 0], [16 + i * 4, i % 3 ? .5 : 0]], 9 + i * 4); c.drop(22, 110); c.drop(38, 120); c.rail([[48, 0], [54, 0]]); c.rail([[58, 0], [72, 0]]); c.shut(64, 130, 0); c.fish(14, 1, 5, 2); c.arc(27, 2, 5); });
chunk('r_chase', 'きょだい そうじきから にげろ', 96, 9, c => { c.drive('car', 96, 2.7); c.sign(1, '{m}で スピード ぜんかい！'); c.chase(5, 90, 3.05); c.rail([[0, 0], [24, 0]]); c.rail([[29, 0], [40, 0], [45, 2.5]]); c.rail([[54, 0], [70, 0]]); c.rail([[75, 0], [96, 0]]); c.thorn(15, 0); c.kuri(34, 36, 110); c.thorn(60, 0); c.kuri(65, 67, 90); c.thorn(82, 0, 2); c.arc(23, 2, 7); c.arc(45, 4, 9); c.arc(69, 2, 7); });
// ---- 特別コース: 飛行機。どの部品も手前に短い滑走路がある ----
const sky = (c, w, v) => { c.drive('plane', w, v); c.pit(7, w - 1); };
chunk('p_box', 'たいほうで そらへ', 50, 9, c => { c.sign(1, 'はこに はいって {j}で はっしゃ！'); c.pit(6, 43, 1); c.box(9, 2, -45, 12, 120); c.box(20, 5, -38, 20, 120); c.box(31, 6, -25, 25, 110); c.fish(14, 5, 3); c.fish(25, 8, 3); c.arc(35, 6, 6); });
chunk('p_go', 'ダンボール ひこうき', 62, 9, c => { sky(c, 62, 1.9); c.sign(2, '{j}を おしているあいだ あがる'); c.gate(20, 2, 7); c.gate(33, 4, 6); c.gate(46, 1, 6); c.arc(12, 5, 6); c.fish(20, 5, 2); c.fish(33, 7, 2); c.fish(46, 4, 2); });
chunk('p_cave', 'いばらの どうくつ', 72, 9, c => { sky(c, 72, 2); for (let x = 14; x < 64; x++) { const m = 2.4 + 2.2 * Math.sin((x - 14) * .19); c.put('z', x, -3, 1, Math.max(1, Math.round(m + 1.2))); c.roof(x, x, Math.round(m + 6.2)); if (x % 3 === 0) c.fish(x, Math.round(m + 1.8)); } });
chunk('p_crow', 'カラスの なわばり', 64, 9, c => { sky(c, 64, 2); c.crow(12, 24, 7, 20, 260); c.crow(18, 32, 3, 22, 280, 90); c.ball(28, 5); c.ball(30, 8, 40); c.crow(34, 48, 6, 30, 240, 30); c.burr(44, 3, 24, 110); c.burr(52, 6, 30, 120, 40); c.fish(20, 5, 3); c.fish(37, 3, 3); });
chunk('p_press', 'きねの あいだ', 66, 9, c => { sky(c, 66, 2); c.kine(17, 9, 70); c.gate(25, 5, 5); c.kine(33, 9, 70); c.gate(41, 1, 5); c.burr(48, 5, 36, 100); c.kine(54, 9, 64); c.fish(17, 7, 2); c.fish(25, 7, 2); c.fish(41, 3, 2); });
chunk('p_spin', 'まわる ほし', 72, 9, c => { sky(c, 72, 2.1); c.spin(18, 5, 58, 170, 2); c.spin(33, 4, 58, 150, 2, 40); c.spin(48, 6, 58, 160, 3, 20); c.gate(59, 3, 5); c.fish(25, 5, 2); c.fish(40, 6, 2); c.fish(59, 5, 2); });
chunk('p_gun', 'かみひこうき たいぐん', 72, 9, c => { sky(c, 72, 2.1); c.gun(66, 2, 16, 1.4, 150); c.gun(66, 5, 16, 1.7, 130, 50); c.gun(66, 8, 16, 1.5, 140, 90); c.gate(30, 3, 6); c.gate(48, 2, 6); c.fish(20, 4, 3); c.fish(30, 6, 2); c.fish(48, 5, 2); });
chunk('p_fan', 'ふきあげる かぜ', 70, 9, c => { sky(c, 70, 2.1); c.roof(12, 60, 10); for (const x of [16, 32, 48]) c.fan(x, -2, 9); c.gate(24, 5, 5); c.gate(40, 1, 5); c.gate(56, 5, 5); c.burr(28, 2, 14, 100); c.burr(44, 6, 14, 90); c.fish(24, 7, 2); c.fish(40, 3, 2); c.fish(56, 7, 2); });
chunk('p_fast', 'ぜんそくりょく', 92, 9, c => { sky(c, 92, 2.9); for (const [x, h] of [[20, 2], [33, 5], [45, 1], [57, 4], [67, 6], [79, 2]]) { c.gate(x, h, 5); c.fish(x, h + 2, 2); } });
// ---- 特別コース: 足場の無い空。踏んで渡る ----
chunk('x_ball', 'きんぎょの みち', 38, 9, c => { c.air(38); c.sign(1, 'てきを ふんで すすもう　{j}おしっぱなしで たかく はねる'); for (const [x, h, q] of [[4, 1, 0], [9, 2, 30], [14, 2, 60], [19, 3, 90], [24, 2, 20], [29, 3, 50], [34, 2, 80]]) c.ball(x, h, q); c.fish(6, 4, 2); c.fish(16, 5, 2); c.fish(26, 5, 2); });
chunk('x_leap', 'とびうおの うみ', 42, 9, c => { c.air(42); for (const [x, h, q] of [[4, 4, 0], [10, 4, 40], [16, 5, 80], [22, 4, 20], [28, 5, 60], [34, 4, 100], [39, 4, 30]]) c.leap(x, h, 120, q); c.fish(7, 5, 2); c.fish(19, 6, 2); c.fish(31, 6, 2); });
chunk('x_crow', 'カラスの せなか', 44, 9, c => { c.air(44); c.ball(3, 2); c.crow(7, 12, 3, 6, 160); c.crow(14, 19, 3, 6, 150, 40); c.crow(21, 26, 4, 6, 140, 80); c.crow(28, 33, 3, 6, 150, 20); c.ball(37, 2); c.ball(41, 2, 50); c.fish(10, 5, 2); c.fish(23, 6, 2); });
chunk('x_plane', 'かみひこうきを のりつぎ', 48, 9, c => { c.air(48); c.gun(48, 2, 1, 1.4, 52); c.gun(48, 4, 1, 1.2, 80, 30); c.burr(16, 7, 20, 120); c.burr(31, 7, 20, 120, 60); c.fish(12, 5, 2); c.fish(24, 6, 2); c.fish(38, 5, 2); });
chunk('x_burr', 'いがぐりに きをつけろ', 44, 9, c => { c.air(44); c.sign(1, 'いがぐりは ふめない'); for (const [x, h, q] of [[4, 2, 0], [12, 2, 40], [20, 3, 80], [28, 2, 20], [35, 3, 60], [41, 2, 0]]) c.ball(x, h, q); c.burr(8, 3, 26, 120); c.burr(16, 3, 26, 110, 40); c.burr(24, 3, 26, 100, 80); c.burr(32, 4, 26, 110, 10); c.fish(12, 5); c.fish(20, 6); c.fish(28, 5); });
chunk('x_bee', 'ミツバチの わ', 48, 9, c => { c.air(48); for (const [x, h, p, q] of [[5, 3, 150, 0], [13, 3, -150, 40], [21, 4, 140, 80], [29, 3, -140, 20], [37, 4, 130, 60]]) c.bee(x, h, 28, p, q); c.ball(44, 2); c.fish(9, 6, 2); c.fish(25, 7, 2); });
chunk('x_spin', 'けいとの すきま', 48, 9, c => { c.air(48); for (const [x, h, q] of [[4, 2, 0], [11, 2, 40], [18, 3, 80], [25, 2, 20], [32, 3, 60], [38, 2, 10], [44, 2, 50]]) c.ball(x, h, q); c.spin(14, 7, 44, 130, 1); c.spin(28, 7, 44, 120, 1, 50); c.spin(41, 7, 44, 110, 1, 20); c.fish(11, 4); c.fish(25, 4); });
chunk('x_gate', 'いばらの まどを ぬけて', 56, 9, c => { c.air(56); for (const [x, h, q] of [[4, 2, 0], [9, 3, 30], [18, 2, 60], [23, 3, 90], [32, 3, 10], [38, 2, 40], [46, 3, 70], [52, 2, 20]]) c.ball(x, h, q); c.gate(13, 3, 5); c.gate(27, 4, 6); c.gate(42, 2, 5); c.fish(13, 6); c.fish(27, 7); c.fish(42, 5); });
chunk('x_mix', 'そらの だいこうしん', 64, 9, c => { c.air(64); c.ball(4, 2); c.leap(10, 4, 110, 20); c.bee(17, 4, 26, 130); c.crow(22, 27, 4, 8, 130); c.burr(30, 3, 24, 90); c.leap(33, 5, 110, 60); c.mata(39, 4); c.ball(45, 3); c.burr(49, 4, 26, 90, 30); c.bee(53, 3, 26, -120); c.leap(60, 4, 100); c.fish(10, 5); c.fish(20, 6, 2); c.fish(42, 6, 2); });
// ---- 特別コース: 上へ登る。部品の長さは高さ。横は 0〜24、足もとの板は 8〜16 ----
chunk('y_shelf', 'たなを のぼる', 17, 9, c => { c.sign(9, 'うえへ うえへ！'); for (const [x, h] of [[3, 2], [9, 4], [16, 6], [20, 9], [13, 11], [6, 13]]) c.put('-', x, h, 4); c.mouse(16, 18, 160, 7); c.fish(4, 3, 2); c.fish(17, 8, 2); c.fish(7, 14, 2); });
chunk('y_shaft', 'かべの あいだ', 21, 9, c => { c.put('=', 10, 3, 1, 15); c.put('=', 14, 2, 1, 16); c.put('z', 14, 8, 1, 2); c.put('z', 10, 12, 1, 2); c.fish(11, 5); c.fish(13, 11); c.fish(11, 15); });
chunk('y_ball', 'きんぎょ かいだん', 20, 9, c => { for (const [x, h, q] of [[7, 1, 0], [11, 3.5, 40], [15, 6, 80], [19, 8.5, 20], [15, 11, 60], [11, 13.5, 0], [7, 16, 40]]) c.ball(x, h, q); c.burr(5, 9, 30, 120); c.burr(21, 15, 30, 120, 60); c.fish(9, 5); c.fish(17, 10); c.fish(13, 15); });
chunk('y_bask', 'かごを のりつぎ', 21, 9, c => { c.bask(4, 0, 4, 8, 280); c.bask(12, 7, 18, 7, 260); c.bask(20, 8, 20, 16, 280, 60); c.put('-', 14, 17, 4); c.crow(3, 20, 11, 10, 260); c.fish(4, 9, 2); c.fish(20, 17, 2); });
chunk('y_blink', 'ちかちか とう', 21, 9, c => { for (const [k, x, h] of [['1', 5, 2], ['2', 10, 5], ['1', 15, 8], ['2', 10, 11], ['1', 5, 14], ['2', 10, 17]]) c.put(k, x, h, 4); c.thorn(17, 4, 4); c.fish(6, 3, 2); c.fish(16, 9, 2); c.fish(6, 15, 2); });
chunk('y_cuke', 'ドスンきゅうり とう', 22, 9, c => { c.cuke(15); c.put('-', 3, 8, 9); c.cuke(5, 9); c.put('-', 9, 18, 7); c.burr(18, 13, 30, 130); c.fish(15, 3, 5, 0, 1); c.fish(5, 12, 5, 0, 1); });
chunk('y_box', 'まうえに はっしゃ', 27, 9, c => { c.box(12, 3, -90, 35, 130); c.box(6, 11, -70, 35, 130, 30); c.box(17, 18, -100, 30, 120); c.thorn(11, 9, 3); c.thorn(10, 15, 4); c.fish(8, 7); c.fish(12, 13); c.fish(16, 22); });
chunk('y_flip', 'うらがえる とう', 21, 9, c => { for (const [k, x, h] of [['4', 6, 2], ['3', 11, 5], ['4', 16, 8], ['3', 11, 11], ['4', 6, 14], ['3', 11, 17]]) c.put(k, x, h, 4); c.bee(12, 9, 0, 100); c.fish(6, 3, 2); c.fish(18, 9, 2); c.fish(6, 15, 2); });
chunk('y_post', 'はしらから はしらへ', 22, 9, c => { c.put('S', 5, 0, 1, 9); c.put('S', 12, 6, 1, 8); c.put('S', 19, 11, 1, 8); c.spin(8, 11, 30, 130); c.spin(16, 7, 30, 120, 1, 40); c.put('-', 14, 18, 4); c.fish(6, 5, 3, 0, 1); c.fish(18, 13, 3, 0, 1); });
chunk('y_fan', 'かぜに のって', 25, 9, c => { c.fan(5, 0, 12); c.put('-', 8, 11, 8); c.fan(18, 9, 24); c.thorn(4, 7, 2); c.thorn(19, 16, 3); c.burr(12, 14, 26, 110); c.put('-', 13, 21, 4); c.fish(7, 4, 3, 0, 2); c.fish(18, 13, 3, 0, 2); });
chunk('y_rise', 'みずが せまる！', 41, 9, c => { c.sign(9, 'みずが あがってくる！　いそげ！'); c.w.rz.push({ cp: c.w.cps.length - 1, y: c.Y(0), v: .46 }); for (const [x, h] of [[4, 2], [10, 5], [18, 7]]) c.put('-', x, h, 4); c.put('-', 12, 9, 4); c.put('-', 5, 11, 4); c.put('=', 9, 17, 1, 8); c.put('=', 13, 13, 1, 10); c.put('=', 14, 22, 3, 1); c.ball(19, 23.5); c.put('-', 12, 26, 4); c.put('B', 8, 28, 3); c.put('-', 13, 30, 3); c.put('-', 17, 32, 4); c.ball(16, 34, 30); c.put('-', 11, 37, 4); c.fish(11, 6, 2); c.fish(11, 19); c.fish(8, 29); c.fish(13, 38, 2); });

const STAGES = [
  // list は [前半, 後半]。あいだに中間地点を置く
  { name: 'おうちの朝', theme: 0, list: [['mice', 'slope', 'shoji', 'kuri', 'drop1', 'slam', 'spin1'], ['thorns', 'superkyu', 'wallkick', 'vac', 'dashgap', 'blink1']] },
  { name: 'おしいれ大ぼうけん', theme: 0, list: [['keys', 'slidedoor', 'belt1', 'bell', 'vacs', 'train1'], ['kine', 'crumbrun', 'ducks', 'tower', 'flip', 'chase1']] },
  { name: '商店街の昼', theme: 1, list: [['shut', 'yarn', 'planes', 'ball', 'balance', 'beltshut'], ['dog', 'mata1', 'timer', 'slidejump', 'goldrun', 'chase1']] },
  { name: '屋根の夕方', theme: 2, list: [['crow', 'posts', 'wheels', 'fancrow', 'wallthorn', 'spin2'], ['pots', 'blinkclimb', 'ropes', 'lift', 'gusts', 'chase2']] },
  { name: '雨あがりの夜', theme: 3, list: [['sprmelt', 'crumbcrow', 'blinkspin', 'slamrun', 'ice', 'train2'], ['cukepost', 'mata2', 'moon', 'baskpot', 'postspin', 'ghosts']] },
  { name: 'まよなかの大うんどう会', theme: 3, list: [['undou', 'cannon', 'spin2', 'wallthorn', 'mata2', 'snake', 'train2'], ['bellchase', 'ropebox', 'blinkspin', 'tower', 'postspin', 'crumbrun', 'chase2']] },
  // 入門。肉球は減らず、落ちてもその場の手前からやり直せる。ランキングには載せない
  { name: 'はじめての おさんぽ', theme: 1, easy: true, list: [['t_walk', 't_glide', 't_melt', 't_run', 't_stomp'], ['t_slide', 't_post', 't_slam', 't_kick', 't_dash', 't_all']] },
  // 特別コース
  { name: 'やねうら トロッコびん', theme: 2, special: true, list: [['k_go', 'k_hill', 'k_duck', 'k_break', 'k_mice', 'k_kine'], ['r_go', 'r_ramp', 'r_mice', 'r_bridge', 'r_chase']] },
  { name: 'ダンボール こうくう', theme: 4, special: true, list: [['p_box', 'p_go', 'p_cave', 'p_crow', 'p_press'], ['p_spin', 'p_gun', 'p_fan', 'p_fast']] },
  { name: 'あしばの ない そら', theme: 4, special: true, list: [['x_ball', 'x_leap', 'x_crow', 'x_plane', 'x_burr'], ['x_bee', 'x_spin', 'x_gate', 'x_mix']] },
  { name: 'のっぽの キャットタワー', theme: 3, special: true, tall: true, list: [['y_shelf', 'y_shaft', 'y_ball', 'y_bask', 'y_blink'], ['y_cuke', 'y_box', 'y_flip', 'y_post', 'y_fan', 'y_rise']] },
];

// ---- 世界を作る ----
function blank(w, n, th) { for (let i = 0; i < n; i++) { const c = Array(H).fill(' '); for (let r = G; r < H; r++) c[r] = '#'; w.cols.push(c); w.th.push(th); } }
function add(w, id, th) { const c = CH[id], n = w.cols.length; blank(w, c.w, th); w.cps.push({ x: n * T + 10, name: c.name, id }); c.f(new B(w, n)); }
function world(list, th, seed) {
  const w = { cols: [], th: [], ents: [], fish: [], signs: [], cps: [], dog: [], trig: {}, chs: [], ch: null, chn: {}, down: 0, tries: 0, mid: -1, midOn: false, crumb: {}, brk: {}, dead: {}, got: {}, treats: [], ev: [], t: 0, paws: 3, miss: 0, nfish: 0, cp: 0, over: false, clear: false, endless: false, seed: seed || 1, recent: [], made: 0, P: PHYS, st: {}, sw: 0, jf: 0, tm: null, lock: {}, snk: [], easy: false, vz: [], rail: [], tall: false, rz: [], ry: null };
  blank(w, 5, th); w.cps.push({ x: 40, name: '', id: '' });
  for (const id of list) add(w, id, th);
  w.p = { x: 40, y: G * T - BH, vx: 0, vy: 0, dir: 1, g: true, melt: false, climb: 0, coy: 0, buf: 0, gl: PHYS.glideMax, gliding: false, pj: false, inv: 0, lock: 0, puff: 0, idle: 0, ride: -1, jumping: false, wc: 0, wd: 0, dash: 0, dcool: 0, dok: true, slam: 0, wall: 0, kick: 0, slope: 0, slg: 0, combo: 0, sd: 0, belt: 0, pd: false, pk: false, hang: 0, hcd: 0, fly: 0, ice: false, veh: null, bub: 0, sl: 0 };
  return w;
}
// 縦のコース。部品を下から積み上げる。横は1画面に収まる
const COLS = 25;
function tower(list, th, half2) {
  const w = world([], th); w.tall = true; w.cols = []; w.th = []; blank(w, COLS, th); w.cps = []; let b = 0; const mid = x => (w.cps.push({ x: 12.5 * T, y: (11 - b) * T - BH, ...x }), new B(w, 0, b));
  const floor = (x, n) => { if (b) new B(w, 0, b).put('-', x, -1, n); };
  const lay = l => { for (const id of l) { const c = CH[id]; floor(8, 9); c.f(mid({ name: c.name, id })); b += c.w; } };
  lay(list); if (half2) { floor(0, COLS); w.mid = w.cps.length; mid({ name: 'ちゅうかん地点', id: 'mid' }); b += 4; lay(half2); }
  floor(0, COLS); w.goal = 12.5 * T; w.gy = (11 - b) * T - BH; w.p.x = w.cps[0].x; return w;
}
const stage = (i, half) => {   // half: 2 なら中間地点から
  if (STAGES[i].tall) { const w = tower(STAGES[i].list[0], STAGES[i].theme, STAGES[i].list[1]); if (half === 2) { w.midOn = true; w.cp = w.mid; back(w); } return w; }
  const S = STAGES[i], w = world(S.list[0], S.theme); w.easy = !!S.easy; w.mid = w.cps.length; w.cps.push({ x: w.cols.length * T + 6 * T, name: 'ちゅうかん地点', id: 'mid' }); blank(w, 12, S.theme);
  for (const id of S.list[1]) add(w, id, S.theme); w.goal = w.cols.length * T + 7 * T; blank(w, 22, S.theme); if (half === 2) { w.midOn = true; w.cp = w.mid; back(w); } return w;
};
function endless(seed) { const w = world([], 0, seed); w.endless = true; extend(w); return w; }
function rnd(w) { w.seed = (w.seed * 1103515245 + 12345) & 0x7fffffff; return (w.seed >> 8) / 0x7fffff % 1; }
function extend(w) {
  while (w.cols.length * T < w.p.x + 900) {
    const lv = Math.min(5, Math.floor(w.made / 4)), pool = Object.values(CH).filter(c => c.diff <= lv && c.diff >= lv - 2 && !w.recent.includes(c.id));
    const c = pool[Math.floor(rnd(w) * pool.length)], th = Math.floor(w.made / 5) % 4;
    if (w.made && w.made % 4 === 0) w.treats.push({ x: w.cols.length * T + 24, y: G * T - 12 });
    add(w, c.id, th); w.recent.push(c.id); if (w.recent.length > 4) w.recent.shift(); w.made++;
  }
}

// ---- 動くものの位置は時刻だけで決まる ----
const tri = u => { u = ((u % 1) + 1) % 1; return u < .5 ? u * 2 : 2 - u * 2; };
const smooth = u => (1 - Math.cos(Math.PI * tri(u))) / 2;
const KREST = 60, RIDE = { bask: 32, vac: 24, train: 48, bal: 32, duck: 28, whl: 32, kine: 32 };
const trigT = (w, e) => w && w.trig[e.i];
function pos(e, t, w) {
  const u = (t + e.ph) / e.per;
  switch (e.k) {
    case 'vac': return { x: e.a + (e.b - e.a) * tri(u), y: e.y - 10, dir: ((u % 1) + 1) % 1 < .5 ? 1 : -1 };
    case 'bask': { const s = smooth(u); return { x: e.x1 + (e.x2 - e.x1) * s, y: e.y1 + (e.y2 - e.y1) * s }; }
    case 'crow': return { x: e.a + (e.b - e.a) * tri(u), y: e.y - e.amp * Math.sin(u * Math.PI * 6), dir: ((u % 1) + 1) % 1 < .5 ? 1 : -1 };
    case 'pot': { const a = e.A * Math.sin(u * Math.PI * 2); return { x: e.x + Math.sin(a) * e.L, y: Math.cos(a) * e.L, a }; }
    case 'yarn': { const D = e.x1 - e.x0, gap = e.v * e.per, n = Math.ceil(D / gap), o = []; for (let i = 0; i < n; i++) { const s = (t * e.v + i * gap) % (n * gap); if (s < D) o.push({ x: e.x1 - s, y: e.y - 8, s }); } return o; }
    case 'spr': { const m = (t + e.ph) % e.per; return { on: m < e.on, warn: m > e.per - 24, m }; }
    case 'mouse': case 'kuri': return { x: e.a + (e.b - e.a) * tri(u), y: e.y - 10, dir: ((u % 1) + 1) % 1 < .5 ? 1 : -1 };
    case 'ball': return { x: e.a, y: e.y - 14 + Math.sin(u * Math.PI * 2) * 5, dir: 1 };
    case 'train': { const t0 = trigT(w, e), s = t0 === undefined ? 0 : Math.max(0, Math.min(e.len, (t - t0 - 24) * e.v)), x = e.x0 + s; let i = 0; while (i < e.pts.length - 2 && x > e.pts[i + 1][0]) i++; const [a, b] = [e.pts[i], e.pts[i + 1]], u = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); return { x, y: a[1] + (b[1] - a[1]) * u, run: s > 0 && s < e.len }; }
    case 'drop': { const t0 = trigT(w, e), d = t0 === undefined ? 0 : t - t0; return { x: e.x + 8, y: e.y0 + (d > 8 ? .16 * (d - 8) ** 2 : 0), shake: d > 0 && d <= 8, on: d < 8 || e.y0 + .16 * (d - 8) ** 2 < e.y - 4 }; }
    case 'spin': { const o = [], a = u * Math.PI * 2; for (let k = 0; k < e.n; k++) for (let q = e.R; q > 14; q -= 14) o.push({ x: e.x + Math.cos(a + k * 2 * Math.PI / e.n) * q, y: e.y + Math.sin(a + k * 2 * Math.PI / e.n) * q }); return o; }
    case 'mata': return { x: e.x, y: e.y + Math.sin(t * .06 + e.x) * 2 };
    case 'bal': { const q = w?.st[e.g], v = q ? (t < w.t ? q.q : q.o) : 0; return { x: e.x, y: e.y + v * e.s }; }
    case 'duck': { const q = w?.st[e.i], v = q ? (t < w.t ? q.q : q.o) : 0; return { x: e.x, y: e.y + v }; }
    case 'leap': { const m = ((t + e.ph) % e.per) / e.per * 1.25, q = m < 1 ? 4 * m * (1 - m) : 0; return { x: e.x, y: e.y - (e.y - e.top) * q, on: m < 1, up: m < .5 }; }
    case 'bee': return { x: e.x + Math.cos(u * Math.PI * 2) * e.R, y: e.y + Math.sin(u * Math.PI * 2) * e.R, dir: Math.sin(u * Math.PI * 2) > 0 ? -1 : 1 };
    case 'burr': return { x: e.x, y: e.y + Math.sin(u * Math.PI * 2) * e.amp };
    case 'whl': return { x: e.x + Math.cos(u * Math.PI * 2) * e.R - 16, y: e.y + Math.sin(u * Math.PI * 2) * e.R };
    case 'rope': { const a = e.A * Math.sin(u * Math.PI * 2); return { x: e.x + Math.sin(a) * e.L, y: Math.cos(a) * e.L, a }; }
    case 'box': return { x: e.x, y: e.y, a: (e.a + e.sw * Math.sin(u * Math.PI * 2)) * Math.PI / 180 };
    case 'gho': return w?.st[e.i] || { x: e.x, y: e.y, on: false };
    case 'gun': { const o = [], T0 = Math.floor(u), f = (u - T0) * e.per; for (let k = 0; ; k++) { const s = (f + k * e.per) * e.v; if (s > e.x1 - e.x0) break; o.push({ x: e.x1 - s, y: e.y + Math.sin(s * .04) * 3, s, dir: -1, i: e.i + '_' + (T0 - k) }); } return o; }
    case 'gust': { const m = (t + e.ph) % e.per; return { on: m < e.on, warn: m > e.per - 30, m }; }
    case 'kine': { const t0 = trigT(w, e), d = t0 === undefined ? 0 : t - t0, D = e.y - e.y0, F = 12 + Math.sqrt(D / .35), up = d - F - KREST; return { x: e.x, y: d <= 12 ? e.y0 : d < F ? e.y0 + .35 * (d - 12) ** 2 : up <= 0 ? e.y : Math.max(e.y0, e.y - up * .9), shake: d > 0 && d <= 12, fall: d > 12 && d < F, end: up * .9 > D }; }
    case 'shut': return { gap: 16 + 46 * smooth(u) ** 2.5 };
  }
}
const hit = (p, h, x, y, w, hh) => p.x - BW / 2 < x + w && p.x + BW / 2 > x && p.y < y + hh && p.y + h > y;
const hp = p => p.veh === 'plane' ? 16 : p.melt ? MH : BH;
function tile(w, cx, r) { if (cx < 0) return '#'; const c = w.cols[cx]; return !c ? '#' : r < 0 && !w.tall ? (c[0] === '=' ? '=' : ' ') : r >= H ? ' ' : (c[r] === 'P' || c[r] === 'K') && w.brk[cx * 100 + r] ? ' ' : c[r] || ' '; }
const cell = k => { const r = ((+k + 86) % 100 + 100) % 100 - 86; return [(k - r) / 100, r]; };   // cx * 100 + r を元に戻す。r は負にもなる
function gone(w, k) { const s = w.crumb[k]; return s !== undefined && w.t - s > 34; }
function solid(w, cx, r) { const c = tile(w, cx, r); return c === '#' || c === '=' || c === '>' || c === '<' || c === 'S' || c === 'P' || c === 'K' || c === 'i' || (c === 'o' && !w.sw) || (c === 'q' && !!w.sw) || (c === 'L' && !opened(w, cx)) || (c === 'B' && !gone(w, cx * 100 + r)); }
const opened = (w, cx) => (w.lock[cx] || []).every(i => w.st[i]);
const timed = w => !!w.tm && w.t - w.tm.t < w.tm.d;
function blocked(w, x, y, h) {
  const a = Math.floor((x - BW / 2) / T), b = Math.floor((x + BW / 2 - .001) / T), c = Math.floor(y / T), d = Math.floor((y + h - .001) / T);
  for (let i = a; i <= b; i++) for (let r = c; r <= d; r++) if (solid(w, i, r)) return true;
  return false;
}
// 坂の表面の高さ。足元の近くに坂が無ければ null
function surf(w, x, foot) {
  const c = Math.floor(x / T); for (let q = Math.floor((foot - 13) / T); q <= Math.floor((foot + 6) / T); q++) { const k = tile(w, c, q), lx = x - c * T; if (k === '/') return { y: (q + 1) * T - lx, s: -1 }; if (k === '\\') return { y: q * T + lx, s: 1 }; }
  return null;
}
const alive = (w, e) => { const d = w.dead[e.i]; return d === undefined || ((e.k === 'ball' || e.k === 'mata' || e.k === 'leap' || e.k === 'bee') && w.t - d > 150); };
// 点滅するざぶとん。1 と 2 が交互に出る。上からだけ乗れる
const BLINK = 84, blinkOn = (w, k) => Math.floor(w.t / BLINK) % 2 === (k === '1' ? 0 : 1);
const plat = (w, c, r) => { const k = tile(w, c, r); return k === '-' || ((k === '1' || k === '2') && blinkOn(w, k)) || (k === '3' && w.jf % 2 === 0) || (k === '4' && w.jf % 2 === 1) || (k === 'T' && timed(w)) || (w.snk.length > 0 && snaked(w, c, r)); };
// のびるしっぽ。乗ると、決まった道を1マスずつ進む
const snakeAt = (w, e) => { const t0 = w.trig[e.i]; return t0 === undefined ? e.L - 1 : Math.min(e.cells.length - 1, e.L - 1 + Math.max(0, Math.floor((w.t - t0 - 20) / e.v))); };
const snaked = (w, c, r) => w.snk.some(e => { const i = e.at[c * 100 + r]; if (i === undefined) return false; const n = snakeAt(w, e); return i <= n && i > n - e.L; });
function smash(w, x, r0, all) { // 障子は縦に、ひびの床は横に、つながった分だけ壊れる
  const k = tile(w, x, r0), [dx, dr] = k === 'P' ? [0, 1] : [1, 0]; w.brk = Object.assign({}, w.brk);
  for (const d of [1, -1]) for (let i = d > 0 ? 0 : 1; ; i++) { const c = x + dx * i * d, q = r0 + dr * i * d; if (w.cols[c]?.[q] !== k) break; w.brk[c * 100 + q] = 1; }
  w.ev.push([k === 'P' ? 'rip' : 'crack', x * T + 8, r0 * T + 8]);
}
function near(w, x) { if (w.tall) { const y = w.p.y; return w.ents.filter(e => Math.min(e.y ?? e.y1, e.y2 ?? 1e9, e.top ?? 1e9) < y + 120 && Math.max(e.y ?? e.y1, e.y2 ?? -1e9) > y - 120); } const o = []; for (const e of w.ents) if (e.r > x - 60 && e.l < x + 60) o.push(e); return o; }

function back(w) {   // 目印まで戻る。動きだした仕掛けは元に戻す
  w.trig = {}; w.crumb = {}; w.ch = null; w.chn = {}; w.st = {}; w.sw = 0; w.jf = 0; w.tm = null; w.ry = null;
  const c = w.cps[w.cp], p = w.p; Object.assign(p, { x: c.x, y: c.air ? 84 : c.y ?? G * T - BH, veh: null, bub: c.air ? 1 : 0, sl: 0, vx: 0, vy: 0, dir: 1, melt: false, climb: 0, inv: 70, lock: 0, puff: 0, ride: -1, g: true, gl: w.P.glideMax, gliding: false, jumping: false, dash: 0, dcool: 0, dok: true, slam: 0, wall: 0, kick: 0, slope: 0, slg: 0, combo: 0, hang: 0, fly: 0, ice: false });
}
function lose(w) {
  w.miss++; if (w.easy) return false; w.paws--;
  if (w.paws <= 0) { if (w.endless) { w.over = true; w.ev.push(['over']); return true; } w.down = 60; w.tries++; w.ev.push(['tired']); return true; }
  return false;
}
function retry(w) { w.paws = 3; w.down = 0; w.dead = {}; w.brk = {}; w.dog = w.dog.map(() => ({ n: 0, a: 0 })); w.cp = w.midOn ? w.mid : 0; back(w); }   // 中間地点か最初から
function hurt(w, from) {
  const p = w.p; if (p.inv > 0) return; w.ev.push(['hurt', p.x, p.y]);
  if (p.veh) { if (!lose(w)) back(w); return; }   // 乗り物でぶつかると、手前からやり直し
  if (lose(w)) return;
  p.inv = 90; p.lock = 16; p.vx = p.x < from ? -2 : 2; p.vy = -3; p.climb = 0; p.gliding = false; p.g = false; p.ride = -1; p.jumping = false; p.dash = 0; p.slam = 0; p.slope = 0; p.hang = 0; p.fly = 0; p.hcd = 40;
}

const SOFT = 9;
function step(w, i) {   // i: { l, r, d, j, k, soft }  k はダッシュ。soft は「d はスティックの下」、deep は「真下に深く倒している」
  if (w.over || w.clear) { w.t++; return; }
  if (w.down) { w.t++; if (!--w.down) retry(w); return; }
  const p = w.p, K = w.P, was = p.g; w.t++;
  const es = near(w, p.x), press = i.j && !p.pj, hard = i.d && !i.soft, pk = i.k && !p.pk; p.pj = i.j; 
  // スティックのドスンは、空中で倒し始めて SOFT コマ続けたときだけ。地上から倒したままなら出さない
  if (p.g || p.ride >= 0) p.sd = i.d && i.soft ? -1 : 0; else if (!i.deep) p.sd = p.sd < 0 && i.d ? -1 : 0; else if (p.sd >= 0) p.sd++;
  const pd = (hard && !p.pd) || p.sd === SOFT; p.pd = hard; p.pk = i.k;
  if (p.inv > 0) p.inv--; if (p.hcd > 0) p.hcd--; if (p.lock > 0) p.lock--; if (p.puff > 0) p.puff--; if (p.dcool > 0) p.dcool--; if (p.slg > 0) p.slg--;
  if (p.bub) { bubble(w, i, press); return; }
  const z = w.vz.find(z => p.x >= z.a && p.x < z.b); if ((z?.k || null) !== p.veh) { const h0 = hp(p); p.veh = z?.k || null; if (p.melt && p.veh !== 'cart') { p.melt = false; } p.y += h0 - hp(p); if (z) p.vx = Math.min(p.vx, z.v); p.sl = 0; w.ev.push(['board', p.x, p.y + hp(p)]); }
  trigs(w, es, p);
  if (z) { steer(w, i, z, es, press); return; }
  gadgets(w, es, p); if (p.hang) { swing(w, i, press, pd); if (p.hang) touch(w, es, was); return; }
  if (p.belt && !blocked(w, p.x + p.belt, p.y, p.slg ? Math.max(1, hp(p) - 9) : hp(p))) p.x += p.belt;
  // 乗り物に運ばれる
  if (p.ride >= 0) { const e = w.ents[p.ride], a = pos(e, w.t - 1, w), b = pos(e, w.t, w); if (!blocked(w, p.x + b.x - a.x, p.y, hp(p))) p.x += b.x - a.x; p.y = b.y - hp(p); }
  let mv = p.lock ? 0 : (i.r ? 1 : 0) - (i.l ? 1 : 0);
  // とろける
  if (pd && !p.g && p.ride < 0 && !p.melt && !p.climb && !p.slam && !p.lock) { p.slam = 1; p.dash = 0; p.gliding = false; p.jumping = false; w.ev.push(['curl', p.x, p.y]); }
  if (i.d && !p.melt && !p.climb && !p.slam && p.g) { p.melt = true; p.y += BH - MH; w.ev.push(['melt', p.x, p.y]); }
  else if (!i.d && p.melt) { let ok = !blocked(w, p.x, p.y - (BH - MH), p.slg ? BH - 9 : BH); for (const e of es) if (e.k === 'shut' && p.x + 7 > e.x && p.x - 7 < e.x + T && p.y - (BH - MH) < e.y - pos(e, w.t, w).gap) ok = false; if (ok) { p.melt = false; p.y -= BH - MH; } }
  // 横の動き
  if (mv) p.dir = mv;
  const top = p.melt ? K.melt : i.k && !p.gliding && !p.climb ? K.run : K.max;
  if (mv) {
    const v0 = Math.abs(p.vx), fast = p.vx * mv > top;      // 勢いがついているときは、足さずに少しずつ落とす
    if (fast) p.vx = mv * Math.max(top, v0 - (p.g && !p.melt ? .3 : .03)); else { p.vx += mv * (p.g ? p.ice ? K.acc * .32 : K.acc : K.air); if (p.vx * mv > top) p.vx = mv * top; }
  }
  else if (!p.lock) p.vx = Math.abs(p.vx) < (p.ice && p.g ? .03 : K.dec) ? 0 : p.vx - Math.sign(p.vx) * (p.melt && Math.abs(p.vx) > K.melt ? .03 : K.dec * (p.g ? p.ice ? .13 : 1 : .45));
  if (p.slope && p.melt) p.vx = Math.max(-K.slide, Math.min(K.slide, p.vx + p.slope * .17));
  // 爪とぎ柱
  let post = 0;
  if (mv && !p.melt && !p.slam && !p.dash) { const cx = Math.floor((p.x + mv * (BW / 2 + 1)) / T); for (let r = Math.floor((p.y + 4) / T); r <= Math.floor((p.y + BH - 1) / T); r++) if (tile(w, cx, r) === 'S') post = mv; }
  if (post && !p.climb) w.ev.push(['claw']);
  if (!post && p.climb && mv === p.climb && p.vy < 0) p.vy = -2.7;       // てっぺんで乗り越える
  p.climb = post;
  // 壁ズリ
  const wasWall = p.wall; p.wall = 0;
  if (mv && !post && !p.g && !p.melt && !p.slam && !p.dash && p.vy > -1) { const cx = Math.floor((p.x + mv * (BW / 2 + 1)) / T); if (solid(w, cx, Math.floor((p.y + 6) / T)) && solid(w, cx, Math.floor((p.y + 17) / T))) p.wall = mv; }
  if (p.wall && !wasWall) w.ev.push(['claw']);
  if (p.wall) { p.wc = 8; p.wd = p.wall; } else if (p.wc > 0) p.wc--; if (p.g) p.wc = 0;   // 離れた直後も蹴れる
  // 縁に前足が届いたら、よじ登る
  if (mv && !p.g && !p.climb && !p.melt && !p.slam && !p.dash && p.vy > -1) {
    const cx = Math.floor((p.x + mv * (BW / 2 + 1)) / T), q = Math.floor((p.y + BH - 1) / T);
    if (solid(w, cx, q) && !solid(w, cx, q - 1) && p.y + BH - q * T < 12 && !blocked(w, p.x + mv * 2, q * T - BH - 1, BH) && !blocked(w, p.x, p.y - 12, BH)) { p.vy = -3.1; p.wall = 0; p.wc = 0; p.gliding = false; p.jumping = false; w.ev.push(['claw']); }
  }
  // ダッシュ
  if (p.g || p.climb || p.ride >= 0) p.dok = true;
  if (pk && p.dok && !p.dcool && !p.climb && !p.slam && !p.lock) { if (p.wall) p.dir = -p.wall; p.wall = 0; p.dash = K.dashT; p.dcool = 26; p.dok = false; p.jumping = false; p.gliding = false; w.ev.push(['dash', p.x, p.y + hp(p) / 2]); }
  // ジャンプ
  const n0 = w.ev.length;
  if (press) p.buf = 8; else if (p.buf > 0) p.buf--;
  if (p.g || p.ride >= 0) { p.coy = 7; p.gl = K.glideMax; } else if (p.coy > 0) p.coy--;
  if (p.climb) { p.gl = K.glideMax; p.vy = -K.climb; p.gliding = false; p.jumping = false; }
  if (p.buf && p.climb) { p.vx = -p.climb * 2.3; p.vy = -4.7; p.lock = 9; p.dir = -p.climb; p.climb = 0; p.buf = 0; p.jumping = true; w.ev.push(['jump', p.x, p.y + BH]); }
  else if (p.buf && p.wc && !p.slam && !p.dash && !p.melt) { const same = p.kick === p.wd; p.kick = p.wd; p.vx = -p.wd * 2.6; p.vy = same ? -1.5 : -5; p.lock = 10; p.dir = -p.wd; p.wall = 0; p.wc = 0; p.buf = 0; p.gl = K.glideMax; p.jumping = !same; p.dok = true; w.ev.push(['kick', p.x, p.y + BH / 2]); }
  else if (p.buf && p.coy && !p.climb && (!p.melt || (Math.abs(p.vx) > 1.5 && !blocked(w, p.x, p.y - (BH - MH), BH - 9)))) {
    if (p.melt) { p.melt = false; p.y -= BH - MH; w.ev.push(['whee', p.x, p.y]); }
    p.dash = 0; p.slope = 0; p.vy = -K.jump; p.buf = 0; p.coy = 0; p.g = false; p.ride = -1; p.jumping = true; w.ev.push(['jump', p.x, p.y + BH]); }
  if (w.ev.slice(n0).some(e => e[0] === 'jump' || e[0] === 'kick')) w.jf++;   // 跳ぶたびに、うらがえるざぶとんが入れかわる
  if (p.jumping && !i.j && p.vy < -2) { p.vy = -2; } if (p.vy >= 0) p.jumping = false;
  if (p.climb || p.g) p.kick = 0;
  // 重力、滞空、風
  if (p.dash) { p.dash--; p.vy = 0; p.vx = p.dir * (p.dash ? K.dash * (p.melt ? .8 : 1) : i.k ? K.run : 2.4); }
  else if (p.slam) { p.slam++; p.vx *= .7; p.vy = p.slam < 10 ? -.4 : 7; }
  else if (p.fly) { p.fly--; }
  else if (!p.climb) {
    const moon = es.some(e => e.k === 'moon' && p.x > e.l && p.x < e.r); p.vy = Math.min(moon ? 2 : K.fall, p.vy + K.g * (moon ? .42 : 1));
    let wind = false; for (const e of es) if (e.k === 'fan' && p.x > e.x - 4 && p.x < e.x + 36 && p.y + hp(p) > e.top && p.y < e.y) wind = true;
    const g0 = p.gliding; p.gliding = false;
    if (p.wall && p.vy > 1) p.vy = 1;
    if (i.j && !p.wall && !p.melt && !p.lock && !p.g && (p.vy > 0 || wind)) {
      if (wind) { p.vy = Math.max(-2.6, p.vy - .62); p.gliding = true; p.gl = K.glideMax; p.jumping = false; }
      else if (p.gl > 0) { p.vy = Math.min(p.vy, K.glide); p.gl--; p.gliding = true; }
    }
    if (p.gliding && !g0) w.ev.push(['puff', p.x, p.y]);
  }
  p.run = !!i.k && p.g && !p.melt && Math.abs(p.vx) > 2.5;      // 走っているあいだは障子を破り、敵もはね飛ばす
  // 横の当たり
  const h = hp(p), hb = p.slg ? Math.max(1, h - 9) : h; let nx = p.x + p.vx;
  if (p.dash || p.run || Math.abs(p.vx) > 3.2) { const cx = Math.floor((nx + Math.sign(p.vx) * BW / 2) / T); for (let q = Math.floor(p.y / T); q <= Math.floor((p.y + h - 1) / T); q++) if (tile(w, cx, q) === 'P') smash(w, cx, q); }
  if (blocked(w, nx, p.y, hb)) { const s = Math.sign(p.vx); nx = p.x; p.dash = 0; while (!blocked(w, nx + s * .25, p.y, hb) && Math.abs(nx - p.x) < 5) nx += s * .25; if (!p.climb) p.vx = 0; if (p.fly) { p.fly = 0; p.lock = 0; } }
  for (const e of es) if (e.k === 'shut') {
    const bot = e.y - pos(e, w.t, w).gap, inn = q => q + 7 > e.x && q - 7 < e.x + T;
    if (p.y < bot && p.y + h > e.y - 64 && inn(nx)) { if (inn(p.x)) { if (!p.melt && p.y + BH > bot) { p.melt = true; p.y += BH - MH; w.ev.push(['melt', p.x, p.y]); } } else { nx = p.x; p.vx = 0; } }
  }
  p.x = Math.max(8, nx);
  // 縦の当たり
  p.fell = !was && p.vy > 0;
  const h2 = hp(p), py = p.y, foot = py + h2; let ny = p.y + p.vy; p.g = false; const ride0 = p.ride; p.ride = -1;
  if (p.slam > 9) { const q = Math.floor((ny + h2) / T); for (let c = Math.floor((p.x - 7) / T); c <= Math.floor((p.x + 6.9) / T); c++) if (tile(w, c, q) === 'K') smash(w, c, q); }
  const sf = p.vy >= 0 && !p.dash || p.dash && was ? surf(w, p.x, foot) : null, wasSl = p.slope; p.slope = 0;
  if (sf && ny + h2 >= sf.y - (was ? 6 : 0)) { ny = sf.y - h2; p.g = true; p.vy = 0; p.slope = sf.s; p.slg = 6; }
  else if (p.vy < 0) { if (blocked(w, p.x, ny, Math.max(1, h2 - 9))) { ny = Math.ceil(ny / T) * T; if (blocked(w, p.x, ny, Math.max(1, h2 - 9))) ny = py; p.vy = 0; p.jumping = false; } }
  else if (blocked(w, p.x, ny + (wasSl ? 5 : 0), h2)) {
    if (wasSl) ny += 5;
    { ny = Math.floor((ny + h2) / T) * T - h2; if (blocked(w, p.x, ny, h2)) ny = py; p.g = true; p.vy = 0; }
  } else if (p.vy >= 0) {
    const r = Math.floor((ny + h2) / T);   // 縦のコースでは、板に前足がかかれば乗れる
    if (foot <= r * T + (w.tall ? 5 : .01)) for (let c = Math.floor((p.x - 6) / T); c <= Math.floor((p.x + 6) / T); c++) if (plat(w, c, r)) { ny = r * T - h2; p.g = true; p.vy = 0; break; }
    if (!p.g) for (const e of es) if (RIDE[e.k]) {
      const a = pos(e, w.t - 1, w), b = pos(e, w.t, w), wd = RIDE[e.k];
      if (p.x + 6 > b.x && p.x - 6 < b.x + wd && foot <= Math.max(a.y, b.y) + (ride0 >= 0 ? 3 : 1.5) && ny + h2 >= b.y - (ride0 >= 0 ? 3 : 0)) { ny = b.y - h2; p.g = true; p.vy = 0; p.ride = w.ents.indexOf(e); }
    }
  }
  p.y = ny;
  if (p.g && !was) { w.ev.push(['land', p.x, p.y + h2]); if (p.puff) p.puff = 0; }
  if (p.g) { p.combo = 0; p.kick = 0; p.landed = p.slam > 0; if (p.slam) { p.slam = 0; w.ev.push(['slam', p.x, p.y + h2]); for (const e of es) if ((e.k === 'mouse' || e.k === 'kuri') && alive(w, e)) { const b = pos(e, w.t, w); if (Math.abs(b.x - p.x) < 44 && Math.abs(b.y + 10 - p.y - h2) < 10) kill(w, e, b); } else if (e.k === 'dog' && Math.abs(p.x - e.x - 16) < 76) w.dog[e.id] = { n: w.dog[e.id].n + 40, a: w.dog[e.id].a }; } }
  p.belt = 0; if (p.g && p.ride < 0) { const k = tile(w, Math.floor(p.x / T), Math.floor((p.y + h2 + 1) / T)); p.belt = k === '>' ? 1.1 : k === '<' ? -1.1 : 0; }
  if (p.g) { p.fly = 0; p.ice = p.ride < 0 && tile(w, Math.floor(p.x / T), Math.floor((p.y + h2 + 1) / T)) === 'i'; }
  if (p.g) { p.coy = 7; const r = Math.floor((p.y + h2 + 1) / T); for (let c = Math.floor((p.x - 7) / T); c <= Math.floor((p.x + 6.9) / T); c++) if (tile(w, c, r) === 'B' && w.crumb[c * 100 + r] === undefined) { w.crumb[c * 100 + r] = w.t; w.ev.push(['crumb', c * T + 8, r * T]); } }
  for (const k in w.crumb) if (w.t - w.crumb[k] > 200) { const [c, r] = cell(k); if (!hit(p, h2, c * T, r * T, T, T)) delete w.crumb[k]; }
  p.idle = p.g && !mv && !p.melt ? p.idle + 1 : 0;
  touch(w, es, was); if (w.down || w.over) return;
  after(w);
}

const put = (w, i, v) => { w.st = Object.assign({}, w.st, { [i]: v }); };
// 毎コマ進める状態。先読みの検査が世界を複製するので、書きかえずに新しい物を入れる
function gadgets(w, es, p) {
  for (const e of es) {
    const t0 = w.trig[e.i];
    if (e.k === 'kine') { if (t0 === undefined) { if (p.ride !== e.i && Math.abs(p.x - e.x - 16) < 16 + e.lead) w.trig = Object.assign({}, w.trig, { [e.i]: w.t }); } else if (pos(e, w.t, w).end) { w.trig = Object.assign({}, w.trig); delete w.trig[e.i]; } }
    else if (e.k === 'snk') { const on = p.g && e.at[Math.floor(p.x / T) * 100 + Math.floor((p.y + hp(p) + 1) / T)] !== undefined; if (t0 === undefined ? on : !on && w.t - t0 > 20 + (e.cells.length - e.L) * e.v + 150) { w.trig = Object.assign({}, w.trig); if (t0 === undefined) w.trig[e.i] = w.t; else delete w.trig[e.i]; } }
    else if (e.k === 'bal' && e.s > 0) { const q = w.st[e.g]?.o || 0, d = p.ride === e.g ? 1 : p.ride === e.g + 1 ? -1 : 0; if (d || q || w.st[e.g]) put(w, e.g, { q, o: d ? Math.max(-e.M, Math.min(e.M, q + d * .95)) : Math.abs(q) < .5 ? 0 : q - Math.sign(q) * .5 }); }
    else if (e.k === 'duck') { const q = w.st[e.i]?.o || 0, on = p.ride === e.i; if (on || q || w.st[e.i]) put(w, e.i, { q, o: on ? q + .62 : Math.max(0, q - .5) }); }
    else if (e.k === 'gho') { if (p.x < e.l || p.x > e.r) continue; const b = pos(e, w.t, w), dx = p.x - b.x, dy = p.y + hp(p) / 2 - b.y, d = Math.hypot(dx, dy) || 1, on = Math.sign(dx) === p.dir && d < 260; put(w, e.i, { x: b.x + (on ? dx / d * e.v : 0), y: b.y + (on ? dy / d * e.v : 0), on, dir: Math.sign(dx) }); }   // 背中を向けているときだけ近づく
    else if (e.k === 'gust') { if (p.x > e.l && p.x < e.r && !p.melt && !p.hang && !p.climb && pos(e, w.t).on) { const d = e.dir * (p.g ? .8 : 1.05); if (!blocked(w, p.x + d, p.y, p.slg ? Math.max(1, hp(p) - 9) : hp(p))) p.x += d; } }
  }
}
// ひもにぶらさがる、箱に入る
function swing(w, i, press, pd) {
  const p = w.p, e = w.ents[p.hang - 1], b = pos(e, w.t, w); p.g = false; p.ride = -1; p.gliding = false; p.dok = true; p.gl = w.P.glideMax; p.belt = 0; p.ice = false; if (i.r || i.l) p.dir = i.r ? 1 : -1;
  if (e.k === 'rope') {
    const a = pos(e, w.t - 1, w), mv = (i.r ? 1 : 0) - (i.l ? 1 : 0); p.x = b.x; p.y = b.y - 4; p.vx = 0; p.vy = 0;
    if (press || pd) { p.hang = 0; p.hcd = 26; p.pj = i.j; p.vx = Math.max(-4.6, Math.min(4.6, (b.x - a.x) * 1.25 + mv * 1.3)); p.vy = press ? -4.6 : 0; p.jumping = false; p.dir = Math.sign(p.vx) || p.dir; w.ev.push(['jump', p.x, p.y + BH]); }
  } else {
    p.x = b.x; p.y = b.y - BH / 2; p.vx = 0; p.vy = 0;
    if (press) { p.hang = 0; p.hcd = 26; p.vx = Math.cos(b.a) * 6; p.vy = Math.sin(b.a) * 6; p.fly = 17; p.lock = 17; p.jumping = false; p.dir = Math.sign(p.vx) || 1; w.ev.push(['boom', p.x, p.y + BH / 2]); }
  }
}
function trigs(w, es, p) {
  for (const e of es) {
    if (e.k !== 'drop' && e.k !== 'train') continue; const t0 = w.trig[e.i];
    if (t0 === undefined ? (e.k === 'drop' ? p.x > e.x + 8 - e.lead && p.x < e.x + 24 : p.ride === e.i) : 0) w.trig = Object.assign({}, w.trig, { [e.i]: w.t });
    else if (t0 !== undefined && (e.k === 'drop' ? w.t - t0 > 170 : p.ride !== e.i && p.x < pos(e, w.t, w).x - 150)) { w.trig = Object.assign({}, w.trig); delete w.trig[e.i]; }
  }
}
function after(w) {
  const p = w.p;
  // 追いかけてくるもの。つかまると、落ちたのと同じ
  w.chs.forEach((c, i) => { if (!w.ch && !w.chn[i] && p.x > c.a && p.x < c.b) { w.ch = { i, x: c.a - 170, v: c.v }; w.ev.push(['chase']); } });
  if (w.ch) { const c = w.chs[w.ch.i], x = Math.max(w.ch.x + c.v, p.x - 215); w.ch = { i: w.ch.i, x }; if (p.x > c.b) { w.chn = Object.assign({}, w.chn, { [w.ch.i]: 1 }); w.ch = null; w.ev.push(['escape']); } else if (p.x - x < 20) { w.ev.push(['fall', p.x, p.y]); if (!lose(w)) back(w); return; } }
  // 下からせまる水
  const rz = w.rz.find(q => q.cp === w.cp); if (rz) { if (!w.ry) w.ry = { t: w.t }; w.ry = { t: w.ry.t, y: rz.y + 70 - Math.max(0, w.t - w.ry.t - 60) * rz.v }; if (p.y + hp(p) > w.ry.y + 6) { w.ev.push(['splash', p.x, p.y + 10]); if (!lose(w)) back(w); return; } } else if (w.ry) w.ry = null;
  if (w.tall && p.y > w.cps[w.cp].y + 100) { w.ev.push(['fall', p.x, p.y]); if (!lose(w)) back(w); return; }
  // 落ちた
  const cx = Math.floor(p.x / T), fr = Math.floor((p.y + hp(p) - 3) / T);
  if (tile(w, cx, fr) === '~' || p.y > (p.veh === 'plane' ? H * T - 22 : H * T + 12)) { w.ev.push([tile(w, cx, fr) === '~' ? 'splash' : 'fall', p.x, Math.min(p.y + 10, H * T - 20)]); if (!lose(w)) back(w); return; }
  // 目印、おやつ、ゴール
  while (w.cp + 1 < w.cps.length && (w.tall ? p.g && p.y <= w.cps[w.cp + 1].y + 1 : p.x > w.cps[w.cp + 1].x)) { w.cp++; w.ev.push(['cp']); if (w.cp === w.mid) { w.midOn = true; w.paws = 3; w.ev.push(['mid', p.x, p.y]); } }
  if (!w.nofish) {
    for (let k = 0; k < w.fish.length; k++) if (!w.got[k] && Math.abs(w.fish[k].x - p.x) < 14 && Math.abs(w.fish[k].y - p.y - hp(p) / 2) < 17) { w.got[k] = 1; w.nfish++; w.ev.push(['fish', w.fish[k].x, w.fish[k].y]); }
    for (const s of w.treats) if (!s.got && hit(p, hp(p), s.x - 6, s.y - 8, 12, 20)) { s.got = true; w.paws = Math.min(3, w.paws + 1); w.ev.push(['treat', s.x, s.y]); }
  }
  if (w.goal && (w.tall ? p.y <= w.gy + 1 && Math.abs(p.x - w.goal) < 24 : p.x > w.goal) && p.g) { w.clear = true; p.vx = 0; w.ev.push(['clear']); }
  if (w.endless) extend(w);
}

// ---- 乗り物とシャボン玉 ----
const lost = (w, g) => g.trig !== null && w.st[g.id] !== undefined && w.t - w.st[g.id] > 24;   // こわれて落ちたレール
// トロッコと車はレールの上を自動で進む。車は左右で速さが変わる。飛行機はジャンプを押しているあいだ上がる
function steer(w, i, z, es, press) {
  const p = w.p, was = p.g, car = z.k === 'car', plane = z.k === 'plane'; gadgets(w, es, p);
  Object.assign(p, { dir: 1, ride: -1, climb: 0, wall: 0, dash: 0, slam: 0, lock: 0, fly: 0, slope: 0, gliding: false, puff: 0, idle: 0 });
  const tv = z.v + (car ? (i.r ? .9 : 0) - (i.l ? .9 : 0) : plane ? (i.r ? .4 : 0) - (i.l ? .5 : 0) : 0); p.vx += Math.max(-.07, Math.min(.07, tv - p.vx)); p.run = car && p.vx > z.v + .5;
  for (const g of w.rail) if (g.trig !== null && w.st[g.id] === undefined && p.x > g.trig && p.x < g.x1) { put(w, g.id, w.t); w.ev.push(['crumb', (g.x0 + g.x1) / 2, g.y0]); }
  if (plane) {
    p.vy = Math.max(-2.3, Math.min(2.5, p.vy + (i.j ? -.17 : .13))); for (const e of es) if (e.k === 'fan' && p.x > e.x - 4 && p.x < e.x + 36 && p.y > e.top && p.y < e.y) p.vy = Math.max(-3, p.vy - .22);
    p.fell = false; p.g = false; let ny = Math.max(2, p.y + p.vy); if (ny === 2 && p.vy < 0) p.vy = 0;
    if (p.vy >= 0 && blocked(w, p.x, ny, 16) && !blocked(w, p.x, p.y, 16)) { ny = Math.floor((ny + 16) / T) * T - 16; p.vy = 0; p.g = true; }
    p.y = ny; p.x += p.vx;
  } else {
    const down = i.d && (p.g || p.melt); if (down !== p.melt) { p.y += down ? BH - MH : MH - BH; p.melt = down; if (down) w.ev.push(['melt', p.x, p.y]); }
    if (press) p.buf = 8; else if (p.buf > 0) p.buf--; if (p.g) p.coy = 6; else if (p.coy > 0) p.coy--;
    p.x += p.vx; const h = hp(p); let foot = p.y + h, land = null;
    if (p.buf && p.coy) { p.vy = -5.4; p.buf = 0; p.coy = 0; p.g = false; p.jumping = true; p.sl = 0; w.ev.push(['jump', p.x, foot]); }
    else {
      if (p.jumping && !i.j && p.vy < -2) p.vy = -2; if (p.vy >= 0) p.jumping = false; p.vy = Math.min(6, p.vy + .28); p.fell = !was && p.vy > 0;
      if (p.vy >= 0 || was) for (const g of w.rail) { if (p.x < g.x0 || p.x >= g.x1 || lost(w, g)) continue; const sl = (g.y1 - g.y0) / (g.x1 - g.x0), y = g.y0 + sl * (p.x - g.x0); if (foot <= y + 9 && foot + Math.max(0, p.vy) >= y - (was ? 9 : 0) && (!land || y < land.y)) land = { y, sl }; }
      if (land) { foot = land.y; if (!was) w.ev.push(['land', p.x, foot]); p.g = true; p.vy = 0; p.sl = land.sl; p.combo = 0; } else { if (was) { p.g = false; p.vy = Math.min(0, p.sl * p.vx * 1.1) + .28; } }   // のぼり坂の終わりでは、いきおいで飛び出す
    }
    if (!land) foot += p.vy; p.y = foot - h;
  }
  const h = hp(p); let bad = blocked(w, p.x, p.y, plane ? 15 : h - 3); for (const e of es) if (e.k === 'shut' && p.x + 7 > e.x && p.x - 7 < e.x + T && p.y < e.y - pos(e, w.t, w).gap && p.y > e.y - 64) bad = true;
  if (bad) hurt(w, p.x + 9); if (w.down || w.over || !p.veh) return;
  touch(w, es, was); if (w.down || w.over || !p.veh) return; after(w);
}
// 足場の無いコースのやり直しは、シャボン玉の中から。跳ぶと割れる
function bubble(w, i, press) {
  const p = w.p; p.y = 84 + Math.sin(w.t * .06) * 3; p.vx = 0; p.vy = 0; p.g = false; p.inv = 40; if (press) { p.bub = 0; p.vy = -4.4; p.jumping = true; p.dok = true; p.gl = w.P.glideMax; w.ev.push(['pop', p.x, p.y + 10], ['jump', p.x, p.y + BH]); }
}
function kill(w, e, b) { w.dead = Object.assign({}, w.dead, { [e.i]: w.t }); w.ev.push(['bop', b.x, b.y, e.k]); }
// 敵にさわった。踏むと跳ね、ダッシュ・ドスン・すべりなら倒し、それ以外は痛い
function foe(w, e, b, top, spiky) {
  const p = w.p; if (p.veh === 'plane') { hurt(w, b.x); return; }
  const h = hp(p), down = (p.vy > 0 || p.fell) && p.y + h - top < (p.fell ? 10.5 : 10);
  if (p.slam || p.dash || (p.run && !(down && !spiky)) || (p.melt && Math.abs(p.vx) > 2)) { kill(w, e, b); return; }
  if (down && !spiky) { kill(w, e, b); p.vy = p.pj ? -5.8 : -4.4; p.g = false; p.ride = -1; p.slope = 0; p.gl = w.P.glideMax; p.dok = true; p.kick = 0; p.combo++; if (p.combo > 1) w.ev.push(['combo', p.x, p.y, p.combo]); if (p.combo === 4) w.paws = Math.min(3, w.paws + 1); return; }
  hurt(w, b.x);
}
function touch(w, es, was) {
  const p = w.p, h = hp(p), x0 = Math.floor((p.x - 5) / T), x1 = Math.floor((p.x + 5) / T);
  for (let c = x0; c <= x1; c++) for (let r = Math.floor((p.y + 2) / T); r <= Math.floor((p.y + h - 1) / T); r++) if (tile(w, c, r) === 'z' && hit(p, h, c * T + 3, r * T + 3, 10, 10)) hurt(w, c * T + 8); else if (tile(w, c, r) === 'x' && hit(p, h, c * T + 4, r * T + 4, 8, 12)) hurt(w, c * T + 8);
  for (const e of es) {
    if (e.k === 'cuke') { if (hit(p, h, e.x + 1, e.y - 7, 14, 7) && p.vy >= 0) { const big = p.slam > 0 || p.landed; p.slam = 0; p.dash = 0; p.slope = 0; p.dok = true; if (p.melt) { p.melt = false; p.y -= BH - MH; } p.vy = -w.P.cuke * (big ? 1.24 : 1); p.g = false; p.jumping = false; p.puff = 40; p.gl = w.P.glideMax; w.ev.push(['cuke', p.x, p.y]); } }
    else if (e.k === 'vac') { const b = pos(e, w.t, w); if (p.ride < 0 && hit(p, h, b.x + 2, b.y + 4, 20, 6)) hurt(w, b.x + 12); }
    else if (e.k === 'crow') { const b = pos(e, w.t, w); if (alive(w, e) && hit(p, h, b.x - 7, b.y - 5, 14, 10)) foe(w, e, b, b.y - 5); }
    else if (e.k === 'mouse' || e.k === 'kuri') { const b = pos(e, w.t, w); if (alive(w, e) && hit(p, h, b.x - 6, b.y, 12, 10)) foe(w, e, b, b.y, e.k === 'kuri'); }
    else if (e.k === 'ball') { const b = pos(e, w.t, w); if (alive(w, e) && hit(p, h, b.x - 8, b.y - 8, 16, 14)) foe(w, e, b, b.y - 8); }
    else if (e.k === 'spin') { for (const b of pos(e, w.t, w)) if (hit(p, h, b.x - 4, b.y - 4, 8, 8)) hurt(w, b.x); }
    else if (e.k === 'drop') { const b = pos(e, w.t, w); if (b.on && w.trig[e.i] !== undefined && hit(p, h, b.x - 6, b.y - 6, 12, 12)) hurt(w, b.x); }
    else if (e.k === 'mata') { if (alive(w, e) && !p.g && (!p.dok || p.gl < w.P.glideMax) && hit(p, h, e.x - 11, e.y - 11, 22, 22)) { w.dead = Object.assign({}, w.dead, { [e.i]: w.t }); p.dok = true; p.dcool = 0; p.gl = w.P.glideMax; p.dash = 0; p.slam = 0; p.vy = -4; p.jumping = false; w.ev.push(['mata', e.x, e.y]); } }
    else if (e.k === 'bell') { const on = hit(p, h, e.x - 7, e.y - 7, 14, 14); if (on !== !!w.st[e.i]) { put(w, e.i, on); if (on) { w.sw = 1 - w.sw; w.ev.push(['bell', e.x, e.y]); } } }
    else if (e.k === 'btn') { if (hit(p, h, e.x + 1, e.y - 6, 14, 7) && p.vy >= 0) { if (!w.tm || w.t - w.tm.t > 12) w.ev.push(['tick', e.x + 8, e.y]); w.tm = { t: w.t, d: e.dur }; } }
    else if (e.k === 'key') { if (!w.st[e.i] && hit(p, h, e.x - 8, e.y - 8, 16, 16)) { put(w, e.i, 1); w.ev.push(['key', e.x, e.y]); for (const c in w.lock) if (w.lock[c].includes(e.i) && opened(w, c)) w.ev.push(['open', c * T + 8, G * T - 24]); } }
    else if (e.k === 'kine') { const b = pos(e, w.t, w); if (p.ride !== e.i && hit(p, h, b.x + 3, b.y + 7, 26, 16)) hurt(w, b.x + 16); }
    else if (e.k === 'leap' || e.k === 'bee') { const b = pos(e, w.t, w); if (alive(w, e) && b.on !== false && hit(p, h, b.x - 7, b.y - 6, 14, 12)) foe(w, e, b, b.y - 6); }
    else if (e.k === 'burr') { const b = pos(e, w.t, w); if (alive(w, e) && hit(p, h, b.x - 6, b.y - 6, 12, 12)) foe(w, e, b, b.y - 6, true); }
    else if (e.k === 'gho') { const b = pos(e, w.t, w); if (hit(p, h, b.x - 6, b.y - 6, 12, 12)) hurt(w, b.x); }
    else if (e.k === 'gun') { for (const b of pos(e, w.t, w)) { const q = { k: 'plane', i: b.i }; if (alive(w, q) && hit(p, h, b.x - 9, b.y - 4, 18, 9)) { foe(w, q, b, b.y - 4); break; } } }
    else if (e.k === 'rope' || e.k === 'box') { const b = pos(e, w.t, w); if (!p.hang && !p.veh && !p.hcd && !p.slam && !p.g && (e.k === 'rope' ? hit(p, h, b.x - 7, b.y - 12, 14, 20) : hit(p, h, b.x - 9, b.y - 9, 18, 18))) { if (p.melt) { p.melt = false; p.y -= BH - MH; } p.hang = e.i + 1; p.dash = 0; p.fly = 0; p.lock = 0; p.wall = 0; p.climb = 0; p.kick = 0; p.vx = 0; p.vy = 0; w.ev.push([e.k === 'rope' ? 'claw' : 'puff', b.x, b.y]); } }
    else if (e.k === 'pot') { const b = pos(e, w.t, w); if (hit(p, h, b.x - 7, b.y - 5, 14, 13)) hurt(w, b.x); }
    else if (e.k === 'yarn') { for (const b of pos(e, w.t, w)) if (b.s > 14 && hit(p, h, b.x - 5, b.y - 5, 10, 13)) hurt(w, b.x); }
    else if (e.k === 'spr') { if (pos(e, w.t, w).on && hit(p, h, e.x + 4, e.y - 80, 8, 80)) hurt(w, e.x + 8); }
    else if (e.k === 'dog') {
      const d = w.dog[e.id], n = Math.abs(p.x - e.x - 16) < 76; if (d.a > 0) d.a--;
      let v = -.5; if (n && !p.melt) { if (p.g && Math.abs(p.vx) > .4) v = Math.abs(p.vx) > 2.2 ? 3 : 1; if (p.g && !was) v = 24; }
      const nn = Math.max(0, d.n + v); w.dog[e.id] = { n: nn, a: d.a };
      if (nn > 44) { w.dog[e.id] = { n: 0, a: 60 }; w.ev.push(['bark', e.x, e.y - 20]); hurt(w, e.x + 16); }
    }
  }
}
const clone = w => Object.assign({}, w, { p: Object.assign({}, w.p), crumb: Object.assign({}, w.crumb), dog: w.dog.slice(), ev: [] });

root.NEKO = { T, H, G, BW, BH, MH, PHYS, CH, STAGES, stage, tower, lost, cell, endless, world, blank, step, pos, tile, gone, alive, blinkOn, BLINK, timed, opened, snakeAt, KREST, retry, clone, back, smooth };
})(typeof window === 'undefined' ? globalThis : window);
