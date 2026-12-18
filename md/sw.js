// Service worker do app MD · Marketplaces: recebe as notificações (Web Push da função
// md-marketplaces), abre o app quando a pessoa toca no aviso e guarda a "casca" do app
// (página, CSS, JS, fontes, ícones) para abrir mesmo sem internet. Sempre tenta a rede
// primeiro, então versão nova chega na hora; o cache só é usado quando a rede falha.
// Os dados (função md-marketplaces, POST) nunca passam pelo cache: o app guarda o último
// retorno no próprio aparelho (localStorage).
const CACHE = "md-app-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  const meu = u.origin === self.location.origin && (u.pathname.startsWith("/md/") || /^\/(css|js)\/(md|md-app|md-crm|md-roteiro|banco|dialogos)\.(css|js)$/.test(u.pathname));
  const fonte = u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com" || (u.hostname === "cdn.jsdelivr.net" && u.pathname.includes("supabase-js"));
  if (!meu && !fonte) return;
  const chave = r.mode === "navigate" ? new Request(self.location.origin + "/md/") : r;
  e.respondWith((async () => {
    try {
      const resp = await fetch(r);
      if (resp && (resp.ok || resp.type === "opaque")) { const c = await caches.open(CACHE); c.put(chave, resp.clone()).catch(() => null); }
      return resp;
    } catch (err) {
      const c = await caches.open(CACHE);
      const hit = await c.match(chave, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { titulo: "MD · Marketplaces", texto: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "MD · Marketplaces", {
    body: d.texto || "",
    icon: "/md/icones/icone-192.png",
    badge: "/md/icones/icone-192.png",
    tag: d.tag || undefined,
    data: { url: d.url || "/md/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const alvo = new URL((e.notification.data && e.notification.data.url) || "/md/", self.location.origin);
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((abertas) => {
    for (const c of abertas) {
      if (c.url.includes("/md/")) {
        c.focus();
        const u = new URL(c.url); u.hash = alvo.hash; // mantém o ?k= de quem abriu
        return c.navigate ? c.navigate(u.href) : null;
      }
    }
    return self.clients.openWindow(alvo.href);
  }));
});
