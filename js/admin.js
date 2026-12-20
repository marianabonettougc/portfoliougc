// =========================================================
// PAINEL DA MARI (admin)
// Abas: Portfólio, Marcas, Calendário, Campanhas e Checklist.
// Tudo lê e grava no Supabase (tabelas criadas pelo banco.sql).
// Se faltar uma tabela ou um campo, o painel avisa e continua funcionando.
// =========================================================
(async function () {
  "use strict";

  // Espera a conferência de sessão feita no começo da página
  const sessao = await window.sessaoPronta;
  if (!sessao) return;
  document.documentElement.classList.remove("conferindo");
  const banco = window.banco;
  const BIB = window.Biblioteca || null;

  // Visitas feitas por você no portfólio, neste navegador, não entram nas métricas.
  // Dá para ligar a contagem na aba Portfólio (útil para testar).
  const CHAVE_CONTAR = "mb_contar_minhas_visitas";
  const contarMinhas = () => { try { return localStorage.getItem(CHAVE_CONTAR) === "1"; } catch (e) { return false; } };
  function aplicarContagem() {
    try {
      if (contarMinhas()) localStorage.removeItem("mb_nao_contar_visita");
      else localStorage.setItem("mb_nao_contar_visita", "1");
    } catch (e) {}
  }
  aplicarContagem();
  let atualizadoEm = null;

  // ---------------------------------------------------------
  // AJUDANTES
  // ---------------------------------------------------------
  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const numero = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const moeda = (v) => numero(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const chaveDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const paraData = (iso) => { if (!iso) return null; const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number); return a ? new Date(a, m - 1, d) : null; };
  const hoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const hojeChave = () => chaveDia(new Date());
  const fmtData = (iso) => { const d = paraData(iso); return d ? d.toLocaleDateString("pt-BR") : ""; };
  const diasAte = (iso) => { const d = paraData(iso); return d ? Math.round((d - hoje()) / 86400000) : null; };
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const idYoutube = (link) => { const m = String(link || "").match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : null; };
  const soDigitos = (t) => String(t || "").replace(/\D/g, "");
  const linkWhats = (tel) => { let d = soDigitos(tel); if (!d) return ""; if (d.length <= 11) d = "55" + d; return `https://wa.me/${d}`; };
  const arroba = (ig) => String(ig || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^@/, "");

  const ICONE = {
    mais: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    baixar: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 19h14"/></svg>',
    editar: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    apagar: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
    olho: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    olhoFechado: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.2A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.2 6.6C3.6 8.3 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    alca: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r=".9"/><circle cx="15" cy="6" r=".9"/><circle cx="9" cy="12" r=".9"/><circle cx="15" cy="12" r=".9"/><circle cx="9" cy="18" r=".9"/><circle cx="15" cy="18" r=".9"/></svg>',
    estrela: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
    esquerda: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    direita: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    whats: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5zm5.5 13.4c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6 0l.9-1c.2-.3.4-.2.6-.1l2 1c.3.1.4.2.5.3.1.2.1.7-.1 1.3z"/></svg>'
  };

  // Mensagem rápida no rodapé da tela
  let tempoToast = null;
  function avisar(texto, erro) {
    const t = $("#toast");
    t.textContent = texto;
    t.classList.toggle("erro", Boolean(erro));
    t.classList.add("visivel");
    clearTimeout(tempoToast);
    tempoToast = setTimeout(() => t.classList.remove("visivel"), erro ? 5200 : 2600);
  }

  // ---------------------------------------------------------
  // DADOS (com proteção: se faltar tabela ou campo, avisa e segue)
  // ---------------------------------------------------------
  const dados = { videos: [], marcas: [], calendario: [], campanhas: [], marcados: [], visitas: [], roteiros: [] };
  const faltando = {};

  function traduzErro(err, tabela) {
    const cod = String((err && err.code) || "");
    const msg = String((err && (err.message || err.details)) || "");
    const achou = (msg.match(/column "?([\w.]+)"?/i) || msg.match(/the '([\w]+)' column/i) || [])[1];
    const coluna = achou ? achou.split(".").pop() : "";
    if (cod === "42P01" || cod === "PGRST205" || /does not exist|could not find the table/i.test(msg) && !coluna)
      return `A tabela "${tabela}" não existe no banco ainda. Rode o arquivo banco.sql no Supabase (SQL Editor).`;
    if (cod === "42703" || cod === "PGRST204" || coluna)
      return `Falta o campo "${coluna || "?"}" na tabela "${tabela}". Rode o arquivo banco.sql de novo no Supabase.`;
    if (cod === "42501" || /permission|row-level security/i.test(msg))
      return `O banco não deixou mexer em "${tabela}". Confira se as regras do banco.sql foram aplicadas e se você entrou com o seu e-mail.`;
    if (cod === "23514") return `Um dos valores não é aceito pela tabela "${tabela}". Confira as opções escolhidas.`;
    if (/fetch|network|failed/i.test(msg)) return "Sem conexão com o banco. Confira sua internet e tente de novo.";
    return `Não foi possível usar a tabela "${tabela}" (${msg || "erro desconhecido"}).`;
  }

  function mostrarAvisos() {
    const lista = Object.values(faltando);
    $("#avisos").innerHTML = lista.map((t) => `<p class="faixa faixa-aviso">${esc(t)}</p>`).join("");
  }

  async function carregar(tabela, ajuste) {
    try {
      let q = banco.from(tabela).select("*");
      if (ajuste) q = ajuste(q);
      const { data, error } = await q;
      if (error) throw error;
      dados[tabela] = Array.isArray(data) ? data : [];
      delete faltando[tabela];
    } catch (err) {
      dados[tabela] = [];
      faltando[tabela] = traduzErro(err, tabela);
    }
    mostrarAvisos();
  }

  // Visitas podem passar de mil: busca em páginas
  // Este navegador e a rede de agora são da Mari: o banco marca as visitas dela (da_dona) e elas não contam.
  // Roda ao abrir e no máximo a cada 20 minutos.
  let meuAparelhoEm = 0;
  function idDesteNavegador() {
    try {
      let id = localStorage.getItem("mb_portfolio_visitor_v1");
      if (!id) { id = (crypto && crypto.randomUUID) ? crypto.randomUUID() : "mb-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2); localStorage.setItem("mb_portfolio_visitor_v1", id); }
      return id;
    } catch (e) { return null; }
  }
  async function registrarMeuAparelho() {
    if (Date.now() - meuAparelhoEm < 20 * 60000) return;
    meuAparelhoEm = Date.now();
    try { await banco.rpc("registrar_meu_aparelho", { vid: idDesteNavegador() }); } catch (e) { console.info("Aparelho não registrado", e); }
  }

  async function carregarVisitas() {
    await registrarMeuAparelho();
    const inicio = hoje(); inicio.setDate(inicio.getDate() - 59); // 60 dias: o período escolhido e o anterior, para comparar
    const todas = [];
    try {
      for (let pag = 0; pag < 50; pag++) {
        const { data, error } = await banco.from("visitas").select("*").gte("data", inicio.toISOString())
          .order("data", { ascending: true }).range(pag * 1000, pag * 1000 + 999);
        if (error) throw error;
        todas.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      dados.visitas = todas;
      delete faltando.visitas;
      let eventos = [], erroEventos = null;
      for (let pag = 0; pag < 20; pag++) { // em páginas: o banco devolve no máximo mil linhas por pedido
        const { data, error } = await banco.from("portfolio_eventos").select("*")
          .gte("criado_em", inicio.toISOString()).order("criado_em", { ascending: false }).range(pag * 1000, pag * 1000 + 999);
        if (error) { erroEventos = error; break; }
        eventos.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      if (erroEventos) {
        dados.eventos = [];
        faltando.eventos = traduzErro(erroEventos, "portfolio_eventos");
      } else {
        dados.eventos = eventos || [];
        delete faltando.eventos;
      }
    } catch (err) {
      dados.visitas = [];
      faltando.visitas = traduzErro(err, "visitas");
    }
    mostrarAvisos();
  }

  async function gravar(tabela, linha, id) {
    try {
      const q = id != null ? banco.from(tabela).update(linha).eq("id", id) : banco.from(tabela).insert(linha);
      const { error } = await q;
      if (error) throw error;
      return true;
    } catch (err) {
      avisar(traduzErro(err, tabela), true);
      return false;
    }
  }
  async function apagar(tabela, id) {
    try {
      let video = null;
      if (tabela === "roteiros") { const { data } = await banco.from("roteiros").select("video_path").eq("id", id).maybeSingle(); video = data && data.video_path; }
      const { error } = await banco.from(tabela).delete().eq("id", id);
      if (error) throw error;
      if (video && window.painelVideos) window.painelVideos.apagar(video);
      return true;
    } catch (err) {
      avisar(traduzErro(err, tabela), true);
      return false;
    }
  }

  // ---------------------------------------------------------
  // JANELA (formulários e confirmações)
  // ---------------------------------------------------------
  const janela = $("#janela");
  $("#janela-fechar").addEventListener("click", () => janela.close());
  janela.addEventListener("click", (e) => { if (e.target === janela) janela.close(); });
  // ao fechar, tira vídeos que estavam tocando dentro da janela
  janela.addEventListener("close", () => $$("#janela-corpo iframe").forEach((f) => f.remove()));
  function abrirJanela({ titulo, corpo, botoes = [], larga = false, extraLarga = false, sobretitulo = "", aoAbrir }) {
    $("#janela-titulo").textContent = titulo;
    $("#janela-corpo").innerHTML = corpo;
    const rodape = $("#janela-rodape");
    rodape.innerHTML = "";
    rodape.hidden = botoes.length === 0;
    botoes.forEach((b) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "btn " + (b.classe || "");
      el.innerHTML = b.texto;
      el.addEventListener("click", async () => {
        if (!b.acao) { janela.close(); return; }
        el.disabled = true;
        const fechar = await b.acao();
        el.disabled = false;
        if (fechar !== false) janela.close();
      });
      rodape.appendChild(el);
    });
    janela.classList.toggle("larga", larga);
    janela.classList.toggle("extra-larga", extraLarga);
    $("#janela-sobretitulo").textContent = sobretitulo;
    $("#janela-sobretitulo").hidden = !sobretitulo;
    if (!janela.open) janela.showModal();
    if (aoAbrir) aoAbrir($("#janela-corpo"));
    const primeiro = $("#janela-corpo input:not([type=checkbox]), #janela-corpo select, #janela-corpo textarea");
    if (primeiro) setTimeout(() => primeiro.focus(), 30);
  }
  function confirmar(texto, rotulo = "Apagar", classe = "btn-perigo") {
    return new Promise((ok) => {
      let resposta = false;
      abrirJanela({
        titulo: "Confirmar",
        corpo: `<p style="margin:0">${esc(texto)}</p>`,
        botoes: [{ texto: "Cancelar" }, { texto: rotulo, classe, acao: () => { resposta = true; } }]
      });
      janela.addEventListener("close", () => ok(resposta), { once: true });
    });
  }
  // Monta um campo de formulário
  function campo({ nome, rotulo, tipo = "text", valor = "", opcoes, lista, obrigatorio, passo, dica }) {
    const req = obrigatorio ? " required" : "";
    const id = "f-" + nome;
    let entrada;
    if (tipo === "select") {
      entrada = `<select id="${id}" name="${nome}">${opcoes.map((o) => { const v = typeof o === "object" ? o.v : o; const t = typeof o === "object" ? o.t : o; return `<option value="${esc(v)}"${String(v) === String(valor) ? " selected" : ""}>${esc(t)}</option>`; }).join("")}</select>`;
    } else if (tipo === "textarea") {
      entrada = `<textarea id="${id}" name="${nome}">${esc(valor)}</textarea>`;
    } else {
      const dl = lista ? ` list="${id}-lista"` : "";
      entrada = `<input id="${id}" name="${nome}" type="${tipo}" value="${esc(valor)}"${req}${dl}${passo ? ` step="${passo}"` : ""}>` +
        (lista ? `<datalist id="${id}-lista">${lista.map((o) => `<option value="${esc(o)}">`).join("")}</datalist>` : "");
    }
    return `<div class="campo"><label for="${id}">${esc(rotulo)}${obrigatorio ? " *" : ""}</label>${entrada}${dica ? `<small style="color:var(--suave);font-size:11px">${esc(dica)}</small>` : ""}</div>`;
  }
  const marcaCheck = (nome, rotulo, ligado) => `<label class="check-linha"><input type="checkbox" name="${nome}"${ligado ? " checked" : ""}> ${esc(rotulo)}</label>`;
  function lerFormulario() {
    const f = {};
    $$("#janela-corpo [name]").forEach((el) => { f[el.name] = el.type === "checkbox" ? el.checked : el.value.trim(); });
    return f;
  }
  const nulo = (v) => (v === "" || v == null ? null : v);

  // Baixar CSV que abre certinho no Excel (com acento)
  function baixarCSV(nomeArquivo, cabecalho, linhas) {
    const celula = (v) => { const t = String(v == null ? "" : v).replace(/\r?\n/g, " "); return /[;"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const texto = "﻿" + [cabecalho, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = nomeArquivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // Desenha uma aba sem deixar um erro derrubar o painel inteiro
  function desenhar(id, fn) {
    try { fn(); }
    catch (err) {
      console.error(err);
      $("#aba-" + id).innerHTML = `<p class="faixa faixa-erro">Algo deu errado ao montar esta aba. As outras continuam funcionando. Detalhe: ${esc(err.message)}</p>`;
    }
  }

  // ---------------------------------------------------------
  // MENU E ABAS
  // ---------------------------------------------------------
  const TITULOS = { conectee: "Agência Conectee", md: "MD · Marketplaces", portfolio: "Visitas do site", marcas: "Marcas", sazonal: "Marcas: datas sazonais", calendario: "Planner", campanhas: "UGC's & Publis", aprovacoes: "Aprovações", roteirosmarca: "Aprovações", gravacao: "Aprovações", areacliente: "Aprovações", roteiros: "Editor de roteiros", checklist: "Checklist portfólio", dashboard: "Dashboard",
    prospeccao: "Prospecção", followups: "Follow-ups", candidaturas: "Candidaturas", trafego: "Tráfego Pago", quadro: "Conteúdos", propostas: "Marcas: propostas do e-mail", central: "Referências", transcricao: "Transcrição de vídeos", analise: "Análise de transcrição", criar: "Criar roteiro",
    meusroteiros: "Referências", modelos: "Modelos", biblioteca: "Referências",
    financeiro: "Financeiro CNPJ", financeirocpf: "Financeiro CPF", tiktokshop: "TikTok Shop", config: "Configurações", transcritos: "Referências: transcrever e analisar", laboratorio: "Referências: meus salvos", editorial: "Referências: perfis que eu acompanho", edicao: "Edição de vídeos", planejar: "Conteúdos", ferarquivos: "Edição: organizar gravações", fercapa: "Edição: checar capa", estudio: "Edição: criação de fotos", ferideias: "Conteúdos: organizar ideia ou print", notificacoes: "Configurações: notificações no celular", metricas: "Redes sociais", moodboard: "Mood board da campanha", "creative-intelligence": "Creative Intelligence" };
  // Abas do painel que são páginas do aplicativo Gestão UGC (aba do painel: página do aplicativo)
  const PAGINAS_APP = { dashboard: "dashboard", calendario: "planner", campanhas: "jobs", aprovacoes: "aprovacoes", areacliente: "areacliente", prospeccao: "prospeccao", followups: "followups",
    candidaturas: "candidaturas", trafego: "trafego", quadro: "roteiros", financeiro: "financeiro", 
    tiktokshop: "tiktokshop", config: "config", financeirocpf: "financeirocpf" };
  // Áreas com partes (out/2026, pedido da Mari para tirar o que era repetido do menu): cada área é um item só
  // no menu e as partes viram abas no topo da página (#sub-abas). "junto" = abas que acendem outra parte.
  const AREAS = [
    { menu: "roteirosmarca", partes: [["roteirosmarca", "Roteiros para marcas"], ["gravacao", "Gravação"], ["aprovacoes", "Aprovações"], ["areacliente", "Área do cliente"]] },
    { menu: "portfolio", partes: [["portfolio", "Visitas do site"], ["checklist", "Checklist do portfólio"]] },
    { menu: "central", partes: [["central", "Biblioteca"], ["transcritos", "Transcrever vídeo"], ["laboratorio", "Salvos do Instagram"], ["editorial", "Perfis que acompanho"]], junto: { analise: "transcritos" } },
    { menu: "config", partes: [["config", "Configurações gerais"], ["notificacoes", "Notificações no celular"]] },
    { menu: "edicao", partes: [["edicao", "Editar vídeo"], ["estudio", "Criação de fotos"], ["ferarquivos", "Organizar gravações"], ["fercapa", "Checar capa"]] },
    { menu: "marcas", partes: [["marcas", "Minhas marcas"], ["sazonal", "Sazonal"], ["propostas", "Propostas do e-mail"], ["prospeccao", "Prospecção"], ["followups", "Follow-ups"], ["candidaturas", "Candidaturas"], ["trafego", "Tráfego pago"]] },
  ];
  const areaDe = (nome) => AREAS.find((a) => a.partes.some(([k]) => k === nome) || (a.junto && a.junto[nome]));
  function pintarSubAbas(nome) {
    const nav = $("#sub-abas"), area = areaDe(nome);
    if (!area) { nav.hidden = true; nav.innerHTML = ""; return; }
    const atual = (area.junto && area.junto[nome]) || nome;
    nav.hidden = false;
    nav.innerHTML = area.partes.map(([k, t]) => `<button type="button" class="sub-aba${k === atual ? " ativa" : ""}" data-sub="${k}" title="${esc(DESCRICOES[k] || "")}" aria-current="${k === atual ? "page" : "false"}">${esc(t)}</button>`).join("");
    nav.querySelectorAll("[data-sub]").forEach((b) => b.addEventListener("click", () => mostrarAba(b.dataset.sub)));
  }
  // Meus roteiros virou uma aba de Conteúdos (nov/2026, pedido da Mari): Visão geral | Quadro de produção | Meus roteiros |
  // Calendário editorial | Banco de ideias. O roteiro continua sendo a página do aplicativo (#quadro); aqui só entra o
  // mesmo cabeçalho e as mesmas abas de Conteúdos em cima dele. As outras abas voltam para #planejar na parte certa.
  // nov/2026 (pedido da Mari: "pode juntar"): Meus roteiros entrou no Quadro de produção. Esta página (#quadro) virou só o
  // editor de roteiros, aberto pelo cartão; as abas são as mesmas de Conteúdos, com o Quadro aceso e um Voltar.
  const PARTES_CONTEUDOS = [["quadro", "Produção"], ["cal", "Calendário"]]; // 20/12/2026: só 2 abas
  function pintarCabConteudos(nome) {
    const cab = $("#cab-conteudos");
    if (!cab) return;
    if (nome !== "quadro") { cab.hidden = true; return; }
    if (!cab.dataset.pronto) {
      cab.innerHTML = `<div class="cr-pagina cr-pagina-larga pc pc2">
        <header class="pc2-cab"><div><small class="pc2-sobre">Conteúdos · Quadro de produção</small><h2 class="pc2-titulo">Editor de <em>roteiros</em></h2></div><div class="pc2-cab-acoes"><button class="btn" type="button" data-cabpc="quadro">← Voltar ao quadro</button></div></header>
        <nav class="sub-abas pc-abas" aria-label="Partes de Conteúdos">${PARTES_CONTEUDOS.map(([k, t]) => `<button type="button" class="sub-aba${k === "quadro" ? " ativa" : ""}" data-cabpc="${k}" aria-current="${k === "quadro" ? "page" : "false"}">${esc(t)}</button>`).join("")}</nav>
      </div>`;
      cab.querySelectorAll("[data-cabpc]").forEach((b) => b.addEventListener("click", () => {
        const k = b.dataset.cabpc;
        try { localStorage.setItem("pc-parte2", k); } catch (e) { /* sem armazenamento */ }
        mostrarAba("planejar");
        if (window.painelConteudos) window.painelConteudos.parte(k);
      }));
      cab.dataset.pronto = "1";
    }
    cab.hidden = false;
  }
  // Para que serve cada aba (nov/2026, pedido da Mari: "me sinto perdida"). Aparece embaixo do título e ao passar o mouse no menu.
  const DESCRICOES = {
    conectee: "CRM da Conectee: campanhas por etapa, valores, repasses, notas, comprovantes e o cadastro das influencers.",
    md: "CRM da MD: o pipeline de divulgação das influencers na Shopee e no Mercado Livre, os checks de cada uma, a ficha de cada influencer e as campanhas que estão chegando.",
    dashboard: "Seu resumo do dia: campanhas em andamento, prazos da semana e o que já está pronto para postar.",
    quadro: "Editor de roteiros: escreva e ajuste o roteiro deste conteúdo. Ele volta para o Quadro de produção quando você terminar.",
    central: "Biblioteca: todos os vídeos e posts de referência que você guardou, para consultar e modelar nos seus roteiros.",
    transcritos: "Cole o link de um vídeo para tirar a transcrição e analisar as cenas, a voz e por que ele funciona.",
    laboratorio: "O que você salvou no Instagram, já virado em ideia de vídeo para você gravar.",
    editorial: "Perfis de referência que você acompanha: mostra os posts que foram acima do normal e explica por que o gancho funcionou.",
    metricas: "Os números do seu Instagram, TikTok e YouTube (pelo Metricool): crescimento, alcance, melhores dias e horários e o que está indo bem ou mal.",
    campanhas: "Todas as suas campanhas de UGC e publi, do briefing à entrega. Tudo o que você cadastra aqui entra sozinho no Financeiro.",
    marcas: "Sua agenda de marcas: contatos e leads de cada marca, num lugar só.",
    sazonal: "O que está chegando no calendário, quando abordar e quais marcas combinam com cada data.",
    propostas: "Propostas de marcas que chegaram no seu e-mail, para você responder e transformar em campanha.",
    prospeccao: "Marcas que você quer abordar e como anda a conversa com cada uma.",
    followups: "Lembretes para voltar a falar com as marcas depois de cada entrega e manter o relacionamento (e os próximos jobs).",
    candidaturas: "Campanhas e vagas em que você se candidatou (plataformas e agências) e o status de cada uma.",
    roteirosmarca: "Crie o roteiro de cada marca com logo, pesquisa e briefing, e mande para o link do cliente.",
    aprovacoes: "Envie roteiros para as marcas aprovarem por link e acompanhe cada resposta.",
    gravacao: "Roteiros aprovados para gravar, com check em cada cena e em cada fala.",
    areacliente: "Acessos das marcas à Área do cliente: login, senha, projetos de cada marca e como a marca vê.",
    moodboard: "Abra pelo job (UGC's & Publis > Roteiro > Criar mood board deste job). O roteiro de publi fica no Google Doc; aqui sai o mood board com a paleta da marca, suas fotos e o produto, em PNG e PDF.",
    trafego: "Direitos de uso dos seus vídeos nos anúncios das marcas: o que está valendo, o que vence e as chances de renovar.",
    edicao: "Suba o vídeo gravado e edite aqui: cortes, legendas no seu padrão e efeitos sonoros, com a IA ajudando.",
    estudio: "Estúdio criativo: monte carrosséis e posts de foto a partir das suas fotos, briefings e referências.",
    ferarquivos: "Escolha a pasta das gravações brutas e o painel renomeia e organiza os vídeos para você. Funciona no Chrome do computador.",
    fercapa: "Suba a capa do Reels ou do TikTok e receba uma nota: se o texto lê bem e se nada fica escondido pelos botões do app.",
    ferideias: "Escreva uma ideia ou cole um print e o painel organiza por categoria e funil, pronta para virar roteiro.",
    financeiro: "Entradas, saídas, notas fiscais e impostos do seu CNPJ (MEI). As campanhas de UGC's & Publis entram aqui sozinhas.",
    tiktokshop: "Amostras recebidas, vídeos do TikTok Shop, prazos de postagem e comissões.",
    portfolio: "Quem visitou seu portfólio, quais vídeos assistiu e quanto tempo ficou. Os vídeos do site ficam em Vídeos.",
    checklist: "O que ainda falta para deixar o seu portfólio completo.",
    config: "Ajustes gerais do painel e do aplicativo.",
    notificacoes: "Ative os avisos do painel no seu celular.",
  };
  // Conteúdos tem as próprias partes (js/painel-conteudo.js); a descrição de cada uma fica aqui também, para o menu
  const DESCRICOES_CONTEUDOS = {
    planejar: "Tudo o que você vai postar: o plano da semana, as etapas de produção, o calendário e o banco de ideias.",
  };
  let abaAtual = "portfolio";
  function mostrarAba(nome) {
    { const c = document.querySelector(".conteudo"); if (c && c.scrollTop && window.innerWidth <= 900 && nome !== abaAtual) c.scrollTop = 0; } // celular: aba nova abre do topo
    if (nome === "gestao") nome = "dashboard"; // a antiga aba Gestão UGC virou várias abas
    if (nome === "performance") nome = "financeiro"; // Performance agora fica dentro de Financeiro CNPJ: geral
    if (nome === "transcricao") nome = "transcritos"; // a Transcrição antiga foi trocada pela nova (js/roteiros-supadata.js)
    if (nome === "roteiros") nome = "quadro"; // o grupo Roteiros abre Meus roteiros (o Quadro de roteiros)
    if (nome === "calendario") nome = "planejar"; // o Planner foi unido ao Painel de conteúdo (datas das publis aparecem lá)
    // nov/2026 (Estúdio de criação): "Criar roteiro" deixou de ser seção; criar é em Meus roteiros, com a Skill UGC
    if (nome === "criar") {
      try { if (central.ref && window.painelReferencias) { const r = central.ref; r.fonte = "roteiros"; setTimeout(() => window.painelReferencias.criar(r), 0); } } catch (e) { /* painel ainda carregando */ }
      nome = "quadro";
    }
    if (nome === "financeirocpf") { window.open("/financeiro/", "_blank", "noopener"); nome = abaAtual && abaAtual !== "financeirocpf" ? abaAtual : "dashboard"; } // Financeiro CPF agora é o app de Finanças
    if (!TITULOS[nome]) nome = "portfolio";
    abaAtual = nome;
    // Planner (antigo Calendário) e UGC's & Publis (antiga Campanhas) são páginas do aplicativo Gestão UGC
    const paginaApp = PAGINAS_APP[nome] || "";
    const secao = paginaApp ? "gestao" : VISTAS_ROTEIRO[nome] ? "roteiros" : nome;
    $$(".aba").forEach((s) => { s.hidden = s.id !== "aba-" + secao; });
    const noMenu = (areaDe(nome) || {}).menu || (nome === "ferideias" || nome === "quadro" ? "planejar" : nome); // o organizador de ideias abre pelo Banco de ideias e Meus roteiros é uma aba de Conteúdos (nov/2026)
    $$(".menu-item[data-aba]").forEach((b) => { b.classList.toggle("ativo", b.dataset.aba === noMenu); b.setAttribute("aria-current", b.dataset.aba === noMenu ? "page" : "false"); });
    pintarSubAbas(nome);
    pintarCabConteudos(nome);
    const botao = $(`.menu-item[data-aba="${noMenu}"]`);
    if (botao) abrirSecao(botao.closest(".menu-secao"), true);
    abrirGrupo(botao && botao.dataset.pai ? botao.dataset.pai : (botao && botao.classList.contains("tem-sub") ? nome : ""));
    { // a última palavra vai em <em>: é a que leva o grifado (css/jovial.css)
      const h = $("#titulo-aba"), p = String(TITULOS[nome] || "").split(" "), fim = document.createElement("em");
      fim.textContent = p.pop(); h.dataset.nome = nome; h.replaceChildren(p.length ? p.join(" ") + " " : "", fim);
    }
    const descEl = $("#desc-aba");
    if (descEl) { const d = nome === "planejar" ? "" : DESCRICOES[nome] || ""; descEl.textContent = d; descEl.hidden = true; const bi = $("#btn-info"); if (bi) { bi.hidden = !d; bi.setAttribute("aria-expanded", "false"); bi.onclick = () => { descEl.hidden = !descEl.hidden; bi.setAttribute("aria-expanded", String(!descEl.hidden)); medirMoldura(); }; } } // 18/12/2026: a explicação fica atrás do "i" do título
    // Conteúdos mostra a descrição de cada parte lá dentro
    document.title = TITULOS[nome] + " | Painel Mari Bonetto";
    if (location.hash !== "#" + nome) history.replaceState(null, "", "#" + nome);
    $("#painel").classList.remove("menu-aberto");
    if (secao === "gestao") abrirGestao(paginaApp, nome === "config");
    if (VISTAS_ROTEIRO[nome]) { vistaRot = VISTAS_ROTEIRO[nome]; desenhar("roteiros", desenharRoteiros); }
    $("#btn-olho").hidden = secao !== "gestao" || nome === "dashboard" || nome === "quadro"; // o Dashboard tem o próprio olho
    document.body.classList.toggle("aba-dashboard", nome === "dashboard");
    document.body.classList.toggle("aba-quadro", nome === "quadro");
    document.documentElement.classList.toggle("app-gestao", secao === "gestao");
    if (secao !== "gestao") document.documentElement.classList.remove("app-tela-cheia");
    medirMoldura();
    pintarBarraApp(noMenu);
    // avisa as abas que moram em arquivo próprio (ex.: js/roteiros-supadata.js, aba Transcrever vídeo)
    document.dispatchEvent(new CustomEvent("painel:aba", { detail: nome }));
  }
  // Aplicativo de gestão UGC: abre dentro do painel, com o mesmo login e o mesmo banco
  // Uma cópia só do aplicativo serve as duas abas (Gestão UGC e Planner), assim uma nunca
  // apaga o que a outra salvou. Trocar de aba só troca a página dentro dele.
  function abrirGestao(pagina, comBarra) {
    const sec = $("#aba-gestao");
    sec.classList.toggle("so-planner", !comBarra);
    const quadro = sec.querySelector("iframe");
    if (quadro) {
      quadro.contentWindow.postMessage({ pagina, so: true }, location.origin);
      setTimeout(ajustarAlturaGestao, 60);
      return;
    }
    const extra = `&pagina=${pagina}&so=1`;
    sec.innerHTML = `<div class="gestao-barra"><span>Tudo do seu aplicativo fica salvo no Supabase, com cópias de segurança automáticas.</span><span class="gestao-acoes"><button class="btn" type="button" id="gestao-copias">Cópias de segurança</button></span></div>
      <iframe class="gestao-app" src="gestao/?v=${encodeURIComponent(window.VERSAO_PAINEL || "")}${extra}" title="Gestão UGC" allow="microphone; clipboard-write"></iframe>`;
    $("#gestao-copias").addEventListener("click", abrirCopias);
    setTimeout(ajustarAlturaGestao, 60);
  }
  // (dez/2026) no computador o aplicativo ocupa só a altura que sobra na tela: antes passava do fim
  // e a janela do job ficava com o "Salvar alterações" cortado embaixo
  // (20/12/2026) no celular quem rola é a .conteudo (a página de fora fica parada, css/jovial.css), então
  // voltar ao topo precisa mexer nela também
  window.painelRolarTopo = function (suave) {
    const c = document.querySelector(".conteudo");
    try { window.scrollTo({ top: 0, behavior: suave ? "smooth" : "auto" }); } catch (e) { window.scrollTo(0, 0); }
    if (c && c.scrollTop) { try { c.scrollTo({ top: 0, behavior: suave ? "smooth" : "auto" }); } catch (e) { c.scrollTop = 0; } }
  };
  // iPhone: o teclado empurra a página parada para cima e às vezes ela não volta sozinha
  document.addEventListener("focusout", () => {
    if (window.innerWidth > 900) return;
    setTimeout(() => { const a = document.activeElement; if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && (window.scrollY || document.documentElement.scrollTop)) window.scrollTo(0, 0); }, 120);
  });
  function ajustarAlturaGestao() {
    const f = document.querySelector("#aba-gestao .gestao-app");
    if (!f) return;
    if (window.innerWidth <= 900) {
      // celular: a página de fora não rola; o aplicativo vai do lugar dele até a barra de baixo
      if (document.documentElement.classList.contains("app-gestao")) {
        window.painelRolarTopo();
        // (20/12/2026) mede até o começo da barra de baixo (não pela altura da janela, que no iPhone muda com a barra do Safari)
        const barra = document.getElementById("barra-app");
        const fim = barra && barra.offsetParent ? barra.getBoundingClientRect().top : window.innerHeight;
        f.style.height = Math.max(320, Math.round(fim - f.getBoundingClientRect().top)) + "px";
      } else f.style.height = "";
      return;
    }
    const topo = f.getBoundingClientRect().top + window.scrollY;
    f.style.height = Math.max(480, window.innerHeight - topo - 14) + "px";
  }
  // (dez/2026, pedido da Mari: "a barra fica mexendo") no celular o aplicativo fica preso entre o topo e a barra de baixo,
  // como um app: a página de fora não rola, só o aplicativo rola por dentro. Mede o topo e a barra de verdade.
  // (17/12/2026) no computador a janela do job ocupa a tela toda: o painel usa zoom (html e .conteudo), então a largura
  // e a altura da tela são divididas pelo zoom somado para o iframe cobrir a tela inteira de verdade
  function medirTelaCheia() {
    const f = document.querySelector("#aba-gestao .gestao-app"); if (!f) return;
    let z = 1, a = f.parentElement;
    while (a) { const v = parseFloat(getComputedStyle(a).zoom); if (v && isFinite(v)) z *= v; a = a.parentElement; }
    const r = document.documentElement.style;
    r.setProperty("--tc-w", (window.innerWidth / z) + "px");
    r.setProperty("--tc-h", (window.innerHeight / z) + "px");
  }
  window.addEventListener("resize", () => { if (document.documentElement.classList.contains("app-tela-cheia")) medirTelaCheia(); });
  function medirMoldura() {
    requestAnimationFrame(() => {
      const r = document.documentElement, topo = document.querySelector(".topo"), barra = document.getElementById("barra-app");
      if (topo && !r.classList.contains("app-tela-cheia")) r.style.setProperty("--moldura-topo", Math.round(topo.getBoundingClientRect().height) + "px");
      if (barra) r.style.setProperty("--moldura-barra", Math.round(barra.getBoundingClientRect().height) + "px");
      ajustarAlturaGestao();
    });
  }
  window.addEventListener("resize", () => medirMoldura());
  window.addEventListener("resize", () => ajustarAlturaGestao());
  document.addEventListener("painel:aba", () => setTimeout(ajustarAlturaGestao, 60));
  // Cópias de segurança do aplicativo: o banco guarda uma cópia sozinho (a cada 30 min de uso
  // e sempre antes de uma mudança grande). Aqui dá para ver, baixar e voltar para uma delas.
  async function abrirCopias() {
    const uid = sessao.user.id;
    const [{ data: copias, error }, { data: atual }] = await Promise.all([
      banco.from("app_state_copias").select("id, motivo, criado_em").eq("user_id", uid).order("criado_em", { ascending: false }).limit(200),
      banco.from("app_state").select("updated_at").eq("user_id", uid).maybeSingle()
    ]);
    if (error) { avisar("Não consegui abrir as cópias: " + error.message, true); return; }
    const quando = (d) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    const linhas = (copias || []).map((c) => `<li class="copia-linha"><span><b>${esc(quando(c.criado_em))}</b><small>${esc(c.motivo)}</small></span>
        <span class="gestao-acoes"><button class="btn" type="button" data-baixar="${c.id}">Baixar</button><button class="btn" type="button" data-voltar="${c.id}">Voltar para esta</button></span></li>`).join("");
    abrirJanela({
      titulo: "Cópias de segurança",
      sobretitulo: "Gestão UGC",
      corpo: `<p class="copia-intro">O banco guarda uma cópia de tudo sozinho: a cada 30 minutos de uso e sempre antes de uma mudança grande (por exemplo, se muita coisa sumir de uma vez). ${atual ? "Última vez que o aplicativo salvou: <b>" + esc(quando(atual.updated_at)) + "</b>." : ""}</p>
        <p><button class="btn" type="button" id="copia-agora">Fazer uma cópia agora</button></p>
        ${linhas ? `<ul class="copia-lista">${linhas}</ul>` : '<p class="vazio">Ainda não tem nenhuma cópia. A primeira aparece depois que você usar o aplicativo.</p>'}`,
      botoes: [{ texto: "Fechar" }],
      larga: true,
      aoAbrir: (corpo) => {
        corpo.querySelector("#copia-agora").addEventListener("click", async () => {
          const { data: a } = await banco.from("app_state").select("data").eq("user_id", uid).maybeSingle();
          if (!a) { avisar("Ainda não tem nada salvo no aplicativo.", true); return; }
          const { error: e } = await banco.from("app_state_copias").insert({ user_id: uid, data: a.data, motivo: "feita por você" });
          if (e) { avisar("Não consegui fazer a cópia: " + e.message, true); return; }
          avisar("Cópia feita!"); abrirCopias();
        });
        corpo.querySelectorAll("[data-baixar]").forEach((b) => b.addEventListener("click", async () => {
          const { data: c, error: e } = await banco.from("app_state_copias").select("data, criado_em").eq("id", b.dataset.baixar).single();
          if (e) { avisar("Não consegui baixar: " + e.message, true); return; }
          const url = URL.createObjectURL(new Blob([JSON.stringify(c.data, null, 2)], { type: "application/json" }));
          const a = document.createElement("a");
          a.href = url; a.download = "gestao-ugc-copia-" + c.criado_em.slice(0, 16).replace(/[T:]/g, "-") + ".json";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
        }));
        corpo.querySelectorAll("[data-voltar]").forEach((b) => b.addEventListener("click", async () => {
          if (!(await confirmar("Voltar o aplicativo para esta cópia? O que está lá agora também fica guardado como cópia, então dá para desfazer.", "Voltar para esta cópia", "btn-principal"))) { abrirCopias(); return; }
          const { data: c, error: e } = await banco.from("app_state_copias").select("data").eq("id", b.dataset.voltar).single();
          if (e) { avisar("Não consegui ler a cópia: " + e.message, true); return; }
          const { data: a } = await banco.from("app_state").select("data").eq("user_id", uid).maybeSingle();
          if (a) await banco.from("app_state_copias").insert({ user_id: uid, data: a.data, motivo: "antes de voltar uma cópia" });
          const { error: e2 } = await banco.from("app_state").upsert({ user_id: uid, data: c.data, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
          if (e2) { avisar("Não consegui voltar a cópia: " + e2.message, true); return; }
          const quadro = $("#aba-gestao iframe");
          if (quadro) quadro.src = quadro.src;
          janela.close();
          avisar("Pronto! O aplicativo voltou para a cópia escolhida.");
        }));
      }
    });
  }
  // Olho dos valores: esconde e mostra os valores em reais do aplicativo (fica lembrado neste navegador)
  function lerOcultar() { try { return localStorage.getItem("ocultarValores") === "1"; } catch (e) { return false; } }
  let ocultoAgora = lerOcultar();
  function pintarOlho() {
    const oculto = ocultoAgora;
    const b = $("#btn-olho");
    b.classList.toggle("oculto", oculto);
    b.setAttribute("aria-pressed", oculto ? "true" : "false");
    $("#olho-texto").textContent = oculto ? "Mostrar valores" : "Ocultar valores";
  }
  $("#btn-olho").addEventListener("click", () => {
    const oculto = ocultoAgora = !ocultoAgora;
    try { localStorage.setItem("ocultarValores", oculto ? "1" : "0"); } catch (e) { /* segue só nesta tela */ }
    pintarOlho();
    const quadro = $("#aba-gestao iframe");
    if (quadro) quadro.contentWindow.postMessage({ ocultarValores: oculto }, location.origin);
  });
  pintarOlho();

  // Títulos do menu (meu site, minha rotina...) abrem e fecham; fica lembrado neste navegador.
  // A seção da página aberta sempre fica aberta.
  let secoesAbertas = {};
  try { secoesAbertas = JSON.parse(localStorage.getItem("menuSecoes") || "{}"); } catch (e) { secoesAbertas = {}; }
  function abrirSecao(secao, aberta) {
    if (!secao) return;
    secao.classList.toggle("fechada", !aberta);
    secao.querySelector(".menu-grupo").setAttribute("aria-expanded", aberta ? "true" : "false");
    secoesAbertas[secao.dataset.secao] = aberta;
    try { localStorage.setItem("menuSecoes", JSON.stringify(secoesAbertas)); } catch (e) { /* segue sem lembrar */ }
  }
  $$(".menu-secao").forEach((secao) => {
    if (secoesAbertas[secao.dataset.secao] !== true) abrirSecao(secao, false); // começa fechada até você abrir
    secao.querySelector(".menu-grupo").addEventListener("click", () => abrirSecao(secao, secao.classList.contains("fechada")));
  });

  // Grupos do menu (Marcas, Roteiros): as páginas ligadas a eles só aparecem quando o grupo está aberto
  let grupoAberto = "";
  function abrirGrupo(pai) {
    grupoAberto = pai;
    $$(".menu-item.sub").forEach((b) => { b.hidden = b.dataset.pai !== pai; });
    $$(".menu-item.tem-sub").forEach((b) => { const aberto = b.dataset.aba === pai; b.classList.toggle("aberto", aberto); b.setAttribute("aria-expanded", aberto ? "true" : "false"); });
  }
  // dica ao passar o mouse: para que serve cada item do menu
  $$(".menu-item[data-aba]").forEach((b) => { const d = DESCRICOES[b.dataset.aba] || DESCRICOES_CONTEUDOS[b.dataset.aba]; if (d) b.title = d; });
  { const fin = document.querySelector('.menu-item[href="/financeiro/"]'); if (fin) fin.title = "Seu financeiro pessoal (CPF). Abre em outra aba."; }
  $$(".menu-item[data-aba]").forEach((b) => b.addEventListener("click", () => {
    // clicar de novo no grupo que já está aberto fecha a lista
    if (b.classList.contains("tem-sub") && grupoAberto === b.dataset.aba) { abrirGrupo(""); return; }
    mostrarAba(b.dataset.aba);
  }));
  // o aplicativo pede para trocar de aba quando você clica num atalho dele (ex.: do Dashboard para UGC's & Publis)
  window.addEventListener("message", (e) => {
    // (dez/2026) janela do job em tela cheia no celular: o topo do painel some (o aplicativo mostra o próprio cabeçalho)
    if (e.origin === location.origin && e.data && "telaCheiaApp" in e.data) { document.documentElement.classList.toggle("app-tela-cheia", Boolean(e.data.telaCheiaApp)); medirTelaCheia(); medirMoldura(); return; }
    // o olho de dentro do aplicativo (Dashboard) avisa o painel para o botão do topo ficar igual
    if (e.origin === location.origin && e.data && "ocultarValores" in e.data && !e.data.aba) { ocultoAgora = Boolean(e.data.ocultarValores); pintarOlho(); return; }
    if (e.origin !== location.origin || !e.data || !e.data.aba || !TITULOS[e.data.aba]) return;
    if (e.data.link) window.linkParaTranscrever = String(e.data.link); // o Dashboard manda um vídeo para a página Transcrever vídeo
    if (e.data.job) window.moodboardDoJob = String(e.data.job); // botão "Criar mood board deste job" (dentro do job)
    mostrarAba(e.data.aba);
  });
  window.addEventListener("hashchange", () => { const h = location.hash.replace("#", ""); if (h && h !== abaAtual) mostrarAba(h); });
  $("#btn-menu").addEventListener("click", () => $("#painel").classList.add("menu-aberto"));
  // Celular: barra de baixo (Hoje, Conteúdos, Jobs, Mais; Edição saiu em 09/12/2026). "Mais" abre o menu completo e fica aceso nas outras áreas.
  function pintarBarraApp(noMenu) {
    const fixos = ["dashboard", "planejar", "campanhas"];
    $$("#barra-app [data-ir]").forEach((b) => {
      const on = b.dataset.ir === "mais" ? !fixos.includes(noMenu) : b.dataset.ir === noMenu;
      b.classList.toggle("ativo", on); b.setAttribute("aria-current", on ? "page" : "false");
    });
  }
  $$("#barra-app [data-ir]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.ir === "mais") { $("#painel").classList.toggle("menu-aberto"); return; }
    if (abaAtual === b.dataset.ir) { window.painelRolarTopo(true); return; }
    mostrarAba(b.dataset.ir);
  }));
  $("#menu-fundo").addEventListener("click", () => $("#painel").classList.remove("menu-aberto"));
  $("#menu-email").textContent = sessao.user.email;
  $("#btn-sair").addEventListener("click", async () => { await banco.auth.signOut(); location.replace("../login/"); });
  banco.auth.onAuthStateChange((evento, s) => { if (evento === "SIGNED_OUT" || !s) location.replace("../login/"); });

  const exemploTag = (l) => (l && l.exemplo ? '<span class="etiqueta e-exemplo">exemplo</span>' : "");

  // =========================================================
  // 1. PORTFÓLIO
  // =========================================================
  const NICHOS_SITE = ["Beleza", "Skincare", "Moda", "Casa e decoração", "Fitness", "Maternidade", "Tech"];
  const FORMATOS = ["Unboxing", "Demonstração", "Depoimento", "Antes e depois", "Problema e solução", "Rotina", "Comparativo", "Lista de dicas", "Anúncio", "Narração"];

  function maisFrequente(lista) {
    const conta = {};
    lista.forEach((v) => { const k = String(v || "").trim(); if (k) conta[k] = (conta[k] || 0) + 1; });
    const ordem = Object.entries(conta).sort((a, b) => b[1] - a[1]);
    return ordem;
  }

  // Blocos do Portfólio que minimizam (lembrado no aparelho em localStorage "pfFechados")
  const PF_FECHADOS = "pfFechados2"; // 18/12/2026: chave nova, os blocos de detalhe começam fechados
  const PF_FECHADOS_INI = ["links", "horarios", "botoes", "paginas", "dispositivos"];
  const pfFechados = () => { try { return JSON.parse(localStorage.getItem(PF_FECHADOS)) || PF_FECHADOS_INI.slice(); } catch (e) { return PF_FECHADOS_INI.slice(); } };
  const pfGuardar = (lista) => { try { localStorage.setItem(PF_FECHADOS, JSON.stringify(lista)); } catch (e) {} };
  const SETA_MIN = '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  function blocoPf(id, titulo, extra, corpo, classe) {
    const fechado = pfFechados().includes(id);
    return `<div class="bloco pf-bloco${fechado ? " fechado" : ""}${classe ? " " + classe : ""}" data-bloco="${id}">
      <div class="bloco-titulo"><button class="pf-min" type="button" data-min="${id}" aria-expanded="${!fechado}" title="${fechado ? "Abrir" : "Minimizar"}">${SETA_MIN}<h2>${titulo}</h2></button>${extra ? `<div class="pf-extra">${extra}</div>` : ""}</div>
      <div class="pf-corpo">${corpo}</div></div>`;
  }
  const fmtSeg = (s) => { s = Math.round(numero(s)); if (s < 60) return `${s} s`; const m = Math.floor(s / 60), r = s % 60; if (m >= 60) return `${Math.floor(m / 60)} h ${m % 60} min`; return r ? `${m} min ${String(r).padStart(2, "0")} s` : `${m} min`; };
  const NOME_PAGINA = (p) => { const t = String(p || "/").replace(/\/index\.html$/, "/"); if (t === "/" || t === "/portfoliougc/" || t === "") return "Página inicial (portfólio)"; if (/valores/.test(t)) return "Página de valores"; return t; };
  const LINKS_ETIQUETA = [
    ["instagram-bio", "Bio do Instagram"], ["instagram-stories", "Stories do Instagram"], ["instagram-direct", "Direct do Instagram"], ["instagram-destaques", "Destaques do Instagram"],
    ["facebook-perfil", "Perfil do Facebook"], ["facebook-grupo", "Grupos do Facebook"], ["whatsapp-mensagem", "Mensagem no WhatsApp"], ["whatsapp-status", "Status do WhatsApp"],
    ["email-proposta", "E-mail para marcas"], ["email-assinatura", "Assinatura do e-mail"], ["tiktok-bio", "Bio do TikTok"], ["linkedin-perfil", "LinkedIn"]
  ];

  function desenharPortfolio() {
    const sec = $("#aba-portfolio");
    const hc = hojeChave();
    const periodoAtual = window.__mbPortfolioPeriodo || (() => { try { return localStorage.getItem("pfDias"); } catch (e) { return ""; } })() || "7";
    const diasPeriodo = Number(periodoAtual) || 14;
    const limite = new Date(); limite.setHours(0,0,0,0); limite.setDate(limite.getDate() - (diasPeriodo - 1));
    // visitas e eventos da Mari (aparelhos e rede do painel, ou "Fui eu") ficam de fora, a não ser que ela ligue "Contar minhas visitas"
    const meuId = idDesteNavegador();
    const contar = contarMinhas();
    const ehMinha = (v) => v.da_dona === true || (meuId && v.visitante_id === meuId);
    const todasVisitas = dados.visitas.filter(v => new Date(v.data) >= limite);
    const minhasVisitas = todasVisitas.filter(ehMinha);
    const visitas = contar ? todasVisitas : todasVisitas.filter(v => !ehMinha(v));
    const eventos = (dados.eventos || []).filter(v => new Date(v.criado_em) >= limite && (contar || !ehMinha(v)));
    const total = visitas.length;
    const deHoje = visitas.filter((v) => chaveDia(new Date(v.data)) === hc).length;
    const noAr = dados.videos.filter((v) => v.visivel && !v.exemplo);
    const origens = maisFrequente(visitas.map((v) => v.origem || "Direto"));
    const dispositivos = ["Celular", "Tablet", "Computador"].map(nome => [nome, visitas.filter(v => v.dispositivo === nome).length]).filter(([, quantidade]) => quantidade > 0).sort((a, b) => b[1] - a[1]);
    const semDispositivo = visitas.filter(v => !v.dispositivo).length;
    const visitantes = new Set(visitas.map(v => v.visitante_id).filter(Boolean)).size;
    const dias = [];
    for (let i = diasPeriodo - 1; i >= 0; i--) { const d = hoje(); d.setDate(d.getDate() - i); dias.push({ chave: chaveDia(d), data: d, n: 0 }); }
    const porDia = Object.fromEntries(dias.map((d) => [d.chave, d]));
    visitas.forEach((v) => { const k = chaveDia(new Date(v.data)); if (porDia[k]) porDia[k].n++; });
    const maior = Math.max(0, ...dias.map((d) => d.n));
    const topoOrigem = origens.length ? origens[0][0] : "";
    const hora = atualizadoEm ? atualizadoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
    const reproducoes = eventos.filter(e => e.evento === "video_play");
    const cliques = eventos.filter(e => e.evento === "click");
    // segundos assistidos: cada reprodução manda o tempo quando fecha o vídeo (vale o maior)
    const tempoRid = {};
    eventos.filter(e => e.evento === "video_tempo" && e.reproducao_id).forEach(e => { tempoRid[e.reproducao_id] = Math.max(tempoRid[e.reproducao_id] || 0, numero(e.segundos)); });
    const segDe = (e) => e.reproducao_id && tempoRid[e.reproducao_id] != null ? tempoRid[e.reproducao_id] : null;
    const comTempo = reproducoes.map(segDe).filter(s => s != null);
    const mediaSeg = comTempo.length ? comTempo.reduce((a, b) => a + b, 0) / comTempo.length : null;
    // tempo no site: cada visita manda "tempo_site" de tempos em tempos (vale o maior de cada visita)
    const siteRid = {};
    eventos.filter(e => e.evento === "tempo_site" && e.reproducao_id).forEach(e => {
      const o = siteRid[e.reproducao_id] || (siteRid[e.reproducao_id] = { seg: 0, vid: e.visitante_id, ini: new Date(e.criado_em) });
      o.seg = Math.max(o.seg, numero(e.segundos)); const d = new Date(e.criado_em); if (d < o.ini) o.ini = d;
    });
    const sitesSeg = Object.values(siteRid).map(o => o.seg);
    const siteMedio = sitesSeg.length ? sitesSeg.reduce((a, b) => a + b, 0) / sitesSeg.length : null;
    const siteTotal = sitesSeg.reduce((a, b) => a + b, 0);
    const videoTotal = Object.values(tempoRid).reduce((a, b) => a + b, 0);
    const usadosSite = new Set();
    const tempoDaVisita = (v) => { // a medição do mesmo navegador que começou até 3 h depois da visita
      if (!v.visitante_id) return null; const t = new Date(v.data).getTime();
      const achou = Object.entries(siteRid).filter(([rid, o]) => !usadosSite.has(rid) && o.vid === v.visitante_id && o.ini.getTime() >= t - 60000 && o.ini.getTime() <= t + 3 * 3600000)
        .sort((a, b) => a[1].ini - b[1].ini)[0];
      if (!achou) return null; usadosSite.add(achou[0]); return achou[1].seg;
    };
    const porVideo = {};
    reproducoes.forEach(e => { const k = e.video_titulo || "Vídeo"; const o = porVideo[k] || (porVideo[k] = { nome: k, link: e.video_link, n: 0, seg: 0, nSeg: 0 }); o.n++; const s = segDe(e); if (s != null) { o.seg += s; o.nSeg++; } });
    const videosTop = Object.values(porVideo).sort((a, b) => b.n - a.n || b.seg - a.seg);
    const botoesTop = maisFrequente(cliques.map(e => e.alvo || "Link"));
    const recentes = reproducoes.slice(0, 10);
    const paginas = maisFrequente(visitas.map(v => NOME_PAGINA(v.pagina)));
    const partes = maisFrequente(eventos.filter(e => e.evento === "secao").map(e => e.alvo || "Parte"));
    const fmtHora = (v) => { const d = new Date(v); return d.toLocaleDateString("pt-BR") + " · " + d.toLocaleTimeString("pt-BR", {hour:"2-digit",minute:"2-digit"}); };
    const capaDo = (link, titulo) => { const video = (dados.videos || []).find(v => (link && v.link && v.link === link) || (v.titulo && titulo && v.titulo === titulo)); const yt = idYoutube(link || (video && video.link) || ""); return yt ? "https://i.ytimg.com/vi/" + yt + "/hqdefault.jpg" : ""; };
    const thumb = (capa) => capa ? '<img class="analytics-thumb" src="' + capa + '" alt="" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\'"><div class="analytics-mini" style="display:none">▶</div>' : '<div class="analytics-mini">▶</div>';
    // origem com detalhe (bio, stories, link clicado no Facebook...)
    const detalhesDe = (nome) => maisFrequente(visitas.filter(v => (v.origem || "Direto") === nome).map(v => v.origem_detalhe || "sem detalhe"));
    const ultimas = todasVisitas.filter(v => contar || !ehMinha(v)).slice().sort((a, b) => new Date(b.data) - new Date(a.data)).slice(0, 12);
    const baseSite = (location.origin && !/localhost|127\.0\.0\.1/.test(location.origin) ? location.origin : "https://marianabonetto.com.br") + "/";

    // ---- visual novo (nov/2026): cartões com mini gráfico, comparação, funil, horários e leitura do período ----
    const abaPf = (() => { try { return localStorage.getItem("pfAba") || "geral"; } catch (e) { return "geral"; } })();
    const limiteAnt = new Date(limite); limiteAnt.setDate(limiteAnt.getDate() - diasPeriodo);
    const noAnt = (d) => { const t = new Date(d); return t >= limiteAnt && t < limite; };
    const visitasAnt = dados.visitas.filter(v => noAnt(v.data) && (contar || !ehMinha(v)));
    const eventosAnt = (dados.eventos || []).filter(v => noAnt(v.criado_em) && (contar || !ehMinha(v)));
    const temAnt = dados.visitas.some(v => new Date(v.data) < limite);
    const leads = (dados.marcas || []).filter(m => m.origem === "Site" && m.criado_em);
    const contatos = leads.filter(m => new Date(m.criado_em) >= limite);
    const contatosAnt = leads.filter(m => noAnt(m.criado_em));
    const serieDe = (lista, campo, unico) => { const m = {}; lista.forEach(x => { const k = chaveDia(new Date(x[campo])); if (unico) (m[k] || (m[k] = new Set())).add(x.visitante_id || x.id); else m[k] = (m[k] || 0) + 1; }); return dias.map(d => unico ? (m[d.chave] ? m[d.chave].size : 0) : (m[d.chave] || 0)); };
    const variacao = (a, b) => (temAnt && b > 0) ? Math.round((a - b) / b * 100) : null;
    const chipVar = (v) => v == null ? "" : `<span class="pf-var ${v > 0 ? "sobe" : v < 0 ? "desce" : ""}" title="comparado com os ${diasPeriodo} dias anteriores">${v > 0 ? "▲" : v < 0 ? "▼" : "="} ${Math.abs(v)}%</span>`;
    const faisca = (serie) => { const mx = Math.max(0, ...serie); return `<div class="pf-faisca" aria-hidden="true">${serie.map((n, i) => `<i class="${i === serie.length - 1 ? "hoje" : ""}" style="height:${mx > 0 ? Math.max(n > 0 ? 12 : 4, Math.round(n / mx * 100)) : 4}%" title="${dias[i].data.toLocaleDateString("pt-BR")}: ${n}"></i>`).join("")}</div>`; };
    const kpi = (rotulo, valor, serie, hojeTxt, vari, dica) => `<div class="pf-kpi"${dica ? ` title="${esc(dica)}"` : ""}><small>${rotulo}</small><div class="pf-kpi-linha"><div><strong>${valor}</strong><span class="pf-kpi-per">${diasPeriodo} dias</span>${chipVar(vari)}<em>${hojeTxt}</em></div>${serie ? faisca(serie) : ""}</div></div>`;
    const sVisitas = dias.map(d => d.n);
    const sPlays = serieDe(reproducoes, "criado_em");
    const siteAntRid = {}; eventosAnt.filter(e => e.evento === "tempo_site" && e.reproducao_id).forEach(e => { siteAntRid[e.reproducao_id] = Math.max(siteAntRid[e.reproducao_id] || 0, numero(e.segundos)); });
    const siteAntV = Object.values(siteAntRid), siteAntMedio = siteAntV.length ? siteAntV.reduce((a, b) => a + b, 0) / siteAntV.length : 0;
    const ult = (s) => s[s.length - 1] || 0;
    const kpisVideo = [
      kpi("Vídeos assistidos", reproducoes.length, sPlays, `Hoje ${ult(sPlays)}`, variacao(reproducoes.length, eventosAnt.filter(e => e.evento === "video_play").length)),
      kpi("Tempo vendo vídeos", videoTotal ? fmtSeg(videoTotal) : "-", null, siteTotal && videoTotal ? Math.min(100, Math.round(videoTotal / siteTotal * 100)) + "% do tempo no site" : "soma de todos os vídeos assistidos", null),
      kpi("Tempo médio por vídeo", mediaSeg != null ? fmtSeg(mediaSeg) : "-", null, comTempo.length ? plural(comTempo.length, "vídeo com tempo medido", "vídeos com tempo medido") : "aparece quando alguém assistir", null)
    ].join("");
    // cores das origens, sempre na paleta
    const CORES_PF = ["#a87058", "#6b4a35", "#c99c7e", "#4f7a54", "#cfa59a", "#d9b26a", "#b9a48f", "#8a634b"];
    // funil: pessoas diferentes em cada passo
    const conj = (lista) => new Set(lista.map(e => e.visitante_id).filter(Boolean));
    const ehContato = (e) => /wa\.me|whatsapp|mailto:/i.test(e.destino || "") || /whats|e-?mail|or[çc]amento|contato|proposta/i.test(e.alvo || "");
    const secoes = eventos.filter(e => e.evento === "secao");
    const quemPlay = conj(reproducoes);
    const quemTrab = conj(secoes.filter(e => /^Meus trabalhos/.test(e.alvo || ""))); quemPlay.forEach(x => quemTrab.add(x));
    const quemContato = conj(cliques.filter(ehContato));
    const funil = [["Visitaram o site", visitantes], ["Chegaram nos vídeos", quemTrab.size], ["Deram play em um vídeo", quemPlay.size], ["Clicaram em contato", quemContato.size], ["Enviaram o formulário", contatos.length]];
    const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;
    // horários e dias da semana
    const horas = Array(24).fill(0), semana = Array(7).fill(0), NOMES_SEM = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
    visitas.forEach(v => { const d = new Date(v.data); horas[d.getHours()]++; semana[(d.getDay() + 6) % 7]++; });
    const maxHora = Math.max(0, ...horas), maxSem = Math.max(0, ...semana);
    const picoHora = horas.indexOf(maxHora), picoSem = semana.indexOf(maxSem);
    // leitura do período: só o que os números mostram
    const leitura = [];
    const diz = (tipo, texto) => leitura.push({ tipo, texto });
    if (total === 0) diz("ideia", "Ainda não chegou nenhuma visita de fora neste período. Coloque o link do portfólio na bio e mande para as marcas usando os links com etiqueta (aba Quem visitou).");
    else {
      const vv = variacao(total, visitasAnt.length);
      if (vv != null && vv >= 15) diz("bom", `As visitas subiram ${vv}% comparando com os ${diasPeriodo} dias anteriores (${visitasAnt.length} para ${total}).`);
      if (vv != null && vv <= -15) diz("atencao", `As visitas caíram ${Math.abs(vv)}% comparando com os ${diasPeriodo} dias anteriores (${visitasAnt.length} para ${total}). Vale divulgar o link de novo nos stories e nas propostas.`);
      if (total >= 5 && maxSem > 0) diz("ideia", `O dia com mais visitas é ${NOMES_SEM[picoSem]} e o horário mais forte é por volta das ${picoHora}h. Bom momento para divulgar o link.`);
      if (visitantes >= 3) {
        const tp = pct(quemPlay.size, visitantes);
        if (tp < 30) diz("atencao", `Só ${tp}% das pessoas deram play em algum vídeo (${quemPlay.size} de ${visitantes}). Teste deixar seu melhor vídeo como o primeiro de Meus trabalhos e uma chamada na capa levando até eles.`);
        else diz("bom", `${tp}% das pessoas deram play em algum vídeo (${quemPlay.size} de ${visitantes}).`);
        if (quemTrab.size && quemTrab.size < visitantes * 0.5 && secoes.length) diz("atencao", `Menos da metade chegou até os vídeos (${quemTrab.size} de ${visitantes}). O começo do site pode estar longo demais antes dos trabalhos.`);
      }
      if (visitantes >= 5 && quemContato.size === 0 && contatos.length === 0) diz("atencao", `Ninguém clicou em contato nem enviou o formulário neste período. Vale um botão de contato mais visível logo depois dos vídeos.`);
      else if (quemContato.size || contatos.length) diz("bom", `${plural(quemContato.size, "pessoa clicou", "pessoas clicaram")} em contato e ${plural(contatos.length, "formulário foi enviado", "formulários foram enviados")}.`);
      if (sitesSeg.length >= 4) {
        const curtas = sitesSeg.filter(s => s < 15).length, pc = pct(curtas, sitesSeg.length);
        if (pc >= 50) diz("atencao", `${pc}% das visitas medidas ficaram menos de 15 segundos. A capa precisa mostrar logo o que você faz e para quem.`);
      }
      const direto = origens.find(([n]) => /^direto/i.test(n));
      if (direto && pct(direto[1], total) >= 50) diz("ideia", `${pct(direto[1], total)}% das visitas chegam sem origem identificada. Use um link com etiqueta em cada lugar (bio, stories, e-mail) para saber de onde vêm.`);
      const cel = visitas.filter(v => v.dispositivo === "Celular").length;
      if (total >= 5 && pct(cel, total) >= 60) diz("ideia", `${pct(cel, total)}% das visitas são pelo celular. Confira sempre o site no celular depois de qualquer mudança.`);
      const semPlay = noAr.filter(v => !reproducoes.some(e => (e.video_link && e.video_link === v.link) || (e.video_titulo && e.video_titulo === v.titulo)));
      if (reproducoes.length >= 5 && semPlay.length) diz("ideia", `${plural(semPlay.length, "vídeo no ar não teve", "vídeos no ar não tiveram")} nenhum play neste período${semPlay.length <= 3 ? " (" + semPlay.map(v => v.titulo).join(", ") + ")" : ""}. Vale trocar a ordem ou a capa.`);
      const comRet = videosTop.filter(o => o.nSeg >= 2).sort((a, b) => b.seg / b.nSeg - a.seg / a.nSeg)[0];
      if (comRet) diz("bom", `O vídeo que mais segura a atenção é "${comRet.nome}" (média de ${fmtSeg(comRet.seg / comRet.nSeg)} assistidos). Bom candidato para ficar em primeiro.`);
      const vezes = {}; visitas.forEach(v => { if (v.visitante_id) vezes[v.visitante_id] = (vezes[v.visitante_id] || 0) + 1; });
      const voltaram = Object.values(vezes).filter(n => n > 1).length;
      if (voltaram) diz("bom", `${plural(voltaram, "pessoa voltou", "pessoas voltaram")} ao portfólio mais de uma vez.`);
    }
    // ---- Resumo (18/12/2026, pedido da Mari: "melhor de ver e de entender") ----
    const antes = (n, txt) => temAnt ? `<em>${diasPeriodo} dias antes: ${txt != null ? txt : n}</em>` : "";
    const num = (rotulo, valor, sub, ant, classe) => `<div class="pfr-num${classe ? " " + classe : ""}"><small>${rotulo}</small><strong>${valor}</strong><span>${sub}</span>${ant}</div>`;
    const conjAnt = (ev, cond) => new Set(eventosAnt.filter(e => e.evento === ev && (!cond || cond(e))).map(e => e.visitante_id).filter(Boolean)).size;
    const pessoasAnt = new Set(visitasAnt.map(v => v.visitante_id).filter(Boolean)).size;
    const numeros = num("Pessoas no site", visitantes, `${plural(total, "visita", "visitas")} · ${deHoje} hoje`, antes(pessoasAnt), "escuro")
      + num("Tempo que ficam", siteMedio != null ? fmtSeg(siteMedio) : "–", sitesSeg.length ? "em média, por visita" : "ainda sem medição", siteAntV.length ? antes(0, fmtSeg(siteAntMedio)) : "")
      + num("Vídeos assistidos", reproducoes.length, reproducoes.length ? `por ${plural(quemPlay.size, "pessoa", "pessoas")}` : "ninguém deu play ainda", antes(eventosAnt.filter(e => e.evento === "video_play").length))
      + num("Clicaram em contato", quemContato.size, plural(contatos.length, "formulário enviado", "formulários enviados"), antes(conjAnt("click", ehContato)));
    const frase = visitantes === 0 ? `Ninguém de fora abriu seu portfólio nos últimos ${diasPeriodo} dias.`
      : `<em>${plural(visitantes, "pessoa", "pessoas")}</em> ${visitantes === 1 ? "abriu" : "abriram"} seu portfólio. ${quemPlay.size ? `${quemPlay.size} ${quemPlay.size === 1 ? "assistiu" : "assistiram"} a algum vídeo` : "Ninguém assistiu aos vídeos"} e ${quemContato.size ? `${quemContato.size} ${quemContato.size === 1 ? "clicou" : "clicaram"} em contato` : "ninguém clicou em contato"}.`;
    // cada play vai para a última visita da mesma pessoa que começou antes dele
    const playsDaVisita = new Map();
    reproducoes.forEach(e => {
      if (!e.visitante_id) return; const q = new Date(e.criado_em).getTime() + 60000;
      const v = todasVisitas.filter(x => x.visitante_id === e.visitante_id && new Date(x.data).getTime() <= q).sort((a, b) => new Date(b.data) - new Date(a.data))[0];
      if (v) playsDaVisita.set(v, [...(playsDaVisita.get(v) || []), e]);
    });
    const ontem = hoje(); ontem.setDate(ontem.getDate() - 1);
    const quando = (x) => { const d = new Date(x), k = chaveDia(d); return (k === hc ? "Hoje" : k === chaveDia(ontem) ? "Ontem" : d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "")) + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); };
    const corOrigem = (nome) => CORES_PF[Math.max(0, origens.findIndex(([n]) => n === nome)) % CORES_PF.length];
    const nomeOrigem = (n) => /^direto/i.test(n) ? "Link direto" : n;
    const cartoesVisita = ultimas.map(v => {
      const minha = ehMinha(v), sg = tempoDaVisita(v), pl = playsDaVisita.get(v) || [], orig = v.origem || "Direto";
      return `<li class="pfr-visita"><span class="pfr-origem" style="background:${corOrigem(orig)}" aria-hidden="true">${esc(nomeOrigem(orig).slice(0, 1))}</span>
        <div class="pfr-quem"><b>${esc(nomeOrigem(orig))}${minha ? " <small>(sua)</small>" : ""}</b><small>${quando(v.data)} · ${esc(v.dispositivo || "aparelho não identificado")}${v.origem_detalhe ? " · " + esc(v.origem_detalhe) : ""}</small></div>
        <div class="pfr-fez"><span class="${sg != null && sg >= 60 ? "bom" : ""}">${sg != null ? "Ficou " + fmtSeg(sg) : "Tempo não medido"}</span>${pl.length ? pl.slice(0, 3).map(e => { const s = segDe(e); return `<span class="bom">▶ ${esc(e.video_titulo || "Vídeo")}${s != null ? " · " + fmtSeg(s) : ""}</span>`; }).join("") + (pl.length > 3 ? `<span>+${pl.length - 3}</span>` : "") : `<span class="nada">Não viu vídeos</span>`}</div>
        ${v.visitante_id ? `<button class="btn pf-fui" type="button" data-fui="${esc(v.visitante_id)}" data-meu="${minha ? "0" : "1"}">${minha ? "Não fui eu" : "Fui eu"}</button>` : ""}</li>`; });
    const semVisita = `<p class="vazio">Quando alguém de fora abrir seu site, a visita aparece aqui.</p>`;
    const PESO = { atencao: 0, ideia: 1, bom: 2 };
    const dicas = leitura.slice().sort((a, b) => PESO[a.tipo] - PESO[b.tipo]);
    const liDica = (l) => `<li class="${l.tipo}"><i aria-hidden="true">${ICO_LEIT[l.tipo]}</i><span>${esc(l.texto)}</span></li>`;
    const ICO_LEIT = { bom: "✓", atencao: "!", ideia: "→" };
    sec.innerHTML = `
      <div class="pf-topo">
        <div class="pf-abas" role="tablist">${[["geral", "Resumo"], ["visitantes", "Quem visitou"], ["videos", "Vídeos"]].map(([k, t]) => `<button type="button" role="tab" class="pf-aba${abaPf === k ? " ativa" : ""}" data-pfaba="${k}" aria-selected="${abaPf === k}">${t}</button>`).join("")}</div>
        <div class="pf-periodo" role="group" aria-label="Período das métricas">${[7, 14, 30].map(n => `<button type="button" class="${diasPeriodo === n ? "ativa" : ""}" data-pfdias="${n}">${n} dias</button>`).join("")}</div>
      </div>
      <div class="ferramentas pf-ferr" style="margin-bottom:10px">
        <span style="font-size:11.5px;color:var(--suave)">${hora ? `Atualizado às ${hora}.` : "Carregando os números..."} <span id="portfolio-realtime-status" style="font-weight:600;color:#987f6e">Conectando ao tempo real…</span></span>
        <div class="direita">
          <label class="check-linha" style="margin:0;font-size:11.5px;color:var(--suave)" title="Desligado: as visitas dos seus aparelhos e da sua internet não entram nos números.">
            <input type="checkbox" id="contar-minhas"${contar ? " checked" : ""}> Contar minhas visitas</label>
          <button class="btn" type="button" id="btn-atualizar">Atualizar</button>
        </div>
      </div>
      ${!contar && minhasVisitas.length ? `<p class="analytics-nota pf-minhas">${plural(minhasVisitas.length, "visita sua ficou", "visitas suas ficaram")} de fora (aparelhos e internet que você usa no painel, ou marcadas como "Fui eu").</p>` : ""}
      <div class="pf-parte" data-parte="geral"${abaPf === "geral" ? "" : " hidden"}>
        <p class="pfr-frase">${frase}</p>
        <div class="pfr-nums">${numeros}</div>
        <div class="analytics-grade pfr-dupla">
        ${blocoPf("funil", "Até onde <em>chegaram</em>", `<span class="analytics-contagem">pessoas</span>`, visitantes === 0 ? `<p class="vazio">O caminho aparece quando chegarem visitas.</p>` :
          `<ol class="pfr-funil">${funil.slice(0, 4).map(([nome, n], i) => `<li><span class="pfr-barra" style="width:${i === 0 ? 100 : Math.max(n ? 8 : 2, Math.min(100, pct(n, visitantes)))}%"></span><b>${n}</b><span>${nome}</span><small>${i === 0 ? "" : pct(n, visitantes) + "%"}</small></li>`).join("")}</ol>`)}
        ${blocoPf("leitura", "O que <em>melhorar</em>", "", dicas.length ? `<ul class="pf-leitura pfr-dicas">${dicas.slice(0, 3).map(liDica).join("")}</ul>${dicas.length > 3 ? `<details class="pfr-mais"><summary>Ver mais ${dicas.length - 3}</summary><ul class="pf-leitura pfr-dicas">${dicas.slice(3).map(liDica).join("")}</ul></details>` : ""}` : `<p class="vazio">Com mais visitas, as dicas aparecem aqui.</p>`)}
        </div>
        ${blocoPf("recentes", "Últimas <em>visitas</em>", ultimas.length > 4 ? `<button class="btn pf-fui" type="button" data-pfir="visitantes">Ver todas</button>` : "", ultimas.length ? `<ul class="pfr-visitas">${cartoesVisita.slice(0, 4).join("")}</ul>` : semVisita, "pf-largo")}
        <div class="analytics-grade">
        ${blocoPf("grafico", `Visitas por <em>dia</em>`, `<span class="analytics-contagem">${diasPeriodo} dias</span>`, total === 0 ? `<p class="vazio">Quando chegarem novas visitas, o gráfico diário aparecerá aqui.</p>` :
          `<div class="grafico" role="img" aria-label="Visitas por dia nos últimos ${diasPeriodo} dias" style="grid-template-columns:repeat(${diasPeriodo},minmax(0,1fr))">${dias.map((d) => `
            <div class="coluna${d.chave === hc ? " hoje" : ""}" title="${d.data.toLocaleDateString("pt-BR")}: ${plural(d.n, "visita", "visitas")}">
              <span class="valor">${d.n || ""}</span><span class="barra" style="height:${maior > 0 ? (d.n / maior) * 100 : 0}%"></span><span class="dia">${d.data.getDate()}</span>
            </div>`).join("")}</div>`)}
        ${blocoPf("origens", "De onde <em>vieram</em>", "", origens.length === 0 ? `<p class="vazio">As origens aparecerão aqui conforme novas visitas forem registradas.</p>` :
          `<ul class="origens pf-origens">${origens.map(([nome, n], i) => `<li><span><i class="pf-ponto" style="background:${CORES_PF[i % CORES_PF.length]}"></i>${esc(nome)}</span><b>${n}</b><span class="trilho"><i style="width:${Math.round((n / total) * 100)}%;background:${CORES_PF[i % CORES_PF.length]}"></i></span>
            ${(() => { const det = detalhesDe(nome).filter(([d]) => d !== "sem detalhe"); return det.length ? `<ul class="pf-detalhes">${det.map(([d, k]) => `<li><span>${esc(d)}</span><b>${k}</b></li>`).join("")}</ul>` : ""; })()}</li>`).join("")}</ul>
          <p class="analytics-nota">O Facebook e o Instagram contam só que a pessoa veio deles, não de qual post, story ou bio. Para saber o lugar exato, use os links com etiqueta (aba Quem visitou).</p>`)}
        ${blocoPf("horarios", "Quando acessam", "", total === 0 ? `<p class="vazio">Os horários aparecem quando chegarem visitas.</p>` :
          `<h3 class="pf-sub" style="margin-top:0">Por horário${maxHora ? ` <small>pico às ${picoHora}h</small>` : ""}</h3>
          <div class="pf-horas" role="img" aria-label="Visitas por hora do dia">${horas.map((n, h) => `<i title="${h}h: ${plural(n, "visita", "visitas")}" style="background:rgba(168,112,88,${n ? (0.18 + 0.82 * n / maxHora).toFixed(2) : 0.07})"></i>`).join("")}</div>
          <div class="pf-horas-leg"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
          <h3 class="pf-sub">Por dia da semana</h3>
          <div class="pf-semana">${semana.map((n, i) => `<div class="${i === picoSem && n ? "pico" : ""}" title="${NOMES_SEM[i]}: ${plural(n, "visita", "visitas")}"><b>${n || ""}</b><span style="height:${maxSem ? Math.max(n ? 8 : 3, Math.round(n / maxSem * 100)) : 3}%"></span><small>${NOMES_SEM[i].slice(0, 3)}</small></div>`).join("")}</div>`)}
        ${blocoPf("botoes", "Botões e links mais clicados", `<span class="analytics-contagem">${plural(cliques.length, "clique", "cliques")}</span>`, botoesTop.length ? `<ul class="analytics-ranking">${botoesTop.slice(0,8).map(([nome,n]) => `<li><span>${esc(nome)}</span><b>${n}</b></li>`).join("")}</ul>` : `<p class="vazio">Os cliques em links e botões aparecerão aqui.</p>`)}
        ${blocoPf("paginas", "Páginas mais visitadas", "", (paginas.length ? `<ul class="analytics-ranking">${paginas.slice(0,8).map(([nome,n]) => `<li><span>${esc(nome)}</span><b>${n}</b></li>`).join("")}</ul>` : `<p class="vazio">Ainda não há páginas registradas.</p>`)
          + `<h3 class="pf-sub">Partes do site mais vistas</h3>` + (partes.length ? `<ul class="origens">${partes.slice(0, 12).map(([nome, n]) => `<li><span>${esc(nome)}</span><b>${n}</b><span class="trilho"><i style="width:${Math.round((n / Math.max(1, partes[0][1])) * 100)}%"></i></span></li>`).join("")}</ul>` : `<p class="vazio">Aparece conforme as pessoas rolarem o site (Sobre mim, Trabalhos, Contato...).</p>`))}
        </div>
      </div>
      <div class="pf-parte" data-parte="videos"${abaPf === "videos" ? "" : " hidden"}>
        <div class="pf-kpis pf-kpis-3">${kpisVideo}</div>
        <div class="analytics-grade">
        ${blocoPf("ultimos-videos", "Últimos vídeos assistidos", `<span class="analytics-contagem">${plural(reproducoes.length, "reprodução", "reproduções")}</span>`,
          recentes.length ? `<div class="analytics-lista">${recentes.map(e => { const s = segDe(e); return '<div class="analytics-linha">' + thumb(capaDo(e.video_link, e.video_titulo)) + '<div class="analytics-detalhe"><b>' + esc(e.video_titulo || "Vídeo") + '</b><small>' + esc(e.video_marca || "Portfólio") + " · " + fmtHora(e.criado_em) + '</small><small class="pf-tempo">' + (s != null ? "Assistiu " + fmtSeg(s) : e.reproducao_id ? "tempo ainda não chegou" : "sem tempo (antes da contagem)") + '</small></div></div>'; }).join("")}</div>` : `<p class="vazio">Quando alguém iniciar um vídeo no portfólio, ele aparecerá aqui.</p>`)}
        ${blocoPf("mais-videos", "Vídeos mais assistidos", "", videosTop.length ? `<div class="analytics-lista">${videosTop.slice(0, 8).map(o => `<div class="analytics-linha">${thumb(capaDo(o.link, o.nome))}<div class="analytics-detalhe pf-rank"><b>${esc(o.nome)}</b><small>${plural(o.n, "play", "plays")}${o.nSeg ? ` · média ${fmtSeg(o.seg / o.nSeg)} · total ${fmtSeg(o.seg)}` : " · sem tempo registrado ainda"}</small><span class="trilho"><i style="width:${Math.round(o.n / videosTop[0].n * 100)}%"></i></span></div></div>`).join("")}</div>` : `<p class="vazio">Ainda não há reproduções registradas.</p>`)}
        </div>
      ${blocoPf("meus-videos", `Meus vídeos <span class="analytics-contagem">${noAr.length} no ar</span>`, `<button class="btn btn-principal" type="button" id="video-novo">${ICONE.mais}Adicionar vídeo</button>`,
        faltando.videos ? `<p class="vazio">${esc(faltando.videos)}</p>` : dados.videos.length === 0 ? `<p class="vazio">Nenhum vídeo ainda. Clique em "Adicionar vídeo".</p>` : `
        <div class="tabela-caixa"><table class="tabela" id="tabela-videos">
          <thead><tr><th style="width:34px"><span class="sr-only">Ordem</span></th><th>Título</th><th>Marca</th><th>Nicho</th><th>Formato</th><th>Destaque</th><th class="acoes">Ações</th></tr></thead>
          <tbody>${dados.videos.map((v) => `
            <tr data-id="${v.id}" class="${v.visivel ? "" : "escondido"}">
              <td><button class="alca" type="button" aria-label="Arrastar para mudar a ordem (ou use as setas do teclado)">${ICONE.alca}</button></td>
              <td class="titulo-video curto">${esc(v.titulo)}${exemploTag(v)}${idYoutube(v.link) ? "" : '<span class="etiqueta e-amarela">sem link do YouTube</span>'}</td>
              <td>${esc(v.marca)}</td><td>${esc(v.nicho)}</td><td>${esc(v.formato)}</td><td>${esc(v.destaque)}</td>
              <td class="acoes">
                <button class="icone-btn" type="button" data-acao="olho" title="${v.visivel ? "No site. Clique para esconder" : "Escondido. Clique para mostrar no site"}" aria-label="${v.visivel ? "Esconder do site" : "Mostrar no site"}">${v.visivel ? ICONE.olho : ICONE.olhoFechado}</button>
                <button class="icone-btn" type="button" data-acao="editar" aria-label="Editar">${ICONE.editar}</button>
                <button class="icone-btn" type="button" data-acao="apagar" aria-label="Apagar">${ICONE.apagar}</button>
              </td>
            </tr>`).join("")}</tbody>
        </table></div>
        <p style="font-size:11.5px;color:var(--suave);margin:8px 2px 0">Arraste pela alcinha para mudar a ordem em que os vídeos aparecem no site. O olhinho mostra ou esconde do site.</p>`, "pf-largo")}
      </div>
      <div class="pf-parte" data-parte="visitantes"${abaPf === "visitantes" ? "" : " hidden"}>
        ${blocoPf("ultimas", "Quem <em>visitou</em>", `<span class="analytics-contagem">${ultimas.length ? "toque em Fui eu se alguma for sua" : ""}</span>`, ultimas.length ? `<ul class="pfr-visitas">${cartoesVisita.join("")}</ul>` : semVisita, "pf-largo")}
        <div class="analytics-grade">
        ${blocoPf("dispositivos", "Dispositivos de acesso", `<span class="analytics-contagem">${total ? Math.round((visitas.filter(v => v.dispositivo).length / total) * 100) + "% identificados" : "0 acessos"}</span>`,
          (dispositivos.length ? `<ul class="origens dispositivos-acesso">${dispositivos.map(([nome, n]) => `<li><span>${nome === "Celular" ? "▯ " : nome === "Tablet" ? "▭ " : "▣ "}${esc(nome)}</span><b>${n}</b><span class="trilho"><i style="width:${Math.round((n / total) * 100)}%"></i></span><small>${Math.round((n / total) * 100)}%</small></li>`).join("")}</ul>` : `<p class="vazio">Os dispositivos aparecerão aqui conforme novas visitas forem registradas.</p>`)
          + (semDispositivo ? `<p class="analytics-nota">${semDispositivo} visita(s) antiga(s) sem identificação de dispositivo.</p>` : ""))}
        </div>
        ${blocoPf("links", "Links com etiqueta (para saber o lugar exato)", "", `
          <p class="analytics-nota" style="margin-top:0">Use um link diferente em cada lugar. A visita aparece aqui como, por exemplo, "Instagram · Link da bio".</p>
          <ul class="pf-links">${LINKS_ETIQUETA.map(([de, nome]) => `<li><span><b>${esc(nome)}</b><small>${esc(baseSite)}?de=${esc(de)}</small></span><button class="btn" type="button" data-copiar="${esc(baseSite)}?de=${esc(de)}">Copiar</button></li>`).join("")}</ul>
          <div class="pf-link-novo"><input type="text" id="pf-link-onde" placeholder="Outro lugar, ex.: instagram post achadinhos" aria-label="Outro lugar para o link"><button class="btn" type="button" id="pf-link-criar">Criar e copiar</button></div>
          <p class="analytics-nota">No seu celular, abra uma vez <b>${esc(baseSite)}?sou-a-mari</b> dentro do navegador do Instagram e do Facebook: assim esses navegadores nunca contam como visita.</p>`, "pf-largo")}
      </div>
      <p class="analytics-nota">Privacidade: um identificador aleatório no navegador estima as pessoas diferentes. Não guardamos nome, e-mail nem o endereço de internet (só um código embaralhado, usado para reconhecer a sua internet e tirar as suas visitas). O tempo de cada vídeo chega quando a pessoa fecha o vídeo ou sai do site.</p>`;

    // minimizar e abrir cada bloco
    $$("[data-min]", sec).forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.min, lista = pfFechados(), i = lista.indexOf(id);
      if (i >= 0) lista.splice(i, 1); else lista.push(id);
      pfGuardar(lista);
      const bloco = b.closest(".pf-bloco"), fechado = i < 0;
      bloco.classList.toggle("fechado", fechado);
      b.setAttribute("aria-expanded", String(!fechado)); b.title = fechado ? "Abrir" : "Minimizar";
    }));
    $$("[data-pfir]", sec).forEach((b) => b.addEventListener("click", () => { const a = $(`[data-pfaba="${b.dataset.pfir}"]`, sec); if (a) a.click(); window.painelRolarTopo(); }));
    const copiar = async (texto) => { try { await navigator.clipboard.writeText(texto); avisar("Link copiado"); } catch (e) { avisar("Não consegui copiar: " + texto, true); } };
    $$("[data-copiar]", sec).forEach((b) => b.addEventListener("click", () => copiar(b.dataset.copiar)));
    $("#pf-link-criar").addEventListener("click", () => {
      const slug = String($("#pf-link-onde").value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
      if (!slug) { avisar("Escreva onde vai usar o link, ex.: instagram post achadinhos", true); return; }
      copiar(baseSite + "?de=" + slug);
    });
    // "Fui eu" / "Não fui eu"
    $$("[data-fui]", sec).forEach((b) => b.addEventListener("click", async () => {
      const meu = b.dataset.meu === "1";
      b.disabled = true;
      try {
        const { error } = await banco.rpc("marcar_visitante", { vid: b.dataset.fui, meu });
        if (error) throw error;
        avisar(meu ? "Pronto: as visitas desse aparelho não contam mais" : "Pronto: as visitas desse aparelho voltaram a contar");
        await atualizarPortfolio(false);
      } catch (e) { b.disabled = false; avisar("Não consegui marcar: " + (e.message || e), true); }
    }));
    $("#video-novo").addEventListener("click", () => formVideo());
    $("#btn-atualizar").addEventListener("click", () => atualizarPortfolio(true));
    $$("[data-pfdias]", sec).forEach((b) => b.addEventListener("click", () => { window.__mbPortfolioPeriodo = b.dataset.pfdias; try { localStorage.setItem("pfDias", b.dataset.pfdias); } catch (e) {} desenhar("portfolio", desenharPortfolio); }));
    $$("[data-pfaba]", sec).forEach((b) => b.addEventListener("click", () => {
      try { localStorage.setItem("pfAba", b.dataset.pfaba); } catch (e) {}
      $$("[data-pfaba]", sec).forEach((x) => { const on = x === b; x.classList.toggle("ativa", on); x.setAttribute("aria-selected", String(on)); });
      $$(".pf-parte", sec).forEach((p) => { p.hidden = p.dataset.parte !== b.dataset.pfaba; });
    }));
    $("#contar-minhas").addEventListener("change", (e) => {
      try { localStorage.setItem(CHAVE_CONTAR, e.target.checked ? "1" : "0"); } catch (er) {}
      aplicarContagem();
      avisar(e.target.checked ? "Pronto: suas visitas aparecem nos números." : "Pronto: só pessoas de fora entram nos números.");
      desenhar("portfolio", desenharPortfolio);
    });
    const tabela = $("#tabela-videos");
    if (!tabela) return;
    tabela.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-acao]");
      if (!btn) return;
      const v = dados.videos.find((x) => String(x.id) === btn.closest("tr").dataset.id);
      if (!v) return;
      if (btn.dataset.acao === "editar") formVideo(v);
      if (btn.dataset.acao === "olho") {
        if (await gravar("videos", { visivel: !v.visivel }, v.id)) { avisar(v.visivel ? "Vídeo escondido do site" : "Vídeo de volta no site"); await recarregar("videos"); }
      }
      if (btn.dataset.acao === "apagar") {
        if (await confirmar(`Apagar o vídeo "${v.titulo}"? Ele sai do site também.`) && await apagar("videos", v.id)) { avisar("Vídeo apagado"); await recarregar("videos"); }
      }
    });
    ativarArrastar(tabela);
  }

  // Arrastar pela alcinha (funciona com mouse e com o dedo) e setas do teclado
  function ativarArrastar(tabela) {
    const corpo = tabela.tBodies[0];
    let linha = null, alvo = null, emCima = false;
    corpo.addEventListener("pointerdown", (e) => {
      const alca = e.target.closest(".alca");
      if (!alca) return;
      e.preventDefault();
      linha = alca.closest("tr");
      linha.classList.add("arrastando");
      alca.setPointerCapture(e.pointerId);
    });
    corpo.addEventListener("pointermove", (e) => {
      if (!linha) return;
      $$("tr", corpo).forEach((tr) => tr.classList.remove("alvo-cima", "alvo-baixo"));
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const tr = el && el.closest("#tabela-videos tbody tr");
      if (!tr || tr === linha) { alvo = null; return; }
      const r = tr.getBoundingClientRect();
      emCima = e.clientY < r.top + r.height / 2;
      tr.classList.add(emCima ? "alvo-cima" : "alvo-baixo");
      alvo = tr;
    });
    const soltar = async () => {
      if (!linha) return;
      $$("tr", corpo).forEach((tr) => tr.classList.remove("alvo-cima", "alvo-baixo", "arrastando"));
      if (alvo) {
        if (emCima) corpo.insertBefore(linha, alvo); else corpo.insertBefore(linha, alvo.nextSibling);
        await salvarOrdem($$("tr", corpo).map((tr) => tr.dataset.id));
      }
      linha = null; alvo = null;
    };
    corpo.addEventListener("pointerup", soltar);
    corpo.addEventListener("pointercancel", soltar);
    corpo.addEventListener("keydown", async (e) => {
      const alca = e.target.closest(".alca");
      if (!alca || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const tr = alca.closest("tr");
      const vizinho = e.key === "ArrowUp" ? tr.previousElementSibling : tr.nextElementSibling;
      if (!vizinho) return;
      if (e.key === "ArrowUp") corpo.insertBefore(tr, vizinho); else corpo.insertBefore(vizinho, tr);
      const id = tr.dataset.id;
      await salvarOrdem($$("tr", corpo).map((x) => x.dataset.id));
      const nova = $(`#tabela-videos tr[data-id="${id}"] .alca`);
      if (nova) nova.focus();
    });
  }
  async function salvarOrdem(ids) {
    const mudancas = ids.map((id, i) => ({ id, ordem: i + 1 })).filter((m) => {
      const v = dados.videos.find((x) => String(x.id) === String(m.id));
      return v && v.ordem !== m.ordem;
    });
    if (!mudancas.length) return;
    const resultados = await Promise.all(mudancas.map((m) => gravar("videos", { ordem: m.ordem }, m.id)));
    if (resultados.every(Boolean)) avisar("Ordem salva. O site já mostra assim.");
    await recarregar("videos");
  }

  function formVideo(v) {
    const novo = !v;
    v = v || { visivel: true };
    abrirJanela({
      titulo: novo ? "Adicionar vídeo" : "Editar vídeo",
      corpo:
        campo({ nome: "titulo", rotulo: "Título", valor: v.titulo, obrigatorio: true }) +
        campo({ nome: "link", rotulo: "Link do YouTube", valor: v.link, obrigatorio: true, dica: "Pode ser link de Shorts ou de vídeo normal. É ele que toca no site." }) +
        `<div class="linha-campos">` +
        campo({ nome: "marca", rotulo: "Marca", valor: v.marca, lista: dados.marcas.map((m) => m.nome).filter(Boolean) }) +
        campo({ nome: "destaque", rotulo: "Destaque", valor: v.destaque, dica: 'Ex.: "+470k" ou "2,4M views"' }) +
        campo({ nome: "nicho", rotulo: "Nicho", valor: v.nicho, lista: NICHOS_SITE }) +
        campo({ nome: "formato", rotulo: "Formato", valor: v.formato, lista: FORMATOS }) +
        `</div>` +
        marcaCheck("visivel", "Mostrar no site", v.visivel !== false) +
        (v.exemplo ? marcaCheck("exemplo", "É linha de exemplo (não aparece no site)", true) : ""),
      botoes: [
        ...(novo ? [] : [{ texto: ICONE.apagar + "Apagar", classe: "btn-perigo", acao: async () => {
          if (await confirmar(`Apagar o vídeo "${v.titulo}"?`) && await apagar("videos", v.id)) { avisar("Vídeo apagado"); await recarregar("videos"); }
        } }]),
        { texto: "Cancelar" },
        { texto: "Salvar", classe: "btn-principal", acao: async () => {
          const f = lerFormulario();
          if (!f.titulo || !f.link) { avisar("Preencha o título e o link.", true); return false; }
          if (!idYoutube(f.link)) { avisar("Esse link não parece do YouTube. O site só toca vídeos do YouTube.", true); return false; }
          const linha = { titulo: f.titulo, link: f.link, marca: nulo(f.marca), destaque: nulo(f.destaque), nicho: nulo(f.nicho), formato: nulo(f.formato), visivel: f.visivel };
          if ("exemplo" in f) linha.exemplo = f.exemplo;
          if (novo) linha.ordem = Math.max(0, ...dados.videos.map((x) => numero(x.ordem))) + 1;
          if (!(await gravar("videos", linha, novo ? null : v.id))) return false;
          avisar(novo ? "Vídeo adicionado. Já está no site." : "Vídeo salvo. O site já mostra a mudança.");
          await recarregar("videos");
        } }
      ]
    });
  }

  // =========================================================
  // 2. MARCAS
  // =========================================================
  // nov/2026 (referência da Mari, tela de leads): Minhas marcas virou a tela de CONTATOS. Indicadores com mini gráfico,
  // abas (Todos, Favoritos, Novos, Conversando, Clientes, Atrasados), busca, filtro, ordem, tabela com seleção e ações em
  // massa, e o perfil do contato ao lado (Atividade, Notas, Jobs). Sem score. Ela renomeia as colunas e os status e cria
  // status novos em "Personalizar" (configuracoes, chave contatos_config); tudo editável e apagável.
  // nov/2026 (Imersão, etapa 08 "Marcas"): status de prospecção a enviar · enviado · respondeu · proposta · fechado · sem interesse.
  // Os valores antigos ficam (lead, conversando, cliente, parada), só o nome muda, para nada que já usa a tabela quebrar.
  const SITUACOES_PADRAO = [{ v: "lead", t: "A enviar" }, { v: "enviado", t: "Enviado" }, { v: "conversando", t: "Respondeu" }, { v: "proposta", t: "Proposta" }, { v: "cliente", t: "Fechado" }, { v: "parada", t: "Sem interesse" }];
  const COLUNAS_PADRAO = { contato: "Contato", marca: "Marca", email: "E-mail", status: "Status", responsavel: "Responsável", origem: "Origem", data: "Último contato" };
  const ORIGENS_CT = ["Site", "Instagram", "E-mail", "WhatsApp", "TikTok", "LinkedIn", "Indicação", "Evento", "Outro"];
  const cfgContatos = { status: null, colunas: {} };
  let SITUACOES = SITUACOES_PADRAO;
  const nomeSituacao = (s) => (SITUACOES.find((x) => x.v === s) || { t: s || "" }).t;
  const rotuloCol = (k) => cfgContatos.colunas[k] || COLUNAS_PADRAO[k];
  const estadoMarcas = { busca: "", aba: "", origem: "", status: "", nicho: "", ordem: "recente", sel: new Set(), aberto: null, abaPerfil: "notas", cfgCarregada: false, menu: null, pag: 0, chavePag: "" };
  const POR_PAGINA_CT = 25;
  const DIA = 86400000;
  const diasDesde = (iso) => { const d = paraData(iso); return d ? Math.floor((Date.now() - d.getTime()) / DIA) : null; };
  const atrasado = (m) => ["enviado", "conversando", "proposta"].includes(m.situacao) && (diasDesde(m.ultimo_contato || m.criado_em) ?? 0) > 15;
  const novoContato = (m) => (diasDesde(m.criado_em) ?? 99) <= 7;
  const iniciais = (t) => String(t || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0] || "").join("").toUpperCase() || "?";
  const tempoAtras = (iso) => { const d = diasDesde(iso); if (d === null) return ""; if (d <= 0) return "hoje"; if (d === 1) return "ontem"; if (d < 30) return `há ${d} dias`; return fmtData(iso); };

  async function carregarCfgContatos() {
    if (estadoMarcas.cfgCarregada) return; estadoMarcas.cfgCarregada = true;
    try {
      const { data } = await banco.from("configuracoes").select("valor").eq("chave", "contatos_config").maybeSingle();
      const v = data && data.valor ? (typeof data.valor === "string" ? JSON.parse(data.valor) : data.valor) : {};
      if (Array.isArray(v.status) && v.status.length) { cfgContatos.status = v.status; SITUACOES = v.status; }
      cfgContatos.colunas = v.colunas || {};
    } catch (e) { /* fica o padrão */ }
    // status que existem nos contatos e não estão na lista continuam aparecendo
    dados.marcas.forEach((m) => { if (m.situacao && !SITUACOES.some((s) => s.v === m.situacao)) SITUACOES = [...SITUACOES, { v: m.situacao, t: m.situacao }]; });
  }
  async function salvarCfgContatos() {
    const valor = JSON.stringify({ status: SITUACOES, colunas: cfgContatos.colunas });
    const { error } = await banco.from("configuracoes").upsert({ chave: "contatos_config", valor, updated_at: new Date().toISOString() }, { onConflict: "chave" });
    if (error) avisar("Não consegui salvar a personalização: " + error.message, true);
  }

  // nov/2026 (pedido da Mari): cada status é uma aba. Ao trocar a etiqueta, a marca sai da aba atual e vai para a aba
  // com o nome do status escolhido. Sem status = primeira aba (A enviar). Favoritos e Atrasados juntam marcas de qualquer status.
  const ABAS_EXTRAS = [["favoritos", "Favoritos"], ["atrasados", "Atrasados"]];
  const situacaoDe = (m) => (m.situacao && SITUACOES.some((s) => s.v === m.situacao) ? m.situacao : (SITUACOES[0] || {}).v);
  function naAba(m, aba) {
    if (aba === "favoritos") return m.favorito;
    if (aba === "atrasados") return atrasado(m);
    return situacaoDe(m) === aba;
  }
  // cores das etiquetas (paleta do painel, sem amarelo); status criados por ela ganham uma cor da lista
  const CORES_STATUS = { lead: ["#b3a191", "#f3ece4", "#6e5646"], enviado: ["#8a634b", "#efe4d8", "#6b4a35"], conversando: ["#a87058", "#f6e5da", "#8a4f34"], proposta: ["#b9833f", "#f6eadb", "#7f5418"], cliente: ["#4f7a54", "#e4eee2", "#2f5233"], parada: ["#a59c95", "#efecea", "#7a6f68"] };
  const CORES_EXTRA = [["#6f7f99", "#e8ecf2", "#45526a"], ["#9a6b8c", "#f1e6ee", "#6b4260"], ["#5f8a87", "#e3efee", "#365c59"], ["#a3684a", "#f4e4da", "#7a4127"]];
  function corStatus(v) {
    if (CORES_STATUS[v]) return CORES_STATUS[v];
    const i = Math.max(0, SITUACOES.findIndex((s) => s.v === v));
    return CORES_EXTRA[i % CORES_EXTRA.length];
  }
  const estiloStatus = (v) => { const [c, bg, tx] = corStatus(v); return `--st-c:${c};--st-bg:${bg};--st-tx:${tx}`; };
  function marcasFiltradas() {
    const b = estadoMarcas.busca.toLowerCase().replace(/^@/, "");
    const lista = dados.marcas.filter((m) => {
      if (!b && !naAba(m, estadoMarcas.aba)) return false; // a busca procura em todas as abas
      if (estadoMarcas.origem && (m.origem || "") !== estadoMarcas.origem) return false;
      if (estadoMarcas.nicho && (m.nicho || "") !== estadoMarcas.nicho) return false;
      if (!b) return true;
      return [m.nome, m.contato, arroba(m.instagram), m.email, m.responsavel, m.origem, m.telefone, m.nicho, m.site].some((c) => String(c || "").toLowerCase().includes(b));
    });
    const o = estadoMarcas.ordem;
    return lista.sort((a, z) => o === "az" ? String(a.contato || a.nome).localeCompare(String(z.contato || z.nome)) : o === "contato" ? String(z.ultimo_contato || "").localeCompare(String(a.ultimo_contato || "")) : String(z.criado_em || "").localeCompare(String(a.criado_em || "")));
  }

  // mini gráfico das últimas 8 semanas
  function spark(valores) {
    const max = Math.max(1, ...valores), w = 92, h = 30, pts = valores.map((v, i) => `${(i / Math.max(1, valores.length - 1) * w).toFixed(1)},${(h - 3 - v / max * (h - 6)).toFixed(1)}`).join(" ");
    return `<svg class="ct-spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  function semanal(filtro) { return [...Array(8)].map((_, i) => { const fim = Date.now() - (7 - i) * 7 * DIA, ini = fim - 7 * DIA; return dados.marcas.filter((m) => { const t = paraData(m.criado_em); return t && t.getTime() > ini && t.getTime() <= fim && filtro(m); }).length; }); }
  function indicadoresContatos() {
    const n30 = dados.marcas.filter((m) => (diasDesde(m.criado_em) ?? 99) <= 30).length, n60 = dados.marcas.filter((m) => { const d = diasDesde(m.criado_em) ?? 99; return d > 30 && d <= 60; }).length;
    const pct = (a, b) => b ? Math.round((a - b) / b * 100) : (a ? 100 : 0);
    const conv = dados.marcas.filter((m) => m.situacao === "conversando").length, cli = dados.marcas.filter((m) => m.situacao === "cliente").length, atr = dados.marcas.filter(atrasado).length;
    const taxa = dados.marcas.length ? Math.round(cli / dados.marcas.length * 100) : 0;
    const card = (rot, val, sub, cls, serie) => `<div class="ct-kpi"><div><small>${rot}</small><b>${val}</b><span class="${cls}">${sub}</span></div>${spark(serie)}</div>`;
    return `<div class="ct-kpis">
      ${card("Novos contatos", n30, `${pct(n30, n60) >= 0 ? "↗" : "↘"} ${Math.abs(pct(n30, n60))}% em 30 dias`, pct(n30, n60) >= 0 ? "bom" : "mal", semanal(() => true))}
      ${card(nomeSituacao("conversando") || "Conversando", conv, "negociando agora", "", semanal((m) => m.situacao === "conversando"))}
      ${card(nomeSituacao("cliente") || "Clientes", cli, `${taxa}% viraram cliente`, "bom", semanal((m) => m.situacao === "cliente"))}
      ${card("Atrasados", atr, "sem retorno há +15 dias", atr ? "mal" : "", semanal(atrasado))}
    </div>`;
  }

  async function desenharMarcas() {
    const sec = $("#aba-marcas");
    await carregarCfgContatos();
    if (!$("#ct-raiz")) {
      sec.innerHTML = `<div id="ct-raiz" class="ct">
        <section id="ct-fila" class="ct-fila" aria-label="Abordar hoje"></section>
        <div class="ct-topo"><h2>Contatos <span id="ct-total"></span></h2><div class="ct-topo-acoes"><button class="btn" type="button" id="ct-perso">Personalizar</button><button class="btn" type="button" id="marcas-importar">Importar planilha</button><input type="file" id="marcas-arquivo" accept=".csv,text/csv" hidden><button class="btn" type="button" id="marcas-csv">${ICONE.baixar}Baixar CSV</button><button class="btn btn-principal" type="button" id="marcas-nova">${ICONE.mais}Adicionar contato</button></div></div>
        <div id="ct-kpis"></div>
        <nav class="ct-abas" id="ct-abas" role="tablist" aria-label="Marcas por status"></nav>
        <div class="ct-barra"><input class="entrada ct-busca" type="search" id="marcas-busca" placeholder="Buscar por nome, marca, @, e-mail..." aria-label="Buscar contatos">
          <select class="entrada ct-sel" id="ct-f-nicho" aria-label="Filtrar por nicho"></select><select class="entrada ct-sel" id="ct-f-origem" aria-label="Filtrar por origem"></select>
          <select class="entrada ct-sel" id="ct-ordem" aria-label="Ordenar"><option value="recente">Mais recentes</option><option value="contato">Último contato</option><option value="az">Nome (A a Z)</option></select></div>
        <div id="marcas-lista"></div><div id="ct-massa"></div><aside id="ct-perfil" class="ct-perfil" hidden></aside></div>`;
      $("#marcas-busca").addEventListener("input", (e) => { estadoMarcas.busca = e.target.value.trim(); desenharListaMarcas(); });
      $("#ct-f-origem").addEventListener("change", (e) => { estadoMarcas.origem = e.target.value; desenharListaMarcas(); });
      $("#ct-f-nicho").addEventListener("change", (e) => { estadoMarcas.nicho = e.target.value; desenharListaMarcas(); });
      $("#marcas-importar").addEventListener("click", () => $("#marcas-arquivo").click());
      $("#marcas-arquivo").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await importarPlanilhaMarcas(f); });
      $("#ct-ordem").addEventListener("change", (e) => { estadoMarcas.ordem = e.target.value; desenharListaMarcas(); });
      $("#marcas-nova").addEventListener("click", () => formMarca());
      $("#ct-perso").addEventListener("click", personalizarContatos);
      $("#marcas-csv").addEventListener("click", () => {
        const lista = marcasFiltradas();
        baixarCSV(`contatos-${hojeChave()}.csv`, [rotuloCol("contato"), rotuloCol("marca"), "Site", "Instagram", "Seguidores", rotuloCol("email"), "Telefone", "Nicho", rotuloCol("status"), rotuloCol("responsavel"), rotuloCol("origem"), "Observação", rotuloCol("data")],
          lista.map((m) => [m.contato, m.nome, m.site, m.instagram, m.seguidores, m.email, m.telefone, m.nicho, nomeSituacao(m.situacao), m.responsavel, m.origem, m.obs, fmtData(m.ultimo_contato)]));
      });
      document.addEventListener("click", (e) => { if (estadoMarcas.menu && !e.target.closest(".ct-menu, [data-ct-menu]")) { estadoMarcas.menu = null; $$(".ct-menu").forEach((x) => x.remove()); } });
    }
    desenharListaMarcas();
    desenharFila();
    if (abaAtual === "sazonal") desenharSazonal();
  }

  // ABORDAR HOJE (18/12/2026, pedido da Mari): 5 marcas "A enviar" por dia, favoritas primeiro e depois as mais antigas.
  // A lista do dia fica em configuracoes "abordar_hoje" {dia, ids, pulados}. Nada é enviado sozinho: os botões só abrem o canal.
  const fila = { cfg: null, templates: null, carregando: null };
  const FILA_TAM = 5;
  // iguais aos DEFAULT_TEMPLATES do aplicativo (admin/gestao); os templates que ela criar na Prospecção têm preferência
  const TEMPLATES_PADRAO = [
    { canal: "Instagram DM", texto: "Oi! Tudo bem?\nSou criadora de conteúdo UGC e vim aqui porque AMO a [MARCA]!\nJá trabalho criando conteúdos autênticos para marcas e acho que seria incrível mostrar [PRODUTO/SERVIÇO] da forma que eu uso no dia a dia.\nPosso te mandar meu portfólio?" },
    { canal: "E-mail", texto: "Olá,\nMe chamo [SEU NOME] e sou criadora de conteúdo UGC especializada em [NICHO].\nAcompanho a [MARCA] há um tempo e acredito que meu estilo de conteúdo se conectaria muito bem com a proposta da marca.\nGostaria de propor uma parceria para criação de conteúdos autênticos.\nPosso enviar meu portfólio e valores?\nAguardo seu retorno!\nAtenciosamente,\n[SEU NOME]" },
    { canal: "WhatsApp", texto: "Olá! Sou [SEU NOME], criadora de UGC\nVi que vocês trabalham com [PRODUTO] e acho que posso criar conteúdos incríveis!\nPosso mandar meu portfólio?" },
  ];
  function canaisDe(m) {
    const ig = arroba(m.instagram), l = [];
    if (/\S+@\S+\.\S+/.test(m.email || "")) l.push({ canal: "E-mail", rot: "E-mail", href: "mailto:" + encodeURIComponent(String(m.email).trim()).replace(/%40/g, "@") });
    if (soDigitos(m.telefone).length >= 10) l.push({ canal: "WhatsApp", rot: "WhatsApp", href: linkWhats(m.telefone) });
    if (ig) l.push({ canal: "Instagram DM", rot: "Instagram", href: `https://instagram.com/${encodeURIComponent(ig)}` });
    if (/^(https?:\/\/)?[^\s/:]+\.[^\s]+$/i.test(String(m.site || "").trim())) l.push({ canal: "Formulário", rot: "Site ou formulário", href: /^https?:/i.test(m.site.trim()) ? m.site.trim() : "https://" + m.site.trim() });
    return l;
  }
  async function carregarFila() {
    const [c, t] = await Promise.all([
      banco.from("configuracoes").select("valor").eq("chave", "abordar_hoje").maybeSingle(),
      banco.from("app_state").select("templates:data->templates, prospeccoes:data->prospeccoes").limit(1).maybeSingle(),
    ]);
    if (c.error) throw c.error;
    let v = null; try { v = c.data && c.data.valor ? (typeof c.data.valor === "string" ? JSON.parse(c.data.valor) : c.data.valor) : null; } catch (e) { /* começa de novo */ }
    fila.cfg = v && Array.isArray(v.ids) ? { dia: v.dia, ids: v.ids.map(String), pulados: (v.pulados || []).map(String), foco: v.foco || "" } : { dia: "", ids: [], pulados: [] };
    fila.templates = t.data && Array.isArray(t.data.templates) ? t.data.templates : [];
    fila.prospeccoes = t.data && Array.isArray(t.data.prospeccoes) ? t.data.prospeccoes : [];
    await carregarSazonal();
  }
  async function guardarFila() {
    const { error } = await banco.from("configuracoes").upsert({ chave: "abordar_hoje", valor: JSON.stringify(fila.cfg), updated_at: new Date().toISOString() }, { onConflict: "chave" });
    if (error) avisar("Não consegui guardar a fila de hoje: " + error.message, true);
  }
  // completa a lista do dia; marca enviada continua contando como uma das 5
  function montarFila() {
    const c = fila.cfg, antes = JSON.stringify(c), hoje = hojeChave();
    if (c.dia !== hoje) { c.dia = hoje; c.ids = []; c.pulados = []; }
    const focos = focosAtivos(), chaveFoco = focos.map((f) => f.id + ":" + f.palavras.join(",")).join("|");
    if ((c.foco || "") !== chaveFoco) { c.foco = chaveFoco; c.ids = c.ids.filter((id) => { const m = dados.marcas.find((x) => String(x.id) === id); return m && situacaoDe(m) !== "lead"; }); }
    const pesoFoco = (m) => { const i = focos.findIndex((f) => combinaSaz(m, f)); return i < 0 ? 99 : i; };
    const nomes = new Set(c.ids.map((id) => normSaz((dados.marcas.find((m) => String(m.id) === id) || {}).nome)));
    c.ids = c.ids.filter((id) => dados.marcas.some((m) => String(m.id) === id));
    dados.marcas.filter((m) => situacaoDe(m) === "lead" && !m.exemplo && !c.ids.includes(String(m.id)) && !c.pulados.includes(String(m.id)))
      .sort((a, z) => pesoFoco(a) - pesoFoco(z) || Number(Boolean(z.favorito)) - Number(Boolean(a.favorito)) || String(a.criado_em || "").localeCompare(String(z.criado_em || "")) || Number(a.id) - Number(z.id))
      .filter((m) => { const n = normSaz(m.nome); if (nomes.has(n)) return false; nomes.add(n); return true; })
      .slice(0, Math.max(0, FILA_TAM - c.ids.length)).forEach((m) => c.ids.push(String(m.id)));
    return JSON.stringify(c) !== antes;
  }
  function textoAbordagem(m, canal) {
    const doCanal = (l) => l.filter((t) => t && t.texto && t.canal === canal);
    const meus = doCanal(fila.templates || []);
    const t = meus[meus.length - 1] || doCanal(TEMPLATES_PADRAO)[0] || TEMPLATES_PADRAO[1];
    const nicho = String(m.nicho || "").replace(/\s*\(.*?\)/g, "").split("·")[0].trim().toLowerCase();
    let x = t.texto.replace(/\[MARCA\]/gi, () => m.nome || "").replace(/\[SEU NOME\]/gi, "Mari Bonetto");
    if (nicho && nicho !== "a confirmar") x = x.replace(/\[NICHO\]/gi, () => nicho);
    return x;
  }
  async function desenharFila() {
    const box = $("#ct-fila"); if (!box || faltando.marcas) return;
    if (!fila.cfg) {
      try { await (fila.carregando = fila.carregando || carregarFila()); }
      catch (e) { fila.carregando = null; box.innerHTML = `<p class="vazio">Não consegui abrir a fila de hoje. Recarregue a página.</p>`; return; }
    }
    if (montarFila()) guardarFila();
    const itens = fila.cfg.ids.map((id) => dados.marcas.find((m) => String(m.id) === id)).filter(Boolean);
    const abertas = itens.filter((m) => situacaoDe(m) === "lead"), feitas = itens.length - abertas.length;
    const focos = focosAtivos(), pontos = itens.map((_, i) => `<i class="${i < feitas ? "ok" : ""}"></i>`).join("");
    box.innerHTML = `<div class="ct-fila-cab"><div><h2>Abordar <em>hoje</em></h2>
        <button type="button" class="ct-fila-foco" data-fila-foco>${focos.length ? `Foco: ${esc(focos.map((f) => f.nome).join(" e "))}` : "Escolher um foco sazonal"}</button></div>
        ${itens.length ? `<div class="ct-fila-prog"><span>${feitas} de ${itens.length} feitas</span><div aria-hidden="true">${pontos}</div></div>` : ""}</div>
      ${abertas.length ? `<div class="ct-fila-lista">${abertas.map((m) => {
        const cs = canaisDe(m), f = focos.find((x) => combinaSaz(m, x));
        return `<article class="ct-fc" data-fila="${esc(m.id)}"><button type="button" class="ct-fc-pular" data-f="pular" title="Pular hoje" aria-label="Pular ${esc(m.nome)} hoje">Pular</button>
          <span class="ct-fc-av" aria-hidden="true">${esc(iniciais(m.nome))}</span>
          <div class="ct-fc-nome"><b>${esc(m.nome)}${m.favorito ? ` <span class="ct-fav" title="Favorita">★</span>` : ""}</b><small>${esc(m.nicho || "Sem nicho")}</small>${f ? `<span class="ct-fc-tag">${esc(f.nome)}</span>` : ""}</div>
          <div class="ct-fc-canais">${cs.length ? cs.map((c) => `<a href="${esc(c.href)}" title="${esc(c.rot)}" aria-label="${esc(c.rot)} de ${esc(m.nome)}" ${c.canal === "E-mail" ? "" : `target="_blank" rel="noopener"`}>${IC_CANAL[c.canal]}</a>`).join("") : `<button type="button" data-f="editar">Adicionar contato</button>`}</div>
          <button type="button" class="btn btn-principal" data-f="copiar">Copiar abordagem</button><button type="button" class="btn ct-fc-ok" data-f="enviado">Já enviei</button></article>`;
      }).join("")}</div>` : `<p class="ct-fila-fim">${itens.length ? "Tudo feito por hoje. Amanhã tem mais 5." : "Nenhuma marca em \"A enviar\" para hoje."}</p>`}`;
    const bf = $("[data-fila-foco]", box); if (bf) bf.addEventListener("click", () => mostrarAba("sazonal"));
    $$("[data-f]", box).forEach((b) => b.addEventListener("click", async () => {
      const m = dados.marcas.find((x) => String(x.id) === b.closest("[data-fila]").dataset.fila); if (!m) return;
      const a = b.dataset.f;
      if (a === "editar") return formMarca(m);
      if (a === "copiar") {
        const x = textoAbordagem(m, (canaisDe(m)[0] || {}).canal);
        try { await navigator.clipboard.writeText(x); avisar(/\[[^\]]+\]/.test(x) ? "Copiado. Complete o que está entre colchetes antes de enviar." : "Abordagem copiada"); }
        catch (e) { await painelDialogo.texto("Copie a abordagem:", x, { linhas: 8 }); }
        return;
      }
      b.disabled = true;
      if (a === "pular") { const id = String(m.id); fila.cfg.ids = fila.cfg.ids.filter((i) => i !== id); fila.cfg.pulados.push(id); montarFila(); await guardarFila(); desenharFila(); return; }
      if (await gravar("marcas", { situacao: "enviado", ultimo_contato: hojeChave() }, m.id)) { avisar(`${m.nome} foi para "${nomeSituacao("enviado")}"`); await recarregar("marcas"); }
      else b.disabled = false;
    }));
  }

  // SAZONAL (18/12/2026, pedido da Mari): datas do ano com a janela para abordar e as marcas que combinam (pelas palavras no
  // nicho ou no nome). Tudo editável, em configuracoes "marcas_sazonal" {focos, campanhas}. Os focos entram primeiro na fila do dia.
  const tracoSaz = (d) => `<svg class="traco" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC_CANAL = { "E-mail": tracoSaz('<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>'), "WhatsApp": ICONE.whats, "Instagram DM": tracoSaz('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01"/>'), "Formulário": tracoSaz('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.6 5.2 3.6 8.5s-1 6.1-3.6 8.5c-2.6-2.4-3.6-5.2-3.6-8.5s1-6.1 3.6-8.5z"/>') };
  const normSaz = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const SAZ_PADRAO = { focos: ["casa", "volta"], campanhas: [
    { id: "casa", nome: "Casa bonita", data: "2027-01-31", de: "2026-12-18", ate: "2027-01-31", ideia: "Quero deixar minha casa bonita: trocar o piso, pintar, colar adesivo e acertar a decoração. Rende antes e depois de cada cantinho.", palavras: ["decor", "decoracao", "piso", "vinilico", "revestimento", "tinta", "pintura", "adesivo", "papel de parede", "quadros", "tapete", "cortina", "iluminacao", "construcao"], sugestoes: [["Suvinil", "Casa · Pintura"], ["Tintas Coral", "Casa · Pintura"], ["Iquine", "Casa · Pintura"], ["Tarkett", "Casa · Piso"], ["Durafloor", "Casa · Piso"], ["Con-Tact", "Casa · Adesivos"], ["Leroy Merlin", "Casa · Construção e decoração"], ["Tok&Stok", "Casa · Decoração"]] },
    { id: "volta", nome: "Volta às aulas", data: "2027-02-01", de: "2026-12-18", ate: "2027-01-20", ideia: "A correria da mãe em janeiro: comprar, etiquetar e organizar tudo. Só mãos, mochila e materiais em cena, sem criança aparecendo.", palavras: ["papelaria", "caderno", "mochila", "lancheira", "escolar", "etiqueta", "infantil calcados"], sugestoes: [["Faber-Castell", "Papelaria"], ["Tilibra", "Papelaria"], ["BIC", "Papelaria"], ["Stabilo", "Papelaria"], ["Maped", "Papelaria"], ["Kalunga", "Papelaria"], ["Sestini", "Mochilas"]] },
    { id: "carnaval", nome: "Carnaval", data: "2027-02-09", de: "2026-12-20", ate: "2027-01-25", ideia: "Make que aguenta, conforto e cuidado depois da folia.", palavras: ["maquiagem", "bebidas", "calcados"], sugestoes: [] },
    { id: "mulher", nome: "Dia da Mulher", data: "2027-03-08", de: "2027-01-07", ate: "2027-02-16", ideia: "Autocuidado real de quem cuida de tudo.", palavras: ["skincare", "maquiagem", "semijoias", "saude intima"], sugestoes: [] },
    { id: "pascoa", nome: "Páscoa", data: "2027-03-28", de: "2027-01-27", ate: "2027-03-08", ideia: "Mesa posta, doce e presente feito em casa.", palavras: ["doces", "casa e cozinha"], sugestoes: [] },
    { id: "maes", nome: "Dia das Mães", data: "2027-05-09", de: "2027-03-10", ate: "2027-04-19", ideia: "O presente que a mãe quer de verdade.", palavras: ["perfumaria", "skincare", "semijoias", "casa e cozinha", "cabelos"], sugestoes: [] },
    { id: "namorados", nome: "Dia dos Namorados", data: "2027-06-12", de: "2027-04-13", ate: "2027-05-23", ideia: "Presente certeiro e jantar em casa.", palavras: ["perfumaria", "underwear", "semijoias", "relogios"], sugestoes: [] },
    { id: "pais", nome: "Dia dos Pais", data: "2027-08-08", de: "2027-06-09", ate: "2027-07-19", ideia: "O que dar para quem diz que não precisa de nada.", palavras: ["relogios", "oculos", "bebidas"], sugestoes: [] },
    { id: "criancas", nome: "Dia das Crianças", data: "2027-10-12", de: "2027-08-13", ate: "2027-09-22", ideia: "Guia de presente pelo olhar da mãe, sem criança aparecendo.", palavras: ["infantil", "papelaria"], sugestoes: [] },
    { id: "black", nome: "Black Friday", data: "2027-11-26", de: "2027-09-15", ate: "2027-10-31", ideia: "O que vale esperar para comprar com desconto.", palavras: ["marketplace", "e commerce", "lava loucas", "tecnologia"], sugestoes: [] },
    { id: "natal", nome: "Natal", data: "2027-12-25", de: "2027-10-10", ate: "2027-11-30", ideia: "Casa arrumada, mesa bonita e presente resolvido.", palavras: ["decoracao", "casa e cozinha", "doces", "perfumaria"], sugestoes: [] },
  ] };
  const saz = { cfg: null, aberta: "" };
  async function carregarSazonal() {
    const { data, error } = await banco.from("configuracoes").select("valor").eq("chave", "marcas_sazonal").maybeSingle();
    if (error) throw error;
    let v = null; try { v = data && data.valor ? (typeof data.valor === "string" ? JSON.parse(data.valor) : data.valor) : null; } catch (e) { /* usa o padrão */ }
    saz.cfg = v && Array.isArray(v.campanhas) ? { focos: v.focos || [], campanhas: v.campanhas } : JSON.parse(JSON.stringify(SAZ_PADRAO));
  }
  async function salvarSazonal() {
    const { error } = await banco.from("configuracoes").upsert({ chave: "marcas_sazonal", valor: JSON.stringify(saz.cfg), updated_at: new Date().toISOString() }, { onConflict: "chave" });
    if (error) avisar("Não consegui salvar: " + error.message, true);
    return !error;
  }
  const combinaSaz = (m, c) => { const t = " " + normSaz(`${m.nicho || ""} ${m.nome || ""}`) + " "; return c.palavras.some((p) => { const n = normSaz(p); return n && t.includes(" " + n); }); };
  const focosAtivos = () => (saz.cfg ? saz.cfg.focos.map((id) => saz.cfg.campanhas.find((c) => c.id === id)).filter((c) => c && c.ate >= hojeChave()) : []);
  // lê as marcas guardadas na Prospecção ("Piso Vinílico | Nome", contatos dentro das notas)
  function prospSaz(c) {
    const tem = new Set(dados.marcas.map((m) => normSaz(m.nome)));
    return (fila.prospeccoes || []).map((p) => {
      const partes = String(p.marca || "").split("|").map((x) => x.trim()), n = String(p.notas || ""), contato = (n.match(/Contato:([^\n]*)/i) || [])[1] || "";
      const ig = n.match(/@([\w.]+)\s*·/), em = contato.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/), tel = contato.match(/\(?\d{2}\)?\s?\d{4,5}-?\d{4}/), site = contato.replace(/[\w.+-]+@[\w.-]+/g, "").match(/[\w-]+(\.[\w-]+)*\.com(\.br)?(\/[\w./-]*)?/i);
      return { nome: partes[partes.length - 1], nicho: partes.length > 1 ? (/piso/i.test(partes[0]) ? "Casa · Piso vinílico" : partes[0]) : "", instagram: ig ? "@" + ig[1] : null, email: em ? em[0] : null, telefone: tel ? tel[0] : null, site: site ? site[0] : null, obs: n || null, origem: "Prospecção" };
    }).filter((p) => p.nome && !tem.has(normSaz(p.nome)) && combinaSaz(p, c));
  }
  async function porNaBase(lista) {
    const linhas = lista.map((l) => ({ ...l, situacao: "lead" }));
    if (!(await gravar("marcas", linhas))) return;
    avisar(`${plural(lista.length, "marca entrou", "marcas entraram")} em "${nomeSituacao("lead")}"`);
    await recarregar("marcas");
  }
  const diaMes = (iso) => { const [, m, d] = String(iso || "").split("-"); return d ? `${d}/${m}` : ""; };
  const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  function faseSaz(c) {
    const h = hojeChave(), dias = (a) => Math.round((Date.parse(a) - Date.parse(h)) / 864e5);
    if (h > c.data) return { k: "fim", t: "Já passou" };
    if (h > c.ate) return { k: "tarde", t: "Janela encerrada" };
    if (h >= c.de) { const d = dias(c.ate); return { k: "agora", t: d ? `Abordar agora, até ${diaMes(c.ate)}` : "Último dia para abordar" }; }
    return { k: "depois", t: `Abordar a partir de ${diaMes(c.de)}` };
  }
  async function desenharSazonal() {
    const sec = $("#aba-sazonal"); if (!sec) return;
    if (!fila.cfg) {
      sec.innerHTML = `<p class="vazio">Abrindo as datas…</p>`;
      try { await (fila.carregando = fila.carregando || carregarFila()); } catch (e) { fila.carregando = null; sec.innerHTML = `<p class="vazio">Não consegui abrir as datas. Recarregue a página.</p>`; return; }
    }
    const lista = saz.cfg.campanhas.slice().sort((a, z) => Number(faseSaz(a).k === "fim") - Number(faseSaz(z).k === "fim") || a.data.localeCompare(z.data));
    const sel = lista.find((c) => c.id === saz.aberta) || lista.find((c) => saz.cfg.focos[0] === c.id) || lista[0];
    const doSel = sel ? dados.marcas.filter((m) => combinaSaz(m, sel)) : [], prosp = sel ? prospSaz(sel) : [];
    const jaTem = new Set([...dados.marcas, ...prosp].map((m) => normSaz(m.nome)));
    const ideias = sel ? (sel.sugestoes || []).filter(([n]) => !jaTem.has(normSaz(n))) : [];
    const qt = (v) => doSel.filter((m) => situacaoDe(m) === v).length, foco = sel && saz.cfg.focos.includes(sel.id), fs = sel && faseSaz(sel);
    const linha = (m, i, base) => `<li><span class="sz-av">${esc(iniciais(m.nome))}</span><div><b>${esc(m.nome)}</b><small>${esc(m.nicho || "")}</small></div><span class="sz-canais">${canaisDe(m).map((c) => `<a href="${esc(c.href)}" title="${esc(c.rot)}" aria-label="${esc(c.rot)} de ${esc(m.nome)}" ${c.canal === "E-mail" ? "" : `target="_blank" rel="noopener"`}>${IC_CANAL[c.canal]}</a>`).join("")}</span>${base ? `<span class="ct-pill sz-st" style="${estiloStatus(situacaoDe(m))}"><i class="ct-dot"></i>${esc(nomeSituacao(situacaoDe(m)))}</span>` : `<button type="button" class="btn" data-sz-um="${i}">Trazer</button>`}</li>`;
    sec.innerHTML = `<div class="sz"><div class="ct-fila-cab sz-cab"><h2>Datas para <em>aproveitar</em></h2><button type="button" class="btn btn-principal" data-sz-nova>${ICONE.mais}Nova data</button></div>
      <div class="sz-datas" role="tablist" aria-label="Datas sazonais">${lista.map((c) => { const f = faseSaz(c), [, m, d] = c.data.split("-"); return `<button type="button" role="tab" aria-selected="${c === sel}" class="sz-data ${f.k}${c === sel ? " on" : ""}" data-sz="${esc(c.id)}"><span class="sz-dia"><small>${MES_CURTO[Number(m) - 1] || ""}</small><b>${esc(d)}</b></span><span class="sz-nome"><b>${esc(c.nome)}</b><small>${esc(f.t)}</small></span></button>`; }).join("")}</div>
      ${sel ? `<section class="sz-det"><header><div><span class="sz-fase">${esc(fs.t)}</span><h3>${esc(sel.nome)}</h3><p>${esc(sel.ideia || "")}</p></div>
          <div class="sz-nums"><span><b>${qt("lead") + prosp.length}</b>para abordar</span><span><b>${doSel.filter((m) => !["lead", "parada", "cliente"].includes(situacaoDe(m))).length}</b>em andamento</span><span><b>${qt("cliente")}</b>fechadas</span></div>
          <div class="sz-acoes"><button type="button" class="btn" data-sz-foco aria-pressed="${foco}">${foco ? "✓ Na fila do dia" : "Pôr na fila do dia"}</button><button type="button" class="btn" data-sz-editar>Editar</button></div></header>
        <div class="sz-corpo">${prosp.length ? `<div class="sz-bloco"><div class="sz-bt"><h4>Da sua Prospecção <span>${prosp.length}</span></h4><button type="button" class="btn btn-principal" data-sz-todas>Trazer todas</button></div><ul class="sz-lista">${prosp.map((m, i) => linha(m, i, false)).join("")}</ul></div>` : ""}
          <div class="sz-bloco"><div class="sz-bt"><h4>Suas marcas <span>${doSel.length}</span></h4></div>${doSel.length ? `<ul class="sz-lista">${doSel.map((m, i) => linha(m, i, true)).join("")}</ul>` : `<p class="vazio">Nenhuma marca sua combina ainda. Em Editar, mude as palavras que procuram as marcas.</p>`}</div>
          ${ideias.length ? `<div class="sz-bloco"><div class="sz-bt"><h4>Ideias para pesquisar</h4></div><p class="sz-dica">Toque no nome para procurar o contato. O + guarda em "${esc(nomeSituacao("lead"))}".</p><div class="sz-chips">${ideias.map(([n, k], i) => `<span><a href="https://www.google.com/search?q=${encodeURIComponent(n + " instagram contato parcerias creators")}" target="_blank" rel="noopener">${esc(n)}</a><button type="button" data-sz-ideia="${i}" aria-label="Guardar ${esc(n)}">+</button></span>`).join("")}</div></div>` : ""}</div></section>` : ""}</div>`;
    $$("[data-sz]", sec).forEach((b) => b.addEventListener("click", () => { saz.aberta = b.dataset.sz; const x = $(".sz-datas", sec).scrollLeft; desenharSazonal(); $(".sz-datas", sec).scrollLeft = x; }));
    $("[data-sz-nova]", sec).addEventListener("click", () => formSazonal());
    if (!sel) return;
    $("[data-sz-editar]", sec).addEventListener("click", () => formSazonal(sel));
    $("[data-sz-foco]", sec).addEventListener("click", async () => { saz.cfg.focos = foco ? saz.cfg.focos.filter((i) => i !== sel.id) : [...saz.cfg.focos, sel.id]; if (await salvarSazonal()) avisar(foco ? `${sel.nome} saiu da fila do dia` : `${sel.nome} entrou na fila do dia`); desenharSazonal(); desenharFila(); });
    const todas = $("[data-sz-todas]", sec); if (todas) todas.addEventListener("click", () => { todas.disabled = true; porNaBase(prosp); });
    $$("[data-sz-um]", sec).forEach((b) => b.addEventListener("click", () => { b.disabled = true; porNaBase([prosp[b.dataset.szUm]]); }));
    $$("[data-sz-ideia]", sec).forEach((b) => b.addEventListener("click", () => { const [nome, nicho] = ideias[b.dataset.szIdeia]; b.disabled = true; porNaBase([{ nome, nicho, origem: "Sazonal · " + sel.nome }]); }));
  }
  function formSazonal(c) {
    const v = c || { nome: "", data: "", de: hojeChave(), ate: "", ideia: "", palavras: [] };
    abrirJanela({
      titulo: c ? "Editar data" : "Nova data",
      corpo: campo({ nome: "nome", rotulo: "Nome", valor: v.nome, obrigatorio: true }) + `<div class="linha-campos">` + campo({ nome: "data", rotulo: "Data", tipo: "date", valor: v.data, obrigatorio: true }) + campo({ nome: "de", rotulo: "Abordar de", tipo: "date", valor: v.de }) + campo({ nome: "ate", rotulo: "Abordar até", tipo: "date", valor: v.ate }) + `</div>` +
        campo({ nome: "ideia", rotulo: "Minha ideia para essa data", tipo: "textarea", valor: v.ideia }) + campo({ nome: "palavras", rotulo: "Palavras que procuram as marcas", valor: v.palavras.join(", "), dica: "Separe por vírgula. Vale nicho ou nome da marca. Ex.: tapete, cortina, Suvinil" }),
      botoes: [...(c ? [{ texto: ICONE.apagar + "Apagar", classe: "btn-perigo", acao: async () => { if (!(await painelDialogo.confirmar(`Apagar a data "${c.nome}"? As marcas continuam na sua base.`, { ok: "Apagar", perigo: true }))) return false; saz.cfg.campanhas = saz.cfg.campanhas.filter((x) => x.id !== c.id); saz.cfg.focos = saz.cfg.focos.filter((i) => i !== c.id); await salvarSazonal(); desenharSazonal(); } }] : []), { texto: "Cancelar" },
        { texto: "Salvar", classe: "btn-principal", acao: async () => {
          const f = lerFormulario();
          if (!f.nome || !f.data) { avisar("Preencha o nome e a data.", true); return false; }
          const ate = f.ate || f.data, de = f.de || hojeChave();
          if (de > ate) { avisar("O começo da abordagem precisa ser antes do fim.", true); return false; }
          const n = { ...(c || { id: "d" + Date.now().toString(36), sugestoes: [] }), nome: f.nome, data: f.data, de, ate, ideia: f.ideia, palavras: f.palavras.split(",").map((x) => x.trim()).filter(Boolean) };
          saz.cfg.campanhas = c ? saz.cfg.campanhas.map((x) => (x.id === c.id ? n : x)) : [...saz.cfg.campanhas, n];
          if (!(await salvarSazonal())) return false;
          saz.aberta = n.id; avisar("Data salva"); desenharSazonal();
        } }],
    });
  }
  document.addEventListener("painel:aba", (e) => { if (e.detail === "sazonal") desenharSazonal(); if (e.detail === "marcas" && $("#ct-fila")) desenharFila(); });

  function desenharListaMarcas() {
    const caixa = $("#marcas-lista"); if (!caixa) return;
    $("#ct-total").textContent = dados.marcas.length;
    $("#ct-kpis").innerHTML = indicadoresContatos();
    const chaves = [...SITUACOES.map((s) => s.v), ...ABAS_EXTRAS.map(([k]) => k)];
    if (!chaves.includes(estadoMarcas.aba)) estadoMarcas.aba = (SITUACOES[0] || {}).v || "favoritos";
    const buscando = Boolean(estadoMarcas.busca);
    const abaBtn = (k, t, extra) => `<button type="button" role="tab" aria-selected="${!buscando && estadoMarcas.aba === k}" data-ct-aba="${esc(k)}" class="${extra ? "extra" : "st"}${!buscando && estadoMarcas.aba === k ? " on" : ""}" ${extra ? "" : `style="${estiloStatus(k)}"`}>${extra ? (k === "favoritos" ? "★ " : "") : `<i class="ct-dot"></i>`}${esc(t)}<span>${dados.marcas.filter((m) => naAba(m, k)).length}</span></button>`;
    $("#ct-abas").innerHTML = SITUACOES.map((s) => abaBtn(s.v, s.t, false)).join("") + `<span class="ct-abas-sep" aria-hidden="true"></span>` + ABAS_EXTRAS.map(([k, t]) => abaBtn(k, t, true)).join("");
    $$("[data-ct-aba]").forEach((b) => b.addEventListener("click", () => { estadoMarcas.aba = b.dataset.ctAba; if (estadoMarcas.busca) { estadoMarcas.busca = ""; const i = $("#marcas-busca"); if (i) i.value = ""; } desenharListaMarcas(); }));
    const origens = [...new Set([...ORIGENS_CT, ...dados.marcas.map((m) => m.origem).filter(Boolean)])];
    const nichos = [...new Set(dados.marcas.map((m) => m.nicho).filter(Boolean))].sort((a, z) => a.localeCompare(z));
    $("#ct-f-nicho").innerHTML = `<option value="">Todos os nichos</option>${nichos.map((o) => `<option ${estadoMarcas.nicho === o ? "selected" : ""}>${esc(o)}</option>`).join("")}`;
    $("#ct-f-origem").innerHTML = `<option value="">Todas as origens</option>${origens.map((o) => `<option ${estadoMarcas.origem === o ? "selected" : ""}>${esc(o)}</option>`).join("")}`;
    if (faltando.marcas) { caixa.innerHTML = `<p class="vazio">${esc(faltando.marcas)}</p>`; return; }
    const filtradas = marcasFiltradas();
    const chavePag = [estadoMarcas.busca, estadoMarcas.aba, estadoMarcas.origem, estadoMarcas.nicho, estadoMarcas.ordem].join("|");
    if (chavePag !== estadoMarcas.chavePag) { estadoMarcas.chavePag = chavePag; estadoMarcas.pag = 0; }
    const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA_CT));
    estadoMarcas.pag = Math.min(estadoMarcas.pag, paginas - 1);
    const iniPag = estadoMarcas.pag * POR_PAGINA_CT, lista = filtradas.slice(iniPag, iniPag + POR_PAGINA_CT);
    estadoMarcas.sel = new Set([...estadoMarcas.sel].filter((id) => dados.marcas.some((m) => String(m.id) === id)));
    const nomeAba = (ABAS_EXTRAS.find(([k]) => k === estadoMarcas.aba) || [])[1] || nomeSituacao(estadoMarcas.aba);
    if (!lista.length) caixa.innerHTML = `<p class="vazio">${dados.marcas.length ? (estadoMarcas.busca ? "Nenhuma marca encontrada nessa busca." : `Nenhuma marca em "${esc(nomeAba)}" agora.`) : "Sua base ainda está vazia. Clique em \"Adicionar contato\" ou espere os contatos do formulário do site."}</p>`;
    else caixa.innerHTML = `<div class="tabela-caixa ct-tabela-caixa"><table class="tabela ct-tabela">
        <thead><tr><th class="ct-chk"><input type="checkbox" id="ct-todos" aria-label="Selecionar todos desta página" ${lista.every((m) => estadoMarcas.sel.has(String(m.id))) ? "checked" : ""}></th>${["marca", "email", "status", "origem", "data"].map((k) => `<th class="ct-c-${k}">${esc(rotuloCol(k))}</th>`).join("")}<th class="ct-mais"></th></tr></thead>
        <tbody>${lista.map((m) => {
          const ig = arroba(m.instagram), id = String(m.id), sel = estadoMarcas.sel.has(id);
          return `<tr class="clicavel${sel ? " sel" : ""}${String(estadoMarcas.aberto) === id ? " aberto" : ""}" data-id="${id}">
            <td class="ct-chk"><input type="checkbox" data-ct-sel="${id}" ${sel ? "checked" : ""} aria-label="Selecionar"></td>
            <td class="ct-c-marca"><div class="ct-pessoa"><span class="ct-av">${esc(iniciais(m.nome))}</span><div class="ct-nomes"><b>${esc(m.nome)}</b>${m.favorito ? ` <span class="ct-fav" title="Favorito">★</span>` : ""}${exemploTag(m)}${m.contato && m.contato.trim().toLowerCase() !== String(m.nome || "").trim().toLowerCase() ? `<small class="ct-ig">Contato: ${esc(m.contato)}</small>` : ""}${ig ? `<small class="ct-ig">@${esc(ig)}${m.seguidores ? ` · ${esc(m.seguidores)}` : ""}</small>` : ""}${m.nicho ? `<small class="ct-ig">${esc(m.nicho)}</small>` : ""}</div></div></td>
            <td class="ct-c-email">${m.email ? `<a class="link-mini" title="${esc(m.email)}" href="mailto:${esc(m.email)}">${esc(m.email)}</a>` : ""}</td>
            <td class="ct-c-status"><label class="ct-pill" style="${estiloStatus(situacaoDe(m))}"><i class="ct-dot"></i><select class="ct-status" data-ct-status="${id}" aria-label="Status">${SITUACOES.map((s) => `<option value="${esc(s.v)}" ${s.v === situacaoDe(m) ? "selected" : ""}>${esc(s.t)}</option>`).join("")}</select></label></td>
            <td class="ct-c-origem">${esc(m.origem || "")}</td>
            <td class="ct-c-data">${fmtData(m.ultimo_contato)}${atrasado(m) ? `<small class="ct-atraso">sem retorno</small>` : ""}</td>
            <td class="ct-mais"><button type="button" class="icone-btn" data-ct-menu="${id}" aria-label="Mais opções">⋯</button></td>
          </tr>`;
        }).join("")}</tbody></table></div>
      <p style="font-size:11.5px;color:var(--suave);margin:8px 2px 0">${plural(filtradas.length, "contato", "contatos")}${estadoMarcas.busca ? " em todas as abas" : ""}. Toque na linha para abrir o perfil.</p>
      ${paginas > 1 ? `<nav class="ct-pag" aria-label="Páginas"><button type="button" class="btn" data-ct-pag="-1" ${estadoMarcas.pag ? "" : "disabled"}>‹ Anterior</button><span>${iniPag + 1} a ${iniPag + lista.length} de ${filtradas.length}</span><button type="button" class="btn" data-ct-pag="1" ${estadoMarcas.pag < paginas - 1 ? "" : "disabled"}>Próxima ›</button></nav>` : ""}`;
    $$("[data-ct-pag]", caixa).forEach((b) => b.addEventListener("click", () => { estadoMarcas.pag += Number(b.dataset.ctPag); desenharListaMarcas(); caixa.scrollIntoView({ block: "start" }); }));
    const todos = $("#ct-todos", caixa);
    if (todos) todos.addEventListener("change", () => { lista.forEach((m) => todos.checked ? estadoMarcas.sel.add(String(m.id)) : estadoMarcas.sel.delete(String(m.id))); desenharListaMarcas(); });
    $$("[data-ct-sel]", caixa).forEach((c) => c.addEventListener("change", () => { c.checked ? estadoMarcas.sel.add(c.dataset.ctSel) : estadoMarcas.sel.delete(c.dataset.ctSel); desenharListaMarcas(); }));
    $$("[data-ct-status]", caixa).forEach((s) => s.addEventListener("change", async () => {
      const m = dados.marcas.find((x) => String(x.id) === s.dataset.ctStatus), tr = s.closest("tr");
      if (tr) tr.classList.add("ct-saindo");
      if (await gravar("marcas", { situacao: s.value }, s.dataset.ctStatus)) { avisar(`${(m && (m.contato || m.nome)) || "Marca"} foi para "${nomeSituacao(s.value)}"`); await recarregar("marcas"); }
      else if (tr) tr.classList.remove("ct-saindo");
    }));
    $$("[data-ct-menu]", caixa).forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); menuContato(b, dados.marcas.find((x) => String(x.id) === b.dataset.ctMenu)); }));
    const tb = $("tbody", caixa);
    if (tb) tb.addEventListener("click", (e) => {
      if (e.target.closest("a, input, select, button")) return;
      const tr = e.target.closest("tr"); if (tr) abrirPerfil(tr.dataset.id);
    });
    desenharMassa(); desenharPerfil();
  }

  function menuContato(bt, m) {
    $$(".ct-menu").forEach((x) => x.remove()); if (!m) return;
    const r = bt.getBoundingClientRect(), menu = document.createElement("div");
    menu.className = "ct-menu"; estadoMarcas.menu = m.id;
    menu.style.top = (r.bottom + window.scrollY + 4) + "px"; menu.style.left = Math.max(8, r.right + window.scrollX - 190) + "px";
    menu.innerHTML = `<button type="button" data-a="perfil">Abrir perfil</button><button type="button" data-a="editar">Editar</button><button type="button" data-a="fav">${m.favorito ? "Tirar dos favoritos" : "Favoritar"}</button>${m.telefone ? `<button type="button" data-a="whats">Chamar no WhatsApp</button>` : ""}<button type="button" data-a="apagar" class="perigo">Excluir</button>`;
    document.body.appendChild(menu);
    menu.addEventListener("click", async (e) => {
      const a = e.target.closest("[data-a]"); if (!a) return; menu.remove(); estadoMarcas.menu = null;
      if (a.dataset.a === "perfil") abrirPerfil(String(m.id));
      if (a.dataset.a === "editar") formMarca(m);
      if (a.dataset.a === "fav" && await gravar("marcas", { favorito: !m.favorito }, m.id)) await recarregar("marcas");
      if (a.dataset.a === "whats") window.open(linkWhats(m.telefone), "_blank", "noopener");
      if (a.dataset.a === "apagar" && await confirmar(`Excluir "${m.contato || m.nome}" da sua base?`) && await apagar("marcas", m.id)) { avisar("Contato excluído"); if (String(estadoMarcas.aberto) === String(m.id)) estadoMarcas.aberto = null; await recarregar("marcas"); }
    });
  }

  // barra de ações em massa (aparece quando ela marca contatos)
  function desenharMassa() {
    const box = $("#ct-massa"); if (!box) return;
    const n = estadoMarcas.sel.size;
    box.innerHTML = n ? `<div class="ct-massa"><span>Selecionados: ${n}</span>
      <label>Status <select class="entrada" id="ct-m-status"><option value="">mudar…</option>${SITUACOES.map((s) => `<option value="${esc(s.v)}">${esc(s.t)}</option>`).join("")}</select></label>
      <button type="button" class="btn" id="ct-m-resp">${ICONE.editar}Responsável</button><button type="button" class="btn" id="ct-m-fav">${ICONE.estrela}Favoritar</button>
      <button type="button" class="btn" id="ct-m-apagar">${ICONE.apagar}Excluir</button><button type="button" class="btn ct-m-sair" id="ct-m-sair">Descartar</button></div>` : "";
    if (!n) return;
    const ids = [...estadoMarcas.sel];
    const emTodos = async (linha, msg) => { const r = await Promise.all(ids.map((id) => gravar("marcas", linha, id))); if (r.every(Boolean)) avisar(msg); await recarregar("marcas"); };
    $("#ct-m-status").addEventListener("change", (e) => { if (e.target.value) { const v = e.target.value; estadoMarcas.sel.clear(); emTodos({ situacao: v }, `${plural(ids.length, "marca foi", "marcas foram")} para "${nomeSituacao(v)}"`); } });
    $("#ct-m-resp").addEventListener("click", async () => { const v = await painelDialogo.texto(`Responsável pelos ${n} contatos (ex.: Eu, Assessoria, Agência). Deixe vazio para tirar.`, ""); if (v !== null) emTodos({ responsavel: v.trim() || null }, "Responsável salvo"); });
    $("#ct-m-fav").addEventListener("click", () => emTodos({ favorito: true }, "Favoritados"));
    $("#ct-m-apagar").addEventListener("click", async () => {
      if (!(await confirmar(`Excluir ${plural(n, "contato", "contatos")} da sua base?`))) return;
      for (const id of ids) await apagar("marcas", id);
      estadoMarcas.sel.clear(); avisar("Contatos excluídos"); await recarregar("marcas");
    });
    $("#ct-m-sair").addEventListener("click", () => { estadoMarcas.sel.clear(); desenharListaMarcas(); });
  }

  // perfil do contato ao lado (no celular abre por cima)
  function abrirPerfil(id) { estadoMarcas.aberto = id; desenharListaMarcas(); }
  function desenharPerfil() {
    const box = $("#ct-perfil"); if (!box) return;
    const m = dados.marcas.find((x) => String(x.id) === String(estadoMarcas.aberto));
    const raiz = $("#ct-raiz"); if (raiz) raiz.classList.toggle("com-perfil", Boolean(m));
    if (!m) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    const ig = arroba(m.instagram), notas = Array.isArray(m.notas) ? m.notas : [], ab = estadoMarcas.abaPerfil;
    const jobs = (dados.campanhas || []).filter((c) => String(c.cliente || c.marca || "").trim().toLowerCase() === String(m.nome || "").trim().toLowerCase());
    const atividade = [
      m.criado_em && { t: m.criado_em, x: `Entrou na base${m.origem ? " pelo " + m.origem : ""}` },
      m.ultimo_contato && { t: m.ultimo_contato, x: "Último contato" },
      ...notas.map((n) => ({ t: n.em, x: "Nota: " + String(n.texto || "").slice(0, 60) })),
    ].filter(Boolean).sort((a, b) => String(b.t).localeCompare(String(a.t)));
    const IP = { marca: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V5h10v15M14 9h6v11M7 8h4M7 12h4M7 16h4"/></svg>', ig: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/></svg>', mail: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>', tel: '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>' };
    box.innerHTML = `<div class="ct-p-cab"><span>${ICONE.alca}Perfil do contato</span><button type="button" class="icone-btn" id="ct-p-fechar" aria-label="Fechar">✕</button></div>
      <div class="ct-p-id"><span class="ct-av grande">${esc(iniciais(m.contato || m.nome))}</span><div class="ct-p-dados"><b>${esc(m.contato || m.nome)}</b>
        <small>${IP.marca}${esc(m.nome)}</small>
        ${ig ? `<small>${IP.ig}<a class="link-mini" href="https://instagram.com/${encodeURIComponent(ig)}" target="_blank" rel="noopener">@${esc(ig)}</a></small>` : ""}
        ${m.email ? `<small>${IP.mail}<a class="link-mini" href="mailto:${esc(m.email)}">${esc(m.email)}</a></small>` : ""}${m.telefone ? `<small>${IP.tel}${esc(m.telefone)}</small>` : ""}
        ${m.site ? `<small>${IP.marca}<a class="link-mini" href="${esc(/^https?:/i.test(m.site) ? m.site : "https://" + m.site)}" target="_blank" rel="noopener">Site / produto</a></small>` : ""}
        ${m.seguidores || m.nicho ? `<small>${esc([m.seguidores ? m.seguidores + " seguidores" : "", m.nicho].filter(Boolean).join(" · "))}</small>` : ""}</div></div>
      <div class="ct-p-acoes">${m.telefone ? `<a class="btn btn-principal" href="${linkWhats(m.telefone)}" target="_blank" rel="noopener">${ICONE.whats}Chamar no WhatsApp</a>` : m.email ? `<a class="btn btn-principal" href="mailto:${esc(m.email)}">Enviar e-mail</a>` : ""}<button type="button" class="btn" id="ct-p-editar">${ICONE.editar}Editar perfil</button></div>
      <nav class="ct-p-abas">${[["atividade", "Atividade"], ["notas", "Notas"], ["jobs", "Jobs"]].map(([k, t]) => `<button type="button" data-ct-p="${k}" class="${ab === k ? "on" : ""}">${t}${k === "notas" && notas.length ? ` (${notas.length})` : ""}</button>`).join("")}</nav>
      <div class="ct-p-corpo">${ab === "notas" ? `${notas.length ? notas.slice().reverse().map((n) => `<div class="ct-nota"><span class="ct-av mini">${esc(iniciais("Você"))}</span><div><b>Você</b> <small>${esc(tempoAtras(n.em))}</small><p>${esc(n.texto)}</p></div><button type="button" class="icone-btn" data-ct-nota-x="${esc(n.id)}" aria-label="Apagar nota">${ICONE.apagar}</button></div>`).join("") : `<p class="vazio">Nenhuma nota ainda.${m.obs ? "" : ""}</p>`}${m.obs ? `<div class="ct-nota obs"><div><b>Observação</b><p>${esc(m.obs)}</p></div></div>` : ""}
          <form class="ct-p-nova" id="ct-p-nova"><textarea class="entrada" id="ct-p-texto" rows="2" placeholder="Escreva uma nota sobre esse contato…"></textarea><button class="btn btn-principal" type="submit">Salvar</button></form>`
        : ab === "jobs" ? (jobs.length ? jobs.map((c) => `<div class="ct-nota"><div><b>${esc(c.titulo || c.nome || "Campanha")}</b><small>${esc([c.status, c.prazo && fmtData(c.prazo)].filter(Boolean).join(" · "))}</small></div></div>`).join("") : `<p class="vazio">Nenhum job com "${esc(m.nome)}" em UGC's & Publis ainda.</p>`)
        : (atividade.length ? atividade.map((a) => `<div class="ct-ativ"><i></i><div><b>${esc(a.x)}</b><small>${esc(fmtData(a.t))}</small></div></div>`).join("") : `<p class="vazio">Sem atividade registrada.</p>`)}</div>`;
    $("#ct-p-fechar", box).addEventListener("click", () => { estadoMarcas.aberto = null; desenharListaMarcas(); });
    $("#ct-p-editar", box).addEventListener("click", () => formMarca(m));
    $$("[data-ct-p]", box).forEach((b) => b.addEventListener("click", () => { estadoMarcas.abaPerfil = b.dataset.ctP; desenharPerfil(); }));
    const f = $("#ct-p-nova", box);
    if (f) f.addEventListener("submit", async (e) => {
      e.preventDefault(); const t = $("#ct-p-texto", box).value.trim(); if (!t) return;
      const novas = [...notas, { id: Math.random().toString(36).slice(2, 10), texto: t, em: new Date().toISOString() }];
      if (await gravar("marcas", { notas: novas, ultimo_contato: hojeChave() }, m.id)) { avisar("Nota salva"); await recarregar("marcas"); }
    });
    $$("[data-ct-nota-x]", box).forEach((b) => b.addEventListener("click", async () => {
      if (!(await confirmar("Apagar esta nota?"))) return;
      if (await gravar("marcas", { notas: notas.filter((n) => n.id !== b.dataset.ctNotaX) }, m.id)) await recarregar("marcas");
    }));
  }

  // renomear colunas e status, criar status novo e apagar status sem uso
  function personalizarContatos() {
    const usados = (v) => dados.marcas.filter((m) => m.situacao === v).length;
    abrirJanela({
      titulo: "Personalizar contatos",
      corpo: `<p class="dica-campo" style="margin-top:0">Mude o nome das colunas e dos status do jeito que fizer sentido para você.</p>
        <h4 style="margin:10px 0 6px">Colunas</h4><div class="linha-campos">${Object.keys(COLUNAS_PADRAO).map((k) => campo({ nome: "col_" + k, rotulo: COLUNAS_PADRAO[k], valor: rotuloCol(k) })).join("")}</div>
        <h4 style="margin:14px 0 6px">Status</h4><div class="linha-campos">${SITUACOES.map((s, i) => campo({ nome: "st_" + i, rotulo: `Status ${i + 1}${usados(s.v) ? ` (${usados(s.v)} contato${usados(s.v) === 1 ? "" : "s"})` : " (sem uso: deixe vazio para apagar)"}`, valor: s.t })).join("")}
          ${campo({ nome: "st_novo", rotulo: "Criar status novo", valor: "", dica: "Ex.: Proposta enviada" })}</div>`,
      botoes: [{ texto: "Voltar ao padrão", acao: async () => { SITUACOES = SITUACOES_PADRAO.concat(SITUACOES.filter((s) => !SITUACOES_PADRAO.some((p) => p.v === s.v) && usados(s.v))); cfgContatos.colunas = {}; await salvarCfgContatos(); desenharListaMarcas(); avisar("Nomes padrão de volta"); } },
        { texto: "Cancelar" },
        { texto: "Salvar", classe: "btn-principal", acao: async () => {
          const f = lerFormulario();
          cfgContatos.colunas = {}; Object.keys(COLUNAS_PADRAO).forEach((k) => { const v = String(f["col_" + k] || "").trim(); if (v && v !== COLUNAS_PADRAO[k]) cfgContatos.colunas[k] = v; });
          const nova = [];
          SITUACOES.forEach((s, i) => { const t = String(f["st_" + i] || "").trim(); if (t) nova.push({ v: s.v, t }); else if (usados(s.v)) nova.push(s); });
          const tn = String(f.st_novo || "").trim();
          if (tn) { const v = tn.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "status_" + Date.now(); if (!nova.some((s) => s.v === v)) nova.push({ v, t: tn }); }
          if (!nova.length) { avisar("Deixe pelo menos um status.", true); return false; }
          SITUACOES = nova; await salvarCfgContatos(); desenharListaMarcas(); avisar("Personalização salva");
        } }]
    });
  }

  // Importar planilha CSV (do Excel ou do Google Planilhas). Lê ; ou , e reconhece as colunas pelo nome do título.
  function lerCSV(texto) {
    texto = texto.replace(/^\uFEFF/, "");
    const prim = texto.split(/\r?\n/)[0] || "", sep = (prim.match(/;/g) || []).length >= (prim.match(/,/g) || []).length ? ";" : (prim.includes("\t") ? "\t" : ",");
    const linhas = []; let lin = [], cel = "", aspas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (aspas) { if (c === '"') { if (texto[i + 1] === '"') { cel += '"'; i++; } else aspas = false; } else cel += c; }
      else if (c === '"') aspas = true;
      else if (c === sep) { lin.push(cel); cel = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && texto[i + 1] === "\n") i++; lin.push(cel); linhas.push(lin); lin = []; cel = ""; }
      else cel += c;
    }
    if (cel || lin.length) { lin.push(cel); linhas.push(lin); }
    return linhas.filter((l) => l.some((x) => x.trim()));
  }
  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  // título da coluna -> campo da tabela marcas (a primeira regra que bater ganha)
  const COLUNAS_IMPORTAR = [
    ["seguidores", /seguidor/], ["instagram", /instagram|^@|perfil/], ["email", /e-?mail/], ["telefone", /whats|telefone|celular|outro contato/],
    ["site", /site|link|url/], ["contato", /pessoa|contato|responsavel pelo contato/], ["nicho", /nicho|segmento|categoria/],
    ["origem", /origem|onde encontr/], ["situacao", /status|situa/], ["obs", /observ|nota/], ["ultimo_contato", /data/], ["nome", /nome|marca|empresa/],
  ];
  function dataDoCSV(t) {
    t = String(t || "").trim(); let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null;
  }
  async function importarPlanilhaMarcas(arquivo) {
    if (!/\.csv$/i.test(arquivo.name) && !/csv/.test(arquivo.type)) { avisar("Salve a planilha como CSV antes (no Excel: Salvar como > CSV).", true); return; }
    const linhas = lerCSV(await arquivo.text());
    if (linhas.length < 2) { avisar("A planilha está vazia ou só tem o título.", true); return; }
    const mapa = linhas[0].map((t) => { const n = semAcento(t); const achou = COLUNAS_IMPORTAR.find(([, re]) => re.test(n)); return achou ? achou[0] : null; });
    if (!mapa.includes("nome")) { avisar("Não achei a coluna com o nome da marca. O título da coluna precisa ter \"Nome\", \"Marca\" ou \"Empresa\".", true); return; }
    const vazio = (v) => !v || /^(nao encontrado|n\/a|-)/.test(semAcento(v));
    const ja = new Set(dados.marcas.map((m) => semAcento(m.nome)));
    const novas = []; let repetidas = 0;
    for (const l of linhas.slice(1)) {
      const m = {}, extras = [];
      mapa.forEach((k, i) => { const v = (l[i] || "").replace(/\s+[—–]\s+/g, " · ").trim(); if (!v) return; if (!k) { extras.push(`${linhas[0][i]}: ${v}`); return; } if (k === "obs" && m.obs) m.obs += "\n" + v; else if (!m[k]) m[k] = v; });
      if (!m.nome || l.filter((x) => x.trim()).length < 2) continue; // linha de nota solta no fim da planilha
      if (ja.has(semAcento(m.nome))) { repetidas++; continue; }
      ["email", "telefone", "site", "instagram"].forEach((k) => { if (vazio(m[k])) delete m[k]; });
      if (m.email) { const e = m.email.match(/[\w.+-]+@[\w-]+\.[\w.-]+/); if (e && e[0] !== m.email) extras.push("E-mail: " + m.email); m.email = e ? e[0] : null; }
      if (m.telefone) { const tel = m.telefone.replace(/https?:\/\/\S+/g, "").match(/\(?\d[\d\s().-]{7,}\d/); if (tel) { extras.push("Contato: " + m.telefone); m.telefone = tel[0].replace(/\D/g, ""); } else { extras.push("Contato: " + m.telefone); delete m.telefone; } }
      if (m.instagram) { const ig = m.instagram.match(/instagram\.com\/([\w.]+)/i); m.instagram = "@" + (ig ? ig[1] : m.instagram.replace(/^@/, "")); }
      if (m.situacao) { const s = SITUACOES.find((x) => semAcento(x.t) === semAcento(m.situacao) || x.v === semAcento(m.situacao)); m.situacao = s ? s.v : m.situacao; }
      else m.situacao = SITUACOES[0] ? SITUACOES[0].v : "lead";
      if (m.ultimo_contato) m.ultimo_contato = dataDoCSV(m.ultimo_contato);
      if (!m.origem) m.origem = "Planilha";
      if (extras.length) m.obs = [m.obs, ...extras].filter(Boolean).join("\n");
      ja.add(semAcento(m.nome)); novas.push(m);
    }
    if (!novas.length) { avisar(repetidas ? `Todas as ${repetidas} marcas já estavam na sua base.` : "Não achei marcas para importar.", true); return; }
    if (!(await confirmar(`Importar ${plural(novas.length, "marca", "marcas")}?${repetidas ? ` (${repetidas} já estavam na base e vão ficar como estão.)` : ""}`, "Importar", "btn-principal"))) return;
    const { error } = await banco.from("marcas").insert(novas);
    if (error) { avisar("Não consegui importar: " + error.message, true); return; }
    avisar(`${plural(novas.length, "marca importada", "marcas importadas")}`);
    await recarregar("marcas");
  }

  function formMarca(m) {
    const novo = !m;
    m = m || { situacao: SITUACOES[0] ? SITUACOES[0].v : "lead", ultimo_contato: hojeChave() };
    const origens = [...new Set([...ORIGENS_CT, ...dados.marcas.map((x) => x.origem).filter(Boolean)])];
    abrirJanela({
      titulo: novo ? "Adicionar contato" : "Editar contato",
      corpo:
        `<div class="linha-campos">` +
        campo({ nome: "contato", rotulo: rotuloCol("contato") + " (pessoa)", valor: m.contato, dica: "Quem fala com você na marca" }) +
        campo({ nome: "nome", rotulo: rotuloCol("marca"), valor: m.nome, obrigatorio: true }) +
        campo({ nome: "site", rotulo: "Site", valor: m.site, dica: "Site ou link do produto" }) +
        campo({ nome: "instagram", rotulo: "Instagram", valor: m.instagram, dica: "Ex.: @marca" }) +
        campo({ nome: "seguidores", rotulo: "Seguidores", valor: m.seguidores, dica: "Ex.: 73,7 mil" }) +
        campo({ nome: "nicho", rotulo: "Nicho", valor: m.nicho, lista: [...new Set(dados.marcas.map((x) => x.nicho).filter(Boolean))] }) +
        campo({ nome: "email", rotulo: rotuloCol("email"), valor: m.email, tipo: "email" }) +
        campo({ nome: "telefone", rotulo: "Telefone / WhatsApp", valor: m.telefone, dica: "Com DDD. Ex.: 11999999999" }) +
        campo({ nome: "situacao", rotulo: rotuloCol("status"), tipo: "select", valor: m.situacao, opcoes: SITUACOES }) +
        campo({ nome: "responsavel", rotulo: rotuloCol("responsavel"), valor: m.responsavel, dica: "Ex.: Eu, Assessoria, Agência" }) +
        campo({ nome: "origem", rotulo: rotuloCol("origem"), valor: m.origem, lista: origens }) +
        campo({ nome: "ultimo_contato", rotulo: rotuloCol("data"), tipo: "date", valor: m.ultimo_contato || "" }) +
        `</div>` +
        campo({ nome: "obs", rotulo: "Observação", tipo: "textarea", valor: m.obs }) +
        marcaCheck("favorito", "Favorito", Boolean(m.favorito)) +
        (m.exemplo ? marcaCheck("exemplo", "É linha de exemplo", true) : ""),
      botoes: [
        ...(novo ? [] : [{ texto: ICONE.apagar + "Excluir", classe: "btn-perigo", acao: async () => {
          if (await confirmar(`Excluir "${m.contato || m.nome}" da sua base?`) && await apagar("marcas", m.id)) { avisar("Contato excluído"); if (String(estadoMarcas.aberto) === String(m.id)) estadoMarcas.aberto = null; await recarregar("marcas"); }
        } }]),
        { texto: "Cancelar" },
        { texto: "Salvar", classe: "btn-principal", acao: async () => {
          const f = lerFormulario();
          if (!f.nome) { avisar("Preencha o nome da marca.", true); return false; }
          const linha = { nome: f.nome, contato: nulo(f.contato), site: nulo(f.site), seguidores: nulo(f.seguidores), nicho: nulo(f.nicho), instagram: nulo(f.instagram), email: nulo(f.email), telefone: nulo(f.telefone), situacao: f.situacao, responsavel: nulo(f.responsavel), origem: nulo(f.origem), ultimo_contato: nulo(f.ultimo_contato), obs: nulo(f.obs), favorito: Boolean(f.favorito) };
          if ("exemplo" in f) linha.exemplo = f.exemplo;
          if (!(await gravar("marcas", linha, novo ? null : m.id))) return false;
          avisar(novo ? "Contato adicionado" : "Contato salvo");
          await recarregar("marcas");
        } }
      ]
    });
  }

  // =========================================================
  // 3. CALENDÁRIO
  // =========================================================
  const TIPOS_CAL = ["gravar", "editar", "postar"];
  const NOME_TIPO = { gravar: "Gravar", editar: "Editar", postar: "Postar", prazo: "Prazo de campanha" };
  const estadoCal = { mes: (() => { const d = hoje(); d.setDate(1); return d; })(), tipo: "" };
  const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

  function itensDoCalendario() {
    const itens = dados.calendario
      .filter((c) => !estadoCal.tipo || c.tipo === estadoCal.tipo)
      .map((c) => ({ dia: String(c.data || "").slice(0, 10), texto: c.titulo + (c.marca ? " · " + c.marca : ""), classe: "t-" + c.tipo, feito: c.status === "feito", origem: "cal", linha: c }));
    if (!estadoCal.tipo) {
      dados.campanhas.filter((c) => c.prazo).forEach((c) => {
        itens.push({ dia: String(c.prazo).slice(0, 10), texto: "Prazo: " + c.campanha + (c.cliente ? " · " + c.cliente : ""), classe: "t-prazo", feito: c.status === "Entregue", origem: "camp", linha: c });
      });
    }
    return itens;
  }

  function desenharCalendario() {
    const sec = $("#aba-calendario");
    const mes = estadoCal.mes;
    const primeiro = new Date(mes.getFullYear(), mes.getMonth(), 1);
    const diasNoMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const recuo = (primeiro.getDay() + 6) % 7;
    const semanas = Math.ceil((recuo + diasNoMes) / 7);
    const inicio = new Date(primeiro); inicio.setDate(1 - recuo);
    const itens = itensDoCalendario();
    const porDia = {};
    itens.forEach((it) => { (porDia[it.dia] = porDia[it.dia] || []).push(it); });
    const hc = hojeChave();

    let celulas = "";
    for (let i = 0; i < semanas * 7; i++) {
      const d = new Date(inicio); d.setDate(inicio.getDate() + i);
      const k = chaveDia(d);
      const lista = porDia[k] || [];
      const fora = d.getMonth() !== mes.getMonth();
      celulas += `<div class="cal-dia${fora ? " fora" : ""}${k === hc ? " hoje" : ""}" data-dia="${k}">
        <span class="cal-num">${d.getDate()}</span>
        <button class="cal-mais-btn" type="button" data-novo="${k}" aria-label="Adicionar em ${d.toLocaleDateString("pt-BR")}">+</button>
        ${lista.slice(0, 3).map((it, j) => `<button type="button" class="cal-item ${it.classe}${it.feito ? " feito" : ""}" data-item="${k}|${j}" title="${esc(NOME_TIPO[it.classe.slice(2)] + ": " + it.texto)}">${esc(it.texto)}</button>`).join("")}
        ${lista.length > 3 ? `<button type="button" class="cal-ver-mais" data-ver="${k}">+${lista.length - 3} mais</button>` : ""}
      </div>`;
    }

    // Ficou pra trás
    const atrasados = [
      ...dados.calendario.filter((c) => c.status !== "feito" && c.data && diasAte(c.data) < 0).map((c) => ({ tipo: "cal", linha: c, dias: -diasAte(c.data), titulo: c.titulo, marca: c.marca, rotulo: NOME_TIPO[c.tipo] || c.tipo })),
      ...dados.campanhas.filter((c) => c.status !== "Entregue" && c.prazo && diasAte(c.prazo) < 0).map((c) => ({ tipo: "camp", linha: c, dias: -diasAte(c.prazo), titulo: "Prazo: " + c.campanha, marca: c.cliente, rotulo: "Campanha" }))
    ].sort((a, b) => b.dias - a.dias);

    const nomeMesBruto = mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    const nomeMes = nomeMesBruto.charAt(0).toUpperCase() + nomeMesBruto.slice(1);
    sec.innerHTML = `
      <div class="cal-cabeca">
        <button class="icone-btn" type="button" id="cal-antes" aria-label="Mês anterior">${ICONE.esquerda}</button>
        <h2>${esc(nomeMes)}</h2>
        <button class="icone-btn" type="button" id="cal-depois" aria-label="Próximo mês">${ICONE.direita}</button>
        <button class="btn" type="button" id="cal-hoje">Este mês</button>
        <div class="chips" role="group" aria-label="Filtrar por tipo">
          ${[["", "Todos"], ...TIPOS_CAL.map((t) => [t, NOME_TIPO[t]])].map(([v, t]) => `<button type="button" class="chip${estadoCal.tipo === v ? " ativo" : ""}" data-tipo="${v}">${t}</button>`).join("")}
        </div>
        <div class="direita" style="margin-left:auto"><button class="btn btn-principal" type="button" id="cal-novo">${ICONE.mais}Adicionar</button></div>
      </div>
      <div class="cal-grade">${SEMANA.map((s) => `<div class="cal-semana">${s}</div>`).join("")}${celulas}</div>
      <div class="legenda"><span><i class="t-gravar"></i>Gravar</span><span><i class="t-editar"></i>Editar</span><span><i class="t-postar"></i>Postar</span><span><i class="t-prazo"></i>Prazo de campanha (vem da aba Campanhas)</span></div>
      <div class="bloco" style="margin-top:16px">
        <div class="bloco-titulo"><h2>Ficou pra trás</h2></div>
        ${atrasados.length === 0 ? `<p class="vazio">Nada atrasado. Tudo em dia.</p>` : `<ul class="lista-simples">${atrasados.map((a, i) => `
          <li><div class="cresce"><b style="font-weight:500">${esc(a.titulo)}</b>${exemploTag(a.linha)}<br><small>${esc(a.rotulo)}${a.marca ? " · " + esc(a.marca) : ""}</small></div>
          <span class="etiqueta e-vermelha">há ${plural(a.dias, "dia", "dias")}</span>
          ${a.tipo === "cal" ? `<button class="btn" type="button" data-feito="${i}">Marcar feito</button>` : `<button class="btn" type="button" data-camp="${i}">Abrir</button>`}</li>`).join("")}</ul>`}
      </div>`;

    $("#cal-antes").addEventListener("click", () => { estadoCal.mes = new Date(mes.getFullYear(), mes.getMonth() - 1, 1); desenharCalendario(); });
    $("#cal-depois").addEventListener("click", () => { estadoCal.mes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1); desenharCalendario(); });
    $("#cal-hoje").addEventListener("click", () => { const d = hoje(); d.setDate(1); estadoCal.mes = d; desenharCalendario(); });
    $("#cal-novo").addEventListener("click", () => formCalendario(null, hc));
    $$(".chip", sec).forEach((c) => c.addEventListener("click", () => { estadoCal.tipo = c.dataset.tipo; desenharCalendario(); }));
    $(".cal-grade", sec).addEventListener("click", (e) => {
      const item = e.target.closest("[data-item]");
      if (item) { const [k, j] = item.dataset.item.split("|"); abrirItem(porDia[k][Number(j)]); return; }
      const ver = e.target.closest("[data-ver]");
      if (ver) { abrirDia(ver.dataset.ver, porDia[ver.dataset.ver] || []); return; }
      const novo = e.target.closest("[data-novo]");
      if (novo) { formCalendario(null, novo.dataset.novo); return; }
      const dia = e.target.closest(".cal-dia");
      if (dia) formCalendario(null, dia.dataset.dia);
    });
    $$("[data-feito]", sec).forEach((b) => b.addEventListener("click", async () => {
      const a = atrasados[Number(b.dataset.feito)];
      if (await gravar("calendario", { status: "feito" }, a.linha.id)) { avisar("Marcado como feito"); await recarregar("calendario"); }
    }));
    $$("[data-camp]", sec).forEach((b) => b.addEventListener("click", () => { mostrarAba("campanhas"); formCampanha(atrasados[Number(b.dataset.camp)].linha); }));
  }

  function abrirItem(it) {
    if (!it) return;
    if (it.origem === "camp") { mostrarAba("campanhas"); formCampanha(it.linha); return; }
    formCalendario(it.linha);
  }
  function abrirDia(k, lista) {
    abrirJanela({
      titulo: paraData(k).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }),
      corpo: `<ul class="lista-simples">${lista.map((it, i) => `<li><span class="pilula ${it.classe}">${esc(NOME_TIPO[it.classe.slice(2)])}</span><div class="cresce" style="${it.feito ? "text-decoration:line-through;color:var(--suave)" : ""}">${esc(it.texto)}</div><button class="btn" type="button" data-abrir="${i}">Abrir</button></li>`).join("")}</ul>`,
      botoes: [{ texto: "Fechar" }, { texto: ICONE.mais + "Adicionar neste dia", classe: "btn-principal", acao: () => { setTimeout(() => formCalendario(null, k), 0); } }],
      aoAbrir: (corpo) => $$("[data-abrir]", corpo).forEach((b) => b.addEventListener("click", () => { janela.close(); setTimeout(() => abrirItem(lista[Number(b.dataset.abrir)]), 0); }))
    });
  }

  function formCalendario(c, dia) {
    const novo = !c;
    c = c || { tipo: estadoCal.tipo || "gravar", data: dia || hojeChave(), status: "a fazer" };
    abrirJanela({
      titulo: novo ? "Adicionar ao calendário" : "Editar item do calendário",
      corpo:
        campo({ nome: "titulo", rotulo: "O que fazer", valor: c.titulo, obrigatorio: true }) +
        `<div class="linha-campos">` +
        campo({ nome: "marca", rotulo: "Marca", valor: c.marca, lista: dados.marcas.map((m) => m.nome).filter(Boolean) }) +
        campo({ nome: "data", rotulo: "Data", tipo: "date", valor: String(c.data || "").slice(0, 10) }) +
        campo({ nome: "tipo", rotulo: "Tipo", tipo: "select", valor: c.tipo, opcoes: TIPOS_CAL.map((t) => ({ v: t, t: NOME_TIPO[t] })) }) +
        campo({ nome: "status", rotulo: "Status", tipo: "select", valor: c.status, opcoes: [{ v: "a fazer", t: "A fazer" }, { v: "feito", t: "Feito" }] }) +
        `</div>` +
        (c.exemplo ? marcaCheck("exemplo", "É linha de exemplo", true) : ""),
      botoes: [
        ...(novo ? [] : [{ texto: ICONE.apagar + "Apagar", classe: "btn-perigo", acao: async () => {
          if (await confirmar(`Apagar "${c.titulo}" do calendário?`) && await apagar("calendario", c.id)) { avisar("Apagado"); await recarregar("calendario"); }
        } }]),
        { texto: "Cancelar" },
        { texto: "Salvar", classe: "btn-principal", acao: async () => {
          const f = lerFormulario();
          if (!f.titulo || !f.data) { avisar("Preencha o que fazer e a data.", true); return false; }
          const linha = { titulo: f.titulo, marca: nulo(f.marca), data: f.data, tipo: f.tipo, status: f.status };
          if ("exemplo" in f) linha.exemplo = f.exemplo;
          if (!(await gravar("calendario", linha, novo ? null : c.id))) return false;
          avisar(novo ? "Adicionado ao calendário" : "Salvo");
          await recarregar("calendario");
        } }
      ]
    });
  }

  // =========================================================
  // 4. CAMPANHAS
  // =========================================================
  const STATUS = ["Briefing", "Roteiro", "Aprovação Roteiro", "Gravação", "Edição", "Aprovado", "Entregue"];
  const estadoCamp = { filtro: "todas", busca: "", col: "prazo", dir: 1 };
  const COLUNAS = [
    { id: "favorita", rotulo: "", valor: (c) => (c.favorita ? 0 : 1) },
    { id: "campanha", rotulo: "Campanha", valor: (c) => String(c.campanha || "").toLowerCase() },
    { id: "cliente", rotulo: "Cliente", valor: (c) => String(c.cliente || "").toLowerCase() },
    { id: "tipo", rotulo: "Tipo", valor: (c) => String(c.tipo || "").toLowerCase() },
    { id: "status", rotulo: "Status", valor: (c) => { const i = STATUS.indexOf(c.status); return i < 0 ? 99 : i; } },
    { id: "qtd", rotulo: "Qtd", valor: (c) => numero(c.qtd), num: true },
    { id: "valor", rotulo: "Valor", valor: (c) => numero(c.valor), num: true },
    { id: "prazo", rotulo: "Prazo", valor: (c) => c.prazo || null },
    { id: "pagamento", rotulo: "Pagamento", valor: (c) => (c.pagamento === "pago" ? 1 : 0) }
  ];

  function campanhasFiltradas() {
    const b = estadoCamp.busca.toLowerCase();
    let lista = dados.campanhas.filter((c) => {
      if (estadoCamp.filtro === "ativas" && !c.ativa) return false;
      if (estadoCamp.filtro === "finalizadas" && c.ativa) return false;
      return !b || [c.campanha, c.cliente].some((x) => String(x || "").toLowerCase().includes(b));
    });
    const col = COLUNAS.find((x) => x.id === estadoCamp.col) || COLUNAS[7];
    lista = lista.slice().sort((a, z) => {
      const va = col.valor(a), vz = col.valor(z);
      if (va == null && vz == null) return 0;
      if (va == null) return 1;   // vazios sempre no fim
      if (vz == null) return -1;
      const r = typeof va === "number" ? va - vz : String(va).localeCompare(String(vz), "pt-BR");
      return r * estadoCamp.dir;
    });
    return lista;
  }

  function avisoPrazo(c) {
    if (!c.prazo || c.status === "Entregue") return "";
    const d = diasAte(c.prazo);
    if (d < 0) return `<span class="etiqueta e-vermelha">atrasado ${plural(-d, "dia", "dias")}</span>`;
    if (d === 0) return `<span class="etiqueta e-amarela">vence hoje</span>`;
    if (d <= 3) return `<span class="etiqueta e-amarela">vence em ${plural(d, "dia", "dias")}</span>`;
    return "";
  }

  function desenharCampanhas() {
    const sec = $("#aba-campanhas");
    if (!$("#camp-ferramentas")) {
      sec.innerHTML = `
        <div class="numeros" id="camp-numeros"></div>
        <div class="ferramentas" id="camp-ferramentas">
          <div class="chips" role="group" aria-label="Filtrar campanhas">
            <button type="button" class="chip ativo" data-f="todas">Todas</button>
            <button type="button" class="chip" data-f="ativas">Ativas</button>
            <button type="button" class="chip" data-f="finalizadas">Finalizadas</button>
          </div>
          <input class="entrada" type="search" id="camp-busca" placeholder="Buscar campanha ou cliente" aria-label="Buscar campanhas">
          <div class="direita">
            <button class="btn" type="button" id="camp-csv">${ICONE.baixar}Baixar CSV</button>
            <button class="btn btn-principal" type="button" id="camp-nova">${ICONE.mais}Adicionar campanha</button>
          </div>
        </div>
        <div id="camp-lista"></div>`;
      $$("[data-f]", sec).forEach((b) => b.addEventListener("click", () => {
        estadoCamp.filtro = b.dataset.f;
        $$("[data-f]", sec).forEach((x) => x.classList.toggle("ativo", x === b));
        desenharListaCampanhas();
      }));
      $("#camp-busca").addEventListener("input", (e) => { estadoCamp.busca = e.target.value.trim(); desenharListaCampanhas(); });
      $("#camp-nova").addEventListener("click", () => formCampanha());
      $("#camp-csv").addEventListener("click", () => {
        baixarCSV(`campanhas-${hojeChave()}.csv`, ["Favorita", "Campanha", "Cliente", "Tipo", "Status", "Qtd", "Valor", "Prazo", "Pagamento", "Ativa"],
          campanhasFiltradas().map((c) => [c.favorita ? "sim" : "", c.campanha, c.cliente, c.tipo, c.status, numero(c.qtd), numero(c.valor).toFixed(2).replace(".", ","), fmtData(c.prazo), c.pagamento === "pago" ? "Pago" : "Pendente", c.ativa ? "sim" : "não"]));
      });
    }
    // Faixa de números (linhas de exemplo não entram na conta)
    const reais = dados.campanhas.filter((c) => !c.exemplo);
    const valorTotal = reais.reduce((s, c) => s + numero(c.valor), 0);
    const qtdTotal = reais.reduce((s, c) => s + numero(c.qtd), 0);
    const aReceber = reais.filter((c) => c.pagamento !== "pago").reduce((s, c) => s + numero(c.valor), 0);
    const recebido = reais.filter((c) => c.pagamento === "pago").reduce((s, c) => s + numero(c.valor), 0);
    $("#camp-numeros").innerHTML = `
      <div class="numero"><small>Total de campanhas</small><strong>${reais.length}</strong></div>
      <div class="numero"><small>Ativas</small><strong>${reais.filter((c) => c.ativa).length}</strong></div>
      <div class="numero"><small>Valor total</small><strong>${moeda(valorTotal)}</strong><em>${qtdTotal > 0 ? moeda(valorTotal / qtdTotal) + " por vídeo" : "ticket médio aparece com os vídeos"}</em></div>
      <div class="numero"><small>A receber</small><strong>${moeda(aReceber)}</strong><em>${moeda(recebido)} já recebido</em></div>`;
    desenharListaCampanhas();
  }

  function desenharListaCampanhas() {
    const caixa = $("#camp-lista");
    if (faltando.campanhas) { caixa.innerHTML = `<p class="vazio">${esc(faltando.campanhas)}</p>`; return; }
    const lista = campanhasFiltradas();
    const cab = COLUNAS.map((c) => {
      const ativa = estadoCamp.col === c.id;
      const seta = ativa ? (estadoCamp.dir === 1 ? "↑" : "↓") : "↕";
      const rot = c.id === "favorita" ? '<span class="sr-only">Favorita</span>' + ICONE.estrela.replace('class="traco"', 'class="traco" style="width:13px;height:13px;vertical-align:-2px"') : c.rotulo;
      return `<th class="ordena${ativa ? " ativa" : ""}${c.num ? " num" : ""}" data-col="${c.id}" aria-sort="${ativa ? (estadoCamp.dir === 1 ? "ascending" : "descending") : "none"}" tabindex="0">${rot}<span class="seta" aria-hidden="true">${seta}</span></th>`;
    }).join("");
    caixa.innerHTML = !lista.length
      ? `<p class="vazio">${dados.campanhas.length ? "Nenhuma campanha com esse filtro." : "Nenhuma campanha ainda. Clique em \"Adicionar campanha\"."}</p>`
      : `<div class="tabela-caixa"><table class="tabela">
          <thead><tr>${cab}</tr></thead>
          <tbody>${lista.map((c) => {
            const st = STATUS.indexOf(c.status);
            return `<tr class="clicavel${c.favorita ? " favorita" : ""}" data-id="${c.id}">
              <td><button type="button" class="estrela${c.favorita ? " ligada" : ""}" data-estrela aria-label="${c.favorita ? "Tirar destaque" : "Destacar campanha"}" aria-pressed="${c.favorita ? "true" : "false"}">${ICONE.estrela}</button></td>
              <td><b style="font-weight:500">${esc(c.campanha)}</b>${exemploTag(c)}</td>
              <td>${esc(c.cliente)}</td>
              <td><span class="pilula ${c.tipo === "Publicidade" ? "p-publicidade" : "p-conteudo"}">${esc(c.tipo)}</span></td>
              <td><span class="pilula p-st${st < 0 ? 0 : st}">${esc(c.status)}</span></td>
              <td class="num">${numero(c.qtd)}</td>
              <td class="num">${moeda(c.valor)}</td>
              <td style="white-space:nowrap">${fmtData(c.prazo)}${avisoPrazo(c)}</td>
              <td><button type="button" class="pilula ${c.pagamento === "pago" ? "p-pago" : "p-pendente"}" data-pag style="border:0;cursor:pointer" title="Clique para marcar como ${c.pagamento === "pago" ? "pendente" : "pago"}">${c.pagamento === "pago" ? "Pago" : "Pendente"}</button></td>
            </tr>`;
          }).join("")}</tbody>
        </table></div>`;
    $$("th.ordena", caixa).forEach((th) => {
      const ordenar = () => {
        if (estadoCamp.col === th.dataset.col) estadoCamp.dir *= -1;
        else { estadoCamp.col = th.dataset.col; estadoCamp.dir = 1; }
        desenharListaCampanhas();
      };
      th.addEventListener("click", ordenar);
      th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ordenar(); } });
    });
    const corpo = $("tbody", caixa);
    if (!corpo) return;
    corpo.addEventListener("click", async (e) => {
      const tr = e.target.closest("tr");
      const c = tr && dados.campanhas.find((x) => String(x.id) === tr.dataset.id);
      if (!c) return;
      if (e.target.closest("[data-estrela]")) {
        if (await gravar("campanhas", { favorita: !c.favorita }, c.id)) await recarregar("campanhas");
        return;
      }
      if (e.target.closest("[data-pag]")) {
        const novo = c.pagamento === "pago" ? "pendente" : "pago";
        if (await gravar("campanhas", { pagamento: novo }, c.id)) { avisar(novo === "pago" ? "Marcado como pago" : "Marcado como pendente"); await recarregar("campanhas"); }
        return;
      }
      formCampanha(c);
    });
  }

  function formCampanha(c) {
    const novo = !c;
    c = c || { tipo: "Conteúdo", status: "Briefing", qtd: 1, valor: 0, pagamento: "pendente", ativa: true };
    abrirJanela({
      titulo: novo ? "Adicionar campanha" : "Editar campanha",
      corpo:
        campo({ nome: "campanha", rotulo: "Campanha", valor: c.campanha, obrigatorio: true }) +
        `<div class="linha-campos">` +
        campo({ nome: "cliente", rotulo: "Cliente", valor: c.cliente, lista: dados.marcas.map((m) => m.nome).filter(Boolean) }) +
        campo({ nome: "tipo", rotulo: "Tipo", tipo: "select", valor: c.tipo, opcoes: ["Conteúdo", "Publicidade"] }) +
        campo({ nome: "status", rotulo: "Status", tipo: "select", valor: c.status, opcoes: STATUS }) +
        campo({ nome: "prazo", rotulo: "Prazo", tipo: "date", valor: c.prazo || "" }) +
        campo({ nome: "qtd", rotulo: "Quantidade de vídeos", tipo: "number", valor: numero(c.qtd), passo: "1" }) +
        campo({ nome: "valor", rotulo: "Valor total (R$)", tipo: "number", valor: numero(c.valor), passo: "0.01" }) +
        campo({ nome: "pagamento", rotulo: "Pagamento", tipo: "select", valor: c.pagamento, opcoes: [{ v: "pendente", t: "Pendente" }, { v: "pago", t: "Pago" }] }) +
        `</div>` +
        marcaCheck("ativa", "Campanha ativa (desmarque quando finalizar)", c.ativa !== false) +
        marcaCheck("favorita", "Destacar com estrela", Boolean(c.favorita)) +
        (c.exemplo ? marcaCheck("exemplo", "É linha de exemplo (não entra nas contas)", true) : ""),
      botoes: [
        ...(novo ? [] : [{ texto: ICONE.apagar + "Apagar", classe: "btn-perigo", acao: async () => {
          if (await confirmar(`Apagar a campanha "${c.campanha}"?`) && await apagar("campanhas", c.id)) { avisar("Campanha apagada"); await recarregar("campanhas"); }
        } }]),
        { texto: "Cancelar" },
        { texto: "Salvar", classe: "btn-principal", acao: async () => {
          const f = lerFormulario();
          if (!f.campanha) { avisar("Preencha o nome da campanha.", true); return false; }
          const linha = { campanha: f.campanha, cliente: nulo(f.cliente), tipo: f.tipo, status: f.status, prazo: nulo(f.prazo), qtd: Math.max(0, Math.round(numero(f.qtd))), valor: Math.max(0, numero(String(f.valor).replace(",", "."))), pagamento: f.pagamento, ativa: f.ativa, favorita: f.favorita };
          if ("exemplo" in f) linha.exemplo = f.exemplo;
          if (!(await gravar("campanhas", linha, novo ? null : c.id))) return false;
          avisar(novo ? "Campanha adicionada" : "Campanha salva");
          await recarregar("campanhas");
        } }
      ]
    });
  }


  // =========================================================
  // 5b. ROTEIROS (transcrição de vídeos do YouTube, Instagram e TikTok)
  // =========================================================
  const ORIGENS = [{ v: "instagram", t: "Instagram" }, { v: "tiktok", t: "TikTok" }, { v: "youtube", t: "YouTube" }, { v: "outro", t: "Outro" }];
  const TIPOS_GANCHO = ["pergunta", "promessa", "dor", "curiosidade", "polêmica", "número", "história", "prova"];
  const estadoRot = { filtro: "todos", busca: "" };

  function origemDoLink(link) {
    const l = String(link || "").toLowerCase();
    if (/instagram\.com/.test(l)) return "instagram";
    if (/tiktok\.com/.test(l)) return "tiktok";
    if (/youtube\.com|youtu\.be/.test(l)) return "youtube";
    return "outro";
  }
  function perfilDoLink(link) {
    const l = String(link || "");
    const tk = l.match(/tiktok\.com\/@([\w.]+)/i); if (tk) return tk[1];
    const ig = l.match(/instagram\.com\/(?!p\/|reel\/|reels\/|tv\/|stories\/)([\w.]+)/i); if (ig) return ig[1];
    const yt = l.match(/youtube\.com\/@([\w.-]+)/i); if (yt) return yt[1];
    return "";
  }
  // Endereço para o vídeo tocar dentro do painel
  function embedDoLink(link) {
    const l = String(link || "");
    const yt = idYoutube(l);
    if (yt) return `https://www.youtube-nocookie.com/embed/${yt}?rel=0&modestbranding=1&playsinline=1`;
    const ig = l.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/i);
    if (ig) return `https://www.instagram.com/${ig[1] === "reels" ? "reel" : ig[1]}/${ig[2]}/embed/`;
    const tk = l.match(/tiktok\.com\/.*\/video\/(\d+)/i) || l.match(/tiktok\.com\/embed(?:\/v2)?\/(\d+)/i);
    if (tk) return `https://www.tiktok.com/embed/v2/${tk[1]}`;
    return "";
  }
  const capaDoLink = (link) => { const yt = idYoutube(link); return yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : ""; };
  const nomeOrigem = (o) => (ORIGENS.find((x) => x.v === o) || { t: "Vídeo" }).t;
  const listaVirgula = (t) => String(t || "").split(",").map((x) => x.trim()).filter(Boolean);
  const linhas = (t) => String(t || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

  // Monta gancho, passos e CTA a partir do texto colado (sem inteligência artificial: separa as frases)
  function montarEstrutura(texto) {
    const frases = String(texto || "").replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
    if (!frases.length) return null;
    let gancho = frases[0];
    let resto = frases.slice(1);
    if (gancho.length < 40 && resto.length && !/[?]$/.test(gancho)) { gancho += " " + resto[0]; resto = resto.slice(1); }
    let cta = "";
    if (resto.length > 1) cta = resto.pop();
    const tipo = /\?/.test(gancho) ? "pergunta" : /\d/.test(gancho) ? "número" : /vou te|vou mostrar|aprenda|descubra|como /i.test(gancho) ? "promessa" : "curiosidade";
    // junta as frases do meio em até 6 passos
    const passos = [];
    const tamanho = Math.max(1, Math.ceil(resto.length / 6));
    for (let i = 0; i < resto.length; i += tamanho) passos.push(resto.slice(i, i + tamanho).join(" "));
    return { gancho, gancho_tipo: tipo, desenvolvimento: passos.join("\n"), cta, titulo: gancho.slice(0, 90) };
  }

  function roteirosFiltrados() {
    const b = estadoRot.busca.toLowerCase().replace(/^@/, "");
    return dados.roteiros.filter((r) => {
      if (estadoRot.filtro === "outras" && r.de_quem !== "outra") return false;
      if (estadoRot.filtro === "meus" && r.de_quem !== "meu") return false;
      if (!b) return true;
      return [r.titulo, r.perfil, r.transcricao, r.notas, r.gancho, r.etiquetas].some((c) => String(c || "").toLowerCase().includes(b));
    });
  }

  // Chama o programa "transcrever" do Supabase e devolve a resposta (ou um erro com a mensagem em português)
  async function chamarTranscrever(corpo) {
    const { data, error } = await banco.functions.invoke("transcrever", { body: corpo });
    if (error) {
      let msg = "";
      try { msg = (await error.context.json()).erro; } catch (e) {}
      throw new Error(msg || "Não consegui falar com o programa de transcrição. Tente de novo.");
    }
    if (data && data.erro) throw new Error(data.erro);
    return data || {};
  }
  let tokscriptConectado = null;
  async function atualizarStatusTokscript(forcar) {
    if (forcar !== undefined) tokscriptConectado = forcar;
    else { try { tokscriptConectado = Boolean((await chamarTranscrever({ acao: "tokscript_status" })).conectado); } catch (e) { tokscriptConectado = null; } }
    const el = $("#rot-ts");
    if (!el) return;
    if (tokscriptConectado) {
      el.innerHTML = `<span class="rot-ts-ok">● TokScript conectado</span> <button class="btn-texto" type="button" id="rot-ts-sair">desconectar</button>`;
      $("#rot-ts-sair").addEventListener("click", async () => {
        if (!(await painelDialogo.confirmar("Desconectar o TokScript do painel?", { ok: "Desconectar", perigo: true }))) return;
        try { await chamarTranscrever({ acao: "tokscript_sair" }); atualizarStatusTokscript(false); avisar("TokScript desconectado"); } catch (e) { avisar(e.message, true); }
      });
    } else {
      el.innerHTML = `<button class="btn btn-mini rot-ts-btn" type="button" id="rot-ts-conectar">Conectar TokScript</button>`;
      $("#rot-ts-conectar").addEventListener("click", () => { $("#rot-conectar").hidden = false; $("#rot-conectar").scrollIntoView({ behavior: "smooth", block: "center" }); });
    }
  }

  // ---------- Método de roteiro (skill roteiro-ugc da Lara) ----------
  // Os arquivos da skill ficam no Supabase (tabela metodo_roteiro, só a dona lê); a IA usa o resumo em estilo_ugc.metodo.
  const CHECKLIST_SKILL = ["O gancho para o dedo nos primeiros três segundos?", "Existe mudança perceptível do começo ao fim?", "O produto entra como consequência, não como anúncio jogado?",
    "Tem prova real, e ela é verdadeira?", "O CTA tem uma ação só e diz o que a pessoa ganha?", "A palavra do gatilho é única e está igual no vídeo e na legenda?", "Soa como conversa, não como script decorado?",
    "Nenhuma construção banida, nenhum travessão?", "Bate com todas as restrições do briefing, uma por uma?", "A duração fecha, calculada pelo seu ritmo?", "As falas obrigatórias estão literais?",
    "Os campos que dependem de informação externa estão marcados?"];
  const checklistSkill = () => `<details class="rot-mais rot-checklist"><summary>✔ Checklist da skill antes de gravar</summary><ul>${CHECKLIST_SKILL.map((t) => `<li><label><input type="checkbox"> ${esc(t)}</label></li>`).join("")}</ul></details>`;
  function markdownSimples(md) {
    const linhas = String(md || "").replace(/^---[\s\S]*?\n---\n/, "").split("\n");
    const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
    let html = "", lista = "";
    const fecharLista = () => { if (lista) { html += `</${lista}>`; lista = ""; } };
    for (const l of linhas) {
      let m;
      if ((m = l.match(/^(#{1,3})\s+(.*)/))) { fecharLista(); html += `<h${m[1].length + 3}>${inline(m[2])}</h${m[1].length + 3}>`; }
      else if ((m = l.match(/^\s*[-*]\s+(.*)/))) { if (lista !== "ul") { fecharLista(); html += "<ul>"; lista = "ul"; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = l.match(/^\s*\d+\.\s+(.*)/))) { if (lista !== "ol") { fecharLista(); html += "<ol>"; lista = "ol"; } html += `<li>${inline(m[1])}</li>`; }
      else if (!l.trim()) fecharLista();
      else { fecharLista(); html += `<p>${inline(l)}</p>`; }
    }
    fecharLista();
    return html;
  }
  const contarPalavras = (t) => String(t || "").replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
  async function abrirMetodo(alvo) {
    const [{ data: arquivos, error }, { data: est }] = await Promise.all([
      banco.from("metodo_roteiro").select("arquivo, titulo, conteudo").order("ordem"),
      banco.from("estilo_ugc").select("ritmo_fala").eq("id", 1).maybeSingle(),
    ]);
    if (error) { avisar("Não consegui abrir o método: " + error.message, true); return; }
    const lista = arquivos || [];
    let ritmo = Number(est && est.ritmo_fala) || 0;
    const opcoes = {
      titulo: "Método de roteiro UGC", sobretitulo: "Skill roteiro-ugc", extraLarga: true,
      corpo: `
        <p class="metodo-intro">Esse é o método que a IA segue quando cria os seus roteiros (Se inspire, Copiar roteiro e Criar com IA). Eu também uso quando você me pede roteiros no chat.</p>
        <div class="rot-abas" role="tablist">
          ${lista.map((a, i) => `<button type="button" class="rot-aba${i ? "" : " ativa"}" data-aba="m${i}" role="tab">${esc(a.titulo)}</button>`).join("")}
          <button type="button" class="rot-aba" data-aba="tempo" role="tab">⏱ Calcular duração</button>
        </div>
        ${lista.map((a, i) => `<section class="rot-painel metodo-texto" data-painel="m${i}"${i ? " hidden" : ""}>${markdownSimples(a.conteudo)}</section>`).join("")}
        <section class="rot-painel rot-board" data-painel="tempo" hidden>
          <h4>⏱ Quanto tempo o roteiro vai durar</h4>
          <p>Duração é cálculo: palavras faladas divididas pelo ritmo de fala. A média é 2,75 palavras por segundo; quem fala rápido chega perto de 3,7.</p>
          <label class="rot-campo-board">Cole as falas do roteiro<textarea id="met-texto" rows="6" placeholder="Só o que você vai falar. O que estiver entre colchetes não conta."></textarea></label>
          <p class="metodo-resultado" id="met-resultado">0 palavras</p>
          <h4>Descobrir o seu ritmo</h4>
          <p>Pegue um vídeo seu já gravado: cole aqui o que você falou e quantos segundos o vídeo tem.</p>
          <label class="rot-campo-board">O que você falou no vídeo<textarea id="met-falado" rows="3"></textarea></label>
          <div class="metodo-ritmo">
            <label class="rot-campo-board">Segundos do vídeo<input id="met-seg" type="number" min="1" inputmode="numeric"></label>
            <label class="rot-campo-board">Seu ritmo (palavras por segundo)<input id="met-ritmo" type="number" step="0.05" min="1" max="6" value="${ritmo || ""}" placeholder="2,75"></label>
            <button class="btn btn-principal" type="button" id="met-salvar">Salvar meu ritmo</button>
          </div>
          <p class="rot-status" id="met-status" hidden></p>
        </section>`,
      aoAbrir: (corpo) => {
        $$(".rot-aba", corpo).forEach((aba) => aba.addEventListener("click", () => {
          $$(".rot-aba", corpo).forEach((x) => x.classList.toggle("ativa", x === aba));
          $$(".rot-painel", corpo).forEach((p) => { p.hidden = p.dataset.painel !== aba.dataset.aba; });
        }));
        const fmt = (n) => String(n).replace(".", ",");
        const calcular = () => {
          const p = contarPalavras($("#met-texto", corpo).value);
          const r = Number($("#met-ritmo", corpo).value) || ritmo;
          $("#met-resultado", corpo).innerHTML = `<b>${p} palavras</b> · uns ${Math.round(p / 2.75)} s no ritmo médio · ${Math.round(p / 3.7)} s falando rápido${r ? ` · <b>${Math.round(p / r)} s no seu ritmo (${fmt(r)})</b>` : ""}`;
        };
        $("#met-texto", corpo).addEventListener("input", calcular);
        $("#met-ritmo", corpo).addEventListener("input", calcular);
        const medir = () => {
          const p = contarPalavras($("#met-falado", corpo).value), seg = Number($("#met-seg", corpo).value);
          if (p && seg) { $("#met-ritmo", corpo).value = (p / seg).toFixed(2); calcular(); }
        };
        $("#met-falado", corpo).addEventListener("input", medir);
        $("#met-seg", corpo).addEventListener("input", medir);
        $("#met-salvar", corpo).addEventListener("click", async () => {
          const r = Number($("#met-ritmo", corpo).value);
          const st = $("#met-status", corpo); st.hidden = false;
          if (!(r > 1 && r < 6)) { st.textContent = "Coloque um ritmo entre 1 e 6 palavras por segundo."; st.classList.add("erro"); return; }
          const { error: erro } = await banco.from("estilo_ugc").update({ ritmo_fala: r }).eq("id", 1);
          st.classList.toggle("erro", Boolean(erro));
          st.textContent = erro ? "Não consegui salvar: " + erro.message : "Salvo! A IA vai calcular a duração dos roteiros no seu ritmo.";
          if (!erro) ritmo = r;
        });
      },
    };
    if (alvo) { alvo.innerHTML = opcoes.corpo; opcoes.aoAbrir(alvo); } else abrirJanela(opcoes);
  }

  // =========================================================
  // ROTEIROS: Central de referências, Transcrição de vídeos, Análise de transcrição e Criar roteiro a partir de referência
  // (Meus roteiros = Quadro de roteiros, no aplicativo de gestão). Transcrição: função transcrever; análise e ideias:
  // função referencias; roteiros: função gerar-roteiro modo ugc (a Skill UGC, único método de geração).
  // =========================================================
  const IC = {
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    arquivo: '<path d="M7 3.5h7L18.5 8v12.5H7z"/><path d="M14 3.5V8h4.5M10 13h5M10 16.5h3.5"/>',
    subir: '<path d="M7 3.5h7L18.5 8v12.5H7z"/><path d="M14 3.5V8h4.5M12.75 17.5v-6M10.25 14l2.5-2.5 2.5 2.5"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5v3"/>',
    seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    panorama: '<rect x="4" y="4.5" width="16" height="15" rx="2.5"/><path d="M4 9.5h16M9.5 9.5v10"/>',
    lampada: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3.5a5.5 5.5 0 0 0-3.3 9.9c.7.6 1.3 1.5 1.3 2.6h4c0-1.1.6-2 1.3-2.6A5.5 5.5 0 0 0 12 3.5z"/>',
    estrela: '<path d="M12 4.5l2.3 4.7 5.2.7-3.8 3.6.9 5.1L12 16.2l-4.6 2.4.9-5.1-3.8-3.6 5.2-.7z"/>',
    lista: '<path d="M9.5 7H20M9.5 12H20M9.5 17H20"/><path d="M4.5 7h1M4.5 12h1M4.5 17h1"/>',
    imagem: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 15.5l-4.5-4.5-8 8"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    play: '<path d="M8.5 6v12l9.5-6z"/>',
    marcador: '<path d="M7 4h10v16l-5-3.5L7 20z"/>',
    gancho: '<path d="M14 4v8.5a4.5 4.5 0 1 1-9 0V11"/><path d="M14 4h3"/>',
    brilho: '<path d="M12 4v3.5M12 16.5V20M4 12h3.5M16.5 12H20M6.7 6.7l2.4 2.4M14.9 14.9l2.4 2.4M6.7 17.3l2.4-2.4M14.9 9.1l2.4-2.4"/>',
    refazer: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3.7h3.7"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    insta: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><path d="M16.8 7.2h.01"/>',
    tiktok: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.4 2.4 2 4 4.5 4.3"/>',
    youtube: '<rect x="3" y="6" width="18" height="12" rx="3.5"/><path d="M10.5 9.5v5l4-2.5z"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    busca: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
    pontos: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>',
    lapis: '<path d="M4.5 19.5l1-4L16 5a2 2 0 0 1 3 3L8.5 18.5z"/><path d="M14 7l3 3"/>',
  };
  const ic = (n, t = 18) => `<svg class="traco" width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ""}</svg>`;
  const OBJETIVOS = ["Vender um produto", "Gerar engajamento", "Educar ou ensinar", "Mostrar resultado", "Divulgar a marca"];
  const NICHOS = ["Beleza", "Autocuidado", "Casa", "Moda", "Maternidade", "Alimentação", "Life Fit", "Pet", "Eletrônicos"];
  const FORMATOS_CR = ["Review / Opinião", "Tutorial ou passo a passo", "Unboxing", "Antes e depois", "Rotina (arrume-se comigo)", "Problema e solução", "POV", "Comparativo", "Lista", "Produto no dia a dia", "Storytelling"];
  const TONS = ["Conversacional", "Sincero", "Divertido", "Emocional", "Profissional"];
  const DURACOES = ["Até 15s", "Até 30s", "Até 60s", "Até 90s"];
  // abas do painel que são páginas da área Roteiros (as antigas continuam abrindo a página certa)
  const VISTAS_ROTEIRO = { central: "central", transcricao: "transcricao", analise: "analise", criar: "criar", modelos: "modelos", biblioteca: "central", meusroteiros: "central" };
  let vistaRot = "central";
  const central = { refId: "", ref: null, videoLocal: "", abaCriar: "", ideiaEscolhida: null, ganchoEscolhido: "",
    form: { cliente: "", briefing: "", produto: "", objetivo: OBJETIVOS[0], nicho: "", formato: FORMATOS_CR[0], tom: TONS[0], duracao: "Até 60s" },
    material: { docs: [], audios: [], imagens: [] }, anteriores: [], ritmo: null };
  try { central.refId = localStorage.getItem("centralRef") || ""; } catch (e) { /* começa sem referência */ }

  const opcoesSelect = (lista, atual, vazio) => (vazio ? `<option value="">${vazio}</option>` : "") + lista.map((o) => `<option${o === atual ? " selected" : ""}>${esc(o)}</option>`).join("");
  const mmss = (s) => `${String(Math.floor((Number(s) || 0) / 60)).padStart(2, "0")}:${String(Math.round((Number(s) || 0) % 60)).padStart(2, "0")}`;
  // tempos da transcrição: os do vídeo quando existem; se não, uma estimativa pelo ritmo médio de fala (2,75 palavras por segundo)
  function temposDaTranscricao(r) {
    if (Array.isArray(r.segmentos) && r.segmentos.length) return { lista: r.segmentos, aproximado: false };
    const frases = String(r.transcricao || "").replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/).filter(Boolean);
    let t = 0;
    return { aproximado: true, lista: frases.map((f) => { const item = { ini: Math.round(t), texto: f }; t += f.split(" ").length / 2.75; return item; }) };
  }
  function resumoReferencia(r) {
    return { titulo: r.titulo, gancho: r.gancho, gancho_tipo: r.gancho_tipo, desenvolvimento: r.desenvolvimento, cta: r.cta, por_que: r.por_que,
      transcricao: String(r.transcricao || "").slice(0, 3500), segmentos: r.segmentos || null, duracao: r.duracao || null, analise: r.analise || null };
  }
  async function chamarReferencias(corpo) {
    const { data, error } = await banco.functions.invoke("referencias", { body: corpo });
    let msg = data && data.error;
    if (error) { try { msg = (await error.context.json()).error; } catch (e) {} msg = msg || "Não consegui falar com a IA agora. Tente de novo."; }
    if (msg) throw new Error(msg);
    return data || {};
  }
  function usarReferencia(r) {
    central.ref = r; central.refId = r ? String(r.id) : "";
    central.ideiaEscolhida = null; central.ganchoEscolhido = ""; central.anteriores = [];
    try { localStorage.setItem("centralRef", central.refId); } catch (e) {}
  }
  async function atualizarReferencia(campos) {
    if (!central.ref) return;
    Object.assign(central.ref, campos);
    const { error } = await banco.from("roteiros").update(campos).eq("id", central.ref.id);
    if (error) avisar(traduzErro(error, "roteiros"), true);
  }
  function abrirNaCentral(r, vista) {
    // Criar roteiro agora é sempre pela Skill UGC, em Meus roteiros (js/referencias.js)
    if (vista === "criar" && r && window.painelReferencias) { r.fonte = "roteiros"; window.painelReferencias.criar(r); return; }
    usarReferencia(r);
    central.videoLocal = "";
    mostrarAba(vista || "analise");
  }
  // a aba 📜 Roteiros (js/roteiros-supadata.js) usa isto para "Ver transcrição" (Analisar vídeo) e "Criar roteiro"
  window.painelRoteiros = {
    salvarNoQuadro: (roteiro) => salvarNoQuadro(roteiro),
    abrir: async (id, vista) => {
      await recarregar("roteiros");
      const r = dados.roteiros.find((x) => String(x.id) === String(id));
      if (!r) { avisar("Não achei esse vídeo. Recarregue a página e tente de novo.", true); return; }
      const sec = $("#aba-roteiros"); if (sec) sec.dataset.chave = "";
      abrirNaCentral(r, vista);
    }
  };
  const DATA_BR = (d) => d ? new Date(d).toLocaleDateString("pt-BR") : "";
  const iconeRede = (o) => o === "instagram" ? ic("insta", 15) : o === "tiktok" ? ic("tiktok", 15) : o === "youtube" ? ic("youtube", 15) : ic("play", 13);
  // capa do vídeo, igual aos cards do Dashboard: imagem guardada (coluna capa), rede e "assistir"
  const capaRef = (r) => {
    const capa = r.capa || capaDoLink(r.link);
    return `<div class="cr-capa${capa ? " tem-imagem" : ""}" data-assistir="${r.id}" role="button" tabindex="0" aria-label="Assistir o vídeo">${capa ? `<img src="${capa}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="cr-capa-play">${ic("play", 18)}</span>`}
      <span class="cr-capa-assistir">${ic("play", 12)}${r.duracao ? mmss(r.duracao) : "assistir"}</span><span class="cr-capa-rede">${iconeRede(r.origem)}</span></div>`;
  };
  // tocar o vídeo numa janela (o mesmo player da Análise)
  async function assistir(r) {
    const emb = embedDoLink(r.link);
    if (!emb && r.video_path && window.painelVideos) {
      const u = await window.painelVideos.url(r.video_path);
      if (u) { abrirJanela({ titulo: r.titulo || "Vídeo de referência", sobretitulo: "Guardado no painel", corpo: `<div class="cr-player cr-player-janela"><video src="${esc(u)}" controls playsinline autoplay></video></div>`, botoes: [{ texto: "Baixar o vídeo", acao: () => { window.painelVideos.baixar(r.video_path); return false; } }, { texto: "Fechar" }] }); return; }
    }
    if (!emb) {
      if (r.link) window.open(r.link, "_blank", "noopener");
      else if (window.painelVideos) window.painelVideos.oferecerAnexar(r, (t, erro) => avisar(t, erro), (x) => assistir(x));
      else avisar("Esse vídeo foi enviado como arquivo e não ficou guardado.", true);
      return;
    }
    abrirJanela({ titulo: r.titulo || "Vídeo de referência", sobretitulo: nomeOrigem(r.origem), corpo: `<div class="cr-player cr-player-janela"><iframe src="${emb}" title="Vídeo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen></iframe></div>`, botoes: [{ texto: "Fechar" }] });
  }
  function ligarAssistir(caixa) {
    $$("[data-assistir]", caixa).forEach((el) => {
      const abrir = (e) => { e.stopPropagation(); const r = dados.roteiros.find((x) => String(x.id) === el.dataset.assistir); if (r) assistir(r); };
      el.addEventListener("click", abrir);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter") abrir(e); });
    });
  }
  // diminui a imagem da capa antes de guardar no banco (uns 20 KB)
  const capaPequena = (src) => new Promise((ok) => {
    const img = new Image();
    img.onload = () => { const l = Math.min(1, 420 / img.width); const c = document.createElement("canvas"); c.width = Math.round(img.width * l); c.height = Math.round(img.height * l);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); try { ok(c.toDataURL("image/jpeg", 0.72)); } catch (e) { ok(""); } };
    img.onerror = () => ok(""); img.src = src;
  });
  // vídeo enviado do computador: a capa é um quadro do próprio vídeo
  const capaDoArquivo = (arq) => new Promise((ok) => {
    if (!/^video\//.test(arq.type)) { ok(""); return; }
    const v = document.createElement("video"); const url = URL.createObjectURL(arq);
    let feito = false; const fim = (x) => { if (feito) return; feito = true; URL.revokeObjectURL(url); ok(x); };
    v.muted = true; v.playsInline = true; v.preload = "metadata"; v.src = url;
    v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 3); } catch (e) { fim(""); } };
    v.onseeked = () => { const l = Math.min(1, 420 / (v.videoWidth || 420)); const c = document.createElement("canvas"); c.width = Math.round((v.videoWidth || 420) * l); c.height = Math.round((v.videoHeight || 560) * l);
      try { c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); fim(c.toDataURL("image/jpeg", 0.72)); } catch (e) { fim(""); } };
    v.onerror = () => fim(""); setTimeout(() => fim(""), 8000);
  });
  // busca as capas que faltam (uma por vez) e guarda no banco; não tenta de novo a mesma na mesma visita
  const capaTentada = new Set();
  let buscandoCapas = false;
  async function buscarCapas() {
    if (buscandoCapas) return; buscandoCapas = true;
    try {
      for (const r of dados.roteiros.filter((x) => x.link && !x.capa && !capaTentada.has(x.id)).slice(0, 12)) {
        capaTentada.add(r.id);
        try {
          const { data } = await banco.functions.invoke("capa-video", { body: { link: r.link } });
          const capa = data && data.imagem ? await capaPequena(data.imagem) : "";
          if (!capa) continue;
          const { error } = await banco.from("roteiros").update({ capa }).eq("id", r.id);
          if (error) continue;
          r.capa = capa;
          $$(`[data-assistir="${r.id}"]`).forEach((el) => { el.outerHTML = capaRef(r); });
          ligarAssistir(document);
        } catch (e) { /* segue sem capa */ }
      }
    } finally { buscandoCapas = false; }
  }
  const cabecalho = (titulo, sub, extra) => `<header class="cr-cabeca cr-cabeca-linha"><div><h2>${/</.test(titulo) ? titulo : String(titulo).replace(/(\S+)$/, "<em>$1</em>")}</h2><p>${sub}</p></div>${extra || ""}</header>`;
  const referencias = () => dados.roteiros.filter((r) => r.transcricao || r.link);

  function desenharRoteiros() {
    const sec = $("#aba-roteiros");
    const chave = vistaRot + "|" + (central.ref ? central.ref.id : "");
    // os dados recarregam sozinhos: só redesenha a página quando muda a página ou a referência escolhida
    if (sec.dataset.chave === chave && vistaRot !== "central" && vistaRot !== "transcricao") return;
    if (!central.ref && central.refId) { const r = dados.roteiros.find((x) => String(x.id) === central.refId); if (r) central.ref = r; }
    sec.dataset.chave = chave;
    if (vistaRot === "modelos") return desenharModelos(sec);
    ({ central: paginaCentral, transcricao: paginaTranscricao, analise: paginaAnalise, criar: paginaCriar })[vistaRot](sec);
  }

  // ---------- Central de referências: os vídeos salvos para estudar ----------
  const estadoCentral = { filtro: "todos", ordem: "recentes", busca: "", fonte: "" };
  function paginaCentral(sec) {
    if (!$("#cr-grade", sec)) {
      sec.innerHTML = `<div class="cr-pagina">
        ${cabecalho("Referências", "Salve e organize vídeos de referência para se inspirar.", `<button class="btn btn-principal cr-btn" type="button" data-adicionar>${ic("mais", 16)}Adicionar referência</button>`)}
        <label class="cr-busca">${ic("busca", 17)}<input type="search" id="cr-busca" placeholder="Buscar por título, perfil, tema ou etiqueta..." aria-label="Buscar referências"></label>
        <div class="cr-filtros">
          <div class="cr-chips" role="group" aria-label="Filtrar">${[["todos", "Todos"], ["instagram", "Instagram"], ["tiktok", "TikTok"], ["youtube", "YouTube"], ["outro", "Outras"], ["meus", "Meus vídeos"]].map(([v, t]) => `<button type="button" class="cr-chip${estadoCentral.filtro === v ? " ativo" : ""}" data-filtro="${v}">${t}</button>`).join("")}</div>
          <label class="cr-ordem">Biblioteca<select id="cr-fonte"><option value="">Todas</option><option value="roteiros">Transcritos</option><option value="laboratorio">Salvos do Instagram</option><option value="inspiracoes">Inspirações</option><option value="biblioteca">Perfis que acompanho</option></select></label>
          <label class="cr-ordem">Ordenar<select id="cr-ordem"><option value="recentes">Mais recentes</option><option value="antigas">Mais antigas</option><option value="titulo">Título (A a Z)</option></select></label>
        </div>
        <div class="cr-grade" id="cr-grade"></div></div>`;
      $("#cr-busca", sec).addEventListener("input", (e) => { estadoCentral.busca = e.target.value.trim().toLowerCase(); desenharGrade(sec); });
      $("#cr-ordem", sec).addEventListener("change", (e) => { estadoCentral.ordem = e.target.value; desenharGrade(sec); });
      $("#cr-fonte", sec).addEventListener("change", (e) => { estadoCentral.fonte = e.target.value; desenharGrade(sec); });
      // Salvos do Instagram, Inspirações e Perfis entram na mesma lista (js/referencias.js)
      if (window.painelReferencias) window.painelReferencias.carregar().then(() => { if (!sec.hidden && $("#cr-grade", sec)) desenharGrade(sec); });
      document.addEventListener("referencias:mudou", () => { if ($("#cr-grade", sec)) desenharGrade(sec); });
      $$("[data-filtro]", sec).forEach((b) => b.addEventListener("click", () => { estadoCentral.filtro = b.dataset.filtro; $$("[data-filtro]", sec).forEach((x) => x.classList.toggle("ativo", x === b)); desenharGrade(sec); }));
      $("[data-adicionar]", sec).addEventListener("click", () => mostrarAba("transcricao"));
    }
    desenharGrade(sec);
  }
  function desenharGrade(sec) {
    const f = estadoCentral;
    const PR = window.painelReferencias;
    const extras = PR && f.filtro !== "meus" ? PR.extras() : [];
    dados.roteiros.forEach((r) => { r.fonte = "roteiros"; });
    let lista = [...dados.roteiros, ...extras].filter((r) => f.filtro === "meus" ? r.de_quem === "meu" : (f.filtro === "todos" ? r.de_quem !== "meu" || r.transcricao : r.origem === f.filtro));
    if (f.fonte) lista = lista.filter((r) => r.fonte === f.fonte && r.de_quem !== "meu");
    if (f.busca) lista = lista.filter((r) => [r.titulo, r.perfil, r.etiquetas, r.transcricao, r.gancho, r.legenda].some((c) => String(c || "").toLowerCase().includes(f.busca)));
    lista = [...lista].sort((a, b) => f.ordem === "titulo" ? String(a.titulo).localeCompare(String(b.titulo)) : (f.ordem === "antigas" ? 1 : -1) * (new Date(a.criado_em) - new Date(b.criado_em)));
    const grade = $("#cr-grade", sec);
    if (faltando.roteiros) { grade.innerHTML = `<p class="vazio">${esc(faltando.roteiros)}</p>`; return; }
    const NOMES_FONTE = (PR && PR.FONTES) || {};
    const analisada = (r) => r.analise_skill || (PR && PR.analiseSkill(r)) || (r.fonte === "roteiros" && r.analise);
    const capaExtra = (r) => `<div class="cr-capa">${r.capa ? `<img src="${esc(r.capa)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : `<span class="cr-capa-play">${ic("play", 18)}</span>`}</div>`;
    grade.innerHTML = lista.slice(0, 600).map((r) => r.fonte !== "roteiros" ? `<article class="cr-ref" data-ext="${r.fonte}:${r.id}" tabindex="0">
        ${capaExtra(r)}
        <div class="cr-ref-corpo">
          <b>${esc(r.titulo || "Sem título")}</b>
          <span class="cr-ref-meta">${iconeRede(r.origem)}${esc(NOMES_FONTE[r.fonte] || "")}${analisada(r) ? `<i class="cr-selo">analisada</i>` : r.transcricao ? `<i class="cr-selo cr-selo-neutro">transcrita</i>` : ""}</span>
        </div>
      </article>` : `<article class="cr-ref" data-id="${r.id}" tabindex="0">
        ${capaRef(r)}
        <div class="cr-ref-corpo">
          <b>${esc(r.titulo || "Sem título")}</b>
          <span class="cr-ref-meta">${iconeRede(r.origem)}${esc(listaVirgula(r.etiquetas)[0] || nomeOrigem(r.origem))}${analisada(r) ? `<i class="cr-selo">analisada</i>` : ""}</span>
        </div>
        <div class="cr-ref-menu"><button type="button" class="cr-mais" data-menu aria-label="Opções">${ic("pontos", 16)}</button>
          <div class="cr-menu" hidden><button type="button" data-ir="analise">Ver análise completa</button><button type="button" data-skill>Criar roteiro com a Skill</button><button type="button" data-editar>Editar</button><button type="button" data-apagar>Excluir</button></div></div>
      </article>`).join("") + `<button type="button" class="cr-ref cr-ref-nova" data-adicionar>${ic("mais", 22)}<span>Adicionar referência</span></button>`;
    $$(".cr-ref[data-ext]", grade).forEach((card) => {
      const [fonte, id] = card.dataset.ext.split(":");
      const r = extras.find((x) => x.fonte === fonte && String(x.id) === id);
      const abrir = () => PR.abrir(r);
      card.addEventListener("click", abrir);
      card.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === card) abrir(); });
    });
    $$(".cr-ref[data-id]", grade).forEach((card) => {
      const r = dados.roteiros.find((x) => String(x.id) === card.dataset.id);
      const abrirRef = () => PR ? PR.abrir(r) : abrirNaCentral(r, "analise");
      card.addEventListener("click", (e) => { if (e.target.closest(".cr-ref-menu")) return; abrirRef(); });
      card.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === card) abrirRef(); });
      const menu = $(".cr-menu", card);
      $("[data-menu]", card).addEventListener("click", () => { $$(".cr-menu", grade).forEach((m) => { if (m !== menu) m.hidden = true; }); menu.hidden = !menu.hidden; });
      $$("[data-ir]", card).forEach((b) => b.addEventListener("click", () => abrirNaCentral(r, b.dataset.ir)));
      $("[data-skill]", card).addEventListener("click", () => { menu.hidden = true; if (PR) PR.criar(r); });
      $("[data-editar]", card).addEventListener("click", () => { menu.hidden = true; formRoteiro(r); });
      $("[data-apagar]", card).addEventListener("click", async () => {
        menu.hidden = true;
        if (await confirmar(`Excluir a referência "${r.titulo || "sem título"}"? A transcrição e a análise dela também saem.`) && await apagar("roteiros", r.id)) {
          if (central.ref && central.ref.id === r.id) usarReferencia(null);
          avisar("Referência excluída"); recarregar("roteiros");
        }
      });
    });
    $("[data-adicionar]", grade).addEventListener("click", () => mostrarAba("transcricao"));
    ligarAssistir(grade);
    buscarCapas();
  }

  // ---------- Transcrição de vídeos ----------
  function paginaTranscricao(sec) {
    if ($("#cr-recentes", sec)) { desenharRecentes(sec); return; }
    sec.innerHTML = `<div class="cr-pagina">
      ${cabecalho("Transcrição de vídeos", "Cole o link, envie um vídeo ou um áudio e receba a transcrição.")}
      <section class="cr-card cr-importar">
        <div class="cr-modos" role="tablist" aria-label="Como enviar">
          <button type="button" class="cr-modo ativo" data-modo="link" role="tab">${ic("link")}Link de vídeo</button>
          <button type="button" class="cr-modo" data-modo="arquivo" role="tab">${ic("arquivo")}Enviar arquivo</button>
          <button type="button" class="cr-modo" data-modo="audio" role="tab">${ic("mic")}Gravar áudio</button>
        </div>
        <div data-painel-modo="link">
          <form class="cr-linha-link" id="cr-form-link">
            <label class="cr-campo-icone">${ic("link", 17)}<input id="cr-link" type="url" placeholder="Cole o link do Instagram, TikTok ou YouTube aqui..." aria-label="Link do vídeo"></label>
            <button class="btn btn-principal cr-btn" type="submit">Transcrever${ic("seta", 16)}</button>
          </form>
        </div>
        <div data-painel-modo="arquivo" hidden>
          <label class="cr-soltar" id="cr-soltar">${ic("subir", 30)}<b>Arraste um vídeo ou áudio aqui, ou clique para escolher</b><small>Vídeo MP4, MOV ou AVI · áudio MP3, WAV ou M4A (até 25 MB)</small><input type="file" id="cr-arquivo" accept="video/*,audio/*,.m4a,.mp3,.wav,.ogg,.opus" hidden></label>
        </div>
        <div data-painel-modo="audio" hidden>
          <button type="button" class="cr-soltar cr-gravar" id="cr-gravar">${ic("mic", 30)}<b>Toque para gravar</b><small>até 10 minutos · toque de novo para parar e transcrever</small></button>
        </div>
        <p class="cr-formatos">Formatos aceitos: vídeo MP4, MOV e AVI · áudio MP3, WAV, M4A e OGG · até 25 MB (limite da transcrição)</p>
        <p class="rot-status" id="cr-status" role="status" hidden></p>
        <div class="cr-rodape-card"><span class="rot-ts" id="rot-ts"></span></div>
      </section>
      <div class="bloco rot-conectar" id="rot-conectar" hidden>
        <div class="bloco-titulo"><h2>Conectar o TokScript (só uma vez)</h2><button class="icone-btn" type="button" id="rot-conectar-fechar" aria-label="Fechar">×</button></div>
        <ol class="rot-passos">
          <li>Clique em <button class="btn btn-mini btn-principal" type="button" id="rot-ts-abrir">Abrir o login do TokScript ↗</button> e entre com a sua conta.</li>
          <li>Depois de entrar, o navegador mostra uma página de erro (<i>"não é possível acessar esse site"</i>). <b>Isso é normal.</b></li>
          <li>Copie o endereço inteiro da barra lá em cima (começa com <code>http://localhost:3000/callback?code=</code>) e cole aqui:</li>
        </ol>
        <div class="rot-novo">
          <input class="entrada" type="text" id="rot-ts-url" placeholder="Cole aqui o endereço da página de erro" aria-label="Endereço da página de erro">
          <button class="btn btn-principal" type="button" id="rot-ts-concluir">Concluir</button>
        </div>
      </div>
      <h3 class="cr-secao">Transcrições recentes</h3>
      <div class="cr-recentes" id="cr-recentes"></div>
    </div>`;
    ligarImportar(sec);
    desenharRecentes(sec);
  }
  let recentesVisiveis = 5;
  function desenharRecentes(sec) {
    const todas = dados.roteiros.filter((r) => r.transcricao);
    const lista = todas.slice(0, recentesVisiveis);
    const caixa = $("#cr-recentes", sec);
    caixa.innerHTML = (lista.length ? lista.map((r) => `<div class="cr-recente" data-id="${r.id}">
        ${capaRef(r)}
        <div class="cr-recente-txt"><b>${esc(r.titulo || "Sem título")}</b><small>${esc(nomeOrigem(r.origem))}${r.criado_em ? " · " + DATA_BR(r.criado_em) : ""}</small></div>
        <button class="btn" type="button" data-ver>Ver transcrição${ic("seta", 14)}</button>
        <div class="cr-ref-menu"><button type="button" class="cr-mais" data-menu aria-label="Opções">${ic("pontos", 16)}</button>
          <div class="cr-menu" hidden><button type="button" data-criar>Criar roteiro</button><button type="button" data-editar>Editar</button><button type="button" data-apagar>Excluir</button></div></div>
      </div>`).join("") : `<p class="cr-vazio">${ic("arquivo", 24)}Suas transcrições aparecem aqui.</p>`)
      + (todas.length > 5 ? `<button class="btn cr-ver-mais" type="button" data-ver-mais>${recentesVisiveis >= todas.length ? "Ver menos" : `Ver mais (${todas.length - recentesVisiveis})`}</button>` : "");
    const vm = $("[data-ver-mais]", caixa);
    if (vm) vm.addEventListener("click", () => { recentesVisiveis = recentesVisiveis >= todas.length ? 5 : recentesVisiveis + 5; desenharRecentes(sec); });
    ligarAssistir(caixa);
    buscarCapas();
    $$(".cr-recente", caixa).forEach((linha) => {
      const r = dados.roteiros.find((x) => String(x.id) === linha.dataset.id);
      const menu = $(".cr-menu", linha);
      $("[data-ver]", linha).addEventListener("click", () => abrirNaCentral(r, "analise"));
      $("[data-menu]", linha).addEventListener("click", () => { menu.hidden = !menu.hidden; });
      $("[data-criar]", linha).addEventListener("click", () => abrirNaCentral(r, "criar"));
      $("[data-editar]", linha).addEventListener("click", () => { menu.hidden = true; formRoteiro(r); });
      $("[data-apagar]", linha).addEventListener("click", async () => {
        menu.hidden = true;
        if (await confirmar(`Excluir a transcrição "${r.titulo || "sem título"}"?`) && await apagar("roteiros", r.id)) { avisar("Transcrição excluída"); recarregar("roteiros"); }
      });
    });
  }
  // guarda o vídeo depois da transcrição (reduz no navegador se passar de 20 MB) e liga na linha de roteiros
  async function guardarVideoDaLinha(arq, id) {
    const pv = window.painelVideos; if (!pv || !arq || !id) return;
    try {
      const prep = await pv.preparar(arq, () => {});
      const g = await pv.subir(prep, arq.name, "transcricoes");
      if (!g) return;
      const { error } = await banco.from("roteiros").update({ video_path: g.path, video_tamanho: g.tamanho }).eq("id", id);
      if (error) throw new Error(error.message);
      const r = dados.roteiros.find((x) => x.id === id); if (r) { r.video_path = g.path; r.video_tamanho = g.tamanho; }
      avisar("Vídeo guardado no painel. Pode apagar do celular.");
    } catch (e) { avisar("A transcrição ficou salva, mas o vídeo NÃO foi guardado (" + (e.message || "erro") + "). Não apague do celular ainda.", true); }
  }
  function ligarImportar(caixa) {
    const status = statusEm($("#cr-status", caixa));
    let ocupado = false;
    const controles = () => $$(".cr-importar button, .cr-importar input", caixa);
    async function importar(corpo, extra) {
      if (ocupado) return; ocupado = true;
      controles().forEach((b) => { b.disabled = true; });
      status(extra.mensagem || "Transcrevendo... pode levar até 1 minuto.");
      let g = null;
      try {
        // vídeo enviado fica guardado no painel (ela apaga do celular depois); vídeo grande é reduzido e a versão reduzida é a que vai para a transcrição
        // dez/2026: no celular a transcrição travava porque o vídeo era tocado inteiro para reduzir antes. Primeiro tenta
        // tirar só o áudio do MP4/MOV (mp4box, segundos) e transcrever na hora; o vídeo é guardado depois, em segundo plano.
        let soAudio = null;
        if (extra.arquivo && window.painelVideos && window.painelVideos.ehVideo(extra.arquivo)) {
          try { const ed = window.painelEdicao; const r0 = ed && ed.audioDoArquivo ? await ed.audioDoArquivo(extra.arquivo) : null; if (r0 && r0.length && r0[0].blob && r0[0].blob.size > 1000) soAudio = r0[0].blob; } catch (e0) { soAudio = null; }
        }
        if (soAudio) {
          corpo = new FormData(); corpo.append("arquivo", new File([soAudio], (extra.arquivo.name || "video").replace(/\.[^.]+$/, "") + ".m4a", { type: "audio/mp4" })); corpo.append("link", "");
          extra.guardarDepois = true;
        } else if (extra.arquivo && window.painelVideos && window.painelVideos.ehVideo(extra.arquivo)) {
          const pv = window.painelVideos, arq = extra.arquivo;
          if (arq.size > 20 * 1024 * 1024) status("Preparando o vídeo para guardar no painel... deixe esta tela aberta.");
          const prep = await pv.preparar(arq, (p) => status("Preparando o vídeo para guardar no painel... " + p + "% (deixe esta tela aberta)"));
          status("Guardando o vídeo e transcrevendo... pode levar até 1 minuto.");
          const guardando = pv.subir(prep, arq.name, "transcricoes").catch((e) => ({ erro: e.message || "erro" }));
          if (prep !== arq) { corpo = new FormData(); corpo.append("arquivo", new File([prep], (arq.name || "video").replace(/\.[^.]+$/, "") + (/webm/.test(prep.type) ? ".webm" : ".mp4"), { type: prep.type })); corpo.append("link", ""); }
          if (prep.size > 25 * 1024 * 1024) { g = await guardando; throw new Error("O vídeo é longo demais para transcrever de uma vez (passa de 25 MB mesmo reduzido)."); }
          extra.guardando = guardando;
        }
        const r = await chamarTranscrever(corpo);
        if (extra.guardando) { g = await extra.guardando; if (g && g.erro) { avisar("Transcrevi, mas o vídeo NÃO ficou guardado (" + g.erro + "). Não apague do celular ainda.", true); g = null; } }
        const c = r.campos || {};
        const linha = { titulo: (c.titulo || extra.titulo || "Referência sem título").slice(0, 120), de_quem: "outra", perfil: nulo(String(r.perfil || extra.perfil || "").replace(/^@/, "")),
          data_post: nulo(r.data_post), origem: r.origem || extra.origem || "outro", link: nulo(extra.link), etiquetas: nulo(c.etiquetas), gancho: nulo(c.gancho),
          gancho_tipo: nulo(c.gancho_tipo), desenvolvimento: nulo(c.desenvolvimento), cta: nulo(c.cta), expressoes: nulo(c.expressoes), por_que: nulo(c.por_que),
          transcricao: r.transcricao, segmentos: Array.isArray(r.segmentos) && r.segmentos.length ? r.segmentos : null, duracao: r.duracao || null,
          capa: extra.capa || null, video_path: g ? g.path : null, video_tamanho: g ? g.tamanho : null };
        const { data, error } = await banco.from("roteiros").insert(linha).select().single();
        if (error) throw new Error(traduzErro(error, "roteiros"));
        dados.roteiros.unshift(data);
        if (extra.guardarDepois) guardarVideoDaLinha(extra.arquivo, data.id);
        if (!data.capa && data.link) buscarCapas(); // capa do link (Instagram, TikTok, YouTube)
        usarReferencia(data);
        central.videoLocal = extra.videoLocal || "";
        recarregar("roteiros");
        avisar(extra.guardarDepois ? "Transcrição pronta. Agora estou guardando o vídeo no painel: deixe a tela aberta." : g ? "Transcrição pronta e salva em Referências. O vídeo ficou guardado no painel." : "Transcrição pronta e salva em Referências");
        mostrarAba("analise");
      } catch (e) {
        // a transcrição falhou, mas o vídeo não pode se perder
        try { if (!g && extra.guardando) g = await extra.guardando; } catch (e2) { /* segue */ }
        if (g && g.path) {
          const { data } = await banco.from("roteiros").insert({ titulo: (extra.titulo || "Vídeo enviado").slice(0, 120), de_quem: "outra", origem: "outro", link: null, capa: extra.capa || null,
            status: "erro", erro: String(e.message || "Falha na transcrição").slice(0, 300), video_path: g.path, video_tamanho: g.tamanho }).select().single();
          if (data) { dados.roteiros.unshift(data); recarregar("roteiros"); }
          status(e.message + " O vídeo ficou guardado no painel mesmo assim.", true);
        } else status(e.message + (extra.arquivo && window.painelVideos && window.painelVideos.ehVideo(extra.arquivo) ? " O vídeo não foi guardado: não apague do celular." : ""), true);
      }
      controles().forEach((b) => { b.disabled = false; });
      ocupado = false;
    }
    const usarArquivo = async (arq) => {
      if (!arq) return;
      const ehVid = !!(window.painelVideos && window.painelVideos.ehVideo(arq));
      if (!ehVid && arq.size > 25 * 1024 * 1024) { status("Esse arquivo passa de 25 MB, o limite da transcrição. Envie um arquivo menor ou o link.", true); return; }
      const corpo = new FormData(); corpo.append("arquivo", arq, arq.name || "video.mp4"); corpo.append("link", "");
      const capa = await capaDoArquivo(arq);
      importar(corpo, { titulo: arq.name.replace(/\.[^.]+$/, ""), origem: "outro", capa, arquivo: arq, videoLocal: /^video\//.test(arq.type) ? URL.createObjectURL(arq) : "" });
    };
    $("#cr-form-link", caixa).addEventListener("submit", (e) => {
      e.preventDefault();
      const link = $("#cr-link", caixa).value.trim();
      if (!/^https?:\/\//i.test(link)) { status("Cole o link completo do vídeo, começando com https://", true); return; }
      importar({ link }, { link, origem: origemDoLink(link), perfil: perfilDoLink(link) });
    });
    $("#cr-arquivo", caixa).addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; usarArquivo(f); });
    const zona = $("#cr-soltar", caixa);
    ["dragenter", "dragover"].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add("arrastando"); }));
    ["dragleave", "drop"].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.remove("arrastando"); }));
    zona.addEventListener("drop", (e) => usarArquivo(e.dataTransfer.files[0]));
    let gravador = null, limite = null;
    const btnGravar = $("#cr-gravar", caixa);
    btnGravar.addEventListener("click", async () => {
      if (gravador) { gravador.stop(); return; }
      try {
        const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(fluxo); const partes = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
        rec.onstop = () => {
          clearTimeout(limite); fluxo.getTracks().forEach((t) => t.stop()); gravador = null;
          btnGravar.classList.remove("gravando"); $("b", btnGravar).textContent = "Toque para gravar";
          const tipo = rec.mimeType || "audio/webm"; const ext = /mp4|m4a|aac/.test(tipo) ? "m4a" : /ogg/.test(tipo) ? "ogg" : "webm";
          const blob = new Blob(partes, { type: tipo });
          if (blob.size) { const corpo = new FormData(); corpo.append("arquivo", new File([blob], "audio." + ext, { type: tipo })); corpo.append("link", ""); importar(corpo, { titulo: "Áudio gravado", origem: "outro", mensagem: "Transcrevendo o seu áudio..." }); }
        };
        gravador = rec; rec.start(); limite = setTimeout(() => rec.state === "recording" && rec.stop(), 10 * 60000);
        btnGravar.classList.add("gravando"); $("b", btnGravar).textContent = "● Gravando... toque para parar";
      } catch (e) { status("Não consegui usar o microfone. Libere o microfone no navegador ou envie um arquivo.", true); }
    });
    $$(".cr-modo", caixa).forEach((b) => b.addEventListener("click", () => {
      $$(".cr-modo", caixa).forEach((x) => x.classList.toggle("ativo", x === b));
      $$("[data-painel-modo]", caixa).forEach((p) => { p.hidden = p.dataset.painelModo !== b.dataset.modo; });
    }));
    $("#rot-conectar-fechar", caixa).addEventListener("click", () => { $("#rot-conectar").hidden = true; });
    $("#rot-ts-abrir", caixa).addEventListener("click", async (e) => {
      const btn = e.currentTarget; btn.classList.add("carregando");
      const janelaLogin = window.open("about:blank", "_blank");
      try { const r = await chamarTranscrever({ acao: "tokscript_inicio" }); if (janelaLogin) janelaLogin.location.href = r.url; else window.open(r.url, "_blank"); }
      catch (er) { if (janelaLogin) janelaLogin.close(); avisar(er.message, true); }
      btn.classList.remove("carregando");
    });
    $("#rot-ts-concluir", caixa).addEventListener("click", async (e) => {
      const texto = $("#rot-ts-url").value.trim();
      let code = "", state = "";
      try { const u = new URL(texto); code = u.searchParams.get("code") || ""; state = u.searchParams.get("state") || ""; } catch (er) {}
      if (!code) { avisar("Esse endereço não tem o código do login. Copie o endereço inteiro da página de erro.", true); return; }
      const btn = e.currentTarget; btn.classList.add("carregando");
      try {
        await chamarTranscrever({ acao: "tokscript_finalizar", code, state });
        $("#rot-conectar").hidden = true; $("#rot-ts-url").value = "";
        avisar("TokScript conectado! Agora é só colar o link.");
        atualizarStatusTokscript(true);
      } catch (er) { avisar(er.message, true); }
      btn.classList.remove("carregando");
    });
    atualizarStatusTokscript(tokscriptConectado === null ? undefined : tokscriptConectado);
  }

  // escolher a referência (Análise e Criar)
  function seletorReferencia(r) {
    const lista = referencias().filter((x) => x.transcricao);
    return `<label class="cr-trocar">${ic("marcador", 15)}<select data-trocar-ref aria-label="Escolher referência">${r ? "" : `<option value="">Escolha uma referência...</option>`}${lista.map((x) => `<option value="${x.id}"${r && x.id === r.id ? " selected" : ""}>${esc((x.titulo || "Sem título").slice(0, 70))}</option>`).join("")}</select></label>`;
  }
  function ligarSeletor(caixa) {
    $$("[data-trocar-ref]", caixa).forEach((s) => s.addEventListener("change", () => {
      const r = dados.roteiros.find((x) => String(x.id) === s.value);
      if (r) { usarReferencia(r); central.videoLocal = ""; desenharRoteiros(); }
    }));
  }

  // ---------- Análise de transcrição ----------
  function paginaAnalise(sec) {
    const r = central.ref;
    if (!r || !r.transcricao) {
      sec.innerHTML = `<div class="cr-pagina">${cabecalho("Análise de transcrição", "Veja os principais pontos, a estrutura e os aprendizados do conteúdo.")}
        <section class="cr-card cr-escolher">${ic("lampada", 26)}<p>Escolha uma referência já transcrita, ou transcreva um vídeo novo.</p>${seletorReferencia(null)}<button class="btn" type="button" data-transcrever>${ic("link", 15)}Transcrever um vídeo</button></section></div>`;
      ligarSeletor(sec); $("[data-transcrever]", sec).addEventListener("click", () => mostrarAba("transcricao"));
      return;
    }
    const emb = embedDoLink(r.link);
    const player = central.videoLocal ? `<video src="${central.videoLocal}" controls playsinline></video>`
      : r.video_path ? `<video data-video-path="${esc(r.video_path)}" controls playsinline></video>`
      : emb ? `<iframe src="${emb}" title="Vídeo de referência" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen loading="lazy"></iframe>`
      : `<div class="cr-sem-video">${ic("play", 34)}<small>${r.link ? "Esse link não toca aqui dentro." : "O arquivo desse vídeo não ficou guardado"}</small>${r.link ? "" : `<button type="button" class="btn btn-mini" data-anexar-video>Escolher o vídeo para guardar</button>`}</div>`;
    if (!central.videoLocal && !emb && !r.link && !r.video_path) setTimeout(() => { const b = $("[data-anexar-video]", sec); if (b && window.painelVideos) b.addEventListener("click", () => window.painelVideos.oferecerAnexar(r, (t, erro) => avisar(t, erro), () => paginaAnalise(sec))); }, 0);
    if (!central.videoLocal && r.video_path) setTimeout(() => window.painelVideos && window.painelVideos.tocarEm(sec), 0);
    const { lista, aproximado } = temposDaTranscricao(r);
    sec.innerHTML = `<div class="cr-pagina cr-pagina-larga">
      ${cabecalho("Análise de transcrição", "Veja os principais pontos, a estrutura e os aprendizados do conteúdo.", `<div class="cr-acoes-topo">${seletorReferencia(r)}<button class="btn btn-principal cr-btn" type="button" data-criar>Criar roteiro a partir desta referência${ic("seta", 16)}</button></div>`)}
      <div class="cr-tres">
        <section class="cr-card cr-video">
          <h4>Vídeo de referência</h4>
          <div class="cr-player">${player}</div>
          <div class="cr-info">
            <h4>Informações do vídeo</h4>
            <dl>
              <dt>Origem</dt><dd>${esc(nomeOrigem(r.origem))}</dd>
              <dt>Duração</dt><dd>${r.duracao ? r.duracao + " segundos" : "-"}</dd>
              <dt>${r.data_post ? "Publicado em" : "Enviado em"}</dt><dd>${r.data_post ? esc(fmtData(r.data_post)) : DATA_BR(r.criado_em) || "-"}</dd>
              ${r.perfil ? `<dt>Perfil</dt><dd>@${esc(String(r.perfil).replace(/^@/, ""))}</dd>` : ""}
            </dl>
            <div class="cr-info-acoes"><button class="btn btn-mini" type="button" data-editar>${ic("lapis", 14)}Editar</button>${r.link ? `<a class="link-mini" href="${esc(r.link)}" target="_blank" rel="noopener">abrir ↗</a>` : ""}</div>
          </div>
        </section>
        <section class="cr-card">
          <div class="cr-topo"><h4>Transcrição</h4><button class="btn btn-mini" type="button" data-copiar>${ic("copiar", 15)}Copiar</button></div>
          <div class="cr-abas" role="tablist">
            <button type="button" class="cr-aba${aproximado ? " ativa" : ""}" data-t="texto">Texto completo</button>
            <button type="button" class="cr-aba${aproximado ? "" : " ativa"}" data-t="tempo">Com marcação de tempo</button>
          </div>
          <div class="cr-transcricao" data-painel-t="texto"${aproximado ? "" : " hidden"}>${String(r.transcricao).split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join("")}</div>
          <div data-painel-t="tempo"${aproximado ? " hidden" : ""}>
            ${aproximado ? `<p class="cr-nota">${ic("info", 14)}Esse vídeo não trouxe os tempos de cada fala; estes são aproximados pelo ritmo médio de fala.</p>` : ""}
            <ol class="cr-tempos">${lista.map((s) => `<li><span>${mmss(s.ini)}</span><p>${esc(s.texto)}</p></li>`).join("")}</ol>
          </div>
        </section>
        <section class="cr-card cr-analise" id="cr-analise"></section>
      </div></div>`;
    ligarSeletor(sec);
    $$(".cr-aba", sec).forEach((b) => b.addEventListener("click", () => {
      $$(".cr-aba", sec).forEach((x) => x.classList.toggle("ativa", x === b));
      $$("[data-painel-t]", sec).forEach((p) => { p.hidden = p.dataset.painelT !== b.dataset.t; });
    }));
    $("[data-copiar]", sec).addEventListener("click", async () => {
      const comTempo = !$('[data-painel-t="tempo"]', sec).hidden;
      const texto = comTempo ? lista.map((s) => `${mmss(s.ini)}  ${s.texto}`).join("\n") : String(r.transcricao || "");
      try { await navigator.clipboard.writeText(texto); avisar("Transcrição copiada"); } catch (e) { avisar("Não consegui copiar. Selecione o texto e copie.", true); }
    });
    $("[data-editar]", sec).addEventListener("click", () => formRoteiro(r));
    $("[data-criar]", sec).addEventListener("click", () => { central.abaCriar = "referencia"; mostrarAba("criar"); });
    blocoAnalise($("#cr-analise", sec), r);
  }
  // arquivo do vídeo para ver as cenas: o que ela acabou de enviar, o guardado no painel ou baixado do link (Instagram/TikTok)
  async function blobDoVideo(r, status) {
    try {
      if (central.ref === r && central.videoLocal) return await (await fetch(central.videoLocal)).blob();
      if (!r.video_path && r.link && /instagram\.com|tiktok\.com/i.test(r.link)) {
        status("Baixando o vídeo do link para assistir as cenas... (até 1 minuto)");
        const g = await chamarReferencias({ acao: "video", link: r.link, id: r.id });
        if (g && g.path) { r.video_path = g.path; r.video_tamanho = g.tamanho; }
      }
      if (r.video_path && window.painelVideos) {
        const u = await window.painelVideos.url(r.video_path);
        if (u) { const resp = await fetch(u); if (resp.ok) return await resp.blob(); }
      }
    } catch (e) { r._semVideo = e.message || "Não consegui pegar o vídeo."; }
    return null;
  }
  function blocoAnalise(caixa, r) {
    const a = r.analise;
    if (!a) {
      caixa.innerHTML = `<h4>Análise do conteúdo</h4><div class="cr-carregando"><span class="cr-girando"></span><p data-passo>${window.painelAnaliseVideo && !window.painelAnaliseVideo.ligado() ? "Preparando a análise da fala..." : "Preparando a análise: cenas, voz e fala..."}</p><p class="rot-status" id="cr-status-a" hidden></p></div>`;
      const status = statusEm($("#cr-status-a", caixa));
      const passo = (t) => { const p = $("[data-passo]", caixa); if (p) p.textContent = t; };
      (async () => {
        const ref = resumoReferencia(r);
        let estudo = null;
        const av = window.painelAnaliseVideo;
        const soFala = !!(av && !av.ligado()); // "Analisar cenas e voz" desligado
        const blob = soFala ? null : await blobDoVideo(r, passo);
        if (blob && window.painelAnaliseVideo) {
          try { estudo = await window.painelAnaliseVideo.estudar(blob, { segmentos: r.segmentos, transcricao: r.transcricao, aoProgresso: passo }); }
          catch (e) { r._semVideo = e.message; }
        }
        if (estudo) { ref.cenas = estudo.cenas.map((c) => ({ ini: c.ini, fim: c.fim })); ref.folhas = estudo.folhas; if (estudo.voz && !estudo.voz.erro) ref.voz = estudo.voz; if (!ref.duracao) ref.duracao = estudo.duracao; }
        passo(estudo ? `Analisando as ${estudo.cenas.length} cenas, a voz e a fala... (uns 40 segundos)` : "Analisando a fala... (uns 20 segundos)");
        const res = await chamarReferencias({ acao: "analise", referencia: ref });
        if (estudo) {
          (res.cenas || []).forEach((c, i) => { const e = estudo.cenas[i]; if (e) { c.mini = e.mini; c.mesmaTomada = e.mesmaTomada; } });
          res.cortes = estudo.cortes;
          if (estudo.voz && estudo.voz.erro) res.vozErro = estudo.voz.erro;
        } else if (soFala) res.soFala = true;
        else res.semVideo = r._semVideo || (r.link ? "Esse link não deixa baixar o vídeo." : "O arquivo desse vídeo não está guardado no painel.");
        const campos = { analise: res };
        if (estudo && !r.duracao) campos.duracao = estudo.duracao;
        if (r.video_path) campos.video_path = r.video_path;
        await atualizarReferencia(campos);
        if (central.ref === r && caixa.isConnected) { blocoAnalise(caixa, r); const sec = caixa.closest(".cr-pagina"); if (sec && r.video_path && !$(".cr-player video, .cr-player iframe", sec)) paginaAnalise(sec.parentElement); }
      })().catch((e) => { status(e.message, true); const g = $(".cr-girando", caixa); if (g) g.remove(); $(".cr-carregando", caixa).insertAdjacentHTML("beforeend", `<button class="btn" type="button" data-tentar>${ic("refazer", 15)}Tentar de novo</button>`); $("[data-tentar]", caixa).addEventListener("click", () => blocoAnalise(caixa, r)); });
      return;
    }
    const itens = (l) => `<ul>${(l || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const bloco = (icone, titulo, conteudo, aberto) => `<details class="cr-acordeao"${aberto ? " open" : ""}><summary><span class="cr-icone">${ic(icone, 18)}</span><b>${titulo}</b>${ic("chevron", 16)}</summary><div class="cr-acordeao-corpo">${conteudo}</div></details>`;
    const cenas = Array.isArray(a.cenas) ? a.cenas : [];
    const v = a.voz || null, m = (v && v.medidas) || null;
    const nivelTom = (x) => x == null ? "" : x <= 3 ? "voz mais reta" : x <= 7 ? "voz expressiva" : "voz bem animada";
    const nivelRitmo = (x) => x == null ? "" : x < 2.3 ? "fala calma" : x < 3.2 ? "ritmo médio" : "fala rápida";
    const chips = m ? [m.palavrasPorSeg != null ? `${String(m.palavrasPorSeg).replace(".", ",")} palavras/s · ${nivelRitmo(m.palavrasPorSeg)}` : "", m.variacaoTom != null ? nivelTom(m.variacaoTom) : "", m.pausas != null ? `${m.pausas} pausa${m.pausas === 1 ? "" : "s"}` : "", m.falaPct != null ? `voz em ${m.falaPct}% do vídeo` : "", m.primeiraFala != null ? `primeira fala em ${String(m.primeiraFala).replace(".", ",")} s` : ""].filter(Boolean) : [];
    const htmlCenas = cenas.length ? `<p class="cr-nota">${ic("info", 14)}${cenas.length} cenas${a.cortes != null ? ` (${a.cortes} corte${a.cortes === 1 ? "" : "s"} no vídeo; tomadas longas divididas em partes)` : ""}. Toque numa cena para ver no vídeo.</p>
      <ol class="cr-cenas">${cenas.map((c, i) => `<li data-ir="${c.ini}">
        ${c.mini ? `<img src="${c.mini}" alt="Cena ${i + 1}" loading="lazy">` : `<span class="cr-cena-sem">${i + 1}</span>`}
        <div><div class="cr-cena-topo"><span class="cr-tempo">${mmss(c.ini)} - ${mmss(c.fim)}</span>${c.funcao ? `<span class="cr-cena-funcao">${esc(c.funcao)}</span>` : ""}${c.enquadramento ? `<span class="cr-cena-enq">${esc(c.enquadramento)}</span>` : ""}</div>
        ${c.visual ? `<p>${esc(c.visual)}</p>` : ""}
        ${c.texto_tela ? `<p class="cr-cena-extra"><b>Texto na tela:</b> ${esc(c.texto_tela)}</p>` : ""}
        ${c.fala ? `<p class="cr-cena-fala">"${esc(c.fala)}"</p>` : ""}
        ${c.por_que ? `<p class="cr-cena-extra"><b>Por que funciona:</b> ${esc(c.por_que)}</p>` : ""}
        ${c.dica ? `<p class="cr-cena-extra"><b>Para gravar a sua:</b> ${esc(c.dica)}</p>` : ""}</div></li>`).join("")}</ol>
      ${a.visual && a.visual.length ? `<h5 class="cr-sub">O que a filmagem faz bem</h5>${itens(a.visual)}` : ""}${a.semVisao ? `<p class="cr-nota">${ic("info", 14)}A IA de visão não respondeu agora, então as cenas ficaram só com os tempos. Refaça a análise daqui a pouco.</p>` : ""}` : "";
    const htmlVoz = v && (v.resumo || chips.length) ? `${chips.length ? `<div class="cr-voz-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : ""}
      ${v.resumo ? `<p>${esc(v.resumo)}</p>` : ""}
      ${v.ritmo ? `<p><b>Ritmo:</b> ${esc(v.ritmo)}</p>` : ""}${v.entonacao ? `<p><b>Tom:</b> ${esc(v.entonacao)}</p>` : ""}${v.pausas ? `<p><b>Pausas:</b> ${esc(v.pausas)}</p>` : ""}
      ${m && m.somDeFundo ? `<p><b>Fundo:</b> ${esc(m.somDeFundo)}</p>` : ""}
      ${v.dicas && v.dicas.length ? `<h5 class="cr-sub">Para usar a voz igual</h5>${itens(v.dicas)}` : ""}` : "";
    const aviso = !cenas.length && a.soFala ? `<div class="cr-aviso-analise">${ic("info", 15)}<p>Análise só da fala: "Analisar cenas e voz" estava desligado.</p><div><button class="btn btn-mini" type="button" data-com-cenas>${ic("refazer", 14)}Analisar cenas e voz</button></div></div>`
      : !cenas.length ? `<div class="cr-aviso-analise">${ic("info", 15)}<p>${a.viuCenas === undefined && !a.semVideo ? "Esta análise foi feita antes e olhou só a fala." : `Analisei só a fala: ${esc(a.semVideo || "não consegui pegar o vídeo.")}`} ${r.video_path || /instagram\.com|tiktok\.com/i.test(r.link || "") ? "" : "Escolha o arquivo do vídeo para eu ver as cenas e ouvir a voz."}</p>
      <div>${r.video_path || /instagram\.com|tiktok\.com/i.test(r.link || "") ? `<button class="btn btn-mini" type="button" data-refazer>${ic("refazer", 14)}Analisar cenas e voz</button>` : `<button class="btn btn-mini" type="button" data-anexar-analise>${ic("subir", 14)}Escolher o vídeo</button>`}</div></div>` : (a.vozErro ? `<p class="cr-nota">${ic("info", 14)}${esc(a.vozErro)} As cenas foram analisadas.</p>` : "");
    caixa.innerHTML = `<h4>Análise do conteúdo</h4>
      ${aviso}
      ${bloco("panorama", "Panorama geral", `<p>${esc(a.panorama || "")}</p>`, true)}
      ${bloco("lampada", "Motivo de chamar atenção", itens(a.motivos), true)}
      ${htmlCenas ? bloco("imagem", `Cenas do vídeo (${cenas.length})`, htmlCenas, true) : ""}
      ${htmlVoz ? bloco("mic", "Voz e entrega", htmlVoz, true) : ""}
      ${bloco("estrela", "Pontos fortes", itens(a.pontos_fortes))}
      ${bloco("lista", "Estrutura do vídeo", `<ol class="cr-partes">${(a.desenvolvimento || []).map((d, i) => `<li><span class="cr-num">${i + 1}</span><span class="cr-tempo">${esc(d.ini)}${d.fim ? " - " + esc(d.fim) : ""}</span><p><b>${esc(d.parte)}</b>${esc(d.texto)}</p></li>`).join("")}</ol>`)}
      ${bloco("brilho", "Aprendizados para aplicar", itens(a.melhorar))}
      <div class="cr-refazer-linha">${window.painelAnaliseVideo ? window.painelAnaliseVideo.chaveHtml() : ""}<button class="btn btn-mini cr-refazer" type="button" data-refazer>${ic("refazer", 14)}Refazer análise</button></div>`;
    if (window.painelAnaliseVideo) window.painelAnaliseVideo.ligarChave(caixa);
    const comCenas = $("[data-com-cenas]", caixa);
    if (comCenas) comCenas.addEventListener("click", async () => { if (window.painelAnaliseVideo) window.painelAnaliseVideo.ligar(true); await atualizarReferencia({ analise: null }); blocoAnalise(caixa, r); });
    $$("[data-refazer]", caixa).forEach((b) => b.addEventListener("click", async () => { await atualizarReferencia({ analise: null }); blocoAnalise(caixa, r); }));
    const anexar = $("[data-anexar-analise]", caixa);
    if (anexar && window.painelVideos) anexar.addEventListener("click", () => window.painelVideos.oferecerAnexar(r, (t, erro) => avisar(t, erro), async () => { await atualizarReferencia({ analise: null }); const sec = caixa.closest(".cr-pagina"); if (sec) paginaAnalise(sec.parentElement); else blocoAnalise(caixa, r); }));
    $$(".cr-cenas li[data-ir]", caixa).forEach((li) => li.addEventListener("click", () => {
      const pag = caixa.closest(".cr-pagina"); const vid = pag && $(".cr-player video", pag);
      if (vid) { vid.currentTime = Number(li.dataset.ir) || 0; vid.play().catch(() => {}); vid.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    }));
  }

  // ---------- Criar roteiro a partir de referência (e com a Skill UGC sem referência) ----------
  let quadrosApp = null; // quadros do Quadro de roteiros (aplicativo), para escolher onde salvar
  async function lerQuadros() {
    if (quadrosApp) return quadrosApp;
    try { const { data } = await banco.from("app_state").select("data").eq("user_id", sessao.user.id).maybeSingle(); const q = data && data.data && data.data.quadrosRoteiro; quadrosApp = Array.isArray(q) && q.length ? q : [{ id: "principal", nome: "Quadro de roteiros" }]; }
    catch (e) { quadrosApp = [{ id: "principal", nome: "Quadro de roteiros" }]; }
    return quadrosApp;
  }
  // salva o roteiro no Quadro de roteiros (Meus roteiros): pelo aplicativo aberto, ou direto no estado salvo
  async function salvarNoQuadro(roteiro) {
    const quadro = $("#aba-gestao iframe");
    if (quadro && quadro.contentWindow) {
      const ok = await new Promise((fim) => {
        const ouvir = (e) => { if (e.origin === location.origin && e.data && e.data.roteiroRecebido === roteiro.id) { clearTimeout(t); window.removeEventListener("message", ouvir); fim(Boolean(e.data.ok)); } };
        const t = setTimeout(() => { window.removeEventListener("message", ouvir); fim(false); }, 2500);
        window.addEventListener("message", ouvir);
        quadro.contentWindow.postMessage({ novoRoteiro: roteiro }, location.origin);
      });
      if (ok) return true;
    }
    const uidDona = sessao.user.id;
    const { data: a, error } = await banco.from("app_state").select("data").eq("user_id", uidDona).maybeSingle();
    if (error || !a) { avisar("Não consegui abrir o Quadro de roteiros para salvar. Abra o editor de roteiros uma vez e tente de novo.", true); return false; }
    const estado = a.data || {};
    const { error: e2 } = await banco.from("app_state").update({ data: { ...estado, roteiros: [roteiro, ...(estado.roteiros || [])] }, updated_at: new Date().toISOString() }).eq("user_id", uidDona);
    if (e2) { avisar("Não consegui salvar no Quadro: " + e2.message, true); return false; }
    return true;
  }
  let clientesSite = null;
  async function lerClientes() {
    if (clientesSite) return clientesSite;
    clientesSite = (dados.marcas || []).filter((m) => m.nome).map((m) => m.nome).sort((a, b) => a.localeCompare(b));
    return clientesSite;
  }
  function paginaCriar(sec) {
    const aba = central.abaCriar || (central.ref ? "referencia" : "skill");
    const r = central.ref, f = central.form;
    sec.innerHTML = `<div class="cr-pagina cr-pagina-larga">
      ${cabecalho("Criar roteiro a partir de referência e com Skill UGC", "Use as referências analisadas ou as suas informações para gerar roteiros completos.")}
      <div class="cr-modos cr-modos-abas" role="tablist">
        <button type="button" class="cr-modo${aba === "referencia" ? " ativo" : ""}" data-aba-criar="referencia" role="tab">${ic("marcador")}A partir de referência</button>
        <button type="button" class="cr-modo${aba === "skill" ? " ativo" : ""}" data-aba-criar="skill" role="tab">${ic("brilho")}Com Skill UGC (IA)</button>
      </div>
      <div id="cr-criar-corpo"></div>
      <p class="rot-status" id="cr-status" role="status" hidden></p>
      <div class="cr-resultado" data-resultado></div>
    </div>`;
    $$("[data-aba-criar]", sec).forEach((b) => b.addEventListener("click", () => { central.abaCriar = b.dataset.abaCriar; paginaCriar(sec); }));
    const corpo = $("#cr-criar-corpo", sec);
    const status = statusEm($("#cr-status", sec));
    if (aba === "referencia") {
      corpo.innerHTML = `<div class="cr-duas">
        <section class="cr-card">
          <h4>Referência selecionada</h4>
          ${r ? `<div class="cr-ref-escolhida">${capaRef(r)}<div><b>${esc(r.titulo || "Sem título")}</b><small>${esc(nomeOrigem(r.origem))}${r.criado_em ? " · " + DATA_BR(r.criado_em) : ""}</small></div></div>` : `<p class="cr-sub">Escolha uma referência transcrita para usar como base.</p>`}
          ${seletorReferencia(r)}
          ${r ? `<div class="cr-resumo"><h5>Resumo da referência</h5><p>${esc((r.analise && r.analise.panorama) || r.por_que || r.gancho || "Abra a Análise de transcrição para gerar o resumo.")}</p></div>` : ""}
          ${r ? `<button class="btn btn-mini" type="button" data-ideias>${ic("lampada", 14)}Sugerir ideias com essa referência</button><div data-lista-ideias></div>` : ""}
        </section>
        <section class="cr-card">
          <h4>Informações para o roteiro</h4>
          ${central.ideiaEscolhida || central.ganchoEscolhido ? `<div class="cr-escolha">${ic("lampada", 16)}<span>${central.ideiaEscolhida ? `Ideia: <b>${esc(central.ideiaEscolhida.titulo)}</b>` : `Gancho: <b>"${esc(central.ganchoEscolhido)}"</b>`}</span><button type="button" class="btn-texto" data-tirar-escolha>tirar</button></div>` : ""}
          <label class="cr-campo">Produto ou tema<input data-f="produto" value="${esc(f.produto)}" placeholder="Ex.: máscara capilar, produtos de casa..."></label>
          <div class="cr-grade-2">
            <label class="cr-campo">Objetivo do conteúdo<select data-f="objetivo">${opcoesSelect(OBJETIVOS, f.objetivo)}</select></label>
            <label class="cr-campo">Nicho<select data-f="nicho">${opcoesSelect(NICHOS, f.nicho, "O mesmo da referência")}</select></label>
          </div>
          <div class="cr-grade-2">
            <label class="cr-campo">Tom de voz<select data-f="tom">${opcoesSelect(TONS, f.tom)}</select></label>
            <label class="cr-campo">Duração<select data-f="duracao">${opcoesSelect(DURACOES, f.duracao)}</select></label>
          </div>
          <p class="cr-rotulo">Material de apoio (opcional)</p>
          <div data-material>${htmlMaterial()}</div>
          <button class="btn btn-principal cr-btn cr-btn-largo" type="button" data-gerar>Gerar roteiro com base na referência${ic("seta", 16)}</button>
        </section></div>`;
    } else {
      corpo.innerHTML = `<div class="cr-duas cr-duas-criar">
        <section class="cr-card">
          <h4>Criar roteiro com a sua Skill UGC</h4>
          <p class="cr-sub">Preencha as informações e gere um roteiro completo seguindo o seu método.</p>
          <div class="cr-grade-2">
            <label class="cr-campo">Cliente / marca (opcional)<input data-f="cliente" list="cr-clientes" value="${esc(f.cliente || "")}" placeholder="Nome do cliente ou marca"><datalist id="cr-clientes"></datalist></label>
            <label class="cr-campo">Produto / Tema<input data-f="produto" value="${esc(f.produto)}" placeholder="Ex.: máscara capilar, produtos de casa..."></label>
          </div>
          <div class="cr-grade-2">
            <label class="cr-campo">Objetivo<select data-f="objetivo">${opcoesSelect(OBJETIVOS, f.objetivo)}</select></label>
            <label class="cr-campo">Nicho<select data-f="nicho">${opcoesSelect(NICHOS, f.nicho, "A IA escolhe")}</select></label>
          </div>
          <div class="cr-grade-3">
            <label class="cr-campo">Duração<select data-f="duracao">${opcoesSelect(DURACOES, f.duracao)}</select></label>
            <label class="cr-campo">Formato<select data-f="formato">${opcoesSelect(FORMATOS_CR, f.formato)}</select></label>
            <label class="cr-campo">Tom de voz<select data-f="tom">${opcoesSelect(TONS, f.tom)}</select></label>
          </div>
          <label class="cr-campo">Briefing / instruções<textarea data-f="briefing" rows="3" placeholder="Exigências da marca, mensagens obrigatórias, restrições e CTA...">${esc(f.briefing || "")}</textarea></label>
          <p class="cr-rotulo">Materiais de apoio (opcional)</p>
          <div data-material>${htmlMaterial()}</div>
        </section>
        <aside class="cr-card cr-lateral">
          <h4>O que será gerado?</h4>
          <ul class="cr-checks">${["Mais de uma opção de gancho", "Roteiro completo e pronto para gravação", "Linguagem natural e dentro do seu método", "Duração calculada pelo seu ritmo de fala", "Ajustes de compliance e briefing", "Texto pronto para copiar e enviar para a marca"].map((t) => `<li>${ic("check", 15)}${t}</li>`).join("")}</ul>
          <p class="cr-nota">${ic("info", 14)}A geração usa a sua Skill UGC (o mesmo método dos outros roteiros).</p>
          <button class="btn-texto cr-ver-metodo" type="button" data-metodo>Ver o método da Skill</button>
        </aside>
      </div>
      <button class="btn btn-principal cr-btn cr-btn-largo cr-btn-gerar" type="button" data-gerar>Gerar roteiro com minha Skill UGC${ic("seta", 16)}</button>`;
      lerClientes().then((l) => { const d = $("#cr-clientes", corpo); if (d) d.innerHTML = l.map((n) => `<option value="${esc(n)}">`).join(""); });
      $("[data-metodo]", corpo).addEventListener("click", () => abrirMetodo());
    }
    ligarSeletor(corpo);
    camposForm(corpo);
    const area = $("[data-material]", corpo);
    const redesenhar = () => { area.innerHTML = htmlMaterial(); ligarMaterial(area, status, redesenhar); };
    ligarMaterial(area, status, redesenhar);
    const tirar = $("[data-tirar-escolha]", corpo);
    if (tirar) tirar.addEventListener("click", () => { central.ideiaEscolhida = null; central.ganchoEscolhido = ""; paginaCriar(sec); });
    const btnIdeias = $("[data-ideias]", corpo);
    if (btnIdeias) {
      const mostrarIdeias = (lista) => {
        const el = $("[data-lista-ideias]", corpo);
        el.innerHTML = `<ol class="cr-ideias">${lista.ideias.map((i, n) => `<li><button type="button" data-ideia="${n}"><span class="cr-num">${n + 1}</span><span class="cr-ideia-txt"><b>${esc(i.titulo)}</b><small>${esc(i.descricao)}</small></span>${ic("chevron", 16)}</button></li>`).join("")}
          ${lista.ganchos && lista.ganchos.length ? `<li class="cr-ganchos"><details><summary><span class="cr-num cr-num-icone">${ic("gancho", 15)}</span><span class="cr-ideia-txt"><b>Hooks alternativos</b><small>Outras formas de começar o vídeo</small></span>${ic("chevron", 16)}</summary><ul>${lista.ganchos.map((g, n) => `<li><button type="button" data-gancho="${n}">"${esc(g)}"${ic("seta", 14)}</button></li>`).join("")}</ul></details></li>` : ""}</ol>`;
        $$("[data-ideia]", el).forEach((b) => b.addEventListener("click", () => { central.ideiaEscolhida = lista.ideias[Number(b.dataset.ideia)]; central.ganchoEscolhido = ""; paginaCriar(sec); }));
        $$("[data-gancho]", el).forEach((b) => b.addEventListener("click", () => { central.ganchoEscolhido = lista.ganchos[Number(b.dataset.gancho)]; central.ideiaEscolhida = null; paginaCriar(sec); }));
      };
      if (r.ideias && Array.isArray(r.ideias.ideias) && r.ideias.ideias.length) mostrarIdeias(r.ideias);
      btnIdeias.addEventListener("click", async () => {
        btnIdeias.disabled = true; btnIdeias.classList.add("carregando"); status("Criando ideias com base na referência... (uns 20 segundos)");
        try {
          const res = await chamarReferencias({ acao: "ideias", referencia: resumoReferencia(r), produto: f.produto, objetivo: f.objetivo, nicho: f.nicho, formato: f.formato, tom: f.tom, material: textoMaterial(), imagens: central.material.imagens });
          if (!res.ideias || !res.ideias.length) throw new Error("A IA não devolveu ideias. Tente de novo.");
          await atualizarReferencia({ ideias: res }); mostrarIdeias(res); status("");
        } catch (er) { status(er.message, true); }
        btnIdeias.disabled = false; btnIdeias.classList.remove("carregando");
      });
    }
    async function gerar(ajuste) {
      const comRef = aba === "referencia";
      if (comRef && !r) { status("Escolha uma referência primeiro.", true); return; }
      const material = textoMaterial();
      if (!comRef && !f.produto.trim() && !(f.briefing || "").trim() && !material && !central.material.imagens.length) { status("Diga o produto ou tema, cole o briefing ou anexe um material.", true); return; }
      const btn = $("[data-gerar]", sec); btn.disabled = true; btn.classList.add("carregando");
      status(f.produto ? "Pesquisando o produto e escrevendo com a sua Skill... (até 1 minuto)" : "Escrevendo com a sua Skill... (uns 30 segundos)");
      try {
        const ritmo = await ritmoDeFala();
        const seg = Number(String(f.duracao).replace(/\D/g, "")) || 0;
        const i = comRef ? central.ideiaEscolhida : null;
        const ideia = [
          i ? `Ideia escolhida: ${i.titulo}. ${i.descricao}${i.gancho ? ` Gancho sugerido: "${i.gancho}"` : ""}` : "",
          comRef && central.ganchoEscolhido ? `Quero começar o vídeo com este gancho: "${central.ganchoEscolhido}"` : "",
          !comRef && f.cliente ? `Cliente / marca: ${f.cliente}` : "",
          f.produto ? `Produto ou tema: ${f.produto}` : "",
          `Objetivo do conteúdo: ${f.objetivo}`,
          seg ? `Duração: até ${seg} segundos, então no máximo ${Math.round(seg * ritmo)} palavras faladas no total (hook, desenrolar e CTA).` : "",
          `Tom de voz: ${f.tom}`,
          !comRef && (f.briefing || "").trim() ? "Briefing da marca (é lei: siga as obrigações e proibições):\n" + f.briefing.trim() : "",
          material ? "Material de apoio que eu mandei:\n" + material : "",
        ].filter(Boolean).join("\n");
        const d = await chamarRoteiro({ modo: "ugc", ideia, produtos: f.produto, produto: f.produto, imagens: central.material.imagens, referencia: comRef ? resumoReferencia(r) : null,
          nicho: f.nicho, tipo: comRef ? "" : f.formato, plataforma: "Reels", quantidade: 2, anteriores: central.anteriores.slice(-6), ajuste: ajuste || "" });
        if (!d.roteiros || !d.roteiros.length) throw new Error("A IA não devolveu o roteiro. Tente de novo.");
        d.roteiros.forEach((x) => central.anteriores.push(x.hook.fala));
        const caixa = $("[data-resultado]", sec);
        const quadros = await lerQuadros();
        mostrarCartoesRoteiro(caixa, d.roteiros, d.pesquisa, {
          salvar: (x, texto) => {
            const qid = ($("[data-quadro-destino]", caixa) || {}).value || quadros[0].id;
            return salvarNoQuadro({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), titulo: x.titulo, plataforma: "Instagram", status: "Em aberto",
              finalidade: f.cliente && !comRef ? "Publi" : "Conteúdos", etapa: "Roteirização", dataPublicacao: "", conteudo: texto, tipoUgc: x.tipo_ugc, funil: x.funil, nicho: x.nicho,
              ganchoTipo: x.gancho_tipo, cliente: comRef ? "" : (f.cliente || ""), quadroId: qid, origem: "Skill UGC", referencia: comRef && r ? r.titulo : "" });
          },
          denovo: (aj) => gerar(aj),
        });
        caixa.insertAdjacentHTML("afterbegin", `<label class="cr-destino">Salvar em Meus roteiros, no quadro<select data-quadro-destino>${quadros.map((q) => `<option value="${esc(q.id)}">${esc(q.nome)}</option>`).join("")}</select></label>`);
        status("Pronto! Se não gostar, peça de novo lá embaixo, ou edite antes de salvar.");
        caixa.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (er) { status(er.message, true); }
      btn.disabled = false; btn.classList.remove("carregando");
    }
    $("[data-gerar]", sec).addEventListener("click", () => gerar(""));
  }

  // ---------- página Modelos (método da skill e calculadora de duração) ----------
  function desenharModelos(sec) {
    if ($("#cr-metodo", sec)) return;
    sec.innerHTML = `<div class="cr-pagina">
      <header class="cr-cabeca"><h2>Modelos</h2><p>O método que a IA segue nos seus roteiros (skill roteiro-ugc) e a calculadora de duração.</p></header>
      <section class="cr-card" id="cr-metodo"><p class="vazio">Abrindo o método...</p></section></div>`;
    abrirMetodo($("#cr-metodo", sec));
  }

  const statusEm = (el) => (t, erro) => { el.textContent = t || ""; el.hidden = !t; el.classList.toggle("erro", Boolean(erro)); };

  // material de apoio (Criar roteiro): documento, áudio e imagens
  const carregarScript = (src) => new Promise((ok, falhou) => {
    if (document.querySelector(`script[src="${src}"]`)) { ok(); return; }
    const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => falhou(new Error("Não consegui abrir o leitor de documentos."));
    document.head.appendChild(s);
  });
  async function lerDocumento(arq) {
    const nome = arq.name.toLowerCase();
    if (/\.(txt|md|csv)$/.test(nome) || /^text\//.test(arq.type)) return arq.text();
    if (/\.pdf$/.test(nome)) {
      await carregarScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const doc = await window.pdfjsLib.getDocument({ data: await arq.arrayBuffer() }).promise;
      let t = "";
      for (let i = 1; i <= Math.min(doc.numPages, 15); i++) { const pg = await doc.getPage(i); t += (await pg.getTextContent()).items.map((x) => x.str).join(" ") + "\n"; }
      return t;
    }
    if (/\.docx$/.test(nome)) {
      await carregarScript("https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js");
      return (await window.mammoth.extractRawText({ arrayBuffer: await arq.arrayBuffer() })).value;
    }
    throw new Error("Esse tipo de documento eu ainda não leio. Use PDF, DOCX ou TXT.");
  }
  const textoMaterial = () => [...central.material.docs.map((d) => `Documento "${d.nome}": ${d.texto}`), ...central.material.audios.map((d) => `O que eu falei no áudio: ${d.texto}`)].join("\n").replace(/\s+\n/g, "\n").slice(0, 1800);
  function htmlMaterial() {
    const m = central.material;
    return `<div class="cr-material">
      <label class="cr-tile">${ic("arquivo", 20)}<b>Anexar documento</b><small>PDF, DOCX ou TXT (briefing)</small><input type="file" accept=".pdf,.docx,.txt,.md,.csv,text/plain,application/pdf" data-mat="doc" hidden></label>
      <label class="cr-tile">${ic("mic", 20)}<b>Enviar áudio</b><small>até 10 minutos</small><input type="file" accept="audio/*,.ogg,.opus,.m4a,.mp3,.wav" data-mat="audio" hidden></label>
      <label class="cr-tile">${ic("imagem", 20)}<b>Adicionar imagens</b><small>JPG ou PNG, até 4</small><input type="file" accept="image/*" multiple data-mat="img" hidden></label>
    </div>
    <div class="cr-anexos" data-anexos>${[
      ...m.docs.map((d, i) => `<span class="cr-anexo">${ic("arquivo", 14)}${esc(d.nome)}<button type="button" data-tirar="docs:${i}" aria-label="Tirar">×</button></span>`),
      ...m.audios.map((d, i) => `<span class="cr-anexo">${ic("mic", 14)}${esc(d.nome)}<button type="button" data-tirar="audios:${i}" aria-label="Tirar">×</button></span>`),
      ...m.imagens.map((src, i) => `<span class="cr-anexo cr-anexo-img"><img src="${src}" alt=""><button type="button" data-tirar="imagens:${i}" aria-label="Tirar">×</button></span>`),
    ].join("")}</div>`;
  }
  function ligarMaterial(area, status, redesenhar) {
    $$("[data-tirar]", area).forEach((b) => b.addEventListener("click", () => { const [k, i] = b.dataset.tirar.split(":"); central.material[k].splice(Number(i), 1); redesenhar(); }));
    $('[data-mat="doc"]', area).addEventListener("change", async (e) => {
      const arq = e.target.files[0]; e.target.value = ""; if (!arq) return;
      status("Lendo o documento...");
      try { const t = (await lerDocumento(arq)).replace(/\s+/g, " ").trim(); if (!t) throw new Error("Não achei texto nesse documento."); central.material.docs.push({ nome: arq.name, texto: t.slice(0, 4000) }); status(""); redesenhar(); }
      catch (er) { status(er.message, true); }
    });
    $('[data-mat="audio"]', area).addEventListener("change", async (e) => {
      const arq = e.target.files[0]; e.target.value = ""; if (!arq) return;
      status("Ouvindo o seu áudio...");
      try { const f = new FormData(); f.append("audio", arq, arq.name || "audio.webm"); const d = await chamarRoteiro(f); if (!d.texto) throw new Error("Não entendi o áudio."); central.material.audios.push({ nome: arq.name || "Áudio", texto: d.texto }); status(""); redesenhar(); }
      catch (er) { status(er.message, true); }
    });
    $('[data-mat="img"]', area).addEventListener("change", async (e) => {
      const lista = [...e.target.files].filter((a) => /^image\//.test(a.type)).slice(0, 4 - central.material.imagens.length); e.target.value = "";
      try { central.material.imagens = [...central.material.imagens, ...(await Promise.all(lista.map(reduzirImagem)))].slice(0, 4); redesenhar(); }
      catch (er) { status("Não consegui abrir essa imagem. Tente JPG ou PNG.", true); }
    });
  }
  function camposForm(caixa) {
    $$("[data-f]", caixa).forEach((el) => el.addEventListener("input", () => { central.form[el.dataset.f] = el.value; }));
  }

  async function ritmoDeFala() {
    if (central.ritmo === null) {
      try { const { data } = await banco.from("estilo_ugc").select("ritmo_fala").eq("id", 1).maybeSingle(); central.ritmo = Number(data && data.ritmo_fala) || 2.75; }
      catch (e) { central.ritmo = 2.75; }
    }
    return central.ritmo;
  }
  function desenharListaRoteiros() {
    const total = dados.roteiros.length;
    const outras = dados.roteiros.filter((r) => r.de_quem === "outra").length;
    const caixa = $("#rot-lista");
    if (!caixa) return;
    if (faltando.roteiros) { caixa.innerHTML = `<p class="vazio">${esc(faltando.roteiros)}</p>`; return; }
    const lista = roteirosFiltrados();
    if (!lista.length) { caixa.innerHTML = `<p class="vazio">${estadoRot.busca ? "Nada encontrado com essa busca." : estadoRot.filtro === "meus" ? "Você ainda não salvou nenhum roteiro. Crie um na Central de Referências." : "Nenhuma referência ainda. Importe um vídeo na Central de Referências."}</p>`; return; }
    caixa.innerHTML = lista.map((r) => {
      const capa = capaDoLink(r.link);
      return `<article class="rot-card" data-id="${r.id}" tabindex="0">
        <div class="rot-capa rot-${esc(r.origem)}">${capa ? `<img src="${capa}" alt="" loading="lazy">` : `<span>${esc(nomeOrigem(r.origem))}</span>`}</div>
        <div class="rot-info">
          <div class="rot-topo">
            <span class="pilula ${r.de_quem === "meu" ? "p-cliente" : "p-st0"}">${r.de_quem === "meu" ? "meu" : "de outra"}</span>
            ${r.perfil ? `<b>@${esc(String(r.perfil).replace(/^@/, ""))}</b>` : ""}
            ${exemploTag(r)}
            ${embedDoLink(r.link) ? `<button type="button" class="btn btn-mini" data-tocar>▶ tocar aqui</button>` : ""}
            <span class="rot-meta">${esc(nomeOrigem(r.origem))}${r.data_post ? " · " + fmtData(r.data_post) : ""}</span>
            ${r.link ? `<a class="link-mini rot-ver" href="${esc(r.link)}" target="_blank" rel="noopener">ver vídeo ↗</a>` : ""}
          </div>
          <h3 class="rot-titulo">${esc(r.titulo || "Sem título")}</h3>
          ${r.transcricao ? `<p class="rot-trecho">${esc(String(r.transcricao).slice(0, 260))}${String(r.transcricao).length > 260 ? "..." : ""}</p>` : `<p class="rot-trecho rot-falta">Ainda sem transcrição. Clique para colar o texto do vídeo.</p>`}
          ${r.gancho ? `<p class="rot-gancho"><b>${esc((r.gancho_tipo || "gancho").toUpperCase())}</b>${esc(r.gancho)}</p>` : ""}
          ${r.notas ? `<p class="rot-nota">✎ ${esc(r.notas)}</p>` : ""}
        </div>
      </article>`;
    }).join("");
    $$(".rot-card", caixa).forEach((card) => {
      const abrir = (tocar) => { const r = dados.roteiros.find((x) => String(x.id) === card.dataset.id); if (!r) return; if (r.de_quem === "outra" && !tocar) abrirNaCentral(r, 2); else formRoteiro(r, null, tocar); };
      card.addEventListener("click", (e) => { if (e.target.closest("a")) return; abrir(Boolean(e.target.closest("[data-tocar]"))); });
      card.addEventListener("keydown", (e) => { if (e.key === "Enter") abrir(false); });
    });
  }

  function blocoEstrutura(r) {
    const passos = linhas(r.desenvolvimento);
    const exprs = listaVirgula(r.expressoes);
    const tags = listaVirgula(r.etiquetas);
    if (!r.gancho && !passos.length && !r.cta && !exprs.length && !r.por_que) {
      return `<p class="rot-vazio-estrutura">Cole a transcrição embaixo e clique em <b>Montar estrutura</b>, ou preencha os campos da estrutura à mão.</p>`;
    }
    return `
      ${tags.length ? `<div class="rot-linha"><span class="rot-rotulo">A estrutura</span>${tags.map((t) => `<span class="rot-tag">${esc(t)}</span>`).join("")}</div>` : ""}
      ${r.gancho ? `<div class="rot-parte"><span class="rot-rotulo">Gancho${r.gancho_tipo ? " · " + esc(r.gancho_tipo) : ""}</span><p class="rot-destaque">${esc(r.gancho)}</p></div>` : ""}
      ${r.cta ? `<div class="rot-parte"><span class="rot-rotulo">CTA</span><p class="rot-caixa">${esc(r.cta)}</p></div>` : ""}
      ${passos.length ? `<details class="rot-mais"><summary>Desenvolvimento</summary><ol>${passos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol></details>` : ""}
      ${exprs.length ? `<details class="rot-mais"><summary>Expressões que usa</summary><div>${exprs.map((t) => `<span class="rot-tag">${esc(t)}</span>`).join("")}</div></details>` : ""}
      ${r.por_que ? `<details class="rot-mais"><summary>Por que prende</summary><p class="rot-caixa rot-porque">${esc(r.por_que)}</p></details>` : ""}`;
  }

  // opções dos quadros "Se inspire" e "Copiar roteiro"
  function opcoesBoard(p) {
    return `<div class="rot-insp-opcoes">
      <label>Nicho<select data-op="nicho"><option value="">A IA escolhe</option>${["Beleza", "Autocuidado", "Casa", "Moda", "Maternidade", "Alimentação", "Life Fit", "Pet", "Eletrônicos"].map((n) => `<option>${n}</option>`).join("")}</select></label>
      <label>Onde vai postar<select data-op="plataforma">${["Reels", "TikTok", "Stories"].map((n) => `<option>${n}</option>`).join("")}</select></label>
      <label>Quantos roteiros<select data-op="quantidade"><option${p === "cop" ? " selected" : ""}>1</option><option${p === "ins" ? " selected" : ""}>2</option><option>3</option></select></label>
    </div>`;
  }
  // diminui a imagem antes de mandar para a IA
  const reduzirImagem = (arquivo) => new Promise((ok, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => { const img = new Image(); img.onload = () => {
      const esc2 = Math.min(1, 1024 / Math.max(img.width, img.height)); const c = document.createElement("canvas");
      c.width = Math.round(img.width * esc2); c.height = Math.round(img.height * esc2); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", 0.82)); };
      img.onerror = falhou; img.src = leitor.result; };
    leitor.onerror = falhou; leitor.readAsDataURL(arquivo);
  });
  async function chamarRoteiro(corpo) {
    const { data, error } = await banco.functions.invoke("gerar-roteiro", { body: corpo });
    let msg = data && data.error;
    if (error) { try { msg = (await error.context.json()).error; } catch (e) {} msg = msg || "Não consegui falar com a IA agora. Tente de novo."; }
    if (msg) throw new Error(msg);
    return data || {};
  }

  // ---------- cartões de roteiro criados pela IA (janela do roteiro e Central de Referências) ----------
  const cena = (p) => esc(p.fala || "") + (p.visual ? `<em>${esc(p.visual)}</em>` : "");
  const duracaoTexto = (d) => `${d.palavras} palavras, uns ${d.seu || d.media} s${d.seu ? " no seu ritmo" : " no ritmo médio"}${d.seu ? "" : ` (${d.rapida} s falando rápido)`}`;
  const textoRoteiro = (x) => [
    `TIPO DE CONTEÚDO UGC: ${x.tipo_ugc || "-"}\nTIPO DE FUNIL: ${x.funil || "-"}\nNICHO: ${x.nicho || "-"}${x.formato ? "\nFORMATO: " + x.formato : ""}${x.duracao ? "\nDURAÇÃO: " + duracaoTexto(x.duracao) : ""}`,
    `HOOK${x.gancho_tipo ? " (" + x.gancho_tipo + ")" : ""}:\n${x.hook.fala}${x.hook.visual ? "\n[" + x.hook.visual + "]" : ""}`,
    x.desenrolar.length ? "DESENROLAR:\n" + x.desenrolar.map((p, i) => `${i + 1}. ${p.bloco ? "(" + p.bloco + ") " : ""}${p.fala}${p.visual ? " [" + p.visual + "]" : ""}`).join("\n") : "",
    `CTA:\n${x.cta.fala}${x.cta.visual ? "\n[" + x.cta.visual + "]" : ""}`,
    x.legenda || x.hashtags ? `LEGENDA:\n${x.legenda || ""}${x.hashtags ? "\n" + x.hashtags : ""}` : "",
    x.outros_ganchos.length ? "OUTRAS IDEIAS DE GANCHO:\n" + x.outros_ganchos.map((g) => `- (${g.tipo}) ${g.texto}`).join("\n") : "",
    x.outros_tipos_ugc.length ? "OUTROS TIPOS DE UGC:\n" + x.outros_tipos_ugc.map((g) => `- ${g.tipo}: ${g.ideia}`).join("\n") : "",
  ].filter(Boolean).join("\n\n");
  // mostra os roteiros com Editar, Copiar, Salvar nos meus roteiros e Gerar de novo
  function mostrarCartoesRoteiro(res, lista, pesquisa, acoes) {
    res.innerHTML = (pesquisa ? `<details class="rot-insp-pesquisa"><summary>O que eu encontrei sobre os produtos</summary><pre>${esc(pesquisa)}</pre></details>` : "") + lista.map((x, i) => `
              <article class="rot-insp-card" data-i="${i}">
                <div class="rot-insp-topo"><span><small>Tipo de conteúdo UGC</small><b>${esc(x.tipo_ugc || "-")}</b></span><span><small>Tipo de funil</small><b>${esc(x.funil || "-")}</b></span><span><small>Nicho</small><b>${esc(x.nicho || "-")}</b></span></div>
                <h5>${esc(x.titulo)}</h5>
                ${x.formato ? `<p class="rot-insp-formato">${esc(x.formato)}${x.funil_por_que ? " · " + esc(x.funil_por_que) : ""}</p>` : ""}
                ${x.duracao ? `<p class="rot-insp-duracao">⏱ ${duracaoTexto(x.duracao)}</p>` : ""}
                <div class="rot-insp-ver">
                  <div class="rot-parte"><span class="rot-rotulo">Hook${x.gancho_tipo ? " · " + esc(x.gancho_tipo) : ""}</span><p class="rot-destaque">${cena(x.hook)}</p></div>
                  ${x.desenrolar.length ? `<div class="rot-parte"><span class="rot-rotulo">Desenrolar</span><ol>${x.desenrolar.map((p) => `<li>${p.bloco ? `<span class="rot-tag">${esc(p.bloco)}</span> ` : ""}${cena(p)}</li>`).join("")}</ol></div>` : ""}
                  <div class="rot-parte"><span class="rot-rotulo">CTA</span><p class="rot-caixa">${cena(x.cta)}</p></div>
                  ${x.legenda || x.hashtags ? `<div class="rot-parte"><span class="rot-rotulo">Legenda</span><p>${esc(x.legenda || "")}${x.hashtags ? `<br><span class="rot-insp-hash">${esc(x.hashtags)}</span>` : ""}</p></div>` : ""}
                  ${x.por_que_funciona ? `<p class="rot-insp-porque">${esc(x.por_que_funciona)}</p>` : ""}
                  ${x.outros_ganchos.length ? `<details class="rot-mais"><summary>Outras ideias de gancho</summary><ul>${x.outros_ganchos.map((g) => `<li><span class="rot-tag">${esc(g.tipo)}</span> ${esc(g.texto)}</li>`).join("")}</ul></details>` : ""}
                  ${x.outros_tipos_ugc.length ? `<details class="rot-mais"><summary>Outros tipos de UGC para essa ideia</summary><ul>${x.outros_tipos_ugc.map((g) => `<li><b>${esc(g.tipo)}:</b> ${esc(g.ideia)}</li>`).join("")}</ul></details>` : ""}
                </div>
                <textarea class="rot-insp-editar" hidden aria-label="Editar roteiro">${esc(textoRoteiro(x))}</textarea>
                <div class="rot-insp-acoes">
                  <button class="btn btn-mini" type="button" data-acao="editar">✎ Editar</button>
                  <button class="btn btn-mini" type="button" data-acao="copiar">Copiar</button>
                  <button class="btn btn-principal btn-mini" type="button" data-acao="salvar">Salvar nos meus roteiros</button>
                </div>
              </article>`).join("") + `
              ${checklistSkill()}
              <div class="rot-denovo">
                <input data-ajuste placeholder="Não gostou? Diga o que mudar (opcional). Ex.: mais engraçado, gancho de objeção, mais curto">
                <button class="btn" type="button" data-denovo>↻ Gerar de novo</button>
              </div>`;
    $$(".rot-insp-card", res).forEach((card) => {
      const x = lista[Number(card.dataset.i)];
      const area = $(".rot-insp-editar", card);
      $('[data-acao="editar"]', card).addEventListener("click", (e) => {
        const editando = area.hidden; area.hidden = !editando; $(".rot-insp-ver", card).hidden = editando;
        e.target.textContent = editando ? "✓ Pronto" : "✎ Editar"; if (editando) area.focus();
      });
      $('[data-acao="copiar"]', card).addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(area.value); avisar("Roteiro copiado"); } catch (e) { avisar("Não consegui copiar. Toque em Editar, selecione o texto e copie.", true); }
      });
      $('[data-acao="salvar"]', card).addEventListener("click", async (e) => {
        const b = e.target;
        const ok = await acoes.salvar(x, area.value);
        if (ok) { b.textContent = "✓ Salvo"; b.disabled = true; avisar("Roteiro salvo nos seus roteiros"); recarregar("roteiros"); }
      });
    });
    $("[data-denovo]", res).addEventListener("click", () => acoes.denovo($("[data-ajuste]", res).value.trim()));
  }

  function formRoteiro(r, inicial, tocar, autoTranscrever) {
    const novo = !r;
    let videoNovo = null;
    r = r || Object.assign({ de_quem: "outra", origem: "instagram" }, inicial || {});
    const embed = embedDoLink(r.link);
    abrirJanela({
      sobretitulo: novo ? "Novo roteiro" : "Editar roteiro",
      titulo: "Roteiro",
      extraLarga: true,
      corpo: `
        <div class="rot-abas" role="tablist">
          <button type="button" class="rot-aba ativa" data-aba="info" role="tab">Informações do vídeo</button>
          <button type="button" class="rot-aba" data-aba="video" role="tab">Vídeo transcrito</button>
          <button type="button" class="rot-aba" data-aba="skill" role="tab">Criar roteiro com a Skill</button>
        </div>
        <input type="hidden" name="de_quem" value="${esc(r.de_quem || "outra")}">
        <input type="hidden" name="perfil" value="${esc(String(r.perfil || "").replace(/^@/, ""))}">
        <input type="hidden" name="data_post" value="${esc(r.data_post || "")}">

        <section class="rot-painel" data-painel="info">
          ${campo({ nome: "titulo", rotulo: "Título (do que é esse roteiro)", valor: r.titulo })}
          <div class="linha-campos">
            ${campo({ nome: "origem", rotulo: "Origem", tipo: "select", valor: r.origem, opcoes: ORIGENS })}
            ${campo({ nome: "etiquetas", rotulo: "Etiquetas (separe por vírgula)", valor: r.etiquetas, dica: "Ex.: tutorial, beleza, unboxing" })}
          </div>
          ${campo({ nome: "link", rotulo: "Link do vídeo", valor: r.link })}
          <span class="rot-rotulo">Estrutura</span>
          <div class="rot-estrutura" id="rot-estrutura">${blocoEstrutura(r)}</div>
          <details class="rot-editar">
            <summary>Editar a estrutura (gancho, passos, CTA...)</summary>
            <div class="linha-campos">
              ${campo({ nome: "gancho", rotulo: "Gancho", valor: r.gancho })}
              ${campo({ nome: "gancho_tipo", rotulo: "Tipo de gancho", valor: r.gancho_tipo, lista: TIPOS_GANCHO })}
            </div>
            ${campo({ nome: "desenvolvimento", rotulo: "Desenvolvimento (um passo por linha)", tipo: "textarea", valor: r.desenvolvimento })}
            ${campo({ nome: "cta", rotulo: "CTA (a chamada do final)", valor: r.cta })}
            ${campo({ nome: "expressoes", rotulo: "Expressões que a pessoa usa (separe por vírgula)", valor: r.expressoes })}
            ${campo({ nome: "por_que", rotulo: "Por que prende", tipo: "textarea", valor: r.por_que })}
          </details>
          ${campo({ nome: "notas", rotulo: "Suas notas (o que te chamou atenção)", tipo: "textarea", valor: r.notas })}
          ${r.exemplo ? marcaCheck("exemplo", "É linha de exemplo", true) : ""}
        </section>

        <section class="rot-painel" data-painel="video" hidden>
          <div class="rot-janela">
            <div class="campo">
              <div class="rot-rotulo-linha"><label for="f-transcricao">Roteiro transcrito</label>
                <span class="rot-botoes">
                  <button class="btn btn-mini btn-principal" type="button" id="rot-transcrever"><svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>Transcrever e preencher</button>
                  <label class="btn btn-mini" for="rot-arquivo" title="Use se o link não puder ser baixado">Enviar o arquivo do vídeo</label>
                  <input type="file" id="rot-arquivo" accept="video/*,audio/*" hidden>
                </span></div>
              <p class="rot-status" id="rot-status" role="status" hidden></p>
              <textarea id="f-transcricao" name="transcricao" class="rot-texto" placeholder="Cole aqui o texto falado no vídeo.">${esc(r.transcricao)}</textarea>
              <small class="rot-dica">Eu baixo o vídeo pelo link, transcrevo e preencho a estrutura sozinha. Se a rede não deixar baixar, use <b>Enviar o arquivo do vídeo</b>. Também dá para colar um texto e clicar em <button class="btn-link" type="button" id="rot-montar">separar gancho, passos e CTA</button>.</small>
            </div>
            <div class="rot-dir">
              <span class="rot-rotulo">O vídeo</span>
              <div class="rot-player" id="rot-player">${embed ? `<iframe src="${embed}" title="Vídeo do roteiro" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen loading="lazy"></iframe>` : `<p>Cole o link do vídeo na aba Informações para ele aparecer aqui.${r.link ? "<br><br>Esse link não pode tocar aqui dentro (links curtos do TikTok, por exemplo). Use o link completo do vídeo, ou abra pelo botão abaixo." : ""}</p>`}</div>
              ${r.link ? `<a class="link-mini" href="${esc(r.link)}" target="_blank" rel="noopener">abrir no ${esc(nomeOrigem(r.origem))} ↗</a>` : ""}
            </div>
          </div>
        </section>

        <section class="rot-painel rot-board" data-painel="skill" hidden>
          <h4>Criar roteiro com a Skill UGC</h4>
          <p>A Skill usa o que funcionou neste vídeo (tipo de gancho, estrutura, ritmo e prova) e escreve um roteiro seu do zero, sem copiar as falas. Abre em Meus roteiros, onde você conta a ideia, o produto ou cola o briefing. O roteiro fica ligado a esta referência.</p>
          <button class="btn btn-principal" type="button" data-skill-ref><svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>Abrir a Skill com esta referência</button>
        </section>
        <!-- "Se inspire" e "Copiar roteiro" antigos (gerar-roteiro) ficaram escondidos: a Skill UGC é o motor único -->
        <section class="rot-painel rot-board" data-painel="inspirar" hidden>
          <h4>Se inspire nesse roteiro</h4>
          <p>Conte a sua ideia para o vídeo (escrevendo, em áudio ou com imagens). Eu crio um roteiro novo seu, usando o que funcionou nesse vídeo.</p>
          <label class="rot-campo-board">Minha ideia para o vídeo<textarea id="ins-ideia" rows="4" placeholder="Ex.: quero mostrar minha rotina da manhã com o sérum que comprei, falar que eu tinha manchas e que agora uso todo dia..."></textarea></label>
          <div class="rot-midias">
            <button type="button" class="btn btn-mini" data-gravar><svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>Gravar áudio</button>
            <label class="btn btn-mini rot-arquivo-btn">Enviar áudio<input type="file" accept="audio/*,.ogg,.opus,.m4a,.mp3,.wav" data-audio hidden></label>
            <label class="btn btn-mini rot-arquivo-btn">Anexar imagens<input type="file" accept="image/*" multiple data-imagens hidden></label>
          </div>
          <div class="rot-imagens" data-lista-imagens></div>
          <label class="rot-campo-board">Produtos que vou usar (opcional, eu pesquiso na internet)<input id="ins-produtos" placeholder="Um por linha ou separados por ponto e vírgula. Pode colar o link."></label>
          ${opcoesBoard("ins")}
          <button class="btn btn-principal" type="button" data-gerar><svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>Gerar roteiro</button>
          <p class="rot-status" data-status role="status" hidden></p>
          <div data-resultado></div>
        </section>

        <section class="rot-painel rot-board" data-painel="copiar" hidden>
          <h4>Copiar roteiro</h4>
          <p>Coloque os seus produtos. Eu mantenho a mesma ideia, a mesma ordem e o mesmo jeito do vídeo transcrito, trocando só o produto e trazendo tudo para a sua realidade.</p>
          <label class="rot-campo-board">Seus produtos<textarea id="cop-produtos" rows="3" placeholder="Ex.: Sérum vitamina C Principia; Protetor Bioré Aqua Rich. Um por linha. Pode colar o link do produto."></textarea></label>
          <label class="rot-campo-board">Sua realidade com eles (opcional)<textarea id="cop-real" rows="2" placeholder="Ex.: uso há 3 semanas, minha pele é oleosa, comprei na farmácia, meu marido também usa..."></textarea></label>
          ${opcoesBoard("cop")}
          <button class="btn btn-principal" type="button" data-gerar>Copiar com os meus produtos</button>
          <p class="rot-status" data-status role="status" hidden></p>
          <div data-resultado></div>
        </section>`,
      botoes: [
        ...(novo ? [] : [{ texto: ICONE.apagar + "Apagar", classe: "btn-perigo", acao: async () => {
          if (await confirmar(`Apagar o roteiro "${r.titulo || "sem título"}"?`) && await apagar("roteiros", r.id)) { avisar("Roteiro apagado"); await recarregar("roteiros"); }
        } }]),
        { texto: "Cancelar" },
        { texto: "✓ Salvar", classe: "btn-principal", acao: async () => {
          const f = lerFormulario();
          if (!f.titulo && !f.link && !f.transcricao) { avisar("Preencha pelo menos o título, o link ou a transcrição.", true); return false; }
          const linha = { titulo: f.titulo || (f.gancho || "").slice(0, 90) || "Roteiro sem título", de_quem: f.de_quem, perfil: nulo(f.perfil.replace(/^@/, "")), data_post: nulo(f.data_post),
            origem: f.origem, link: nulo(f.link), etiquetas: nulo(f.etiquetas), gancho: nulo(f.gancho), gancho_tipo: nulo(f.gancho_tipo), desenvolvimento: nulo(f.desenvolvimento),
            cta: nulo(f.cta), expressoes: nulo(f.expressoes), por_que: nulo(f.por_que), transcricao: nulo(f.transcricao), notas: nulo(f.notas) };
          if ("exemplo" in f) linha.exemplo = f.exemplo;
          if (videoNovo && videoNovo.path) { linha.video_path = videoNovo.path; linha.video_tamanho = videoNovo.tamanho; }
          if (!(await gravar("roteiros", linha, novo ? null : r.id))) return false;
          if (videoNovo && r && r.video_path && r.video_path !== videoNovo.path && window.painelVideos) window.painelVideos.apagar(r.video_path);
          avisar(novo ? "Roteiro salvo" : "Roteiro atualizado");
          await recarregar("roteiros");
        } }
      ],
      aoAbrir: (corpo) => {
        const atualizarEstrutura = () => {
          const f = lerFormulario();
          $("#rot-estrutura", corpo).innerHTML = blocoEstrutura(f);
        };
        $$('[name="gancho"],[name="gancho_tipo"],[name="desenvolvimento"],[name="cta"],[name="expressoes"],[name="por_que"],[name="etiquetas"]', corpo)
          .forEach((el) => el.addEventListener("input", atualizarEstrutura));
        // Transcrição automática (Edge Function "transcrever" no Supabase, com o Groq)
        const status = $("#rot-status", corpo);
        const mostrarStatus = (t, erro) => { status.textContent = t; status.hidden = !t; status.classList.toggle("erro", Boolean(erro)); };
        const preencher = (res) => {
          const pos = (nome, valor, sobrescrever) => { const el = $(`[name="${nome}"]`, corpo); if (el && valor && (sobrescrever || !el.value.trim())) el.value = valor; };
          pos("transcricao", res.transcricao, true);
          pos("perfil", res.perfil, false);
          pos("data_post", res.data_post, false);
          if (res.origem && res.origem !== "outro") pos("origem", res.origem, true);
          const c = res.campos;
          if (c) {
            pos("titulo", c.titulo, false);
            ["gancho", "gancho_tipo", "desenvolvimento", "cta", "expressoes", "por_que"].forEach((k) => pos(k, c[k], true));
            pos("etiquetas", c.etiquetas, false);
          } else {
            const m = montarEstrutura(res.transcricao);
            if (m) { ["gancho", "gancho_tipo", "desenvolvimento", "cta"].forEach((k) => pos(k, m[k], true)); pos("titulo", m.titulo, false); }
          }
          atualizarEstrutura();
        };
        async function transcrever(arquivo) {
          if (arquivo && window.painelVideos && window.painelVideos.ehVideo(arquivo)) {
            // guarda o vídeo no painel; entra na linha quando ela salvar (videoNovo)
            const pv = window.painelVideos;
            mostrarStatus("Guardando o vídeo no painel...");
            try {
              const prep = await pv.preparar(arquivo, (p) => mostrarStatus("Preparando o vídeo para guardar... " + p + "% (deixe a tela aberta)"));
              videoNovo = await pv.subir(prep, arquivo.name, "transcricoes");
              if (prep !== arquivo) arquivo = new File([prep], (arquivo.name || "video").replace(/\.[^.]+$/, "") + (/webm/.test(prep.type) ? ".webm" : ".mp4"), { type: prep.type });
            } catch (e) { mostrarStatus("O vídeo não ficou guardado (" + e.message + "). Vou só transcrever: não apague do celular.", true); }
          }
          const link = $('[name="link"]', corpo).value.trim();
          if (!arquivo && !/^https?:\/\//i.test(link)) { mostrarStatus("Cole o link do vídeo no campo \"Link do vídeo\" ou envie o arquivo.", true); return; }
          const temTexto = $("#f-transcricao", corpo).value.trim();
          if (temTexto && !(await painelDialogo.confirmar("Já tem uma transcrição. Trocar pela nova?", { ok: "Trocar" }))) return;
          const botoes = $$("#rot-transcrever, label[for=rot-arquivo]", corpo);
          botoes.forEach((b) => b.classList.add("carregando"));
          $("#rot-transcrever", corpo).disabled = true;
          mostrarStatus(arquivo ? "Enviando o vídeo e transcrevendo... (pode levar até 1 minuto)" : "Baixando o vídeo e transcrevendo... (pode levar até 1 minuto)");
          try {
            let corpoPedido;
            if (arquivo) {
              if (arquivo.size > 25 * 1024 * 1024) throw new Error("O arquivo é grande demais para transcrever (máximo 25 MB). Use um vídeo mais curto." + (videoNovo ? " O vídeo ficou guardado: clique em Salvar." : ""));
              corpoPedido = new FormData(); corpoPedido.append("arquivo", arquivo); corpoPedido.append("link", link);
            } else corpoPedido = { link };
            const data = await chamarTranscrever(corpoPedido);
            if (!data.transcricao) throw new Error("Não veio nenhuma transcrição.");
            preencher(data);
            $("details.rot-editar", corpo).open = true;
            mostrarStatus(data.campos ? "Pronto! Transcrevi e preenchi os campos. Confira e clique em Salvar." : "Transcrevi! Separei gancho, passos e CTA do meu jeito. Confira e clique em Salvar.");
          } catch (e) {
            mostrarStatus(e.message, true);
          } finally {
            botoes.forEach((b) => b.classList.remove("carregando"));
            $("#rot-transcrever", corpo).disabled = false;
          }
        }
        $("#rot-transcrever", corpo).addEventListener("click", () => transcrever(null));
        $("#rot-arquivo", corpo).addEventListener("change", (e) => { const f = e.target.files[0]; if (f) transcrever(f); e.target.value = ""; });
        if (autoTranscrever) setTimeout(() => transcrever(null), 50);
        $("#rot-montar", corpo).addEventListener("click", async () => {
          const texto = $("#f-transcricao", corpo).value;
          const m = montarEstrutura(texto);
          if (!m) { avisar("Cole o texto do vídeo no campo de transcrição primeiro.", true); return; }
          const temAlgo = ["gancho", "desenvolvimento", "cta"].some((k) => $(`[name="${k}"]`, corpo).value.trim());
          if (temAlgo && !(await painelDialogo.confirmar("Trocar o gancho, os passos e o CTA que já estão preenchidos?", { ok: "Trocar" }))) return;
          ["gancho", "gancho_tipo", "desenvolvimento", "cta"].forEach((k) => { $(`[name="${k}"]`, corpo).value = m[k]; });
          if (!$('[name="titulo"]', corpo).value.trim()) $('[name="titulo"]', corpo).value = m.titulo;
          atualizarEstrutura();
          $("details.rot-editar", corpo).open = true;
          avisar("Estrutura montada. Confira e ajuste se precisar.");
        });
        // abas da janela (uma ao lado da outra, como menu)
        $$(".rot-aba", corpo).forEach((aba) => aba.addEventListener("click", () => {
          $$(".rot-aba", corpo).forEach((x) => x.classList.toggle("ativa", x === aba));
          $$(".rot-painel", corpo).forEach((p) => { p.hidden = p.dataset.painel !== aba.dataset.aba; });
        }));
        if (tocar) $('.rot-aba[data-aba="video"]', corpo).click();
        const skRef = $("[data-skill-ref]", corpo);
        if (skRef) skRef.addEventListener("click", () => {
          if (novo || !r.id) { avisar("Salve a referência primeiro, depois crie o roteiro com a Skill.", true); return; }
          janela.close(); r.fonte = "roteiros";
          if (window.painelReferencias) window.painelReferencias.criar(r);
        });

        // quadros "Se inspire nesse roteiro" e "Copiar roteiro" (Edge Function gerar-roteiro)
        function ligarBoard(painel, modo) {
          const st = $("[data-status]", painel);
          const status = (t, erro) => { st.textContent = t; st.hidden = !t; st.classList.toggle("erro", Boolean(erro)); };
          const anteriores = [];
          let imagens = [];
          const op = (k) => $(`[data-op="${k}"]`, painel).value;
          // áudio e imagens (só no "Se inspire")
          const ideia = $("#ins-ideia", painel);
          const mostrarImagens = () => {
            const lista = $("[data-lista-imagens]", painel); if (!lista) return;
            lista.innerHTML = imagens.map((src, i) => `<span><img src="${src}" alt="Imagem ${i + 1}"><button type="button" data-tirar="${i}" aria-label="Tirar imagem">×</button></span>`).join("");
            $$("[data-tirar]", lista).forEach((b) => b.addEventListener("click", () => { imagens.splice(Number(b.dataset.tirar), 1); mostrarImagens(); }));
          };
          async function usarAudio(arquivo) {
            status("Ouvindo o seu áudio...");
            try { const corpoAudio = new FormData(); corpoAudio.append("audio", arquivo, arquivo.name || "ideia.webm");
              const d = await chamarRoteiro(corpoAudio); if (d.texto) ideia.value = (ideia.value.trim() ? ideia.value.trim() + "\n\n" : "") + d.texto; status("Pronto! Coloquei o que você falou no campo da ideia."); }
            catch (e) { status(e.message, true); }
          }
          if (ideia) {
            let gravador = null;
            const btnGravar = $("[data-gravar]", painel);
            btnGravar.addEventListener("click", async () => {
              if (gravador) { gravador.stop(); return; }
              try {
                const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
                const rec = new MediaRecorder(fluxo); const partes = [];
                rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
                rec.onstop = () => { fluxo.getTracks().forEach((t) => t.stop()); gravador = null; btnGravar.innerHTML = '<svg class="traco" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>Gravar áudio'; btnGravar.classList.remove("gravando");
                  const tipo = rec.mimeType || "audio/webm"; const ext = /mp4|m4a|aac/.test(tipo) ? "m4a" : /ogg/.test(tipo) ? "ogg" : "webm";
                  const blob = new Blob(partes, { type: tipo }); if (blob.size) usarAudio(new File([blob], "ideia." + ext, { type: tipo })); };
                gravador = rec; rec.start(); btnGravar.textContent = "● Parar e usar o áudio"; btnGravar.classList.add("gravando");
              } catch (e) { status("Não consegui usar o microfone. Libere o microfone no navegador ou envie um arquivo de áudio.", true); }
            });
            $("[data-audio]", painel).addEventListener("change", (e) => { const a = e.target.files[0]; e.target.value = ""; if (a) usarAudio(a); });
            $("[data-imagens]", painel).addEventListener("change", async (e) => {
              const lista = [...e.target.files].filter((a) => /^image\//.test(a.type)).slice(0, 4 - imagens.length); e.target.value = "";
              try { imagens = [...imagens, ...(await Promise.all(lista.map(reduzirImagem)))].slice(0, 4); mostrarImagens(); } catch (er) { status("Não consegui abrir essa imagem. Tente JPG ou PNG.", true); }
            });
          }
          function mostrar(lista, pesquisa) {
            mostrarCartoesRoteiro($("[data-resultado]", painel), lista, pesquisa, {
              salvar: async (x, texto) => {
                const ref = lerFormulario();
                return gravar("roteiros", { titulo: x.titulo, de_quem: "meu", origem: /tiktok/i.test(op("plataforma")) ? "tiktok" : "instagram",
                  etiquetas: [x.tipo_ugc, x.funil, x.nicho].filter(Boolean).join(", "), gancho: x.hook.fala, gancho_tipo: nulo(x.gancho_tipo),
                  desenvolvimento: x.desenrolar.map((p) => p.fala).join("\n"), cta: x.cta.fala, por_que: nulo(x.por_que_funciona), transcricao: texto,
                  notas: (modo === "copiar" ? "Copiado de: " : "Inspirado em: ") + (ref.titulo || ref.gancho || "roteiro de referência") + (ref.link ? " (" + ref.link + ")" : "") });
              },
              denovo: (ajuste) => gerar(ajuste),
            });
          }
          async function gerar(ajuste) {
            const f = lerFormulario();
            const referencia = { titulo: f.titulo, gancho: f.gancho, gancho_tipo: f.gancho_tipo, desenvolvimento: f.desenvolvimento, cta: f.cta, por_que: f.por_que, transcricao: String(f.transcricao || "").slice(0, 3500) };
            let corpoPedido;
            if (modo === "copiar") {
              const produtos = $("#cop-produtos", painel).value.trim();
              if (!produtos) { status("Coloque os seus produtos.", true); return; }
              if (!referencia.transcricao && !referencia.gancho) { status("Esse vídeo ainda não tem transcrição. Transcreva na aba Vídeo transcrito primeiro.", true); return; }
              corpoPedido = { modo: "copiar", produtos, realidade: $("#cop-real", painel).value.trim(), referencia };
            } else {
              const ideiaTxt = ideia.value.trim(), produtos = $("#ins-produtos", painel).value.trim();
              if (!ideiaTxt && !produtos && !imagens.length) { status("Conte a sua ideia (escrevendo ou em áudio), anexe uma imagem ou diga o produto.", true); return; }
              corpoPedido = { modo: "ugc", ideia: ideiaTxt, produtos, produto: produtos, imagens, referencia };
            }
            Object.assign(corpoPedido, { nicho: op("nicho"), plataforma: op("plataforma"), quantidade: Number(op("quantidade")), anteriores: anteriores.slice(-6), ajuste: ajuste || "" });
            const botao = $("[data-gerar]", painel); botao.disabled = true; botao.classList.add("carregando");
            status(corpoPedido.produtos ? "Pesquisando os produtos e escrevendo... (até 1 minuto)" : "Escrevendo o roteiro... (uns 30 segundos)");
            try {
              const d = await chamarRoteiro(corpoPedido);
              if (!d.roteiros || !d.roteiros.length) throw new Error("A IA não devolveu o roteiro. Tente de novo.");
              d.roteiros.forEach((x) => anteriores.push(x.hook.fala));
              mostrar(d.roteiros, d.pesquisa);
              status("Pronto! Se não gostar, peça de novo lá embaixo, ou edite antes de salvar.");
            } catch (e) { status(e.message, true); }
            botao.disabled = false; botao.classList.remove("carregando");
          }
          $("[data-gerar]", painel).addEventListener("click", () => gerar(""));
        }
        ligarBoard($('[data-painel="inspirar"]', corpo), "ugc");
        ligarBoard($('[data-painel="copiar"]', corpo), "copiar");
        // ao colar outro link, troca o vídeo, a origem e o perfil
        $('[name="link"]', corpo).addEventListener("change", (e) => {
          const link = e.target.value.trim();
          const emb = embedDoLink(link);
          $("#rot-player", corpo).innerHTML = emb ? `<iframe src="${emb}" title="Vídeo do roteiro" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen></iframe>` : "<p>Esse link não pode tocar aqui dentro. Use o link completo do vídeo.</p>";
          if (link) $('[name="origem"]', corpo).value = origemDoLink(link);
          const perfil = perfilDoLink(link);
          if (perfil && !$('[name="perfil"]', corpo).value.trim()) $('[name="perfil"]', corpo).value = perfil;
        });
      }
    });
  }

  // =========================================================
  // 5. CHECKLIST PORTFÓLIO (conteúdo do js/biblioteca.js, sem mudar nada)
  // =========================================================
  let subAba = "checklist";
  const marcadoMapa = () => Object.fromEntries(dados.marcados.map((m) => [m.chave, m.marcado !== false]));
  const revisaoMarcada = {};

  function desenharChecklist() {
    const sec = $("#aba-checklist");
    if (!BIB) { sec.innerHTML = `<p class="faixa faixa-aviso">Não encontrei o arquivo js/biblioteca.js. Confira se ele está na pasta js do projeto.</p>`; return; }
    const SUB = [["checklist", "Checklist do portfólio"], ["referencias", "Referências de vídeo"], ["roteiros", "Roteiros"], ["nichos", "Ideias por nicho"], ["revisar", "Revisar meu roteiro"]];
    sec.innerHTML = `<div class="subabas" role="tablist">${SUB.map(([id, t]) => `<button type="button" role="tab" class="subaba${subAba === id ? " ativa" : ""}" aria-selected="${subAba === id}" data-sub="${id}">${t}</button>`).join("")}</div><div id="sub-conteudo"></div>`;
    $$("[data-sub]", sec).forEach((b) => b.addEventListener("click", () => { subAba = b.dataset.sub; desenharChecklist(); }));
    const alvo = $("#sub-conteudo");
    ({ checklist: subChecklist, referencias: subReferencias, roteiros: subRoteiros, nichos: subNichos, revisar: subRevisar })[subAba](alvo);
  }

  function subChecklist(alvo) {
    const secoes = BIB.CHECKLIST || [];
    const mapa = marcadoMapa();
    const conta = (s) => s.itens.filter((_, i) => mapa[`checklist:${s.id}:${i}`]).length;
    const total = secoes.reduce((t, s) => t + s.itens.length, 0);
    const feitos = secoes.reduce((t, s) => t + conta(s), 0);
    const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
    alvo.innerHTML = `
      ${faltando.marcados ? `<p class="faixa faixa-aviso">${esc(faltando.marcados)} Enquanto isso, o que você marcar não fica salvo.</p>` : ""}
      <div class="geral"><div class="progresso" aria-hidden="true"><i style="width:${pct(feitos, total)}%"></i></div><strong>${feitos} de ${total} prontos (${pct(feitos, total)}%)</strong></div>
      ${secoes.map((s) => `
        <details class="secao" data-secao="${esc(s.id)}">
          <summary><span class="emo" aria-hidden="true">${s.emoji}</span><b>${esc(s.nome)}</b>
            <span class="conta"><span data-conta>${conta(s)} de ${s.itens.length}</span><span class="progresso"><i style="width:${pct(conta(s), s.itens.length)}%"></i></span></span>
            <small>${esc(s.resumo)}</small></summary>
          <div class="secao-corpo">
            <p class="porque"><b>Por que importa</b>${esc(s.porque)}</p>
            ${s.itens.map((it, i) => `<label class="item-check"><input type="checkbox" data-chave="checklist:${esc(s.id)}:${i}"${mapa[`checklist:${s.id}:${i}`] ? " checked" : ""}><span><b>${esc(it.t)}</b><small>${esc(it.d)}</small></span></label>`).join("")}
          </div>
        </details>`).join("")}`;
    $$("input[data-chave]", alvo).forEach((cx) => cx.addEventListener("change", async () => {
      const chave = cx.dataset.chave;
      try {
        const { error } = await banco.from("marcados").upsert({ chave, marcado: cx.checked, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
        if (error) throw error;
        const linha = dados.marcados.find((m) => m.chave === chave);
        if (linha) linha.marcado = cx.checked; else dados.marcados.push({ chave, marcado: cx.checked });
        // atualiza as barrinhas sem fechar as seções abertas
        const abertas = $$("details.secao[open]", alvo).map((d) => d.dataset.secao);
        subChecklist(alvo);
        abertas.forEach((id) => { const d = $(`details.secao[data-secao="${id}"]`, alvo); if (d) d.open = true; });
      } catch (err) {
        cx.checked = !cx.checked;
        avisar(traduzErro(err, "marcados"), true);
      }
    }));
  }

  function subReferencias(alvo) {
    const refs = BIB.REFERENCIAS || [];
    // capa = miniatura do próprio vídeo no YouTube (tenta a vertical, depois as outras)
    const capas = (id) => ["oardefault", "maxresdefault", "sddefault", "hqdefault"].map((t) => `https://i.ytimg.com/vi/${id}/${t}.jpg`);
    alvo.innerHTML = `<div class="refs">${refs.map((r, i) => {
      const id = idYoutube(r.youtube);
      const [primeira, ...resto] = id ? capas(id) : [];
      return `
      <button type="button" class="ref" data-ref="${i}">
        <div class="ref-capa cor-${esc(r.cor)}">${id ? `<img class="ref-img" src="${primeira}" data-resto='${JSON.stringify(resto)}' alt="Capa do vídeo ${esc(r.titulo)}" loading="lazy">` : ""}
          <span class="ref-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span><span class="dur">${esc(r.duracao)}</span></div>
        <div class="ref-info"><b>${esc(r.titulo)}</b><small>${esc(r.estilo)} · ${esc(r.marca)}</small></div>
      </button>`;
    }).join("")}</div>`;
    // se a capa não existir (ou vier o quadradinho cinza de 120px do YouTube), tenta a próxima
    $$(".ref-img", alvo).forEach((img) => {
      const proxima = () => { const resto = JSON.parse(img.dataset.resto || "[]"); if (!resto.length) { img.remove(); return; } img.src = resto.shift(); img.dataset.resto = JSON.stringify(resto); };
      img.addEventListener("error", proxima);
      img.addEventListener("load", () => { if (img.naturalWidth <= 120) proxima(); });
    });
    $$("[data-ref]", alvo).forEach((b) => b.addEventListener("click", () => {
      const r = refs[Number(b.dataset.ref)];
      abrirJanela({
        titulo: r.titulo,
        larga: true,
        corpo: `
          ${idYoutube(r.youtube) ? `<div class="ref-video"><iframe src="https://www.youtube-nocookie.com/embed/${idYoutube(r.youtube)}?rel=0&modestbranding=1&playsinline=1" title="Vídeo: ${esc(r.titulo)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` : ""}
          <p style="margin:0 0 12px;color:var(--suave);font-size:12px">${esc(r.estilo)} · ${esc(r.duracao)} · ${esc(r.marca)}</p>
          <div class="ficha-campo"><b>Gancho</b><p>${esc(r.gancho)}</p></div>
          <div class="ficha-campo"><b>Por que funciona</b><p>${esc(r.porque)}</p></div>
          <div class="ficha-campo"><b>O diferencial</b><p>${esc(r.diferencial)}</p></div>
          <div class="ficha-campo"><b>Erro comum</b><p>${esc(r.erro)}</p></div>
          <div class="ficha-campo"><b>Roteiro</b><ul class="blocos-tempo">${(r.roteiro || []).map((p) => `<li><span class="tempo">${esc(p.t)}</span><span>${p.o}</span></li>`).join("")}</ul></div>`,
        botoes: [{ texto: "Fechar" }, { texto: "Abrir no YouTube", classe: "btn-principal", acao: () => { window.open(r.youtube, "_blank", "noopener"); return false; } }]
      });
    }));
  }

  function subRoteiros(alvo) {
    const tipos = BIB.TIPOS || [];
    alvo.innerHTML = tipos.map((t) => `
      <details class="secao">
        <summary><span class="emo" aria-hidden="true">${t.emoji}</span><b>${esc(t.nome)}</b><span class="conta">${esc(t.duracao)}</span><small>${esc(t.porque)}</small></summary>
        <div class="secao-corpo">
          <p class="porque"><b>Quando usar</b>${esc(t.porque)}</p>
          <ul class="blocos-tempo">${(t.beats || []).map((p) => `<li><span class="tempo">${esc(p.t)}</span><span>${p.o}</span></li>`).join("")}</ul>
          ${(t.erros || []).length ? `<p class="porque" style="margin-top:10px"><b>Erros comuns</b>${t.erros.map(esc).join("<br>")}</p>` : ""}
        </div>
      </details>`).join("");
  }

  function subNichos(alvo) {
    const nichos = BIB.NICHOS || [];
    const dicas = BIB.COMO_USAR || [];
    alvo.innerHTML = `
      ${dicas.length ? `<div class="bloco"><div class="bloco-titulo"><h2>Como usar os ganchos</h2></div><ul class="dicas">${dicas.map((d) => `<li>${esc(d)}</li>`).join("")}</ul></div>` : ""}
      <div class="ideias">${nichos.map((n) => `
        <div class="bloco" style="margin:0">
          <div class="bloco-titulo"><h2>${n.emoji} ${esc(n.nome)}</h2></div>
          ${(n.ideias || []).map((i) => `<div class="ideia"><b>${esc(i.t)}</b><small>"${esc(i.gancho)}"</small></div>`).join("")}
        </div>`).join("")}</div>`;
  }

  function subRevisar(alvo) {
    const blocos = BIB.REVISAO || [];
    let rascunho = "";
    try { rascunho = localStorage.getItem("mb_rascunho_roteiro") || ""; } catch (e) {}
    const total = blocos.reduce((t, b) => t + b.itens.length, 0);
    const feitos = Object.values(revisaoMarcada).filter(Boolean).length;
    alvo.innerHTML = `
      <div class="revisar">
        <div>
          <label for="roteiro-texto" style="display:block;font-size:12px;color:var(--suave);margin-bottom:6px">Cole seu roteiro aqui (fica guardado só neste navegador)</label>
          <textarea id="roteiro-texto" placeholder="Cole aqui o roteiro que você quer revisar...">${esc(rascunho)}</textarea>
        </div>
        <div>
          <div class="geral"><div class="progresso" aria-hidden="true"><i style="width:${total > 0 ? Math.round((feitos / total) * 100) : 0}%"></i></div><strong>${feitos} de ${total} conferidos</strong>
            <button class="btn" type="button" id="revisao-limpar">Limpar</button></div>
          ${blocos.map((b, bi) => `
            <div class="bloco">
              <div class="bloco-titulo"><h2>${b.emoji} ${esc(b.bloco)}</h2></div>
              ${b.itens.map((it, i) => `<label class="item-check"><input type="checkbox" data-rev="${bi}:${i}"${revisaoMarcada[bi + ":" + i] ? " checked" : ""}><span><b>${esc(it.t)}</b><small>${esc(it.d)}</small></span></label>`).join("")}
            </div>`).join("")}
        </div>
      </div>`;
    $("#roteiro-texto").addEventListener("input", (e) => { try { localStorage.setItem("mb_rascunho_roteiro", e.target.value); } catch (er) {} });
    $$("[data-rev]", alvo).forEach((cx) => cx.addEventListener("change", () => { revisaoMarcada[cx.dataset.rev] = cx.checked; subRevisar(alvo); }));
    $("#revisao-limpar").addEventListener("click", () => { Object.keys(revisaoMarcada).forEach((k) => delete revisaoMarcada[k]); subRevisar(alvo); });
  }

  // ---------------------------------------------------------
  // RECARREGAR E DESENHAR
  // ---------------------------------------------------------
  const DESENHOS = {
    videos: () => desenhar("portfolio", desenharPortfolio),
    visitas: () => desenhar("portfolio", desenharPortfolio),
    marcas: () => desenhar("marcas", desenharMarcas),
    calendario: () => {},
    campanhas: () => {},
    marcados: () => desenhar("checklist", desenharChecklist),
    roteiros: () => desenhar("roteiros", desenharRoteiros)
  };
  const CONSULTAS = {
    videos: (q) => q.order("ordem", { ascending: true }).order("id", { ascending: true }),
    marcas: (q) => q.order("criado_em", { ascending: false }),
    calendario: (q) => q.order("data", { ascending: true }),
    campanhas: (q) => q.order("id", { ascending: true }),
    marcados: null,
    roteiros: (q) => q.order("criado_em", { ascending: false })
  };
  async function recarregar(tabela) {
    if (tabela === "visitas") await carregarVisitas();
    else await carregar(tabela, CONSULTAS[tabela]);
    // se a ordenação usar uma coluna que não existe, tenta sem ordenar
    if (faltando[tabela] && CONSULTAS[tabela] && /Falta o campo/.test(faltando[tabela])) await carregar(tabela);
    DESENHOS[tabela]();
  }

  // Atualiza os números do Portfólio
  async function atualizarPortfolio(manual) {
    await Promise.all([carregarVisitas(), carregar("videos", CONSULTAS.videos)]);
    atualizadoEm = new Date();
    desenhar("portfolio", desenharPortfolio);
    if (manual) avisar("Números atualizados");
  }
  // Atualização em tempo real via Supabase Realtime.
  // As tabelas visitas e portfolio_eventos precisam estar na publicação supabase_realtime.
  let atualizacaoPendente = false;
  let canalAnalytics = null;
  function agendarAtualizacaoTempoReal() {
    if (atualizacaoPendente || document.hidden || janela.open) return;
    atualizacaoPendente = true;
    setTimeout(async () => {
      atualizacaoPendente = false;
      if (!document.hidden && !janela.open) await atualizarPortfolio(false);
    }, 450);
  }
  function iniciarTempoRealAnalytics() {
    const status = (texto, conectado) => {
      const el = $("#portfolio-realtime-status");
      if (el) { el.textContent = texto; el.style.color = conectado ? "#4f7a54" : "#987f6e"; }
    };
    if (!banco || typeof banco.channel !== "function") {
      status("Atualização automática ativa", false);
      return;
    }
    canalAnalytics = banco.channel("portfolio-analytics-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "visitas" }, agendarAtualizacaoTempoReal)
      .on("postgres_changes", { event: "*", schema: "public", table: "portfolio_eventos" }, agendarAtualizacaoTempoReal)
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") status("● Tempo real ativo", true);
        else if (estado === "CHANNEL_ERROR" || estado === "TIMED_OUT" || estado === "CLOSED") status("Reconectando…", false);
      });
  }
  iniciarTempoRealAnalytics();
  // Rede de segurança: atualiza a cada 30 segundos caso a conexão em tempo real caia.
  setInterval(() => {
    if (!document.hidden && !janela.open) atualizarPortfolio(false);
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) atualizarPortfolio(false);
  });

  mostrarAba((location.hash || "").replace("#", "") || "portfolio");
  // Desenha logo de cara (vazio) e vai preenchendo conforme os dados chegam
  Object.values(DESENHOS).forEach((d) => d());
  await Promise.all(["marcas", "calendario", "campanhas", "marcados", "roteiros"].map((t) => recarregar(t)));
  await atualizarPortfolio(false);
})();
