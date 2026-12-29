// ランキングの API。画面のファイルは Cloudflare が直接返し、ここには /api/ だけが届く。
//   GET    /api/scores      みんなの記録。{ me, rows: [{ id, name, t }] }
//   PUT    /api/scores/me   自分の記録 { name, t } を載せる。t はコースごとに速いほうを残す
//   DELETE /api/scores/me   自分の記録を消す
// 本人の印は、ブラウザが作った乱数（Authorization: Bearer）。公開する id はそのハッシュなので、id を見ても他人の記録は書けない。
const NAME = 10, ROWS = 1000, PLAYERS = 5000, BODY = 4096, FASTEST = 300;   // FASTEST は 1/60 秒単位（5秒）。これより速いクリアは無い
const good = t => Number.isInteger(t) && t >= FASTEST && t < 1e8;
const clean = s => [...String(s ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, NAME).join('');
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const times = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^[a-z](\d|10)$/.test(k) && good(v)));

async function idOf(req) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization') || ''); if (!m) return null;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('neko-sanpo:' + m[1])));
  return [...h.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function api(req, env) {
  const { pathname } = new URL(req.url), ip = req.headers.get('cf-connecting-ip') || 'local';
  if (pathname === '/api/scores' && req.method === 'GET') {
    if (!(await env.READS.limit({ key: ip })).success) return json({ error: 'too many requests' }, 429);
    const { results } = await env.DB.prepare('SELECT id, name, times FROM players ORDER BY updated_at DESC LIMIT ?').bind(ROWS).all();
    return json({ me: await idOf(req), rows: results.map(r => ({ id: r.id, name: r.name, t: JSON.parse(r.times) })) });
  }
  if (pathname !== '/api/scores/me') return json({ error: 'not found' }, 404);
  if (req.method !== 'PUT' && req.method !== 'DELETE') return json({ error: 'method not allowed' }, 405);
  if (!(await env.WRITES.limit({ key: ip })).success) return json({ error: 'too many requests' }, 429);
  const id = await idOf(req); if (!id) return json({ error: 'unauthorized' }, 401);
  if (req.method === 'DELETE') { await env.DB.prepare('DELETE FROM players WHERE id = ?').bind(id).run(); return json({ me: id }); }

  if (Number(req.headers.get('content-length')) > BODY) return json({ error: 'too large' }, 413);
  const text = await req.text(); if (text.length > BODY) return json({ error: 'too large' }, 413);
  let body; try { body = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
  const name = clean(body?.name); if (!name) return json({ error: 'name required' }, 400);
  const old = await env.DB.prepare('SELECT times FROM players WHERE id = ?').bind(id).first();
  if (!old && (await env.DB.prepare('SELECT COUNT(*) AS n FROM players').first()).n >= PLAYERS) return json({ error: 'full' }, 507);
  const t = old ? JSON.parse(old.times) : {};
  for (const [k, v] of Object.entries(times(body.t))) t[k] = t[k] ? Math.min(t[k], v) : v;
  await env.DB.prepare('INSERT INTO players (id, name, times, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO UPDATE SET name = ?2, times = ?3, updated_at = ?4').bind(id, name, JSON.stringify(t), Date.now()).run();
  return json({ me: id, row: { id, name, t } });
}

export default {
  async fetch(req, env) {
    try { return await api(req, env); } catch (e) { console.error(e); return json({ error: 'server error' }, 500); }
  },
};
