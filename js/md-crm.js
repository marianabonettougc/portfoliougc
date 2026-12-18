/* =========================================================
   MD · MARKETPLACES como CRM (17/12/2026, pedido da Mari: "coloque no meu dash, funcionar como um CRM")
   Um módulo só, usado em dois lugares:
   - no painel, aba #md (js/md-painel.js: a Mari entra com o login dela);
   - no link das influencers e da agência, /md/?k=<código> (js/md.js).
   window.MDCRM.montar(elemento, { api, extras }) desenha tudo dentro do elemento.
   api(acao, corpo) fala com a Edge Function md-marketplaces (ela decide quem pode o quê).
   Partes: Visão geral (números e funil), Pipeline (colunas Atrasadas | Hoje | Próximas | Feitas,
   arrastar para Feitas dá o check), Lista (tabela que ordena), Influencers (ficha de cada uma
   com taxa de entrega e histórico), Calendário (mês), Campanhas (datas com ideias e IA) e, só
   para a Mari, Acessos. A ficha de cada divulgação abre numa gaveta à direita.
   Visual: o "jovial" do painel (Playfair com a palavra grifada em amarelo, creme e marrom escuro).
   ========================================================= */
(function () {
  "use strict";
  const PLAT = { shopee: "Shopee", mercadolivre: "Mercado Livre", ambas: "Shopee + ML", geral: "Todas" };
  const FORMATOS = ["Story · chamada de grupo", "Story · link do dia", "Reels", "Stories", "Feed", "Carrossel", "TikTok", "Live", "Vídeo da loja", "Outro"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const DSEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const DCURTO = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
  const ESTAGIOS = [
    { id: "atrasada", nome: "Atrasadas", dica: "Data passou e não teve check" },
    { id: "hoje", nome: "Hoje", dica: "Para postar hoje" },
    { id: "proxima", nome: "Próximas", dica: "Planejadas para os próximos dias" },
    { id: "feito", nome: "Feitas", dica: "Com check (últimos 30 dias)" },
  ];
  const ic = (d) => `<svg class="mdc-ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    mais: ic('<path d="M12 5v14M5 12h14"/>'),
    fechar: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    seta: ic('<path d="M9 6l6 6-6 6"/>'),
    voltar: ic('<path d="M15 6l-6 6 6 6"/>'),
    link: ic('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.5 6.8"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>'),
    ia: ic('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    cal: ic('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    lixo: ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    lapis: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    busca: ic('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    copiar: ic('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    msg: ic('<path d="M4 5h16v11H9l-5 4z"/>'),
  };

  function montar(raiz, opc) {
    const api = opc.api;
    const st = {
      eu: null, influencers: [], eventos: [], acoes: [], rasc: [], hoje: hojeLocal(),
      parte: ler("mdc-parte") || "geral", fInf: ler("mdc-finf") || "", fPlat: "", busca: "", mes: null,
      ordem: { col: "data", asc: true }, fStatus: "", aberto: {}, acessos: null, verPassadas: false, fichaInf: null,
    };

    // ---------- utilidades ----------
    function ler(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function gravar(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } }
    function hojeLocal() { const d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    function p2(n) { return String(n).padStart(2, "0"); }
    function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
    function dt(s) { return new Date(s + "T12:00:00"); }
    function somaDias(s, n) { const d = dt(s); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); }
    function diasAte(s) { return Math.round((dt(s) - dt(st.hoje)) / 86400000); }
    function dataCurta(s) { return s.slice(8, 10) + "/" + s.slice(5, 7); }
    function diaLongo(s) { const d = dt(s); return DSEM[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()]; }
    function faltaTxt(n) { return n === 0 ? "hoje" : n === 1 ? "amanhã" : n === -1 ? "ontem" : n < 0 ? "há " + -n + " dias" : "em " + n + " dias"; }
    function quando(iso) { return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
    const equipe = () => st.eu && (st.eu.papel === "dona" || st.eu.papel === "agencia");
    const dona = () => st.eu && st.eu.papel === "dona";
    const inf = (id) => st.influencers.find((i) => i.id === id) || { nome: "?", cor: "#a87058" };
    const evPorId = (id) => st.eventos.find((e) => e.id === id);
    const iniciais = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
    const avatar = (i, g) => `<span class="mdc-av${g ? " g" : ""}" style="--cor:${esc(i.cor)}">${esc(iniciais(i.nome))}</span>`;
    const plat = (p) => `<span class="mdc-plat ${esc(p)}">${esc(PLAT[p] || p)}</span>`;
    const estagio = (a) => a.feito ? "feito" : a.data < st.hoje ? "atrasada" : a.data === st.hoje ? "hoje" : "proxima";
    const NOME_EST = { feito: "Feita", atrasada: "Atrasada", hoje: "Hoje", proxima: "Planejada" };
    const podeMarcar = (a) => equipe() || a.influencer_id === st.eu.influencer_id;
    const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    function toast(msg) {
      let t = raiz.querySelector(".mdc-toast");
      if (!t) { t = document.createElement("div"); t.className = "mdc-toast"; t.setAttribute("role", "status"); raiz.appendChild(t); }
      t.textContent = msg; t.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 3000);
    }
    const confirmar = (m, o) => (window.painelDialogo ? window.painelDialogo.confirmar(m, o) : Promise.resolve(window.confirm(m)));
    function filtradas() {
      const b = semAcento(st.busca);
      return st.acoes.filter((a) => (!st.fInf || a.influencer_id === st.fInf)
        && (!st.fPlat || a.plataforma === st.fPlat || a.plataforma === "ambas")
        && (!b || semAcento(a.titulo + " " + (a.descricao || "") + " " + inf(a.influencer_id).nome + " " + (a.formato || "")).includes(b)));
    }

    // ---------- carregar ----------
    async function carregar() {
      const d = await api("dados");
      st.eu = d.eu; st.influencers = d.influencers; st.eventos = d.eventos; st.acoes = d.acoes.filter((a) => a.aprovacao !== "rascunho"); st.rasc = d.acoes.filter((a) => a.aprovacao === "rascunho"); st.regras = d.regras || ""; st.hoje = d.hoje || hojeLocal();
      if (!st.mes) st.mes = st.hoje.slice(0, 7);
      if (st.fInf && !st.influencers.some((i) => i.id === st.fInf)) st.fInf = "";
    }

    function partes() {
      const l = [["geral", "Visão geral"], ["pipeline", equipe() ? "Pipeline" : "Minhas divulgações"], ["lista", "Lista"]];
      if (dona()) l.splice(1, 0, ["aprovar", "Aprovar"]);
      if (equipe()) l.push(["influencers", "Influencers"]);
      l.push(["calendario", "Calendário"], ["campanhas", "Campanhas"]);
      (opc.extras || []).forEach((x) => l.push([x.id, x.nome]));
      if (dona()) l.push(["acessos", "Acessos"]);
      return l;
    }

    // ---------- moldura ----------
    function desenhar() {
      const ps = partes();
      if (!ps.some(([k]) => k === st.parte)) st.parte = "geral";
      const atrasadas = st.acoes.filter((a) => estagio(a) === "atrasada").length;
      const ola = st.eu.papel === "influencer" ? st.eu.nome.split(" ")[0] : st.eu.papel === "dona" ? "Mari" : "MD";
      raiz.innerHTML = `
        <div class="mdc${opc.semTitulo ? " sem-tit" : ""}">
          <header class="mdc-cab">
            <div>
              <small class="mdc-sobre">MD · Marketplaces · ${esc(diaLongo(st.hoje))}</small>
              ${opc.semTitulo ? "" : `<h2 class="mdc-titulo">${st.eu.papel === "influencer" ? `Oi, <em>${esc(ola)}</em>` : `Divulgações das <em>influencers</em>`}</h2>`}
              <p class="mdc-desc"${opc.semTitulo ? " hidden" : ""}>${equipe() ? "Shopee e Mercado Livre: quem posta o quê e quando, os checks de cada uma e as campanhas que estão chegando." : "Seu cronograma da Shopee e do Mercado Livre. Toque no círculo quando postar."}</p>
            </div>
            ${equipe() ? `<div class="mdc-cab-acoes"><button class="mdc-btn escuro" data-nova>${IC.mais}Nova divulgação</button></div>` : ""}
          </header>
          <nav class="mdc-abas" role="tablist">${ps.map(([k, t]) => `<button type="button" class="mdc-aba${k === st.parte ? " ativa" : ""}" data-parte="${k}">${esc(t)}${k === "aprovar" && st.rasc.length ? `<span class="mdc-bola ok">${st.rasc.length}</span>` : ""}${k === "pipeline" && atrasadas ? `<span class="mdc-bola">${atrasadas}</span>` : ""}</button>`).join("")}</nav>
          <div class="mdc-corpo" id="mdc-corpo"></div>
        </div>`;
      raiz.querySelectorAll("[data-parte]").forEach((b) => b.onclick = () => irPara(b.dataset.parte));
      raiz.querySelector("[data-nova]")?.addEventListener("click", () => janelaAcao({ data: st.hoje, influencer_id: st.fInf }));
      const corpo = raiz.querySelector("#mdc-corpo");
      const extra = (opc.extras || []).find((x) => x.id === st.parte);
      if (extra) return extra.desenhar(corpo, { toast });
      ({ geral: pGeral, aprovar: pAprovar, pipeline: pPipeline, lista: pLista, influencers: pInfluencers, calendario: pCalendario, campanhas: pCampanhas, acessos: pAcessos })[st.parte](corpo);
    }
    function irPara(p) { st.parte = p; gravar("mdc-parte", p); desenhar(); }

    function barraFiltros(comBusca = true) {
      return `<div class="mdc-filtros">
        ${equipe() ? `<div class="mdc-pilulas"><button class="mdc-pil${!st.fInf ? " on" : ""}" data-finf="">Todas</button>${st.influencers.map((i) => `<button class="mdc-pil${st.fInf === i.id ? " on" : ""}" data-finf="${i.id}">${avatar(i)}${esc(i.nome.split(" ")[0])}</button>`).join("")}</div>` : ""}
        <div class="mdc-pilulas mdc-plats" role="group" aria-label="Plataforma">${[["", "Todas as lojas"], ["shopee", "Shopee"], ["mercadolivre", "Mercado Livre"]].map(([k, t]) => `<button class="mdc-pil${st.fPlat === k ? " on" : ""}" data-fplat="${k}" aria-pressed="${st.fPlat === k}">${t}</button>`).join("")}</div>
        ${comBusca ? `<label class="mdc-busca">${IC.busca}<input type="search" placeholder="Buscar" value="${esc(st.busca)}" data-busca></label>` : ""}
      </div>`;
    }
    function ligarFiltros(el, redesenhar) {
      el.querySelectorAll("[data-finf]").forEach((b) => b.onclick = () => { st.fInf = b.dataset.finf; gravar("mdc-finf", st.fInf); redesenhar(); });
      el.querySelectorAll("[data-fplat]").forEach((b) => b.onclick = () => { st.fPlat = b.dataset.fplat; redesenhar(); });
      const bu = el.querySelector("[data-busca]"); if (bu) bu.oninput = () => { st.busca = bu.value; clearTimeout(bu._t); bu._t = setTimeout(() => { redesenhar(); const n = raiz.querySelector("[data-busca]"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
    }

    // ---------- Visão geral ----------
    function pGeral(el) {
      const daPlat = (a) => !st.fPlat || a.plataforma === st.fPlat || a.plataforma === "ambas";
      const mesIni = st.hoje.slice(0, 8) + "01", mesFim = somaDias(somaDias(mesIni, 32).slice(0, 8) + "01", -1);
      const doMes = st.acoes.filter((a) => a.data >= mesIni && a.data <= mesFim && daPlat(a) && (!st.fInf || a.influencer_id === st.fInf));
      const feitas = doMes.filter((a) => a.feito).length;
      const atrasadas = st.acoes.filter((a) => estagio(a) === "atrasada" && daPlat(a) && (!st.fInf || a.influencer_id === st.fInf));
      const hoje = st.acoes.filter((a) => a.data === st.hoje && daPlat(a) && (!st.fInf || a.influencer_id === st.fInf));
      const prox = st.eventos.filter((e) => (e.fim || e.inicio) >= st.hoje && (!st.fPlat || e.plataforma === st.fPlat || e.plataforma === "geral" || e.plataforma === "ambas"));
      const semana = st.acoes.filter((a) => !a.feito && a.data > st.hoje && a.data <= somaDias(st.hoje, 7) && daPlat(a) && (!st.fInf || a.influencer_id === st.fInf)).sort((x, y) => x.data.localeCompare(y.data));
      const taxa = doMes.length ? Math.round((feitas / doMes.length) * 100) : 0;
      el.innerHTML = `
        ${equipe() ? barraFiltros(false) : ""}
        <div class="mdc-kpis">
          <div class="mdc-kpi"><span class="mdc-adesivo">${IC.cal}</span><small>Planejadas no mês</small><b>${doMes.length}</b><em>${MESES[dt(st.hoje).getMonth()]}</em></div>
          <div class="mdc-kpi"><span class="mdc-adesivo k2">${IC.check}</span><small>Taxa de entrega</small><b>${doMes.length ? taxa + "%" : "–"}</b><div class="mdc-barra"><i style="width:${taxa}%"></i></div><em>${doMes.length ? `${feitas} de ${doMes.length} com check` : "nada planejado ainda"}</em></div>
          <div class="mdc-kpi${atrasadas.length ? " alerta" : ""}"><span class="mdc-adesivo k3">${atrasadas.length ? "!" : IC.check}</span><small>Atrasadas</small><b>${atrasadas.length}</b><em>${atrasadas.length ? "sem check depois da data" : "tudo em ordem"}</em></div>
          <div class="mdc-kpi"><span class="mdc-adesivo k4">${IC.ia}</span><small>Próxima campanha</small><b>${prox[0] ? (diasAte(prox[0].inicio) > 0 ? diasAte(prox[0].inicio) + "<span>dias</span>" : "agora") : "-"}</b><em>${prox[0] ? esc(prox[0].nome) : "nenhuma"}</em></div>
        </div>
        <div class="mdc-duas">
          <div class="mdc-col">
          <section class="mdc-bloco">
            <div class="mdc-bloco-cab"><h3>Para <em>hoje</em> <small class="mdc-h3-data">${esc(diaLongo(st.hoje))}</small></h3><button class="mdc-link" data-ir="pipeline">Ver pipeline</button></div>
            <div class="mdc-linhas" data-hoje></div>
            ${atrasadas.length ? `<div class="mdc-bloco-cab" style="margin-top:18px"><h3>Ficaram <em>sem check</em></h3></div><div class="mdc-linhas" data-atr></div>` : ""}
          </section>
            <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Campanhas <em>chegando</em></h3><button class="mdc-link" data-ir="campanhas">Todas</button></div><div class="mdc-prox" data-prox></div></section>
          </div>
          <div class="mdc-col">
            ${equipe() ? `<section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Ranking do <em>mês</em></h3><button class="mdc-link" data-ir="influencers">Fichas</button></div><div class="mdc-ranking" data-rank></div></section>` : ""}
            <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Próximos <em>7 dias</em></h3><button class="mdc-link" data-ir="calendario">Calendário</button></div><div class="mdc-linhas" data-semana></div></section>
          </div>
        </div>`;
      ligarFiltros(el, () => pGeral(el));
      el.querySelectorAll("[data-ir]").forEach((b) => b.onclick = () => irPara(b.dataset.ir));
      const h = el.querySelector("[data-hoje]");
      h.innerHTML = hoje.length ? "" : `<div class="mdc-vazio-p">Nada no cronograma de hoje.${equipe() ? `<br><button class="mdc-btn" data-planejar>${IC.mais}Planejar divulgação</button>` : ""}</div>`;
      h.querySelector("[data-planejar]")?.addEventListener("click", () => janelaAcao({ data: st.hoje, influencer_id: st.fInf }));
      const sm = el.querySelector("[data-semana]");
      sm.innerHTML = semana.length ? "" : `<p class="mdc-vazio-p">Nada planejado para os próximos 7 dias.</p>`;
      semana.slice(0, 6).forEach((a) => { const l = linhaAcao(a); l.querySelector(".mdc-linha-txt > span").prepend(dataCurta(a.data) + " · "); sm.appendChild(l); });
      hoje.forEach((a) => h.appendChild(linhaAcao(a)));
      const at = el.querySelector("[data-atr]"); if (at) atrasadas.slice(-8).reverse().forEach((a) => at.appendChild(linhaAcao(a)));
      const rk = el.querySelector("[data-rank]");
      if (rk) {
        const lin = st.influencers.map((i) => {
          const l = st.acoes.filter((a) => a.influencer_id === i.id && daPlat(a) && a.data >= mesIni && a.data <= mesFim);
          const f = l.filter((a) => a.feito).length; const atr = l.filter((a) => estagio(a) === "atrasada").length;
          return { i, f, t: l.length, atr, pct: l.length ? Math.round((f / l.length) * 100) : 0 };
        }).sort((a, b) => b.pct - a.pct || b.f - a.f);
        rk.innerHTML = lin.map((x, k) => `<button class="mdc-rank" data-inf="${x.i.id}"><span class="mdc-pos">${x.f ? k + 1 : "–"}</span>${avatar(x.i)}<span class="mdc-rank-nome">${esc(x.i.nome)}${x.atr ? `<small class="mdc-vermelho">${x.atr} atrasada${x.atr > 1 ? "s" : ""}</small>` : `<small>${x.t ? `${x.f} de ${x.t} feitas` : "sem divulgações no mês"}</small>`}</span><span class="mdc-rank-barra"><i style="width:${x.pct}%;background:${esc(x.i.cor)}"></i></span><b>${x.t ? x.pct + "%" : "–"}</b></button>`).join("") || `<p class="mdc-vazio-p">Sem influencers ativas.</p>`;
        rk.querySelectorAll("[data-inf]").forEach((b) => b.onclick = () => { st.fichaInf = b.dataset.inf; irPara("influencers"); });
      }
      el.querySelector("[data-prox]").innerHTML = prox.slice(0, 5).map((e) => cartaoMiniEvento(e)).join("") || `<p class="mdc-vazio-p">Nenhuma data cadastrada.</p>`;
      ligarMiniEventos(el);
    }

    function cartaoMiniEvento(e) {
      const d = dt(e.inicio), n = diasAte(e.inicio);
      return `<button class="mdc-mini-ev" data-ev="${e.id}"><span class="mdc-data-bloco"><b>${d.getDate()}</b><small>${MESES[d.getMonth()].slice(0, 3)}</small></span>
        <span class="mdc-mini-txt"><b>${esc(e.nome)}</b><span>${plat(e.plataforma)}${e.confirmado ? "" : `<span class="mdc-tag prev">previsão</span>`}</span></span>
        <span class="mdc-falta">${n > 1 ? `<b>${n}</b>dias` : `<b class="pq">${esc(faltaTxt(n))}</b>`}</span></button>`;
    }
    function ligarMiniEventos(el) {
      el.querySelectorAll("[data-ev]").forEach((b) => b.onclick = () => { st.aberto[b.dataset.ev] = true; irPara("campanhas"); setTimeout(() => raiz.querySelector("#mdc-ev-" + b.dataset.ev)?.scrollIntoView({ block: "center", behavior: "smooth" }), 60); });
    }

    // linha compacta (Visão geral, ficha da influencer)
    function linhaAcao(a) {
      const i = inf(a.influencer_id), e = estagio(a);
      const div = document.createElement("div");
      div.className = "mdc-linha est-" + e;
      div.innerHTML = `
        <button class="mdc-check${a.feito ? " ok" : ""}" ${podeMarcar(a) ? "" : "disabled"} aria-label="${a.feito ? "Desmarcar" : "Dar o check"}">${IC.check}</button>
        ${equipe() ? avatar(i) : ""}
        <span class="mdc-linha-txt"><b>${esc(a.titulo)}</b><span>${equipe() ? esc(i.nome) + " · " : ""}${esc(PLAT[a.plataforma])}${a.formato ? " · " + esc(a.formato) : ""}${a.horario ? " · " + esc(a.horario) : ""}${e === "atrasada" ? ` · <i class="mdc-vermelho">${esc(faltaTxt(diasAte(a.data)))}</i>` : a.data !== st.hoje ? " · " + dataCurta(a.data) : ""}</span></span>
        <span class="mdc-seta">${IC.seta}</span>`;
      div.querySelector(".mdc-check").onclick = (ev) => { ev.stopPropagation(); if (podeMarcar(a)) a.feito ? marcar(a, false) : janelaCheck(a); };
      div.onclick = () => gaveta(a);
      return div;
    }

    // ---------- Aprovar (só a Mari): sugestões da semana; só depois do ok vão para o app delas ----------
    function segunda(d) { return somaDias(d, -((dt(d).getDay() + 6) % 7)); }
    const NOME_TIPO = { chamada: "Chamada de grupo", link: "Link do dia", reels: "Reels" };
    const paraZap = (a) => `*${a.titulo}*\n${diaLongo(a.data)}${a.horario ? " · " + a.horario : ""} · ${a.formato || ""}\n\n${a.descricao || ""}${a.link ? "\n\n" + a.link : ""}`;
    async function copiarTexto(t) { try { await navigator.clipboard.writeText(t); toast("Copiado. É só colar no WhatsApp."); } catch (e) { toast("Não deu para copiar."); } }
    function pAprovar(el) {
      if (!st.semana) st.semana = st.rasc.length ? segunda(st.rasc[0].data) : segunda(st.hoje);
      const ini = st.semana, fim = somaDias(ini, 6);
      const meu = (a) => a.data >= ini && a.data <= fim && (!st.fInf || a.influencer_id === st.fInf);
      const ras = st.rasc.filter(meu), ok = st.acoes.filter((a) => a.aprovado_em && meu(a));
      const dias = [0, 1, 2, 3, 4, 5, 6].map((n) => somaDias(ini, n));
      el.innerHTML = `
        <div class="mdc-filtros"><div class="mdc-pilulas"><button class="mdc-pil${!st.fInf ? " on" : ""}" data-finf="">Todas</button>${st.influencers.map((i) => `<button class="mdc-pil${st.fInf === i.id ? " on" : ""}" data-finf="${i.id}">${avatar(i)}${esc(i.nome.split(" ")[0])}</button>`).join("")}</div>
          <div class="mdc-ap-sem"><button class="mdc-btn ico" data-sem="-7" aria-label="Semana anterior">${IC.voltar}</button><b>${dataCurta(ini)} a ${dataCurta(fim)}</b><button class="mdc-btn ico" data-sem="7" aria-label="Próxima semana">${IC.seta}</button></div></div>
        <section class="mdc-bloco mdc-ap-topo"><div><h3>${ras.length ? `${ras.length} ${ras.length > 1 ? "roteiros esperando" : "roteiro esperando"} o seu <em>ok</em>` : ok.length ? "Semana <em>aprovada</em>" : "Semana sem <em>roteiros</em>"}</h3>
          <p>Elas só veem no aplicativo o que você aprovar.${ok.length ? ` Já enviados: ${ok.length}.` : ""}</p></div>
          <div class="mdc-ev-btns"><button class="mdc-btn" data-gerar>${IC.ia}Gerar sugestões da semana</button>${ras.length ? `<button class="mdc-btn escuro" data-todos>${IC.check}Aprovar e enviar ${ras.length > 1 ? "os " + ras.length : ""}</button>` : ""}</div></section>
        <section class="mdc-bloco mdc-ap-plano"><h3>Estratégia da <em>semana</em></h3><ol>${dias.map((d, k) => { const x = papelDo(d, k); return `<li${x[2] ? ' class="dupla"' : ""}><small>${DCURTO[k]} ${dataCurta(d)}</small><b>${esc(x[0])}</b><span>${esc(x[1])}</span></li>`; }).join("")}</ol>
          <details class="mdc-ap-regras"><summary>Minhas regras de roteiro</summary><p>A IA segue estas regras em todo roteiro das meninas. Mude quando quiser.</p><textarea class="mdc-in" rows="10">${esc(st.regras)}</textarea><button class="mdc-btn pq escuro" data-regras>Salvar regras</button></details></section>
        ${dias.map((d) => {
          const l = [...ras, ...ok].filter((a) => a.data === d).sort((x, y) => ["chamada", "reels", "link"].indexOf(x.tipo) - ["chamada", "reels", "link"].indexOf(y.tipo));
          return l.length ? `<h4 class="mdc-ap-dia">${esc(diaLongo(d))}</h4><div class="mdc-ap-grade">${l.map(cartaoAprovar).join("")}</div>` : "";
        }).join("")}`;
      el.querySelectorAll("[data-finf]").forEach((b) => b.onclick = () => { st.fInf = b.dataset.finf; gravar("mdc-finf", st.fInf); pAprovar(el); });
      el.querySelectorAll("[data-sem]").forEach((b) => b.onclick = () => { st.semana = somaDias(ini, Number(b.dataset.sem)); pAprovar(el); });
      el.querySelector("[data-regras]").onclick = async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        try { st.regras = (await api("regras_salvar", { texto: el.querySelector(".mdc-ap-regras textarea").value })).regras; toast("Regras salvas. Valem para os próximos roteiros."); } catch (e) { toast(e.message); }
        b.disabled = false;
      };
      const achar = (b) => st.rasc.concat(st.acoes).find((a) => a.id === b.closest("[data-ap]").dataset.ap);
      const enviar = async (ids, b) => {
        b.disabled = true;
        try { const r = await api("aprovar", { ids }); await carregar(); desenhar(); toast(`${r.acoes.length > 1 ? r.acoes.length + " enviados" : "Enviado"} para o aplicativo.${r.celulares ? "" : " Elas ainda não ativaram os avisos: mande também no WhatsApp."}`); }
        catch (e) { toast(e.message); b.disabled = false; }
      };
      const todos = el.querySelector("[data-todos]");
      if (todos) todos.onclick = async () => { if (await confirmar(`Enviar ${ras.length} ${ras.length > 1 ? "roteiros" : "roteiro"} para ${st.fInf ? inf(st.fInf).nome : "as meninas"}?`, { ok: "Enviar" })) enviar(ras.map((a) => a.id), todos); };
      el.querySelectorAll("[data-ok]").forEach((b) => b.onclick = () => enviar([achar(b).id], b));
      el.querySelectorAll("[data-ed]").forEach((b) => b.onclick = () => janelaAcao(achar(b)));
      el.querySelectorAll("[data-zap]").forEach((b) => b.onclick = () => copiarTexto(paraZap(achar(b))));
      el.querySelectorAll("[data-ref]").forEach((b) => b.onclick = async () => {
        const a = achar(b), pedido = window.painelDialogo ? await window.painelDialogo.texto("O que você quer mudar neste roteiro? (vazio = outra ideia)", "", { linhas: 3 }) : window.prompt("O que mudar?");
        if (pedido === null || pedido === undefined || pedido === false) return;
        b.disabled = true; b.textContent = "Refazendo…";
        try { const r = await api("roteiro_refazer", { id: a.id, pedido }); Object.assign(a, r.acao); st.apAberto = a.id; pAprovar(el); toast("Roteiro novo pronto."); } catch (e) { toast(e.message); b.disabled = false; b.textContent = "Refazer"; }
      });
      el.querySelector("[data-gerar]").onclick = async (ev) => {
        const b = ev.currentTarget, alvo = st.fInf ? [inf(st.fInf)] : st.influencers; b.disabled = true; let n = 0;
        try {
          for (const i of alvo) for (let t = 0, v = 0; v < 12; ) {
            b.textContent = `Escrevendo para ${i.nome.split(" ")[0]}…`;
            try { const g = await api("semana_gerar", { inicio: ini, influencer_id: i.id, aceitar: v > 5 }); n += g.criadas; v++; t = 0; if (!g.faltam) break; }
            catch (e) { if (e.status !== 429 || ++t > 5) throw e; b.textContent = "Esperando o limite da IA…"; await new Promise((z) => setTimeout(z, 25000)); }
          }
          toast(n ? n + " sugestões prontas para ler." : "Essa semana já está completa.");
        } catch (e) { toast(e.message); }
        await carregar(); if (st.parte === "aprovar") desenhar();
      };
    }
    const comLinks = (t) => t.replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
    const PAPEL = [["Dor", "Ela se reconhece no problema"], ["Grupo", "Chamada para o grupo"], ["Prova", "Print real de seguidora"], ["Alcance", "Reels para gente nova"], ["Desejo", "Resultado e venda"], ["Rotina", "Produto no uso real"], ["Escuta", "Caixinha de perguntas"]];
    const ehDupla = (d) => d.slice(5, 7) === d.slice(8, 10);
    function papelDo(d, k) {
      const num = (x) => Number(x.slice(8)) + "." + Number(x.slice(5, 7));
      if (ehDupla(somaDias(d, 1))) return ["Antecipação", `${num(somaDias(d, 1))} é amanhã`, 1];
      if (ehDupla(d)) return ["É o dia", `${num(d)}: correr e garantir`, 1];
      if (ehDupla(somaDias(d, -1))) return ["Ressaca", `Quem perdeu o ${num(somaDias(d, -1))}`, 1];
      return PAPEL[k];
    }
    function cartaoAprovar(a) {
      const i = inf(a.influencer_id), ras = a.aprovacao === "rascunho";
      const campo = (n) => ((a.descricao || "").match(new RegExp("^" + n + ": (.+)$", "m")) || [])[1] || "";
      const dor = campo("DOR QUE RESOLVE");
      return `<article class="mdc-ap${ras ? "" : " ok"}" data-ap="${a.id}" style="--cor:${esc(i.cor)}">
        <div class="mdc-ap-cab">${avatar(i)}<b>${esc(i.nome.split(" ")[0])}</b><span class="mdc-fmt${a.tipo === "reels" ? " reels" : ""}">${a.tipo === "reels" ? "REELS" : "STORY"}</span><span class="mdc-tag${a.tipo === "chamada" ? " prev" : ""}"${a.tipo === "reels" ? " hidden" : ""}>${esc(NOME_TIPO[a.tipo] || a.formato || "Divulgação")}</span>${ras ? "" : `<span class="mdc-tag ok">enviado</span>`}</div>
        <h5>${esc(a.titulo)}</h5>${dor ? `<p>${esc(dor)}</p>` : ""}
        <details${st.apAberto === a.id ? " open" : ""}><summary>Ler o roteiro</summary>${window.MDRoteiro?.html(a.descricao) || `<div class="mdc-ap-rot">${comLinks(esc(a.descricao || "Sem roteiro."))}</div>`}</details>
        <div class="mdc-ev-btns">${ras ? `<button class="mdc-btn pq escuro" data-ok>Aprovar e enviar</button><button class="mdc-btn pq" data-ed>Editar</button><button class="mdc-btn pq" data-ref>Refazer</button>` : `<button class="mdc-btn pq" data-zap>Copiar para o WhatsApp</button>`}</div></article>`;
    }

    // ---------- Pipeline ----------
    function pPipeline(el) {
      const lista = filtradas();
      const lim = somaDias(st.hoje, 30), ini = somaDias(st.hoje, -30);
      const col = { atrasada: [], hoje: [], proxima: [], feito: [] };
      for (const a of lista) {
        const e = estagio(a);
        if (e === "proxima" && a.data > lim) continue;
        if (e === "feito" && a.data < ini) continue;
        if (e === "atrasada" && a.data < somaDias(st.hoje, -60)) continue;
        col[e].push(a);
      }
      col.feito.sort((x, y) => (y.feito_em || y.data).localeCompare(x.feito_em || x.data));
      el.innerHTML = barraFiltros() + `<div class="mdc-pipe">${ESTAGIOS.map((s) => `
        <section class="mdc-coluna est-${s.id}" data-col="${s.id}">
          <header><span class="mdc-ponto"></span><b>${s.nome}</b><span class="mdc-cont">${col[s.id].length}</span></header>
          <small class="mdc-col-dica">${s.dica}</small>
          <div class="mdc-cards" data-cards="${s.id}">${col[s.id].length ? "" : `<div class="mdc-col-vazia">${s.id === "feito" ? "Arraste para cá para dar o check" : "Nada aqui"}</div>`}</div>
          ${s.id === "proxima" && equipe() ? `<button class="mdc-add" data-add>${IC.mais}Adicionar</button>` : ""}
        </section>`).join("")}</div>`;
      ligarFiltros(el, () => pPipeline(el));
      for (const s of ESTAGIOS) { const box = el.querySelector(`[data-cards="${s.id}"]`); col[s.id].forEach((a) => box.appendChild(cartao(a))); }
      el.querySelector("[data-add]")?.addEventListener("click", () => janelaAcao({ data: somaDias(st.hoje, 1), influencer_id: st.fInf }));
      // arrastar para Feitas = check; tirar de Feitas = desfaz
      el.querySelectorAll(".mdc-coluna").forEach((c) => {
        c.addEventListener("dragover", (ev) => { if (st.arrastando) { ev.preventDefault(); c.classList.add("alvo"); } });
        c.addEventListener("dragleave", () => c.classList.remove("alvo"));
        c.addEventListener("drop", (ev) => {
          ev.preventDefault(); c.classList.remove("alvo");
          const a = st.acoes.find((x) => x.id === st.arrastando); st.arrastando = null;
          if (!a || !podeMarcar(a)) return;
          if (c.dataset.col === "feito" && !a.feito) janelaCheck(a);
          else if (c.dataset.col !== "feito" && a.feito) marcar(a, false);
        });
      });
    }

    function cartao(a) {
      const i = inf(a.influencer_id), ev = a.evento_id && evPorId(a.evento_id), e = estagio(a);
      const d = document.createElement("article");
      d.className = "mdc-card est-" + e; d.draggable = podeMarcar(a);
      d.innerHTML = `
        <div class="mdc-card-topo">${plat(a.plataforma)}${a.formato ? `<span class="mdc-tag">${esc(a.formato)}</span>` : ""}
          <button class="mdc-check pq${a.feito ? " ok" : ""}" ${podeMarcar(a) ? "" : "disabled"} aria-label="${a.feito ? "Desmarcar" : "Dar o check"}">${IC.check}</button></div>
        <b class="mdc-card-tit">${esc(a.titulo)}</b>
        ${ev ? `<span class="mdc-tag prev">${esc(ev.nome)}</span>` : ""}
        <div class="mdc-card-pe">${equipe() ? `${avatar(i)}<span>${esc(i.nome.split(" ")[0])}</span>` : ""}
          <span class="mdc-card-data${e === "atrasada" ? " mdc-vermelho" : ""}">${IC.cal}${dataCurta(a.data)}${a.horario ? " · " + esc(a.horario) : ""}</span></div>
        ${a.feito && a.comentario ? `<p class="mdc-card-com">“${esc(a.comentario)}”</p>` : ""}`;
      d.querySelector(".mdc-check").onclick = (ev) => { ev.stopPropagation(); if (podeMarcar(a)) a.feito ? marcar(a, false) : janelaCheck(a); };
      d.onclick = () => gaveta(a);
      d.addEventListener("dragstart", () => { st.arrastando = a.id; d.classList.add("arrastando"); });
      d.addEventListener("dragend", () => d.classList.remove("arrastando"));
      return d;
    }

    // ---------- Lista ----------
    function pLista(el) {
      let l = filtradas();
      if (st.fStatus) l = l.filter((a) => estagio(a) === st.fStatus);
      const { col, asc } = st.ordem;
      const val = (a) => col === "inf" ? inf(a.influencer_id).nome : col === "status" ? estagio(a) : col === "plat" ? a.plataforma : col === "titulo" ? a.titulo : a.data + (a.horario || "");
      l = l.slice().sort((x, y) => (asc ? 1 : -1) * String(val(x)).localeCompare(String(val(y))));
      const th = (k, t) => `<th><button data-ord="${k}">${t}${col === k ? (asc ? " ↑" : " ↓") : ""}</button></th>`;
      el.innerHTML = barraFiltros() + `
        <div class="mdc-lista-topo"><select class="mdc-sel" data-fst><option value="">Todos os status</option><option value="atrasada">Atrasadas</option><option value="hoje">Hoje</option><option value="proxima">Planejadas</option><option value="feito">Feitas</option></select><small>${l.length} divulgaç${l.length === 1 ? "ão" : "ões"}</small></div>
        <div class="mdc-tabela-box"><table class="mdc-tabela"><thead><tr><th class="c"></th>${equipe() ? th("inf", "Influencer") : ""}${th("titulo", "Divulgação")}${th("plat", "Plataforma")}<th>Formato</th>${th("data", "Data")}${th("status", "Status")}<th>Campanha</th></tr></thead><tbody></tbody></table></div>`;
      ligarFiltros(el, () => pLista(el));
      const fs = el.querySelector("[data-fst]"); fs.value = st.fStatus; fs.onchange = () => { st.fStatus = fs.value; pLista(el); };
      el.querySelectorAll("[data-ord]").forEach((b) => b.onclick = () => { const k = b.dataset.ord; st.ordem = { col: k, asc: st.ordem.col === k ? !st.ordem.asc : true }; pLista(el); });
      const tb = el.querySelector("tbody");
      if (!l.length) tb.innerHTML = `<tr><td colspan="8" class="mdc-vazio-p">Nenhuma divulgação com esses filtros.</td></tr>`;
      for (const a of l) {
        const i = inf(a.influencer_id), e = estagio(a), ev = a.evento_id && evPorId(a.evento_id);
        const tr = document.createElement("tr"); tr.className = "est-" + e;
        tr.innerHTML = `<td class="c"><button class="mdc-check pq${a.feito ? " ok" : ""}" ${podeMarcar(a) ? "" : "disabled"}>${IC.check}</button></td>
          ${equipe() ? `<td><span class="mdc-quem">${avatar(i)}${esc(i.nome)}</span></td>` : ""}
          <td class="mdc-td-tit">${esc(a.titulo)}${a.comentario ? `<small>“${esc(a.comentario)}”</small>` : ""}</td><td>${plat(a.plataforma)}</td><td>${esc(a.formato || "-")}</td>
          <td class="mdc-td-data">${dataCurta(a.data)}${a.horario ? " · " + esc(a.horario) : ""}</td><td><span class="mdc-status est-${e}">${NOME_EST[e]}</span></td><td>${ev ? esc(ev.nome) : "-"}</td>`;
        tr.querySelector(".mdc-check").onclick = (x) => { x.stopPropagation(); if (podeMarcar(a)) a.feito ? marcar(a, false) : janelaCheck(a); };
        tr.onclick = () => gaveta(a);
        tb.appendChild(tr);
      }
    }

    // ---------- Influencers ----------
    function statsDe(i) {
      const l = st.acoes.filter((a) => a.influencer_id === i.id);
      const passadas = l.filter((a) => a.data <= st.hoje);
      const feitas = l.filter((a) => a.feito);
      const atr = l.filter((a) => estagio(a) === "atrasada");
      const prox = l.filter((a) => !a.feito && a.data >= st.hoje).sort((x, y) => x.data.localeCompare(y.data));
      const ult = feitas.filter((a) => a.feito_em).sort((x, y) => y.feito_em.localeCompare(x.feito_em))[0];
      const pct = passadas.length ? Math.round((passadas.filter((a) => a.feito).length / passadas.length) * 100) : 0;
      return { l, feitas, atr, prox, ult, pct, passadas };
    }
    function pInfluencers(el) {
      if (st.fichaInf && st.influencers.some((i) => i.id === st.fichaInf)) return fichaInfluencer(el, inf(st.fichaInf));
      el.innerHTML = `<div class="mdc-infs">${st.influencers.map((i) => {
        const s = statsDe(i);
        return `<button class="mdc-inf-card" data-inf="${i.id}" style="--cor:${esc(i.cor)}">
          <div class="mdc-inf-topo">${avatar(i, true)}<div><b>${esc(i.nome)}</b><small>${esc(i.instagram || "Influencer")}</small></div>
            <span class="mdc-saude ${!s.l.length ? "neutra" : s.atr.length ? "ruim" : s.pct >= 80 || !s.passadas.length ? "boa" : "media"}">${s.atr.length ? s.atr.length + " atrasada" + (s.atr.length > 1 ? "s" : "") : s.l.length ? "em dia" : "sem planos"}</span></div>
          <div class="mdc-inf-nums"><span><b>${s.passadas.length ? s.pct + "%" : "–"}</b>entrega</span><span><b>${s.feitas.length}</b>feitas</span><span><b>${s.prox.length}</b>planejadas</span></div>
          <div class="mdc-barra"><i style="width:${s.pct}%;background:${esc(i.cor)}"></i></div>
          <div class="mdc-inf-pe"><span>Próxima: <b>${s.prox[0] ? dataCurta(s.prox[0].data) + " · " + esc(s.prox[0].titulo) : "nada planejado"}</b></span>
          <span>Último check: <b>${s.ult ? quando(s.ult.feito_em) : "-"}</b></span></div>
        </button>`;
      }).join("") || `<div class="mdc-vazio">Nenhuma influencer ativa.</div>`}</div>`;
      el.querySelectorAll("[data-inf]").forEach((b) => b.onclick = () => { st.fichaInf = b.dataset.inf; pInfluencers(el); });
    }
    function fichaInfluencer(el, i) {
      const s = statsDe(i);
      const hist = s.l.filter((a) => a.feito || a.comentario).sort((x, y) => (y.feito_em || y.data).localeCompare(x.feito_em || x.data)).slice(0, 20);
      el.innerHTML = `
        <button class="mdc-link mdc-voltar" data-voltar>${IC.voltar}Todas as influencers</button>
        <div class="mdc-ficha" style="--cor:${esc(i.cor)}">
          <aside class="mdc-bloco mdc-ficha-lado">
            ${avatar(i, true)}<h3>${esc(i.nome)}</h3><small>${esc(i.instagram || "")}</small>
            <div class="mdc-inf-nums col"><span><b>${s.pct}%</b>taxa de entrega</span><span><b>${s.feitas.length}</b>divulgações feitas</span><span><b class="${s.atr.length ? "mdc-vermelho" : ""}">${s.atr.length}</b>atrasadas</span><span><b>${s.prox.length}</b>planejadas</span></div>
            <div class="mdc-ficha-btns"><button class="mdc-btn escuro" data-nova-inf>${IC.mais}Divulgação para ela</button>${equipe() ? `<button class="mdc-btn" data-editar-inf>${IC.lapis}Editar dados</button>` : ""}</div>
          </aside>
          <div class="mdc-col">
            <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Próximas <em>divulgações</em></h3></div><div class="mdc-linhas" data-prox></div></section>
            ${s.atr.length ? `<section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Sem <em>check</em></h3></div><div class="mdc-linhas" data-atr></div></section>` : ""}
            <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3><em>Histórico</em></h3></div><ol class="mdc-timeline">${hist.map((a) => `<li class="${a.feito ? "ok" : ""}"><span class="mdc-tl-ponto"></span><div><b>${esc(a.titulo)}</b><small>${esc(PLAT[a.plataforma])} · ${dataCurta(a.data)}${a.feito ? " · check " + (a.feito_em ? quando(a.feito_em) : "") + (a.feito_por ? " por " + esc(a.feito_por) : "") : ""}${a.link_postado ? ` · <a href="${esc(a.link_postado)}" target="_blank" rel="noopener">ver post</a>` : ""}</small>${a.comentario ? `<p>“${esc(a.comentario)}”</p>` : ""}</div></li>`).join("") || `<li class="vazio">Ainda sem checks.</li>`}</ol></section>
          </div>
        </div>`;
      el.querySelector("[data-voltar]").onclick = () => { st.fichaInf = null; pInfluencers(el); };
      el.querySelector("[data-nova-inf]").onclick = () => janelaAcao({ data: st.hoje, influencer_id: i.id });
      el.querySelector("[data-editar-inf]")?.addEventListener("click", () => janelaInfluencer(i));
      const px = el.querySelector("[data-prox]"); px.innerHTML = s.prox.length ? "" : `<p class="mdc-vazio-p">Nada planejado.</p>`;
      s.prox.slice(0, 8).forEach((a) => px.appendChild(linhaAcao(a)));
      const at = el.querySelector("[data-atr]"); if (at) s.atr.forEach((a) => at.appendChild(linhaAcao(a)));
    }

    // ---------- Calendário ----------
    function pCalendario(el) {
      const [y, m] = st.mes.split("-").map(Number);
      const prim = `${y}-${p2(m)}-01`;
      const ini = somaDias(prim, -((dt(prim).getDay() + 6) % 7));
      const lista = filtradas();
      let cel = "";
      for (let k = 0; k < 42; k++) {
        const dia = somaDias(ini, k);
        if (k >= 35 && dia.slice(5, 7) !== p2(m)) break;
        const doDia = lista.filter((a) => a.data === dia);
        const evs = st.eventos.filter((e) => e.inicio <= dia && (e.fim || e.inicio) >= dia && (!st.fPlat || e.plataforma === st.fPlat || e.plataforma === "geral"));
        cel += `<div class="mdc-dia${dia.slice(5, 7) !== p2(m) ? " fora" : ""}${dia === st.hoje ? " hoje" : ""}" data-dia="${dia}">
          <span class="mdc-dia-n">${Number(dia.slice(8))}</span>
          ${evs.map((e) => `<button class="mdc-dia-ev ${esc(e.plataforma)}" data-ev="${e.id}" title="${esc(e.nome)}">${esc(e.nome)}</button>`).join("")}
          ${doDia.slice(0, 3).map((a) => `<button class="mdc-chip est-${estagio(a)}" data-ac="${a.id}" style="--cor:${esc(inf(a.influencer_id).cor)}">${a.feito ? "✓ " : ""}${equipe() ? esc(inf(a.influencer_id).nome.split(" ")[0]) + ": " : ""}${esc(a.titulo)}</button>`).join("")}
          ${doDia.length > 3 ? `<button class="mdc-mais" data-maisdia="${dia}">+${doDia.length - 3}</button>` : ""}
        </div>`;
      }
      el.innerHTML = barraFiltros(false) + `
        <div class="mdc-cal-nav"><button class="mdc-btn ico" data-m="-1" aria-label="Mês anterior">${IC.voltar}</button><h3>${MESES[m - 1]} <em>${y}</em></h3><button class="mdc-btn ico" data-m="1" aria-label="Próximo mês">${IC.seta}</button><button class="mdc-btn pq" data-mhoje>Hoje</button></div>
        <div class="mdc-cal"><div class="mdc-cal-sem">${DCURTO.map((d) => `<span>${d}</span>`).join("")}</div><div class="mdc-cal-grade">${cel}</div></div>`;
      ligarFiltros(el, () => pCalendario(el));
      el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => { const d = new Date(y, m - 1 + Number(b.dataset.m), 1); st.mes = d.getFullYear() + "-" + p2(d.getMonth() + 1); pCalendario(el); });
      el.querySelector("[data-mhoje]").onclick = () => { st.mes = st.hoje.slice(0, 7); pCalendario(el); };
      el.querySelectorAll("[data-ac]").forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); gaveta(st.acoes.find((a) => a.id === b.dataset.ac)); });
      el.querySelectorAll(".mdc-dia [data-ev]").forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); st.aberto[b.dataset.ev] = true; irPara("campanhas"); setTimeout(() => raiz.querySelector("#mdc-ev-" + b.dataset.ev)?.scrollIntoView({ block: "center" }), 60); });
      el.querySelectorAll("[data-maisdia]").forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); janelaDia(b.dataset.maisdia); });
      el.querySelectorAll("[data-dia]").forEach((c) => c.onclick = () => { if (equipe()) janelaAcao({ data: c.dataset.dia, influencer_id: st.fInf }); else janelaDia(c.dataset.dia); });
    }
    function janelaDia(dia) {
      const l = filtradas().filter((a) => a.data === dia);
      const d = janela(`${esc(diaLongo(dia))}`, `<div class="mdc-linhas" data-l></div>`, equipe() ? `<button class="mdc-btn escuro" data-n type="button">${IC.mais}Nova neste dia</button>` : "");
      const box = d.querySelector("[data-l]"); box.innerHTML = l.length ? "" : `<p class="mdc-vazio-p">Nada neste dia.</p>`;
      l.forEach((a) => { const x = linhaAcao(a); x.addEventListener("click", () => d.close()); box.appendChild(x); });
      d.querySelector("[data-n]")?.addEventListener("click", () => { d.close(); janelaAcao({ data: dia, influencer_id: st.fInf }); });
    }

    // ---------- Campanhas ----------
    function pCampanhas(el) {
      const lista = st.eventos.filter((e) => (st.verPassadas || (e.fim || e.inicio) >= st.hoje) && (!st.fPlat || e.plataforma === st.fPlat || e.plataforma === "geral"));
      el.innerHTML = `
        <div class="mdc-filtros">
          <div class="mdc-pilulas">${[["", "Todas"], ["shopee", "Shopee"], ["mercadolivre", "Mercado Livre"]].map(([k, t]) => `<button class="mdc-pil${st.fPlat === k ? " on" : ""}" data-p="${k}">${t}</button>`).join("")}</div>
          <label class="mdc-pil"><input type="checkbox" data-pass ${st.verPassadas ? "checked" : ""}>Mostrar as que passaram</label>
          ${equipe() ? `<button class="mdc-btn" data-novo-ev style="margin-left:auto">${IC.mais}Nova data</button>` : ""}
        </div>
        <p class="mdc-nota"><span class="mdc-tag prev">previsão</span> data provável, ainda sem anúncio da plataforma. Confirme na comunicação da Shopee ou do Mercado Livre e marque como confirmada. Os avisos chegam no celular com antecedência.</p>
        <div data-lista></div>`;
      el.querySelectorAll("[data-p]").forEach((b) => b.onclick = () => { st.fPlat = b.dataset.p; pCampanhas(el); });
      el.querySelector("[data-pass]").onchange = (x) => { st.verPassadas = x.target.checked; pCampanhas(el); };
      el.querySelector("[data-novo-ev]")?.addEventListener("click", () => janelaEvento({}));
      const box = el.querySelector("[data-lista]");
      if (!lista.length) { box.innerHTML = `<div class="mdc-vazio">Nenhuma data por aqui.</div>`; return; }
      let mesAtual = "", grade;
      for (const e of lista) {
        const mm = e.inicio.slice(0, 7);
        if (mm !== mesAtual) { mesAtual = mm; const h = document.createElement("h3"); h.className = "mdc-mes-tit"; h.innerHTML = `${MESES[Number(mm.slice(5)) - 1]} <em>${mm.slice(0, 4)}</em>`; box.appendChild(h); grade = document.createElement("div"); grade.className = "mdc-evs"; box.appendChild(grade); }
        grade.appendChild(cartaoEvento(e));
      }
    }
    function cartaoEvento(e) {
      const n = diasAte(e.inicio), d = dt(e.inicio);
      const ligadas = st.acoes.filter((a) => a.evento_id === e.id);
      const quem = [...new Set(ligadas.map((a) => a.influencer_id))].map(inf);
      const box = document.createElement("article"); box.className = "mdc-ev" + (st.aberto[e.id] ? " aberto" : ""); box.id = "mdc-ev-" + e.id;
      box.innerHTML = `
        <button class="mdc-ev-cab"><span class="mdc-data-bloco ${esc(e.plataforma)}"><b>${d.getDate()}</b><small>${MESES[d.getMonth()].slice(0, 3)}</small></span>
          <span class="mdc-mini-txt"><b>${esc(e.nome)}</b><span>${plat(e.plataforma)}${e.fim ? `<span class="mdc-tag">até ${dataCurta(e.fim)}</span>` : ""}${e.confirmado ? `<span class="mdc-tag ok">confirmada</span>` : `<span class="mdc-tag prev">previsão</span>`}</span></span>
          <span class="mdc-falta">${n > 1 ? `<b>${n}</b>dias` : `<b class="pq">${esc(faltaTxt(n))}</b>`}</span></button>
        <div class="mdc-ev-resumo">${quem.length ? `<span class="mdc-avs">${quem.map((i) => avatar(i)).join("")}</span><small>${ligadas.length} divulgaç${ligadas.length === 1 ? "ão" : "ões"} planejada${ligadas.length === 1 ? "" : "s"}</small>` : `<small>Nenhuma divulgação planejada ainda</small>`}</div>
        <div class="mdc-ev-corpo">
          ${e.descricao ? `<p>${esc(e.descricao)}</p>` : ""}
          <small class="mdc-rot">Ideias de conteúdo</small>
          <ul class="mdc-ideias">${(e.ideias || []).map((x) => `<li>${esc(x)}</li>`).join("") || `<li>Sem ideias ainda.</li>`}</ul>
          <small class="mdc-nota">Avisos: ${(e.avisar_dias || []).slice().sort((a, b) => b - a).map((x) => x + (x === 1 ? " dia" : " dias")).join(", ")} antes e no dia.</small>
          <div class="mdc-ev-btns"><button class="mdc-btn amarelo" data-ia>${IC.ia}Mais ideias com IA</button>
            ${equipe() ? `<button class="mdc-btn" data-plan>${IC.mais}Planejar para todas</button><button class="mdc-btn" data-ed>${IC.lapis}Editar</button>` : ""}</div>
        </div>`;
      box.querySelector(".mdc-ev-cab").onclick = () => { st.aberto[e.id] = !st.aberto[e.id]; box.classList.toggle("aberto", !!st.aberto[e.id]); };
      box.querySelector("[data-ia]").onclick = async (x) => {
        const b = x.currentTarget; b.disabled = true; b.textContent = "Pensando…";
        try { const r = await api("ideias", { id: e.id }); e.ideias = r.ideias; st.aberto[e.id] = true; toast(r.novas.length + " ideias novas."); box.replaceWith(cartaoEvento(e)); }
        catch (er) { toast(er.message); b.disabled = false; b.innerHTML = IC.ia + "Mais ideias com IA"; }
      };
      box.querySelector("[data-plan]")?.addEventListener("click", () => janelaAcao({ data: n > 0 ? e.inicio : st.hoje, evento_id: e.id, plataforma: e.plataforma === "geral" ? "shopee" : e.plataforma, titulo: "Divulgação " + e.nome, descricao: (e.ideias || [])[0] || "", todas: true }));
      box.querySelector("[data-ed]")?.addEventListener("click", () => janelaEvento(e));
      return box;
    }

    // ---------- Acessos (só a Mari) ----------
    async function pAcessos(el) {
      el.innerHTML = `<p class="mdc-nota">Cada pessoa entra pelo próprio link, sem senha. A influencer vê só o cronograma dela; a agência vê e edita tudo. Quem tiver o link entra: se vazar, troque.</p>
        <div class="mdc-duas">
          <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3>Links de <em>acesso</em></h3></div><div data-acessos><p class="mdc-vazio-p">Carregando…</p></div>
            <div class="mdc-ev-btns" style="margin-top:12px"><select class="mdc-sel" data-quem><option value="agencia">Agência (vê e edita tudo)</option>${st.influencers.map((i) => `<option value="${i.id}">${esc(i.nome)}</option>`).join("")}</select><button class="mdc-btn" data-criar>${IC.mais}Criar link</button></div></section>
          <section class="mdc-bloco"><div class="mdc-bloco-cab"><h3><em>Influencers</em></h3><button class="mdc-link" data-nova-inf>+ Nova</button></div><div class="mdc-linhas" data-infs></div></section>
        </div>`;
      const ib = el.querySelector("[data-infs]");
      ib.innerHTML = st.influencers.map((i) => `<button class="mdc-linha" data-inf="${i.id}">${avatar(i)}<span class="mdc-linha-txt"><b>${esc(i.nome)}</b><span>${esc(i.instagram || "sem @")}</span></span><span class="mdc-seta">${IC.lapis}</span></button>`).join("");
      ib.querySelectorAll("[data-inf]").forEach((b) => b.onclick = () => janelaInfluencer(inf(b.dataset.inf)));
      el.querySelector("[data-nova-inf]").onclick = () => janelaInfluencer({});
      el.querySelector("[data-criar]").onclick = async () => {
        const v = el.querySelector("[data-quem]").value;
        try { await api("acesso_criar", v === "agencia" ? { papel: "agencia", nome: "Agência MD" } : { papel: "influencer", influencer_id: v }); st.acessos = null; pAcessos(el); toast("Link criado."); } catch (e) { toast(e.message); }
      };
      try { if (!st.acessos) st.acessos = (await api("acessos")).acessos; } catch (e) { el.querySelector("[data-acessos]").innerHTML = `<p>${esc(e.message)}</p>`; return; }
      const link = (t) => location.origin + "/md/?k=" + t;
      const box = el.querySelector("[data-acessos]");
      box.innerHTML = st.acessos.map((a) => {
        const i = a.influencer_id ? inf(a.influencer_id) : { nome: a.nome, cor: "#3a271c" };
        return `<div class="mdc-acesso${a.ativo ? "" : " off"}">${avatar(i)}<div class="mdc-linha-txt"><b>${esc(a.nome)}</b><span>${a.papel === "agencia" ? "Agência" : "Influencer"} · ${a.ultimo_acesso ? "abriu " + esc(new Date(a.ultimo_acesso).toLocaleDateString("pt-BR")) : "ainda não abriu"}${a.ativo ? "" : " · desligado"}</span></div>
          <div class="mdc-acesso-btns"><button class="mdc-btn ico" title="Copiar link" data-copiar="${a.id}">${IC.copiar}</button><button class="mdc-btn ico" title="Copiar mensagem pronta" data-msg="${a.id}">${IC.msg}</button><button class="mdc-btn pq" data-trocar="${a.id}">Trocar</button><button class="mdc-btn pq${a.ativo ? " perigo" : ""}" data-ativo="${a.id}">${a.ativo ? "Desligar" : "Ligar"}</button></div></div>`;
      }).join("") || `<p class="mdc-vazio-p">Nenhum link ainda.</p>`;
      const achar = (id) => st.acessos.find((a) => a.id === id);
      const copiar = async (t) => { try { await navigator.clipboard.writeText(t); toast("Copiado."); } catch (e) { window.prompt("Copie:", t); } };
      box.querySelectorAll("[data-copiar]").forEach((b) => b.onclick = () => copiar(link(achar(b.dataset.copiar).token)));
      box.querySelectorAll("[data-msg]").forEach((b) => b.onclick = () => {
        const a = achar(b.dataset.msg), pn = a.nome.split(" ")[0];
        copiar(a.papel === "agencia"
          ? `Oi! Este é o link do CRM de divulgação dos marketplaces (Shopee e Mercado Livre) das meninas: ${link(a.token)}\nLá vocês veem o pipeline de todas, os checks do que já foi feito, a ficha de cada influencer e as campanhas que estão chegando. Dá para instalar no celular e ativar os avisos (aba "Avisos no celular").`
          : `Oi, ${pn}! Este é o seu link de divulgação da Shopee e do Mercado Livre: ${link(a.token)}\nLá você vê o seu cronograma, dá o check quando postar e recebe ideias de conteúdo para as campanhas. Adicione à Tela de Início e ative os avisos (aba "Avisos no celular") para ser lembrada com antecedência. O link é só seu, não compartilhe.`);
      });
      box.querySelectorAll("[data-trocar]").forEach((b) => b.onclick = async () => {
        if (!(await confirmar("Trocar o link? O antigo para de funcionar e os avisos do celular precisam ser ativados de novo.", { ok: "Trocar" }))) return;
        try { await api("acesso_trocar", { id: b.dataset.trocar }); st.acessos = null; pAcessos(el); toast("Link trocado. Mande o novo."); } catch (e) { toast(e.message); }
      });
      box.querySelectorAll("[data-ativo]").forEach((b) => b.onclick = async () => {
        const a = achar(b.dataset.ativo);
        try { await api("acesso_ativo", { id: a.id, ativo: !a.ativo }); a.ativo = !a.ativo; pAcessos(el); } catch (e) { toast(e.message); }
      });
    }

    // ---------- gaveta (ficha da divulgação) ----------
    function gaveta(a) {
      const i = inf(a.influencer_id), e = estagio(a), ev = a.evento_id && evPorId(a.evento_id);
      const d = document.createElement("dialog"); d.className = "mdc-gaveta"; semZoom(d);
      d.innerHTML = `<div class="mdc-gav-in">
        <header class="mdc-gav-cab"><span class="mdc-status est-${e}">${NOME_EST[e]}</span><button class="mdc-btn ico" data-x aria-label="Fechar">${IC.fechar}</button></header>
        <h3 class="mdc-gav-tit">${esc(a.titulo)}</h3>
        <div class="mdc-gav-quem">${avatar(i)}<span><b>${esc(i.nome)}</b><small>${esc(diaLongo(a.data))}${a.horario ? " · " + esc(a.horario) : ""}</small></span></div>
        <dl class="mdc-campos"><div><dt>Plataforma</dt><dd>${plat(a.plataforma)}</dd></div><div><dt>Formato</dt><dd>${esc(a.formato || "-")}</dd></div>
          <div><dt>Campanha</dt><dd>${ev ? esc(ev.nome) : "-"}</dd></div><div><dt>Quando</dt><dd>${esc(faltaTxt(diasAte(a.data)))}</dd></div></dl>
        ${window.MDRoteiro?.html(a.descricao) || (a.descricao ? `<div class="mdc-gav-sec"><small class="mdc-rot">Orientações</small><p>${comLinks(esc(a.descricao))}</p></div>` : "")}
        ${a.link ? `<a class="mdc-btn" href="${esc(a.link)}" target="_blank" rel="noopener">${IC.link}Abrir o produto</a>` : ""}
        <div class="mdc-gav-sec"><small class="mdc-rot">Atividade</small><ol class="mdc-timeline">
          ${a.feito ? `<li class="ok"><span class="mdc-tl-ponto"></span><div><b>Check${a.feito_por ? " de " + esc(a.feito_por) : ""}</b><small>${a.feito_em ? quando(a.feito_em) : ""}${a.link_postado ? ` · <a href="${esc(a.link_postado)}" target="_blank" rel="noopener">ver post</a>` : ""}</small>${a.comentario ? `<p>“${esc(a.comentario)}”</p>` : ""}</div></li>` : a.comentario ? `<li><span class="mdc-tl-ponto"></span><div><b>Comentário</b><p>“${esc(a.comentario)}”</p></div></li>` : ""}
          ${a.criado_em ? `<li><span class="mdc-tl-ponto"></span><div><b>Planejada</b><small>${quando(a.criado_em)}</small></div></li>` : ""}
        </ol></div>
        <footer class="mdc-gav-pe">
          ${podeMarcar(a) ? (a.feito ? `<button class="mdc-btn" data-desf>Desfazer o check</button>` : `<button class="mdc-btn escuro" data-check>${IC.check}Dar o check</button>`) + `<button class="mdc-btn" data-com>Comentar</button>` : ""}
          ${equipe() ? `<button class="mdc-btn" data-ed>${IC.lapis}Editar</button><button class="mdc-btn" data-dup>Duplicar</button>` : ""}
        </footer></div>`;
      document.body.appendChild(d);
      d.addEventListener("close", () => d.remove());
      d.addEventListener("click", (x) => { if (x.target === d) d.close(); });
      d.querySelector("[data-x]").onclick = () => d.close();
      d.querySelector("[data-check]")?.addEventListener("click", () => { d.close(); janelaCheck(a); });
      d.querySelector("[data-desf]")?.addEventListener("click", () => { d.close(); marcar(a, false); });
      d.querySelector("[data-com]")?.addEventListener("click", () => { d.close(); janelaCheck(a, true); });
      d.querySelector("[data-ed]")?.addEventListener("click", () => { d.close(); janelaAcao(a); });
      d.querySelector("[data-dup]")?.addEventListener("click", () => { d.close(); const c = { ...a }; delete c.id; c.influencer_id = ""; janelaAcao(c); });
      d.showModal();
    }

    async function marcar(a, feito, extra = {}) {
      try { const r = await api("acao_marcar", { id: a.id, feito, ...extra }); Object.assign(a, r.acao); toast(feito ? "Check feito!" : extra.comentario !== undefined ? "Salvo." : "Check desfeito."); desenhar(); }
      catch (e) { toast(e.message); }
    }

    // ---------- janelas ----------
    // o painel usa html{zoom:.85} no computador (css/jovial.css): a janela desfaz o zoom para ocupar a tela certa
    function semZoom(d) { const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1; if (z !== 1) d.style.zoom = String(1 / z); }
    function janela(titulo, corpo, pe) {
      const d = document.createElement("dialog"); d.className = "mdc-janela"; semZoom(d);
      d.innerHTML = `<form method="dialog"><header class="mdc-jan-cab"><h3>${titulo}</h3><button class="mdc-btn ico" value="x" aria-label="Fechar">${IC.fechar}</button></header>
        <div class="mdc-jan-corpo">${corpo}</div><footer class="mdc-jan-pe">${pe}</footer></form>`;
      document.body.appendChild(d);
      d.addEventListener("close", () => d.remove());
      d.showModal();
      return d;
    }
    function janelaCheck(a, soComentario) {
      const d = janela(soComentario ? "Comen<em>tário</em>" : "Dar o <em>check</em>", `
        <p class="mdc-jan-sub"><b>${esc(a.titulo)}</b><br>${esc(PLAT[a.plataforma])} · ${dataCurta(a.data)}</p>
        <label class="mdc-campo"><span>Link do post (opcional)</span><input class="mdc-in" name="link" type="url" placeholder="https://" value="${esc(a.link_postado || "")}"></label>
        <label class="mdc-campo"><span>Comentário para a assessoria (opcional)</span><textarea class="mdc-in" name="com" rows="3" placeholder="Ex.: postei nos Stories às 20h e muita gente pediu o link">${esc(a.comentario || "")}</textarea></label>`,
        `<button class="mdc-btn" value="x">Cancelar</button><button class="mdc-btn escuro" type="button" data-ok>${soComentario ? "Salvar" : IC.check + "Feito"}</button>`);
      d.querySelector("[data-ok]").onclick = () => {
        const extra = { comentario: d.querySelector("[name=com]").value, link_postado: d.querySelector("[name=link]").value };
        d.close(); marcar(a, soComentario ? a.feito : true, extra);
      };
    }
    function janelaAcao(a) {
      const novo = !a.id;
      const evs = st.eventos.filter((e) => (e.fim || e.inicio) >= somaDias(st.hoje, -30));
      const d = janela(novo ? "Nova <em>divulgação</em>" : "Editar <em>divulgação</em>", `
        <div class="mdc-campo"><span>${novo ? "Influencers (cria uma para cada)" : "Influencer"}</span>
          <div class="mdc-multi">${st.influencers.map((i) => `<label><input type="${novo ? "checkbox" : "radio"}" name="inf" value="${i.id}" ${a.influencer_id === i.id || (novo && a.todas) ? "checked" : ""}>${avatar(i)}${esc(i.nome)}</label>`).join("")}</div></div>
        <label class="mdc-campo"><span>O que divulgar</span><input class="mdc-in" name="titulo" maxlength="160" placeholder="Ex.: Stories com os achadinhos de cozinha" value="${esc(a.titulo || "")}"></label>
        <div class="mdc-g3">
          <label class="mdc-campo"><span>Plataforma</span><select class="mdc-in" name="plat"><option value="shopee">Shopee</option><option value="mercadolivre">Mercado Livre</option><option value="ambas">As duas</option></select></label>
          <label class="mdc-campo"><span>Data</span><input class="mdc-in" type="date" name="data" value="${esc(a.data || st.hoje)}"></label>
          <label class="mdc-campo"><span>Horário</span><input class="mdc-in" type="time" name="hora" value="${esc(a.horario || "")}"></label>
        </div>
        <div class="mdc-g2">
          <label class="mdc-campo"><span>Formato</span><select class="mdc-in" name="formato"><option value="">-</option>${FORMATOS.map((f) => `<option>${f}</option>`).join("")}</select></label>
          <label class="mdc-campo"><span>Campanha</span><select class="mdc-in" name="evento"><option value="">Nenhuma</option>${evs.map((e) => `<option value="${e.id}">${esc(e.nome)} (${dataCurta(e.inicio)})</option>`).join("")}</select></label>
        </div>
        <label class="mdc-campo"><span>Orientações, roteiro ou ideia</span><textarea class="mdc-in" name="desc" rows="4">${esc(a.descricao || "")}</textarea></label>
        <label class="mdc-campo"><span>Link do produto ou da loja</span><input class="mdc-in" name="link" type="url" placeholder="https://" value="${esc(a.link || "")}"></label>
        ${novo ? `<label class="mdc-campo"><span>Repetir</span><select class="mdc-in" name="rep"><option value="0">Não repetir</option><option value="7">Toda semana, por 4 semanas</option><option value="14">A cada 2 semanas, 4 vezes</option></select></label>` : ""}`,
        `${novo ? "" : `<button class="mdc-btn perigo esq" type="button" data-excluir>${IC.lixo}Excluir</button>`}<button class="mdc-btn" value="x">Cancelar</button><button class="mdc-btn escuro" type="button" data-salvar>Salvar</button>`);
      const q = (n) => d.querySelector(`[name=${n}]`);
      q("plat").value = a.plataforma || "shopee"; q("formato").value = a.formato || ""; q("evento").value = a.evento_id || "";
      q("evento").onchange = () => { const ev = evPorId(q("evento").value); if (ev && !q("titulo").value) q("titulo").value = "Divulgação " + ev.nome; if (ev && ev.plataforma !== "geral") q("plat").value = ev.plataforma; };
      d.querySelector("[data-salvar]").onclick = async () => {
        const infs = [...d.querySelectorAll("[name=inf]:checked")].map((x) => x.value);
        const base = { plataforma: q("plat").value, data: q("data").value, horario: q("hora").value, formato: q("formato").value, evento_id: q("evento").value || null, titulo: q("titulo").value.trim(), descricao: q("desc").value, link: q("link").value.trim() };
        if (!infs.length) return toast("Escolha pelo menos uma influencer.");
        if (!base.data || !base.titulo) return toast("Preencha a data e o que divulgar.");
        const rep = Number(q("rep")?.value || 0);
        const datas = rep ? [0, 1, 2, 3].map((k) => somaDias(base.data, k * rep)) : [base.data];
        const lista = novo ? infs.flatMap((id) => datas.map((dd) => ({ ...base, data: dd, influencer_id: id }))) : [{ ...base, id: a.id, influencer_id: infs[0] }];
        const b = d.querySelector("[data-salvar]"); b.disabled = true; b.textContent = "Salvando…";
        try {
          const r = await api("acao_salvar", { acoes: lista });
          for (const s of r.acoes) { const k = st.acoes.findIndex((x) => x.id === s.id); if (k >= 0) st.acoes[k] = s; else st.acoes.push(s); }
          await carregar();
          d.close(); toast(r.acoes.length > 1 ? r.acoes.length + " divulgações criadas." : "Salvo."); desenhar();
        } catch (e) { toast(e.message); b.disabled = false; b.textContent = "Salvar"; }
      };
      d.querySelector("[data-excluir]")?.addEventListener("click", async () => {
        if (!(await confirmar("Excluir esta divulgação?", { ok: "Excluir", perigo: true }))) return;
        try { await api("acao_excluir", { id: a.id }); await carregar(); d.close(); toast("Excluída."); desenhar(); } catch (e) { toast(e.message); }
      });
    }
    function janelaEvento(e) {
      const novo = !e.id;
      const d = janela(novo ? "Nova <em>data</em>" : "Editar <em>data</em>", `
        <label class="mdc-campo"><span>Nome</span><input class="mdc-in" name="nome" maxlength="120" value="${esc(e.nome || "")}" placeholder="Ex.: Shopee 3.3"></label>
        <div class="mdc-g3">
          <label class="mdc-campo"><span>Plataforma</span><select class="mdc-in" name="plat"><option value="shopee">Shopee</option><option value="mercadolivre">Mercado Livre</option><option value="geral">Todas (sazonal)</option></select></label>
          <label class="mdc-campo"><span>Começa</span><input class="mdc-in" type="date" name="ini" value="${esc(e.inicio || "")}"></label>
          <label class="mdc-campo"><span>Termina</span><input class="mdc-in" type="date" name="fim" value="${esc(e.fim || "")}"></label>
        </div>
        <div class="mdc-g2">
          <label class="mdc-campo"><span>Tipo</span><select class="mdc-in" name="tipo"><option value="campanha">Campanha da plataforma</option><option value="sazonal">Data sazonal</option><option value="evento">Evento</option></select></label>
          <label class="mdc-campo"><span>Avisar quantos dias antes</span><input class="mdc-in" name="avisar" value="${esc((e.avisar_dias || [14, 7, 1]).join(", "))}"></label>
        </div>
        <label class="mdc-check-linha"><input type="checkbox" name="conf" ${e.confirmado ? "checked" : ""}>Data confirmada pela plataforma</label>
        <label class="mdc-campo"><span>Regras e observações</span><textarea class="mdc-in" name="desc" rows="3">${esc(e.descricao || "")}</textarea></label>
        <label class="mdc-campo"><span>Ideias de conteúdo (uma por linha)</span><textarea class="mdc-in" name="ideias" rows="6">${esc((e.ideias || []).join("\n"))}</textarea></label>`,
        `${novo ? "" : `<button class="mdc-btn perigo esq" type="button" data-excluir>${IC.lixo}Excluir</button>`}<button class="mdc-btn" value="x">Cancelar</button><button class="mdc-btn escuro" type="button" data-salvar>Salvar</button>`);
      const q = (n) => d.querySelector(`[name=${n}]`);
      q("plat").value = e.plataforma || "shopee"; q("tipo").value = e.tipo || "campanha";
      d.querySelector("[data-salvar]").onclick = async () => {
        const item = { id: e.id, nome: q("nome").value.trim(), plataforma: q("plat").value, inicio: q("ini").value, fim: q("fim").value || null, tipo: q("tipo").value, confirmado: q("conf").checked, descricao: q("desc").value,
          ideias: q("ideias").value.split("\n").map((x) => x.trim()).filter(Boolean), avisar_dias: q("avisar").value.split(/[^\d]+/).map(Number).filter((x) => x > 0) };
        if (!item.nome || !item.inicio) return toast("Preencha o nome e a data.");
        try {
          const r = await api("evento_salvar", { item });
          const k = st.eventos.findIndex((x) => x.id === r.evento.id); if (k >= 0) st.eventos[k] = r.evento; else st.eventos.push(r.evento);
          st.eventos.sort((x, y) => x.inicio.localeCompare(y.inicio)); d.close(); toast("Salvo."); desenhar();
        } catch (er) { toast(er.message); }
      };
      d.querySelector("[data-excluir]")?.addEventListener("click", async () => {
        if (!(await confirmar("Excluir esta data? As divulgações ligadas a ela continuam.", { ok: "Excluir", perigo: true }))) return;
        try { await api("evento_excluir", { id: e.id }); st.eventos = st.eventos.filter((x) => x.id !== e.id); d.close(); toast("Excluída."); desenhar(); } catch (er) { toast(er.message); }
      });
    }
    function janelaInfluencer(i) {
      const d = janela(i.id ? "Editar <em>influencer</em>" : "Nova <em>influencer</em>", `
        <label class="mdc-campo"><span>Nome</span><input class="mdc-in" name="nome" value="${esc(i.nome || "")}"></label>
        <div class="mdc-g2"><label class="mdc-campo"><span>Instagram</span><input class="mdc-in" name="ig" placeholder="@" value="${esc(i.instagram || "")}"></label>
        <label class="mdc-campo"><span>Cor</span><input class="mdc-in cor" type="color" name="cor" value="${esc(i.cor || "#a87058")}"></label></div>
        <label class="mdc-campo"><span>Sobre ela, para os roteiros (rotina, casa, jeito de falar, produtos que já tem)</span><textarea class="mdc-in" name="estilo" rows="4">${esc(i.estilo || "")}</textarea></label>
        ${i.id ? `<label class="mdc-check-linha"><input type="checkbox" name="ativo" ${i.ativo !== false ? "checked" : ""}>Ativa (desmarque para tirar do CRM sem apagar o histórico)</label>` : ""}`,
        `<button class="mdc-btn" value="x">Cancelar</button><button class="mdc-btn escuro" type="button" data-salvar>Salvar</button>`);
      d.querySelector("[data-salvar]").onclick = async () => {
        const q = (n) => d.querySelector(`[name=${n}]`);
        const item = { id: i.id, nome: q("nome").value.trim(), instagram: q("ig").value.trim(), cor: q("cor").value, estilo: q("estilo").value.trim(), ativo: i.id ? q("ativo").checked : true, ordem: i.ordem ?? st.influencers.length + 1 };
        try { await api("influencer_salvar", { item }); d.close(); st.acessos = null; await carregar(); toast("Salvo."); desenhar(); } catch (e) { toast(e.message); }
      };
    }

    // ---------- início ----------
    const inicio = (async () => {
      raiz.innerHTML = `<div class="mdc"><p class="mdc-carregando">Carregando…</p></div>`;
      await carregar();
      desenhar();
    })();
    return {
      pronto: inicio,
      recarregar: async () => { if (document.querySelector("dialog.mdc-janela[open],dialog.mdc-gaveta[open]")) return; await carregar(); desenhar(); },
      irPara,
      estado: st,
    };
  }

  window.MDCRM = { montar };
})();
