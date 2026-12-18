/* MD · Marketplaces: mostra o roteiro das meninas em abas e cores, em vez de um texto corrido.
   window.MDRoteiro.html(texto) lê o formato do montarTexto da função md-marketplaces (FORMATO:, TELA 1:, FALA:...)
   e devolve "" quando o texto não é um roteiro (a tela usa o texto simples). Usado no app delas (md-app.js)
   e no painel (md-crm.js). O texto guardado no banco não muda. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const links = (t) => esc(t).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  const CHAVE = /^(FORMATO|PAPEL NA SEMANA|ESTRATÉGIA|PRODUTO|DOR QUE RESOLVE|PARA QUEM É|BENEFÍCIO|(?:TELA|CENA) \d+|FALA|TEXTO NA TELA|INTERAÇÃO|REFERÊNCIA DE CONTEÚDO|O QUE APROVEITAR|ANTES DE POSTAR)\s*(?::\s*(.*))?$/;

  function ler(texto) {
    const r = { campos: {}, cenas: [], solto: [] };
    let alvo = null;
    const soma = (o, k, v) => { o[k] = o[k] ? o[k] + (v ? "\n" + v : "") : v; };
    for (const bruta of String(texto || "").split("\n")) {
      const l = bruta.trim(); if (!l) continue;
      const m = l.match(CHAVE);
      if (!m) { if (alvo) soma(alvo[0], alvo[1], l); else r.solto.push(l); continue; }
      const k = m[1], v = m[2] || "", cena = r.cenas[r.cenas.length - 1];
      if (/^(TELA|CENA) \d/.test(k)) { const c = { nome: k, mostra: v }; r.cenas.push(c); alvo = [c, "mostra"]; }
      else if ((k === "FALA" || k === "TEXTO NA TELA") && cena) { const n = k === "FALA" ? "fala" : "tela"; soma(cena, n, v); alvo = [cena, n]; }
      else { soma(r.campos, k, v); alvo = [r.campos, k]; }
    }
    return r.cenas.length ? r : null;
  }

  function html(texto) {
    const r = ler(texto); if (!r) return "";
    const c = r.campos, cartao = (cls, t, v) => v ? `<div class="mdr-c ${cls}"><small>${t}</small><p>${links(v)}</p></div>` : "";
    const fmt = (c.FORMATO || "").match(/^([^(]+?)\s*(?:\((.+)\))?$/) || [];
    const papel = (c["PAPEL NA SEMANA"] || "").match(/^([^,]+),?\s*([\s\S]*)$/) || [];
    const maius = (s) => s ? s[0].toUpperCase() + s.slice(1) : "";
    const cenas = r.cenas.map((x) => `<li class="mdr-cena"><div class="mdr-cab"><span class="mdr-n">${esc(x.nome.replace(/\D/g, ""))}</span><b>${esc(maius(x.nome.replace(/ \d+/, "").toLowerCase()))}</b></div>
      ${x.mostra ? `<p class="mdr-mostra"><small>O que mostrar</small>${links(x.mostra)}</p>` : ""}
      ${x.fala ? `<div class="mdr-fala"><small>Você fala</small><p>${links(x.fala.replace(/^["“]([\s\S]*)["”]$/, "$1"))}</p></div>` : ""}
      ${x.tela ? `<p class="mdr-tela"><small>Escreve na tela</small><mark>${links(x.tela)}</mark></p>` : ""}</li>`).join("");
    const lista = (c["ANTES DE POSTAR"] || "").split("\n").filter(Boolean).map((l) => `<li>${links(l.replace(/^[•\-]\s*/, ""))}</li>`).join("");
    const ref = c["REFERÊNCIA DE CONTEÚDO"], soLink = /^https?:\/\/\S+$/.test(ref || "");
    const partes = [
      ["gravar", "Gravar", `${r.solto.length ? cartao("", "Recado", r.solto.join("\n")) : ""}<ol class="mdr-cenas">${cenas}</ol>${cartao("verde", "Interação no story", c["INTERAÇÃO"])}`],
      ["produto", "Produto", cartao("", "Produto", c.PRODUTO) + cartao("rosa", "Dor que resolve", c["DOR QUE RESOLVE"]) + cartao("areia", "Para quem é", c["PARA QUEM É"]) + cartao("verde", "Benefício", c["BENEFÍCIO"])],
      ["porque", "Estratégia", cartao("areia", "Papel na semana", papel[2] ? `${maius(papel[1].toLowerCase())}: ${papel[2]}` : c["PAPEL NA SEMANA"]) + cartao("", "Por que esse vídeo", c["ESTRATÉGIA"])
        + (ref ? (soLink ? `<a class="mdr-ref" href="${esc(ref)}" target="_blank" rel="noopener">Ver o vídeo de referência</a>` : cartao("", "Referência", ref)) : "") + cartao("verde", "O que aproveitar", c["O QUE APROVEITAR"])],
      ["postar", "Postar", lista ? `<div class="mdr-c"><small>Antes de postar</small><ul class="mdr-lista">${lista}</ul></div>` : ""],
    ].filter((p) => p[2]);
    return `<div class="mdr"><div class="mdr-tags">${fmt[1] ? `<span class="forte">${esc(fmt[1])}</span>` : ""}${fmt[2] ? `<span>${esc(fmt[2])}</span>` : ""}${papel[1] ? `<span class="papel">${esc(maius(papel[1].toLowerCase()))}</span>` : ""}</div>
      <div class="mdr-abas" role="tablist">${partes.map((p, i) => `<button type="button" role="tab" data-mdr="${p[0]}" aria-selected="${!i}">${p[1]}</button>`).join("")}</div>
      ${partes.map((p, i) => `<div class="mdr-parte" data-mdrp="${p[0]}"${i ? " hidden" : ""}>${p[2]}</div>`).join("")}</div>`;
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-mdr]"); if (!b) return;
    const raiz = b.closest(".mdr");
    raiz.querySelectorAll("[data-mdr]").forEach((x) => x.setAttribute("aria-selected", x === b));
    raiz.querySelectorAll("[data-mdrp]").forEach((x) => { x.hidden = x.dataset.mdrp !== b.dataset.mdr; });
  });

  const css = document.createElement("style");
  css.textContent = `
