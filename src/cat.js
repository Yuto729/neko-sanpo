// 猫のドット絵。頭は手打ち、胴と尻尾は楕円を重ねて作り、最後に輪郭を付ける。
(function () {
const W = 52, HH = 48, FX = 26, FY = 44;     // 1コマの大きさと、足元の位置
const PAL = { o: '#43302f', g: '#a08a78', G: '#6f5b50', l: '#c2ad99', w: '#fffaf0', s: '#e6d6c8', r: '#e29a5c', R: '#b9733f', k: '#231a20', a: '#f3b13c', W: '#ffffff', n: '#ee8f93', c: '#f7bdae', p: '#f4a9a8', d: '#d8434a', D: '#a82c38', y: '#ffd95e', b: '#4f8fd0', B: '#35659c', q: '#7fae52' };
const HEAD = [
  '.....GgGgGgGgG......',
  '...gGggGgGggGgGg....',
  '.GggGgGggGggGggGgG..',
  '.ggGgggGgGggGgggGgG.',
  '.gggggggGgggggggggg.',
  'ggggggggwwwggggggGgG',
  'GggEEEEgwwwEEEEggggg',
  'gggEEEEwwwwEEEEgggGG',
  'GggEEEEwwwwEEEEwgggg',
  'gggEEEEwnnwEEEEwggg.',
  '.gccwwwmwwmwwwccwww.',
  '..swwwwwmmwwwwwwws..',
  '...sswwwwwwwwwwss...',
];
const EYES = { open: ['akka', 'kkWk', 'kkkk', 'akka'], big: ['kkkk', 'kWWk', 'kkWk', 'kkkk'], shut: ['gggg', 'gggg', 'kggk', 'gkkg'], happy: ['gggg', 'gkkg', 'kggk', 'gggg'], hurt: ['kggg', 'gkkg', 'gkkg', 'kggg'] };
const EAR = ['..GGG.', '.GGGGG', 'GGGpGo', 'GGppo.', 'GGoo..', '.o....'];   // 前に折れた耳
function make(pose, f, wear) {
  const b = Array.from({ length: HH }, () => Array(W).fill(null));
  const px = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < HH) b[y][x] = c; };
  const ell = (cx, cy, rx, ry, c, only) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && b[y] && (!only || only.includes(b[y][x]))) px(x, y, c); };
  const rect = (x, y, w, h, c) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) px(x + i, y + j, c); };
  const tail = (x, y, pts) => pts.forEach(([dx, dy, r], i) => ell(x + dx, y + dy, r, r, i % 2 ? 'G' : i === pts.length - 1 ? 'l' : 'g'));
  const head = (x, y, eye, mouth) => { HEAD.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === '.') return;
    if (c === 'E') { const m = EYES[eye][j - 6][i < 9 ? i - 3 : i - 11]; c = m === 'g' && j > 8 ? 'w' : m; }
    if (c === 'm') c = 'o';
    px(x + i, y + j, c);
    if (mouth && j === 11 && i > 7 && i < 12) px(x + i, y + j, 'd');
  })); EAR.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') { px(x - 1 + i, y - 1 + j, c); px(x + 20 - i, y - 1 + j, c); } })); };
  const body = (cx, cy, rx, ry) => { ell(cx, cy, rx, ry, 'w'); ell(cx - 5, cy - 4, 6, 5, 'r', 'w'); ell(cx - 1, cy - 5, 3, 4, 'G', 'wr'); ell(cx - 9, cy, 3, 5, 'g', 'wr'); ell(cx - 4, cy - 1, 2, 2, 'R', 'r'); ell(cx - 2, cy + ry - 1, rx - 3, 1.4, 's', 'w'); };
  const leg = (x, y, h, c) => { rect(x, y, 4, h, c || 'w'); rect(x, y + h - 1, 4, 1, c === 's' ? 's' : 'w'); };
  let hx = 24, hy = 14, melt = false;
  if (pose === 'idle') {
    const u = [0, 0, 1, 1][f % 4], sw = [0, 1, 2, 1][f % 4]; hy = 14 + u;
    tail(15, 33, [[0, 0, 3], [-3, -2, 3.4], [-5 - sw * .5, -6, 3.8], [-5 - sw, -10, 3.8], [-3 - sw, -14, 3]]);
    leg(16, 38, 6, 's'); leg(28, 38, 6, 's'); body(24, 33 + u * .5, 10.5, 7.5 - u * .3); leg(18, 38, 6); leg(31, 38, 6); ell(32, 31 + u, 5, 5, 'w');
    head(hx, hy, f >= 8 ? 'shut' : 'open');
  } else if (pose === 'run') {
    const A = [[-3, 2], [0, 0], [3, -2], [0, 0]][f % 4], up = f % 2; hy = 14 - up; hx = 25;
    tail(14, 31 - up, [[0, 0, 3], [-3, -1, 3.4], [-7, -3 + up, 3.8], [-10, -6 + up * 2, 3.4], [-12, -9 + up * 2, 2.6]]);
    leg(16 - A[0], 37, up ? 6 : 7, 's'); leg(30 - A[0], 37, up ? 6 : 7, 's'); body(24, 32 - up, 11, 7.3); leg(18 + A[0], 37, up ? 6 : 7); leg(32 + A[0], 37, up ? 6 : 7); ell(33, 30 - up, 5, 5, 'w');
    head(hx, hy, 'open');
  } else if (pose === 'jump') {
    hy = 12; hx = 26; tail(14, 34, [[0, 0, 3], [-3, 2, 3.4], [-6, 5, 3.6], [-8, 8, 2.8]]);
    leg(13, 38, 5, 's'); leg(34, 34, 4, 's'); body(24, 32, 11, 7); rect(14, 38, 5, 4, 'w'); rect(34, 32, 6, 4, 'w'); ell(33, 29, 5, 5, 'w'); head(hx, hy, 'open');
  } else if (pose === 'float') {                // 毛をふくらませて、ただよう
    const u = f % 2; hy = 13 + u; hx = 23;
    tail(12, 30, [[0, 0, 4], [-4, -3, 4.6], [-6, -8 + u, 5], [-5, -13 + u, 4.4]]);
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = i % 2 ? 1 : 1.17 - u * .05; ell(24 + Math.cos(a) * 12.5 * r, 32 + Math.sin(a) * 8.5 * r, 1.6, 1.6, i > 11 && i < 19 ? 'r' : 'w'); }
    body(24, 32, 13, 9); rect(10, 33 + u, 4, 4, 'w'); rect(37, 32 - u, 4, 4, 'w'); rect(17, 40 - u, 4, 3, 'w'); rect(29, 40 + u, 4, 3, 'w'); head(hx, hy, 'happy');
  } else if (pose === 'puff') {
    hy = 11; hx = 24; tail(12, 32, [[0, 0, 4], [-4, -4, 5], [-5, -10, 5.5], [-4, -16, 5]]);
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = i % 2 ? .95 : 1.22; ell(24 + Math.cos(a) * 12 * r, 31 + Math.sin(a) * 8 * r, 1.4, 1.4, i > 13 && i < 22 ? 'r' : 'w'); }
    body(24, 31, 12, 8); rect(14, 38, 4, 5, 'w'); rect(19, 38, 4, 6, 'w'); rect(30, 38, 4, 6, 'w'); rect(35, 36, 5, 4, 'w'); head(hx, hy, 'big', 1);
  } else if (pose === 'climb') {
    const u = f % 2; hx = 17; hy = 13 + u; tail(19, 40, [[0, 0, 3], [-3, 0, 3.2], [-6, -2, 3.4], [-8, -5, 3]]);
    ell(25, 33, 7.5, 10, 'w'); ell(21, 30, 4, 6, 'r', 'w'); ell(21, 37, 3, 4, 'g', 'wr'); ell(23, 33, 2, 2, 'R', 'r');
    rect(29, 25 + u * 3, 6, 4, 'w'); rect(29, 38 - u * 3, 6, 4, 'w'); head(hx, hy, 'open'); rect(31, 20 - u * 3 + 3, 5, 4, 'w');
  } else if (pose === 'dash') {                 // 耳を寝かせて、びゅーん
    const u = f % 2; hx = 30; hy = 17; tail(9, 31, [[0, 0, 3], [-3, 0, 3], [-6, u, 2.6]]); body(23, 32, 14, 6); ell(35, 31, 5, 4, 'w');
    if (u) { rect(8, 36, 6, 4, 'w'); rect(36, 37, 6, 4, 'w'); } else { rect(15, 38, 5, 4, 'w'); rect(29, 38, 5, 4, 'w'); } head(hx, hy, 'open');
  } else if (pose === 'slam') {                 // おもちのように丸まる
    ell(25, 31, 12, 12, 'w'); ell(20, 25, 9, 6, 'r', 'w'); ell(25, 22, 4, 4, 'G', 'wr'); ell(15, 31, 3, 6, 'g', 'wr'); hx = 17; hy = 26; head(hx, hy, 'hurt'); tail(35, 40, [[0, 0, 2.6], [-4, 2, 2.6], [-9, 2.4, 2.4]]);
  } else if (pose === 'hurt') {
    hy = 14; hx = 23; tail(14, 32, [[0, 0, 3], [-4, 1, 3.4], [-8, 0, 3.4], [-11, -3, 3]]); body(24, 33, 11, 7.5); rect(12, 38, 5, 4, 'w'); rect(20, 40, 4, 4, 'w'); rect(29, 40, 4, 4, 'w'); rect(35, 35, 5, 4, 'w'); head(hx, hy, 'hurt', 1);
  } else if (pose === 'melt') {                 // とろけた猫。高さ9ドットに収める
    melt = true; const u = [0, 1, 2, 1][f % 4]; tail(11, 41, [[0, 0, 2.4], [-3 - u * .5, .5, 2.4], [-6 - u, 0, 2.2]]);
    ell(25, 40.6, 14 + u * .7, 3.9, 'w'); ell(17, 39.6, 7, 3, 'r', 'w'); ell(13, 41, 3, 3, 'g', 'wr'); ell(20, 39, 2, 2, 'G', 'r');
    ell(32, 39.6, 8, 4.4, 'g'); ell(33, 41.6, 5.5, 2.4, 'w'); rect(28, 36, 2, 1, 'G'); rect(32, 35, 2, 2, 'G'); rect(36, 36, 2, 1, 'G');
    for (const ex of [29, 35]) { px(ex, 39, 'k'); px(ex + 1, 38, 'k'); px(ex + 2, 39, 'k'); } px(33, 40, 'n'); px(34, 40, 'n'); rect(10 - u, 43, 31 + u * 2, 1, 's');
    hx = 23; hy = 34;
  } else if (pose === 'sleep') {
    const u = f % 2; ell(24, 36 - u * .5, 14, 8 + u * .5, 'w'); ell(18, 33, 9, 6, 'r', 'w'); ell(22, 31, 3, 4, 'G', 'wr'); ell(13, 37, 3, 5, 'g', 'wr'); hx = 25; hy = 28; head(hx, hy, 'shut'); tail(14, 41, [[0, 0, 3], [4, 1, 3], [8, 1, 3], [12, 1, 2.6]]);
  }
  // 着せかえ
  if (wear === 1) { const x = hx, y = hy; if (melt) { rect(x + 7, y - 1, 8, 3, 'd'); rect(x + 6, y + 1, 10, 1, 'W'); px(x + 5, y, 'W'); } else { ell(x + 9.5, y - 1, 7, 5, 'd'); ell(x + 5, y - 5, 4, 3, 'd'); rect(x + 9, y - 3, 6, 1, 'D'); ell(x + 9.5, y + 2, 8.5, 1.5, 'W'); ell(x + 1, y - 4, 2, 2, 'W'); } }
  if (wear === 2 && !melt) { const x = hx, y = hy + 12; rect(x + 3, y, 14, 3, 'b'); rect(x + 4, y + 2, 12, 1, 'B'); rect(x + 5, y + 3, 4, 5, 'b'); rect(x + 5, y + 6, 4, 1, 'y'); } else if (wear === 2) rect(hx - 1, hy + 4, 3, 5, 'b');
  if (wear === 3) { const x = hx + (melt ? 7 : 8), y = hy - (melt ? 1 : 2); [[0, -2], [-2, 0], [2, 0], [0, 2]].forEach(([i, j]) => ell(x + i, y + j, 1.5, 1.5, 'p')); px(x, y, 'y'); px(x + 5, y + 2, 'q'); px(x + 4, y + 2, 'q'); }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = HH; const c = cv.getContext('2d');
  for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
    let k = b[y][x]; if (!k && [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([i, j]) => b[y + j] && b[y + j][x + i])) k = 'o';
    if (k) { c.fillStyle = PAL[k]; c.fillRect(x, y, 1, 1); }
  }
  if (pose !== 'melt' && pose !== 'climb') { c.fillStyle = '#ffffffcc'; [[-4, 9], [-5, 11], [20, 9], [21, 11]].forEach(([i, j]) => c.fillRect(hx + i, hy + j, 3, 1)); }
  return cv;
}
const memo = {};
window.CAT = { draw(ctx, pose, f, x, y, dir, wear) {
  const cv = memo[pose + f + '/' + wear] ||= make(pose, f, wear); ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (dir < 0) ctx.scale(-1, 1); ctx.drawImage(cv, -FX, -FY); ctx.restore();
} };
})();
