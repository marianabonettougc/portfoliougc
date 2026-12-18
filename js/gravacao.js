// =========================================================
// APROVAÇÕES > GRAVAÇÃO (#gravacao, 18/12/2026, pedido da Mari): roteiro aprovado pela marca entra aqui sozinho,
// com um check para a cena e outro para a fala. Lê aprovacao_envios/aprovacao_eventos direto do banco (nunca passa pelo
// /cliente/, então não conta como "marca abriu"). Aprovação parcial: só as partes aprovadas aparecem para gravar.
// Checks em configuracoes, chave "gravacao_<id do envio>" = {marcas: {"c:0:1": 1}, feito: true}.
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
  .gv{max-width:820px;margin:0 auto;padding:8px 4px 60px}
  .gv-topo{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:14px}
  .gv-topo p{margin:0;color:var(--suave);font-size:13px}
  .gv-item{display:flex;gap:14px;align-items:center;width:100%;text-align:left;background:var(--cartao);border:1px solid var(--linha);border-radius:14px;padding:14px 16px;margin-bottom:10px;cursor:pointer;font:inherit;color:var(--texto)}
  .gv-item:hover{background:var(--principal-suave)}
  .gv-logo{width:42px;height:42px;border-radius:50%;border:1px solid var(--linha);background:var(--bege) center/contain no-repeat;flex:none}
  .gv-item>div{flex:1;min-width:0}.gv-item b,.gv-item small{display:block}.gv-item small{color:var(--suave);font-size:12.5px}
  .gv-barra{height:6px;border-radius:9px;background:var(--bege);overflow:hidden;margin-top:8px}.gv-barra i{display:block;height:100%;background:var(--principal);transition:width .2s}
  .gv-aviso{background:#f7ecc9;color:#7a5a12;border-radius:12px;padding:10px 14px;font-size:13px;margin:0 0 12px}
  .gv-cab{position:sticky;top:0;z-index:3;background:var(--cartao);border:1px solid var(--linha);border-radius:14px;padding:12px 16px;margin-bottom:14px}
  .gv h3{font-family:"DM Serif Display",serif;font-weight:400;color:#705548;font-size:22px;margin:18px 0 8px}
  .gv-cena{background:var(--cartao);border:1px solid var(--linha);border-radius:14px;padding:16px 18px;margin-bottom:12px}
  .gv-cena.ok{opacity:.6}.gv-cena h4{margin:0 0 8px;font-size:14px;color:var(--principal)}
  .gv-fala{font-size:20px;line-height:1.45;margin:0 0 10px;white-space:pre-line}
  .gv-det{font-size:14px;line-height:1.5;margin:0 0 6px;white-space:pre-line}.gv-det b{color:var(--principal)}
  .gv-checks{display:flex;gap:8px;margin-top:12px}
  .gv-check{flex:1;min-height:46px;border:1px solid var(--linha-forte);border-radius:12px;background:#fff;font:inherit;font-size:14px;font-weight:600;color:var(--texto);cursor:pointer}
  .gv-check[aria-pressed=true]{background:var(--verde-suave);border-color:var(--verde);color:var(--verde)}
  .gv-vazio{padding:40px;text-align:center;color:var(--suave);background:var(--cartao);border:1px solid var(--linha);border-radius:14px}
  .gv details{margin-top:16px;font-size:13.5px}.gv details pre{white-space:pre-wrap;font:inherit}
  `;
  function estilos() { if ($("#gv-css")) return; const s = document.createElement("style"); s.id = "gv-css"; s.textContent = css; document.head.appendChild(s); }

  async function carregar() {
    const b = window.banco, ler = async (q) => { const { data, error } = await q; if (error) throw error; return data || []; };
    const [links, envs, evs, cfg] = await Promise.all([
      ler(b.from("aprovacao_links").select("job_id, marca, produto, extra")),
      ler(b.from("aprovacao_envios").select("id, job_id, versao, titulo, situacao, conteudo, enviado_em").eq("tipo", "roteiro").order("enviado_em", { ascending: true })),
      ler(b.from("aprovacao_eventos").select("envio_id, parte, gancho, criado_em").eq("tipo", "aprovado")),
      ler(b.from("configuracoes").select("chave, valor").like("chave", "gravacao_%")),
    ]);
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
      const it = { id: e.id, marca: l.marca || "Sem marca", titulo: tem(e.titulo) || l.produto || "Roteiro", versao: e.versao, texto: e.conteudo, logo: (l.extra || {}).logo || "", blocos,
        marcas: g.marcas || {}, feito: !!g.feito, nova: ultimo[e.job_id].id !== e.id ? ultimo[e.job_id].versao : 0, em: e.enviado_em };
      // mudança feita aqui que ainda não chegou no banco continua valendo
      const p = st.pend[e.id]; if (p) aplicar(it, p);
      return it;
    }).sort((a, z) => (a.em < z.em ? 1 : -1));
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
  function pintarLista() {
    const raiz = $("#aba-gravacao"), vis = st.itens.filter((x) => x.feito === st.feitos), n = st.itens.filter((x) => x.feito).length;
    raiz.innerHTML = `<div class="gv"><div class="gv-topo"><p>Os roteiros aprovados entram aqui sozinhos. Abrir por aqui nunca conta como a marca abriu.</p>
      <button class="btn" data-feitos>${st.feitos ? "← Para gravar" : `Já gravados (${n})`}</button></div>
      ${vis.map((it) => { const c = conta(it), esp = it.blocos.filter((b) => !b.aprovado).length; return `<button type="button" class="gv-item" data-it="${it.id}"><span class="gv-logo"></span><div><b>${esc(it.marca)}</b><small>${esc(it.titulo)} · versão ${it.versao}</small>
        <small>${c.ok} de ${c.total} gravados${esp ? ` · ${esp} roteiro${esp > 1 ? "s" : ""} ainda em aprovação` : ""}${it.nova ? ` · versão ${it.nova} em aprovação` : ""}</small><div class="gv-barra"><i style="width:${c.pct}%"></i></div></div></button>`; }).join("") || `<div class="gv-vazio">${st.feitos ? "Nenhum roteiro gravado ainda." : "Nenhum roteiro aprovado esperando gravação."}</div>`}</div>`;
    $$("[data-it]", raiz).forEach((b) => {
      const it = st.itens.find((x) => x.id === +b.dataset.it); if (it.logo) $(".gv-logo", b).style.backgroundImage = `url(${JSON.stringify(it.logo)})`;
      b.onclick = () => { st.aberto = it.id; pintar(); window.scrollTo(0, 0); };
    });
    $("[data-feitos]", raiz).onclick = () => { st.feitos = !st.feitos; pintar(); };
  }
  function progresso(raiz, it) { const c = conta(it); $("[data-num]", raiz).textContent = `${c.ok} de ${c.total} gravados`; $(".gv-barra i", raiz).style.width = c.pct + "%"; }
  function pintarRoteiro(it) {
    const raiz = $("#aba-gravacao"), varios = it.blocos.length > 1;
    const bt = (k, t) => `<button type="button" class="gv-check" data-k="${k}" aria-pressed="${!!it.marcas[k]}">${t}</button>`;
    raiz.innerHTML = `<div class="gv"><div class="gv-topo"><button class="btn" data-voltar>← Voltar</button><button class="btn btn-principal" data-fim>${it.feito ? "Voltar para gravar" : "Concluir gravação"}</button></div>
      <div class="gv-cab"><b>${esc(it.marca)}</b> · ${esc(it.titulo)} <small data-num></small><div class="gv-barra"><i></i></div></div>
      ${it.nova ? `<p class="gv-aviso">Esta é a versão ${it.versao}, aprovada. A versão ${it.nova} já foi enviada e ainda espera a marca aprovar: confira antes de gravar.</p>` : ""}
      ${it.blocos.map((b) => `${varios ? `<h3>Roteiro ${b.i + 1}${tem(b.nome) ? " · " + esc(b.nome) : ""}</h3>` : ""}${!b.aprovado ? `<p class="gv-aviso">Ainda em aprovação. Ele aparece aqui quando a marca aprovar.</p>` : `
        ${tem(b.noset) ? `<p class="gv-det"><b>No set:</b> ${esc(b.noset)}</p>` : ""}
        ${cartoes(b).map((c) => `<article class="gv-cena${chaves(c).every((k) => it.marcas[k]) ? " ok" : ""}"><h4>${esc(c.t)}</h4>${c.fala ? `<p class="gv-fala">${esc(c.fala)}</p>` : ""}
          ${c.img ? `<p class="gv-det"><b>Imagem:</b> ${esc(c.img)}</p>` : ""}${c.let ? `<p class="gv-det"><b>Lettering:</b> ${esc(c.let)}</p>` : ""}${c.ref ? `<p class="gv-det"><b>Referência:</b> ${esc(c.ref)}</p>` : ""}
          <div class="gv-checks">${bt("c:" + c.k, "🎬 Cena gravada")}${c.fala ? bt("f:" + c.k, "🎙️ Fala gravada") : ""}</div></article>`).join("")}`}`).join("")}
      <details><summary>Ver o roteiro completo</summary><pre>${esc(it.texto)}</pre></details></div>`;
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
