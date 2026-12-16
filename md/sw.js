// Service worker do app MD · Marketplaces: só recebe as notificações (Web Push da função
// md-marketplaces) e abre o app quando a pessoa toca no aviso. Não guarda nada em cache.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { titulo: "MD · Marketplaces", texto: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "MD · Marketplaces", {
    body: d.texto || "",
    icon: "/admin/icones/icone-192.png",
    badge: "/admin/icones/icone-192.png",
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
