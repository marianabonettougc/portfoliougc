/* =========================================================
   MD · MARKETPLACES (/md/)
   Cronograma de divulgação das influencers (Mari Mazzeli, Quezia, Gra Lacerda, Day Martins)
   na Shopee e no Mercado Livre, datas sazonais e de campanha com ideias de conteúdo
   e avisos no celular com antecedência.
   - Equipe (Mari pelo login do painel; agência MD pelo link dela): cria, edita, exclui e acompanha.
   - Influencer (link dela): vê só o cronograma dela + as datas, dá o check e comenta.
   Tudo passa pela Edge Function md-marketplaces. O código do link fica em localStorage "md-k".
   ========================================================= */
(function () {
  const FUNCAO = window.BANCO_URL + "/functions/v1/md-marketplaces";
  const raiz = document.getElementById("raiz");
  const PLAT = { shopee: "Shopee", mercadolivre: "Mercado Livre", ambas: "Shopee + ML", geral: "Todas" };
  const FORMATOS = ["Reels", "Stories", "Feed", "Carrossel", "TikTok", "Live", "Vídeo da loja", "Outro"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const DSEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const ABAS = [
    { id: "inicio", nome: "Início" },
    { id: "cronograma", nome: "Cronograma" },
    { id: "datas", nome: "Datas e campanhas" },
    { id: "avisos", nome: "Avisos no celular" },
    { id: "acessos", nome: "Acessos", soDona: true },
  ];

  const st = {
    token: null, jwt: null, eu: null, influencers: [], eventos: [], acoes: [], hoje: hojeLocal(),
    aba: "inicio", filtroInf: localStorage.getItem("md-finf") || "", filtroPlat: "", semana: null, aberto: {},
    acessos: null,
  };

  // ---------- utilidades ----------
  function hojeLocal() { const d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function p2(n) { return String(n).padStart(2, "0"); }
  function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function dt(s) { return new Date(s + "T12:00:00"); }
  function somaDias(s, n) { const d = dt(s); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
  function diasAte(s) { return Math.round((dt(s) - dt(st.hoje)) / 86400000); }
  function segunda(s) { const d = dt(s); const w = (d.getDay() + 6) % 7; return somaDias(s, -w); }
  function dataCurta(s) { return s.slice(8, 10) + "/" + s.slice(5, 7); }
  function diaLongo(s) { const d = dt(s); return DSEM[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()]; }
  function faltaTxt(n) { return n === 0 ? "hoje" : n === 1 ? "amanhã" : n < 0 ? (n === -1 ? "ontem" : "há " + (-n) + " dias") : "em " + n + " dias"; }
  function linkDe(token) { return location.origin + "/md/?k=" + token; }
  function equipe() { return st.eu && (st.eu.papel === "dona" || st.eu.papel === "agencia"); }
  function infPorId(id) { return st.influencers.find((i) => i.id === id) || { nome: "?", cor: "#a87058" }; }
  function evPorId(id) { return st.eventos.find((e) => e.id === id); }
  function plat(p) { return `<span class="md-plat ${esc(p)}">${esc(PLAT[p] || p)}</span>`; }
  function toast(msg) {
    const t = document.getElementById("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 3200);
  }
  const confirmar = (m, o) => (window.painelDialogo ? painelDialogo.confirmar(m, o) : Promise.resolve(window.confirm(m)));

  async function api(acao, corpo = {}) {
    const h = { "Content-Type": "application/json", apikey: window.BANCO_CHAVE };
    if (st.token) h["x-md-token"] = st.token;
    else if (st.jwt) { const { data } = await banco.auth.getSession(); st.jwt = data?.session?.access_token || st.jwt; h.Authorization = "Bearer " + st.jwt; }
    const r = await fetch(FUNCAO, { method: "POST", headers: h, body: JSON.stringify({ acao, ...corpo }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) { const e = new Error(j.error || "Não deu certo agora. Tente de novo."); e.status = r.status; throw e; }
    return j;
  }

  // ---------- entrada ----------
  async function iniciar() {
    const url = new URL(location.href);
    const k = url.searchParams.get("k");
    if (k) { localStorage.setItem("md-k", k); st.token = k; }
    // sem ?k= na barra: a Mari logada no painel entra como dona; senão vale o último link aberto
    if (!st.token && window.banco) {
      const { data } = await banco.auth.getSession();
      if (data?.session) st.jwt = data.session.access_token;
    }
    if (!st.token && !st.jwt) st.token = localStorage.getItem("md-k");
    if (!st.token && !st.jwt) return telaEntrar();
    // mantém o link na barra (o app instalado na Tela de Início abre no perfil certo)
    if (st.token && !k) { url.searchParams.set("k", st.token); history.replaceState(null, "", url.pathname + url.search + location.hash); }
    montarManifesto();
    registrarSW();
    try { await carregar(); }
    catch (e) {
      if (e.status === 401) { localStorage.removeItem("md-k"); st.token = null; return telaEntrar(e.message); }
      raiz.innerHTML = `<div class="md-entrar"><div class="md-cartao"><h1>Ops</h1><p>${esc(e.message)}</p><button class="md-btn principal" onclick="location.reload()">Tentar de novo</button></div></div>`;
      return;
    }
    const h = location.hash.replace("#", "");
    if (ABAS.some((a) => a.id === h)) st.aba = h;
    desenhar();
    window.addEventListener("hashchange", () => { const a = location.hash.replace("#", ""); if (ABAS.some((x) => x.id === a) && a !== st.aba) { st.aba = a; desenhar(); } });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !document.querySelector("dialog[open]")) carregar().then(desenhar).catch(() => null); });
  }

  function telaEntrar(msg) {
    raiz.innerHTML = `<div class="md-entrar"><div class="md-cartao">
      <h1>MD · <em>Marketplaces</em></h1>
      <p>${esc(msg || "Abra o app pelo link que a assessoria mandou para você.")}</p>
      <p style="font-size:12.5px;color:var(--suave)">É a Mari? Entre no painel e volte para esta página.</p>
      <a class="md-btn" href="../login/">Entrar como Mari</a>
    </div></div>`;
  }

  async function carregar() {
    const d = await api("dados");
    st.eu = d.eu; st.influencers = d.influencers; st.eventos = d.eventos; st.acoes = d.acoes; st.hoje = d.hoje || hojeLocal();
    if (!st.semana) st.semana = segunda(st.hoje);
    if (st.filtroInf && !st.influencers.some((i) => i.id === st.filtroInf)) st.filtroInf = "";
  }

  function montarManifesto() {
    const m = {
      name: "MD · Marketplaces", short_name: "MD Marketplaces",
      start_url: location.origin + "/md/" + (st.token ? "?k=" + st.token : ""), scope: location.origin + "/md/",
      display: "standalone", background_color: "#f6efe6", theme_color: "#f6efe6",
      icons: [{ src: location.origin + "/admin/icones/icone-192.png", sizes: "192x192", type: "image/png" }, { src: location.origin + "/admin/icones/icone-512.png", sizes: "512x512", type: "image/png" }],
    };
    const l = document.createElement("link"); l.rel = "manifest";
    l.href = "data:application/manifest+json," + encodeURIComponent(JSON.stringify(m));
    document.head.appendChild(l);
  }
  function registrarSW() { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/md/sw.js", { scope: "/md/" }).catch(() => null); }

  // ---------- desenho ----------
  function desenhar() {
    const abas = ABAS.filter((a) => !a.soDona || st.eu.papel === "dona");
    const atrasadas = st.acoes.filter((a) => !a.feito && a.data < st.hoje).length;
    raiz.innerHTML = `
      <header class="md-topo"><div class="md-topo-linha">
        <div class="md-marca">MD · <em>Marketplaces</em></div>
        <div class="md-quem"><b>${esc(st.eu.papel === "dona" ? "Mari (assessoria)" : st.eu.nome)}</b>${st.eu.papel === "influencer" ? "Influencer" : "Assessoria"}</div>
      </div>
      <nav class="md-abas">${abas.map((a) => `<button class="md-aba ${a.id === st.aba ? "ativa" : ""}" data-aba="${a.id}">${a.nome}${a.id === "cronograma" && atrasadas ? `<span class="bolinha">${atrasadas}</span>` : ""}</button>`).join("")}</nav>
      </header>
      <main class="md-pagina" id="pagina"></main>`;
    raiz.querySelectorAll("[data-aba]").forEach((b) => b.onclick = () => { st.aba = b.dataset.aba; history.replaceState(null, "", location.pathname + location.search + "#" + st.aba); desenhar(); scrollTo(0, 0); });
    const pg = document.getElementById("pagina");
    ({ inicio: pgInicio, cronograma: pgCronograma, datas: pgDatas, avisos: pgAvisos, acessos: pgAcessos })[st.aba](pg);
  }

  // ---------- Início ----------
  function pgInicio(pg) {
    const ini = segunda(st.hoje), fim = somaDias(ini, 6);
    const daSemana = st.acoes.filter((a) => a.data >= ini && a.data <= fim);
    const feitas = daSemana.filter((a) => a.feito).length;
    const atrasadas = st.acoes.filter((a) => !a.feito && a.data < st.hoje);
    const hoje = st.acoes.filter((a) => a.data === st.hoje);
    const proximas = st.eventos.filter((e) => (e.fim || e.inicio) >= st.hoje).slice(0, 5);
    const nome = st.eu.papel === "influencer" ? st.eu.nome.split(" ")[0] : (st.eu.papel === "dona" ? "Mari" : "MD");
    pg.innerHTML = `
      <div class="md-titulo"><div><h1>Oi, <em>${esc(nome)}</em>!</h1><p>${esc(diaLongo(st.hoje))}</p></div>
        ${equipe() ? `<div class="acoes"><button class="md-btn principal" id="nova">+ Nova divulgação</button></div>` : ""}</div>
      <div class="md-numeros">
        <div class="md-num"><small>Hoje</small><b>${hoje.length}</b><span>${hoje.filter((a) => a.feito).length} feitas</span></div>
        <div class="md-num"><small>Esta semana</small><b>${feitas}/${daSemana.length}</b><span>com check</span></div>
        <div class="md-num ${atrasadas.length ? "alerta" : ""}"><small>Sem check</small><b>${atrasadas.length}</b><span>de dias que já passaram</span></div>
        <div class="md-num"><small>Próxima data</small><b>${proximas[0] ? esc(diasAte(proximas[0].inicio) <= 0 ? "Agora" : diasAte(proximas[0].inicio) + "d") : "-"}</b><span>${proximas[0] ? esc(proximas[0].nome) : "nenhuma"}</span></div>
      </div>
      <div class="md-grid-inicio">
        <div>
          <div class="md-cartao" style="margin-bottom:16px"><h2>Para <em>hoje</em></h2><div id="hoje"></div></div>
          ${atrasadas.length ? `<div class="md-cartao"><h2>Ficaram <em>sem check</em></h2><div id="atrasadas"></div></div>` : ""}
        </div>
        <div>
          ${equipe() ? `<div class="md-cartao" style="margin-bottom:16px"><h2>Semana de cada <em>uma</em></h2><div class="md-prog" id="prog"></div></div>` : ""}
          <div class="md-cartao"><h2>Próximas <em>datas</em></h2><div class="md-proximas" id="prox"></div>
            <button class="md-link" style="margin-top:10px" id="ver-datas">Ver todas as datas e ideias</button></div>
        </div>
      </div>`;
    const elHoje = pg.querySelector("#hoje");
    elHoje.innerHTML = hoje.length ? "" : `<p class="md-dia-vazio">Nada no cronograma de hoje.</p>`;
    hoje.forEach((a) => elHoje.appendChild(cartaoAcao(a)));
    const elAtr = pg.querySelector("#atrasadas");
    if (elAtr) atrasadas.slice(-12).reverse().forEach((a) => elAtr.appendChild(cartaoAcao(a)));
    const prog = pg.querySelector("#prog");
    if (prog) prog.innerHTML = st.influencers.map((i) => {
      const l = daSemana.filter((a) => a.influencer_id === i.id); const f = l.filter((a) => a.feito).length;
      const pct = l.length ? Math.round((f / l.length) * 100) : 0;
      return `<div class="md-prog-linha" style="--cor:${esc(i.cor)}"><span class="md-inf-nome">${esc(i.nome)}</span><div class="md-barra"><i style="width:${pct}%"></i></div><small>${f}/${l.length}</small></div>`;
    }).join("") || `<p class="md-dia-vazio">Nenhuma influencer ativa.</p>`;
    pg.querySelector("#prox").innerHTML = proximas.map((e) => `<button class="md-evento-faixa" data-ev="${e.id}" style="background:var(--bege)">${plat(e.plataforma)}<b>${esc(e.nome)}</b><span style="margin-left:auto;color:var(--suave)">${dataCurta(e.inicio)} · ${faltaTxt(diasAte(e.inicio))}</span></button>`).join("") || `<p class="md-dia-vazio">Nenhuma data cadastrada.</p>`;
    pg.querySelectorAll("[data-ev]").forEach((b) => b.onclick = () => { st.aberto[b.dataset.ev] = true; st.aba = "datas"; desenhar(); setTimeout(() => document.getElementById("ev-" + b.dataset.ev)?.scrollIntoView({ block: "center" }), 50); });
    pg.querySelector("#ver-datas").onclick = () => { st.aba = "datas"; desenhar(); };
    pg.querySelector("#nova")?.addEventListener("click", () => janelaAcao({ data: st.hoje }));
  }

  // ---------- Cronograma ----------
  function pgCronograma(pg) {
    const ini = st.semana, fim = somaDias(ini, 6);
    const d0 = dt(ini), d1 = dt(fim);
    const rotulo = d0.getMonth() === d1.getMonth() ? `${d0.getDate()} a ${d1.getDate()} de ${MESES[d1.getMonth()]}` : `${d0.getDate()}/${p2(d0.getMonth() + 1)} a ${d1.getDate()}/${p2(d1.getMonth() + 1)}`;
    pg.innerHTML = `
      <div class="md-titulo"><div><h1>Cronograma de <em>divulgação</em></h1><p>${equipe() ? "Toque no círculo quando a divulgação for feita. A influencer também pode dar o check." : "Toque no círculo quando fizer a divulgação."}</p></div>
        ${equipe() ? `<div class="acoes"><button class="md-btn principal" id="nova">+ Nova divulgação</button></div>` : ""}</div>
      <div class="md-filtros">
        ${equipe() ? `<button class="md-chip ${!st.filtroInf ? "ativo" : ""}" data-inf="">Todas</button>` + st.influencers.map((i) => `<button class="md-chip ${st.filtroInf === i.id ? "ativo" : ""}" data-inf="${i.id}"><span class="ponto" style="background:${esc(i.cor)}"></span>${esc(i.nome)}</button>`).join("") : ""}
        <select class="md-entrada" id="fplat" style="width:auto;padding:6px 10px;border-radius:999px"><option value="">Shopee e Mercado Livre</option><option value="shopee">Só Shopee</option><option value="mercadolivre">Só Mercado Livre</option></select>
        <div class="md-semana-nav"><button class="md-btn so-icone" id="ant" aria-label="Semana anterior">‹</button><b>${esc(rotulo)}</b><button class="md-btn so-icone" id="prox" aria-label="Próxima semana">›</button><button class="md-btn pequeno" id="hoje">Hoje</button></div>
      </div>
      <div id="dias"></div>`;
    pg.querySelector("#fplat").value = st.filtroPlat;
    pg.querySelector("#fplat").onchange = (e) => { st.filtroPlat = e.target.value; desenhar(); };
    pg.querySelectorAll("[data-inf]").forEach((b) => b.onclick = () => { st.filtroInf = b.dataset.inf; localStorage.setItem("md-finf", st.filtroInf); desenhar(); });
    pg.querySelector("#ant").onclick = () => { st.semana = somaDias(st.semana, -7); desenhar(); };
    pg.querySelector("#prox").onclick = () => { st.semana = somaDias(st.semana, 7); desenhar(); };
    pg.querySelector("#hoje").onclick = () => { st.semana = segunda(st.hoje); desenhar(); };
    pg.querySelector("#nova")?.addEventListener("click", () => janelaAcao({ data: st.semana >= segunda(st.hoje) ? (st.semana === segunda(st.hoje) ? st.hoje : st.semana) : st.hoje, influencer_id: st.filtroInf }));
    const filtradas = st.acoes.filter((a) => (!st.filtroInf || a.influencer_id === st.filtroInf) && (!st.filtroPlat || a.plataforma === st.filtroPlat || a.plataforma === "ambas"));
    const box = pg.querySelector("#dias");
    for (let i = 0; i < 7; i++) {
      const dia = somaDias(ini, i);
      const doDia = filtradas.filter((a) => a.data === dia);
      const evs = st.eventos.filter((e) => e.inicio <= dia && (e.fim || e.inicio) >= dia && (!st.filtroPlat || e.plataforma === st.filtroPlat || e.plataforma === "geral"));
      const sec = document.createElement("section"); sec.className = "md-dia";
      sec.innerHTML = `<div class="md-dia-cab"><h3>${esc(DSEM[dt(dia).getDay()])}</h3><span>${dataCurta(dia)}</span>${dia === st.hoje ? `<span class="hoje">hoje</span>` : ""}
        ${equipe() ? `<button class="md-link" style="margin-left:auto" data-novo="${dia}">+ adicionar</button>` : ""}</div>`;
      evs.forEach((e) => { const b = document.createElement("button"); b.className = "md-evento-faixa"; b.innerHTML = `${plat(e.plataforma)}<b>${esc(e.nome)}</b>${e.confirmado ? "" : `<span class="md-tag previsao">previsão</span>`}<span style="margin-left:auto">ver ideias ›</span>`; b.onclick = () => { st.aberto[e.id] = true; st.aba = "datas"; desenhar(); setTimeout(() => document.getElementById("ev-" + e.id)?.scrollIntoView({ block: "center" }), 50); }; sec.appendChild(b); });
      if (!doDia.length) { const p = document.createElement("p"); p.className = "md-dia-vazio"; p.textContent = "Nenhuma divulgação."; sec.appendChild(p); }
      doDia.forEach((a) => sec.appendChild(cartaoAcao(a)));
      sec.querySelector("[data-novo]")?.addEventListener("click", () => janelaAcao({ data: dia, influencer_id: st.filtroInf }));
      box.appendChild(sec);
    }
  }

  function cartaoAcao(a) {
    const inf = infPorId(a.influencer_id);
    const atrasada = !a.feito && a.data < st.hoje;
    const ev = a.evento_id && evPorId(a.evento_id);
    const div = document.createElement("div");
    div.className = "md-acao" + (a.feito ? " feito" : "") + (atrasada ? " atrasada" : "");
    div.style.setProperty("--cor", inf.cor);
    const podeMarcar = equipe() || a.influencer_id === st.eu.influencer_id;
    div.innerHTML = `
      <button class="md-check ${a.feito ? "ok" : ""}" ${podeMarcar ? "" : "disabled"} aria-label="${a.feito ? "Desmarcar" : "Marcar como feito"}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
      <div class="md-acao-corpo">
        <div class="md-acao-tit">${esc(a.titulo)}</div>
        <div class="md-acao-meta">
          ${equipe() && !st.filtroInf ? `<span class="md-inf-nome" style="--cor:${esc(inf.cor)}">${esc(inf.nome)}</span>·` : ""}
          ${plat(a.plataforma)}${a.formato ? `<span class="md-tag">${esc(a.formato)}</span>` : ""}${a.horario ? `<span>${esc(a.horario)}</span>` : ""}
          ${st.aba !== "cronograma" ? `<span>${dataCurta(a.data)}</span>` : ""}
          ${ev ? `<span class="md-tag previsao">${esc(ev.nome)}</span>` : ""}
          ${atrasada ? `<span class="md-tag atraso">${esc(faltaTxt(diasAte(a.data)))}</span>` : ""}
        </div>
        ${a.descricao ? `<div class="md-acao-desc">${esc(a.descricao)}</div>` : ""}
        ${a.link ? `<div class="md-acao-meta"><a href="${esc(a.link)}" target="_blank" rel="noopener">Link do produto</a></div>` : ""}
        ${a.feito ? `<div class="md-acao-feito">Feito${a.feito_por ? " por " + esc(a.feito_por) : ""}${a.feito_em ? " em " + esc(new Date(a.feito_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })) : ""}${a.link_postado ? ` · <a href="${esc(a.link_postado)}" target="_blank" rel="noopener">ver post</a>` : ""}</div>` : ""}
        ${a.comentario ? `<div class="md-acao-com">${esc(a.comentario)}</div>` : ""}
      </div>
      <div class="md-acao-btns">
        ${podeMarcar ? `<button class="md-btn so-icone pequeno" data-com title="Comentário">✎</button>` : ""}
        ${equipe() ? `<button class="md-btn so-icone pequeno" data-ed title="Editar">⋯</button>` : ""}
      </div>`;
    div.querySelector(".md-check").onclick = () => { if (!podeMarcar) return; a.feito ? marcar(a, false) : janelaFeito(a); };
    div.querySelector("[data-com]")?.addEventListener("click", () => janelaFeito(a, true));
    div.querySelector("[data-ed]")?.addEventListener("click", () => janelaAcao(a));
    return div;
  }

  async function marcar(a, feito, extra = {}) {
    try {
      const r = await api("acao_marcar", { id: a.id, feito, ...extra });
      Object.assign(a, r.acao);
      toast(feito ? "Check feito!" : "Check desfeito.");
      desenhar();
    } catch (e) { toast(e.message); }
  }

  // ---------- janelas ----------
  function janela(titulo, corpo, pe) {
    const d = document.createElement("dialog"); d.className = "md-janela";
    d.innerHTML = `<form method="dialog"><div class="md-janela-cab"><h2>${titulo}</h2><button class="md-btn so-icone" value="x" aria-label="Fechar">✕</button></div>
      <div class="md-janela-corpo">${corpo}</div><div class="md-janela-pe">${pe}</div></form>`;
    document.body.appendChild(d);
    d.addEventListener("close", () => d.remove());
    d.showModal();
    return d;
  }

  function janelaFeito(a, soComentario) {
    const d = janela(soComentario ? "Comentário" : "Marcar como <em>feito</em>", `
      <p style="margin:0"><b>${esc(a.titulo)}</b><br><span style="color:var(--suave);font-size:12.5px">${esc(PLAT[a.plataforma])} · ${dataCurta(a.data)}</span></p>
      <div class="md-campo"><label>Link do post (opcional)</label><input class="md-entrada" name="link" type="url" placeholder="https://" value="${esc(a.link_postado || "")}"></div>
      <div class="md-campo"><label>Comentário para a assessoria (opcional)</label><textarea class="md-entrada" name="com" placeholder="Ex.: postei nos Stories às 20h, o link teve muitas perguntas">${esc(a.comentario || "")}</textarea></div>`,
      `<button class="md-btn" value="x">Cancelar</button><button class="md-btn principal" value="ok" id="ok">${soComentario ? "Salvar" : "Feito ✓"}</button>`);
    d.querySelector("#ok").onclick = (ev) => {
      ev.preventDefault();
      const extra = { comentario: d.querySelector("[name=com]").value, link_postado: d.querySelector("[name=link]").value };
      d.close();
      marcar(a, soComentario ? a.feito : true, extra);
    };
  }

  function janelaAcao(a) {
    const novo = !a.id;
    const evs = st.eventos.filter((e) => (e.fim || e.inicio) >= somaDias(st.hoje, -30));
    const d = janela(novo ? "Nova <em>divulgação</em>" : "Editar <em>divulgação</em>", `
      <div class="md-campo"><span class="md-rotulo">${novo ? "Influencers (cria uma para cada)" : "Influencer"}</span>
        <div class="md-multi">${st.influencers.map((i) => `<label><input type="${novo ? "checkbox" : "radio"}" name="inf" value="${i.id}" ${a.influencer_id === i.id ? "checked" : ""}>${esc(i.nome)}</label>`).join("")}</div></div>
      <div class="md-grade3">
        <div class="md-campo"><label>Plataforma</label><select class="md-entrada" name="plat"><option value="shopee">Shopee</option><option value="mercadolivre">Mercado Livre</option><option value="ambas">As duas</option></select></div>
        <div class="md-campo"><label>Data</label><input class="md-entrada" type="date" name="data" value="${esc(a.data || st.hoje)}" required></div>
        <div class="md-campo"><label>Horário</label><input class="md-entrada" type="time" name="hora" value="${esc(a.horario || "")}"></div>
      </div>
      <div class="md-grade2">
        <div class="md-campo"><label>Formato</label><select class="md-entrada" name="formato"><option value="">-</option>${FORMATOS.map((f) => `<option>${f}</option>`).join("")}</select></div>
        <div class="md-campo"><label>Data ou campanha</label><select class="md-entrada" name="evento"><option value="">Nenhuma</option>${evs.map((e) => `<option value="${e.id}">${esc(e.nome)} (${dataCurta(e.inicio)})</option>`).join("")}</select></div>
      </div>
      <div class="md-campo"><label>O que divulgar</label><input class="md-entrada" name="titulo" maxlength="160" placeholder="Ex.: Stories com os achadinhos de cozinha" value="${esc(a.titulo || "")}" required></div>
      <div class="md-campo"><label>Orientações, roteiro ou ideia</label><textarea class="md-entrada" name="desc" rows="4">${esc(a.descricao || "")}</textarea></div>
      <div class="md-campo"><label>Link do produto ou da loja</label><input class="md-entrada" name="link" type="url" placeholder="https://" value="${esc(a.link || "")}"></div>
      ${novo ? `<div class="md-campo"><label>Repetir</label><select class="md-entrada" name="rep"><option value="0">Não repetir</option><option value="7">Toda semana, por 4 semanas</option><option value="14">A cada 2 semanas, por 4 vezes</option></select></div>` : ""}`,
      `${novo ? "" : `<button class="md-btn perigo esq" id="excluir" type="button">Excluir</button>`}<button class="md-btn" value="x">Cancelar</button><button class="md-btn principal" id="salvar" type="button">Salvar</button>`);
    d.querySelector("[name=plat]").value = a.plataforma || "shopee";
    d.querySelector("[name=formato]").value = a.formato || "";
    d.querySelector("[name=evento]").value = a.evento_id || "";
    d.querySelector("[name=evento]").onchange = (e) => { const ev = evPorId(e.target.value); if (ev && !d.querySelector("[name=titulo]").value) d.querySelector("[name=titulo]").value = "Divulgação " + ev.nome; if (ev && ev.plataforma !== "geral") d.querySelector("[name=plat]").value = ev.plataforma; };
    d.querySelector("#salvar").onclick = async () => {
      const infs = [...d.querySelectorAll("[name=inf]:checked")].map((x) => x.value);
      const base = {
        plataforma: d.querySelector("[name=plat]").value, data: d.querySelector("[name=data]").value, horario: d.querySelector("[name=hora]").value,
        formato: d.querySelector("[name=formato]").value, evento_id: d.querySelector("[name=evento]").value || null,
        titulo: d.querySelector("[name=titulo]").value.trim(), descricao: d.querySelector("[name=desc]").value, link: d.querySelector("[name=link]").value.trim(),
      };
      if (!infs.length) return toast("Escolha pelo menos uma influencer.");
      if (!base.data || !base.titulo) return toast("Preencha a data e o que divulgar.");
      const rep = Number(d.querySelector("[name=rep]")?.value || 0);
      const datas = rep ? [0, 1, 2, 3].map((k) => somaDias(base.data, k * rep)) : [base.data];
      const lista = novo ? infs.flatMap((id) => datas.map((dd) => ({ ...base, data: dd, influencer_id: id }))) : [{ ...base, id: a.id, influencer_id: infs[0] }];
      const btn = d.querySelector("#salvar"); btn.disabled = true; btn.textContent = "Salvando…";
      try {
        const r = await api("acao_salvar", { acoes: lista });
        for (const s of r.acoes) { const i = st.acoes.findIndex((x) => x.id === s.id); if (i >= 0) st.acoes[i] = s; else st.acoes.push(s); }
        st.acoes.sort((x, y) => (x.data + (x.horario || "")).localeCompare(y.data + (y.horario || "")));
        d.close(); toast(r.acoes.length > 1 ? r.acoes.length + " divulgações criadas." : "Salvo."); desenhar();
      } catch (e) { toast(e.message); btn.disabled = false; btn.textContent = "Salvar"; }
    };
    d.querySelector("#excluir")?.addEventListener("click", async () => {
      if (!(await confirmar("Excluir esta divulgação do cronograma?", { ok: "Excluir", perigo: true }))) return;
      try { await api("acao_excluir", { id: a.id }); st.acoes = st.acoes.filter((x) => x.id !== a.id); d.close(); toast("Excluída."); desenhar(); } catch (e) { toast(e.message); }
    });
  }

  // ---------- Datas e campanhas ----------
  function pgDatas(pg) {
    pg.innerHTML = `
      <div class="md-titulo"><div><h1>Datas e <em>campanhas</em></h1><p>Datas sazonais e campanhas da Shopee e do Mercado Livre, com ideias de conteúdo. Os avisos chegam no celular com antecedência.</p></div>
        ${equipe() ? `<div class="acoes"><button class="md-btn principal" id="novo">+ Nova data</button></div>` : ""}</div>
      <div class="md-filtros">
        <button class="md-chip ${!st.filtroPlat ? "ativo" : ""}" data-p="">Todas</button>
        <button class="md-chip ${st.filtroPlat === "shopee" ? "ativo" : ""}" data-p="shopee">Shopee</button>
        <button class="md-chip ${st.filtroPlat === "mercadolivre" ? "ativo" : ""}" data-p="mercadolivre">Mercado Livre</button>
        <label class="md-chip" style="cursor:pointer"><input type="checkbox" id="passadas" ${st.verPassadas ? "checked" : ""} style="accent-color:var(--terracota)">Mostrar as que passaram</label>
      </div>
      <p style="font-size:12px;color:var(--suave);margin:-6px 2px 14px"><span class="md-tag previsao">previsão</span> = data provável, ainda sem confirmação da plataforma. Confirme na comunicação da Shopee ou do Mercado Livre e marque como confirmada.</p>
      <div id="lista"></div>`;
    pg.querySelectorAll("[data-p]").forEach((b) => b.onclick = () => { st.filtroPlat = b.dataset.p; desenhar(); });
    pg.querySelector("#passadas").onchange = (e) => { st.verPassadas = e.target.checked; desenhar(); };
    pg.querySelector("#novo")?.addEventListener("click", () => janelaEvento({}));
    const lista = st.eventos.filter((e) => (st.verPassadas || (e.fim || e.inicio) >= st.hoje) && (!st.filtroPlat || e.plataforma === st.filtroPlat || e.plataforma === "geral"));
    const box = pg.querySelector("#lista");
    if (!lista.length) { box.innerHTML = `<div class="md-vazio">Nenhuma data por aqui.</div>`; return; }
    let mesAtual = "";
    let sec;
    for (const e of lista) {
      const m = e.inicio.slice(0, 7);
      if (m !== mesAtual) { mesAtual = m; sec = document.createElement("section"); sec.className = "md-mes"; sec.innerHTML = `<h3>${MESES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</h3>`; box.appendChild(sec); }
      sec.appendChild(cartaoEvento(e));
    }
  }

  function cartaoEvento(e) {
    const n = diasAte(e.inicio);
    const acoes = st.acoes.filter((a) => a.evento_id === e.id);
    const div = document.createElement("div"); div.className = "md-evento"; div.id = "ev-" + e.id;
    const d = dt(e.inicio);
    div.innerHTML = `
      <button class="md-evento-cab">
        <div class="md-evento-data"><b>${d.getDate()}</b><small>${MESES[d.getMonth()].slice(0, 3)}</small></div>
        <div class="md-evento-info"><b>${esc(e.nome)}</b>
          <div class="md-acao-meta">${plat(e.plataforma)}${e.fim ? `<span>até ${dataCurta(e.fim)}</span>` : ""}${e.confirmado ? `<span class="md-tag ok">confirmada</span>` : `<span class="md-tag previsao">previsão</span>`}${acoes.length ? `<span class="md-tag">${acoes.length} divulgações</span>` : ""}</div></div>
        <div class="md-falta">${n > 1 ? `<b>${n}</b>dias` : `<b style="font-size:16px">${esc(faltaTxt(n))}</b>`}</div>
      </button>
      <div class="md-evento-corpo" ${st.aberto[e.id] ? "" : "hidden"}>
        ${e.descricao ? `<p>${esc(e.descricao)}</p>` : ""}
        <div><span class="md-rotulo">Ideias de conteúdo</span>
          <ul class="md-ideias">${(e.ideias || []).map((i) => `<li>${esc(i)}</li>`).join("") || `<li>Sem ideias ainda.</li>`}</ul></div>
        <p style="font-size:12px;color:var(--suave)">Avisos no celular: ${(e.avisar_dias || []).slice().sort((x, y) => y - x).map((x) => x + (x === 1 ? " dia antes" : " dias antes")).join(", ")} e no dia.</p>
        <div class="md-linha-btns">
          <button class="md-btn pequeno terracota" data-ia>✦ Mais ideias com IA</button>
          ${equipe() ? `<button class="md-btn pequeno" data-plan>+ Planejar divulgação</button><button class="md-btn pequeno" data-ed>Editar</button>` : ""}
        </div>
      </div>`;
    div.querySelector(".md-evento-cab").onclick = () => { st.aberto[e.id] = !st.aberto[e.id]; div.querySelector(".md-evento-corpo").hidden = !st.aberto[e.id]; };
    div.querySelector("[data-ia]").onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = "Pensando…";
      try { const r = await api("ideias", { id: e.id }); e.ideias = r.ideias; st.aberto[e.id] = true; toast(r.novas.length + " ideias novas."); desenhar(); setTimeout(() => document.getElementById("ev-" + e.id)?.scrollIntoView({ block: "center" }), 50); }
      catch (er) { toast(er.message); b.disabled = false; b.textContent = "✦ Mais ideias com IA"; }
    };
    div.querySelector("[data-plan]")?.addEventListener("click", () => janelaAcao({ data: n > 0 ? e.inicio : st.hoje, evento_id: e.id, plataforma: e.plataforma === "geral" ? "shopee" : e.plataforma, titulo: "Divulgação " + e.nome, descricao: (e.ideias || [])[0] || "" }));
    div.querySelector("[data-ed]")?.addEventListener("click", () => janelaEvento(e));
    return div;
  }

  function janelaEvento(e) {
    const novo = !e.id;
    const d = janela(novo ? "Nova <em>data</em>" : "Editar <em>data</em>", `
      <div class="md-campo"><label>Nome</label><input class="md-entrada" name="nome" maxlength="120" value="${esc(e.nome || "")}" placeholder="Ex.: Shopee 3.3"></div>
      <div class="md-grade3">
        <div class="md-campo"><label>Plataforma</label><select class="md-entrada" name="plat"><option value="shopee">Shopee</option><option value="mercadolivre">Mercado Livre</option><option value="geral">Todas (data sazonal)</option></select></div>
        <div class="md-campo"><label>Começa</label><input class="md-entrada" type="date" name="ini" value="${esc(e.inicio || "")}"></div>
        <div class="md-campo"><label>Termina (opcional)</label><input class="md-entrada" type="date" name="fim" value="${esc(e.fim || "")}"></div>
      </div>
      <div class="md-grade2">
        <div class="md-campo"><label>Tipo</label><select class="md-entrada" name="tipo"><option value="campanha">Campanha da plataforma</option><option value="sazonal">Data sazonal</option><option value="evento">Evento</option></select></div>
        <div class="md-campo"><label>Avisar quantos dias antes</label><input class="md-entrada" name="avisar" value="${esc((e.avisar_dias || [14, 7, 1]).join(", "))}" placeholder="14, 7, 1"></div>
      </div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" name="conf" ${e.confirmado ? "checked" : ""} style="accent-color:var(--terracota)">Data confirmada pela plataforma</label>
      <div class="md-campo"><label>Descrição, regras e observações</label><textarea class="md-entrada" name="desc" rows="3">${esc(e.descricao || "")}</textarea></div>
      <div class="md-campo"><label>Ideias de conteúdo (uma por linha)</label><textarea class="md-entrada" name="ideias" rows="6">${esc((e.ideias || []).join("\n"))}</textarea></div>`,
      `${novo ? "" : `<button class="md-btn perigo esq" id="excluir" type="button">Excluir</button>`}<button class="md-btn" value="x">Cancelar</button><button class="md-btn principal" id="salvar" type="button">Salvar</button>`);
    d.querySelector("[name=plat]").value = e.plataforma || "shopee";
    d.querySelector("[name=tipo]").value = e.tipo || "campanha";
    d.querySelector("#salvar").onclick = async () => {
      const item = {
        id: e.id, nome: d.querySelector("[name=nome]").value.trim(), plataforma: d.querySelector("[name=plat]").value,
        inicio: d.querySelector("[name=ini]").value, fim: d.querySelector("[name=fim]").value || null, tipo: d.querySelector("[name=tipo]").value,
        confirmado: d.querySelector("[name=conf]").checked, descricao: d.querySelector("[name=desc]").value,
        ideias: d.querySelector("[name=ideias]").value.split("\n").map((x) => x.trim()).filter(Boolean),
        avisar_dias: d.querySelector("[name=avisar]").value.split(/[^\d]+/).map(Number).filter((x) => x > 0),
      };
      if (!item.nome || !item.inicio) return toast("Preencha o nome e a data.");
      try {
        const r = await api("evento_salvar", { item });
        const i = st.eventos.findIndex((x) => x.id === r.evento.id); if (i >= 0) st.eventos[i] = r.evento; else st.eventos.push(r.evento);
        st.eventos.sort((x, y) => x.inicio.localeCompare(y.inicio));
        d.close(); toast("Salvo."); desenhar();
      } catch (er) { toast(er.message); }
    };
    d.querySelector("#excluir")?.addEventListener("click", async () => {
      if (!(await confirmar("Excluir esta data? As divulgações ligadas a ela continuam no cronograma.", { ok: "Excluir", perigo: true }))) return;
      try { await api("evento_excluir", { id: e.id }); st.eventos = st.eventos.filter((x) => x.id !== e.id); d.close(); toast("Excluída."); desenhar(); } catch (er) { toast(er.message); }
    });
  }

  // ---------- Avisos no celular ----------
  function pgAvisos(pg) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    const suporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    const perm = "Notification" in window ? Notification.permission : "indisponível";
    pg.innerHTML = `
      <div class="md-titulo"><div><h1>Avisos no <em>celular</em></h1><p>Você recebe: as datas e campanhas com antecedência (com uma ideia de conteúdo), o que tem no cronograma hoje e amanhã${equipe() ? ", quando uma influencer dá o check e o resumo do que ficou sem check" : ""}.</p></div></div>
      <div class="md-grid-inicio">
        <div class="md-cartao">
          <h2>Ativar neste <em>aparelho</em></h2>
          <p id="estado" style="margin:0 0 12px;font-size:13px">${perm === "granted" ? "As notificações estão permitidas neste aparelho." : perm === "denied" ? "As notificações foram bloqueadas. Libere nas configurações do navegador e volte aqui." : "Ainda não ativado neste aparelho."}</p>
          ${ios && !instalado ? `<p style="font-size:13px;background:var(--manteiga);border-radius:12px;padding:10px 12px;margin:0 0 12px">No iPhone, primeiro adicione o app à Tela de Início (passo a passo ao lado) e abra por lá. Depois toque em Ativar.</p>` : ""}
          ${!suporta ? `<p style="font-size:13px">Este navegador não recebe notificações. No iPhone, use o Safari e adicione à Tela de Início; no Android, use o Chrome.</p>` : `<div class="md-linha-btns"><button class="md-btn principal" id="ativar">Ativar notificações</button><button class="md-btn" id="testar">Mandar um teste</button></div>`}
        </div>
        <div class="md-cartao">
          <h2>Instalar como <em>app</em></h2>
          <p style="margin:0 0 6px;font-weight:600;font-size:13px">iPhone (Safari)</p>
          <ol class="md-passos"><li>Abra este link no Safari.</li><li>Toque em Compartilhar (quadrado com a seta para cima).</li><li>Toque em "Adicionar à Tela de Início" e depois em Adicionar.</li><li>Abra o app pelo ícone novo e ative as notificações aqui.</li></ol>
          <p style="margin:12px 0 6px;font-weight:600;font-size:13px">Android (Chrome)</p>
          <ol class="md-passos"><li>Toque nos três pontinhos.</li><li>Toque em "Instalar app" ou "Adicionar à tela inicial".</li><li>Abra pelo ícone e ative as notificações.</li></ol>
        </div>
      </div>`;
    pg.querySelector("#ativar")?.addEventListener("click", ativarPush);
    pg.querySelector("#testar")?.addEventListener("click", async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration("/md/");
        const sub = reg && (await reg.pushManager.getSubscription());
        if (!sub) return toast("Toque em Ativar notificações primeiro.");
        await api("push_teste", { endpoint: sub.endpoint }); toast("Teste enviado. Deve chegar em alguns segundos.");
      } catch (e) { toast(e.message); }
    });
  }

  function b64(s) { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); }
  async function ativarPush() {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return toast("As notificações não foram permitidas.");
      const reg = await navigator.serviceWorker.register("/md/sw.js", { scope: "/md/" });
      await navigator.serviceWorker.ready;
      const { chave } = await api("push_chave");
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(chave) });
      await api("push_inscrever", { inscricao: sub.toJSON(), aparelho: navigator.userAgent.slice(0, 120) });
      toast("Pronto! Os avisos vão chegar neste aparelho.");
      const e = document.getElementById("estado"); if (e) e.textContent = "Ativado neste aparelho.";
    } catch (e) { toast("Não deu para ativar: " + (e.message || e)); }
  }

  // ---------- Acessos (só a Mari) ----------
  async function pgAcessos(pg) {
    pg.innerHTML = `<div class="md-titulo"><div><h1>Acessos e <em>influencers</em></h1><p>Cada pessoa entra pelo próprio link, sem senha. A influencer vê só o cronograma dela; a agência vê tudo e pode editar. Quem tiver o link entra: se vazar, troque.</p></div></div>
      <div class="md-cartao" style="margin-bottom:16px"><h2>Links de <em>acesso</em></h2><div id="lista-acessos"><p class="md-dia-vazio">Carregando…</p></div>
        <div class="md-linha-btns" style="margin-top:12px"><select class="md-entrada" id="novo-quem" style="width:auto"><option value="agencia">Agência (vê e edita tudo)</option>${st.influencers.map((i) => `<option value="${i.id}">${esc(i.nome)}</option>`).join("")}</select><button class="md-btn" id="criar">+ Criar link</button></div></div>
      <div class="md-cartao"><h2><em>Influencers</em></h2><div id="lista-inf"></div><button class="md-btn" id="nova-inf" style="margin-top:12px">+ Nova influencer</button></div>`;
    const infBox = pg.querySelector("#lista-inf");
    infBox.innerHTML = st.influencers.map((i) => `<div class="md-acesso"><span class="ponto" style="width:14px;height:14px;border-radius:50%;background:${esc(i.cor)}"></span><span class="nome">${esc(i.nome)}</span><span class="link">${esc(i.instagram || "")}</span><button class="md-btn pequeno" data-inf="${i.id}">Editar</button></div>`).join("");
    infBox.querySelectorAll("[data-inf]").forEach((b) => b.onclick = () => janelaInfluencer(st.influencers.find((i) => i.id === b.dataset.inf)));
    pg.querySelector("#nova-inf").onclick = () => janelaInfluencer({});
    pg.querySelector("#criar").onclick = async () => {
      const v = pg.querySelector("#novo-quem").value;
      try { await api("acesso_criar", v === "agencia" ? { papel: "agencia", nome: "Agência MD" } : { papel: "influencer", influencer_id: v }); st.acessos = null; desenhar(); toast("Link criado."); } catch (e) { toast(e.message); }
    };
    try { if (!st.acessos) st.acessos = (await api("acessos")).acessos; } catch (e) { pg.querySelector("#lista-acessos").innerHTML = `<p>${esc(e.message)}</p>`; return; }
    const box = pg.querySelector("#lista-acessos");
    box.innerHTML = st.acessos.map((a) => `
      <div class="md-acesso ${a.ativo ? "" : "desligado"}">
        <span class="nome">${esc(a.nome)}<br><small style="font-weight:400;color:var(--suave)">${a.papel === "agencia" ? "Agência" : "Influencer"}${a.ultimo_acesso ? " · abriu " + esc(new Date(a.ultimo_acesso).toLocaleDateString("pt-BR")) : " · ainda não abriu"}</small></span>
        <span class="link">${esc(linkDe(a.token))}</span>
        <div class="md-linha-btns">
          <button class="md-btn pequeno" data-copiar="${a.id}">Copiar link</button>
          <button class="md-btn pequeno" data-msg="${a.id}">Mensagem</button>
          <button class="md-btn pequeno" data-trocar="${a.id}">Trocar link</button>
          <button class="md-btn pequeno ${a.ativo ? "perigo" : ""}" data-ativo="${a.id}">${a.ativo ? "Desligar" : "Ligar"}</button>
        </div>
      </div>`).join("") || `<p class="md-dia-vazio">Nenhum link ainda.</p>`;
    const achar = (id) => st.acessos.find((a) => a.id === id);
    const copiar = async (t) => { try { await navigator.clipboard.writeText(t); toast("Copiado."); } catch { window.prompt("Copie:", t); } };
    box.querySelectorAll("[data-copiar]").forEach((b) => b.onclick = () => copiar(linkDe(achar(b.dataset.copiar).token)));
    box.querySelectorAll("[data-msg]").forEach((b) => b.onclick = () => {
      const a = achar(b.dataset.msg); const primeiro = a.nome.split(" ")[0];
      copiar(a.papel === "agencia"
        ? `Oi! Este é o link do app de planejamento dos marketplaces (Shopee e Mercado Livre) das meninas: ${linkDe(a.token)}\nLá vocês veem o cronograma de todas, os checks do que já foi feito e o calendário de datas e campanhas. Dá para instalar no celular e ativar os avisos (aba "Avisos no celular").`
        : `Oi, ${primeiro}! Este é o seu link do app de divulgação da Shopee e do Mercado Livre: ${linkDe(a.token)}\nLá você vê o seu cronograma, dá o check quando postar e recebe ideias de conteúdo para as datas e campanhas. Adicione à Tela de Início e ative os avisos (aba "Avisos no celular") para ser lembrada com antecedência. O link é só seu, não compartilhe.`);
    });
    box.querySelectorAll("[data-trocar]").forEach((b) => b.onclick = async () => {
      if (!(await confirmar("Trocar o link? O link antigo para de funcionar e os avisos do celular precisam ser ativados de novo.", { ok: "Trocar" }))) return;
      try { await api("acesso_trocar", { id: b.dataset.trocar }); st.acessos = null; desenhar(); toast("Link trocado. Mande o novo."); } catch (e) { toast(e.message); }
    });
    box.querySelectorAll("[data-ativo]").forEach((b) => b.onclick = async () => {
      const a = achar(b.dataset.ativo);
      try { await api("acesso_ativo", { id: a.id, ativo: !a.ativo }); a.ativo = !a.ativo; desenhar(); } catch (e) { toast(e.message); }
    });
  }

  function janelaInfluencer(i) {
    const d = janela(i.id ? "Editar <em>influencer</em>" : "Nova <em>influencer</em>", `
      <div class="md-campo"><label>Nome</label><input class="md-entrada" name="nome" value="${esc(i.nome || "")}"></div>
      <div class="md-grade2"><div class="md-campo"><label>Instagram</label><input class="md-entrada" name="ig" placeholder="@" value="${esc(i.instagram || "")}"></div>
      <div class="md-campo"><label>Cor no cronograma</label><input class="md-entrada" type="color" name="cor" value="${esc(i.cor || "#a87058")}" style="height:42px;padding:4px"></div></div>
      ${i.id ? `<label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" name="ativo" ${i.ativo !== false ? "checked" : ""} style="accent-color:var(--terracota)">Ativa (desmarque para tirar do cronograma sem apagar o histórico)</label>` : ""}`,
      `<button class="md-btn" value="x">Cancelar</button><button class="md-btn principal" id="salvar" type="button">Salvar</button>`);
    d.querySelector("#salvar").onclick = async () => {
      const item = { id: i.id, nome: d.querySelector("[name=nome]").value.trim(), instagram: d.querySelector("[name=ig]").value.trim(), cor: d.querySelector("[name=cor]").value, ativo: i.id ? d.querySelector("[name=ativo]").checked : true, ordem: i.ordem ?? st.influencers.length + 1 };
      try { await api("influencer_salvar", { item }); d.close(); await carregar(); toast("Salvo."); desenhar(); } catch (e) { toast(e.message); }
    };
  }

  iniciar();
})();
