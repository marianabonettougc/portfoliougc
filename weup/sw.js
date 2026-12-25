// WeUp: abre sem internet. Arquivos do app: rede primeiro (até 4 s), senão o guardado. Dados e fotos nunca passam por aqui.
const CACHE = "weup-1", BASE = ["./", "entrada.js", "supabase.js", "../js/banco.js", "app.enc", "manifest.webmanifest", "icone-192.png"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: "no-cache" }))))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("weup-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET") return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.open(CACHE).then(async (c) => { const g = await c.match(e.request); if (g) return g; const r = await fetch(e.request); if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; })); return;
  }
  if (u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), chave = e.request.mode === "navigate" ? new URL("./", self.registration.scope).href : u.origin + u.pathname, g = await c.match(chave);
    const rede = fetch(e.request.mode === "navigate" ? e.request.url : e.request, { cache: "no-cache" }).then((r) => { if (r.ok) c.put(chave, r.clone()); return r; });
    if (!g) return rede; rede.catch(() => { });
    try { const r = await Promise.race([rede, new Promise((_, x) => setTimeout(x, 4000))]); return r.ok ? r : g; } catch (x) { return g; }
  })());
});
self.addEventListener("push", (e) => { let d = {}; try { d = e.data.json(); } catch (x) { } e.waitUntil(self.registration.showNotification(d.titulo || "WeUp", { body: d.texto || "", icon: "icone-192.png", tag: d.tag || "weup" })); });
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: "window" }).then((w) => w.length ? w[0].focus() : self.clients.openWindow("./"))); });
