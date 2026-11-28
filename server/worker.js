// Tĩnh Tâm — reminder server (Cloudflare Worker).
// Stores the reminder time you set in the app and sends a Web Push notification to your iPhone each day.
// Needs: a KV namespace bound as REM, and a Cron Trigger "* * * * *". Nothing else to configure:
// the push signing keys (VAPID) are created automatically on first use and kept in KV.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const MAX_SUBS = 10;
const LATE_WINDOW_MIN = 30; // if a cron run is missed, still send up to 30 minutes late

const TEXT = {
  vi: {
    title: 'Tĩnh Tâm',
    body: 'Đến giờ thiền rồi. Ngồi xuống, thở chậm.',
    keep: (n) => `Đến giờ thiền rồi. Thiền hôm nay để giữ chuỗi ${n} ngày.`,
    test: 'Thông báo thử: nhắc nhở đã hoạt động.',
  },
  en: {
    title: 'Tĩnh Tâm',
    body: 'Time to sit. Settle in and breathe slowly.',
    keep: (n) => `Time to sit. Meditate today to keep your ${n}-day streak.`,
    test: 'Test notification: reminders are working.',
  },
};

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    try {
      if (!env.REM) return json({ error: 'missing-kv', message: 'Bind a KV namespace with the variable name REM.' }, 500);
      if (url.pathname === '/' && req.method === 'GET') return json({ app: 'tinh-tam-reminders', ok: true });
      if (url.pathname === '/vapid' && req.method === 'GET') return json({ key: (await vapidKeys(env)).publicKey });
      if (url.pathname === '/sync' && req.method === 'POST') return json(await sync(env, await req.json()));
      if (url.pathname === '/test' && req.method === 'POST') {
        const b = await req.json();
        const subs = await loadSubs(env);
        const s = subs[await idOf(b && b.endpoint)];
        if (!s) return json({ error: 'not-found' }, 404);
        const r = await sendPush(env, s, message(s, 'test'));
        return json({ ok: r.ok, status: r.status }, r.ok ? 200 : 502);
      }
      return json({ error: 'not-found' }, 404);
    } catch (e) {
      return json({ error: 'server', message: String((e && e.message) || e) }, 400);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDue(env, event.scheduledTime || Date.now()));
  },
};

/* ---------- subscriptions ---------- */
async function loadSubs(env) { return (await env.REM.get('subs', 'json')) || {}; }
async function saveSubs(env, subs) { await env.REM.put('subs', JSON.stringify(subs)); }
async function idOf(endpoint) {
  if (typeof endpoint !== 'string') return '';
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc(endpoint)));
  return [...h.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function sync(env, b) {
  const sub = b && b.subscription;
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth)
    throw new Error('bad subscription');
  const subs = await loadSubs(env);
  const id = await idOf(sub.endpoint);
  if (!b.on) { delete subs[id]; await saveSubs(env, subs); return { ok: true, on: false }; }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) throw new Error('bad time');
  try { new Intl.DateTimeFormat('en', { timeZone: b.tz }); } catch (e) { throw new Error('bad timezone'); }
  if (!subs[id] && Object.keys(subs).length >= MAX_SUBS) throw new Error('too many devices');
  const prev = subs[id] || {};
  // changing the time to later today re-arms today's reminder
  const lastSent = prev.time === b.time ? prev.lastSent : undefined;
  subs[id] = {
    sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
    time: b.time, tz: b.tz, lang: b.lang === 'en' ? 'en' : 'vi', skip: b.skip !== false,
    doneDate: typeof b.doneDate === 'string' ? b.doneDate : '', streak: Number(b.streak) || 0,
    app: typeof b.app === 'string' && b.app.startsWith('https://') ? b.app : '',
    lastSent,
  };
  await saveSubs(env, subs);
  return { ok: true, on: true, time: b.time };
}

/* ---------- daily run ---------- */
function localNow(ms, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, mins: +parts.hour * 60 + +parts.minute };
}
function prevDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}
function message(s, kind, date) {
  const L = TEXT[s.lang] || TEXT.vi;
  if (kind === 'test') return { title: L.title, body: L.test, tag: 'tinhtam-test' };
  const keep = s.streak > 0 && date && (s.doneDate === prevDate(date));
  return { title: L.title, body: keep ? L.keep(s.streak) : L.body, tag: 'tinhtam-remind' };
}
async function runDue(env, now) {
  const subs = await loadSubs(env);
  let changed = false;
  for (const [id, s] of Object.entries(subs)) {
    const { date, mins } = localNow(now, s.tz);
    const [h, m] = s.time.split(':').map(Number);
    const late = mins - (h * 60 + m);
    if (s.lastSent === date || late < 0 || late > LATE_WINDOW_MIN) continue;
    if (s.skip && s.doneDate === date) { s.lastSent = date; changed = true; continue; }
    const r = await sendPush(env, s, message(s, 'daily', date));
    if (r.status === 404 || r.status === 410) delete subs[id]; // the phone dropped this subscription
    else if (r.ok) s.lastSent = date;
    changed = true;
  }
  if (changed) await saveSubs(env, subs);
}

/* ---------- Web Push (VAPID + aes128gcm, RFC 8291/8292) ---------- */
async function vapidKeys(env) {
  const saved = await env.REM.get('vapid', 'json');
  if (saved) return saved;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const keys = {
    publicKey: b64e(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))),
    privateJwk: await crypto.subtle.exportKey('jwk', kp.privateKey),
  };
  await env.REM.put('vapid', JSON.stringify(keys));
  return keys;
}
async function sendPush(env, s, msg) {
  const keys = await vapidKeys(env);
  const endpoint = s.sub.endpoint;
  const jwt = await signJWT(keys.privateJwk, {
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: s.app || 'mailto:reminders@tinh-tam.app',
  });
  const body = await encrypt(JSON.stringify(msg), s.sub.keys.p256dh, s.sub.keys.auth);
  return fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '7200',
      Urgency: 'high',
    },
    body,
  });
}
async function signJWT(jwk, claims) {
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const unsigned = b64e(enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64e(enc(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc(unsigned)));
  return unsigned + '.' + b64e(sig);
}
async function encrypt(text, p256dh, authSecret) {
  const uaPub = b64d(p256dh), auth = b64d(authSecret);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, cat(enc('WebPush: info\0'), uaPub, asPub, [1]));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc('Content-Encoding: aes128gcm\0'), [1]))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc('Content-Encoding: nonce\0'), [1]))).slice(0, 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(enc(text), [2])));
  const header = new Uint8Array(16 + 4 + 1 + asPub.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPub.length;
  header.set(asPub, 21);
  return cat(header, ct);
}
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
function enc(s) { return new TextEncoder().encode(s); }
function cat(...parts) {
  const arrs = parts.map((p) => (p instanceof Uint8Array ? p : new Uint8Array(p)));
  const out = new Uint8Array(arrs.reduce((a, p) => a + p.length, 0));
  let o = 0; for (const p of arrs) { out.set(p, o); o += p.length; }
  return out;
}
function b64e(bytes) {
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64d(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
