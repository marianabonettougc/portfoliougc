// =========================================================
// CONTEÚDOS > janela do conteúdo, modo "Gravar" (20/12/2026, pedido da Mari: "informações todas espalhadas, tem que ser
// mais visual de ler e entender o que gravar"). Lê o texto do roteiro e separa cada cena em: o que falar | o que mostrar | texto na tela.
// Nada do texto some: o que não encaixa em nenhuma parte aparece em "Mais informações". Só leitura, não grava nada.
// window.RoteiroLeitura.{ler, html}
// =========================================================
(function (raiz) {
  "use strict";
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const limpo = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const aspas = (s) => String(s || "").trim().replace(/^["“”]+|["“”]+$/g, "").trim();
  const frase = (t) => (t === t.toUpperCase() && t.length > 3 ? t[0] + t.slice(1).toLowerCase() : t);
  const NOMES = { GANCHO: "Gancho", HOOK: "Gancho", "IDENTIFICAÇÃO": "Identificação", CONTEXTO: "Contexto", "SOLUÇÃO": "Solução", "CONTEÚDO": "Conteúdo", DESENVOLVIMENTO: "Conteúdo", PROVA: "Prova", FECHAMENTO: "Fechamento", CTA: "CTA", "CTA-FINALIZAÇÃO": "CTA" };
  const TITULO = /^\[?(GANCHO|HOOK|IDENTIFICAÇÃO|CONTEXTO|SOLUÇÃO|CONTEÚDO|DESENVOLVIMENTO|PROVA|FECHAMENTO|CTA-FINALIZAÇÃO|CTA)(?:\s*\d+)?(?:\]\s*:?|\s*:)\s*(.*)$/;
  const CENA = /^\[?((?:CENA|Cena|SLIDE|Slide|Story)\s*\d+)(?:\s*[·(|]\s*([^:\]]+))?(?:\]\s*:?|\s*:|$)\s*(.*)$/;

  // separa a fala dos colchetes: direção de cena x campo que ela ainda precisa preencher
  function partir(txt) {
    const out = { fala: "", mostrar: [], tela: [] };
    const s = String(txt || "");
    let i = 0;
    while (i < s.length) {
      if (s[i] !== "[") { out.fala += s[i++]; continue; }
      let n = 0, j = i;
      for (; j < s.length; j++) { if (s[j] === "[") n++; else if (s[j] === "]" && --n === 0) break; }
      if (j >= s.length) { out.fala += s.slice(i); break; }
      const dentro = s.slice(i + 1, j).trim(), antes = out.fala.trim(), depois = s.slice(j + 1).trim();
      const pendente = /^(confirm|pendente|conferir|preencher|campo|produto|marca\b|preço|tempo|número)/i.test(dentro);
      const solto = (!antes || /[.!?…"”]$/.test(antes)) && (!depois || /^[\p{Lu}\d"“\[(]/u.test(depois));
      if (!pendente && (/texto na tela/i.test(dentro) || solto)) direcao(dentro, out);
      else out.fala += s.slice(i, j + 1);
      i = j + 1;
    }
    out.fala = out.fala.replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
    return out;
  }
  function direcao(d, out) {
    d = d.replace(/^VISUAL\s*:\s*/, "");
    const m = d.match(/^([\s\S]*?)[.;,]?\s*(?:TEXTO|TEXTO NA TELA|Texto na tela)\s*:\s*([\s\S]+)$/);
    if (m) { if (m[1].trim()) out.mostrar.push(m[1].trim()); out.tela.push(aspas(m[2])); }
    else if (d.trim()) out.mostrar.push(d.trim());
  }

  function ler(texto) {
    const r = { cenas: [], stories: [], takes: [], extra: [], legenda: [], duracao: "" };
    let nome = "", modo = "", etapa = "", titulo = "";
    const nova = (n, tipo) => { const c = { nome: n, tipo: tipo || "", fala: "", mostrar: [], tela: [] }; if (etapa) c.parte = etapa; if (titulo) { c.titulo = titulo; titulo = ""; } r.cenas.push(c); return c; };
    let c = null;
    const vazia = (x) => !x.fala && !x.mostrar.length && !x.tela.length;
    const juntar = (alvo, txt) => { const p = partir(txt); if (p.fala) alvo.fala += (alvo.fala ? "\n" : "") + p.fala; alvo.mostrar.push(...p.mostrar); alvo.tela.push(...p.tela); };
    const porTexto = (txt) => {
      // carrossel escrito como "(slide 3) ... (slide 4) ..."
      const ps = txt.split(/(?=\(slides? \d)/i);
      ps.forEach((p) => {
        const m = p.match(/^\((slides? [^)]*)\)\s*:?\s*([\s\S]*)$/i);
        if (m) { const n = m[1][0].toUpperCase() + m[1].slice(1); if (c && vazia(c)) { c.nome = n; c.parte = nome; } else { c = nova(n); c.parte = nome; } juntar(c, m[2]); }
        else if (p.trim()) juntar(c, p);
      });
    };
    // "(preço)", "(horário)", "(X)": também são campos que faltam
    const campos = (t) => t.replace(/\((X|hor[aá]rio|preço[^)]*|validade)\)/gi, "[$1]");
    String(texto || "").split(/\r?\n/).forEach((bruta) => {
      const l = campos(bruta.trim());
      if (!l || /^[_\-—=]{3,}$/.test(l)) return;
      let m;
      if (/^(Gravação autoral|descrever toda .*)$/i.test(l)) return;
      if (/^[A-ZÀ-Ú ]{5,}\|/.test(l) && !/^STORY/.test(l)) { r.extra.push(l); return; }
      // roteiros de marca: vários roteiros no mesmo texto, etapas, cenas, takes e falas numeradas
      if ((m = l.match(/^Roteiro\s*(\d+)\s*:\s*(.+)$/i))) { modo = ""; etapa = ""; c = null; titulo = l; r.varios = (r.varios || 0) + 1; return; }
      if ((m = l.match(/^ETAPA\s*\d+\s*:\s*(.+)$/))) { modo = ""; etapa = m[1][0] + m[1].slice(1).toLowerCase(); c = null; return; }
      if ((m = l.match(/^STORY\s*(\d+)\s*(?:[|·]\s*(.*))?$/))) { modo = "stories"; c = { nome: "Story " + Number(m[1]) + (m[2] ? " · " + frase(m[2]) : ""), tipo: "story", fala: "", mostrar: [], tela: [], fig: [] }; r.stories.push(c); return; }
      if (modo !== "stories" && (m = l.match(/^☑\s*(Gancho.*)$/))) { modo = ""; c = nova(m[1]); c.doc = true; return; }
      if (/^(IDEIA DO VÍDEO|NO SET|LETTERING|TEMPO|PRA CONFIRMAR.*|STATUS DA APROVAÇÃO|GANCHO ESCOLHIDO|ROTEIRO( ·.*)?|LEGENDA)$/.test(l)) { modo = "extra"; c = null; r.extra.push(l); return; }
      if ((m = l.match(/^FALA\s*\d*\s*(?:[·(:]\s*)?([^:“"]*?)\)?\s*:\s*(.*)$/)) && c) {
        // falas depois de várias cenas seguidas valem para todas elas: viram um cartão só
        if (c.cena && !c.fala) {
          let k = r.cenas.length - 1;
          while (k > 0 && r.cenas[k - 1].cena && !r.cenas[k - 1].fala && r.cenas[k - 1].parte === c.parte && !r.cenas[k].titulo) {
            const a = r.cenas[k - 1]; a.nome += " + " + r.cenas[k].nome; a.mostrar.push(...r.cenas[k].mostrar); a.tela.push(...r.cenas[k].tela); r.cenas.splice(k, 1); c = a; k--;
          }
        }
        let tom = m[1].replace(/^[\s:·(]+/, "").trim(), txt = m[2];
        const v = txt.match(/^([A-ZÀ-Ú \-,]{6,}(?:\([^)]*\))?)\s*:\s*(.*)$/); if (v) { tom = v[1]; txt = v[2]; }
        tom = tom ? "(" + tom[0] + tom.slice(1).toLowerCase().replace(/[()]/g, "") + ") " : "";
        juntar(c, tom + txt); return;
      }
      if ((m = l.match(/^TAKE\s*(\d+)\s*:\s*(.*)$/)) && c) { c.mostrar.push("Take " + Number(m[1]) + ": " + m[2]); return; }
      if (modo === "stories" && c && (m = l.match(/^(ENQUETE|INSERIR|HASHTAGS)\s*:\s*(.*)$/))) { c.enq = true; c.fig.push(maiuscula(m[1].toLowerCase()) + (m[2] ? ": " + m[2] : "")); return; }
      if (modo === "stories" && c && c.enq && !/^(CENA|FALA|TEXTO)/.test(l)) { c.fig.push(l); return; }
      if ((m = l.match(/^STORIES\b\s*[·:(\-]?\s*(.*)$/))) { modo = "stories"; c = null; if (m[1]) r.storiesNota = m[1]; return; }
      if (modo === "stories") {
        if ((m = l.match(/^Tela\s*(\d+)\s*(?:·\s*(.*))?$/i))) { c = { nome: "Tela " + m[1] + (m[2] ? " · " + m[2] : ""), tipo: "story", fala: "", mostrar: [], tela: [], fig: [] }; r.stories.push(c); return; }
        if (!c) { r.extra.push(l); return; }
        if ((m = l.match(/^(?:Filmar|Imagem|Cena)\s*:\s*(.*)$/i))) c.mostrar.push(m[1]);
        else if ((m = l.match(/^Figurinha\s*:\s*(.*)$/i))) c.fig.push(m[1]);
        else if ((m = l.match(/^(?:Texto|Tela|Lettering)\s*:\s*(.*)$/i))) c.tela.push(aspas(m[1]));
        else juntar(c, l.replace(/^Fala\s*:\s*/i, ""));
        return;
      }
      if ((m = l.match(/^Duração\s*:\s*(.+)$/i)) && !/^an/.test(modo)) { r.duracao = m[1]; return; }
      if (/^ANÁLISE ESTRATÉGICA/i.test(l)) { modo = "analise"; r.extra.push(l); return; }
      if (/^[—\-\s]*(GRAVAÇÃO|TAKES|LISTA DE TAKES)[—\-\s:]*$/.test(l)) { modo = "takes"; return; }
      if (/^[—\-]{2,}\s*[^—]+[—\-]{2,}$/.test(l)) { modo = "extra"; r.extra.push(l.replace(/^[—\-\s]+|[—\-\s]+$/g, "")); return; }
      if ((m = l.match(TITULO))) { modo = ""; nome = NOMES[m[1]]; c = nova(nome); if (m[2]) porTexto(m[2]); return; }
      if (modo !== "stories" && (m = l.match(CENA))) {
        // modelo em tabela: "Cena 1 · Nome", a fala entre aspas e de novo "Cena 1" com a imagem
        const num = Number(m[1].match(/\d+/)[0]);
        if (c && c.doc && c.num === num && !m[2] && !m[3]) return;
        modo = ""; const slide = /^slide/i.test(m[1]);
        c = nova(m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + (m[2] ? " · " + frase(m[2].includes("(") ? m[2].trim() : m[2].replace(/\)\s*$/, "").trim()) : "")); nome = "";
        c.num = num; c.cena = !slide; c.doc = Boolean(m[2]) && !m[3];
        if (m[3]) { if (slide) juntar(c, m[3]); else { const p = m[3].split(/\s*\|\s*/); direcao(p[0], c); p.slice(1).forEach((x) => direcao(x, c)); } }
        return;
      }
      if ((m = l.match(/^FOTO\s*:\s*(.*)$/))) { modo = ""; c = nova("A foto", "foto"); if (m[1]) c.mostrar.push(m[1]); return; }
      if ((m = l.match(/^TEXTO NA FOTO\s*:\s*(.*)$/))) { modo = ""; if (!c) c = nova("A foto", "foto"); c.tela.push(m[1]); return; }
      if ((m = l.match(/^LEGENDA[^:]*:\s*(.*)$/))) { modo = "legenda"; if (m[1]) r.legenda.push(m[1]); return; }
      if (modo === "takes") { r.takes.push(l.replace(/^(\d+[.)]|[-•])\s*/, "")); return; }
      if (modo === "legenda") { r.legenda.push(l); return; }
      if (modo || !c) { r.extra.push(l); return; }
      if ((m = l.match(/^([A-ZÀ-Ú][A-ZÀ-Ú ,\-]{5,}(?:\([^)]*\))?)\s*:\s*([“"].*)$/)) && c.fala) { juntar(c, "(" + m[1][0] + m[1].slice(1).toLowerCase().replace(/[()]/g, "") + ") " + m[2]); return; }
      if (c.doc && !/^(Texto na tela)\s*:/i.test(l)) { if (/^["“]/.test(l)) juntar(c, aspas(l)); else direcao(l, c); return; }
      if ((m = l.match(/^ÁUDIO\s*:\s*(.*)$/))) { c.mostrar.push("Áudio: " + m[1]); return; }
      if ((m = l.match(/^Fala\s*:\s*(.*)$/i))) { if (!vazia(c)) c = nova(nome || c.nome); juntar(c, m[1]); return; }
      if ((m = l.match(/^(?:Tela|Lettering|Texto na tela)\s*:\s*(.*)$/i))) { c.tela.push(aspas(m[1])); return; }
      if ((m = l.match(/^(?:Imagem|Cena|Vídeo|B-roll)\s*:\s*(.*)$/i))) { c.mostrar.push(m[1]); return; }
      if (/^\([^()]+\)$/.test(l) && !/^\(slides? \d/i.test(l)) { c.mostrar.push(l.slice(1, -1)); return; }
      porTexto(l);
    });
    r.cenas = r.cenas.filter((x) => !vazia(x));
    return r;
  }

  const IC = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC_CAM = IC('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>');
  const IC_FIG = IC('<path d="M20 13V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7z"/><path d="M13 20v-5a2 2 0 0 1 2-2h5M9 9h.01M14 9h.01M9 13c.8.7 1.6 1 2.5 1"/>');
  const IC_TXT = IC('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>');
  // campos entre colchetes que sobraram na fala = ela precisa completar antes de gravar
  const falta = (t) => String(t || "").match(/\[[^\[\]]+\]/g) || [];
  const marcar = (t) => esc(t).replace(/\[[^\[\]]+\]/g, (x) => `<mark>${x.slice(1, -1)}</mark>`).replace(/\n/g, "<br>");
  const maiuscula = (t) => { const s = String(t || "").trim(); return s ? s[0].toUpperCase() + s.slice(1) : s; };

  // p = linha de painel_conteudo; texto = roteiro (do próprio conteúdo ou do editor de roteiros)
  function html(p, texto) {
    const r = ler(texto), carr = /carross/i.test(p.formato || ""), foto = /foto/i.test(p.formato || "") || r.cenas.some((c) => c.tipo === "foto");
    // o gancho escolhido e o CTA só entram se o roteiro ainda não disser a mesma coisa
    const lido = r.cenas.length > 0;
    if (!lido) { r.extra = []; r.takes = []; r.stories = []; r.legenda = []; }
    const g = r.cenas.find((c) => /^Gancho/.test(c.nome));
    const tudo = () => limpo(r.cenas.map((c) => c.fala + " " + c.tela.join(" ")).join(" "));
    if (p.hook && !tudo().includes(limpo(p.hook))) {
      if (g && !g.fala) g.fala = p.hook;
      else r.cenas.unshift({ nome: g ? "Gancho escolhido" : "Gancho", fala: p.hook, mostrar: [], tela: [], avulso: true });
    }
    if (p.cta && !tudo().includes(limpo(p.cta))) r.cenas.push({ nome: "CTA", fala: p.cta, mostrar: [], tela: [], avulso: true });
    // notas: parágrafo repetido aparece uma vez só; "STORIES:" vai para o bloco de Stories
    const vistos = new Set(), st = [], nt = []; let em = nt;
    String(p.notas || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean).forEach((x) => {
      const ms = x.match(/^STORIES\s*:\s*(.*)$/i);
      if (ms) { em = st; x = ms[1]; } else if (/^[A-ZÀ-Ú][\wÀ-ú ]{2,24}:\s/.test(x)) em = nt;
      const k = limpo(x); if (!k || vistos.has(k)) return; vistos.add(k); em.push(x);
    });
    const stories = st.join("\n"), resto = nt.join("\n");
    const insp = p.inspiracao || {}, link = /^https?:\/\//.test(insp.link || "") ? insp.link : "";
    const ideia = !String(texto || "").trim() && !p.roteiro_id;
    const faltam = [...new Set([...r.cenas, ...r.stories].flatMap((c) => [c.fala, ...c.mostrar, ...c.tela].flatMap(falta)).concat(falta(p.legenda)).map((x) => x.slice(1, -1).trim()))];
    const palavras = r.varios > 1 ? 0 : r.cenas.map((c) => c.fala).join(" ").split(/\s+/).filter(Boolean).length;
    const md = r.duracao.match(/(?:=|cerca de)\s*(\d+)\s*s/), seg = carr || foto || !palavras ? 0 : md ? Number(md[1]) : Math.round(palavras / 2.75);
    const nCenas = r.cenas.length;
    const rot = carr ? "O que escrever" : "O que falar";
    const data = p.data ? new Date(p.data + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "") : "";
    const fatos = [["Formato", p.formato], ["Posta", [data, p.horario].filter(Boolean).join(" · ")], ["Grava", p.data_gravacao ? p.data_gravacao.slice(8, 10) + "/" + p.data_gravacao.slice(5, 7) : ""], ["Duração", seg && !ideia ? `cerca de ${seg} s` : ""], [carr ? "Slides" : "Cenas", foto || ideia ? "" : nCenas], ["Marca", p.marca], ["Para", ideia ? p.proposito : ""], ["Funil", ideia ? p.funil : ""], ["Tipo", ideia ? p.tipo_ugc : ""]].filter((x) => x[1]);
    const cartao = (c, i) => `${c.titulo ? `<li class="rl-titulo">${esc(c.titulo)}</li>` : ""}<li class="rl-cena${/^Gancho/.test(c.nome) || (i === 0 && !foto && c.tipo !== "story") ? " rl-gancho" : ""}"><span class="rl-n">${i + 1}</span><div class="rl-c">
        <small class="rl-nome">${esc(c.nome)}${c.parte && c.parte !== c.nome ? ` · ${esc(c.parte)}` : ""}</small>
        ${c.fala ? `<p class="rl-fala"><span class="sr-only">${rot}: </span>${marcar(c.fala).replace(/(^|<br>)\(([^()]{3,60})\)\s*/g, '$1<small class="rl-tom">$2</small>')}</p>` : ""}
        ${c.mostrar.length ? `<div class="rl-l">${IC_CAM}<div><b>${carr || foto ? "Imagem" : "Mostrar"}</b>${c.mostrar.map((x) => `<span>${marcar(maiuscula(x))}</span>`).join("")}</div></div>` : ""}
        ${c.tela.length ? `<div class="rl-l rl-tela">${IC_TXT}<div><b>${foto ? "Texto na foto" : "Texto na tela"}</b>${c.tela.map((x) => `<span>${marcar(x)}</span>`).join("")}</div></div>` : ""}
        ${(c.fig || []).length ? `<div class="rl-l">${IC_FIG}<div><b>Figurinha</b>${c.fig.map((x) => `<span>${marcar(x)}</span>`).join("")}</div></div>` : ""}
      </div></li>`;
    const dobra = (t, corpo) => corpo ? `<details class="rl-dobra"><summary>${t}</summary><div>${corpo}</div></details>` : "";
    const par = (t, v) => v ? `<p><b>${t}</b>${marcar(v)}</p>` : "";
    return `<div class="rl">
      <dl class="rl-fatos">${fatos.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>
      ${faltam.length ? `<section class="rl-falta"><div><strong>Falta completar ${faltam.length === 1 ? "1 informação" : faltam.length + " informações"}</strong><button class="btn btn-mini" type="button" data-rl-completar>Completar</button></div><ul>${faltam.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${link ? `<a class="btn rl-ref" href="${esc(link)}" target="_blank" rel="noopener">Ver a referência${insp.perfil ? " · " + esc(insp.perfil) : ""}</a>` : ""}
      ${ideia ? `${resto ? `<h3 class="rl-h">A <em>ideia</em></h3><div class="rl-ideia">${nt.map((x) => `<p>${marcar(maiuscula(x.replace(/^Intuito\s*:\s*/i, "")))}</p>`).join("")}</div>` : ""}
        <section class="rl-falta rl-sem"><div><strong>Ainda sem roteiro</strong><button class="btn btn-principal" type="button" data-rl-criar>Criar roteiro</button></div></section>` : ""}
      ${!ideia && !String(texto || "").trim() ? `<section class="rl-falta rl-sem"><div><strong>O texto está no editor de roteiros</strong><button class="btn btn-principal" type="button" data-rl-abrir>Abrir roteiro</button></div></section>` : ""}
      ${!lido && String(texto || "").trim() ? `<h3 class="rl-h">O <em>roteiro</em></h3><p class="rl-caixa">${marcar(texto)}</p>` : ""}
      ${nCenas ? `<h3 class="rl-h">${ideia ? "Já <em>definido</em>" : foto ? "A <em>foto</em>" : carr ? "Slide a <em>slide</em>" : "Cena a <em>cena</em>"}</h3><ol class="rl-cenas">${r.cenas.map(cartao).join("")}</ol>` : ""}
      ${r.takes.length ? `<h3 class="rl-h">Takes para <em>gravar</em></h3><ol class="rl-takes">${r.takes.map((x) => `<li>${marcar(x)}</li>`).join("")}</ol>` : ""}
      ${stories || r.stories.length ? `<h3 class="rl-h">Nos <em>Stories</em></h3>${r.storiesNota ? `<p>${esc(r.storiesNota.replace(/\)$/, "").replace(/ \(/, " · "))}</p>` : ""}${stories ? `<p class="rl-caixa">${marcar(stories)}</p>` : ""}${r.stories.length ? `<ol class="rl-cenas rl-stories">${r.stories.map(cartao).join("")}</ol>` : ""}` : ""}
      ${p.legenda || r.legenda.length ? `<h3 class="rl-h">Legenda ${p.legenda ? `<button class="btn btn-mini" type="button" data-rl-legenda>Copiar</button>` : ""}</h3><p class="rl-caixa">${marcar(p.legenda || r.legenda.join("\n"))}</p>` : ""}
      ${dobra("Mais informações", par("Objetivo", ideia ? "" : p.proposito) + par("Por que atrai marca", p.porque) + par("Funil", ideia ? "" : p.funil) + par("Tipo de UGC", ideia ? "" : p.tipo_ugc) + par("Duração", r.duracao) + par("Sobre a legenda", p.legenda ? r.legenda.join("\n") : "") + par("Do roteiro", r.extra.join("\n")) + par("Notas", ideia ? "" : resto))}
    </div>`;
  }
  raiz.RoteiroLeitura = { ler, html };
})(typeof window !== "undefined" ? window : globalThis);
