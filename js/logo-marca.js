// LOGO DA MARCA NUM LUGAR SÓ (18/12/2026, pedido da Mari: "quando atualiza em um lugar tem que atualizar todo o resto").
// Fonte única: app_state.logosMarcas. Todo job da mesma marca usa a mesma logo: a trocada por ela mais recente vale para todos.
// Usado pelo painel (Roteiros para marcas, Gravação) e pelo aplicativo (admin/gestao). Nenhuma tela guarda logo própria.
(function () {
  "use strict";
  const CONHECIDAS = ["sbp", "lg", "mrv", "dove", "avon", "nivea", "pantene", "rexona", "omo", "elseve", "natura", "samsung", "sensodyne", "brinox", "assai", "ype", "leiturinha", "mercado livre", "l oreal", "o boticario", "cooper energy", "ortobom", "neutrogena", "band aid"];
  const OUTRO_NOME = { band: "band aid", ocafriday: "turma do cabeca oca", "oca friday": "turma do cabeca oca", cooper: "cooper energy" };
  const limpa = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // "SENSODYNE • Desafio 1", "MRV l Agora é sua hora", "#01 Aniversário Assaí Atacadista" -> sensodyne, mrv, assai
  function chave(nome) {
    let t = limpa(String(nome || "").replace(/\(c[óo]pia\)/gi, "").replace(/^\s*#\d+\s*/, "").replace(/^\s*(promo[çc][ãa]o|anivers[áa]rio|campanha|a[çc][ãa]o|lan[çc]amento)\s+/i, ""));
    const c = CONHECIDAS.find((x) => t === x || t.startsWith(x + " ")); if (c) return c;
    t = limpa(String(nome || "").replace(/\(c[óo]pia\)/gi, "").split(/\s+[·|•]|\s+[-–]\s+|\s+l\s+/i)[0]);
    return OUTRO_NOME[t] || t;
  }
  const google = (u) => /google\.com\/s2/.test(u || "");
  const irmas = (marca, logos) => { const c = chave(marca); return c ? Object.entries(logos || {}).filter(([k, v]) => v && chave(k) === c) : []; };
  function info(marca, logos) {
    const l = irmas(marca, logos).map(([, v]) => v).sort((a, b) => (b.tentadoEm || 0) - (a.tentadoEm || 0));
    return l.find((i) => i.manual && i.logo) || l.find((i) => i.logo && !google(i.logo)) || l.find((i) => i.dominio) || l[0] || null;
  }
  // endereços para tentar, do melhor para o pior (o primeiro nítido fica)
  function candidatos(i) {
    if (!i) return [];
    if (i.manual && i.logo) return [i.logo];
    const c = [], d = i.dominio;
    if (i.logo && !google(i.logo)) c.push(i.logo);
    if (d) { c.push(`https://www.google.com/s2/favicons?domain=${d}&sz=256`); if (/\.com\.br$/.test(d)) c.push(`https://www.google.com/s2/favicons?domain=${d.replace(/\.br$/, "")}&sz=256`); c.push(`https://unavatar.io/${d}?fallback=false`); }
    return [...new Set(c)];
  }
  // troca a logo (ou a paleta) da marca em TODOS os nomes dela; novo = null busca de novo sozinho
  function trocar(logos, marca, novo) {
    const l = { ...(logos || {}) }, ks = irmas(marca, l).map(([k]) => k), k = String(marca || "").trim().toLowerCase(), ant = info(marca, l) || {};
    if (!novo) { ks.forEach((x) => delete l[x]); return l; }
    const v = { ...ant, ...(novo.logo && novo.logo !== ant.logo ? { paleta: null } : {}), ...novo, tentadoEm: Date.now(), v: 3 };
    [...new Set([...ks, k, chave(marca)])].filter(Boolean).forEach((x) => { l[x] = v; });
    return l;
  }
  // põe a logo num elemento: tenta cada endereço, pula ícone pequeno (globo do Google) e deixa a inicial se nada abrir
  function porFundo(el, marca, logos) {
    if (!el) return;
    const i = info(marca, logos), cs = candidatos(i);
    (function tenta(n) {
      if (n >= cs.length) return;
      const im = new Image(); im.referrerPolicy = "no-referrer";
      im.onerror = () => tenta(n + 1);
      im.onload = () => { if (!i.manual && im.naturalWidth && im.naturalWidth < 32) return tenta(n + 1); el.textContent = ""; el.style.backgroundColor = "#fff"; el.style.backgroundImage = `url(${JSON.stringify(cs[n])})`; };
      im.src = cs[n];
    })(0);
  }
  window.MarcaLogo = { chave, info, candidatos, trocar, porFundo };
})();
