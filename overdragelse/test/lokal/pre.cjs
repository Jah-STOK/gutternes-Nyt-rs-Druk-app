// Local test runs only: the browser's database traffic goes to the local copy. Fails closed: no browser is handed out unless the local copy answers.
const { chromium } = require('playwright');
const HOST = 'mnjwiwrlihgxokxszfyz.supabase.co', PORT = +(process.env.RIG_PORT || 8443);
const launch = chromium.launch.bind(chromium);
chromium.launch = async (o = {}) => {
  const b = await launch({ ...o, proxy: { server: 'http://127.0.0.1:1', bypass: `${HOST},localhost,127.0.0.1` }, args: [...(o.args || []), '--ignore-certificate-errors', `--host-resolver-rules=MAP ${HOST} 127.0.0.1:${PORT}, MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1`] });
  const c = await b.newContext({ ignoreHTTPSErrors: true }), p = await c.newPage();
  const r = await p.goto(`https://${HOST}/rest/v1/rooms?limit=1`).catch((e) => ({ err: e.message.slice(0, 200) }));
  const a = r.serverAddr ? await r.serverAddr() : null;
  if (!a || a.ipAddress !== '127.0.0.1' || a.port !== PORT || r.headers()['cf-ray']) { await b.close(); throw new Error('STOP: not the local copy: ' + JSON.stringify(a || r.err)); }
  await c.close(); return b;
};
// Requests a script sends itself (not through the browser) go to the local copy too; any other address is refused.
const https = require('https'), real = globalThis.fetch;
globalThis.fetch = (url, o = {}) => { const u = new URL(url);
  if (['localhost', '127.0.0.1'].includes(u.hostname)) return real(url, o);
  if (u.hostname !== HOST) throw new Error('STOP: ' + u.hostname);
  return new Promise((ok, no) => { const q = https.request({ host: '127.0.0.1', port: PORT, path: u.pathname + u.search, method: o.method || 'GET', headers: { ...o.headers, host: HOST }, rejectUnauthorized: false }, (r) => {
    const d = []; r.on('data', (x) => d.push(x)); r.on('end', () => ok(new Response([204, 304].includes(r.statusCode) ? null : Buffer.concat(d), { status: r.statusCode, headers: { 'content-type': r.headers['content-type'] || '' } }))); });
    q.on('error', no); q.end(o.body); }); };
