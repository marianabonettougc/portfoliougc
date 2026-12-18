/* =========================================================
   MD · Marketplaces, APP DAS INFLUENCERS (window.MDApp).
   Aberto pelo js/md.js quando o link (?k=) é de uma influencer. Feito para o celular:
   abas embaixo (Hoje, Agenda, Datas, Eu), check com um toque, folhas que sobem de baixo,
   puxar para atualizar, número de pendências no ícone do app, últimos dados guardados no
   aparelho (abre na hora e funciona sem internet só para ver). A agência e a Mari continuam
   no CRM (js/md-crm.js). Estilos em css/md-app.css (classes .mda-*).
   ========================================================= */
(function () {
  const PLAT = { shopee: "Shopee", mercadolivre: "Mercado Livre", ambas: "Shopee e Mercado Livre", geral: "Todas as plataformas" };
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const MES3 = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const D3 = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const d0 = (s) => new Date(s + "T12:00:00");
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const soma = (s, n) => { const d = d0(s); d.setDate(d.getDate() + n); return iso(d); };
  const dif = (a, b) => Math.round((d0(b) - d0(a)) / 864e5);
  const ic = (p) => `<svg class="ic" viewBox="0 0 24 24">${p}</svg>`;
  const IC = {
    hoje: ic('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>'),
    agenda: ic('<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2"/>'),
    datas: ic('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    eu: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    copiar: ic('<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
    abrir: ic('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
    sino: ic('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    celular: ic('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
    x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
    atualizar: ic('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
    ia: ic('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>'),
    chat: ic('<path d="M4 5h16v11H9l-5 4z"/>'),
  };
  const iniciais = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

  function montar(raiz, opc) {
    const api = opc.api;
    const CHAVE = "mda-cache-" + (opc.chave || "x");
    const st = { eu: null, inf: null, acoes: [], eventos: [], hoje: iso(new Date()), aba: "hoje", seg: "proximas", dia: null, aberto: {}, carregando: false, offline: !navigator.onLine };
    try { st.aba = localStorage.getItem("mda-aba") || "hoje"; } catch (e) { /* */ }
    const hash = location.hash.replace("#", "");
    if (hash === "cronograma" || hash === "agenda") st.aba = "agenda";
    if (hash === "datas") st.aba = "datas";
    if (hash === "hoje") st.aba = "hoje";

    raiz.innerHTML = `<div class="mda">
      <header class="mda-topo"><div class="mda-topo-in"><span class="mda-marca">MD · <i>Marketplaces</i></span>
        <button class="mda-topo-acao" data-atualizar aria-label="Atualizar">${IC.atualizar}</button><span class="mda-av" data-av></span></div></header>
      <div class="mda-offline" data-off hidden>Sem internet. Mostrando o que já estava no celular.</div>
      <div class="mda-ptr" data-ptr></div>
      <main class="mda-corpo" data-corpo>${esqueleto()}</main>
      <nav class="mda-nav"><div class="mda-nav-in">
        ${[["hoje", "Hoje"], ["agenda", "Agenda"], ["datas", "Datas"], ["eu", "Eu"]].map(([id, n]) => `<button data-aba="${id}"><span class="ic-box">${IC[id]}</span>${n}<i class="badge" data-badge="${id}" hidden></i></button>`).join("")}
      </div></nav>
      <div class="mda-toast" data-toast></div></div>`;
    const $ = (s) => raiz.querySelector(s);
    const corpo = $("[data-corpo]");
    const pos = {};

    function esqueleto() { return `<div class="mda-esq" style="height:70px;width:60%"></div><div class="mda-esq" style="height:100px;margin-top:18px"></div><div class="mda-esq" style="height:76px;margin-top:22px"></div><div class="mda-esq" style="height:76px;margin-top:10px"></div>`; }
    let tt;
    function toast(m) { const t = $("[data-toast]"); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2600); }
    const vibrar = (n = 12) => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) { /* */ } };
    const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    // ---------- dados ----------
    function aplicar(d) {
      st.eu = d.eu; st.inf = (d.influencers || [])[0] || { nome: d.eu?.nome, cor: "#a87058" };
      st.acoes = (d.acoes || []).filter((a) => !st.eu?.influencer_id || a.influencer_id === st.eu.influencer_id);
      st.eventos = d.eventos || []; st.hoje = d.hoje || iso(new Date());
    }
    try { const c = JSON.parse(localStorage.getItem(CHAVE) || "null"); if (c?.eu) { aplicar(c); desenhar(); } } catch (e) { /* */ }

    async function carregar(manual) {
      if (st.carregando) return; st.carregando = true;
      $("[data-atualizar]").classList.add("gira");
      try {
        const d = await api("dados");
        if (d.eu?.papel !== "influencer") { st.carregando = false; return opc.naoInfluencer && opc.naoInfluencer(d); }
        aplicar(d); st.offline = false;
        try { localStorage.setItem(CHAVE, JSON.stringify({ ...d, salvo: Date.now() })); } catch (e) { /* */ }
        desenhar();
        if (manual) toast("Atualizado.");
      } catch (e) {
        if (e.status === 401) { st.carregando = false; return opc.sair && opc.sair(e.message); }
        if (!navigator.onLine || e instanceof TypeError) { st.offline = true; if (!st.eu) corpo.innerHTML = `<div class="mda-vazio" style="margin-top:30px">Sem internet agora. Abra de novo quando tiver sinal.</div>`; }
        else toast(e.message || "Não deu para atualizar.");
        desenharOff();
      } finally { st.carregando = false; $("[data-atualizar]").classList.remove("gira"); }
    }
    function desenharOff() { $("[data-off]").hidden = !st.offline; }
    addEventListener("online", () => { st.offline = false; desenharOff(); carregar(); });
    addEventListener("offline", () => { st.offline = true; desenharOff(); });

    // ---------- contas ----------
    const atrasadas = () => st.acoes.filter((a) => !a.feito && a.data < st.hoje).sort((a, b) => a.data.localeCompare(b.data));
    const deHoje = () => st.acoes.filter((a) => a.data === st.hoje).sort(ordemHora);
    const ordemHora = (a, b) => (a.data + (a.horario || "99")).localeCompare(b.data + (b.horario || "99"));
    const evento = (id) => st.eventos.find((e) => e.id === id);
    function rotuloDia(s) {
      const n = dif(st.hoje, s);
      if (n === 0) return "Hoje"; if (n === 1) return "Amanhã"; if (n === -1) return "Ontem";
      const d = d0(s); return DIAS[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()];
    }
    const pendentes = () => atrasadas().length + deHoje().filter((a) => !a.feito).length;

    // ---------- cartão de divulgação ----------
    function cartao(a, mostrarDia) {
      const atras = !a.feito && a.data < st.hoje;
      const ev = a.evento_id && evento(a.evento_id);
      const det = [];
      if (atras) det.push(`<span class="q">${dif(a.data, st.hoje) === 1 ? "era ontem" : "era " + rotuloDia(a.data).toLowerCase()}</span>`);
      else if (mostrarDia) det.push(rotuloDia(a.data));
      if (a.horario) det.push(a.horario.slice(0, 5));
      det.push(PLAT[a.plataforma] || "");
      if (a.formato) det.push(esc(a.formato));
      if (ev) det.push(`<span class="c">${esc(ev.nome)}</span>`);
      return `<article class="mda-tar ${a.feito ? "feito" : ""} ${atras ? "atras" : ""}" data-id="${a.id}">
        <span class="mda-tar-plat p-${a.plataforma}"></span>
        <div class="mda-tar-txt"><b>${esc(a.titulo)}</b><small>${det.join("<span>·</span>")}</small></div>
        <button class="mda-chk" data-chk="${a.id}" aria-label="${a.feito ? "Desfazer o check" : "Marcar como feito"}">${IC.check}</button></article>`;
    }
    const lista = (arr, mostrarDia) => `<div class="mda-lista">${arr.map((a) => cartao(a, mostrarDia)).join("")}</div>`;

    // ---------- abas ----------
    function desenhar() {
      if (!st.eu) return;
      const nome = st.inf?.nome || st.eu.nome || "";
      const av = $("[data-av]"); av.textContent = iniciais(nome); av.style.background = st.inf?.cor || "#a87058";
      raiz.querySelectorAll("[data-aba]").forEach((b) => b.classList.toggle("on", b.dataset.aba === st.aba));
      const n = pendentes(); const bd = $("[data-badge=hoje]"); bd.hidden = !n; bd.textContent = n;
      try { if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (e) { /* */ }
      desenharOff();
      corpo.innerHTML = ({ hoje: abaHoje, agenda: abaAgenda, datas: abaDatas, eu: abaEu }[st.aba] || abaHoje)();
      ligarAba();
    }
    function irPara(aba) {
      pos[st.aba] = scrollY; st.aba = aba; try { localStorage.setItem("mda-aba", aba); } catch (e) { /* */ }
      desenhar(); scrollTo(0, pos[aba] || 0);
      history.replaceState(null, "", location.pathname + location.search + "#" + aba);
    }
    raiz.querySelectorAll("[data-aba]").forEach((b) => b.onclick = () => { vibrar(6); if (b.dataset.aba === st.aba) return scrollTo({ top: 0, behavior: "smooth" }); irPara(b.dataset.aba); });
    $("[data-atualizar]").onclick = () => carregar(true);

    function abaHoje() {
      const nome = (st.inf?.nome || "").split(" ")[0];
      const d = d0(st.hoje);
      const mes = st.hoje.slice(0, 7);
      const doMes = st.acoes.filter((a) => a.data.slice(0, 7) === mes);
      const feitas = doMes.filter((a) => a.feito).length;
      const pct = doMes.length ? Math.round((feitas / doMes.length) * 100) : 0;
      const at = atrasadas(), hj = deHoje();
      const prox = st.acoes.filter((a) => !a.feito && a.data > st.hoje && a.data <= soma(st.hoje, 7)).sort(ordemHora);
      const ev = st.eventos.filter((e) => (e.fim || e.inicio) >= st.hoje).sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
      const restam = hj.filter((a) => !a.feito).length;
      let avisos = "";
      let semInst = false; try { semInst = localStorage.getItem("mda-sem-instalar") === "1"; } catch (e) { /* */ }
      if (!instalado() && !semInst) avisos += `<div class="mda-aviso">${IC.celular}<div><b>Coloque na tela de início</b>Fica como um app, com os avisos no celular.</div><button class="mda-btn escuro" data-instalar>Como</button><button class="fechar" data-sem-instalar aria-label="Agora não">${IC.x}</button></div>`;
      else if (opc.avisos?.suporta && opc.avisos.permissao() === "default") avisos += `<div class="mda-aviso">${IC.sino}<div><b>Ative os avisos</b>Você fica sabendo das campanhas antes e do que tem para postar.</div><button class="mda-btn escuro" data-ativar>Ativar</button></div>`;
      const anel = 2 * Math.PI * 28;
      return `<section class="mda-ola"><small>${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}</small>
          <h1>Oi, <em>${esc(nome)}</em></h1>
          <p>${at.length ? `Tem ${at.length} ${at.length === 1 ? "divulgação atrasada" : "divulgações atrasadas"}. Bora colocar em dia?` : restam ? `Hoje ${restam === 1 ? "tem 1 divulgação" : "tem " + restam + " divulgações"} para postar.` : hj.length ? "Tudo de hoje feito. Arrasou!" : "Nada para postar hoje."}</p></section>
        ${avisos}
        <div class="mda-prog"><div class="mda-anel"><svg viewBox="0 0 68 68"><circle cx="34" cy="34" r="28" stroke="rgba(255,255,255,.16)" stroke-width="7" fill="none"/><circle cx="34" cy="34" r="28" stroke="#FCEEA8" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="${anel}" stroke-dashoffset="${anel * (1 - pct / 100)}"/></svg><b>${pct}%</b></div>
          <div class="mda-prog-txt"><b>${feitas} de ${doMes.length} feitas</b><span>no cronograma de ${MESES[d.getMonth()]}</span></div></div>
        ${at.length ? `<section class="mda-sec"><div class="mda-sec-cab"><h2>Atra<em>sadas</em></h2><span class="n">${at.length}</span></div>${lista(at)}</section>` : ""}
        <section class="mda-sec"><div class="mda-sec-cab"><h2>Para <em>hoje</em></h2>${hj.length ? `<span class="n">${hj.length - restam}/${hj.length}</span>` : ""}</div>
          ${hj.length ? lista(hj) : `<div class="mda-vazio">Nada no cronograma de hoje.</div>`}</section>
        <section class="mda-sec"><div class="mda-sec-cab"><h2>Próximos <em>dias</em></h2><button class="mais" data-ir="agenda">Ver agenda</button></div>
          ${prox.length ? lista(prox, true) : `<div class="mda-vazio">Nada nos próximos 7 dias por enquanto.</div>`}</section>
        ${ev ? `<section class="mda-sec"><div class="mda-sec-cab"><h2>Próxima <em>campanha</em></h2><button class="mais" data-ir="datas">Todas</button></div>${cartaoEvento(ev)}</section>` : ""}`;
    }

    function abaAgenda() {
      const ini = soma(st.hoje, -7), dias = [];
      for (let i = 0; i < 43; i++) dias.push(soma(ini, i));
      const faixa = dias.map((s) => {
        const as = st.acoes.filter((a) => a.data === s);
        const cls = !as.length ? "" : as.every((a) => a.feito) ? "ok" : s < st.hoje ? "atras" : "tem";
        const d = d0(s);
        return `<button data-dia="${s}" class="${s === st.hoje ? "hoje" : ""} ${s === st.dia ? "esc" : ""}"><small>${D3[d.getDay()]}</small><b>${d.getDate()}</b><i class="${cls}"></i></button>`;
      }).join("");
      let arr;
      if (st.dia) arr = st.acoes.filter((a) => a.data === st.dia);
      else if (st.seg === "feitas") arr = st.acoes.filter((a) => a.feito).sort((a, b) => b.data.localeCompare(a.data));
      else if (st.seg === "tudo") arr = [...st.acoes].sort(ordemHora);
      else arr = st.acoes.filter((a) => !a.feito).sort(ordemHora);
      if (!st.dia && st.seg === "feitas") arr = arr.slice(0, 60);
      const grupos = {};
      arr.forEach((a) => { const k = !st.dia && st.seg === "proximas" && a.data < st.hoje ? "atrasadas" : a.data; (grupos[k] = grupos[k] || []).push(a); });
      const chaves = Object.keys(grupos).sort((a, b) => a === "atrasadas" ? -1 : b === "atrasadas" ? 1 : st.seg === "feitas" ? b.localeCompare(a) : a.localeCompare(b));
      const corpoLista = chaves.length ? chaves.map((k) => `<div class="mda-dia"><h4 class="${k === st.hoje ? "hoje" : ""}">${k === "atrasadas" ? "Atrasadas" : esc(rotuloDia(k))}</h4>${lista(grupos[k].sort(ordemHora), k === "atrasadas")}</div>`).join("")
        : `<div class="mda-vazio" style="margin-top:12px">${st.dia ? "Nada marcado nesse dia." : st.seg === "feitas" ? "Nenhum check ainda." : "Nada pela frente por enquanto."}</div>`;
      return `<section class="mda-ola"><small>Seu cronograma</small><h1>A<em>genda</em></h1></section>
        <div class="mda-faixa" data-faixa>${faixa}</div>
        ${st.dia ? `<div class="mda-filtro-dia">Mostrando ${esc(rotuloDia(st.dia).toLowerCase())}<button data-limpa-dia>Ver tudo</button></div>`
          : `<div class="mda-seg">${[["proximas", "Pendentes"], ["feitas", "Feitas"], ["tudo", "Tudo"]].map(([id, n]) => `<button data-seg="${id}" class="${st.seg === id ? "on" : ""}">${n}</button>`).join("")}</div>`}
        <div style="margin-top:12px">${corpoLista}</div>`;
    }

    function cartaoEvento(e) {
      const n = dif(st.hoje, e.inicio), fim = e.fim || e.inicio;
      const falta = n > 0 ? `<b>${n}</b><small>${n === 1 ? "dia" : "dias"}</small>` : st.hoje <= fim ? `<b style="font-size:15px">agora</b><small>acontecendo</small>` : "";
      const d = d0(e.inicio);
      const minhas = st.acoes.filter((a) => a.evento_id === e.id);
      return `<div class="mda-camp ${st.aberto[e.id] ? "aberto" : ""}" data-ev="${e.id}">
        <button class="mda-camp-cab" data-abre-ev="${e.id}"><span class="mda-data"><b>${d.getDate()}</b><small>${MES3[d.getMonth()]}</small></span>
          <span class="mda-camp-txt"><b>${esc(e.nome)}</b><span class="mda-chips"><span class="mda-chip ${e.plataforma}">${e.plataforma === "geral" ? "Data do ano" : PLAT[e.plataforma]}</span>${e.confirmado ? "" : `<span class="mda-chip prev">previsão</span>`}${minhas.length ? `<span class="mda-chip">${minhas.length} sua${minhas.length > 1 ? "s" : ""}</span>` : ""}</span></span>
          <span class="mda-falta">${falta}</span></button>
        <div class="mda-camp-corpo">
          ${e.fim && e.fim !== e.inicio ? `<p><b>Vai até</b> ${esc(rotuloDia(e.fim).toLowerCase())}.</p>` : ""}
          ${e.descricao ? `<p>${esc(e.descricao)}</p>` : ""}
          ${e.confirmado ? "" : `<p style="font-size:12.5px;color:var(--s)">Data prevista. A assessoria confirma quando a plataforma anunciar.</p>`}
          ${(e.ideias || []).length ? `<ul class="mda-ideias">${e.ideias.map((x, i) => `<li><span>${esc(x)}</span><button data-copia-ideia="${e.id}|${i}" aria-label="Copiar ideia">${IC.copiar}</button></li>`).join("")}</ul>` : `<p style="color:var(--s)">Ainda sem ideias para essa data.</p>`}
          <button class="mda-btn largo" data-mais-ideias="${e.id}">${IC.ia}Mais ideias com IA</button>
        </div></div>`;
    }
    function abaDatas() {
      const vem = st.eventos.filter((e) => (e.fim || e.inicio) >= st.hoje).sort((a, b) => a.inicio.localeCompare(b.inicio));
      const porMes = {};
      vem.forEach((e) => { const k = e.inicio.slice(0, 7); (porMes[k] = porMes[k] || []).push(e); });
      return `<section class="mda-ola"><small>Shopee, Mercado Livre e datas do ano</small><h1>Cam<em>panhas</em></h1><p>Toque numa data para ver as ideias de conteúdo.</p></section>
        ${Object.keys(porMes).map((k) => { const [a, m] = k.split("-"); return `<section class="mda-sec"><div class="mda-sec-cab"><h2>${MESES[+m - 1][0].toUpperCase() + MESES[+m - 1].slice(1)}${a !== st.hoje.slice(0, 4) ? " " + a : ""}</h2></div><div class="mda-lista">${porMes[k].map(cartaoEvento).join("")}</div></section>`; }).join("") || `<div class="mda-vazio" style="margin-top:18px">Nenhuma data cadastrada.</div>`}`;
    }

    function abaEu() {
      const i = st.inf || {};
      const feitas = st.acoes.filter((a) => a.feito);
      const d30 = st.acoes.filter((a) => a.data <= st.hoje && a.data > soma(st.hoje, -30));
      const taxa = d30.length ? Math.round((d30.filter((a) => a.feito).length / d30.length) * 100) + "%" : "-";
      const mes = st.hoje.slice(0, 7);
      const perm = opc.avisos?.suporta ? opc.avisos.permissao() : "nao";
      const hist = [...feitas].sort((a, b) => String(b.feito_em || b.data).localeCompare(String(a.feito_em || a.data))).slice(0, 10);
      return `<div class="mda-perfil"><span class="mda-av" style="background:${esc(i.cor || "#a87058")}">${iniciais(i.nome)}</span>
          <div><h1>${esc(i.nome || st.eu.nome)}</h1><small>${esc(i.instagram || "Influencer da MD")}</small></div></div>
        <div class="mda-nums"><div class="mda-num"><b>${feitas.filter((a) => a.data.slice(0, 7) === mes).length}</b><small>feitas neste mês</small></div>
          <div class="mda-num"><b>${taxa}</b><small>entregues nos últimos 30 dias</small></div>
          <div class="mda-num"><b>${feitas.length}</b><small>checks no total</small></div></div>
        <div class="mda-cartao"><h3>Avisos no <em>celular</em></h3>
          <p>As campanhas chegam com antecedência e com uma ideia de conteúdo, e você recebe o que tem para postar hoje e amanhã.</p>
          ${perm === "nao" ? `<p style="color:var(--t)">${ios && !instalado() ? "No iPhone, primeiro coloque o app na tela de início (passo a passo abaixo) e abra por lá." : "Este navegador não recebe avisos. No iPhone use o Safari; no Android, o Chrome."}</p>`
            : perm === "denied" ? `<p style="color:var(--r)">Os avisos foram bloqueados. Libere nas configurações do celular (Notificações) e volte aqui.</p>`
            : `<div class="linha">${perm === "granted" ? `<span class="mda-chip" style="background:var(--v2);color:var(--v);align-self:center">Ativado</span><button class="mda-btn" data-testar>Mandar um teste</button>` : `<button class="mda-btn escuro" data-ativar>${IC.sino}Ativar avisos</button>`}</div>`}
        </div>
        ${instalado() ? "" : `<div class="mda-cartao"><h3>Instalar o <em>app</em></h3>${passosInstalar()}</div>`}
        <section class="mda-sec"><div class="mda-sec-cab"><h2>Últimos <em>checks</em></h2></div>${hist.length ? lista(hist, true) : `<div class="mda-vazio">Seus checks aparecem aqui.</div>`}</section>
        <button class="mda-sair" data-sair>Sair deste aparelho</button>`;
    }
    function passosInstalar() {
      const android = window.__mdInstalar ? `<button class="mda-btn escuro largo" data-instalar-agora style="margin-top:12px">${IC.celular}Instalar agora</button>` : "";
      if (ios) return `<ol class="mda-passos"><li>Abra este link no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li><li>Role e toque em <b>Adicionar à Tela de Início</b>.</li><li>Abra pelo ícone novo e ative os avisos.</li></ol>`;
      return `${android}<ol class="mda-passos" style="margin-top:12px"><li>No Chrome, toque nos <b>três pontinhos</b>.</li><li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li><li>Abra pelo ícone novo e ative os avisos.</li></ol>`;
    }

    // ---------- toques ----------
    function ligarAba() {
      corpo.querySelectorAll("[data-ir]").forEach((b) => b.onclick = () => irPara(b.dataset.ir));
      corpo.querySelectorAll(".mda-tar").forEach((el) => el.onclick = (ev) => { if (ev.target.closest("[data-chk]")) return; const a = st.acoes.find((x) => x.id === el.dataset.id); if (a) folhaDetalhe(a); });
      corpo.querySelectorAll("[data-chk]").forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); const a = st.acoes.find((x) => x.id === b.dataset.chk); if (!a) return; a.feito ? desfazer(a) : folhaCheck(a); });
      corpo.querySelectorAll("[data-abre-ev]").forEach((b) => b.onclick = () => { const id = b.dataset.abreEv; st.aberto[id] = !st.aberto[id]; b.parentElement.classList.toggle("aberto", st.aberto[id]); });
      corpo.querySelectorAll("[data-copia-ideia]").forEach((b) => b.onclick = () => { const [id, i] = b.dataset.copiaIdeia.split("|"); copiar(evento(id)?.ideias?.[+i]); });
      corpo.querySelectorAll("[data-mais-ideias]").forEach((b) => b.onclick = async () => {
        if (st.offline) return toast("Sem internet agora.");
        b.disabled = true; b.innerHTML = IC.ia + "Pensando nas ideias...";
        try { const e = evento(b.dataset.maisIdeias); const r = await api("ideias", { id: e.id }); e.ideias = r.ideias; st.aberto[e.id] = true; const n = (r.novas || []).length; toast(n === 1 ? "1 ideia nova." : n + " ideias novas."); desenhar(); }
        catch (e) { toast(e.message); b.disabled = false; b.innerHTML = IC.ia + "Mais ideias com IA"; }
      });
      corpo.querySelectorAll("[data-dia]").forEach((b) => b.onclick = () => { st.dia = st.dia === b.dataset.dia ? null : b.dataset.dia; const x = $("[data-faixa]").scrollLeft; desenhar(); $("[data-faixa]").scrollLeft = x; });
      corpo.querySelector("[data-limpa-dia]")?.addEventListener("click", () => { const x = $("[data-faixa]").scrollLeft; st.dia = null; desenhar(); $("[data-faixa]").scrollLeft = x; });
      corpo.querySelectorAll("[data-seg]").forEach((b) => b.onclick = () => { st.seg = b.dataset.seg; const x = $("[data-faixa]").scrollLeft; desenhar(); $("[data-faixa]").scrollLeft = x; });
      const fx = $("[data-faixa]");
      if (fx && !fx.dataset.pos) { const h = fx.querySelector(".hoje"); if (h) fx.scrollLeft = h.offsetLeft - 16 - 54; fx.dataset.pos = "1"; }
      corpo.querySelector("[data-instalar]")?.addEventListener("click", folhaInstalar);
      corpo.querySelector("[data-sem-instalar]")?.addEventListener("click", () => { try { localStorage.setItem("mda-sem-instalar", "1"); } catch (e) { /* */ } desenhar(); });
      corpo.querySelector("[data-instalar-agora]")?.addEventListener("click", instalarAgora);
      corpo.querySelectorAll("[data-ativar]").forEach((b) => b.onclick = async () => { b.disabled = true; try { await opc.avisos.ativar(); toast("Pronto! Os avisos vão chegar neste celular."); } catch (e) { toast(e.message || "Não deu para ativar."); } desenhar(); });
      corpo.querySelector("[data-testar]")?.addEventListener("click", async () => { try { await opc.avisos.testar(); toast("Teste enviado. Deve chegar em instantes."); } catch (e) { toast(e.message); } });
      corpo.querySelector("[data-sair]")?.addEventListener("click", async () => {
        const ok = window.painelDialogo ? await window.painelDialogo.confirmar("Sair deste aparelho? Para entrar de novo, abra o link que a assessoria mandou.", { ok: "Sair", perigo: true }) : true;
        if (ok) { try { localStorage.removeItem(CHAVE); } catch (e) { /* */ } opc.sair && opc.sair(); }
      });
    }
    async function instalarAgora() {
      const p = window.__mdInstalar; if (!p) return;
      p.prompt(); const r = await p.userChoice.catch(() => null); window.__mdInstalar = null;
      if (r?.outcome === "accepted") toast("Instalado! Abra pelo ícone novo."); desenhar();
    }
    async function copiar(t) {
      if (!t) return;
      try { await navigator.clipboard.writeText(t); toast("Copiado."); }
      catch (e) { const x = document.createElement("textarea"); x.value = t; document.body.appendChild(x); x.select(); document.execCommand("copy"); x.remove(); toast("Copiado."); }
    }

    // ---------- folhas ----------
    function folha(html, pe) {
      const d = document.createElement("dialog"); d.className = "mda-folha";
      d.innerHTML = `<div class="mda-folha-in"><div class="mda-alca" data-alca></div><div class="mda-folha-corpo">${html}</div>${pe ? `<div class="mda-folha-pe">${pe}</div>` : ""}</div>`;
      document.body.appendChild(d); d.showModal();
      d.addEventListener("close", () => d.remove());
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
      // arrastar para baixo fecha
      const alca = d.querySelector("[data-alca]"); let y0 = null, dy = 0;
      const ini = (e) => { y0 = e.touches[0].clientY; dy = 0; d.style.transition = "none"; };
      const mov = (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); d.style.transform = `translateY(${dy}px)`; };
      const fim = () => { if (y0 === null) return; y0 = null; d.style.transition = "transform .2s"; if (dy > 90) { d.style.transform = "translateY(100%)"; setTimeout(() => d.close(), 180); } else d.style.transform = ""; };
      alca.addEventListener("touchstart", ini, { passive: true }); alca.addEventListener("touchmove", mov, { passive: true }); alca.addEventListener("touchend", fim);
      const cab = d.querySelector(".mda-folha-corpo");
      cab.addEventListener("touchstart", (e) => { if (cab.scrollTop <= 0) ini(e); }, { passive: true });
      cab.addEventListener("touchmove", (e) => { if (y0 !== null && e.touches[0].clientY - y0 > 0 && cab.scrollTop <= 0) mov(e); else if (y0 !== null && e.touches[0].clientY < y0) { y0 = null; d.style.transform = ""; } }, { passive: true });
      cab.addEventListener("touchend", fim);
      return d;
    }
    function statusDe(a) {
      if (a.feito) return ["feito", "Feita"];
      if (a.data < st.hoje) return ["atras", "Atrasada"];
      if (a.data === st.hoje) return ["hoje", "Hoje"];
      const n = dif(st.hoje, a.data); return ["", n === 1 ? "Amanhã" : "Em " + n + " dias"];
    }
    function folhaDetalhe(a) {
      const [cls, txt] = statusDe(a);
      const ev = a.evento_id && evento(a.evento_id);
      const quando = rotuloDia(a.data) + (a.horario ? " · " + a.horario.slice(0, 5) : "");
      const d = folha(`<span class="mda-status ${cls}">${txt}</span>
        <h2>${esc(a.titulo)}</h2>
        <div class="mda-campos"><div><small>Quando</small><span>${esc(quando)}</span></div><div><small>Plataforma</small><span>${esc(PLAT[a.plataforma] || "")}</span></div>
          <div><small>Formato</small><span>${esc(a.formato || "-")}</span></div><div><small>Campanha</small><span>${esc(ev ? ev.nome : "-")}</span></div></div>
        ${window.MDRoteiro?.html(a.descricao) || (a.descricao ? `<div class="mda-bloco-txt"><small>O que fazer</small><p>${esc(a.descricao).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener" style="word-break:break-all">${u}</a>`)}</p></div>` : "")}
        ${a.link ? `<div class="mda-bloco-txt"><small>Link do produto ou da loja</small><div class="mda-link"><a class="mda-btn" href="${esc(a.link)}" target="_blank" rel="noopener">${IC.abrir}Abrir</a><button class="mda-btn" data-copia-link>${IC.copiar}Copiar link</button></div></div>` : ""}
        ${a.feito ? `<div class="mda-bloco-txt"><small>Seu check</small><p>${a.feito_em ? "Marcado " + esc(rotuloDia(iso(new Date(a.feito_em))).toLowerCase()) + " às " + new Date(a.feito_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "Marcado como feito"}</p></div>` : ""}
        ${a.link_postado ? `<div class="mda-bloco-txt"><small>Link do post</small><p><a href="${esc(a.link_postado)}" target="_blank" rel="noopener" style="color:var(--terra);word-break:break-all">${esc(a.link_postado)}</a></p></div>` : ""}
        ${a.comentario ? `<div class="mda-bloco-txt"><small>Seu comentário</small><p>${esc(a.comentario)}</p></div>` : ""}`,
        a.feito ? `<button class="mda-btn largo" data-com>${IC.chat}${a.comentario || a.link_postado ? "Editar comentário ou link" : "Mandar comentário ou link"}</button><button class="mda-btn largo" data-desfaz>Desfazer o check</button>`
          : `<button class="mda-btn verde largo" data-feito>${IC.check}Marcar como feito</button>`);
      d.querySelector("[data-copia-link]")?.addEventListener("click", () => copiar(a.link));
      d.querySelector("[data-feito]")?.addEventListener("click", () => { d.close(); folhaCheck(a); });
      d.querySelector("[data-com]")?.addEventListener("click", () => { d.close(); folhaCheck(a, true); });
      d.querySelector("[data-desfaz]")?.addEventListener("click", () => { d.close(); desfazer(a); });
    }
    function folhaCheck(a, soComentario) {
      const d = folha(`<h2>${soComentario ? "Comen<em>tário</em>" : "Postou? <em>Marca aqui</em>"}</h2>
        <p class="sub"><b style="color:var(--t)">${esc(a.titulo)}</b><br>${esc(PLAT[a.plataforma] || "")} · ${esc(rotuloDia(a.data))}</p>
        <label class="mda-campo"><span>Link do post (se quiser)</span><input class="mda-in" name="link" type="url" inputmode="url" placeholder="Cole o link do post" value="${esc(a.link_postado || "")}"></label>
        <label class="mda-campo"><span>Recado para a assessoria (se quiser)</span><textarea class="mda-in" name="com" rows="3" placeholder="Ex.: postei às 20h e pediram o link">${esc(a.comentario || "")}</textarea></label>`,
        `<button class="mda-btn ${soComentario ? "escuro" : "verde"} largo" data-ok>${soComentario ? "Salvar" : IC.check + "Feito!"}</button>`);
      d.querySelector("[data-ok]").onclick = async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        const extra = { comentario: d.querySelector("[name=com]").value.trim(), link_postado: d.querySelector("[name=link]").value.trim() };
        const ok = await marcar(a, soComentario ? a.feito : true, extra);
        if (ok) { d.close(); if (!soComentario) festa(); else toast("Salvo."); } else b.disabled = false;
      };
    }
    async function desfazer(a) {
      const ok = window.painelDialogo ? await window.painelDialogo.confirmar(`Desfazer o check de "${a.titulo}"?`, { ok: "Desfazer" }) : true;
      if (ok && (await marcar(a, false, {}))) toast("Check desfeito.");
    }
    async function marcar(a, feito, extra) {
      if (st.offline || !navigator.onLine) { toast("Sem internet agora. Tente quando tiver sinal."); return false; }
      try {
        const r = await api("acao_marcar", { id: a.id, feito, ...extra });
        Object.assign(a, r.acao || { feito });
        try { const c = JSON.parse(localStorage.getItem(CHAVE) || "null"); if (c) { const x = (c.acoes || []).find((y) => y.id === a.id); if (x) Object.assign(x, a); localStorage.setItem(CHAVE, JSON.stringify(c)); } } catch (e) { /* */ }
        desenhar();
        if (feito) { const b = corpo.querySelector(`[data-chk="${a.id}"]`); b && b.classList.add("pop"); }
        return true;
      } catch (e) { toast(e.message || "Não deu certo. Tente de novo."); return false; }
    }
    function festa() {
      vibrar([14, 50, 20]);
      const f = document.createElement("div"); f.className = "mda-festa";
      const frases = ["Arrasou!", "Feito!", "Mandou bem!", "Check!"];
      f.innerHTML = `<div>${IC.check}<b>${frases[Math.floor(Math.random() * frases.length)]}</b></div>`;
      document.body.appendChild(f); setTimeout(() => f.remove(), 1400);
    }
    function folhaInstalar() {
      folha(`<h2>Colocar na <em>tela de início</em></h2><p class="sub">Assim ele abre como um app, sem a barra do navegador, e você recebe os avisos.</p>${passosInstalar()}`,
        `<button class="mda-btn escuro largo" data-fecha>Entendi</button>`).querySelector("[data-fecha]").onclick = (e) => e.target.closest("dialog").close();
      document.querySelector("dialog.mda-folha [data-instalar-agora]")?.addEventListener("click", instalarAgora);
    }

    // ---------- puxar para atualizar ----------
    (function () {
      const ptr = $("[data-ptr]"); let y0 = null, dy = 0;
      addEventListener("touchstart", (e) => { if (scrollY <= 0 && !document.querySelector("dialog[open]")) { y0 = e.touches[0].clientY; dy = 0; } }, { passive: true });
      addEventListener("touchmove", (e) => {
        if (y0 === null) return; dy = e.touches[0].clientY - y0;
        if (dy <= 0) { ptr.style.height = "0"; return; }
        ptr.classList.add("puxando"); ptr.style.height = Math.min(70, dy * 0.45) + "px";
        ptr.textContent = dy > 140 ? "Solte para atualizar" : "Puxe para atualizar";
      }, { passive: true });
      addEventListener("touchend", () => {
        if (y0 === null) return; y0 = null; ptr.classList.remove("puxando");
        if (dy > 140) { ptr.textContent = "Atualizando..."; ptr.style.height = "36px"; carregar(true).finally(() => { ptr.style.height = "0"; }); }
        else ptr.style.height = "0";
      });
    })();

    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { st.hoje = iso(new Date()) > st.hoje ? iso(new Date()) : st.hoje; carregar(); } });
    setInterval(() => { if (document.visibilityState === "visible") carregar(); }, 5 * 60 * 1000);
    addEventListener("hashchange", () => { const h = location.hash.replace("#", ""); const m = { cronograma: "agenda", agenda: "agenda", datas: "datas", hoje: "hoje", eu: "eu" }[h]; if (m && m !== st.aba) irPara(m); });

    const pronto = carregar();
    return { pronto, recarregar: () => carregar(true), irPara, estado: st };
  }

  window.MDApp = { montar };
})();
