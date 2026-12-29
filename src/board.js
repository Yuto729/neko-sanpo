// クリアタイムのランキング。サイトとして開いたときだけ、みんなの記録を /api/scores（worker/index.js）で読み書きする。
// ファイルから開いたときは通信しない。送るのは、ステージごとの最短タイムと、自分で決めたゲーム内の名前だけ。
(function () {
const NAME = 10, STAGES = 11, KEY = 'u', TOKEN = 'neko-sanpo-id';   // KEY はコースの版。コースを作りかえたら変える（t = 最初の版。前の版の記録は残し、表示だけしない）
const B = { state: 'off', err: '', rows: [], me: null };   // state: off / load / slow / on / dead
let known = false, busy = false, again = false, asked = 0, local = () => ({});
const good = t => Number.isInteger(t) && t > 0 && t < 1e8;
const clean = s => [...String(s ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, NAME).join('');
const read = d => { const v = d.t || {}; return { id: d.id, name: clean(d.name) || 'ななし', t: Array.from({ length: STAGES }, (_, i) => good(v[KEY + i]) ? v[KEY + i] : 0) }; };
// 本人の印。はじめて記録を載せるときに乱数で作り、このブラウザにだけ保存する
const token = make => { try { let t = localStorage.getItem(TOKEN); if (!t && make) { t = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(TOKEN, t); } return t; } catch (e) { return null; } };
const api = async (method, path, body) => {
  const t = token(), r = await fetch('api/' + path, { method, cache: 'no-store', headers: { ...(t && { authorization: 'Bearer ' + t }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json();
};

B.clean = clean;
B.list = i => B.rows.filter(r => r.t[i]).sort((a, b) => a.t[i] - b.t[i] || (a.id < b.id ? -1 : 1));
B.rank = i => B.list(i).findIndex(r => r.id === B.me) + 1;
// 手元の最短タイムと名前を、載っている記録と見くらべ、違うときだけ書く
B.sync = async () => {
  if (!known) return; if (busy) { again = true; return; }
  const { name, times } = local(); if (!name) return;
  const old = B.me && B.rows.find(r => r.id === B.me), t = {}; let diff = !old || old.name !== clean(name);
  for (let i = 0; i < STAGES; i++) if (good(times[i])) { t[KEY + i] = times[i]; if (!old?.t[i] || times[i] < old.t[i]) diff = true; }
  if (!diff) return; if (!token(true)) { B.err = 'readonly'; return; } busy = true;
  try { const r = await api('PUT', 'scores/me', { name: clean(name), t }); B.me = r.me; B.rows = [...B.rows.filter(x => x.id !== r.me), read(r.row)]; B.err = ''; }
  catch (e) { B.err = 'fail'; }
  busy = false; if (again) { again = false; B.sync(); }
};
// 自分の記録をランキングから消す
B.leave = async () => { if (!known || !token()) return; try { const r = await api('DELETE', 'scores/me'); B.rows = B.rows.filter(x => x.id !== r.me); B.err = ''; } catch (e) { B.err = 'fail'; } };
// みんなの記録を読み直す。ランキングを開くたびに呼ばれるので、10秒以内なら何もしない
B.refresh = async () => {
  if (B.state === 'off' || busy || Date.now() - asked < 10000) return; asked = Date.now();
  if (!known) B.state = 'load'; const slow = setTimeout(() => { if (B.state === 'load') B.state = 'slow'; }, 10000);
  try { const r = await api('GET', 'scores'); if (!busy) { B.rows = r.rows.map(read); B.me = r.me; } B.state = 'on'; known = true; B.sync(); }
  catch (e) { if (!known) B.state = e.status === 404 ? 'off' : 'dead'; }   // 404 は、API の無いところに置いたとき
  clearTimeout(slow);
};
B.connect = get => { local = get; if (!/^https?:$/.test(location.protocol)) return; B.state = 'load'; B.refresh(); };
window.BOARD = B;
})();
