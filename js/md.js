/* =========================================================
   MD · MARKETPLACES, página própria (/md/): link da agência e de cada influencer.
   A tela é o mesmo CRM da aba #md do painel (js/md-crm.js); aqui só ficam a entrada
   pelo link (?k=<código>, guardado em localStorage "md-k"), o manifesto do app instalado
   e a parte "Avisos no celular" (Web Push pela função md-marketplaces, service worker /md/sw.js).
   A Mari logada no painel, abrindo /md/ sem ?k=, entra como dona.
   ========================================================= */
(function () {
  const FUNCAO = window.BANCO_URL + "/functions/v1/md-marketplaces";
  const raiz = document.getElementById("raiz");
  const st = { token: null, jwt: null };
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__mdInstalar = e; });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function api(acao, corpo = {}) {
    const h = { "Content-Type": "application/json", apikey: window.BANCO_CHAVE };
    if (st.token) h["x-md-token"] = st.token;
    else if (st.jwt) { const { data } = await window.banco.auth.getSession(); st.jwt = data?.session?.access_token || st.jwt; h.Authorization = "Bearer " + st.jwt; }
    const r = await fetch(FUNCAO, { method: "POST", headers: h, body: JSON.stringify({ acao, ...corpo }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) { const e = new Error(j.error || "Não deu certo agora. Tente de novo."); e.status = r.status; throw e; }
    return j;
  }

  // Sem link guardado (ex.: app da Tela de Início do iPhone, que não enxerga o que o Safari guardou):
  // dá para colar o link ou o código que a assessoria mandou.
  function telaEntrar(msg) {
    document.body.className = "mda-body";
    raiz.innerHTML = `<div class="mda"><div class="mda-entrar">
      <img src="icones/icone-192.png" alt="">
      <h1>MD · <em>Marketplaces</em></h1>
      <p>${esc(msg || "Cole aqui o link que a assessoria mandou para você. Ele fica guardado neste celular.")}</p>
      <input class="mda-in" data-link placeholder="Cole o link ou o código" autocomplete="off" autocapitalize="off">
      <button class="mda-btn escuro largo" data-entrar>Entrar</button>
      <a href="../login/" style="color:var(--s);font-size:13px;text-align:center;margin-top:10px">Sou a Mari: entrar com a senha</a></div></div>`;
    const campo = raiz.querySelector("[data-link]");
    const ir = () => {
      const v = campo.value.trim(); if (!v) return campo.focus();
      let k = v; try { k = new URL(v).searchParams.get("k") || v; } catch (e) { /* era só o código */ }
      k = k.replace(/[^a-zA-Z0-9]/g, "");
      if (k.length < 12) { campo.value = ""; campo.placeholder = "Esse link não parece certo. Cole de novo."; return; }
      location.href = location.pathname + "?k=" + k;
    };
    raiz.querySelector("[data-entrar]").onclick = ir;
    campo.addEventListener("keydown", (e) => { if (e.key === "Enter") ir(); });
  }

  function montarManifesto() {
    const m = {
      name: "MD · Marketplaces", short_name: "MD", id: "/md/" + (st.token ? "?k=" + st.token.slice(0, 8) : ""),
      start_url: location.origin + "/md/" + (st.token ? "?k=" + st.token : ""), scope: location.origin + "/md/",
      display: "standalone", background_color: "#fbf5e6", theme_color: "#3a271c",
      icons: [{ src: location.origin + "/md/icones/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" }, { src: location.origin + "/md/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }],
    };
    const l = document.createElement("link"); l.rel = "manifest";
    l.href = "data:application/manifest+json," + encodeURIComponent(JSON.stringify(m));
    document.head.appendChild(l);
  }

  // ---------- Avisos no celular ----------
  function b64(s) { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); }
  const AVISOS = {
    suporta: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    permissao: () => ("Notification" in window ? Notification.permission : "nao"),
    async ativar() {
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Os avisos não foram permitidos.");
      const reg = await navigator.serviceWorker.register("/md/sw.js", { scope: "/md/" });
      await navigator.serviceWorker.ready;
      const { chave } = await api("push_chave");
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(chave) });
      await api("push_inscrever", { inscricao: sub.toJSON(), aparelho: navigator.userAgent.slice(0, 120) });
    },
    async testar() {
      const reg = await navigator.serviceWorker.getRegistration("/md/");
      const sub = reg && (await reg.pushManager.getSubscription());
      if (!sub) throw new Error("Ative os avisos primeiro.");
      await api("push_teste", { endpoint: sub.endpoint });
    },
  };
  function desenharAvisos(el, { toast }) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    const suporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    const perm = "Notification" in window ? Notification.permission : "";
    el.innerHTML = `<p class="mdc-nota">Você recebe as campanhas com antecedência (com uma ideia de conteúdo), o que tem no cronograma hoje e amanhã e, para a assessoria, cada check das influencers e o resumo do que ficou sem check.</p>
      <div class="mdc-duas">
        <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Ativar neste <em>aparelho</em></h3></div>
          <p data-estado style="margin:0 0 12px;font-size:13px">${perm === "granted" ? "As notificações estão permitidas neste aparelho." : perm === "denied" ? "As notificações foram bloqueadas. Libere nas configurações do navegador e volte aqui." : "Ainda não ativado neste aparelho."}</p>
          ${ios && !instalado ? `<p class="mdc-nota" style="background:var(--mdc-grifo);border-radius:12px;padding:10px 12px;color:var(--mdc-tinta)">No iPhone, primeiro adicione à Tela de Início (passo a passo ao lado) e abra por lá. Depois toque em Ativar.</p>` : ""}
          ${suporta ? `<div class="mdc-ev-btns"><button class="mdc-btn escuro" data-ativar>Ativar notificações</button><button class="mdc-btn" data-testar>Mandar um teste</button></div>` : `<p class="mdc-nota">Este navegador não recebe notificações. No iPhone use o Safari e adicione à Tela de Início; no Android, o Chrome.</p>`}
        </section>
        <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Instalar como <em>app</em></h3></div>
          <small class="mdc-rot">iPhone (Safari)</small>
          <ol class="mdc-passos"><li>Abra este link no Safari.</li><li>Toque em Compartilhar (quadrado com a seta).</li><li>Toque em "Adicionar à Tela de Início".</li><li>Abra pelo ícone novo e ative as notificações aqui.</li></ol>
          <small class="mdc-rot" style="margin-top:12px">Android (Chrome)</small>
          <ol class="mdc-passos"><li>Toque nos três pontinhos.</li><li>Toque em "Instalar app" ou "Adicionar à tela inicial".</li><li>Abra pelo ícone e ative as notificações.</li></ol>
        </section>
      </div>`;
    el.querySelector("[data-ativar]")?.addEventListener("click", async () => {
      try {
        if ((await Notification.requestPermission()) !== "granted") return toast("As notificações não foram permitidas.");
        const reg = await navigator.serviceWorker.register("/md/sw.js", { scope: "/md/" });
        await navigator.serviceWorker.ready;
        const { chave } = await api("push_chave");
        let sub = await reg.pushManager.getSubscription();
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(chave) });
        await api("push_inscrever", { inscricao: sub.toJSON(), aparelho: navigator.userAgent.slice(0, 120) });
        toast("Pronto! Os avisos vão chegar neste aparelho.");
        el.querySelector("[data-estado]").textContent = "Ativado neste aparelho.";
      } catch (e) { toast("Não deu para ativar: " + (e.message || e)); }
    });
    el.querySelector("[data-testar]")?.addEventListener("click", async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration("/md/");
        const sub = reg && (await reg.pushManager.getSubscription());
        if (!sub) return toast("Toque em Ativar notificações primeiro.");
        await api("push_teste", { endpoint: sub.endpoint }); toast("Teste enviado.");
      } catch (e) { toast(e.message); }
    });
  }

  async function iniciar() {
    const url = new URL(location.href);
    const k = url.searchParams.get("k");
    if (k) { try { localStorage.setItem("md-k", k); } catch (e) { /* */ } st.token = k; }
    if (!st.token && window.banco) { const { data } = await window.banco.auth.getSession(); if (data?.session) st.jwt = data.session.access_token; }
    if (!st.token && !st.jwt) { try { st.token = localStorage.getItem("md-k"); } catch (e) { /* */ } }
    if (!st.token && !st.jwt) return telaEntrar();
    if (st.token && !k) { url.searchParams.set("k", st.token); history.replaceState(null, "", url.pathname + url.search + location.hash); }
    montarManifesto();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/md/sw.js", { scope: "/md/" }).catch(() => null);

    let papel = null; try { papel = localStorage.getItem("md-papel-" + (st.token || "dona")); } catch (e) { /* */ }
    if (st.token && papel !== "agencia" && papel !== "dona" && window.MDApp) {
      document.body.className = "mda-body";
      const app = window.MDApp.montar(raiz, {
        api, chave: st.token.slice(0, 12), avisos: AVISOS,
        naoInfluencer: (d) => { try { localStorage.setItem("md-papel-" + st.token, d.eu?.papel || "agencia"); } catch (e) { /* */ } location.reload(); },
        sair: (msg) => { try { localStorage.removeItem("md-k"); } catch (e) { /* */ } st.token = null; document.body.className = "mdc-app"; history.replaceState(null, "", location.pathname); telaEntrar(msg); },
      });
      app.pronto.then(() => { try { if (app.estado.eu) localStorage.setItem("md-papel-" + st.token, "influencer"); } catch (e) { /* */ } });
      return;
    }
    raiz.innerHTML = `<header class="mdc-app-topo"><b>MD · <span>Marketplaces</span></b><small data-quem></small></header><main class="mdc-app-corpo" data-crm></main>`;
    const hash = location.hash.replace("#", "");
    if (hash === "datas") localStorage.setItem("mdc-parte", "campanhas");
    if (hash === "cronograma") localStorage.setItem("mdc-parte", "pipeline");
    const crm = window.MDCRM.montar(raiz.querySelector("[data-crm]"), { api, extras: [{ id: "avisos", nome: "Avisos no celular", desenhar: desenharAvisos }] });
    try { await crm.pronto; }
    catch (e) {
      if (e.status === 401) { try { localStorage.removeItem("md-k"); } catch (x) { /* */ } st.token = null; return telaEntrar(e.message); }
      raiz.querySelector("[data-crm]").innerHTML = `<div class="mdc mdc-entrar"><div class="mdc-bloco"><h3>Ops</h3><p>${esc(e.message)}</p><button class="mdc-btn escuro" onclick="location.reload()">Tentar de novo</button></div></div>`;
      return;
    }
    const eu = crm.estado.eu;
    try { localStorage.setItem("md-papel-" + (st.token || "dona"), eu.papel); } catch (e) { /* */ }
    if (eu.papel === "influencer" && st.token && window.MDApp) { try { localStorage.setItem("md-papel-" + st.token, "influencer"); } catch (e) { /* */ } return location.reload(); }
    raiz.querySelector("[data-quem]").innerHTML = `${esc(eu.papel === "dona" ? "Mari" : eu.nome)}<br>${eu.papel === "influencer" ? "Influencer" : "Assessoria"}`;
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") crm.recarregar().catch(() => null); });
  }
  iniciar();
})();