.mdr{margin-top:12px;color:#3d2b20;font-size:15px;line-height:1.5;text-align:left}
.mdr *{box-sizing:border-box}
.mdr .mdr-tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.mdr .mdr-tags span{font-size:12px;font-weight:500;padding:4px 11px;border-radius:999px;background:#f3eadb;color:#5a3e2e}
.mdr .mdr-tags .forte{background:#5a3e2e;color:#fffdf8;font-weight:600}
.mdr .mdr-tags .papel{background:#f6e0d6;color:#8a4630}
.mdr .mdr-abas{display:flex;gap:3px;padding:4px;background:#f3eadb;border-radius:14px;margin-bottom:14px}
.mdr .mdr-abas button{flex:1 1 auto;min-height:40px;padding:0 4px;border:0;border-radius:11px;background:none;font:500 13px "Poppins",sans-serif;color:#6e5646;cursor:pointer}
.mdr .mdr-abas button[aria-selected=true]{background:#fffdf8;color:#33231a;font-weight:600;box-shadow:0 1px 4px rgba(61,43,32,.14)}
.mdr .mdr-parte{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.mdr .mdr-parte[hidden]{display:none}
.mdr small{display:block;font-size:12px;font-weight:600;letter-spacing:0;text-transform:none;color:#7a6355;margin:0 0 2px}
.mdr p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;color:#3d2b20}
.mdr a{color:#8a4630}
.mdr .mdr-cenas{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.mdr .mdr-cena{background:#fffdf8;border:1px solid rgba(107,74,53,.16);border-radius:18px;padding:14px;display:grid;grid-template-columns:minmax(0,1fr);gap:11px}
.mdr .mdr-cab{display:flex;align-items:center;gap:8px;font-size:15px;color:#33231a}
.mdr .mdr-n{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#5a3e2e;color:#fffdf8;font-size:13px;font-weight:600}
.mdr .mdr-mostra{font-size:14px;color:#6e5646}
.mdr .mdr-fala{background:#f6e7db;border-radius:14px;padding:11px 13px}
.mdr .mdr-fala small{color:#8a4630}
.mdr .mdr-fala p{font-size:16.5px;font-weight:500;line-height:1.5;color:#33231a}
.mdr .mdr-tela mark{background:#FCEEA8;color:#33231a;font-weight:600;padding:3px 8px;border-radius:6px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.mdr .mdr-c{background:#fffdf8;border:1px solid rgba(107,74,53,.16);border-radius:16px;padding:12px 14px}
.mdr .mdr-c.rosa{background:#f6e0d6;border-color:transparent}.mdr .mdr-c.rosa small{color:#8a4630}
.mdr .mdr-c.areia{background:#f3eadb;border-color:transparent}
.mdr .mdr-c.verde{background:#e4eee2;border-color:transparent}.mdr .mdr-c.verde small{color:#3f6645}
.mdr .mdr-ref{display:flex;align-items:center;justify-content:center;min-height:46px;border-radius:999px;background:#5a3e2e;color:#fffdf8;font-weight:500;font-size:14px;text-decoration:none}
.mdr .mdr-lista{margin:6px 0 0;padding:0;list-style:none;display:grid;gap:10px}
.mdr .mdr-lista li{position:relative;padding-left:20px;font-size:15px;overflow-wrap:anywhere}
.mdr .mdr-lista li::before{content:"";position:absolute;left:2px;top:.5em;width:9px;height:9px;border-radius:50%;background:#a87058}`;
  document.head.appendChild(css);
  window.MDRoteiro = { html, ler };
})();
