// =========================================================
// APROVAÇÕES > ROTEIROS PARA MARCAS (#roteirosmarca, dez/2026, pedido da Mari; layout da referência da Lara,
// na paleta dela). Lista por marca (roteiros, aprovação, quando a marca abriu, pendências) e o editor:
// 1 marca + logo (a paleta sai da logo no navegador), 2 pesquisa da marca (função pesquisa-marca: Instagram/TikTok
// = 3 vídeos que mais bombaram transcritos + análise de tom; site = texto), 3 briefing (anexo, link ou texto colado,
// função ler-briefing preenche os campos), 4 roteiro editável (produto, formato, ideia, no set, ganchos, cenas
// Cena | Áudio | Imagem | Lettering | Referência...). "Enviar para o link do cliente" grava o roteiro em
// aprovacao_envios no formato que o /cliente/ entende, a logo e a paleta em logosMarcas e o briefing no job
// (app_state) e em aprovacao_links.extra. "Criar aba no Docs" manda o texto para o Doc ROTEIROS PARA MARCAS
// OFICIAL pela Ligação com o Google (ação docAba do Apps Script). Dados em roteiros_marca (RLS só a dona).
// =========================================================
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const banco = () => window.banco;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DOC_ID = "1V7i4HEZhTdVCwgfPYsrdJ4zQ7S3_R8xDJw9I9RzcLzI";
  const LINK_CLIENTE = "https://marianabonetto.com.br/cliente/";
  const toast = (m, erro) => { const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.toggle("erro", !!erro); t.classList.add("visivel"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("visivel"), 3800); };
  const dataHora = (d) => { const x = new Date(d), p = (n) => String(n).padStart(2, "0"); return `${x.getDate()} de ${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][x.getMonth()]}., ${p(x.getHours())}:${p(x.getMinutes())}`; };
  const chaveMarca = (m) => String(m || "").trim().toLowerCase();
  const semTrav = (t) => String(t || "").replace(/\s*[—–]\s*/g, ", ");

  // campos do roteiro (todos editáveis)
  const INFO = [["produto", "Produto"], ["entrega", "Entrega"], ["formato", "Formato"], ["duracao", "Duração"], ["onde", "Onde vai rodar"], ["funil", "Tipo de funil"], ["tipo", "Tipo de UGC"]];
  const TEXTOS = [["ideia", "Ideia do vídeo"], ["noset", "No set"], ["lettering", "Lettering (texto na tela)"], ["tempo", "Tempo"], ["confirmar", "Pra confirmar com a marca"], ["pode", "Do's (pode / precisa falar), um por linha"], ["naoPode", "Don'ts (não pode falar), um por linha"]];
  const COMUNS = ["titulo", "produto", "entrega", "formato", "pode", "naoPode"];
  const INFO_COMUM = INFO.filter(([c]) => COMUNS.includes(c)), INFO_BLOCO = INFO.filter(([c]) => !COMUNS.includes(c));
  const blocoVazio = (nome) => ({ nome: nome || "", duracao: "", onde: "", funil: "", tipo: "", ideia: "", noset: "", lettering: "", tempo: "", confirmar: "",
    ganchos: [{ fala: "", imagem: "" }, { fala: "", imagem: "" }], cenas: [{ nome: "", audio: "", imagem: "", lettering: "", ref: "" }] });
  // roteiro antigo (campos soltos) vira um bloco só
  function garantirBlocos(k) {
    if (!Array.isArray(k.blocos) || !k.blocos.length) {
      const b = blocoVazio("");
      Object.keys(b).forEach((c) => { if (c !== "nome" && k[c] != null) { b[c] = k[c]; delete k[c]; } });
      k.blocos = [b];
    }
    if (!(k.sel >= 0 && k.sel < k.blocos.length)) k.sel = 0;
    return k.blocos[k.sel];
  }
  const novo = () => ({ marca: "", job_id: "", logo: "", paleta: null, pesquisa: null, briefing: "", briefing_campos: null, doc_tab: "",
    campos: { titulo: "", formato: "Vertical 9:16", sel: 0, blocos: [Object.assign(blocoVazio(""), { duracao: "Até 60 s", cenas: [{ nome: "Problema", audio: "", imagem: "", lettering: "", ref: "" }] })] } });

  const st = { lista: [], envios: [], eventos: [], jobs: [], finalizados: false, abertos: {}, ed: null, carregado: false };

  // ---------- estilos (paleta do painel) ----------
  const css = `
  .rm{max-width:1180px;margin:0 auto;padding:8px 4px 60px}
  .rm-top{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:14px}
  .rm-top p{margin:0;color:var(--suave);font-size:13px}
  .rm-tab{width:100%;border-collapse:separate;border-spacing:0;background:var(--cartao);border:1px solid var(--linha);border-radius:14px;overflow:hidden}
  .rm-tab th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--suave);text-align:left;padding:12px 14px;border-bottom:1px solid var(--linha);font-weight:600}
  .rm-tab td{padding:13px 14px;border-bottom:1px solid var(--linha);font-size:13px;vertical-align:middle}
  .rm-tab tr.rm-marca{cursor:pointer}.rm-tab tr.rm-marca:hover td{background:var(--principal-suave)}
  .rm-tab tr.rm-sub td{background:#fbf6ef;font-size:12.5px}
  .rm-dot{display:inline-flex;width:26px;height:26px;border-radius:50%;vertical-align:middle;margin-right:9px;background:var(--bege) center/contain no-repeat;border:1px solid var(--linha)}
  .rm-pil{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:600;background:#f7ecc9;color:#7a5a12}
  .rm-pil.ok{background:var(--verde-suave);color:var(--verde)}.rm-pil.aj{background:var(--vermelho-suave);color:var(--vermelho)}.rm-pil.cz{background:var(--bege);color:var(--suave)}
  .rm-pend{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11.5px;background:var(--principal-suave);color:var(--principal);margin-right:4px}
  .rm-acoes{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}
  .rm-excluir{color:var(--vermelho);border-color:var(--vermelho-suave)}.rm-excluir:hover{background:var(--vermelho-suave)}
  .rm-vazio{padding:40px;text-align:center;color:var(--suave)}
  .rm-ed{display:grid;gap:14px}
  .rm-bloco{background:var(--cartao);border:1px solid var(--linha);border-radius:14px;padding:16px 18px}
  .rm-bloco h3{font-family:"DM Serif Display",serif;font-weight:400;color:#705548;font-size:20px;margin:0 0 4px}
  .rm-bloco h3 em{color:var(--terracota)}
  .rm-bloco .rm-ajuda{color:var(--suave);font-size:12.5px;margin:0 0 12px}
  .rm-grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
  .rm label{display:grid;gap:4px;font-size:12px;color:var(--suave);font-weight:500}
  .rm input[type=text],.rm input[type=url],.rm textarea,.rm select{width:100%;box-sizing:border-box;border:1px solid var(--linha-forte);border-radius:9px;padding:8px 10px;font:inherit;font-size:13.5px;color:var(--texto);background:#fff}
  .rm textarea{min-height:64px;resize:vertical}
  .rm-linha{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .rm-logo{width:168px;height:168px;border-radius:18px;border:1px dashed var(--linha-forte);background:#fff center/contain no-repeat;flex:none}
  .rm-ident{display:flex;gap:22px;align-items:flex-start;flex-wrap:wrap;margin-top:16px}
  .rm-ident-dir{display:grid;gap:14px;flex:1;min-width:240px}
  .rm-cores{display:flex;gap:16px;flex-wrap:wrap}
  .rm-cor{display:grid;gap:5px;justify-items:center;font-size:13.5px;color:var(--texto);font-weight:500}
  .rm-cor small{font-size:12px;color:var(--suave);font-family:"JetBrains Mono",ui-monospace,monospace;text-transform:uppercase}
  .rm-cor input[type=color]{width:78px;height:78px;border:1px solid var(--linha);border-radius:14px;padding:3px;background:#fff;cursor:pointer}
  .rm-cores-logo{display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13.5px;color:var(--suave)}
  .rm-cores-logo span{display:inline-block;width:30px;height:30px;border-radius:8px;border:1px solid var(--linha)}
  .rm-bloco-1 label{font-size:13.5px}.rm-bloco-1 input[type=text],.rm-bloco-1 select{font-size:15px;padding:11px 12px}
  .rm-cab{display:flex;align-items:flex-start;gap:10px;cursor:pointer}
  .rm-cab h3{flex:1;min-width:0}
  .rm-min{flex:none;width:28px;height:28px;border:0;background:none;color:var(--suave);cursor:pointer;display:grid;place-items:center;padding:0;transition:transform .2s}
  .rm-min svg{width:18px;height:18px}
  .rm-bloco.rm-fechado .rm-min{transform:rotate(-90deg)}
  .rm-cab:hover .rm-min{color:var(--principal)}
  .rm-bloco.rm-fechado>:not(.rm-cab){display:none!important}
  .rm-bloco.rm-fechado .rm-cab h3{margin:0}
  .rm-todos{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
  #aba-roteirosmarca>.mb-ferramentas-secoes{display:none}
  .rm-cenas{width:100%;border-collapse:collapse}
  .rm-cenas th{background:var(--principal);color:#fff;font-size:11.5px;text-align:left;padding:8px;font-weight:600}
  .rm-cenas td{border:1px solid var(--linha);padding:6px;vertical-align:top}
  .rm-cenas textarea{min-height:90px;font-size:13px;min-width:120px}
  .rm-tabela-rola{overflow-x:auto}
  .rm-res{background:#fbf6ef;border:1px solid var(--linha);border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.5}
  .rm-res b{color:var(--principal)} .rm-res ul{margin:4px 0 10px 18px;padding:0}
  .rm-barra{position:sticky;bottom:0;background:rgba(255,253,249,.96);border:1px solid var(--linha);border-radius:14px;padding:10px 14px;display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;align-items:center}
  .rm-barra small{margin-right:auto;color:var(--suave)}
  @media (max-width:760px){.rm-tab thead{display:none}.rm-tab td{display:block;border:0;padding:6px 14px}.rm-tab tr{border-bottom:1px solid var(--linha);display:block;padding:6px 0}.rm-cenas,.rm-cenas tbody,.rm-cenas tr,.rm-cenas td{display:block;width:100%}.rm-cenas thead{display:none}.rm-cenas td::before{content:attr(data-r);display:block;font-size:11px;color:var(--suave)}}
  `;
  function estilos() { if ($("#rm-css")) return; const s = document.createElement("style"); s.id = "rm-css"; s.textContent = css; document.head.appendChild(s); }

  // ---------- dados ----------
  async function lerAppState() {
    const { data } = await banco().from("app_state").select("data, updated_at").limit(1).maybeSingle();
    return data;
  }
  // troca a logo no cadastro único e nas Áreas do cliente desta marca
  async function logoEmTudo(marca, novo) {
    let ok = false;
    for (let t = 0; t < 3 && !ok; t++) {
      const a = await lerAppState(); if (!a) throw new Error("Não consegui ler o painel agora.");
      const d = a.data || {}; d.logosMarcas = window.MarcaLogo.trocar(d.logosMarcas, marca, novo);
      const { data: m, error } = await banco().from("app_state").update({ data: d, updated_at: new Date().toISOString() }).eq("updated_at", a.updated_at).select("updated_at");
      if (error) throw new Error("Não consegui trocar a logo: " + error.message);
      ok = !!(m && m.length); if (ok) st.logos = d.logosMarcas;
    }
    if (!ok) throw new Error("O painel estava salvando outra coisa. Tente trocar a logo de novo.");
    const { data: ls, error } = await banco().from("aprovacao_links").select("job_id, marca, extra"); if (error) throw new Error(error.message);
    for (const l of (ls || []).filter((x) => window.MarcaLogo.chave(x.marca) === window.MarcaLogo.chave(marca))) {
      const { error: e2 } = await banco().from("aprovacao_links").update({ extra: { ...(l.extra || {}), logo: novo.logo, logos: [novo.logo], ...(novo.paleta ? { paleta: novo.paleta } : {}) } }).eq("job_id", l.job_id);
      if (e2) throw new Error("A logo mudou no painel, mas não na Área do cliente: " + e2.message);
    }
  }
  async function carregar() {
    const [{ data: rs, error }, app] = await Promise.all([banco().from("roteiros_marca").select("*").order("atualizado_em", { ascending: false }), lerAppState()]);
    if (error) { $("#aba-roteirosmarca").innerHTML = `<div class="rm"><div class="rm-vazio">A tabela dos roteiros ainda não existe no banco (falta autorizar a criação). ${esc(error.message)}</div></div>`; return false; }
    st.lista = rs || [];
    const d = (app && app.data) || {};
    st.jobs = (d.jobs || []).filter((j) => !/cancelad|declin/i.test(j.status || "")).map((j) => ({ id: j.id, marca: j.marca || "", status: j.status || "", produto: j.produto || "" }));
    st.logos = d.logosMarcas || {};
    // todos os roteiros que já foram para a Área do cliente (Doc ou painel) entram na lista
    const [{ data: links }, { data: envs }, { data: evs }] = await Promise.all([
      banco().from("aprovacao_links").select("job_id, marca, produto, extra"),
      banco().from("aprovacao_envios").select("id, job_id, versao, titulo, situacao, conteudo, enviado_em").eq("tipo", "roteiro").order("enviado_em", { ascending: true }),
      banco().from("aprovacao_eventos").select("envio_id, job_id, tipo, parte, criado_em"),
    ]);
    st.envios = envs || []; st.eventos = evs || [];
    // (dez/2026) marcas excluídas desta lista: os roteiros que já foram para a Área do cliente ficam lá, só somem daqui
    try { const { data: oc } = await banco().from("configuracoes").select("valor").eq("chave", "roteirosmarca_ocultos").maybeSingle(); st.ocultos = (oc && JSON.parse(oc.valor || "[]")) || []; } catch (e) { st.ocultos = []; }
    const comLinha = new Set(st.lista.map((r) => r.job_id).filter(Boolean));
    const ultimo = {};
    st.envios.forEach((e) => { ultimo[e.job_id] = e; });
    Object.values(ultimo).filter((e) => !comLinha.has(e.job_id) && !st.ocultos.includes(e.job_id)).forEach((e) => {
      const l = (links || []).find((x) => x.job_id === e.job_id) || {}, ex = l.extra || {};
      const j = st.jobs.find((x) => x.id === e.job_id);
      st.lista.push({ id: null, importado: true, marca: l.marca || (j && j.marca) || "Sem marca", job_id: e.job_id, envio_id: e.id,
        logo: "", paleta: ex.paleta || null, campos: { titulo: l.produto || e.titulo || "" }, atualizado_em: e.enviado_em });
    });
    // logo e paleta vêm sempre do cadastro único (js/logo-marca.js)
    st.lista.forEach((r) => { const i = window.MarcaLogo.info(r.marca, st.logos); if (i && i.logo) { r.logo = window.MarcaLogo.candidatos(i)[0] || ""; if (i.paleta) r.paleta = i.paleta; } });
    st.carregado = true;
    return true;
  }

  // envio com mais de um roteiro: [{nome, ok}] de cada um (a marca aprova um por um); com um só, lista vazia
  function partesDoEnvio(env, evs) {
    const ls = env ? String(env.conteudo || "").match(/^\s*roteiro\s*\d+.*$/gim) || [] : [];
    if (ls.length < 2) return [];
    const ok = new Set(evs.filter((x) => x.tipo === "aprovado").map((x) => String(x.parte || "1")));
    return ls.map((l, i) => ({ nome: l.replace(/^\s*roteiro\s*\d+\s*[·:\-–|]?\s*/i, "").trim(), ok: env.situacao === "aprovado" || ok.has(String(i + 1)) }));
  }
  const parcial = (s) => s.sit !== "aprovado" && s.partes.some((p) => p.ok);
  const pilParcial = (ps) => { const a = ps.filter((p) => p.ok).length, f = ps.length - a; return `<span class="rm-pil ok">${a} aprovado${a > 1 ? "s" : ""}</span> <span class="rm-pil">${f} em aprovação</span>`; };

  // situação de um roteiro: pelo envio dele (ou o último do job)
  function situacao(r) {
    // a versão mais nova do job vale, mesmo enviada por outro caminho; com dois roteiros no mesmo job, cada um fica com o seu envio
    const doJob = r.envio_id && r.job_id ? st.envios.filter((e) => e.job_id === r.job_id) : [];
    const so = st.lista.filter((x) => x.job_id === r.job_id && x.envio_id).length < 2;
    const env = (so && doJob.length && doJob.reduce((a, e) => (e.versao > a.versao ? e : a))) || st.envios.find((e) => e.id === r.envio_id);
    const antes = so && env && env.situacao !== "aprovado" ? doJob.filter((e) => e.situacao === "aprovado").pop() : null;
    const evs = env ? st.eventos.filter((x) => x.envio_id === env.id) : [];
    const abriu = evs.filter((x) => x.tipo === "abriu").sort((a, b) => a.criado_em < b.criado_em ? 1 : -1);
    return {
      env, antes: antes ? antes.versao : 0, sit: env ? env.situacao : "rascunho", partes: partesDoEnvio(env, evs),
      abriu: abriu.length, ultAbriu: abriu[0] ? abriu[0].criado_em : null,
      com: evs.filter((x) => x.tipo === "comentario" || x.tipo === "resposta").length,
      sug: evs.filter((x) => x.tipo === "sugestao").length,
    };
  }
  const PIL = { rascunho: ["Rascunho", "cz"], enviado: ["Em revisão", ""], aprovado: ["Aprovado", "ok"], ajustes: ["Ajustes pedidos", "aj"], refacao: ["Ajustes pedidos", "aj"] };

  // ---------- lista por marca ----------
  function pintarLista() {
    const raiz = $("#aba-roteirosmarca");
    const fin = (r) => situacao(r).sit === "aprovado";
    const vis = st.lista.filter((r) => st.finalizados ? fin(r) : !fin(r));
    const nFin = st.lista.filter(fin).length;
    const grupos = {};
    vis.forEach((r) => { (grupos[chaveMarca(r.marca)] = grupos[chaveMarca(r.marca)] || []).push(r); });
    const linhas = Object.values(grupos).map((rs) => {
      const m = rs[0], k = chaveMarca(m.marca), ss = rs.map(situacao);
      const aprov = ss.filter((s) => s.sit === "aprovado").length;
      const todas = ss.flatMap((s) => s.partes.length ? s.partes : [{ ok: s.sit === "aprovado" }]);
      const pil = ss.some(parcial) && !ss.some((s) => s.sit === "ajustes" || s.sit === "refacao") ? pilParcial(todas) : aprov === rs.length ? `<span class="rm-pil ok">${aprov} aprovado${aprov > 1 ? "s" : ""}</span>` : aprov ? `<span class="rm-pil">${aprov} de ${rs.length} aprovados</span>` : ss.some((s) => s.sit === "ajustes" || s.sit === "refacao") ? `<span class="rm-pil aj">Ajustes pedidos</span>` : ss.every((s) => s.sit === "rascunho") ? `<span class="rm-pil cz">Rascunho</span>` : `<span class="rm-pil">Em revisão</span>`;
      const ab = ss.reduce((a, s) => a + s.abriu, 0), ult = ss.map((s) => s.ultAbriu).filter(Boolean).sort().pop();
      const com = ss.reduce((a, s) => a + s.com, 0), sug = ss.reduce((a, s) => a + s.sug, 0);
      const cor = (m.paleta && m.paleta.principal) || "var(--bege)";
      let h = `<tr class="rm-marca" data-marca="${esc(k)}"><td><span class="rm-dot" data-lm="${esc(m.marca)}" style="background-color:${cor}"></span><b>${esc(m.marca)}</b></td><td>${rs.length}</td><td>${rs.length === 1 && ss[0].antes ? `<span class="rm-pil ok">v${ss[0].antes} aprovada</span> <span class="rm-pil${ss[0].sit === "enviado" ? "" : " aj"}">v${ss[0].env.versao} ${ss[0].sit === "enviado" ? "em revisão" : "com ajustes"}</span>` : pil}</td>
        <td>${ab ? `👀 ${ab}x · ${dataHora(ult)}` : `<span style="color:var(--suave)">Ainda não abriu</span>`}</td>
        <td>${com ? `<span class="rm-pend">💬 ${com} comentário${com > 1 ? "s" : ""}</span>` : ""}${sug ? `<span class="rm-pend">✏️ ${sug} sugest${sug > 1 ? "ões" : "ão"}</span>` : ""}${!com && !sug ? "–" : ""}</td>
        <td><div class="rm-acoes"><button class="btn rm-excluir" data-exmarca="${esc(k)}" title="Excluir esta marca da lista">Excluir marca</button></div></td></tr>`;
      if (st.abertos[k]) h += rs.map((r) => {
        const s = situacao(r), p = PIL[s.sit] || PIL.enviado;
        return `<tr class="rm-sub"><td style="padding-left:48px">${esc((r.campos && r.campos.titulo) || (r.campos && r.campos.produto) || "Roteiro")}${r.importado ? ` <small style="color:var(--suave)">· enviado antes</small>` : ""}</td><td></td><td>${parcial(s) ? (p[1] === "aj" ? `<span class="rm-pil aj">${p[0]}</span>` : "") + s.partes.map((x, i) => `<div style="margin:3px 0"><span class="rm-pil ${x.ok ? "ok" : ""}">${x.ok ? "Aprovado" : "Em aprovação"}</span> <small>Roteiro ${i + 1}${x.nome ? " · " + esc(x.nome) : ""}</small></div>`).join("") : `<span class="rm-pil ${p[1]}">${p[0]}</span>`}</td>
          <td>${s.abriu ? `👀 ${s.abriu}x · ${dataHora(s.ultAbriu)}` : "Ainda não abriu"}</td>
          <td></td><td><div class="rm-acoes"><button class="btn" data-abrir="${st.lista.indexOf(r)}">Abrir</button><button class="btn" data-copiar="${st.lista.indexOf(r)}">Copiar link da marca</button><button class="btn" data-dup="${st.lista.indexOf(r)}">Duplicar</button></div></td></tr>`;
      }).join("");
      return h;
    }).join("");
    raiz.innerHTML = `<div class="rm">
      <div class="rm-top"><p>A marca recebe só o link da Área do cliente. Clique na marca pra ver os roteiros dela.</p>
        <div class="rm-linha"><button class="btn" data-fin>${st.finalizados ? "Ver em andamento" : `Ver finalizados (${nFin})`}</button><button class="btn btn-principal" data-novo>+ Novo roteiro</button></div></div>
      ${linhas ? `<table class="rm-tab"><thead><tr><th>Marca</th><th>Roteiros</th><th>Aprovação</th><th>Marca abriu</th><th>Pendências</th><th></th></tr></thead><tbody>${linhas}</tbody></table>`
        : `<div class="rm-tab rm-vazio">${st.finalizados ? "Nenhum roteiro aprovado ainda." : "Nenhum roteiro em andamento. Clique em + Novo roteiro."}</div>`}
    </div>`;
    $$("[data-lm]", raiz).forEach((el) => window.MarcaLogo.porFundo(el, el.dataset.lm, st.logos));
    raiz.querySelector("[data-novo]").onclick = () => abrirEditor(novo());
    raiz.querySelector("[data-fin]").onclick = () => { st.finalizados = !st.finalizados; pintarLista(); };
    $$("tr.rm-marca", raiz).forEach((tr) => tr.onclick = () => { st.abertos[tr.dataset.marca] = !st.abertos[tr.dataset.marca]; pintarLista(); });
    $$("[data-abrir]", raiz).forEach((b) => b.onclick = () => abrirLinha(st.lista[+b.dataset.abrir]));
    $$("[data-exmarca]", raiz).forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); excluirMarca(b.dataset.exmarca); });
    $$("[data-copiar]", raiz).forEach((b) => b.onclick = () => copiarLinkDaMarca(st.lista[+b.dataset.copiar]));
    $$("[data-dup]", raiz).forEach((b) => b.onclick = async () => { const r = await linhaCompleta(st.lista[+b.dataset.dup]); delete r.id; r.envio_id = null; r.doc_tab = ""; r.campos.titulo = (r.campos.titulo || "Roteiro") + " (cópia)"; abrirEditor(r); });
  }

  // (dez/2026, pedido da Mari) o link copiado leva o código da marca (/cliente/?m=<login>): sem ele a marca
  // caía na página sem saber qual área abrir. Código = portal_marcas.login do acesso ligado ao job (aprovacao_links).
  async function linkDaMarca(r) {
    const jobId = r && r.job_id;
    if (!jobId) return "";
    const { data: link } = await banco().from("aprovacao_links").select("portal_marca_id").eq("job_id", jobId).maybeSingle();
    if (!link || !link.portal_marca_id) return "";
    const { data: m } = await banco().from("portal_marcas").select("login").eq("id", link.portal_marca_id).maybeSingle();
    return m && m.login ? LINK_CLIENTE + "?m=" + encodeURIComponent(m.login) : "";
  }
  async function copiarLinkDaMarca(r) {
    const pedido = linkDaMarca(r).catch(() => "");
    // Safari do iPhone só deixa copiar no próprio toque: o ClipboardItem recebe a promessa do link
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": pedido.then((u) => new Blob([u || LINK_CLIENTE], { type: "text/plain" })) })]);
      } else {
        await navigator.clipboard.writeText((await pedido) || LINK_CLIENTE);
      }
      const u = await pedido;
      toast(u ? "Link da marca copiado: " + u : "Este job ainda não tem acesso da marca. Copiei o link geral da Área do cliente.");
    } catch (e) {
      const u = (await pedido) || LINK_CLIENTE;
      try { await navigator.clipboard.writeText(u); toast("Link da marca copiado: " + u); } catch (_) { toast(u); }
    }
  }

  // (dez/2026, pedido da Mari) excluir a marca da lista: apaga os roteiros dela daqui (roteiros_marca) e esconde os
  // "enviados antes". O que já está na Área do cliente, os jobs e os acessos da marca não mudam.
  async function excluirMarca(k) {
    const rs = st.lista.filter((r) => chaveMarca(r.marca) === k);
    if (!rs.length) return;
    const nome = rs[0].marca, n = rs.length;
    const ok = window.painelDialogo ? await window.painelDialogo.confirmar(`Excluir a marca ${nome} desta lista? ${n === 1 ? "O roteiro dela sai" : `Os ${n} roteiros dela saem`} daqui. O que já foi para a Área do cliente, o job e o acesso da marca continuam.`, { ok: "Excluir marca", perigo: true }) : false;
    if (!ok) return;
    try {
      const ids = rs.map((r) => r.id).filter(Boolean);
      if (ids.length) { const { error } = await banco().from("roteiros_marca").delete().in("id", ids); if (error) throw error; }
      const jobs = rs.map((r) => r.job_id).filter(Boolean);
      if (jobs.length) {
        const novos = Array.from(new Set([...(st.ocultos || []), ...jobs]));
        const { error } = await banco().from("configuracoes").upsert({ chave: "roteirosmarca_ocultos", valor: JSON.stringify(novos), updated_at: new Date().toISOString() }, { onConflict: "chave" });
        if (error) throw error;
      }
      await carregar(); pintarLista(); toast(`Marca ${nome} excluída da lista.`);
    } catch (e) { toast("Não consegui excluir: " + (e.message || e), true); }
  }

  // linha da lista pronta para o editor (roteiro antigo: lê o texto enviado e separa os campos)
  async function linhaCompleta(r0) {
    const r = JSON.parse(JSON.stringify(r0));
    if (r.importado) {
      const { data } = await banco().from("aprovacao_envios").select("conteudo").eq("id", r.envio_id).maybeSingle();
      const titulo = r.campos.titulo;
      r.campos = camposDoTexto((data && data.conteudo) || ""); r.campos.titulo = titulo;
      delete r.importado;
    }
    return r;
  }
  async function abrirLinha(r0) { try { abrirEditor(await linhaCompleta(r0)); } catch (e) { toast(e.message, true); } }

  // ---------- paleta a partir da logo (navegador) ----------
  function hex(r, g, b) { return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""); }
  function lum(h) { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  function sat(h) { const n = parseInt(h.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; }
  function misturar(h, alvo, t) { const a = parseInt(h.slice(1), 16), b = parseInt(alvo.slice(1), 16); return hex(((a >> 16) * (1 - t)) + ((b >> 16) * t), (((a >> 8) & 255) * (1 - t)) + (((b >> 8) & 255) * t), ((a & 255) * (1 - t)) + ((b & 255) * t)); }
  function paletaDaImagem(img) {
    const c = document.createElement("canvas"); c.width = c.height = 80;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, 80, 80);
    const px = x.getImageData(0, 0, 80, 80).data, cont = {};
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) continue;
      const k = [px[i], px[i + 1], px[i + 2]].map((v) => Math.round(v / 24) * 24).join(",");
      cont[k] = (cont[k] || 0) + 1;
    }
    const cores = [];
    Object.entries(cont).sort((a, b) => b[1] - a[1]).forEach(([k]) => {
      const [r, g, b] = k.split(",").map(Number), h = hex(r, g, b);
      if (cores.length >= 5) return;
      if (cores.some((o) => { const n = parseInt(o.slice(1), 16); return Math.abs((n >> 16) - r) + Math.abs(((n >> 8) & 255) - g) + Math.abs((n & 255) - b) < 70; })) return;
      cores.push(h);
    });
    const vivas = cores.filter((h) => lum(h) < 0.93 && lum(h) > 0.06);
    const principal = [...(vivas.length ? vivas : cores)].sort((a, b) => sat(b) - sat(a))[0] || "#6b4a35";
    const titulo = [...cores].sort((a, b) => lum(a) - lum(b))[0] || principal;
    const destaque = vivas.filter((h) => h !== principal).sort((a, b) => sat(b) - sat(a))[0] || misturar(principal, "#ffffff", 0.35);
    return { principal, titulo: lum(titulo) > 0.5 ? misturar(principal, "#000000", 0.35) : titulo, destaque, fundo: misturar(principal, "#ffffff", 0.92),
      cores: cores.map((h, i) => ({ hex: h, nome: "Cor " + (i + 1) })) };
  }
  function lerLogo(arq) {
    return new Promise((ok, erro) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const lado = 240, esc2 = Math.min(1, lado / Math.max(img.width, img.height));
          const c = document.createElement("canvas"); c.width = Math.round(img.width * esc2); c.height = Math.round(img.height * esc2);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          ok({ logo: c.toDataURL("image/png"), paleta: paletaDaImagem(img) });
        };
        img.onerror = () => erro(new Error("Não consegui abrir essa imagem."));
        img.src = fr.result;
      };
      fr.readAsDataURL(arq);
    });
  }

  // ---------- briefing ----------
  let pdfjs = null;
  async function carregarPdf() {
    if (pdfjs) return pdfjs;
    await new Promise((ok, erro) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"; s.onload = ok; s.onerror = () => erro(new Error("Não carregou o leitor de PDF.")); document.head.appendChild(s); });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    return (pdfjs = window.pdfjsLib);
  }
  async function textoDoPdf(dados) {
    const lib = await carregarPdf(), doc = await lib.getDocument({ data: dados }).promise;
    let t = "", imgs = [];
    for (let i = 1; i <= Math.min(doc.numPages, 25); i++) {
      const p = await doc.getPage(i), c = await p.getTextContent();
      t += c.items.map((x) => x.str + (x.hasEOL ? "\n" : " ")).join("") + "\n\n";
    }
    if (t.replace(/\s/g, "").length < 200) { // escaneado: manda as primeiras páginas como imagem
      for (let i = 1; i <= Math.min(doc.numPages, 6); i++) {
        const p = await doc.getPage(i), v = p.getViewport({ scale: 1.4 }), c = document.createElement("canvas");
        c.width = v.width; c.height = v.height; await p.render({ canvasContext: c.getContext("2d"), viewport: v }).promise;
        imgs.push(c.toDataURL("image/jpeg", 0.8));
      }
    }
    return { texto: t.trim(), imagens: imgs };
  }
  const reduzirImg = (arq) => new Promise((ok) => { const fr = new FileReader(); fr.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = img.width * k; c.height = img.height * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL("image/jpeg", 0.85)); }; img.src = fr.result; }; fr.readAsDataURL(arq); });

  async function invocar(nome, body) {
    const { data, error } = await banco().functions.invoke(nome, { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); msg = j.error || msg; if (j.semApify) msg = "SEM_APIFY:" + msg; } catch (e) { /* sem corpo */ }
      throw new Error(msg);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  const juntar = (v) => Array.isArray(v) ? v.filter(Boolean).join("\n") : String(v || "");
  // preenche o roteiro com o que o briefing trouxe (só campo vazio; listas são somadas sem repetir)
  function aplicarBriefing(r, c) {
    const k = r.campos, b0 = garantirBlocos(k), por = (campo, val) => { const o = COMUNS.includes(campo) ? k : b0; if (val && !String(o[campo] || "").trim()) o[campo] = juntar(val); };
    por("produto", c.produto); por("formato", c.formato); por("duracao", c.duracao); por("entrega", c.prazos);
    por("ideia", c.resumo || c.objetivo); por("noset", c.cenas);
    const soma = (campo, val) => { const ja = String(k[campo] || "").split("\n").map((x) => x.trim()).filter(Boolean); juntar(val).split("\n").map((x) => x.trim()).filter(Boolean).forEach((x) => { if (!ja.includes(x)) ja.push(x); }); k[campo] = ja.join("\n"); };
    soma("pode", [].concat(c.obrigatorias || [], c.mensagens_chave || [], c.mencoes || []));
    soma("naoPode", c.proibicoes || []);
    if (!r.marca && c.marca) r.marca = juntar(c.marca);
  }

  // ---------- texto no formato do Doc (o /cliente/ lê esse formato) ----------
  function textoRoteiro(r) {
    const k = r.campos; garantirBlocos(k);
    const L = ["ROTEIRO", "CREATOR: Mari Bonetto · @mari.bonetto", "MARCA: " + r.marca];
    INFO_COMUM.forEach(([c, rot]) => { if (String(k[c] || "").trim()) L.push(rot.toUpperCase() + ": " + k[c].trim()); });
    L.push("");
    const varios = k.blocos.length > 1;
    k.blocos.forEach((b, bi) => {
      if (varios) L.push(`ROTEIRO ${String(bi + 1).padStart(2, "0")}${b.nome.trim() ? " · " + b.nome.trim().toUpperCase() : ""}`);
      INFO_BLOCO.forEach(([c, rot]) => { if (String(b[c] || "").trim()) L.push(rot.toUpperCase() + ": " + b[c].trim()); });
      const sec = (rot, v) => { if (String(v || "").trim()) L.push(rot, String(v).trim(), ""); };
      sec("IDEIA DO VÍDEO", b.ideia); sec("NO SET", b.noset);
      (b.ganchos || []).filter((g) => (g.fala || "").trim()).forEach((g, i) => { L.push(`Gancho ${i + 1}: "${g.fala.trim().replace(/^["“]|["”]$/g, "")}"`); if ((g.imagem || "").trim()) L.push(g.imagem.trim()); L.push(""); });
      (b.cenas || []).filter((c) => ((c.audio || "") + (c.imagem || "")).trim()).forEach((c, i) => {
        L.push(`Cena ${i + 1}${(c.nome || "").trim() ? " · " + c.nome.trim() : ""}`);
        if ((c.audio || "").trim()) L.push("Fala: " + c.audio.trim().replace(/\n+/g, " "));
        if ((c.imagem || "").trim()) L.push("Imagem: " + c.imagem.trim().replace(/\n+/g, " "));
        if ((c.lettering || "").trim()) L.push("Lettering: " + c.lettering.trim().replace(/\n+/g, " "));
        if ((c.ref || "").trim()) L.push("Referência: " + c.ref.trim().replace(/\n+/g, " "));
        L.push("");
      });
      sec("LETTERING", b.lettering); sec("TEMPO", b.tempo); sec("PRA CONFIRMAR COM A MARCA", b.confirmar);
    });
    return semTrav(L.join("\n")).trim();
  }

  // ---------- roteiro já enviado (Doc / Área do cliente) vira campos editáveis ----------
  const R_INFO = /^(creator|marca|produto|entrega|formato|dura[cç][aã]o|onde vai rodar|tipo de funil|tipo de ugc)\s*[:\-]\s*(.+)$/i;
  const R_SEC = /^(ideia do v[ií]deo|no set|lettering|tempo|pra confirmar com a marca|para confirmar com a marca)\s*(?::\s*(.*))?$/i;
  const R_GANCHO = /^[\s☐□✅•*\-]*(?:gancho|op[cç][aã]o)\s*(\d+)\s*[:.)\-·–]*\s*(.*)$/i;
  const R_CENA = /^(cena|etapa|parte|bloco|story|stories|tela|take)\s*(\d+)\s*(?:[·:\-–|]\s*(.*))?$/i;
  const R_CAMPO = /^(fala|voz|[aá]udio|imagem|cena|texto na tela|lettering|refer[eê]ncia|ref)\s*[:\-]\s*(.*)$/i;
  const R_PULA = /^(roteiro\s*[|·\-]\s*v[ií]deo.*|status da aprova[cç][aã]o.*|como revisar.*|ganchos?\s*[·\-–:]\s*escolha.*|roteiro|roteiro\s*[·\-–|]\s*depois.*|\d+\.\s*(?:selecione|marque)\b.*|escolha|[aá]udio.*|imagem.*|refer[eê]ncia.*|o que eu falo|o que aparece|descrever toda .*)$/i;
  const MAPA_INFO = { produto: "produto", entrega: "entrega", formato: "formato", "duracao": "duracao", "onde vai rodar": "onde", "tipo de funil": "funil", "tipo de ugc": "tipo" };
  const MAPA_SEC = { "ideia do video": "ideia", "no set": "noset", lettering: "lettering", tempo: "tempo", "pra confirmar com a marca": "confirmar", "para confirmar com a marca": "confirmar" };
  const tira = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const semAsp = (t) => String(t || "").trim().replace(/^["“]+|["”]+$/g, "").trim();
  function camposDoTexto(texto) {
    const k = { titulo: "", produto: "", entrega: "", formato: "", pode: "", naoPode: "", sel: 0, blocos: [] };
    let b = null, g = null, c = null, sec = null, modo = "";
    const novoBloco = (nome) => { b = blocoVazio(nome); b.ganchos = []; b.cenas = []; k.blocos.push(b); g = c = sec = null; modo = ""; };
    const poe = (o, campo, t) => { o[campo] = o[campo] ? o[campo] + "\n" + t : t; };
    String(texto || "").replace(/\r/g, "").split("\n").forEach((l) => {
      const t = l.replace(/\t/g, " ").trim(); let m;
      if (!t || /^[-_=]{5,}$/.test(t) || (/☐|_{6,}/.test(t) && /aprovado|revis[aã]o|ajustes/i.test(t))) return;
      if ((m = t.match(/^roteiro\s*0*(\d+)\s*(?:[·:\-–|]\s*(.*))?$/i))) { novoBloco(m[2] || ""); return; }
      if (R_PULA.test(t) && !R_CAMPO.test(t)) return;
      if ((m = t.match(R_INFO)) && !c) {
        const ch = MAPA_INFO[tira(m[1])]; if (!ch) return;
        if (["produto", "entrega", "formato"].includes(ch)) k[ch] = k[ch] || m[2].trim();
        else { if (!b) novoBloco(""); b[ch] = m[2].trim(); }
        return;
      }
      if (!b) novoBloco("");
      if ((m = t.match(R_GANCHO))) { g = { fala: semAsp(m[2]), imagem: "" }; b.ganchos.push(g); c = null; sec = null; modo = "gancho"; return; }
      // gancho sem número ("GANCHO: ..." ou só "Gancho" com a fala na linha de baixo)
      if ((m = t.match(/^gancho\s*(?:[:·\-–]\s*(.*))?$/i))) { if (!g || g.fala) { g = { fala: "", imagem: "" }; b.ganchos.push(g); } g.fala = semAsp(m[1]); c = null; sec = null; modo = "gancho"; return; }
      if ((m = t.match(R_CENA)) && t.length < 90) {
        const ja = b.cenas.find((x) => x._n === m[2]);
        if (!m[3] && ja) { c = ja; modo = "img"; return; }
        c = { _n: m[2], nome: (m[3] || "").trim(), audio: "", imagem: "", lettering: "", ref: "" }; b.cenas.push(c); g = null; sec = null; modo = "fala"; return;
      }
      if ((m = t.match(R_CAMPO)) && m[2] && c) {
        const kk = tira(m[1]);
        const campo = /fala|voz|audio/.test(kk) ? "audio" : /texto|lettering/.test(kk) ? "lettering" : /^ref/.test(kk) ? "ref" : "imagem";
        poe(c, campo, campo === "audio" ? semAsp(m[2]) : m[2].trim()); modo = campo === "audio" ? "fala" : "img"; return;
      }
      if ((m = t.match(R_SEC)) && t.length < 60) { sec = MAPA_SEC[tira(m[1])]; c = null; g = null; modo = "sec"; if (m[2]) poe(b, sec, m[2].trim()); return; }
      if (modo === "gancho" && g) { if (!g.fala) g.fala = semAsp(t); else poe(g, "imagem", t); return; }
      if (c && (modo === "fala" || modo === "img")) {
        if (/^["“]/.test(t) || modo === "fala") poe(c, "audio", semAsp(t));
        else if (!c.imagem) c.imagem = t;
        else if (t.length < 60) poe(c, "ref", t);
        else poe(c, "imagem", t);
        return;
      }
      if (modo === "sec" && sec) { poe(b, sec, t); return; }
    });
    k.blocos.forEach((x) => { x.cenas.forEach((y) => delete y._n); if (!x.ganchos.length) x.ganchos = [{ fala: "", imagem: "" }]; if (!x.cenas.length) x.cenas = [{ nome: "", audio: "", imagem: "", lettering: "", ref: "" }]; });
    if (!k.blocos.length) k.blocos = [blocoVazio("")];
    return k;
  }

  // ---------- editor ----------
  function abrirEditor(r) {
    st.ed = r;
    r.campos = Object.assign({ titulo: "", formato: "" }, r.campos || {});
    garantirBlocos(r.campos);
    pintarEditor();
    (window.painelRolarTopo ? window.painelRolarTopo(true) : window.scrollTo({ top: 0, behavior: "smooth" }));
  }
  function inp(id, rot, val, tipo = "text") { return `<label>${esc(rot)}<input type="${tipo}" data-c="${id}" value="${esc(val || "")}"></label>`; }
  function area(id, rot, val, h) { return `<label>${esc(rot)}<textarea data-c="${id}" ${h ? `style="min-height:${h}px"` : ""}>${esc(val || "")}</textarea></label>`; }
  function pintarEditor() {
    const r = st.ed, k = r.campos, raiz = $("#aba-roteirosmarca"), p = r.paleta, b = garantirBlocos(k);
    const jobs = st.jobs.filter((j) => !/finalizado · pago/i.test(j.status));
    const an = r.pesquisa && r.pesquisa.analise;
    const lista = (t, v) => (v && v.length ? `<b>${esc(t)}</b><ul>${v.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
    raiz.innerHTML = `<div class="rm"><div class="rm-ed">
      <div class="rm-top"><button class="btn" data-voltar>← Voltar aos roteiros</button><small style="color:var(--suave)">${r.id ? "Salvo" : "Novo roteiro"}${r.envio_id ? " · já está no link do cliente" : ""}${r.doc_tab ? " · tem aba no Docs" : ""}</small></div>

      <section class="rm-bloco rm-bloco-1"><h3>1. <em>Marca</em> e identidade</h3><p class="rm-ajuda">Coloque a logo: eu tiro a paleta. As cores pintam a Área do cliente da marca (as fontes continuam as suas).</p>
        <div class="rm-grade">${inp("marca", "Marca", r.marca)}
          <label>Job em UGC's & Publis (liga ao link do cliente)<select data-job><option value="">Escolher o job</option>${jobs.map((j) => `<option value="${esc(j.id)}" ${j.id === r.job_id ? "selected" : ""}>${esc(j.marca)}${j.status ? " · " + esc(j.status) : ""}</option>`).join("")}</select></label>
          ${inp("titulo", "Nome do roteiro (aparece na lista)", k.titulo)}</div>
        <div class="rm-ident">
          <div class="rm-logo" style="${r.logo ? `background-image:url('${r.logo}')` : ""}"></div>
          <div class="rm-ident-dir"><label class="btn" style="width:max-content">${r.logo ? "Trocar a logo" : "Enviar a logo"}<input type="file" accept="image/*" data-logo hidden></label>
            ${p ? `<div class="rm-cores">${[["principal", "Principal"], ["titulo", "Títulos"], ["destaque", "Destaque"], ["fundo", "Fundo"]].map(([c, n]) => `<div class="rm-cor"><input type="color" data-pal="${c}" value="${esc(p[c])}">${n}<small>${esc(p[c])}</small></div>`).join("")}</div>
              <div class="rm-cores-logo">Cores da logo: ${(p.cores || []).map((c) => `<span title="${esc(c.hex)}" style="background:${esc(c.hex)}"></span>`).join("")}</div>` : `<small style="color:var(--suave);font-size:13.5px">A paleta aparece aqui quando você enviar a logo.</small>`}</div></div>
      </section>

      <section class="rm-bloco"><h3>2. <em>Pesquisa</em> da marca</h3><p class="rm-ajuda">Cole o Instagram, TikTok ou site. No perfil, eu acho os 3 vídeos que mais bombaram, transcrevo e analiso o tom de linguagem e o que faz viralizar.</p>
        <div class="rm-linha"><input type="url" data-url placeholder="instagram.com/marca, @marca, tiktok.com/@marca ou site" value="${esc((r.pesquisa && r.pesquisa.url) || "")}" style="flex:1;min-width:220px"><button class="btn btn-principal" data-pesquisar>Pesquisar</button></div>
        <details style="margin-top:8px" ${r._semApify ? "open" : ""}><summary style="font-size:12.5px;color:var(--suave);cursor:pointer">Ou cole os links dos 3 vídeos que mais bombaram</summary>
          <div class="rm-grade" style="margin-top:8px">${[0, 1, 2].map((i) => `<input type="url" data-vid="${i}" placeholder="Link do vídeo ${i + 1}">`).join("")}</div>
          <button class="btn" data-pesqvid style="margin-top:8px">Transcrever e analisar estes</button></details>
        ${an ? `<div class="rm-res" style="margin-top:12px"><b>Tom de linguagem:</b> ${esc(an.tom || "")}<br>${an.publico ? `<b>Fala com:</b> ${esc(an.publico)}<br>` : ""}<br>
          ${lista("Como a marca fala", an.linguagem)}${lista("Expressões da marca", an.expressoes)}${lista("Por que viralizou", an.porque_viralizou)}${lista("Ganchos usados", an.ganchos)}${lista("Formatos que funcionam", an.formatos)}${lista("Pra viralizar o seu", an.para_viralizar_o_seu)}${lista("Evitar", an.evitar)}
          ${(r.pesquisa.videos || []).length ? `<b>Vídeos analisados</b><ul>${r.pesquisa.videos.map((v) => `<li><a href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.link)}</a>${v.views ? ` · ${Number(v.views).toLocaleString("pt-BR")} views` : ""}${v.transcricao ? `<details><summary>Transcrição</summary>${esc(v.transcricao)}</details>` : " · sem fala transcrita"}</li>`).join("")}</ul>` : ""}</div>` : ""}
      </section>

      <section class="rm-bloco"><h3>3. <em>Briefing</em></h3><p class="rm-ajuda">Anexe (PDF, imagem, .txt), cole o link ou o texto. Eu puxo o que importa e preencho o roteiro; tudo vai para a aba Briefing do link do cliente.</p>
        <div class="rm-linha"><label class="btn">Anexar briefing<input type="file" accept=".pdf,image/*,.txt,.md,.csv" data-brfile hidden></label><input type="url" data-brlink placeholder="ou cole o link (Google Docs, Drive, PDF...)" style="flex:1;min-width:220px"></div>
        <div style="margin-top:8px">${area("briefing", "Texto do briefing", r.briefing, 110)}</div>
        <button class="btn btn-principal" data-extrair style="margin-top:8px">Extrair e preencher</button>
        ${r.briefing_campos ? `<small style="display:block;margin-top:6px;color:var(--verde)">Briefing lido: campos vazios preenchidos, do's e don'ts somados.</small>` : ""}
      </section>

      <section class="rm-bloco"><h3>4. <em>Roteiro</em></h3><p class="rm-ajuda">Tudo editável. É assim que a marca vê no link (tabela Cena | Áudio | Lettering | Referência).</p>
        <div class="rm-grade">${INFO_COMUM.map(([c, rot]) => inp(c, rot, k[c])).join("")}</div>
        <div class="rm-linha" style="margin:14px 0 8px">${k.blocos.map((x, i) => `<button class="btn${i === k.sel ? " btn-principal" : ""}" data-bloco="${i}">Roteiro ${String(i + 1).padStart(2, "0")}${x.nome ? " · " + esc(x.nome) : ""}</button>`).join("")}
          <button class="btn" data-maisb>+ Roteiro (ex.: Stories)</button>${k.blocos.length > 1 ? `<button class="btn" data-tirab title="Tirar este roteiro">Tirar este</button>` : ""}</div>
        <div class="rm-grade">${k.blocos.length > 1 ? `<label>Nome deste roteiro<input type="text" data-b="nome" value="${esc(b.nome)}" placeholder="Ex.: Reels"></label>` : ""}${INFO_BLOCO.map(([c, rot]) => `<label>${esc(rot)}<input type="text" data-b="${c}" value="${esc(b[c] || "")}"></label>`).join("")}</div>
        <div class="rm-grade" style="margin-top:10px">${["ideia", "noset"].map((c) => `<label>${c === "ideia" ? "Ideia do vídeo" : "No set"}<textarea data-b="${c}" style="min-height:90px">${esc(b[c] || "")}</textarea></label>`).join("")}</div>
        <h4 style="margin:16px 0 6px;font-size:13px">Ganchos (a marca escolhe um)</h4>
        <table class="rm-cenas"><thead><tr><th style="width:60px">#</th><th>Áudio (o que eu falo)</th><th>Imagem (o que aparece)</th><th style="width:40px"></th></tr></thead><tbody>
          ${b.ganchos.map((g, i) => `<tr><td data-r="#">Gancho ${i + 1}</td><td data-r="Áudio"><textarea data-g="${i}" data-f="fala">${esc(g.fala)}</textarea></td><td data-r="Imagem"><textarea data-g="${i}" data-f="imagem">${esc(g.imagem)}</textarea></td><td><button class="btn" data-tirag="${i}" title="Tirar">×</button></td></tr>`).join("")}
        </tbody></table><button class="btn" data-maisg style="margin-top:6px">+ Gancho</button>
        <h4 style="margin:16px 0 6px;font-size:13px">Cenas (depois do gancho)</h4>
        <div class="rm-tabela-rola"><table class="rm-cenas"><thead><tr><th style="width:120px">Cena</th><th>Áudio</th><th>Imagem</th><th>Lettering</th><th style="width:130px">Referência</th><th style="width:70px"></th></tr></thead><tbody>
          ${b.cenas.map((c, i) => `<tr><td data-r="Cena"><b>Cena ${i + 1}</b><input type="text" data-s="${i}" data-f="nome" value="${esc(c.nome)}" placeholder="Ex.: Problema"></td>
            ${["audio", "imagem", "lettering", "ref"].map((f) => `<td data-r="${{ audio: "Áudio", imagem: "Imagem", lettering: "Lettering", ref: "Referência" }[f]}"><textarea data-s="${i}" data-f="${f}">${esc(c[f])}</textarea></td>`).join("")}
            <td><div style="display:grid;gap:4px"><button class="btn" data-sobe="${i}" title="Subir">↑</button><button class="btn" data-tiras="${i}" title="Tirar">×</button></div></td></tr>`).join("")}
        </tbody></table></div><button class="btn" data-maiss style="margin-top:6px">+ Cena</button>
        <div class="rm-grade" style="margin-top:14px">${TEXTOS.slice(2, 5).map(([c, rot]) => `<label>${esc(rot)}<textarea data-b="${c}">${esc(b[c] || "")}</textarea></label>`).join("")}${TEXTOS.slice(5).map(([c, rot]) => area(c, rot, k[c])).join("")}</div>
      </section>

      <div class="rm-barra"><small>${r.job_id ? "" : "Escolha o job para mandar ao link do cliente."}</small>
        ${r.id ? `<button class="btn" data-excluir>Excluir</button>` : ""}
        <button class="btn" data-salvar>Salvar</button>
        <button class="btn" data-docs>${r.doc_tab ? "Atualizar aba no Docs" : "Criar aba no Docs"}</button>
        <button class="btn btn-principal" data-enviar>${r.envio_id ? "Mandar versão nova ao cliente" : "Enviar para o link do cliente"}</button></div>
    </div></div>`;
    ligarEditor(raiz);
  }
  function lerCampos(raiz) {
    const r = st.ed, k = r.campos;
    $$("[data-c]", raiz).forEach((e) => { if (e.dataset.c === "marca") r.marca = e.value.trim(); else if (e.dataset.c === "briefing") r.briefing = e.value; else k[e.dataset.c] = e.value; });
    const b = garantirBlocos(k);
    $$("[data-b]", raiz).forEach((e) => { b[e.dataset.b] = e.value; });
    $$("[data-g]", raiz).forEach((e) => { b.ganchos[+e.dataset.g][e.dataset.f] = e.value; });
    $$("[data-s]", raiz).forEach((e) => { b.cenas[+e.dataset.s][e.dataset.f] = e.value; });
    const j = $("[data-job]", raiz); r.job_id = j ? j.value : r.job_id;
    $$("[data-pal]", raiz).forEach((e) => { if (r.paleta) r.paleta[e.dataset.pal] = e.value; });
  }
  // (dez/2026, pedido da Mari) cada bloco do editor minimiza e abre; a escolha fica no aparelho
  const fechados = (() => { try { return JSON.parse(localStorage.getItem("rmFechados") || "{}") || {}; } catch (e) { return {}; } })();
  const guardarFechados = () => { try { localStorage.setItem("rmFechados", JSON.stringify(fechados)); } catch (e) { /* sem armazenamento */ } };
  function ligarMinimizar(raiz) {
    const secs = $$(".rm-bloco", raiz);
    const aplicar = (sec, f) => { sec.classList.toggle("rm-fechado", f); const b = sec.querySelector(".rm-min"); if (b) { b.setAttribute("aria-expanded", String(!f)); b.title = f ? "Abrir" : "Minimizar"; } };
    secs.forEach((sec, i) => {
      const h = sec.querySelector(":scope > h3");
      if (!h || sec.querySelector(":scope > .rm-cab")) return;
      const chave = "b" + i, cab = document.createElement("div");
      cab.className = "rm-cab"; h.before(cab); cab.appendChild(h);
      const bt = document.createElement("button"); bt.type = "button"; bt.className = "rm-min"; bt.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'; cab.appendChild(bt);
      cab.onclick = (e) => { if (e.target.closest("input,select,textarea,a")) return; const f = !sec.classList.contains("rm-fechado"); fechados[chave] = f; guardarFechados(); aplicar(sec, f); };
      aplicar(sec, !!fechados[chave]);
    });
  }
  function ligarEditor(raiz) {
    ligarMinimizar(raiz);
    $$("[data-pal]", raiz).forEach((e) => e.addEventListener("input", () => { const sm = e.parentElement.querySelector("small"); if (sm) sm.textContent = e.value; }));
    const re = () => { lerCampos(raiz); pintarEditor(); };
    const ocupado = async (b, txt, fn) => { const ant = b.textContent; b.disabled = true; b.textContent = txt; try { await fn(); } catch (e) { toast(e.message, true); } finally { b.disabled = false; b.textContent = ant; } };
    raiz.querySelector("[data-voltar]").onclick = async () => { await carregar(); pintarLista(); };
    raiz.querySelector("[data-job]").onchange = (e) => { const j = st.jobs.find((x) => x.id === e.target.value); lerCampos(raiz); if (j && !st.ed.marca) st.ed.marca = j.marca.split(/\s+[·|]\s+/)[0]; if (j && j.produto && !st.ed.campos.produto) st.ed.campos.produto = j.produto; pintarEditor(); };
    raiz.querySelector("[data-logo]").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { lerCampos(raiz); const x = await lerLogo(f); st.ed.logo = x.logo; st.ed.paleta = x.paleta; pintarEditor(); if (st.ed.marca) { await logoEmTudo(st.ed.marca, { logo: x.logo, paleta: x.paleta, manual: true }); toast("Logo trocada em todas as telas desta marca."); } else toast("Paleta tirada da logo. Ajuste as cores se quiser."); } catch (err) { toast(err.message, true); } };
    const bl = () => garantirBlocos(st.ed.campos);
    $$("[data-bloco]", raiz).forEach((x) => x.onclick = () => { lerCampos(raiz); st.ed.campos.sel = +x.dataset.bloco; pintarEditor(); });
    raiz.querySelector("[data-maisb]").onclick = () => { lerCampos(raiz); const k = st.ed.campos; k.blocos.push(blocoVazio(k.blocos.length === 1 ? "Stories" : "")); if (k.blocos.length === 2 && !k.blocos[0].nome) k.blocos[0].nome = "Reels"; k.sel = k.blocos.length - 1; pintarEditor(); };
    const tb = raiz.querySelector("[data-tirab]");
    if (tb) tb.onclick = async () => { const ok = window.painelDialogo ? await window.painelDialogo.confirmar("Tirar este roteiro (cenas e ganchos dele)?", { ok: "Tirar", perigo: true }) : true; if (!ok) return; lerCampos(raiz); const k = st.ed.campos; k.blocos.splice(k.sel, 1); k.sel = 0; pintarEditor(); };
    raiz.querySelector("[data-maisg]").onclick = () => { lerCampos(raiz); bl().ganchos.push({ fala: "", imagem: "" }); pintarEditor(); };
    raiz.querySelector("[data-maiss]").onclick = () => { lerCampos(raiz); bl().cenas.push({ nome: "", audio: "", imagem: "", lettering: "", ref: "" }); pintarEditor(); };
    $$("[data-tirag]", raiz).forEach((b) => b.onclick = () => { lerCampos(raiz); bl().ganchos.splice(+b.dataset.tirag, 1); pintarEditor(); });
    $$("[data-tiras]", raiz).forEach((b) => b.onclick = () => { lerCampos(raiz); bl().cenas.splice(+b.dataset.tiras, 1); pintarEditor(); });
    $$("[data-sobe]", raiz).forEach((b) => b.onclick = () => { const i = +b.dataset.sobe; if (!i) return; lerCampos(raiz); const c = bl().cenas; [c[i - 1], c[i]] = [c[i], c[i - 1]]; pintarEditor(); });
    const pesquisar = (body) => async () => { lerCampos(raiz);
      try { const d = await invocar("pesquisa-marca", body); st.ed.pesquisa = d; st.ed._semApify = false; if (d.aviso) toast(d.aviso, true); pintarEditor(); await salvar(true); }
      catch (e) { if (/^SEM_APIFY:/.test(e.message)) { st.ed._semApify = true; pintarEditor(); toast(e.message.slice(10), true); } else throw e; } };
    raiz.querySelector("[data-pesquisar]").onclick = (e) => { const url = $("[data-url]", raiz).value.trim(); if (!url) return toast("Cole o link da marca.", true); ocupado(e.target, "Pesquisando (até 2 min)...", pesquisar({ url })); };
    raiz.querySelector("[data-pesqvid]").onclick = (e) => { const videos = $$("[data-vid]", raiz).map((x) => x.value.trim()).filter(Boolean); if (!videos.length) return toast("Cole pelo menos um link.", true); ocupado(e.target, "Transcrevendo...", pesquisar({ videos, url: $("[data-url]", raiz).value.trim() })); };
    raiz.querySelector("[data-extrair]").onclick = (e) => ocupado(e.target, "Lendo o briefing...", async () => {
      lerCampos(raiz);
      const arq = $("[data-brfile]", raiz).files[0], link = $("[data-brlink]", raiz).value.trim();
      const body = {};
      if (arq) {
        if (/pdf$/i.test(arq.name)) { const x = await textoDoPdf(new Uint8Array(await arq.arrayBuffer())); body.texto = x.texto; if (x.imagens.length) body.imagens = x.imagens; }
        else if (/^image\//.test(arq.type)) body.imagens = [await reduzirImg(arq)];
        else body.texto = await arq.text();
        body.nome = arq.name;
      } else if (link) body.url = link;
      else if (st.ed.briefing.trim()) body.texto = st.ed.briefing;
      else throw new Error("Anexe, cole o link ou o texto do briefing.");
      let d = await invocar("ler-briefing", body);
      if (d.pdf) { const bin = Uint8Array.from(atob(d.pdf), (c) => c.charCodeAt(0)); const x = await textoDoPdf(bin); d = await invocar("ler-briefing", { texto: x.texto, imagens: x.imagens.length ? x.imagens : undefined, nome: d.nome }); }
      const texto = d.texto || body.texto || "";
      if (texto && !st.ed.briefing.includes(texto.slice(0, 80))) st.ed.briefing = (st.ed.briefing.trim() ? st.ed.briefing.trim() + "\n\n" : "") + (link ? `[Link: ${link}]\n` : "") + texto;
      st.ed.briefing_campos = d.campos || {};
      aplicarBriefing(st.ed, st.ed.briefing_campos);
      pintarEditor(); await salvar(true); toast("Briefing lido e roteiro preenchido.");
    });
    raiz.querySelector("[data-salvar]").onclick = (e) => ocupado(e.target, "Salvando...", async () => { lerCampos(raiz); await salvar(); toast("Roteiro salvo."); });
    raiz.querySelector("[data-enviar]").onclick = (e) => ocupado(e.target, "Enviando...", async () => { lerCampos(raiz); await enviarCliente(); });
    raiz.querySelector("[data-docs]").onclick = (e) => ocupado(e.target, "Mandando para o Docs...", async () => { lerCampos(raiz); await mandarDocs(); });
    const ex = raiz.querySelector("[data-excluir]");
    if (ex) ex.onclick = async () => {
      const ok = window.painelDialogo ? await window.painelDialogo.confirmar("Excluir este roteiro do painel? O que já foi para o link do cliente continua lá.", { ok: "Excluir", perigo: true }) : true;
      if (!ok) return; await banco().from("roteiros_marca").delete().eq("id", st.ed.id); await carregar(); pintarLista(); toast("Roteiro excluído.");
    };
  }

  async function salvar(quieto) {
    const r = st.ed;
    if (!r.marca) { if (quieto) return; throw new Error("Escreva o nome da marca."); }
    const linha = { marca: r.marca, job_id: r.job_id || null, logo: r.logo || null, paleta: r.paleta || null, pesquisa: r.pesquisa || null, briefing: r.briefing || null,
      briefing_campos: r.briefing_campos || null, campos: r.campos, doc_tab: r.doc_tab || null, envio_id: r.envio_id || null, atualizado_em: new Date().toISOString() };
    if (r.id) { const { error } = await banco().from("roteiros_marca").update(linha).eq("id", r.id); if (error) throw new Error(error.message); }
    else { const { data, error } = await banco().from("roteiros_marca").insert(linha).select("id").single(); if (error) throw new Error(error.message); r.id = data.id; }
  }

  // logo, paleta e briefing também no job (o aplicativo regrava o extra do link a partir do job e de logosMarcas)
  async function gravarNoApp(r) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const a = await lerAppState(); if (!a) return;
      const d = a.data || {};
      const k = chaveMarca(r.marca);
      if (r.logo || r.paleta) d.logosMarcas = window.MarcaLogo.trocar(d.logosMarcas, r.marca, { ...(r.logo ? { logo: r.logo, manual: true } : {}), ...(r.paleta ? { paleta: r.paleta } : {}) });
      const j = (d.jobs || []).find((x) => x.id === r.job_id);
      if (j) {
        const c = r.briefing_campos || {};
        if (r.briefing && !String(j.briefing || "").includes(r.briefing.slice(0, 80))) j.briefing = (String(j.briefing || "").trim() ? j.briefing.trim() + "\n\n" : "") + r.briefing;
        if (Object.keys(c).length) j.briefingAnalise = { ...(j.briefingAnalise || {}), campos: { ...((j.briefingAnalise || {}).campos || {}), ...c }, em: new Date().toISOString() };
        j.refsMarca = { ...(j.refsMarca || {}), pode: r.campos.pode || "", naoPode: r.campos.naoPode || "" };
        if (!j.obsMarca && c.resumo) j.obsMarca = juntar(c.resumo);
      }
      const { data: mud } = await banco().from("app_state").update({ data: d, updated_at: new Date().toISOString() }).eq("updated_at", a.updated_at).select("updated_at");
      if (mud && mud.length) return;
    }
  }

  async function enviarCliente() {
    const r = st.ed;
    if (!r.marca) throw new Error("Escreva o nome da marca.");
    if (!r.job_id) throw new Error("Escolha o job em UGC's & Publis para ligar ao link do cliente.");
    const { data: link } = await banco().from("aprovacao_links").select("job_id, extra, portal_marca_id").eq("job_id", r.job_id).maybeSingle();
    if (!link || !link.portal_marca_id) throw new Error("Este job ainda não tem Área do cliente. Crie o acesso da marca em Aprovações e volte aqui.");
    const conteudo = textoRoteiro(r);
    const { data: ult, error: erroUlt } = await banco().from("aprovacao_envios").select("id, versao, situacao").eq("job_id", r.job_id).eq("tipo", "roteiro").order("versao", { ascending: false }).limit(1);
    if (erroUlt) throw new Error("Não consegui conferir a última versão: " + erroUlt.message);
    const ant = ult && ult[0], versao = ((ant && ant.versao) || 0) + 1;
    // confirma sempre; avisa quando a marca já aprovou (tudo ou parte) ou quando a última versão saiu por outro caminho (Doc)
    let aprovou = !!ant && ant.situacao === "aprovado", msg = `Mandar a versão ${versao} do roteiro para a área da marca ${r.marca}?`;
    if (ant && !aprovou) { const { data: ap, error: erroAp } = await banco().from("aprovacao_eventos").select("id").eq("envio_id", ant.id).eq("tipo", "aprovado").limit(1); if (erroAp) throw new Error(erroAp.message); if (ap && ap.length) { aprovou = true; msg = `A marca já aprovou uma parte da versão ${ant.versao}. Se você mandar a versão ${versao}, ela vai precisar aprovar tudo de novo.`; } }
    else if (aprovou) msg = `A marca já aprovou a versão ${ant.versao}. Se você mandar a versão ${versao}, ela vai precisar aprovar de novo.`;
    if (ant && r.envio_id !== ant.id) msg += ` Atenção: a versão ${ant.versao} não saiu deste editor, então o texto daqui pode ser mais antigo que o dela.`;
    if (!window.painelDialogo || !(await window.painelDialogo.confirmar(msg, { ok: aprovou ? "Mandar mesmo assim" : "Mandar para a marca", perigo: aprovou }))) return;
    const { data: env, error } = await banco().from("aprovacao_envios").insert({ job_id: r.job_id, tipo: "roteiro", versao, titulo: r.campos.titulo || "Roteiro " + r.marca, conteudo, situacao: "enviado", enviado_em: new Date().toISOString() }).select("id").single();
    if (error) throw new Error("Não consegui mandar: " + error.message);
    r.envio_id = env.id;
    const c = r.briefing_campos || {}, ex = link.extra || {};
    const linhas = (t) => String(t || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const obs = [ex.obs, c.resumo ? "Resumo: " + juntar(c.resumo) : ""].filter(Boolean).join("\n\n").slice(0, 2000);
    await banco().from("aprovacao_links").update({ extra: { ...ex, ...(r.logo ? { logo: r.logo, logos: [r.logo] } : {}), ...(r.paleta ? { paleta: r.paleta } : {}), obs: ex.obs || obs,
      refs: { ...(ex.refs || {}), pode: linhas(r.campos.pode), naoPode: linhas(r.campos.naoPode) } } }).eq("job_id", r.job_id);
    await gravarNoApp(r).catch(() => null);
    await salvar(true);
    pintarEditor();
    toast(`Roteiro na Área do cliente (versão ${versao}). Copie o link e mande pra marca.`);
  }

  async function mandarDocs() {
    const r = st.ed;
    if (!r.marca) throw new Error("Escreva o nome da marca.");
    if (!window.painelGoogle || !(await window.painelGoogle.ligado())) throw new Error("A Ligação com o Google não está pronta. Veja em Ajustes > Notificações no celular.");
    const titulo = (r.marca + (r.campos.titulo ? " - " + r.campos.titulo : "")).slice(0, 90);
    let j;
    try { j = await window.painelGoogle.chamar("docAba", { doc: DOC_ID, titulo, texto: textoRoteiro(r), tab: r.doc_tab || "" }); }
    catch (e) { throw new Error(/desatualizado/.test(e.message) ? "O Apps Script ainda é o antigo. Cole o código novo (Ajustes > Notificações no celular > Ligação com o Google) e ligue o serviço Google Docs API." : e.message); }
    r.doc_tab = j.tab || r.doc_tab;
    await salvar(true); pintarEditor();
    toast(r.doc_tab ? "Aba no Docs pronta." : "Texto mandado ao Docs.");
  }

  async function abrir() {
    estilos();
    if (st.ed) return pintarEditor();
    $("#aba-roteirosmarca").innerHTML = `<div class="rm"><div class="rm-vazio">Carregando roteiros...</div></div>`;
    if (await carregar()) pintarLista();
  }
  document.addEventListener("painel:aba", (e) => { if (e.detail === "roteirosmarca") abrir(); });
  if (location.hash === "#roteirosmarca") setTimeout(() => document.dispatchEvent(new CustomEvent("painel:aba", { detail: "roteirosmarca" })), 700);
  window.painelRoteirosMarca = { abrir, textoRoteiro, camposDoTexto };
})();
