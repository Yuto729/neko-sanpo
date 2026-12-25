// クリアタイムのランキング。Claude のアーティファクトとして開いたときだけ、みんなの記録を読み書きする。
// 記録は1人につき1件（scores/<その人のID>）で、ステージごとの最短タイムとゲーム内の名前だけを持つ。
(function () {
const NAME = 10, STAGES = 11, KEY = 'u';   // KEY はコースの版。コースを作りかえたら変える（t = 最初の版。前の版の記録は残し、表示だけしない）
const B = { state: 'off', err: '', rows: [], me: null };   // state: off / load / slow / on / dead
let db = null, known = false, busy = false, again = false, local = () => ({});
const good = t => Number.isInteger(t) && t > 0 && t < 1e8;
const clean = s => [...String(s ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, NAME).join('');
const read = d => { const v = d.data() || {}; return { id: d.id, name: clean(v.name) || 'ななし', raw: v, t: Array.from({ length: STAGES }, (_, i) => good(v[KEY + i]) ? v[KEY + i] : 0) }; };

B.clean = clean;
B.list = i => B.rows.filter(r => r.t[i]).sort((a, b) => a.t[i] - b.t[i] || (a.id < b.id ? -1 : 1));
B.rank = i => B.list(i).findIndex(r => r.id === B.me) + 1;
// 手元の最短タイムと名前を、載っている記録と見くらべ、違うときだけ書く
B.sync = async () => {
  if (!db || !B.me || !known || B.state === 'dead') return; if (busy) { again = true; return; }
  const { name, times } = local(); if (!name) return;
  const old = B.rows.find(r => r.id === B.me), doc = { ...old?.raw, name: clean(name) }; let diff = !old || old.raw.name !== doc.name;
  for (let i = 0; i < STAGES; i++) { const a = old?.t[i] || 0, b = good(times[i]) ? times[i] : 0, t = a && b ? Math.min(a, b) : a || b; if (t) doc[KEY + i] = t; if (t !== a) diff = true; }
  if (!diff) return; busy = true;
  try { await db.doc('scores/' + B.me).set(doc); B.err = ''; }
  catch (e) { B.err = e?.code === 'invalid_argument' ? 'readonly' : 'fail'; }
  busy = false; if (again) { again = false; B.sync(); }
};
// 自分の記録をランキングから消す
B.leave = async () => { if (!db || !B.me) return; try { await db.doc('scores/' + B.me).delete(); B.err = ''; } catch (e) { B.err = 'fail'; } };
B.connect = async get => {
  local = get; if (!window.claude?.use) return; B.state = 'load';
  try {
    const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!d) { B.state = 'off'; return; }
    B.me = await u?.id() || null; db = d; if (!B.me) B.err = 'readonly';
    const slow = setTimeout(() => { if (B.state === 'load') B.state = 'slow'; }, 10000);
    db.collection('scores').limit(1000).onSnapshot(s => {
      B.rows = s.docs.map(read); if (s.metadata.fromCache) return;
      clearTimeout(slow); B.state = 'on'; if (!known) { known = true; B.sync(); }
    }, () => { clearTimeout(slow); B.state = 'dead'; });
  } catch (e) { B.state = 'dead'; }
};
window.BOARD = B;
})();
