"""Build the installable PWA folder (dist/) from app.html."""
import json, math, pathlib, random
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).parent
DIST = ROOT.parent
DIST.mkdir(exist_ok=True)
body = (ROOT / "app.html").read_text(encoding="utf-8")

head = """<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Tĩnh Tâm">
<meta name="theme-color" content="#e8ede9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1715" media="(prefers-color-scheme: dark)">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-192.png">
<link rel="manifest" href="manifest.webmanifest">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:0}body{margin:0}[hidden]{display:none!important}img{max-width:100%}</style>
<script>window.__PWA__=true;</script>
</head>
<body>
"""
(DIST / "index.html").write_text(head + body + "\n</body>\n</html>\n", encoding="utf-8")

manifest = {
    "name": "Tĩnh Tâm", "short_name": "Tĩnh Tâm", "start_url": "./", "scope": "./",
    "display": "standalone", "background_color": "#0e1715", "theme_color": "#0e1715",
    "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
              {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"}],
}
(DIST / "manifest.webmanifest").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")

import re
font_css = re.search(r'href="(https://fonts\.googleapis\.com/css2[^"]+)"', body).group(1).replace("&amp;", "&")
sw = """const CACHE = 'tinhtam-v4';
const FONT_CSS = %s;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
async function cacheFonts(c) {
  try {
    const res = await fetch(FONT_CSS, { mode: 'cors' }); if (!res.ok) return;
    await c.put(FONT_CSS, res.clone());
    const css = await res.text();
    const urls = [...css.matchAll(/url\\((https:[^)]+)\\)/g)].map((m) => m[1]);
    await Promise.all(urls.map((u) => fetch(u, { mode: 'cors' }).then((r) => r.ok && c.put(u, r)).catch(() => {})));
  } catch (e) {}
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => { await c.addAll(CORE); await cacheFonts(c); }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) {}
  e.waitUntil(self.registration.showNotification(d.title || 'Tĩnh Tâm', {
    body: d.body || 'Đến giờ thiền rồi.', tag: d.tag || 'tinhtam-remind', icon: 'icon-192.png', badge: 'icon-192.png', data: { url: './' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Cache first, refresh in the background: the app opens instantly and works with no network at all.
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(key, { ignoreSearch: req.mode === 'navigate' });
    const net = fetch(req).then((r) => { if (r && (r.ok || r.type === 'opaque') && (url.origin === location.origin || url.host.includes('fonts.g'))) c.put(key, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net; return r || (req.mode === 'navigate' ? c.match('./index.html') : Response.error());
  }));
});
""" % json.dumps(font_css)
(DIST / "sw.js").write_text(sw, encoding="utf-8")

# ---- icon: night sky, moon, mountains, a bamboo stalk ----
def icon(size):
    S = 1024
    im = Image.new("RGB", (S, S))
    d = ImageDraw.Draw(im)
    for y in range(S):  # sky gradient
        t = y / S
        c = tuple(int(a + (b - a) * t) for a, b in zip((14, 30, 27), (38, 62, 53)))
        d.line([(0, y), (S, y)], fill=c)
    glow = Image.new("L", (S, S), 0)
    ImageDraw.Draw(glow).ellipse((560, 150, 860, 450), fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    im.paste((233, 230, 214), mask=glow)
    d = ImageDraw.Draw(im)
    d.ellipse((620, 210, 800, 390), fill=(236, 233, 216))
    rnd = random.Random(3)
    for base, amp, col in [(600, 120, (54, 84, 72)), (700, 100, (34, 56, 48)), (800, 80, (20, 36, 31))]:
        pts = [(0, S)]
        ph = rnd.random() * 6
        for x in range(0, S + 16, 16):
            y = base - amp * (0.6 * math.sin(x / 170 + ph) + 0.4 * math.sin(x / 63 + ph * 2)) - rnd.random() * 10
            pts.append((x, y))
        pts.append((S, S))
        d.polygon(pts, fill=col)
    # bamboo stalk
    bc = (120, 168, 138)
    x = 250
    for y0 in range(1024, 80, -150):
        d.line([(x, y0), (x + 6, y0 - 146)], fill=bc, width=34)
        d.line([(x - 22, y0 - 148), (x + 30, y0 - 148)], fill=bc, width=12)
    for (yy, ang, ln) in [(330, -0.5, 230), (330, -0.95, 200), (480, 0.35, 220), (480, 0.8, 190), (630, -0.6, 200)]:
        ox, oy = x + 3, yy
        ex, ey = ox + ln * math.cos(ang), oy + ln * math.sin(ang)
        nx, ny = -(ey - oy) / ln * 22, (ex - ox) / ln * 22
        mx, my = (ox + ex) / 2, (oy + ey) / 2
        d.polygon([(ox, oy), (mx + nx, my + ny), (ex, ey), (mx - nx * 0.3, my - ny * 0.3)], fill=bc)
    return im.resize((size, size), Image.LANCZOS)

for s in (180, 192, 512):
    icon(s).save(DIST / f"icon-{s}.png")
import shutil
shutil.rmtree(DIST / "ics", ignore_errors=True)
print("built", sorted(p.name for p in DIST.iterdir()))
