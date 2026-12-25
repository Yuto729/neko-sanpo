// ゲームの中身。描画も音も持たないので、node からそのまま動かして検査できる。
(function (root) {
const T = 16, H = 14, G = 11;               // タイルの大きさ、縦のタイル数、地面の行
const PHYS = { acc: .2, dec: .26, air: .15, max: 1.9, melt: 1.2, g: .28, jump: 5.4, fall: 5, glide: .75, glideMax: 46, climb: 1.4, cuke: 7.8, dash: 4.3, dashT: 13, run: 2.9, slide: 4.4 };
const BW = 14, BH = 22, MH = 9;             // 猫の当たり判定（ふつう／とろけたとき）

// ---- コース部品。h は地面からの高さ（0 = 地面のすぐ上のタイル） ----
const CH = {};
function chunk(id, name, w, diff, f) { CH[id] = { id, name, w, diff, f }; }
class B {
  constructor(w, n) { this.w = w; this.n = n; }
  put(ch, x, h, w = 1, hh = 1) { for (let i = 0; i < w; i++) for (let j = 0; j < hh; j++) { const r = 10 - h - j; if (r >= 0 && r < H) this.w.cols[this.n + x + i][r] = ch; } }
  pit(a, b, water) { for (let x = a; x <= b; x++) for (let r = G; r < H; r++) this.w.cols[this.n + x][r] = water && r > G ? '~' : ' '; }
  fish(x, h, n = 1, dx = 1, dh = 0) { for (let i = 0; i < n; i++) this.w.fish.push({ x: (this.n + x + i * dx) * T + 8, y: (10 - h - i * dh) * T + 8 }); }
  arc(x, h, n) { for (let i = 0; i < n; i++) this.w.fish.push({ x: (this.n + x + i) * T + 8, y: (10 - h) * T + 8 - Math.sin(Math.PI * i / (n - 1)) * 20 }); }
  sign(x, s) { this.w.signs.push({ x: (this.n + x) * T + 8, s }); }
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
  X(x) { return (this.n + x) * T; }
  Y(h) { return (11 - h) * T; }              // 高さ h のタイルの底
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

chunk('steps', 'つみきの段々', 24, 0, c => { c.sign(3, '← → で あるく　スペースで ジャンプ'); c.put('=', 7, 0, 2, 1); c.put('=', 9, 0, 2, 2); c.put('=', 11, 0, 2, 3); c.put('=', 17, 0, 2, 2); c.fish(7, 1, 2); c.fish(9, 2, 2); c.fish(11, 3, 2); c.arc(13, 3, 4); });
chunk('gaps', 'とびとびの床', 25, 0, c => { c.pit(5, 7); c.pit(11, 14); c.pit(18, 20); c.arc(4, 1, 5); c.arc(10, 1, 6); c.arc(17, 1, 5); });
chunk('float', 'ふわふわジャンプ', 24, 0, c => { c.sign(3, 'ジャンプを 押しつづけると ふわふわ とぶ'); c.pit(7, 13, 1); c.arc(6, 2, 9); c.put('-', 17, 2, 3); c.fish(17, 3, 3); });
chunk('squeeze', 'せまいすきま', 26, 0, c => { c.sign(3, '↓ で とろける　せまい すきまも とおれる'); c.put('=', 8, 1, 6, 10); c.fish(8, 0, 6); c.put('=', 18, 1, 3, 10); c.fish(18, 0, 3); });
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
chunk('slope', 'すべりだい', 29, 0, c => { c.sign(2, '坂の上で ↓ を おすと すべる　そのまま ジャンプ！'); c.hill(6, 4, 3); c.pit(20, 24); c.fish(10, 4, 3); c.arc(18, 2, 8); });
chunk('shoji', 'しょうじ やぶり', 27, 1, c => { c.sign(3, 'ダッシュは おしっぱなしで はしる　しょうじも やぶれる'); for (const x of [9, 15, 21]) { c.put('P', x, 0, 1, 4); c.put('=', x, 4, 1, 7); } c.fish(11, 0, 3); c.fish(17, 0, 3); });
chunk('dashgap', 'ダッシュで とびこえ', 27, 1, c => { c.sign(3, 'ジャンプ中の ダッシュで もっと とおくへ'); c.pit(7, 17, 1); c.fish(8, 3, 4); c.fish(13, 2, 4); });
chunk('slam', 'もちドスン', 28, 1, c => { c.sign(4, 'ジャンプして ↓ で ドスン！　ひびの ゆかを ぬける'); c.pit(11, 12); c.put('#', 11, -3, 2); c.put('K', 11, -1, 2); c.put(' ', 13, -2, 9); c.put(' ', 20, -1, 3); c.put(' ', 22, -2); c.put('=', 15, 0, 3, 11); c.fish(14, -2, 6); c.fish(21, 1, 2); });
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

const STAGES = [
  // list は [前半, 後半]。あいだに中間地点を置く
  { name: 'おうちの朝', theme: 0, list: [['mice', 'slope', 'shoji', 'kuri', 'drop1', 'slam', 'spin1'], ['thorns', 'superkyu', 'wallkick', 'vac', 'dashgap', 'blink1']] },
  { name: 'おしいれ大ぼうけん', theme: 0, list: [['drop1', 'slidedoor', 'belt1', 'wallkick', 'vacs', 'train1'], ['thorns', 'crumbrun', 'spin1', 'tower', 'blink1', 'chase1']] },
  { name: '商店街の昼', theme: 1, list: [['shut', 'yarn', 'belt1', 'ball', 'vacs', 'beltshut'], ['dog', 'mata1', 'train1', 'slidejump', 'goldrun', 'chase1']] },
  { name: '屋根の夕方', theme: 2, list: [['crow', 'posts', 'slidejump', 'fancrow', 'wallthorn', 'spin2'], ['pots', 'blinkclimb', 'mata1', 'lift', 'goldrun', 'chase2']] },
  { name: '雨あがりの夜', theme: 3, list: [['sprmelt', 'crumbcrow', 'blinkspin', 'slamrun', 'crumbrun', 'train2'], ['cukepost', 'mata2', 'beltshut', 'baskpot', 'postspin', 'chase1']] },
  { name: 'まよなかの大うんどう会', theme: 3, list: [['undou', 'slidejump', 'spin2', 'wallthorn', 'mata2', 'vacs', 'train2'], ['blinkclimb', 'goldrun', 'blinkspin', 'tower', 'postspin', 'crumbrun', 'chase2']] },
];

// ---- 世界を作る ----
function blank(w, n, th) { for (let i = 0; i < n; i++) { const c = Array(H).fill(' '); for (let r = G; r < H; r++) c[r] = '#'; w.cols.push(c); w.th.push(th); } }
function add(w, id, th) { const c = CH[id], n = w.cols.length; blank(w, c.w, th); w.cps.push({ x: n * T + 10, name: c.name, id }); c.f(new B(w, n)); }
function world(list, th, seed) {
  const w = { cols: [], th: [], ents: [], fish: [], signs: [], cps: [], dog: [], trig: {}, chs: [], ch: null, chn: {}, down: 0, tries: 0, mid: -1, midOn: false, crumb: {}, brk: {}, dead: {}, got: {}, treats: [], ev: [], t: 0, paws: 3, miss: 0, nfish: 0, cp: 0, over: false, clear: false, endless: false, seed: seed || 1, recent: [], made: 0, P: PHYS };
  blank(w, 5, th); w.cps.push({ x: 40, name: '', id: '' });
  for (const id of list) add(w, id, th);
  w.p = { x: 40, y: G * T - BH, vx: 0, vy: 0, dir: 1, g: true, melt: false, climb: 0, coy: 0, buf: 0, gl: PHYS.glideMax, gliding: false, pj: false, inv: 0, lock: 0, puff: 0, idle: 0, ride: -1, jumping: false, wc: 0, wd: 0, dash: 0, dcool: 0, dok: true, slam: 0, wall: 0, kick: 0, slope: 0, slg: 0, combo: 0, sd: 0, belt: 0, pd: false, pk: false };
  return w;
}
const stage = (i, half) => {   // half: 2 なら中間地点から
  const S = STAGES[i], w = world(S.list[0], S.theme); w.mid = w.cps.length; w.cps.push({ x: w.cols.length * T + 6 * T, name: 'ちゅうかん地点', id: 'mid' }); blank(w, 12, S.theme);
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
    case 'shut': return { gap: 16 + 46 * smooth(u) ** 2.5 };
  }
}
const hit = (p, h, x, y, w, hh) => p.x - BW / 2 < x + w && p.x + BW / 2 > x && p.y < y + hh && p.y + h > y;
const hp = p => p.melt ? MH : BH;
function tile(w, cx, r) { if (cx < 0) return '#'; const c = w.cols[cx]; return !c ? '#' : r < 0 ? (c[0] === '=' ? '=' : ' ') : r >= H ? ' ' : (c[r] === 'P' || c[r] === 'K') && w.brk[cx * 100 + r] ? ' ' : c[r]; }
function gone(w, k) { const s = w.crumb[k]; return s !== undefined && w.t - s > 34; }
function solid(w, cx, r) { const c = tile(w, cx, r); return c === '#' || c === '=' || c === '>' || c === '<' || c === 'S' || c === 'P' || c === 'K' || (c === 'B' && !gone(w, cx * 100 + r)); }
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
const alive = (w, e) => { const d = w.dead[e.i]; return d === undefined || ((e.k === 'ball' || e.k === 'mata') && w.t - d > 150); };
// 点滅するざぶとん。1 と 2 が交互に出る。上からだけ乗れる
const BLINK = 84, blinkOn = (w, k) => Math.floor(w.t / BLINK) % 2 === (k === '1' ? 0 : 1);
const plat = (w, c, r) => { const k = tile(w, c, r); return k === '-' || ((k === '1' || k === '2') && blinkOn(w, k)); };
function smash(w, x, r0, all) { // 障子は縦に、ひびの床は横に、つながった分だけ壊れる
  const k = tile(w, x, r0), [dx, dr] = k === 'P' ? [0, 1] : [1, 0]; w.brk = Object.assign({}, w.brk);
  for (const d of [1, -1]) for (let i = d > 0 ? 0 : 1; ; i++) { const c = x + dx * i * d, q = r0 + dr * i * d; if (w.cols[c]?.[q] !== k) break; w.brk[c * 100 + q] = 1; }
  w.ev.push([k === 'P' ? 'rip' : 'crack', x * T + 8, r0 * T + 8]);
}
function near(w, x) { const o = []; for (const e of w.ents) if (e.r > x - 60 && e.l < x + 60) o.push(e); return o; }

function back(w) {   // 目印まで戻る。動きだした仕掛けは元に戻す
  w.trig = {}; w.crumb = {}; w.ch = null; w.chn = {};
  const p = w.p; Object.assign(p, { x: w.cps[w.cp].x, y: G * T - BH, vx: 0, vy: 0, dir: 1, melt: false, climb: 0, inv: 70, lock: 0, puff: 0, ride: -1, g: true, gl: w.P.glideMax, gliding: false, jumping: false, dash: 0, dcool: 0, dok: true, slam: 0, wall: 0, kick: 0, slope: 0, slg: 0, combo: 0 });
}
function lose(w) {
  w.miss++; w.paws--;
  if (w.paws <= 0) { if (w.endless) { w.over = true; w.ev.push(['over']); return true; } w.down = 60; w.tries++; w.ev.push(['tired']); return true; }
  return false;
}
function retry(w) { w.paws = 3; w.down = 0; w.dead = {}; w.brk = {}; w.dog = w.dog.map(() => ({ n: 0, a: 0 })); w.cp = w.midOn ? w.mid : 0; back(w); }   // 中間地点か最初から
function hurt(w, from) {
  const p = w.p; if (p.inv > 0) return; w.ev.push(['hurt', p.x, p.y]);
  if (lose(w)) return;
  p.inv = 90; p.lock = 16; p.vx = p.x < from ? -2 : 2; p.vy = -3; p.climb = 0; p.gliding = false; p.g = false; p.ride = -1; p.jumping = false; p.dash = 0; p.slam = 0; p.slope = 0;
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
  if (p.inv > 0) p.inv--; if (p.lock > 0) p.lock--; if (p.puff > 0) p.puff--; if (p.dcool > 0) p.dcool--; if (p.slg > 0) p.slg--;
  for (const e of es) {
    if (e.k !== 'drop' && e.k !== 'train') continue; const t0 = w.trig[e.i];
    if (t0 === undefined ? (e.k === 'drop' ? p.x > e.x + 8 - e.lead && p.x < e.x + 24 : p.ride === e.i) : 0) w.trig = Object.assign({}, w.trig, { [e.i]: w.t });
    else if (t0 !== undefined && (e.k === 'drop' ? w.t - t0 > 170 : p.ride !== e.i && p.x < pos(e, w.t, w).x - 150)) { w.trig = Object.assign({}, w.trig); delete w.trig[e.i]; }
  }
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
    if (fast) p.vx = mv * Math.max(top, v0 - (p.g && !p.melt ? .3 : .03)); else { p.vx += mv * (p.g ? K.acc : K.air); if (p.vx * mv > top) p.vx = mv * top; }
  }
  else if (!p.lock) p.vx = Math.abs(p.vx) < K.dec ? 0 : p.vx - Math.sign(p.vx) * (p.melt && Math.abs(p.vx) > K.melt ? .03 : K.dec * (p.g ? 1 : .45));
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
  if (press) p.buf = 8; else if (p.buf > 0) p.buf--;
  if (p.g || p.ride >= 0) { p.coy = 7; p.gl = K.glideMax; } else if (p.coy > 0) p.coy--;
  if (p.climb) { p.gl = K.glideMax; p.vy = -K.climb; p.gliding = false; p.jumping = false; }
  if (p.buf && p.climb) { p.vx = -p.climb * 2.3; p.vy = -4.7; p.lock = 9; p.dir = -p.climb; p.climb = 0; p.buf = 0; p.jumping = true; w.ev.push(['jump', p.x, p.y + BH]); }
  else if (p.buf && p.wc && !p.slam && !p.dash && !p.melt) { const same = p.kick === p.wd; p.kick = p.wd; p.vx = -p.wd * 2.6; p.vy = same ? -1.5 : -5; p.lock = 10; p.dir = -p.wd; p.wall = 0; p.wc = 0; p.buf = 0; p.gl = K.glideMax; p.jumping = !same; p.dok = true; w.ev.push(['kick', p.x, p.y + BH / 2]); }
  else if (p.buf && p.coy && !p.climb && (!p.melt || (Math.abs(p.vx) > 1.5 && !blocked(w, p.x, p.y - (BH - MH), BH - 9)))) {
    if (p.melt) { p.melt = false; p.y -= BH - MH; w.ev.push(['whee', p.x, p.y]); }
    p.dash = 0; p.slope = 0; p.vy = -K.jump; p.buf = 0; p.coy = 0; p.g = false; p.ride = -1; p.jumping = true; w.ev.push(['jump', p.x, p.y + BH]); }
  if (p.jumping && !i.j && p.vy < -2) { p.vy = -2; } if (p.vy >= 0) p.jumping = false;
  if (p.climb || p.g) p.kick = 0;
  // 重力、滞空、風
  if (p.dash) { p.dash--; p.vy = 0; p.vx = p.dir * (p.dash ? K.dash * (p.melt ? .8 : 1) : i.k ? K.run : 2.4); }
  else if (p.slam) { p.slam++; p.vx *= .7; p.vy = p.slam < 10 ? -.4 : 7; }
  else if (!p.climb) {
    p.vy = Math.min(K.fall, p.vy + K.g);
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
  if (blocked(w, nx, p.y, hb)) { const s = Math.sign(p.vx); nx = p.x; p.dash = 0; while (!blocked(w, nx + s * .25, p.y, hb) && Math.abs(nx - p.x) < 5) nx += s * .25; if (!p.climb) p.vx = 0; }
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
    const r = Math.floor((ny + h2) / T);
    if (foot <= r * T + .01) for (let c = Math.floor((p.x - 6) / T); c <= Math.floor((p.x + 6) / T); c++) if (plat(w, c, r)) { ny = r * T - h2; p.g = true; p.vy = 0; break; }
    if (!p.g) for (const e of es) if (e.k === 'bask' || e.k === 'vac' || e.k === 'train') {
      const a = pos(e, w.t - 1, w), b = pos(e, w.t, w), wd = e.k === 'bask' ? 32 : e.k === 'train' ? 48 : 24;
      if (p.x + 6 > b.x && p.x - 6 < b.x + wd && foot <= Math.max(a.y, b.y) + (ride0 >= 0 ? 3 : 1.5) && ny + h2 >= b.y - (ride0 >= 0 ? 3 : 0)) { ny = b.y - h2; p.g = true; p.vy = 0; p.ride = w.ents.indexOf(e); }
    }
  }
  p.y = ny;
  if (p.g && !was) { w.ev.push(['land', p.x, p.y + h2]); if (p.puff) p.puff = 0; }
  if (p.g) { p.combo = 0; p.kick = 0; p.landed = p.slam > 0; if (p.slam) { p.slam = 0; w.ev.push(['slam', p.x, p.y + h2]); for (const e of es) if ((e.k === 'mouse' || e.k === 'kuri') && alive(w, e)) { const b = pos(e, w.t, w); if (Math.abs(b.x - p.x) < 44 && Math.abs(b.y + 10 - p.y - h2) < 10) kill(w, e, b); } else if (e.k === 'dog' && Math.abs(p.x - e.x - 16) < 76) w.dog[e.id] = { n: w.dog[e.id].n + 40, a: w.dog[e.id].a }; } }
  p.belt = 0; if (p.g && p.ride < 0) { const k = tile(w, Math.floor(p.x / T), Math.floor((p.y + h2 + 1) / T)); p.belt = k === '>' ? 1.1 : k === '<' ? -1.1 : 0; }
  if (p.g) { p.coy = 7; const r = Math.floor((p.y + h2 + 1) / T); for (let c = Math.floor((p.x - 7) / T); c <= Math.floor((p.x + 6.9) / T); c++) if (tile(w, c, r) === 'B' && w.crumb[c * 100 + r] === undefined) { w.crumb[c * 100 + r] = w.t; w.ev.push(['crumb', c * T + 8, r * T]); } }
  for (const k in w.crumb) if (w.t - w.crumb[k] > 200) { const c = Math.floor(k / 100), r = k % 100; if (!hit(p, h2, c * T, r * T, T, T)) delete w.crumb[k]; }
  p.idle = p.g && !mv && !p.melt ? p.idle + 1 : 0;
  touch(w, es, was); if (w.down || w.over) return;
  // 追いかけてくるもの。つかまると、落ちたのと同じ
  w.chs.forEach((c, i) => { if (!w.ch && !w.chn[i] && p.x > c.a && p.x < c.b) { w.ch = { i, x: c.a - 170, v: c.v }; w.ev.push(['chase']); } });
  if (w.ch) { const c = w.chs[w.ch.i], x = Math.max(w.ch.x + c.v, p.x - 215); w.ch = { i: w.ch.i, x }; if (p.x > c.b) { w.chn = Object.assign({}, w.chn, { [w.ch.i]: 1 }); w.ch = null; w.ev.push(['escape']); } else if (p.x - x < 20) { w.ev.push(['fall', p.x, p.y]); if (!lose(w)) back(w); return; } }
  // 落ちた
  const cx = Math.floor(p.x / T), fr = Math.floor((p.y + hp(p) - 3) / T);
  if (tile(w, cx, fr) === '~' || p.y > H * T + 12) { w.ev.push([tile(w, cx, fr) === '~' ? 'splash' : 'fall', p.x, Math.min(p.y + 10, H * T - 20)]); if (!lose(w)) back(w); return; }
  // 目印、おやつ、ゴール
  while (w.cp + 1 < w.cps.length && p.x > w.cps[w.cp + 1].x) { w.cp++; w.ev.push(['cp']); if (w.cp === w.mid) { w.midOn = true; w.paws = 3; w.ev.push(['mid', p.x, p.y]); } }
  if (!w.nofish) {
    for (let k = 0; k < w.fish.length; k++) if (!w.got[k] && Math.abs(w.fish[k].x - p.x) < 14 && Math.abs(w.fish[k].y - p.y - hp(p) / 2) < 17) { w.got[k] = 1; w.nfish++; w.ev.push(['fish', w.fish[k].x, w.fish[k].y]); }
    for (const s of w.treats) if (!s.got && hit(p, hp(p), s.x - 6, s.y - 8, 12, 20)) { s.got = true; w.paws = Math.min(3, w.paws + 1); w.ev.push(['treat', s.x, s.y]); }
  }
  if (w.goal && p.x > w.goal && p.g) { w.clear = true; p.vx = 0; w.ev.push(['clear']); }
  if (w.endless) extend(w);
}

function kill(w, e, b) { w.dead = Object.assign({}, w.dead, { [e.i]: w.t }); w.ev.push(['bop', b.x, b.y, e.k]); }
// 敵にさわった。踏むと跳ね、ダッシュ・ドスン・すべりなら倒し、それ以外は痛い
function foe(w, e, b, top, spiky) {
  const p = w.p, h = hp(p), down = (p.vy > 0 || p.fell) && p.y + h - top < (p.fell ? 10.5 : 10);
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

root.NEKO = { T, H, G, BW, BH, MH, PHYS, CH, STAGES, stage, endless, world, blank, step, pos, tile, gone, alive, blinkOn, BLINK, retry, clone, back, smooth };
})(typeof window === 'undefined' ? globalThis : window);
