/* P2Pチャット Service Worker
   方針: 自分のファイルは「ネットワーク優先(4秒で諦めてキャッシュ)」。更新はすぐ反映され、圏外でも画面は開く。
   cdnjsのライブラリはバージョン固定URLなので「キャッシュ優先」。 */
const V = "p2pchat-sw-1";
const SHELL = ["./p2p-chat-qr.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];
const LIBS = [
  "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jsQR/1.4.0/jsQR.min.js"
];
const MAIN = new URL("p2p-chat-qr.html", self.registration.scope).href;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.all([
      ...SHELL.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})),
      ...LIBS.map(u => fetch(u, { mode: "no-cors" }).then(r => c.put(u, r)).catch(() => {}))
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("p2pchat-") && k !== V) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function netFirst(r) {
  const c = await caches.open(V), u = new URL(r.url);
  u.search = ""; u.hash = "";
  const key = u.href;
  const net = fetch(key, { cache: "no-cache" }).then(res => { if (res.ok) c.put(key, res.clone()); return res; });
  net.catch(() => {});
  try {
    const res = await Promise.race([net, new Promise(ok => setTimeout(() => ok(null), 4000))]);
    if (res) return res;
  } catch (_) {}
  return (await c.match(key)) || (r.mode === "navigate" && await c.match(MAIN)) || net;
}

async function cacheFirst(r) {
  const c = await caches.open(V);
  const hit = await c.match(r.url);
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok || res.type === "opaque") c.put(r.url, res.clone());
  return res;
}

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin === self.location.origin) e.respondWith(netFirst(r));
  else if (LIBS.includes(u.href)) e.respondWith(cacheFirst(r));
});
