// =========================================================
// APROVAÇÕES > GRAVAÇÃO (#gravacao, 18/12/2026, pedido da Mari): roteiro aprovado pela marca entra aqui sozinho,
// com um check para a cena e outro para a fala. Lê aprovacao_envios/aprovacao_eventos direto do banco (nunca passa pelo
// /cliente/, então não conta como "marca abriu"). Aprovação parcial: só as partes aprovadas aparecem para gravar.
// Checks em configuracoes, chave "gravacao_<id do envio>" = {marcas: {"c:0:1": 1}, feito: true}.
// (18/12/2026) Jobs sem aprovação de roteiro (marcados "sem aprovação" ou fechados pela MIS) entram direto a partir do
// roteiro salvo em Roteiros para marcas (roteiros_marca), sem fingir aprovação da marca. Chave "gravacao_rm:<id>".
// =========================================================
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tem = (t) => { const x = String(t || "").trim(); return x && !/^[-–—.]+$/.test(x) ? x : ""; };
  const st = { itens: [], aberto: null, feitos: false, pend: {}, fila: Promise.resolve() };
  const toast = (m, erro) => { const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.toggle("erro", !!erro); t.classList.add("visivel"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("visivel"), 3800); };

  const css = `
  #aba-gravacao>.mb-ferramentas-secoes{display:none}
  .gv{max-width:980px;margin:0 auto;padding:6px 4px 70px;--gv-m:#5a3e2e;--gv-c:#f6eddf;--gv-c2:#efe4d3;--gv-g:#fceea8}
  .gv em{font-style:italic;font-weight:800;background:linear-gradient(transparent 55%,var(--gv-g) 55%);padding:0 .08em}
  .gv h2,.gv h3,.gv .gv-nome{font-family:"Playfair Display",serif;font-weight:400;color:var(--gv-m);margin:0}
  .gv h2{font-size:30px;line-height:1.15}.gv h3{font-size:23px;margin:30px 0 14px}
  .gv-topo{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:20px}
  .gv-pil{border:0;border-radius:999px;background:var(--gv-c2);color:var(--gv-m);font:inherit;font-size:13.5px;font-weight:600;padding:10px 18px;cursor:pointer}
  .gv-pil.forte{background:var(--gv-m);color:#fff}
  .gv-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:16px}
  .gv-item{display:flex;flex-direction:column;gap:16px;text-align:left;background:#fffdf8;border:1px solid var(--linha);border-radius:24px;padding:22px;cursor:pointer;font:inherit;color:var(--texto);transition:transform .18s,box-shadow .18s}
  .gv-item:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgba(90,62,46,.12)}
  .gv-linha{display:flex;gap:14px;align-items:center}.gv-linha>div{flex:1;min-width:0}
  .gv-logo{width:56px;height:56px;border-radius:18px;border:1px solid var(--linha);background:#fff center/78% no-repeat;flex:none;display:grid;place-items:center;font-family:"Playfair Display",serif;font-size:24px;color:var(--gv-m)}
  .gv .gv-nome{font-size:21px;line-height:1.2}
  .gv-sub{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--suave);font-size:13px;line-height:1.4;margin-top:3px}
  .gv-tags{display:flex;gap:6px;flex-wrap:wrap}.gv-tag{border-radius:999px;background:var(--gv-c);color:var(--gv-m);font-size:12px;font-weight:600;padding:5px 11px}.gv-tag.esp{background:none;border:1px dashed #cdb69b}
  .gv-pe{display:flex;justify-content:space-between;font-size:13px;font-weight:600;color:var(--gv-m);margin-bottom:8px}
  .gv-barra{height:9px;border-radius:9px;background:var(--gv-c2);overflow:hidden}.gv-barra i{display:block;height:100%;border-radius:9px;background:var(--gv-m);transition:width .3s}
  .gv-cab{position:sticky;top:8px;z-index:3;background:#fffdf8;border:1px solid var(--linha);border-radius:24px;padding:16px 20px;margin-bottom:18px;box-shadow:0 8px 22px rgba(90,62,46,.08)}
  .gv-anel{--p:0;width:62px;height:62px;border-radius:50%;flex:none;display:grid;place-items:center;background:radial-gradient(#fffdf8 60%,transparent 62%),conic-gradient(var(--gv-m) calc(var(--p)*1%),var(--gv-c2) 0);font-size:14px;font-weight:700;color:var(--gv-m)}
  .gv-aviso{background:var(--gv-c);border-left:4px solid #c19a6b;color:var(--gv-m);border-radius:14px;padding:12px 16px;font-size:13.5px;line-height:1.5;margin:0 0 16px}
  .gv-cena{display:grid;grid-template-columns:46px 1fr;gap:4px 16px;background:#fffdf8;border:1px solid var(--linha);border-radius:24px;padding:22px;margin-bottom:14px;transition:background .2s}
  .gv-n{width:46px;height:46px;border-radius:50%;background:var(--gv-c2);color:var(--gv-m);display:grid;place-items:center;font-family:"Playfair Display",serif;font-size:20px;font-weight:700}
  .gv-cena h4{margin:0;align-self:center;font-size:13px;letter-spacing:.06em;text-transform:uppercase;font-weight:600;color:#8a634b}
  .gv-corpo{grid-column:2;min-width:0}
  .gv-fala{font-size:21px;line-height:1.5;font-weight:500;color:#3d2b20;margin:8px 0 16px;white-space:pre-line}
  .gv-dets{display:grid;gap:10px;background:var(--gv-c);border-radius:16px;padding:14px 16px;margin:8px 0 0}
  .gv-det{display:grid;grid-template-columns:88px 1fr;gap:10px;font-size:14px;line-height:1.5;margin:0;white-space:pre-line;overflow-wrap:anywhere}.gv-det b{font-size:12px;font-weight:600;color:#8a634b;padding-top:2px}
  .gv-checks{display:flex;gap:10px;margin-top:16px}
  .gv-check{flex:1;max-width:230px;min-height:50px;display:flex;align-items:center;justify-content:center;gap:10px;border:1.5px solid #d9c5ab;border-radius:999px;background:#fff;font:inherit;font-size:14px;font-weight:600;color:var(--gv-m);cursor:pointer;transition:.15s}
  .gv-check i{width:22px;height:22px;border-radius:50%;border:1.5px solid #c19a6b;display:grid;place-items:center;flex:none}.gv-check svg{width:13px;opacity:0}
  .gv-check[aria-pressed=true]{background:var(--verde-suave);border-color:var(--verde);color:var(--verde)}
  .gv-check[aria-pressed=true] i{background:var(--verde);border-color:var(--verde);color:#fff}.gv-check[aria-pressed=true] svg{opacity:1}
  .gv-cena.ok{background:#fbf5e6}.gv-cena.ok .gv-n{background:var(--verde);color:#fff}.gv-cena.ok .gv-fala,.gv-cena.ok .gv-dets{opacity:.5}
  .gv-vazio{padding:56px 24px;text-align:center;color:var(--suave);background:#fffdf8;border:1px dashed #cdb69b;border-radius:24px}
  .gv details{margin-top:20px;font-size:13.5px;color:var(--suave)}.gv summary{cursor:pointer;font-weight:600;color:var(--gv-m)}.gv details pre{white-space:pre-wrap;font:inherit;line-height:1.6}
  @media (max-width:700px){.gv h2{font-size:26px}.gv-grade{grid-template-columns:1fr}.gv-cena{padding:18px 16px;grid-template-columns:40px 1fr;gap:4px 12px}.gv-n{width:40px;height:40px;font-size:18px}.gv-corpo{grid-column:1/-1}.gv-det{grid-template-columns:1fr;gap:0}.gv-check{max-width:none;padding:0 8px}.gv-cab{top:64px;padding:12px 14px}.gv-cab .gv-logo{display:none}}
  `;
  function estilos() { if ($("#gv-css")) return; const s = document.createElement("style"); s.id = "gv-css"; s.textContent = css; document.head.appendChild(s); }

  async function carregar() {
    const b = window.banco, ler = async (q) => { const { data, error } = await q; if (error) throw error; return data || []; };
    const [links, envs, evs, cfg, app, rmar] = await Promise.all([
      ler(b.from("aprovacao_links").select("job_id, marca, produto, extra")),
      ler(b.from("aprovacao_envios").select("id, job_id, versao, titulo, situacao, conteudo, enviado_em").eq("tipo", "roteiro").order("enviado_em", { ascending: true })),
      ler(b.from("aprovacao_eventos").select("envio_id, parte, gancho, criado_em").eq("tipo", "aprovado")),
      ler(b.from("configuracoes").select("chave, valor").like("chave", "gravacao_%")),
      ler(b.from("app_state").select("logos:data->logosMarcas, jobs:data->jobs").limit(1)),
      ler(b.from("roteiros_marca").select("id, marca, job_id, campos, atualizado_em").not("job_id", "is", null).order("atualizado_em", { ascending: false })),
    ]);
    st.logos = (app[0] && app[0].logos) || {};
    const porJob = {}, ultimo = {};
    envs.forEach((e) => {
      ultimo[e.job_id] = e;
      if (e.situacao === "aprovado" || evs.some((x) => x.envio_id === e.id)) porJob[e.job_id] = e; // a aprovada mais nova
    });
    st.itens = Object.values(porJob).map((e) => {
      const l = links.find((x) => x.job_id === e.job_id) || {}, ap = evs.filter((x) => x.envio_id === e.id);
      const blocos = window.painelRoteirosMarca.camposDoTexto(e.conteudo).blocos.map((x, i) => {
        const ev = ap.filter((y) => String(y.parte || "1") === String(i + 1)).pop();
        return { i, nome: x.nome, gancho: (ev && ev.gancho) || "", ganchos: (x.ganchos || []).filter((g) => tem(g.fala)), cenas: (x.cenas || []).filter((c) => tem(c.audio) || tem(c.imagem) || tem(c.lettering)), noset: x.noset, aprovado: e.situacao === "aprovado" || !!ev };
      });
      const c = cfg.find((x) => x.chave === "gravacao_" + e.id); let g = {};
      try { g = JSON.parse((c && c.valor) || "{}") || {}; } catch (_) { g = {}; }
      const it = { id: e.id, marca: l.marca || "Sem marca", titulo: tem(e.titulo) || l.produto || "Roteiro", versao: e.versao, texto: e.conteudo, blocos,
        marcas: g.marcas || {}, feito: !!g.feito, nova: ultimo[e.job_id].id !== e.id ? ultimo[e.job_id].versao : 0, em: e.enviado_em };
      // mudança feita aqui que ainda não chegou no banco continua valendo
      const p = st.pend[e.id]; if (p) aplicar(it, p);
      return it;
    });
    // jobs sem aprovação de roteiro: o roteiro mais novo de cada job em Roteiros para marcas já vai pra gravação
    const jobs = (app[0] && app[0].jobs) || [], ja = new Set(Object.keys(porJob)), vistos = new Set();
    const semAprov = (j) => !!((j.prazosEscopo && j.prazosEscopo.semAprovRoteiro) || ((j.entregaveis && j.entregaveis.videos) || []).some((v) => v.semAprovRoteiro)
      || (j.plataformasFechamento || []).includes("MIS") || j.origemPlataformaPrincipal === "MIS");
    const entregue = (j) => { const vs = (j.entregaveis && j.entregaveis.videos) || []; return vs.length > 0 && vs.every((v) => v.concluido); };
    rmar.forEach((r) => {
      if (ja.has(r.job_id) || vistos.has(r.job_id)) return; vistos.add(r.job_id);
      const j = jobs.find((x) => x.id === r.job_id); if (!j || !semAprov(j) || entregue(j)) return;
      const k = r.campos || {}, bs = Array.isArray(k.blocos) ? k.blocos : [];
      const blocos = bs.map((x, i) => ({ i, nome: x.nome, gancho: "", ganchos: (x.ganchos || []).filter((g) => tem(g.fala)), cenas: (x.cenas || []).filter((c) => tem(c.audio) || tem(c.imagem) || tem(c.lettering)), noset: x.noset, aprovado: true }));
      if (!blocos.length) return;
      const id = "rm:" + r.id, c = cfg.find((x) => x.chave === "gravacao_" + id); let g = {};
      try { g = JSON.parse((c && c.valor) || "{}") || {}; } catch (_) { g = {}; }
      let texto = ""; try { texto = window.painelRoteirosMarca.textoRoteiro({ marca: r.marca, campos: JSON.parse(JSON.stringify(k)) }); } catch (_) { texto = ""; }
      const it = { id, marca: r.marca || "Sem marca", titulo: tem(k.titulo) || "Roteiro", versao: 0, semAprov: true, texto, blocos, marcas: g.marcas || {}, feito: !!g.feito, nova: 0, em: r.atualizado_em };
      const p = st.pend[id]; if (p) aplicar(it, p);
      st.itens.push(it);
    });
    st.itens.sort((a, z) => (a.em < z.em ? 1 : -1));
  }
  function aplicar(alvo, p) {
    Object.entries(p.marcas || {}).forEach(([k, v]) => { if (v) alvo.marcas[k] = 1; else delete alvo.marcas[k]; });
    if ("feito" in p) alvo.feito = p.feito;
  }

  // cada toque grava só o que mudou, por cima do que está no banco (celular e computador não se apagam)
  function gravar(id) {
    st.fila = st.fila.then(async () => {
      const p = st.pend[id]; if (!p) return;
      delete st.pend[id];
      try {
        const chave = "gravacao_" + id;
        const { data, error } = await window.banco.from("configuracoes").select("valor").eq("chave", chave).maybeSingle(); if (error) throw error;
        let g = {}; try { g = JSON.parse((data && data.valor) || "{}") || {}; } catch (_) { g = {}; }
        g.marcas = g.marcas || {}; aplicar(g, p);
        const r = await window.banco.from("configuracoes").upsert({ chave, valor: JSON.stringify(g), updated_at: new Date().toISOString() }, { onConflict: "chave" });
        if (r.error) throw r.error;
      } catch (e) {
        const n = st.pend[id] || {}; st.pend[id] = { ...p, ...n, marcas: { ...(p.marcas || {}), ...(n.marcas || {}) } };
        toast("Sem conexão: este check ainda não foi salvo. Toque em outro para tentar de novo.", true);
      }
    });
  }
  function mudar(it, p) {
    const a = st.pend[it.id] || {};
    st.pend[it.id] = { ...a, ...p, marcas: { ...(a.marcas || {}), ...(p.marcas || {}) } };
    aplicar(it, p); gravar(it.id);
  }

  const ganchosDe = (b) => (b.gancho ? [{ ...(b.ganchos.find((g) => b.gancho.includes(g.fala) || g.fala.includes(b.gancho)) || {}), fala: b.gancho }] : b.ganchos);
  // cartões para gravar de um bloco: [chave, título, fala, imagem, lettering, referência]
  const cartoes = (b) => [
    ...ganchosDe(b).map((g, i, t) => ({ k: `g${b.i}:${i}`, t: b.gancho ? "Gancho escolhido pela marca" : t.length > 1 ? `Gancho ${i + 1}` : "Gancho", fala: tem(g.fala), img: tem(g.imagem) })),
    ...b.cenas.map((c, i) => ({ k: `${b.i}:${i}`, t: `Cena ${i + 1}${tem(c.nome) ? " · " + c.nome : ""}`, fala: tem(c.audio), img: tem(c.imagem), let: tem(c.lettering), ref: tem(c.ref) })),
  ];
  const chaves = (c) => [`c:${c.k}`, ...(c.fala ? [`f:${c.k}`] : [])];
  function conta(it) {
    const cs = it.blocos.filter((b) => b.aprovado).flatMap(cartoes);
    const ok = cs.filter((c) => chaves(c).every((k) => it.marcas[k])).length;
    return { ok, total: cs.length, pct: cs.length ? Math.round((ok / cs.length) * 100) : 0 };
  }

  function pintar() { const it = st.itens.find((x) => x.id === st.aberto); if (it) pintarRoteiro(it); else pintarLista(); }
  const inicial = (it) => (esc(it.marca.trim().charAt(0).toUpperCase()));
  const porLogo = (el, it) => window.MarcaLogo.porFundo(el, it.marca, st.logos);
  function pintarLista() {
    const raiz = $("#aba-gravacao"), vis = st.itens.filter((x) => x.feito === st.feitos), n = st.itens.filter((x) => x.feito).length;
    raiz.innerHTML = `<div class="gv"><div class="gv-topo"><h2>${st.feitos ? "Já <em>gravados</em>" : "Hora de <em>gravar</em>"}</h2>
      <button type="button" class="gv-pil" data-feitos>${st.feitos ? "← Para gravar" : `Já gravados · ${n}`}</button></div>
      ${vis.length ? `<div class="gv-grade">${vis.map((it) => { const c = conta(it), esp = it.blocos.filter((b) => !b.aprovado).length; return `<button type="button" class="gv-item" data-it="${it.id}"><div class="gv-linha"><span class="gv-logo">${inicial(it)}</span><div><span class="gv-nome">${esc(it.marca)}</span><span class="gv-sub">${esc(it.titulo)}</span></div></div>
        <div class="gv-tags"><span class="gv-tag">${it.semAprov ? "Sem aprovação da marca" : esp ? `${it.blocos.length - esp} aprovado${it.blocos.length - esp > 1 ? "s" : ""}` : `Versão ${it.versao} aprovada`}</span>${esp ? `<span class="gv-tag esp">${esp} em aprovação</span>` : ""}${it.nova ? `<span class="gv-tag esp">Versão ${it.nova} em aprovação</span>` : ""}</div>
        <div style="margin-top:auto"><div class="gv-pe"><span>${c.ok} de ${c.total} gravados</span><span>${c.ok ? "Continuar" : "Começar"} →</span></div><div class="gv-barra"><i style="width:${c.pct}%"></i></div></div></button>`; }).join("")}</div>` : `<div class="gv-vazio">${st.feitos ? "Nenhum roteiro gravado ainda." : "Nenhum roteiro esperando gravação. Quando a marca aprovar, ele aparece aqui."}</div>`}</div>`;
    $$("[data-it]", raiz).forEach((b) => {
      const it = st.itens.find((x) => String(x.id) === b.dataset.it); porLogo($(".gv-logo", b), it);
      b.onclick = () => { st.aberto = it.id; pintar(); (window.painelRolarTopo ? window.painelRolarTopo() : window.scrollTo(0, 0)); };
    });
    $("[data-feitos]", raiz).onclick = () => { st.feitos = !st.feitos; pintar(); };
  }
  function progresso(raiz, it) { const c = conta(it); $("[data-num]", raiz).textContent = `${c.ok} de ${c.total} gravados`; const a = $(".gv-anel", raiz); a.textContent = c.pct + "%"; a.style.setProperty("--p", c.pct); }
  function pintarRoteiro(it) {
    const raiz = $("#aba-gravacao"), varios = it.blocos.length > 1;
    const bt = (k, t) => `<button type="button" class="gv-check" data-k="${k}" aria-pressed="${!!it.marcas[k]}"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l6 6L20 6"/></svg></i>${t}</button>`;
    const det = (r, v) => (v ? `<p class="gv-det"><b>${r}</b><span>${esc(v)}</span></p>` : "");
    const cartao = (c) => { const n = c.k[0] === "g" ? "G" : +c.k.split(":")[1] + 1, dets = det("Imagem", c.img) + det("Lettering", c.let) + det("Referência", c.ref);
      return `<article class="gv-cena${chaves(c).every((k) => it.marcas[k]) ? " ok" : ""}"><span class="gv-n">${n}</span><h4>${esc(c.t)}</h4><div class="gv-corpo">${c.fala ? `<p class="gv-fala">${esc(c.fala)}</p>` : ""}${dets ? `<div class="gv-dets">${dets}</div>` : ""}
        <div class="gv-checks">${bt("c:" + c.k, "Cena")}${c.fala ? bt("f:" + c.k, "Fala") : ""}</div></div></article>`; };
    raiz.innerHTML = `<div class="gv"><div class="gv-topo"><button type="button" class="gv-pil" data-voltar>← Roteiros</button><button type="button" class="gv-pil forte" data-fim>${it.feito ? "Voltar para gravar" : "Concluir gravação"}</button></div>
      <div class="gv-cab gv-linha"><span class="gv-logo">${inicial(it)}</span><div><span class="gv-nome">${esc(it.marca)}</span><span class="gv-sub">${esc(it.titulo)}</span><small data-num style="color:#8a634b;font-weight:600"></small></div><span class="gv-anel"></span></div>
      ${it.nova ? `<p class="gv-aviso">Esta é a versão ${it.versao}, aprovada. A versão ${it.nova} já foi enviada e ainda espera a marca aprovar: confira antes de gravar.</p>` : ""}
      ${it.blocos.map((b) => `${varios ? `<h3>Roteiro ${b.i + 1}${tem(b.nome) ? ` · <em>${esc(b.nome)}</em>` : ""}</h3>` : ""}${!b.aprovado ? `<p class="gv-aviso">Ainda em aprovação. Ele aparece aqui quando a marca aprovar.</p>` : `${tem(b.noset) ? `<p class="gv-aviso"><b>No set:</b> ${esc(b.noset)}</p>` : ""}${cartoes(b).map(cartao).join("")}`}`).join("")}
      <details><summary>Ver o roteiro completo</summary><pre>${esc(it.texto)}</pre></details></div>`;
    porLogo($(".gv-logo", raiz), it);
    progresso(raiz, it);
    $("[data-voltar]", raiz).onclick = () => { st.aberto = null; pintar(); };
    $("[data-fim]", raiz).onclick = () => { mudar(it, { feito: !it.feito }); st.aberto = null; pintar(); toast(it.feito ? "Gravação concluída. Está em Já gravados." : "Voltou para a lista de gravar."); };
    $$("[data-k]", raiz).forEach((b) => b.onclick = () => {
      const v = !it.marcas[b.dataset.k]; mudar(it, { marcas: { [b.dataset.k]: v } }); b.setAttribute("aria-pressed", v);
      const art = b.closest(".gv-cena"); art.classList.toggle("ok", $$("[data-k]", art).every((x) => x.getAttribute("aria-pressed") === "true")); progresso(raiz, it);
    });
  }

  async function abrir() {
    estilos();
    const raiz = $("#aba-gravacao"); if (!raiz) return;
    if (!st.itens.length) raiz.innerHTML = `<div class="gv"><div class="gv-vazio">Carregando roteiros aprovados...</div></div>`;
    try { await st.fila; await carregar(); pintar(); }
    catch (e) { raiz.innerHTML = `<div class="gv"><div class="gv-vazio">Não consegui carregar: ${esc(e.message || e)}</div></div>`; }
  }
  document.addEventListener("painel:aba", (e) => { if (e.detail === "gravacao") abrir(); });
  if (location.hash === "#gravacao") setTimeout(() => document.dispatchEvent(new CustomEvent("painel:aba", { detail: "gravacao" })), 700);
})();
