// =========================================================
// ÁREA DO CLIENTE (marianabonetto.com.br/cliente/)
// A marca abre o link que a Mari mandou (/cliente/?m=<código da marca>). Link seguro (código terminado em 32 letras e
// números aleatórios, dez/2026) abre direto, sem senha (ação "link"); link antigo e curto ainda pede a senha.
// Vê só a pasta dela: os projetos, o roteiro para aprovar, as versões e o histórico.
// Fala só com a Edge Function portal-cliente. A sessão fica neste aparelho (localStorage "mbPortal").
// ?previa=<id do acesso> = a Mari vendo como a marca vê (usa o login dela no painel; nada é registrado).
// =========================================================
(function(){
  var FN = "https://gewkdiaeyfrxrichkdad.supabase.co/functions/v1/portal-cliente";
  var CHAVE = "sb_publishable_SIOcH6d52iH3zoZVEXtS8Q_af1PNOo-"; // chave pública (a mesma do site)
  var GUARDA = "mbPortal";
  var q = new URLSearchParams(location.search), PREVIA = q.get("previa") || "";
  var M = String(q.get("m") || "").trim().toLowerCase(); // código da marca no link
  var pagina = document.getElementById("pagina");
  // "refacao" antigo é lido como ajustes: pedir ajuste e pedir refação são a mesma coisa (pedido da Mari, 23/11/2026)
  var ROTULO = { enviado: "Aguardando sua resposta", aprovado: "Aprovado", ajustes: "Ajustes solicitados", refacao: "Ajustes solicitados" };
  var NOME = { roteiro: "Roteiro", video: "Vídeo" };
  var FRASE = { aprovado: "aprovou", ajustes: "pediu ajustes", refacao: "pediu ajustes" };
  var dados = null, ocupado = false;

  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function quando(iso){ try{ return new Date(iso).toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" }).replace(",", " às"); }catch(e){ return ""; } }
  // sessão deste aparelho; se o link é de outra marca, pede a senha dessa outra
  function ler(){ try{ var v = JSON.parse(localStorage.getItem(GUARDA) || "null"); return v && v.s && new Date(v.expira).getTime() > Date.now() && (!M || v.m === M) ? v : null; }catch(e){ return null; } }
  function gravar(v){ try{ if (v) localStorage.setItem(GUARDA, JSON.stringify(v)); else localStorage.removeItem(GUARDA); }catch(e){} }
  var SEGURO = /-[a-z0-9]{32,}$/; // link sem senha
  var tentouLink = false;
  function tokenDaMari(){
    try{ for (var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)){ var v = JSON.parse(localStorage.getItem(k)); if (v && v.access_token) return v.access_token; } } }catch(e){}
    return "";
  }
  // navegador da Mari: logado no painel ou já marcado como dela (a mesma marca das visitas do site)
  function souMari(){
    try{ if (localStorage.getItem("mb_nao_contar_visita")) return true; }catch(e){}
    return !!tokenDaMari();
  }
  // prévia da Mari: o login do painel vence em 1 hora; se venceu (app parado), renova antes de pedir
  var renovando = null;
  function tokenFresco(){
    if (!PREVIA) return Promise.resolve("");
    var k = null, v = null;
    try{ for (var i = 0; i < localStorage.length; i++){ var kk = localStorage.key(i); if (/^sb-.*-auth-token$/.test(kk)){ k = kk; v = JSON.parse(localStorage.getItem(kk)); break; } } }catch(e){}
    if (!v || !v.access_token) return Promise.resolve("");
    if (!v.refresh_token || (v.expires_at && v.expires_at * 1000 > Date.now() + 60000)) return Promise.resolve(v.access_token);
    if (renovando) return renovando;
    renovando = fetch(FN.replace("/functions/v1/portal-cliente", "/auth/v1/token?grant_type=refresh_token"), { method: "POST", headers: { "Content-Type": "application/json", apikey: CHAVE }, body: JSON.stringify({ refresh_token: v.refresh_token }) })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(n){ renovando = null; if (!n || !n.access_token) return v.access_token; try{ localStorage.setItem(k, JSON.stringify(n)); }catch(e){} return n.access_token; })
      .catch(function(){ renovando = null; return v.access_token; });
    return renovando;
  }
  function chamar(corpo){
    if (!PREVIA){ var g = ler(); if (g) corpo.s = g.s; }
    else { corpo.acao = corpo.acao === "pasta" ? "previa" : corpo.acao; corpo.marca_id = PREVIA; }
    return tokenFresco().then(function(t){
      return fetch(FN, { method:"POST", headers:{ "Content-Type":"application/json", apikey:CHAVE, Authorization:"Bearer " + (t || CHAVE) }, body:JSON.stringify(corpo) });
    }).then(function(r){ return r.json().then(function(j){ j.status = r.status; return j; }); });
  }
  var topo = '<span class="rot">Mari Bonetto · UGC Creator</span>';
  // setinha para voltar (pedido da Mari, dez/2026): na prévia volta ao painel; na marca, à página anterior
  function voltarHtml(){
    return PREVIA ? "" // na prévia já tem a setinha fixa "‹ Painel"
      : (history.length > 1 ? '<button class="volta-painel" type="button" data-volta-hist>‹ Voltar</button>' : "");
  }
  function telaErro(titulo, msg){
    pagina.innerHTML = voltarHtml() + topo + "<h1>" + titulo + "</h1><p class=\"cartao\">" + esc(msg) + "</p>" +
      (PREVIA ? '<p class="pe">Se o aviso continuar, entre de novo no painel e abra "Ver como a marca vê" outra vez.</p>' : "");
  }
  // link seguro: entra sem senha
  function entrarPeloLink(){
    tentouLink = true;
    pagina.innerHTML = topo + '<p class="meta">Abrindo a sua área...</p>';
    fetch(FN, { method:"POST", headers:{ "Content-Type":"application/json", apikey:CHAVE, Authorization:"Bearer " + CHAVE }, body:JSON.stringify({ acao:"link", m:M }) })
      .then(function(r){ return r.json(); })
      .then(function(r){
        if (r.ok){ gravar({ s:r.s, m:M, marca:r.marca, expira:r.expira }); tentouLink = false;
          if (r.jobs){ dados = { marca:r.marca, jobs:r.jobs }; desenhar(); } else carregar(); return; } // v19: a pasta já vem junto (um pedido só)
        if (r.senha){ telaLogin(); return; }
        telaErro("Link <em>indisponível</em>", r.error || "Este link não está ativo. Fale com a Mari.");
      })
      .catch(function(){ telaErro("Sem <em>conexão</em>", "Não consegui abrir agora. Atualize a página para tentar de novo."); tentouLink = false; });
  }

  // ---------- entrar: só a senha (a marca vem do link) ----------
  function telaLogin(aviso){
    if (M && SEGURO.test(M) && !tentouLink){ entrarPeloLink(); return; }
    if (!M){
      var g = null; try{ g = JSON.parse(localStorage.getItem(GUARDA) || "null"); }catch(e){}
      if (g && g.m){ location.replace(location.pathname + "?m=" + encodeURIComponent(g.m)); return; }
      pagina.innerHTML = topo + '<h1>Área do <em>cliente</em></h1><p class="cartao">Abra esta área pelo link que a Mari enviou para a sua marca.</p>';
      return;
    }
    pagina.innerHTML = topo + '<h1 id="t-marca">Área do <em>cliente</em></h1>' +
      '<p class="meta">Aqui ficam os roteiros e conteúdos para aprovar e o histórico de cada projeto. Digite a senha que a Mari enviou.</p>' +
      '<form class="cartao" id="f-entrar" autocomplete="on">' +
      '<input type="text" name="username" value="' + esc(M) + '" autocomplete="username" hidden>' +
      '<label>Senha<input type="password" id="senha" autocomplete="current-password" required></label>' +
      '<p class="erro" id="erro"' + (aviso ? "" : " hidden") + '>' + esc(aviso || "") + '</p>' +
      '<button class="pri" type="submit" id="b-entrar">Entrar</button></form>' +
      '<p class="pe">Esqueceu a senha? Fale com a Mari para receber uma nova.</p>';
    fetch(FN, { method:"POST", headers:{ "Content-Type":"application/json", apikey:CHAVE, Authorization:"Bearer " + CHAVE }, body:JSON.stringify({ acao:"marca", m:M }) })
      .then(function(r){ return r.json(); })
      .then(function(r){
        var t = document.getElementById("t-marca"); if (!t) return;
        if (r.marca){ t.innerHTML = "Área da <em>" + esc(r.marca) + "</em>"; idNoLogin(r.marca); }
        else if (r.error){ pagina.innerHTML = topo + '<h1>Link <em>indisponível</em></h1><p class="cartao">' + esc(r.error) + "</p>"; }
      }).catch(function(){});
    document.getElementById("senha").focus();
    document.getElementById("f-entrar").addEventListener("submit", function(ev){
      ev.preventDefault();
      var b = document.getElementById("b-entrar"), erro = document.getElementById("erro");
      var senha = document.getElementById("senha").value;
      if (!senha){ erro.textContent = "Escreva sua senha."; erro.hidden = false; return; }
      b.disabled = true; b.textContent = "Entrando...";
      fetch(FN, { method:"POST", headers:{ "Content-Type":"application/json", apikey:CHAVE, Authorization:"Bearer " + CHAVE }, body:JSON.stringify({ acao:"entrar", login:M, senha:senha }) })
        .then(function(r){ return r.json(); })
        .then(function(r){
          if (!r.ok){ erro.textContent = r.error || "Não consegui entrar."; erro.hidden = false; b.disabled = false; b.textContent = "Entrar"; return; }
          gravar({ s:r.s, m:M, marca:r.marca, expira:r.expira }); carregar();
        })
        .catch(function(){ erro.textContent = "Sem conexão. Tente de novo."; erro.hidden = false; b.disabled = false; b.textContent = "Entrar"; });
    });
  }

  // ---------- roteiro ----------
  function ganchosDe(texto){
    var linhas = String(texto || "").split("\n"), lista = [];
    for (var i = 0; i < linhas.length; i++){
      var m = linhas[i].match(/^[\s☐□•*\-]*gancho\s*(\d+)\s*[:.)\-·]*\s*(.*)$/i);
      if (!m) continue;
      var fala = m[2].trim();
      if (!fala){ for (var k = i + 1; k < linhas.length && k < i + 4; k++){ if (linhas[k].trim()){ fala = linhas[k].trim(); break; } } }
      if (fala && !lista.some(function(g){ return g.n === m[1]; })) lista.push({ n: m[1], fala: fala.slice(0, 500) });
    }
    return lista.length > 1 ? lista : [];
  }
  var TITULO = /^(roteiro|ganchos?|cena|etapa|cta|legenda|lettering|ideia|tempo|no set|identifica[cç][aã]o|solu[cç][aã]o|prova|fechamento|contexto|conte[uú]do|desenvolvimento|hook|texto na tela|b-?roll|chamada|pra confirmar|para confirmar|creator|marca|produto|entrega|formato|dura[cç][aã]o|onde vai rodar)\b/i;
  function roteiroHtml(texto){
    return String(texto || "").split("\n").map(function(l){
      var t = l.trim();
      if (!t) return "";
      if (/^[-_=]{6,}$/.test(t)) return "<hr>";
      var curta = t.length <= 70;
      if (curta && (TITULO.test(t) && !/[.!?]"?$/.test(t) || (t === t.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(t)))) return '<p class="tit">' + esc(t) + "</p>";
      return "<p>" + esc(t) + "</p>";
    }).join("");
  }
  // ---------- vídeos: cada vídeo é uma entrega (título) com versões próprias ----------
  // entregas na ordem em que a Mari mandou a primeira vez; cada uma com o envio atual e quantos já foram
  function entregasDe(j){
    var vs = j.envios.filter(function(e){ return e.tipo === "video"; }), mapa = {}, lista = [];
    vs.forEach(function(e){
      var k = e.entrega || ("video:" + String(e.titulo || "").toLowerCase());
      if (!mapa[k]){ mapa[k] = { chave: k, envios: [] }; lista.push(mapa[k]); }
      mapa[k].envios.push(e);
    });
    // dez/2026: "Vídeo 01" vem antes de "Vídeo 2" mesmo se foi reenviado depois (excluir e reenviar muda a ordem de envio)
    var numV = function(x){ var e = x.envios.filter(function(e){ return e.atual; })[0] || x.envios[x.envios.length - 1]; var m = /v[ií]deo\s*0*(\d+)/i.exec(e.titulo || ""); return m ? +m[1] : 999; };
    lista = lista.map(function(x, i){ return [x, i]; }).sort(function(a, b){ return (numV(a[0]) - numV(b[0])) || (a[1] - b[1]); }).map(function(x){ return x[0]; });
    lista.forEach(function(x, i){
      x.n = i + 1; x.atual = x.envios.filter(function(e){ return e.atual; })[0] || x.envios[x.envios.length - 1];
      x.titulo = x.atual.titulo || ("Vídeo " + x.n);
    });
    return lista;
  }
  function ordinal(n){ return n + "ª versão"; }
  function revisao(x, e){ var i = x.envios.indexOf(e) + 1; return i > 1 ? "atualização " + i + " · " : ""; }
  function resumoVideos(j){
    var es = entregasDe(j); if (!es.length) return null;
    var esp = es.filter(function(x){ return x.atual.situacao === "enviado"; }).length;
    var apr = es.filter(function(x){ return x.atual.situacao === "aprovado"; }).length;
    if (esp) return { cls: "enviado", txt: es.length > 1 ? esp + " de " + es.length + " para aprovar" : ROTULO.enviado, atual: es[0].atual };
    if (apr === es.length) return { cls: "aprovado", txt: es.length > 1 ? "Todos aprovados" : ROTULO.aprovado, atual: es[0].atual };
    return { cls: "ajustes", txt: ROTULO.ajustes, atual: es[0].atual };
  }

  // situação do projeto na lista: o envio mais novo que ainda espera resposta manda
  function situacaoDoJob(j){
    // roteiro nunca fica anexado aqui: a marca abre pela página do roteiro (j.doc)
    var rot = j.envios.filter(function(e){ return e.atual && e.tipo === "roteiro"; })[0];
    var atuais = j.envios.filter(function(e){ return e.atual && (e.tipo !== "roteiro" || j.doc); });
    if (rot && !j.doc && !atuais.some(function(e){ return e.situacao === "enviado"; })) return { cls: "", txt: "Roteiro em preparação" };
    if (!atuais.length) return { cls: "", txt: "Em preparação" };
    var esp = atuais.filter(function(e){ return e.situacao === "enviado"; })[0];
    if (esp) return { cls: "enviado", txt: esp.tipo === "video" ? (resumoVideos(j) || {}).txt || "Vídeo para aprovar" : NOME[esp.tipo] + " para aprovar" };
    var u = atuais.slice().sort(function(a, b){ return String(b.respondido_em || "").localeCompare(String(a.respondido_em || "")); })[0];
    return { cls: u.situacao, txt: ROTULO[u.situacao] };
  }

  // ---------- etapa do projeto (status do job na Mari) ----------
  var ETAPAS = ["Preparação", "Roteirização", "Aprovação do roteiro", "Gravação", "Edição", "Aprovação do vídeo", "Entregue"];
  var DA_ETAPA = { "aguardando briefing": 0, "aguardando produto": 0, "roteirização": 1, "aprovação de roteiro": 2, "gravação": 3, "em produção": 3,
    "edição": 4, "gravado": 4, "refação": 4, "conteúdo entregue": 5, "aprovação do conteúdo": 5 };
  function etapaIdx(j){
    var st = String(j.etapa || "").toLowerCase();
    if (st.indexOf("finalizado") === 0) return 6;
    if (st === "aguardando postagem" || st === "aguardando pedido de nf") return 6;
    if (st === "cancelado") return -1;
    if (st in DA_ETAPA) return DA_ETAPA[st];
    // sem etapa gravada: o que já foi enviado diz onde está
    var r = j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual; })[0];
    var v = j.envios.filter(function(e){ return e.tipo === "video" && e.atual; })[0];
    if (v) return v.situacao === "aprovado" ? 6 : 5;
    if (r) return r.situacao === "aprovado" ? 3 : 2;
    return 1;
  }
  function nomeEtapa(j){
    var i = etapaIdx(j), st = String(j.etapa || "").toLowerCase();
    if (i < 0) return "Cancelado";
    if (st === "refação") return "Edição (ajustes)";
    return ETAPAS[i];
  }
  function roteiroAprovado(j){ return j.envios.some(function(e){ return e.tipo === "roteiro" && e.atual && e.situacao === "aprovado"; }); }
  function barraHtml(j, grande){
    var i = etapaIdx(j);
    if (i < 0) return '<span class="meta">Projeto cancelado</span>';
    if (!grande) return '<span class="barra-et" aria-label="Etapa ' + (i + 1) + ' de ' + ETAPAS.length + '">' + ETAPAS.map(function(_, k){ return '<i class="' + (k < i ? "ok" : k === i ? "agora" : "") + '"></i>'; }).join("") + "</span>";
    return '<ol class="linha-et">' + ETAPAS.map(function(n, k){
      var rot = k === 2 && roteiroAprovado(j) && i > 2 ? "Roteiro aprovado" : (k === i ? nomeEtapa(j) : n);
      return '<li class="' + (k < i ? "ok" : k === i ? "agora" : "") + '"><span></span>' + esc(rot) + "</li>";
    }).join("") + "</ol>";
  }

  // situação de cada tipo de aprovação (roteiro e vídeo) num projeto
  function etapaDe(j, tipo){
    if (tipo === "roteiro"){
      var ev = j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual; })[0];
      if (!ev || !j.doc) return { cls: "espera", txt: "Em preparação", vazio: true };
      return { cls: ev.situacao, txt: ROTULO[ev.situacao], versao: ev.versao, em: ev.situacao === "enviado" ? ev.enviado_em : ev.respondido_em, enviado: ev.enviado_em };
    }
    var rv = resumoVideos(j);
    if (!rv) return { cls: "espera", txt: "Ainda não enviado", vazio: true };
    var n = entregasDe(j).length;
    return { cls: rv.cls, txt: rv.txt, qtd: n };
  }
  function etapasHtml(j){
    return '<span class="etapas">' + ["roteiro", "video"].map(function(t){ var s = etapaDe(j, t); return '<span class="pil p-' + s.cls + '">' + NOME[t] + ": " + esc(s.txt) + "</span>"; }).join("") + "</span>";
  }

  // ---------- pasta da marca ----------
  function telaPasta(){
    var jobs = dados.jobs || [];
    var cont = { esp: 0, prod: 0, ent: 0 };
    jobs.forEach(function(j){ var i = etapaIdx(j); if (situacaoDoJob(j).cls === "enviado") cont.esp++; else if (i === 6) cont.ent++; else if (i >= 0) cont.prod++; });
    // pasta na paleta e com a logo da marca (06/12/2026); fontes sempre as da Mari
    carregarMarcas();
    var ref = jobs[0] || { marca: dados.marca, extra: {} };
    aplicarPaleta(ref);
    var lg = logosDe(ref);
    var h = '<div class="barra pz-topo">' + (lg.length ? '<img class="pg-logo pz-logo" src="' + esc(lg[0]) + '" data-logos="' + esc(lg.join("|")) + '" alt="' + esc(dados.marca || "") + '" referrerpolicy="no-referrer">' : "") +
      '<span class="pz-com">com <b>Mari Bonetto</b> · UGC Creator</span>' + (PREVIA || SEGURO.test(M) ? "" : '<button id="b-sair" type="button">Sair</button>') + "</div>";
    h += "<h1>Olá, <em>" + esc(dados.marca || "marca") + "</em></h1>";
    var minha = jobs.filter(function(j){ return situacaoDoJob(j).cls === "enviado"; });
    h += '<p class="meta" style="margin:-8px 0 2px">' + (minha.length ? "Você tem <b>" + minha.length + (minha.length > 1 ? " itens esperando" : " item esperando") + " a sua aprovação</b>. Toque no projeto para revisar." : "Por aqui você acompanha seus conteúdos, aprova roteiros e vídeos e baixa as entregas.") + "</p>";
    h += '<ol class="pz-passos"><li><b>Briefing</b><span>o que combinamos</span></li><li><b>Roteiro</b><span>você aprova</span></li><li><b>Gravação e edição</b><span>comigo</span></li><li><b>Vídeo</b><span>você aprova e baixa em alta</span></li></ol>';
    if (PREVIA) h += '<p class="feito aj">Prévia: é assim que a marca vê a pasta dela. Os botões ficam desligados aqui.</p>';
    h += '<div class="num"><div><strong>' + cont.esp + '</strong><span>Para você aprovar</span></div><div><strong>' + cont.prod + '</strong><span>Em produção</span></div><div><strong>' + cont.ent + '</strong><span>Entregues</span></div></div>';
    h += '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px"><h2>Seus projetos</h2><span class="rot">Acompanhamento</span></div>';
    if (!jobs.length) h += '<p class="cartao">Ainda não há projetos na sua pasta. Assim que a Mari enviar um roteiro, ele aparece aqui.</p>';
    else {
      var ord = ordemMes(jobs);
      h += '<div class="lista">' + ord.map(function(j){
        var s = situacaoDoJob(j);
        return '<button type="button" class="job" data-job="' + esc(j.id) + '"><span class="info"><span class="nome">' + esc(j.produto || j.marca || "Projeto") + "</span>" +
          (j.resumo ? '<span class="meta">' + esc(j.resumo) + "</span>" : "") +
          (j.etapa_em ? '<span class="meta" style="font-size:11.5px">Atualizado em ' + quando(j.etapa_em) + "</span>" : "") +
          '<span class="et-agora"><b>' + esc(nomeEtapa(j)) + "</b>" + barraHtml(j) + "</span>" + etapasHtml(j) +
          '<span class="pz-prox' + (s.cls === "enviado" ? " sua" : "") + '">' + (s.cls === "enviado" ? "Sua vez: revisar e aprovar" : "Com a Mari: " + esc(nomeEtapa(j).toLowerCase())) + "</span></span>" +
          '<span class="seta" aria-hidden="true">›</span></button>';
      }).join("") + "</div>";
      // todas as aprovações, da mais nova para a mais antiga
      var todas = [];
      jobs.forEach(function(j){ j.envios.forEach(function(e){ if (e.tipo !== "roteiro" || j.doc) todas.push({ j: j, e: e }); }); });
      todas.sort(function(a, b){ return String(b.e.respondido_em || b.e.enviado_em || "").localeCompare(String(a.e.respondido_em || a.e.enviado_em || "")); });
      if (todas.length){
        h += '<h2>Todas as aprovações</h2><section class="cartao todas">' + todas.map(function(x){
          var e = x.e, quandoTxt = e.situacao === "enviado" ? "enviado em " + quando(e.enviado_em) : ROTULO[e.situacao].toLowerCase() + " em " + quando(e.respondido_em);
          return '<button type="button" class="linha" data-job="' + esc(x.j.id) + '"><span class="o"><span>' + esc(x.j.produto || x.j.marca || "Projeto") + " · " + (e.tipo === "video" && e.titulo ? esc(e.titulo) : NOME[e.tipo]) + (e.atual ? "" : " (versão anterior)") + '</span><span class="meta">' + quandoTxt + "</span></span>" +
            '<span class="pil p-' + e.situacao + '">' + ROTULO[e.situacao] + "</span></button>";
        }).join("") + "</section>";
      }
    }
    h += '<p class="pe">Área exclusiva da sua marca. Não compartilhe o link e a senha fora da equipe.</p>';
    pagina.innerHTML = h;
    var pl = pagina.querySelector(".pz-logo"); if (pl){ var ls = pl.getAttribute("data-logos").split("|"), k = 0; pl.onerror = function(){ k++; if (ls[k]) pl.src = ls[k]; else pl.remove(); }; }
  }

  // ---------- um projeto (dez/2026, v3: visual limpo na paleta da Mari) ----------
  function hashJob(){ var m = location.hash.match(/^#p=([^&]+)(?:&e=(\d+))?/); return m ? { job: decodeURIComponent(m[1]), e: m[2] ? Number(m[2]) : 0 } : { job: "", e: 0 }; }
  var IC = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    trava: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    baixar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    olho: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    balao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10H9l-5 4v-14Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    lapis: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  };
  // player do vídeo (refeito em 15/12/2026, pedido da Mari: "o cliente não tem tempo, tem que abrir na hora").
  // 1º a cópia leve do painel (e.video, link assinado, toca na hora); 2º o Drive (envios antigos, pela função se o direto
  // falhar); 3º o player do Drive. Na lista aparece só a foto de capa: o vídeo baixa uma vez só, quando a marca toca.
  function idDoDrive(e){ if (e.driveId) return e.driveId; var m = e.alta && /\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/.exec(e.alta.url || ""); return m ? (m[1] || m[2]) : ""; }
  function fotoDe(e, w){ var d = idDoDrive(e); return e.capa || (d ? "https://drive.google.com/thumbnail?id=" + encodeURIComponent(d) + "&sz=w" + w : ""); }
  // player do Drive: em alguns navegadores ele fica só carregando, por isso o botão que abre o vídeo direto no Drive vai sempre junto
  function driveHtml(d){
    var u = "https://drive.google.com/file/d/" + encodeURIComponent(d);
    return '<div class="pv-drive"><iframe class="pv-player" src="' + u + '/preview" allow="autoplay; fullscreen" allowfullscreen></iframe><a href="' + u + '/view" target="_blank" rel="noopener">Não abriu? Assista no Google Drive</a></div>';
  }
  function playerHtml(e, atual){
    var f = fotoDe(e, 720), d = idDoDrive(e);
    if (e.video || (e.driveId && !e.freio)) return '<div class="pv-vbox" data-vid="' + e.id + '"><video class="pv-player"' + (e.video ? "" : ' crossorigin="anonymous"') + ' controls playsinline controlslist="nodownload" preload="' + (atual ? "auto" : "none") + '"' + (f ? ' poster="' + esc(f) + '"' : "") + '></video><span class="pv-carrega">Carregando o vídeo...</span></div>';
    if (d) return driveHtml(d);
    return atual ? '<p class="meta pv-semv">' + (e.situacao === "enviado" ? "O vídeo não carregou. Atualize a página." : "A cópia deste vídeo não está mais guardada aqui.") + "</p>" : "";
  }
  function capaHtml(e){
    var f = fotoDe(e, 600);
    if (f) return '<img src="' + esc(f) + '" alt="" decoding="async">';
    if (e.video) return '<video src="' + esc(e.video) + '#t=0.8" muted playsinline preload="metadata" tabindex="-1"></video>';
    return "";
  }
  // vídeo antigo no Drive, pela função (GET com Range)
  function urlVideo(job, envio){
    var q = "?acao=video&job=" + encodeURIComponent(job) + "&envio=" + envio;
    if (PREVIA) return tokenFresco().then(function(t){ return FN + q + "&marca_id=" + encodeURIComponent(PREVIA) + "&t=" + encodeURIComponent(t || ""); });
    var g = ler(); return Promise.resolve(FN + q + "&s=" + encodeURIComponent(g ? g.s : ""));
  }
  // o mesmo vídeo no mesmo aparelho usa o mesmo link por um dia, para o navegador aproveitar o que já baixou (poupa o Supabase)
  function linkGuardado(novo){
    try{
      var caminho = new URL(novo).pathname, k = "mbVid:" + caminho, agora = Date.now();
      for (var i = localStorage.length - 1; i >= 0; i--){ var kk = localStorage.key(i); if (/^mbVid:/.test(kk) && !(JSON.parse(localStorage.getItem(kk)).ate > agora)) localStorage.removeItem(kk); }
      var g = JSON.parse(localStorage.getItem(k) || "null");
      if (g && g.u && new URL(g.u).pathname === caminho && new URL(g.u).origin === new URL(novo).origin) return g.u;
      var jwt = JSON.parse(atob(new URL(novo).searchParams.get("token").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      localStorage.setItem(k, JSON.stringify({ u: novo, ate: jwt.exp * 1000 - 3600000 }));
    }catch(_){}
    return novo;
  }
  function ligarVideos(j){
    pagina.querySelectorAll("[data-vid]").forEach(function(box){
      var id = Number(box.dataset.vid), e = j.envios.filter(function(y){ return y.id === id; })[0], v = box.querySelector("video");
      if (!e || !v) return;
      var noModal = !!box.closest(".pv-mplayer"), fontes = [], vez = -1, relogio = null, d = idDoDrive(e);
      var doPainel = e.video ? linkGuardado(e.video) : "", contou = false;
      if (e.video) fontes.push(function(){ return Promise.resolve(doPainel); });
      if (doPainel && doPainel !== e.video) fontes.push(function(){ return Promise.resolve(e.video); });
      if (e.driveId){
        fontes.push(function(){ return Promise.resolve("https://drive.usercontent.google.com/download?id=" + encodeURIComponent(e.driveId) + "&export=download&confirm=t"); });
        if (!e.freio) fontes.push(function(){ return urlVideo(j.id, id); }); // a função também gasta o Supabase: com o freio, só Drive
      }
      function pronto(){ clearTimeout(relogio); box.classList.add("pronto"); }
      v.addEventListener("loadeddata", function(){
        if (contou || !/\/storage\/v1\//.test(v.currentSrc || v.src)) return;
        contou = true; chamar({ acao: "tocou", job: j.id, envio: id }).catch(function(){});
      });
      ["loadeddata", "canplay", "playing"].forEach(function(ev){ v.addEventListener(ev, pronto); });
      v.addEventListener("waiting", function(){ if (!v.paused) box.classList.remove("pronto"); });
      if (!noModal) box.classList.add("pronto");
      function cair(){
        clearTimeout(relogio); if (!box.isConnected) return;
        box.outerHTML = d ? driveHtml(d)
          : '<div class="pv-vbox pv-falhou"><p>O vídeo não abriu. Confira a internet e tente de novo.</p><button type="button" class="pri" data-recarregar>Tentar de novo</button></div>';
      }
      function proxima(){
        clearTimeout(relogio); vez++;
        if (!box.isConnected) return;
        if (vez >= fontes.length){ cair(); return; }
        var t = v.currentTime || 0, minha = vez;
        // o play tem que sair no mesmo toque da marca (iPhone), por isso a primeira fonte entra sem esperar nada
        function poe(u){
          if (minha !== vez || !box.isConnected) return;
          if (u.indexOf("drive.usercontent") < 0 && !/portal-cliente/.test(u)) v.removeAttribute("crossorigin"); else v.setAttribute("crossorigin", "anonymous");
          v.src = u;
          if (t > 0.3) v.addEventListener("loadedmetadata", function(){ try{ v.currentTime = t; }catch(_){} }, { once: true });
          if (noModal){
            var p = v.play(); if (p && p.catch) p.catch(function(er){ if (er && er.name === "NotAllowedError") pronto(); });
            relogio = setTimeout(function(){ if (v.readyState < 2) proxima(); }, 15000);
          }
        }
        if (!vez && e.video) poe(doPainel); else fontes[vez]().then(poe).catch(proxima);
      }
      v.addEventListener("error", function(){ proxima(); });
      proxima();
    });
  }
  var abaAtual = {}; // job -> aba
  var escolhaDia = {}; // job -> dia escolhido antes de confirmar
  var escolhaHora = {}; // job -> horário escolhido antes de confirmar (dez/2026: das 18h em diante)
  var HORAS = ["18:00", "19:00", "20:00", "21:00", "22:00"];
  function horaBR(h){ return h ? h.slice(0, 2) + "h" : ""; }
  var ofertaJob = "";
  var vistos = {}; // envios que a marca já abriu nesta página (para o aviso "abriu") // job que acabou de ter vídeo aprovado (abre o popup dos pacotes)
  function brl(v){ return "R$ " + Number(v || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function dataBR(iso){ return iso ? iso.split("-").reverse().join("/") : ""; }
  function nomeSalvo(){ try{ return localStorage.getItem("mbPortalNome") || ""; }catch(e){ return ""; } }
  function campoNome(id){ return '<label>Seu nome<input type="text" id="' + id + '" maxlength="80" autocomplete="name" value="' + esc(nomeSalvo()) + '"></label>'; }

  // ---------- roteiro: lê o texto do Doc (tabelas achatadas) e separa info, ganchos, cenas e detalhes ----------
  var RQ_PULA = /^(roteiro\s*[|·\-]\s*v[ií]deo.*|status da aprova[cç][aã]o|como revisar.*|ganchos?\s*[·\-–:]\s*escolha.*|roteiro|roteiro\s*[·\-–|]\s*\D.*|\d+\.\s*(?:selecione|marque)\b.*|escolha|[aá]udio|imagem|v[ií]deo|refer[eê]ncia|o que eu falo|o que aparece|descrever toda .*|link ou foto|texto na tela)$/i;
  var RQ_INFO = /^(creator|marca|produto|entrega|formato|dura[cç][aã]o|onde vai rodar|plataforma|p[uú]blico|tipo de funil|tipo de ugc)\s*[:\-]\s*(.+)$/i;
  var RQ_SEC = /^(ideia do v[ií]deo|ideia|no set|lettering|tempo|pra confirmar com a marca|para confirmar com a marca|observa[cç][oõ]es|obs|objetivo|cta|chamada final|m[uú]sica|trilha|link de compra)\s*(?::\s*(.*))?$/i;
  var RQ_GANCHO = /^[\s☐□✅•*\-]*(?:gancho|op[cç][aã]o)\s*(\d+)\s*[:.)\-·–]*\s*(.*)$/i;
  var RQ_CENA = /^(cena|etapa|parte|bloco|story|stories|tela|take)\s*(\d+)\s*(?:[·:\-–|]\s*(.*))?$/i;
  var ROT_CAMPO = /^(cena|imagem|cena \/ imagem|[âa]ngulo|enquadramento|texto na tela|lettering|fala|voz|[aá]udio|voice ?over|b-?roll|a[çc][ãa]o|refer[eê]ncia|ref|obs(?:erva[çc][ãa]o)?)\s*[:\-]\s*(.*)$/i;
  var URL_RQ = /^https?:\/\/\S+$/i;
  function semAspas(t){ return String(t || "").trim().replace(/^["“”']+|["“”']+$/g, "").trim(); }
  function lerRoteiro(linhas){
    var r = { info: [], secs: [], ganchos: [], cenas: [], intro: [] }, modo = "", g = null, c = null, s = null;
    function poe(alvo, campo, t){ alvo[campo] = alvo[campo] ? alvo[campo] + "\n" + t : t; }
    linhas.forEach(function(l){
      var t = l.replace(/\t/g, " ").trim(), m;
      if (!t || /^[-_=]{5,}$/.test(t) || RQ_PULA.test(t) || /☐|_{6,}/.test(t) && /aprovado|revis[aã]o|ajustes/i.test(t)) return;
      if ((m = t.match(RQ_INFO)) && !c){ if (!/^(creator|marca|tipo de funil|tipo de ugc)$/i.test(m[1])) r.info.push({ rot: m[1], txt: m[2].trim() }); return; }
      if ((m = t.match(RQ_GANCHO))){ g = { n: m[1], fala: semAspas(m[2]), cena: "" }; r.ganchos.push(g); modo = "gancho"; return; }
      if ((m = t.match(RQ_CENA)) && t.length < 90){
        var ja = r.cenas.filter(function(x){ return x.n === m[2]; })[0];
        if (!m[3] && ja){ c = ja; modo = "img"; return; }
        c = { n: m[2], tipo: m[1], nome: (m[3] || "").trim(), fala: "", cena: "", tela: "", ref: "", obs: "" };
        c.rotulo = t.replace(/\s+/g, " "); r.cenas.push(c); modo = "fala"; return;
      }
      if ((m = t.match(ROT_CAMPO)) && m[2]){
        var k = m[1].toLowerCase(), alvo = c || null;
        var campo = /fala|voz|[aá]udio|voice/.test(k) ? "fala" : /texto|lettering/.test(k) ? "tela" : /^ref/.test(k) ? "ref" : /obs/.test(k) ? "obs" : "cena";
        var txt = (/[âa]ngulo|enquadramento|b-?roll/.test(k) ? m[1] + ": " : "") + (campo === "fala" ? semAspas(m[2]) : m[2].trim());
        if (alvo){ poe(alvo, campo, txt); modo = campo === "fala" ? "fala" : "img"; }
        else r.intro.push(m[1] + ": " + m[2].trim());
        return;
      }
      if ((m = t.match(RQ_SEC)) && t.length < 60){ s = { rot: m[1], txt: (m[2] || "").trim() }; r.secs.push(s); modo = "sec"; c = null; return; }
      if (URL_RQ.test(t) && (c || g) && (modo === "fala" || modo === "img" || modo === "gancho")){ poe(modo === "gancho" ? g : c, "ref", t); return; }
      if (modo === "gancho" && g){ if (!g.fala) g.fala = semAspas(t); else poe(g, "cena", t); return; }
      if (c && (modo === "fala" || modo === "img")){
        if (/^["“]/.test(t)) poe(c, "fala", semAspas(t));
        else if (modo === "fala") poe(c, "fala", semAspas(t));
        else if (!c.cena) c.cena = t;
        else if (t.length < 60) poe(c, "ref", t);
        else poe(c, "cena", t);
        return;
      }
      if (modo === "sec" && s){ poe(s, "txt", t); return; }
      r.intro.push(t);
    });
    // "Texto na tela: ..." no meio da descrição da cena vai para a linha própria
    r.cenas.forEach(function(c){
      c.cena = String(c.cena || "").split("\n").map(function(l){
        var m = l.match(/^(.*?)[\s.]*\btexto na tela\s*:\s*(.+)$/i);
        if (!m || !m[1].trim()) return l;
        c.tela = c.tela ? m[2].trim() + "\n" + c.tela : m[2].trim();
        return m[1].trim().replace(/[,;]$/, "") + (/[.!?]$/.test(m[1].trim()) ? "" : ".");
      }).join("\n");
    });
    return r;
  }
  // projetos em ordem de mês (06/12/2026, pedido da Mari): "SBP · Outubro", "· Novembro", "· Dezembro"; virada do ano conta
  var MESES_N = ["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  function mesDoJob(j){ var t = String(j.produto || j.marca || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    for (var i = 0; i < 12; i++) if (new RegExp("\\b" + MESES_N[i] + "\\b").test(t)) return i + 1; return 0; }
  function ordemMes(jobs){
    var ms = jobs.map(mesDoJob), virada = ms.some(function(m){ return m >= 10; }) && ms.some(function(m){ return m && m <= 3; });
    var chave = function(j){ var m = mesDoJob(j); return m ? (virada && m <= 3 ? m + 12 : m) : 99; };
    return jobs.map(function(j, i){ return [j, i]; }).sort(function(a, b){ return (chave(a[0]) - chave(b[0])) || (a[1] - b[1]); }).map(function(x){ return x[0]; });
  }
  function roteirosDe(texto){
    var L = String(texto || "").replace(/\r/g, "").split("\n"), blocos = [], cur = null;
    L.forEach(function(l){
      if (/^\s*roteiro\s*0*\d+\b/i.test(l)){ cur = { titulo: l.trim(), linhas: [] }; blocos.push(cur); return; }
      if (!cur){ cur = { titulo: "", linhas: [] }; blocos.push(cur); }
      cur.linhas.push(l);
    });
    blocos = blocos.filter(function(b){ return b.titulo || b.linhas.join("").trim(); });
    var cabeca = null;
    if (blocos.length > 1 && !blocos[0].titulo) cabeca = blocos.shift(); // cabeçalho do documento (produto, formato...)
    return blocos.map(function(b, i){
      var n = String(i + 1), m = b.titulo.match(/roteiro\s*(\d+)/i); if (m) n = String(Number(m[1]));
      var r = lerRoteiro((cabeca ? cabeca.linhas : []).concat(b.linhas));
      r.n = n; r.titulo = b.titulo ? b.titulo.replace(/^\s*roteiro\s*\d+\s*[:·\-–|]?\s*/i, "") : "";
      return r;
    });
  }
  // comentários de uma cena: o trecho começa com o rótulo dela ("Cena 2 · Prova")
  function daCena(c, rot){ var t = String(c.texto || ""); return t.indexOf('Sobre "' + rot + '"') === 0 || t.indexOf('Sobre "' + rot + " · ") === 0; }
  function textoCom(c){ return String(c.texto || "").replace(/^Sobre "[^"]*":\s*/, ""); }
  function inicial(n){ return esc(String(n || "?").trim().charAt(0).toUpperCase() || "?"); }
  function comsHtml(lista, j){
    if (!lista.length) return "";
    var resp = ((j && j.historico) || []).filter(function(x){ return x.resposta_a; });
    return '<div class="rq-coms">' + lista.map(function(c){
      var sug = c.tipo === "sugestao", rs = resp.filter(function(r){ return r.resposta_a === c.id; });
      return '<div class="rq-com' + (sug ? " sug" : "") + '">' +
        '<div class="rq-com-cab"><span class="rq-av">' + inicial(c.autor) + '</span><b>' + esc(c.autor || "Marca") + "</b><span>" + (sug ? "sugeriu uma mudança" : "comentou") + " · " + quando(c.em) + "</span></div>" +
        (sug ? '<p class="rq-sug-txt"><small>Como deveria ficar</small>' + linhasP(textoCom(c)) + "</p>" : "<p>" + linhasP(textoCom(c)) + "</p>") +
        rs.map(function(r){ var mari = /^mari$/i.test(String(r.autor || "").trim());
          return '<div class="rq-resp"><div class="rq-com-cab"><span class="rq-av' + (mari ? " mari" : "") + '">' + inicial(r.autor) + "</span><b>" + esc(mari ? "Mari Bonetto" : r.autor || "Marca") + "</b><span>" + quando(r.em) + "</span></div><p>" + linhasP(r.texto) + "</p></div>"; }).join("") +
        (c.id ? '<button type="button" class="rq-responder" data-responder="' + c.id + '">Responder</button>' : "") + "</div>";
    }).join("") + "</div>";
  }
  // referência da cena: link de imagem (ou arquivo do Drive) vira miniatura; outro link vira botão; texto vira etiqueta
  function driveId(u){ var m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=|thumbnail\?id=)([\w-]{20,})/); return m ? m[1] : ""; }
  function refsHtml1(texto){
    var itens = String(texto || "").split(/\n+/).map(function(x){ return x.trim(); }).filter(Boolean);
    if (!itens.length) return '<span class="rq-vazio">—</span>';
    return '<div class="rq-refs">' + itens.map(function(u){
      if (!URL_RQ.test(u)) return '<span class="rq-ref">' + esc(u) + "</span>";
      var id = driveId(u), img = /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(u) ? u : id ? "https://drive.google.com/thumbnail?id=" + id + "&sz=w600" : "";
      if (img) return '<a class="rq-ref-img" href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(img) + '" alt="Referência" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add(\'falhou\');this.remove()"><span>Abrir referência</span></a>';
      var dom = u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0];
      return '<a class="rq-ref-link" href="' + esc(u) + '" target="_blank" rel="noopener">' + IC.link + "<span>" + esc(/instagram/.test(dom) ? "Ver no Instagram" : /tiktok/.test(dom) ? "Ver no TikTok" : /youtu/.test(dom) ? "Ver no YouTube" : dom) + "</span></a>";
    }).join("") + "</div>";
  }
  function linhasP(t){ return esc(t).split(/\n+/).map(function(x){ return "<span>" + x + "</span>"; }).join(""); }
  function quadroRoteiro(j, env, r, aberto, varios){
    var evs = j.historico.filter(function(x){ return x.envio_id === env.id && String(x.parte || "") === r.n; });
    var apr = evs.filter(function(x){ return x.tipo === "aprovado"; })[0];
    var aprTudo = env.situacao === "aprovado" && !apr && roteirosDe(env.conteudo).length === 1 ? j.historico.filter(function(x){ return x.envio_id === env.id && x.tipo === "aprovado"; })[0] : apr;
    var coms = evs.filter(function(x){ return (x.tipo === "comentario" || x.tipo === "sugestao") && !x.resposta_a; }), usados = [];
    var pode = !aprTudo && env.situacao !== "ajustes";
    var nAj = coms.length;
    var pil = aprTudo ? '<span class="pill ok">Aprovado</span>' : nAj ? '<span class="pill aj">' + nAj + (nAj > 1 ? " ajustes pedidos" : " ajuste pedido") + "</span>" : '<span class="pill">Para aprovar</span>';
    var h = '<section class="rq' + (aberto ? " aberto" : "") + '" data-rq="' + esc(r.n) + '">';
    if (varios) h += '<button type="button" class="rq-cab" data-rq-abrir="' + esc(r.n) + '"><span class="rq-cab-t"><span class="pg-eyebrow">Roteiro ' + esc(r.n.padStart(2, "0")) + "</span><b>" + esc(r.titulo || (r.cenas[0] && r.cenas[0].nome) || "Roteiro " + r.n) + "</b></span>" + pil + '<span class="rq-seta" aria-hidden="true">' + (aberto ? "−" : "+") + "</span></button>";
    if (!aberto) return h + "</section>";
    h += '<div class="rq-corpo">';
    if (!varios) h += '<div class="rq-status">' + pil + "</div>";
    if (aprTudo) h += '<p class="rq-feito">' + IC.ok + '<span>Aprovado por <b>' + esc(aprTudo.autor || "Marca") + "</b> em " + quando(aprTudo.em) + (aprTudo.gancho ? '<br><small>Gancho escolhido: “' + esc(aprTudo.gancho) + "”</small>" : "") + "</span></p>";
    else if (env.situacao === "ajustes") h += '<p class="rq-feito aj">Ajustes pedidos. A Mari vai mandar a nova versão aqui.</p>';
    if (r.info.length) h += '<dl class="rq-info">' + r.info.map(function(i){ return "<div><dt>" + esc(i.rot.charAt(0).toUpperCase() + i.rot.slice(1).toLowerCase()) + "</dt><dd>" + esc(i.txt) + "</dd></div>"; }).join("") + "</dl>";
    var base = r.secs.filter(function(s){ return /ideia|objetivo/i.test(s.rot) && s.txt; });
    if (base.length) h += '<div class="rq-base">' + base.map(function(s){ return '<div><span class="pg-eyebrow">' + esc(s.rot) + "</span><p>" + linhasP(s.txt) + "</p></div>"; }).join("") + "</div>";
    if (r.intro.length) h += '<div class="rq-intro">' + r.intro.map(function(t){ return "<p>" + esc(t) + "</p>"; }).join("") + "</div>";
    var passo = 0;
    if (r.ganchos.length){
      var esc0 = aprTudo && aprTudo.gancho, comG = coms.filter(function(c){ return daCena(c, "Ganchos"); }); usados = usados.concat(comG);
      h += '<div class="rq-passo"><span class="rq-num">' + (++passo) + '</span><div><h3>Escolha o gancho</h3><p>É a primeira frase do vídeo. Marque a opção que você prefere.</p></div></div>';
      h += '<div class="rq-ganchos">' + r.ganchos.map(function(g, k){
        var marcado = esc0 ? esc0 === g.fala : k === 0;
        return '<label class="rq-g"><input type="radio" name="g' + env.id + "-" + r.n + '" value="' + esc(g.fala) + '"' + (marcado ? " checked" : "") + (aprTudo ? " disabled" : "") + '><span class="rq-g-op">Opção ' + esc(g.n) + '</span><span class="rq-fala">“' + esc(g.fala) + "”</span>" +
          (g.cena ? '<span class="rq-g-cena"><small>Cena</small>' + linhasP(g.cena) + "</span>" : "") + (g.ref ? '<span class="rq-g-cena"><small>Referência</small>' + refsHtml1(g.ref) + "</span>" : "") + "</label>";
      }).join("") + "</div>";
      h += '<div class="rq-linha-g" data-cena="Ganchos">' + comsHtml(comG, j) + (pode ? '<div class="rq-bts"><button type="button" class="rq-aj" data-cena-sug>' + IC.lapis + 'Sugerir mudança</button><button type="button" class="rq-aj" data-cena-com>' + IC.balao + "Comentar</button></div>" : "") + "</div>";
    }
    if (r.cenas.length){
      h += '<div class="rq-passo"><span class="rq-num">' + (++passo) + '</span><div><h3>Revise cena por cena</h3><p>O que aparece, o que eu falo, o texto na tela e a referência de cada cena. Se algo precisar mudar, peça na própria cena.</p></div></div>';
      // tabela fixa Cena | Áudio | Lettering | Referência (padrão da Mari, 06/12/2026)
      h += '<div class="rq-tab"><div class="rq-tab-cab" aria-hidden="true"><span>Cena</span><span>Áudio</span><span>Lettering</span><span>Referência</span></div>' + r.cenas.map(function(c){
        var rot = c.rotulo, comC = coms.filter(function(x){ return daCena(x, rot); }); usados = usados.concat(comC);
        var tipo = c.tipo.charAt(0).toUpperCase() + c.tipo.slice(1).toLowerCase() + " " + c.n;
        return '<div class="rq-cena' + (comC.length ? " tem-aj" : "") + '" data-cena="' + esc(rot) + '">' +
          '<div class="rq-cena-top"><span class="rq-cena-n">' + esc(String(c.n).padStart(2, "0")) + "</span><b>" + esc(c.nome ? tipo + " · " + c.nome : tipo) + "</b>" +
          (comC.length ? '<span class="pill aj">Ajuste pedido</span>' : "") + (pode ? '<span class="rq-bts"><button type="button" class="rq-aj" data-cena-sug>' + IC.lapis + 'Sugerir mudança</button><button type="button" class="rq-aj" data-cena-com>' + IC.balao + "Comentar</button></span>" : "") + "</div>" +
          '<div class="rq-cena-g">' +
          '<div class="rq-col rq-img"><span class="rq-rot">Cena</span>' + (c.cena ? '<p class="pg-tx" tabindex="0">' + linhasP(c.cena) + "</p>" : '<span class="rq-vazio">—</span>') + (c.obs ? '<p class="rq-obs-c"><small>Obs.</small>' + linhasP(c.obs) + "</p>" : "") + "</div>" +
          '<div class="rq-col rq-voz"><span class="rq-rot">Áudio</span>' + (c.fala ? '<p class="rq-fala pg-tx" tabindex="0">“' + linhasP(c.fala) + "”</p>" : '<span class="rq-vazio">Sem fala nesta cena</span>') + "</div>" +
          '<div class="rq-col rq-let' + (c.tela ? '' : ' vazia') + '"><span class="rq-rot">Lettering</span>' + (c.tela ? '<p class="pg-tx" tabindex="0">' + linhasP(c.tela) + "</p>" : '<span class="rq-vazio">—</span>') + "</div>" +
          '<div class="rq-col rq-refc' + (c.ref ? '' : ' vazia') + '"><span class="rq-rot">Referência</span>' + refsHtml1(c.ref) + "</div></div>" +
          comsHtml(comC, j) + "</div>";
      }).join("") + "</div>";
    }
    var noSet = r.secs.filter(function(s){ return /no set/i.test(s.rot) && s.txt; });
    if (noSet.length) h += '<div class="rq-set"><span class="rq-sec-t">No set</span>' + noSet.map(function(s){ return '<div class="rq-set-box">' + IC.ok + "<p>" + linhasP(s.txt) + "</p></div>"; }).join("") + "</div>";
    var resto = r.secs.filter(function(s){ return base.indexOf(s) < 0 && noSet.indexOf(s) < 0 && s.txt; });
    if (resto.length) h += '<div class="rq-det">' + resto.map(function(s){ return '<div><span class="pg-eyebrow">' + esc(s.rot) + "</span><p>" + linhasP(s.txt) + "</p></div>"; }).join("") + "</div>";
    var gerais = coms.filter(function(c){ return usados.indexOf(c) < 0; });
    h += '<div class="rq-fim" data-final-rq>';
    if (gerais.length) h += '<div class="rq-gerais"><span class="pg-eyebrow">Comentários gerais</span>' + comsHtml(gerais, j) + "</div>";
    if (pode){
      h += '<div class="rq-passo"><span class="rq-num">' + (++passo) + '</span><div><h3>Tudo certo?</h3><p>Aprove o roteiro para eu seguir para a gravação. Se preferir, deixe um comentário geral.</p></div></div>';
      h += '<div class="pg-form" data-form-rq hidden><strong data-ft></strong><p class="pg-trecho" data-trecho-sel hidden></p>' +
        '<label data-campo-com>Seu comentário<textarea data-com maxlength="2000" placeholder="Ex.: trocar a palavra “kit” por “conjunto”"></textarea></label>' + campoNome("n" + env.id + "-" + r.n) +
        '<p class="erro" data-erro hidden></p><div class="dupla"><button type="button" data-cancelar-rq>Voltar</button><button type="button" class="pri" data-enviar-rq>Enviar</button></div></div>';
      h += '<div class="pg-acoes" data-acoes-rq><button type="button" data-rq-com>Comentário geral</button><button type="button" class="pri" data-rq-apr>Aprovar roteiro</button></div>';
    }
    return h + "</div></div></section>";
  }
  function abaRoteiro(j){
    var env = j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual; })[0];
    if (j.doc) return '<section class="pg-bloco-v"><p class="meta">Toque para abrir o roteiro, escolher o gancho, comentar e aprovar.</p><a class="botao" href="' + esc(j.doc) + '" target="_blank" rel="noopener">Abrir o roteiro</a></section>';
    if (!env || !String(env.conteudo || "").trim()) return '<p class="pg-vazio">O roteiro aparece aqui assim que a Mari enviar.</p>';
    var rs = roteirosDe(env.conteudo), ab = abaAtual[j.id + ":rq"];
    // aviso de como revisar (texto da Mari, 04/12/2026); some quando o roteiro já foi aprovado
    var h = env.situacao === "aprovado" ? "" : '<div class="pv-aviso">' + IC.lapis + '<div><b>Como revisar</b><p>Passe o mouse (ou toque) em qualquer texto pra sugerir uma mudança ou comentar. Escolha o gancho que mais combina com a marca e, quando estiver tudo certo, aprove no fim de cada roteiro.</p></div></div>';
    h += '<div class="pg-sub"><span>Versão ' + env.versao + " · enviada em " + quando(env.enviado_em) + "</span>" + (rs.length > 1 ? "<span>" + rs.length + " roteiros</span>" : "") + "</div>";
    h += rs.map(function(r, i){ return quadroRoteiro(j, env, r, ab ? ab === r.n : (rs.length === 1 || i === 0), rs.length > 1); }).join("");
    if (temBriefing(j)) h += '<p class="meta">O briefing da marca (observações, do\'s e don\'ts e referências) fica na aba <b>Briefing</b>.</p>';
    var antigos = j.envios.filter(function(e){ return e.tipo === "roteiro" && !e.atual; });
    if (antigos.length) h += '<details class="pg-det"><summary>Versões anteriores do roteiro (' + antigos.length + ")</summary>" + antigos.reverse().map(function(e){ return '<div class="meta">Versão ' + e.versao + " · " + ROTULO[e.situacao] + '</div><div class="roteiro">' + roteiroHtml(e.conteudo) + "</div>"; }).join("") + "</details>";
    return h;
  }
  // (13/12/2026, pedido da Mari) a marca já vê a identidade dela (logo e cores) na tela da senha e na lista de projetos
  function carregarMarcasP(){
    if (MARCAS && Object.keys(MARCAS).length) return Promise.resolve(MARCAS);
    return fetch("marcas.json?v=" + Date.now().toString().slice(0, 7)).then(function(r){ return r.ok ? r.json() : {}; }).then(function(m){ MARCAS = m || {}; return MARCAS; }).catch(function(){ MARCAS = MARCAS || {}; return MARCAS; });
  }
  function idNoLogin(marca){
    var j = { marca: marca, extra: {} };
    carregarMarcasP().then(function(){
      if (!document.getElementById("f-entrar")) return;
      aplicarPaleta(j);
      var logos = logosDe(j); if (!logos.length || document.getElementById("lg-logo")) return;
      var im = document.createElement("img");
      im.id = "lg-logo"; im.className = "lg-logo"; im.alt = marcaLimpa(marca); im.referrerPolicy = "no-referrer";
      var fila = logos.slice(1);
      function proxima(){ if (fila.length) im.src = fila.shift(); else im.remove(); }
      im.addEventListener("error", proxima);
      im.addEventListener("load", function(){ if (im.naturalWidth < 48) proxima(); });
      im.src = logos[0];
      var t = document.getElementById("t-marca"); t.parentNode.insertBefore(im, t);
    });
  }
  function idDaPasta(){
    if (!dados) return null;
    var js = dados.jobs || [], comPal = js.filter(function(x){ return x.extra && x.extra.paleta && (x.extra.paleta.cores || []).length; })[0];
    return { marca: dados.marca || (js[0] && js[0].marca) || "", extra: comPal ? { paleta: comPal.extra.paleta } : {} };
  }

  // ---------- aba Briefing (06/12/2026, pedido da Mari): logo e paleta da marca, observação, do's e don'ts e links ----------
  function temBriefing(j){
    var x = j.extra || {}, r = x.refs || {};
    return !!(x.obs || (r.links || []).length || (r.pode || []).length || (r.naoPode || []).length || paletaDe(j));
  }
  // paleta: a que o painel mandou (extra.paleta) ou a de cliente/marcas.json (logo e cores de cada marca)
  var MARCAS = null;
  function carregarMarcas(){ if (MARCAS) return; MARCAS = {}; fetch("marcas.json?v=" + Date.now().toString().slice(0, 7)).then(function(r){ return r.ok ? r.json() : {}; }).then(function(m){ MARCAS = m || {}; if (dados) desenhar(); }).catch(function(){}); }
  function chaveMarcaCli(j){ return marcaLimpa(j.marca || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function daMarca(j){ return (MARCAS || {})[chaveMarcaCli(j)] || null; }
  function paletaDe(j){ var p = (j.extra || {}).paleta, m = daMarca(j); if (!(p && (p.cores || []).length) && m) p = m.paleta; return p && (p.cores || []).length ? p : null; }
  // briefing completo (06/12/2026): blocos "Rótulo: valor" ou "Rótulo:" + itens viram linhas com rótulo
  function obsBriefing(t){
    return '<div class="bf-info">' + String(t).split(/\n{2,}/).map(function(b){
      var m = b.match(/^([^:\n]{2,40}):\s*([\s\S]*)$/);
      if (!m) return "<p>" + linhasP(b) + "</p>";
      var itens = m[2].split("\n").map(function(x){ return x.replace(/^\s*[•\-*]\s*/, "").trim(); }).filter(Boolean);
      return '<div class="bf-lin"><b>' + esc(m[1]) + "</b>" + (itens.length > 1 ? "<ul>" + itens.map(function(i){ return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>" : "<span>" + esc(itens[0] || "") + "</span>") + "</div>";
    }).join("") + "</div>";
  }
  // (dez/2026, pedido da Mari) logo e paleta ficam sempre à vista; o resto do briefing minimiza e abre (lembrado no aparelho)
  var BF_FECHADOS = (function(){ try { return JSON.parse(localStorage.getItem("bfFechados") || "{}") || {}; } catch (e) { return {}; } })();
  function bfMin(k, titulo){
    return '<details class="bf-card bf-min" data-bf="' + k + '"' + (BF_FECHADOS[k] ? "" : " open") + '><summary><span class="pg-eyebrow">' + esc(titulo) + '</span><span class="bf-min-txt"></span></summary>';
  }
  document.addEventListener("toggle", function(e){
    var d = e.target;
    if (!d || !d.matches || !d.matches("details[data-bf]")) return;
    BF_FECHADOS[d.getAttribute("data-bf")] = !d.open;
    try { localStorage.setItem("bfFechados", JSON.stringify(BF_FECHADOS)); } catch (er) {}
  }, true);
  function abaBriefing(j){
    var unico = function(a){ var v = {}; return (a || []).filter(function(t){ var k = String(t).toLowerCase().replace(/\s+/g, " ").trim(); if (!k || v[k]) return false; v[k] = 1; return true; }); };
    var x = j.extra || {}, r = x.refs || {}, ls = unico(r.links), pode = unico(r.pode), nao = unico(r.naoPode), pal = paletaDe(j), logos = logosDe(j);
    var h = '<div class="bf">';
    if (pal || logos.length) h += '<section class="bf-card"><span class="pg-eyebrow">Identidade da marca</span><div class="bf-marca">' +
      (logos.length ? '<img class="bf-logo" src="' + esc(logos[0]) + '" alt="' + esc(marcaLimpa(j.marca || "")) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : "") +
      (pal ? '<div class="bf-pal">' + pal.cores.map(function(c){ return '<button type="button" class="bf-cor" data-copiar-cor="' + esc(c.hex) + '" title="Copiar ' + esc(c.hex) + '"><i style="background:' + esc(c.hex) + '"></i><b>' + esc(c.nome || "") + "</b><span>" + esc(c.hex.toUpperCase()) + "</span></button>"; }).join("") + "</div>" : "") + "</div></section>";
    if (x.obs) h += bfMin("obs", "Briefing da campanha") + obsBriefing(x.obs) + "</details>";
    if (pode.length || nao.length) h += bfMin("dd", "Do's e don'ts da campanha") + '<div class="bf-dd">' +
      '<div class="faz"><h4>Do\'s · Pode falar</h4><ul>' + (pode.length ? pode.map(function(t){ return "<li>" + esc(t) + "</li>"; }).join("") : "<li>—</li>") + "</ul></div>" +
      '<div class="nao"><h4>Don\'ts · Não pode falar</h4><ul>' + (nao.length ? nao.map(function(t){ return "<li>" + esc(t) + "</li>"; }).join("") : "<li>—</li>") + "</ul></div></div></details>";
    if (ls.length){
      var imgs = ls.filter(function(l){ return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(l); }), links = ls.filter(function(l){ return imgs.indexOf(l) < 0; });
      h += bfMin("refs", "Referências") +
        (imgs.length ? '<div class="pg-imgs">' + imgs.map(function(l){ return '<a href="' + esc(l) + '" target="_blank" rel="noopener"><img src="' + esc(l) + '" alt="" loading="lazy"></a>'; }).join("") + "</div>" : "") +
        (links.length ? '<ul class="pg-links">' + links.map(function(l){ return '<li><a href="' + esc(l) + '" target="_blank" rel="noopener">' + esc(l.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)) + "</a></li>"; }).join("") + "</ul>" : "") + "</details>";
    }
    if (h === '<div class="bf">') h += '<p class="pg-vazio">O briefing da marca aparece aqui assim que a Mari cadastrar.</p>';
    return h + "</div>";
  }
  // a página inteira do projeto na paleta da marca (cores que o painel manda em extra.paleta)
  function aplicarPaleta(j){
    var st = document.documentElement.style, p = j ? paletaDe(j) : null;
    [["--c-pri", "principal"], ["--c-tit", "titulo"], ["--c-ace", "destaque"], ["--c-ace2", "destaque"], ["--c-fundo", "fundo"]].forEach(function(v){
      if (p && /^#[0-9a-f]{3,8}$/i.test(p[v[1]] || "")) st.setProperty(v[0], p[v[1]]); else st.removeProperty(v[0]);
    });
  }
  // fotos de capa (dez/2026): a Mari manda opções e a marca escolhe uma
  var escolhaCapa = {};
  function capasHtml(j){
    var x = j.extra || {}, cs = x.capas || [], sel = escolhaCapa[j.id] || x.capaEscolhida || "";
    var h = '<section class="pg-bloco-v pg-capas"><h3>Foto de capa</h3><p class="meta">' + (cs.length > 1 ? "Toque na opção que você prefere e confirme." : "Toque na capa para aprovar.") + '</p><div class="pg-capas-g">';
    h += cs.map(function(o, i){
      var es = o.id === sel;
      return '<button type="button" class="pg-capa' + (es ? " sel" : "") + '" data-capa="' + esc(o.id) + '"><img src="' + esc(o.url) + '" alt="' + esc(o.nome || "Opção " + (i + 1)) + '" loading="lazy"><span>' + esc(o.nome || "Opção " + (i + 1)) + (o.id === x.capaEscolhida ? (cs.length > 1 ? " · escolhida" : " · aprovada") : "") + "</span></button>";
    }).join("") + "</div>";
    if (escolhaCapa[j.id] && escolhaCapa[j.id] !== x.capaEscolhida) h += '<div class="pg-form" data-form-capa>' + campoNome("n-capa") + '<p class="erro" data-erro hidden></p><button type="button" class="pri" data-confirmar-capa>' + (cs.length > 1 ? "Confirmar esta capa" : "Aprovar a capa") + "</button></div>";
    else if (x.capaEscolhida) h += '<p class="pg-ok">Capa ' + (cs.length > 1 ? "escolhida" : "aprovada") + (x.capaPor ? " por " + esc(x.capaPor) : "") + "." + (cs.length > 1 ? " Para trocar, toque em outra opção." : "") + "</p>";
    return h + "</section>";
  }
  // calendário da postagem (só publi): dias ocupados riscados, passado desligado
  function calendarioHtml(j){
    var x = j.extra || {}, hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var mesK = abaAtual[j.id + ":mes"] || (x.dataPostagem ? x.dataPostagem.slice(0, 7) : hoje.toISOString().slice(0, 7));
    var a = Number(mesK.slice(0, 4)), mm = Number(mesK.slice(5, 7)) - 1, ini = new Date(a, mm, 1), dias = new Date(a, mm + 1, 0).getDate();
    var nomeMes = ini.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    var sel = escolhaDia[j.id] || x.dataPostagem || "";
    var h = '<div class="pg-cal"><div class="pg-cal-cab"><b>' + esc(nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)) + '</b><span><button type="button" data-mes="-1" aria-label="Mês anterior">‹</button><button type="button" data-mes="1" aria-label="Próximo mês">›</button></span></div><div class="pg-cal-g">';
    h += ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map(function(d){ return "<i>" + d + "</i>"; }).join("");
    for (var k = 0; k < ini.getDay(); k++) h += "<span></span>";
    for (var d = 1; d <= dias; d++){
      var iso = a + "-" + String(mm + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0"), dt = new Date(a, mm, d);
      var oc = (x.ocupados || []).indexOf(iso) >= 0 && iso !== x.dataPostagem, pass = dt < hoje;
      h += '<button type="button" class="d' + (iso === sel ? " sel" : oc ? " oc" : pass ? " pa" : " li") + '"' + (oc || pass ? " disabled" : "") + ' data-dia="' + iso + '">' + d + "</button>";
    }
    h += '</div><div class="pg-leg"><span class="li"></span>Livre <span class="sel"></span>Escolhido <span class="pa"></span>Indisponível</div></div>';
    var dia = escolhaDia[j.id] || x.dataPostagem || "", hora = escolhaHora[j.id] || x.horaPostagem || "";
    if (dia) h += '<div class="pg-horas"><b>Horário da postagem</b><div>' + HORAS.map(function(hh){ return '<button type="button" data-hora="' + hh + '" class="' + (hh === hora ? "sel" : "") + '">' + horaBR(hh) + "</button>"; }).join("") + "</div></div>";
    var mudou = escolhaDia[j.id] || escolhaHora[j.id];
    if (x.dataPostagem && !mudou) h += '<p class="pg-ok">Postagem combinada para <b>' + dataBR(x.dataPostagem) + (x.horaPostagem ? " às " + horaBR(x.horaPostagem) : "") + "</b>." + (x.horaPostagem ? " Para trocar, toque em outro dia ou horário." : " Escolha o horário acima.") + "</p>";
    else if (mudou && dia && hora) h += '<div class="pg-form" data-form-dia>' + campoNome("n-dia") + '<p class="erro" data-erro hidden></p><button type="button" class="pri" data-confirmar-dia>Confirmar ' + dataBR(dia) + " às " + horaBR(hora) + "</button></div>";
    else if (dia) h += '<p class="pg-ok neutro">Agora escolha o horário.</p>';
    else h += '<p class="pg-ok neutro">Escolha um dia livre no calendário.</p>';
    return h;
  }
  // ---------- aba Vídeos: grade limpa; assistir abre o player por cima, sem sair da página ----------
  function abaVideos(j){
    var x = j.extra || {}, es = entregasDe(j), h = "", grade = "", stories = "";
    if (!es.length) h += '<p class="pg-vazio">Os vídeos aparecem aqui assim que a Mari enviar.</p>';
    else {
      var pend = es.filter(function(a){ return a.atual.situacao !== "aprovado"; }).length;
      h += pend
        ? '<div class="pv-aviso">' + IC.olho + '<div><b>Assista aqui, na versão com marca d\'água</b><p>Os vídeos abrem neste painel para você aprovar. Assim que aprovar, o arquivo final em alta qualidade e sem marca d\'água fica liberado para baixar no Google Drive.</p></div></div>'
        : '<div class="pv-aviso ok">' + IC.ok + '<div><b>Tudo aprovado</b><p>Os arquivos finais, em alta qualidade e sem marca d\'água, estão liberados. Toque em Baixar em cada vídeo.</p></div></div>';
      // dez/2026: Reels primeiro, Stories numa parte própria embaixo da legenda e da capa
      var ehStory = function(a){ return /\bstor(y|ies)\b/i.test(a.titulo + " " + (a.atual.entrega || "")); };
      var cartoes = function(lista){ return '<div class="pv-grade">' + lista.map(function(a){
        var e = a.atual, ok = e.situacao === "aprovado";
        return '<article class="pv-card">' +
          '<button type="button" class="pv-thumb" data-entrega="' + e.id + '" aria-label="Assistir ' + esc(a.titulo) + '">' + capaHtml(e) +
          '<span class="pv-play">' + IC.play + "</span>" + (!ok && e.marcaDagua ? '<span class="pv-md">com marca d\'água</span>' : "") + "</button>" +
          '<div class="pv-info">' + (/^\s*v[ií]deo\s*\d/i.test(a.titulo) && a.envios.length < 2 ? "" : '<span class="pg-eyebrow">' + (/^\s*v[ií]deo\s*\d/i.test(a.titulo) ? "" : "Vídeo " + String(a.n).padStart(2, "0") + (a.envios.length > 1 ? " · " : "")) + (a.envios.length > 1 ? "versão " + a.envios.length : "") + "</span>") + "<b>" + esc(a.titulo) + '</b><span class="pill ' + (ok ? "ok" : e.situacao === "enviado" ? "" : "aj") + '">' + ROTULO[e.situacao] + "</span></div>" +
          '<div class="pv-bts"><button type="button" data-entrega="' + e.id + '">' + IC.play + (e.situacao === "enviado" ? "Assistir e aprovar" : "Assistir") + "</button>" +
          (ok && e.alta ? '<a class="pv-baixar" href="' + esc(e.alta.url) + '" target="_blank" rel="noopener">' + IC.baixar + "Baixar</a>" : '<span class="pv-trava" title="Libera depois da aprovação">' + IC.trava + (ok ? "Liberando" : "Baixar") + "</span>") +
          "</div>" + (e.conteudo ? '<div class="pv-crec"><span class="pg-eyebrow">Recado da Mari</span><p>' + esc(e.conteudo) + "</p></div>" : "") + "</article>";
      }).join("") + "</div>"; };
      var rs = es.filter(function(a){ return !ehStory(a); }), ss = es.filter(ehStory);
      var pendR = rs.filter(function(a){ return a.atual.situacao === "enviado"; }).length;
      if (rs.length) grade = '<h3 class="pv-sec">Reels</h3>' + (pendR > 1 ? '<p class="meta pv-dica">' + pendR + " vídeos esperando sua resposta. Abra cada um e aprove ou peça ajuste.</p>" : "") + cartoes(rs);
      if (ss.length) stories = '<section class="pv-stories"><h3 class="pv-sec">Stories</h3>' + cartoes(ss) + "</section>";
    }
    // Publi (dez/2026, pedido da Mari): ordem Reels, Legenda, Capa, Stories (legenda e capa ao lado dos Reels); calendário da postagem por último
    var lado = "";
    if (x.publi){
      if (x.legenda) lado += '<section class="pg-bloco-v"><h3>Legenda</h3><p class="meta">Vai no post do meu perfil.</p><div class="pg-leg-tx">' + esc(x.legenda) + '</div><button type="button" data-copiar-leg>Copiar legenda</button></section>';
      if ((x.capas || []).length) lado += capasHtml(j);
    }
    if (lado) h += '<div class="pv-topo' + (grade ? "" : " sem-v") + '">' + (grade ? '<div class="pv-topo-v">' + grade + "</div>" : "") + '<div class="pv-topo-l">' + lado + "</div></div>";
    else h += grade;
    h += stories;
    if (x.publi) h += '<section class="pg-bloco-v pv-cal"><h3>Data da postagem</h3><p class="meta">Escolha o dia (os verdes estão livres) e o horário em que prefere que o post entre no ar.</p>' + calendarioHtml(j) + "</section>";
    return h;
  }

  function modalVideo(j, abertoId){
    var x = entregasDe(j).filter(function(a){ return a.envios.some(function(e){ return e.id === abertoId; }); })[0];
    if (!x) return "";
    var e = x.atual, ok = e.situacao === "aprovado";
    var h = '<div class="pv-fundo" data-fundo="video"><div class="pv-modal" role="dialog" aria-modal="true" aria-label="' + esc(x.titulo) + '" data-envio="' + e.id + '">';
    h += '<div class="pv-mcab"><div><span class="pg-eyebrow">Vídeo ' + String(x.n).padStart(2, "0") + " · enviado em " + quando(e.enviado_em) + "</span><h3>" + esc(x.titulo) + '</h3></div><button type="button" class="pv-x" data-fechar aria-label="Fechar">×</button></div>';
    h += '<div class="pv-mcorpo"><div class="pv-mplayer">' + playerHtml(e, true) + "</div><div class=\"pv-mlado\">";
    if (!ok && e.marcaDagua) h += '<p class="pv-nota">' + IC.trava + "<span>Versão de aprovação, com marca d'água. O arquivo sem marca é liberado para baixar assim que você aprovar.</span></p>";
    if (e.conteudo) h += '<div class="pv-recado"><span class="pg-eyebrow">Recado da Mari</span>' + esc(e.conteudo).split(/\n+/).map(function(l){ return "<p>" + l + "</p>"; }).join("") + "</div>";
    if (ok) h += e.alta
      ? '<div class="pv-alta"><b>' + IC.ok + 'Aprovado em ' + quando(e.respondido_em) + '</b><a class="botao" href="' + esc(e.alta.url) + '" target="_blank" rel="noopener">Baixar em alta, sem marca d\'água</a><span class="meta">Abre no Google Drive. Toque no ícone de download no alto da tela.</span></div>'
      : '<p class="rq-feito">' + IC.ok + "<span>Aprovado em " + quando(e.respondido_em) + ". A Mari vai liberar o arquivo em alta aqui em breve.</span></p>";
    else if (e.situacao === "enviado"){
      h += '<div class="acoes"><button type="button" class="pri" data-abrir="aprovado">Aprovar vídeo</button><button type="button" data-abrir="ajustes">Pedir ajustes</button></div>';
      h += '<div class="pg-form" data-form hidden><strong data-form-titulo></strong><span class="meta" data-form-dica></span>' +
        '<label data-campo-texto>O que precisa mudar?<textarea id="texto' + e.id + '" maxlength="4000"></textarea></label>' +
        '<label>Seu nome<input type="text" id="nome' + e.id + '" maxlength="80" autocomplete="name"></label>' +
        '<p class="erro" data-erro hidden></p><div class="dupla"><button type="button" data-cancelar>Voltar</button><button type="button" class="pri" data-enviar>Confirmar</button></div></div>';
    } else h += '<p class="rq-feito aj">Ajustes pedidos em ' + quando(e.respondido_em) + ". A nova versão aparece aqui.</p>";
    var antigas = x.envios.filter(function(y){ return y !== e; });
    if (antigas.length) h += '<details class="pg-det"><summary>Versões anteriores (' + antigas.length + ")</summary>" + antigas.slice().reverse().map(function(y){
      return '<div class="meta" style="margin-top:12px">Enviado em ' + quando(y.enviado_em) + " · " + ROTULO[y.situacao] + "</div>" + playerHtml(y, false) + (y.conteudo ? '<div class="pv-recado"><p>' + esc(y.conteudo) + "</p></div>" : "");
    }).join("") + "</details>";
    return h + "</div></div></div></div>";
  }
  // popup depois da aprovação do vídeo: os pacotes extras para comprar
  function chaveOferta(j){ return "mbOfertaVista:" + j.id; }
  function ofertaVista(j){ try{ return localStorage.getItem(chaveOferta(j)) === "1"; }catch(e){ return true; } }
  function modalOferta(j){
    var ps = (j.extra || {}).pacotes || [];
    var h = '<div class="pv-fundo" data-fundo="oferta"><div class="pv-modal of" role="dialog" aria-modal="true" aria-label="Mais conteúdos">';
    h += '<button type="button" class="pv-x" data-oferta-fechar aria-label="Fechar">×</button>';
    h += '<span class="of-ok">' + IC.ok + '</span><span class="pg-eyebrow">Vídeo aprovado</span><h3 class="of-tit">Obrigada! Quer levar <em>mais conteúdos</em>?</h3>';
    h += '<p class="meta">O arquivo final já está liberado para baixar. Aproveite a gravação deste projeto e leve versões extras:</p><div class="of-lista">';
    h += ps.map(function(p){ return '<div class="of-pac"><div><b>' + esc(p.nome) + "</b>" + (p.descricao ? "<span>" + esc(p.descricao) + "</span>" : "") + '</div><strong>' + brl(p.valor) + '</strong><button type="button" class="pri" data-oferta-comprar="' + esc(p.id) + '">Quero</button></div>'; }).join("");
    return h + '</div><button type="button" class="of-depois" data-oferta-fechar>Agora não</button></div></div>';
  }
  var pixAberto = {}; // pacote -> resposta do comprar
  function abaMais(j){
    var ps = ((j.extra || {}).pacotes || []);
    var h = '<p class="pg-sub"><span>Leve mais conteúdos deste mesmo projeto. Pague pelo Pix e o arquivo é liberado aqui assim que a Mari confirmar.</span></p><div class="pg-pacs">';
    h += ps.map(function(p){
      var c = p.compra, px = pixAberto[p.id];
      var s = '<section class="pg-pac"><h3>' + esc(p.nome) + "</h3>" + (p.descricao ? '<p class="meta">' + esc(p.descricao) + "</p>" : "") + '<div class="pg-preco">' + brl(p.valor) + "</div>";
      if (p.link) s += '<a class="botao" href="' + esc(p.link) + '" target="_blank" rel="noopener">Baixar</a><p class="pg-ok">Pagamento confirmado.</p>';
      else if (px) s += '<div class="pg-pix"><div class="qr" data-qr="' + esc(px.pix) + '"></div><p class="meta">Abra o app do banco, escolha Pix e leia o código, ou use o Pix copia e cola.</p>' +
        '<textarea readonly class="pg-cc">' + esc(px.pix) + '</textarea><button type="button" data-copiar-pix="' + esc(p.id) + '">Copiar código Pix</button>' +
        (c && c.pagador && c.situacao === "aguardando" && px.avisou ? '<p class="pg-ok">Pagamento avisado. A Mari confere e libera o download aqui.</p>' : campoNome("n-pix-" + p.id) + '<p class="erro" data-erro hidden></p><button type="button" class="pri" data-paguei="' + esc(p.id) + '">Já paguei</button>') + "</div>";
      else if (c && c.situacao === "aguardando") s += '<p class="pg-ok neutro">Aguardando a Mari confirmar o pagamento.</p><button type="button" data-comprar="' + esc(p.id) + '">Ver o Pix de novo</button>';
      else s += '<button type="button" class="pri" data-comprar="' + esc(p.id) + '">Comprar</button>';
      if (!p.link) s += '<button type="button" class="pg-falar" data-falar="' + esc(p.id) + '">Preciso de nota fiscal ou quero falar antes</button>';
      return s + "</section>";
    }).join("");
    return h + "</div>";
  }
  // popup "falar com a Mari" (dez/2026): NF do conteúdo extra ou comprar depois de conversar
  var CONTATO_MARI = { whats: "5519983974502", email: "marianabonettougc@gmail.com" };
  function abrirFalar(j, p){
    var v = document.createElement("div"); v.className = "pv-fundo"; v.dataset.fundo = "falar";
    v.innerHTML = '<div class="pv-modal of fl" role="dialog" aria-modal="true" aria-label="Falar com a Mari"><button type="button" class="pv-x" data-fl-x aria-label="Fechar">×</button>' +
      '<h3 class="of-tit">Quer <em>falar comigo</em> antes?</h3><p class="meta">' + esc(p.nome) + " · " + brl(p.valor) + '</p>' +
      '<div class="fl-ops"><label><input type="checkbox" name="nf"> Preciso de nota fiscal deste conteúdo</label><label><input type="checkbox" name="antes" checked> Desejo comprar, mas quero falar com você antes</label></div>' +
      '<label class="fl-campo">Seu nome<input name="nome" value="' + esc(nomeSalvo()) + '"></label><label class="fl-campo">Recado (opcional)<textarea name="obs" rows="2"></textarea></label>' +
      '<div class="fl-bts"><button type="button" class="pri" data-fl="w">Falar no WhatsApp</button><button type="button" data-fl="e">Enviar e-mail</button></div></div>';
    document.body.appendChild(v);
    function fechar(){ v.remove(); }
    v.addEventListener("click", function(e){
      if (e.target === v || e.target.closest("[data-fl-x]")) return fechar();
      var b = e.target.closest("[data-fl]"); if (!b) return;
      var q = function(n){ return v.querySelector('[name="' + n + '"]'); };
      var linhas = ["Oi, Mari! Sou " + (q("nome").value.trim() || "da marca") + " (" + marcaLimpa(j.marca) + ").", "Tenho interesse no conteúdo extra: " + p.nome + " (" + brl(p.valor) + ")."];
      if (q("antes").checked) linhas.push("Desejo comprar, mas quero falar com você antes.");
      if (q("nf").checked) linhas.push("Preciso de nota fiscal deste conteúdo.");
      if (q("obs").value.trim()) linhas.push(q("obs").value.trim());
      var t = linhas.join("\n");
      chamar({ acao: "falar", job: j.id, nome: q("nome").value.trim() || "Marca", texto: t + "\n(por " + (b.dataset.fl === "w" ? "WhatsApp" : "e-mail") + ")" }).catch(function(){});
      window.open(b.dataset.fl === "w" ? "https://wa.me/" + CONTATO_MARI.whats + "?text=" + encodeURIComponent(t)
        : "mailto:" + CONTATO_MARI.email + "?subject=" + encodeURIComponent("Conteúdo extra · " + marcaLimpa(j.marca)) + "&body=" + encodeURIComponent(t), "_blank");
      fechar();
    });
  }
  // nome da marca sem campanha/mês ("SBP · Outubro" -> SBP)
  function marcaLimpa(m){ var t = String(m || "").split(/\s+[·|]\s+|\s+[-–]\s+/)[0]; return t.replace(/^(promo[çc][ãa]o|campanha|a[çc][ãa]o)\s+/i, "").trim() || String(m || ""); }
  // logos para tentar: as que o painel mandou e, se faltar, o ícone do site da marca pelo nome
  function logosDe(j){
    var x = j.extra || {}, m = daMarca(j), l = [].concat(/^data:image\//.test(x.logo || "") ? [x.logo] : [], m && m.logo ? [m.logo] : [], x.logo && !/google\.com\/s2/.test(x.logo) ? [x.logo] : [], x.logos || [], x.logo ? [x.logo] : []);
    var base = marcaLimpa(j.marca || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (base.length > 1 && !/^teste/.test(base)) ["com.br", "com"].forEach(function(d){ l.push("https://www.google.com/s2/favicons?domain=" + base + "." + d + "&sz=256"); });
    var vistos = {}; return l.filter(function(u){ if (!u || vistos[u]) return false; vistos[u] = 1; return true; });
  }
  // a primeira logo nítida fica; imagem que não abre ou menor que 48 px passa para a próxima
  function ligarLogo(){
    var im = pagina.querySelector(".pg-logo"); if (!im) return;
    function proxima(){ var r = (im.dataset.logos || "").split(" ").filter(Boolean); if (r.length){ im.dataset.logos = r.slice(1).join(" "); im.src = r[0]; } else { im.nextSibling.hidden = false; im.remove(); } }
    im.addEventListener("error", proxima);
    im.addEventListener("load", function(){ if (im.naturalWidth < 48) proxima(); });
    if (im.complete && im.naturalWidth && im.naturalWidth < 48) proxima();
  }
  function telaJob(j, abertoId){
    carregarMarcas();
    var x = j.extra || {}, temAprov = j.envios.some(function(e){ return e.atual && e.situacao === "aprovado" && e.tipo === "video"; });
    var temMais = (x.pacotes || []).length && temAprov;
    var temVideo = j.envios.some(function(e){ return e.tipo === "video"; });
    var aba = abaAtual[j.id] || (abertoId || temVideo ? "videos" : "roteiro");
    if (aba === "mais" && !temMais) aba = "videos";
    if (aba === "briefing" && !temBriefing(j)) aba = "roteiro";
    document.body.classList.add("branco");
    aplicarPaleta(j);
    var nomeProj = j.produto || j.marca || "Seu projeto";
    // título só quando diz algo novo: sem produto, o nome da marca já está na logo do topo (pedido da Mari, 06/12/2026)
    // marca com vários projetos ("SBP · Outubro", "SBP · Novembro"): o nome do projeto sempre aparece (06/12/2026)
    var temTitulo = !!(j.produto && String(j.produto).trim().toLowerCase() !== marcaLimpa(j.marca || "").toLowerCase());
    var sub = [j.marca && nomeProj.toLowerCase().indexOf(String(j.marca).toLowerCase()) < 0 ? j.marca : "", j.resumo].filter(Boolean).join(" · ");
    var logos = logosDe(j);
    var h = '<header class="pg-topo"><div class="pg-topo-e">' + (logos.length ? '<img class="pg-logo" src="' + esc(logos[0]) + '" data-logos="' + esc(logos.slice(1).join(" ")) + '" alt="' + esc(j.marca || "") + '" referrerpolicy="no-referrer"><b class="pg-marca" hidden>' + esc(marcaLimpa(j.marca || dados.marca || "")) + "</b>" : '<b class="pg-marca">' + esc(marcaLimpa(j.marca || dados.marca || "")) + "</b>") + "</div>" +
      '<nav class="pg-abas" aria-label="Partes do projeto">' + (temBriefing(j) ? '<button type="button" data-aba="briefing"' + (aba === "briefing" ? ' class="on" aria-current="page"' : "") + ">Briefing</button>" : "") + '<button type="button" data-aba="roteiro"' + (aba === "roteiro" ? ' class="on" aria-current="page"' : "") + '>Roteiro</button><button type="button" data-aba="videos"' + (aba === "videos" ? ' class="on" aria-current="page"' : "") + ">Vídeos</button>" +
      (temMais ? '<button type="button" data-aba="mais"' + (aba === "mais" ? ' class="on" aria-current="page"' : "") + ">Mais conteúdos</button>" : "") + "</nav>" +
      '<div class="pg-topo-d"><button type="button" class="pg-voltar" data-voltar>‹ Projetos</button></div></header>';
    if (PREVIA) h += '<p class="pg-previa">Prévia: é assim que a marca vê. Os botões ficam desligados aqui.</p>';
    h += '<div class="pg-titulo"><span class="pg-eyebrow">' + esc(nomeEtapa(j)) + (x.publi ? " · Publi" : " · UGC") + '</span>' + (temTitulo ? '<h1 class="pg-h1">' + esc(nomeProj) + "</h1>" : "") + (sub ? '<div class="pg-escopo"><span class="pg-escopo-t">Escopo</span><ul>' + sub.split(/\s+·\s+/).filter(Boolean).map(function(t){ return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>" : "") + "</div>";
    h += aba === "briefing" ? abaBriefing(j) : aba === "roteiro" ? abaRoteiro(j) : aba === "mais" ? abaMais(j) : abaVideos(j);
    h += '<details class="pg-det pg-and"><summary>Andamento do projeto</summary>' + barraHtml(j, true) + (j.historico.length ? '<div class="hist">' + j.historico.slice().reverse().map(function(y){
      var oque = y.tipo === "data" ? "escolheu o dia " + dataBR(y.texto) : y.tipo === "comentario" ? "comentou o roteiro" + (y.parte ? " " + y.parte : "") : y.tipo === "sugestao" ? "sugeriu uma mudança no roteiro" + (y.parte ? " " + y.parte : "") : y.tipo === "resposta" ? "respondeu um comentário" : (FRASE[y.tipo] || y.tipo) + " · " + (y.de === "video" ? (y.titulo ? "vídeo " + y.titulo : "vídeo") : "roteiro" + (y.parte ? " " + y.parte : ""));
      return "<div><time>" + quando(y.em) + "</time>" + esc(y.autor || "Marca") + " " + esc(oque) + (y.gancho ? "<q>Gancho: " + esc(y.gancho) + "</q>" : "") + (y.texto && y.tipo !== "data" ? "<q>" + esc(y.texto) + "</q>" : "") + "</div>";
    }).join("") + "</div>" : "") + "</details>";
    h += '<p class="pe">Mari Bonetto · UGC Creator</p>';
    var modal = "";
    if (abertoId && aba === "videos") modal = modalVideo(j, abertoId);
    else if ((x.pacotes || []).length && temAprov && (ofertaJob === j.id || !ofertaVista(j)) && aba !== "mais") modal = modalOferta(j);
    pagina.innerHTML = h + modal;
    document.body.classList.toggle("travado", !!modal);
    ligarLogo();
    ligarVideos(j);
    if (!PREVIA && !souMari()){ // a Mari conferindo pelo link da marca não conta como "marca abriu"
      var vis = aba === "roteiro" ? j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual && String(e.conteudo || "").trim(); })[0] : (abertoId && aba === "videos" ? { id: abertoId } : null);
      if (vis && !vistos[vis.id]){ vistos[vis.id] = 1; chamar({ acao: "vi", job: j.id, envio: vis.id }).catch(function(){}); }
    }
    pintarQr();
  }
  // QR do Pix (biblioteca qrcode-generator, carregada só quando precisa)
  function pintarQr(){
    var alvos = pagina.querySelectorAll("[data-qr]"); if (!alvos.length) return;
    var faz = function(){ alvos.forEach(function(el){ var q = qrcode(0, "M"); q.addData(el.dataset.qr); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); }); };
    if (window.qrcode) return faz();
    var s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"; s.onload = faz; document.head.appendChild(s);
  }
  function copiar(t, b){ (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function(){ var o = b.textContent; b.textContent = "Copiado"; setTimeout(function(){ b.textContent = o; }, 1500); }).catch(function(){}); }
  function guardaNome(n){ try{ localStorage.setItem("mbPortalNome", n); }catch(e){} }
  // cliques das partes novas; devolve true se tratou
  function cliqueNovo(ev){
    var t = ev.target, j = dados && (dados.jobs || []).filter(function(x){ return x.id === hashJob().job; })[0]; if (!j) return false;
    // fundo escuro do popup: fecha
    if (t.classList && t.classList.contains("pv-fundo")){ if (t.dataset.fundo === "oferta") fecharOferta(j); else fecharVideo(); return true; }
    // tocar no texto de uma cena abre o pedido de ajuste daquela cena
    var tx = t.closest(".pg-tx");
    if (tx && !t.closest("label")){
      var lin = tx.closest("[data-cena]"), q = tx.closest(".rq");
      if (lin && q && !PREVIA && q.querySelector("[data-form-rq]")) abrirFormRq(q, "com", lin.dataset.cena, lin);
      return true;
    }
    var b = t.closest("button"); if (!b) return false;
    if (b.dataset.copiarCor){ try{ navigator.clipboard.writeText(b.dataset.copiarCor); b.querySelector("span").textContent = "Copiado"; setTimeout(function(){ b.querySelector("span").textContent = b.dataset.copiarCor.toUpperCase(); }, 1200); }catch(e){} return true; }
    if (b.dataset.aba){ abaAtual[j.id] = b.dataset.aba; telaJob(j, hashJob().e); return true; }
    if (b.dataset.rqAbrir){ var k = j.id + ":rq", sec = b.closest(".rq"); abaAtual[k] = (sec && sec.classList.contains("aberto")) ? "-" : b.dataset.rqAbrir; telaJob(j, 0); return true; }
    if (b.dataset.mes){ var m0 = abaAtual[j.id + ":mes"] || ((j.extra || {}).dataPostagem || new Date().toISOString()).slice(0, 7), d0 = new Date(Number(m0.slice(0, 4)), Number(m0.slice(5, 7)) - 1 + Number(b.dataset.mes), 1);
      abaAtual[j.id + ":mes"] = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0"); telaJob(j, hashJob().e); return true; }
    if (b.dataset.dia){ if (PREVIA) return true; escolhaDia[j.id] = b.dataset.dia; telaJob(j, hashJob().e); return true; }
    if (b.dataset.hora){ if (PREVIA) return true; escolhaHora[j.id] = b.dataset.hora; if (!escolhaDia[j.id]) escolhaDia[j.id] = (j.extra || {}).dataPostagem || ""; telaJob(j, hashJob().e); var fd = pagina.querySelector("[data-form-dia]"); if (fd) fd.scrollIntoView({ block: "center" }); return true; }
    if (b.dataset.capa){ if (PREVIA) return true; escolhaCapa[j.id] = b.dataset.capa; telaJob(j, hashJob().e); var fc = pagina.querySelector("[data-form-capa]"); if (fc) fc.scrollIntoView({ block: "center" }); return true; }
    if (b.hasAttribute("data-confirmar-capa")){
      var nc = document.getElementById("n-capa").value.trim(), e4 = b.parentNode.querySelector("[data-erro]");
      if (!nc){ e4.textContent = "Escreva seu nome."; e4.hidden = false; return true; }
      guardaNome(nc); var capa = escolhaCapa[j.id];
      return enviar(b, { acao: "capa", capa: capa }, { job: j.id, nome: nc }, e4, function(){ delete escolhaCapa[j.id]; });
    }
    if (b.hasAttribute("data-copiar-leg")){ copiar((j.extra || {}).legenda || "", b); return true; }
    if (b.dataset.copiarPix){ copiar((pixAberto[b.dataset.copiarPix] || {}).pix || "", b); return true; }
    if (b.hasAttribute("data-oferta-fechar")){ fecharOferta(j); return true; }
    if (b.dataset.ofertaComprar){
      var pid = b.dataset.ofertaComprar; fecharOferta(j, true); abaAtual[j.id] = "mais"; telaJob(j, 0);
      var bc = pagina.querySelector('[data-comprar="' + pid + '"]'); if (bc){ bc.scrollIntoView({ block: "center" }); bc.click(); }
      return true;
    }
    var box = b.closest(".rq");
    if (b.hasAttribute("data-cena-com")){ var ln = b.closest("[data-cena]"); if (!PREVIA && box) abrirFormRq(box, "com", ln.dataset.cena, ln); return true; }
    if (b.hasAttribute("data-cena-sug")){ var ls = b.closest("[data-cena]"); if (!PREVIA && box) abrirFormRq(box, "sug", ls.dataset.cena, ls, textoDaCena(ls)); return true; }
    // responder um comentário: a marca pela página, a Mari pela prévia
    if (b.dataset.responder){
      var cx = b.closest(".rq-com"); if (!cx || cx.querySelector("[data-form-resp]")) return true;
      var fr = document.createElement("div"); fr.className = "pg-form rq-form-resp"; fr.setAttribute("data-form-resp", b.dataset.responder);
      fr.innerHTML = '<label>Sua resposta<textarea data-resp-txt maxlength="2000"></textarea></label>' + (PREVIA ? "" : campoNome("nr-" + b.dataset.responder)) +
        '<p class="erro" data-erro hidden></p><div class="dupla"><button type="button" data-cancelar-resp>Voltar</button><button type="button" class="pri" data-enviar-resp>' + (PREVIA ? "Responder como Mari" : "Enviar resposta") + "</button></div>";
      b.hidden = true; cx.appendChild(fr); fr.querySelector("textarea").focus(); return true;
    }
    if (b.hasAttribute("data-cancelar-resp")){ var f0 = b.closest("[data-form-resp]"), c0 = f0.closest(".rq-com"); f0.remove(); var rb = c0.querySelector("[data-responder]"); if (rb) rb.hidden = false; return true; }
    if (b.hasAttribute("data-enviar-resp")){
      var fx = b.closest("[data-form-resp]"), ex = fx.querySelector("[data-erro]"), tx2 = fx.querySelector("[data-resp-txt]").value.trim();
      if (!tx2){ ex.textContent = "Escreva a resposta."; ex.hidden = false; return true; }
      if (PREVIA) return enviar(b, { acao: "mari_responde", evento: Number(fx.dataset.formResp), texto: tx2 }, { job: j.id }, ex);
      var nr = fx.querySelector("input[type=text]").value.trim(); if (!nr){ ex.textContent = "Escreva seu nome."; ex.hidden = false; return true; }
      var envR = j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual; })[0], rqR = b.closest(".rq");
      guardaNome(nr); return enviar(b, { acao: "comentar", texto: tx2, resposta_a: Number(fx.dataset.formResp) }, { job: j.id, envio: envR ? envR.id : 0, parte: rqR ? rqR.dataset.rq : "", nome: nr }, ex);
    }
    if (b.hasAttribute("data-rq-com")){ if (!PREVIA) abrirFormRq(box, "com", ""); return true; }
    if (b.hasAttribute("data-rq-apr")){ if (!PREVIA) abrirFormRq(box, "apr", ""); return true; }
    if (b.hasAttribute("data-cancelar-rq")){ box.querySelector("[data-form-rq]").hidden = true; box.querySelector("[data-acoes-rq]").hidden = false; box.querySelectorAll(".editando").forEach(function(x){ x.classList.remove("editando"); }); return true; }
    var env = j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual; })[0];
    if (b.hasAttribute("data-enviar-rq")){
      var f = box.querySelector("[data-form-rq]"), n = box.dataset.rq, nome = f.querySelector('input[type=text]').value.trim(), er = f.querySelector("[data-erro]");
      var g = box.querySelector('input[type=radio]:checked'), com = f.querySelector("[data-com]").value.trim();
      if (!nome){ er.textContent = "Escreva seu nome."; er.hidden = false; return true; }
      if (f.dataset.modo !== "apr" && com.length < 2){ er.textContent = f.dataset.modo === "sug" ? "Escreva como deveria ficar." : "Escreva o comentário."; er.hidden = false; return true; }
      guardaNome(nome); return enviar(b, f.dataset.modo !== "apr" ? { acao: "comentar", texto: com, trecho: f.dataset.trecho || "", modo: f.dataset.modo === "sug" ? "sugestao" : "" } : { acao: "aprovar_parte", gancho: g ? g.value : "" }, { job: j.id, envio: env.id, parte: n, nome: nome }, er);
    }
    if (b.hasAttribute("data-confirmar-dia")){
      var nd = document.getElementById("n-dia").value.trim(), e2 = b.parentNode.querySelector("[data-erro]");
      if (!nd){ e2.textContent = "Escreva seu nome."; e2.hidden = false; return true; }
      var xj = j.extra || {}, dia = escolhaDia[j.id] || xj.dataPostagem, hora = escolhaHora[j.id] || xj.horaPostagem;
      if (!hora){ e2.textContent = "Escolha o horário."; e2.hidden = false; return true; }
      guardaNome(nd);
      return enviar(b, { acao: "data", data: dia, hora: hora }, { job: j.id, nome: nd }, e2, function(){ delete escolhaDia[j.id]; delete escolhaHora[j.id]; });
    }
    if (b.dataset.falar){ var pf = ((j.extra || {}).pacotes || []).filter(function(x){ return x.id === b.dataset.falar; })[0]; if (pf) abrirFalar(j, pf); return true; }
    if (b.dataset.comprar){
      if (PREVIA) return true;
      b.disabled = true; b.textContent = "Gerando o Pix...";
      chamar({ acao: "comprar", job: j.id, pacote: b.dataset.comprar, nome: nomeSalvo() || "Marca" }).then(function(r){
        if (r.error){ b.disabled = false; b.textContent = "Comprar"; alertaInline(b, r.error); return; }
        pixAberto[b.dataset.comprar] = r; telaJob(j, 0);
      }).catch(function(){ b.disabled = false; b.textContent = "Comprar"; alertaInline(b, "Sem conexão. Tente de novo."); });
      return true;
    }
    if (b.dataset.paguei){
      var id = b.dataset.paguei, np = document.getElementById("n-pix-" + id).value.trim(), e3 = b.parentNode.querySelector("[data-erro]");
      if (!np){ e3.textContent = "Escreva seu nome."; e3.hidden = false; return true; }
      guardaNome(np);
      return enviar(b, { acao: "paguei", compra: pixAberto[id].compra }, { job: j.id, nome: np }, e3, function(){ pixAberto[id].avisou = true; });
    }
    return false;
  }
  function alertaInline(b, msg){ var p = document.createElement("p"); p.className = "erro"; p.textContent = msg; b.insertAdjacentElement("afterend", p); }
  // o mesmo formulário vai para baixo da cena (ajuste daquela parte) ou fica no fim (comentário geral / aprovar)
  function fecharVideo(){ if (history.state && history.state.pv){ history.back(); return; } var hj = hashJob(); history.replaceState(null, "", location.pathname + location.search + "#p=" + encodeURIComponent(hj.job)); desenhar(); }
  function fecharOferta(j, semDesenhar){ ofertaJob = ""; try{ localStorage.setItem(chaveOferta(j), "1"); }catch(e){} if (!semDesenhar) desenhar(); }
  // texto atual da cena (a fala; sem fala, o que aparece) para a marca editar na sugestão
  function textoDaCena(ln){ var v = ln.querySelector(".rq-voz .rq-fala") || ln.querySelector(".rq-fala") || ln.querySelector(".rq-img .pg-tx"); return v ? v.innerText.replace(/^[“"]+|[”"]+$/g, "").trim() : ""; }
  function abrirFormRq(box, modo, trecho, onde, inicialTxt){
    var f = box.querySelector("[data-form-rq]"); if (!f) return;
    var fim = box.querySelector("[data-final-rq]"), ac = box.querySelector("[data-acoes-rq]");
    if (onde) onde.appendChild(f); else if (fim && ac) fim.insertBefore(f, ac);
    box.querySelectorAll(".rq-cena.editando,.rq-linha-g.editando").forEach(function(x){ x.classList.remove("editando"); });
    if (onde) onde.classList.add("editando");
    f.dataset.modo = modo; f.dataset.trecho = trecho || "";
    f.querySelector("[data-ft]").textContent = modo === "sug" ? "Sugerir mudança: " + trecho : modo === "com" ? (trecho ? "Comentar: " + trecho : "Comentário geral") : "Confirmar aprovação deste roteiro";
    var lc = f.querySelector("[data-campo-com]"), ta = f.querySelector("[data-com]");
    lc.firstChild.textContent = modo === "sug" ? "Como deveria ficar" : "Seu comentário";
    ta.value = modo === "sug" ? (inicialTxt || "") : "";
    var ts = f.querySelector("[data-trecho-sel]"); ts.hidden = true;
    lc.hidden = modo === "apr";
    f.querySelector("[data-enviar-rq]").textContent = modo === "sug" ? "Enviar sugestão" : modo === "com" ? "Enviar comentário" : "Aprovar roteiro";
    f.querySelector("[data-erro]").hidden = true; f.hidden = false; if (ac) ac.hidden = !!(modo === "apr" || !onde);
    f.scrollIntoView({ behavior: "smooth", block: "nearest" });
    if (modo !== "apr"){ ta.focus(); if (modo === "sug") ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  function enviar(b, corpo, base, er, depois){
    if (ocupado) return true;
    ocupado = true; var o = b.textContent; b.disabled = true; b.textContent = "Enviando...";
    for (var k in base) corpo[k] = base[k];
    chamar(corpo).then(function(r){
      ocupado = false;
      if (r.sair){ gravar(null); telaLogin(r.error); return; }
      if (r.error && !r.versaoNova){ er.textContent = r.error; er.hidden = false; b.disabled = false; b.textContent = o; return; }
      if (depois) depois();
      carregar();
    }).catch(function(){ ocupado = false; er.textContent = "Sem conexão. Tente de novo."; er.hidden = false; b.disabled = false; b.textContent = o; });
    return true;
  }

  function desenhar(){
    var hj = hashJob(), id = hj.job;
    var j = id && dados && (dados.jobs || []).filter(function(x){ return x.id === id; })[0];
    if (j) telaJob(j, hj.e); else { document.body.classList.remove("branco"); var idp = idDaPasta(); aplicarPaleta(idp); telaPasta(); if (idp && !daMarca(idp)) carregarMarcasP().then(function(){ if (!location.hash || location.hash.indexOf("p=") < 0) aplicarPaleta(idDaPasta()); }); }
  }

  var TEXTOS = {
    aprovado: ["Confirmar aprovação", "Ao confirmar, a aprovação fica registrada com seu nome, data e hora.", "Confirmar aprovação"],
    ajustes: ["Pedir ajustes", "Diga o que precisa mudar: o trecho e como deve ficar.", "Enviar pedido de ajustes"]
  };
  pagina.addEventListener("click", function(ev){
    if (cliqueNovo(ev)) return;
    var b = ev.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-volta-hist")){ history.back(); return; }
    if (b.hasAttribute("data-recarregar")){ carregar(); return; } // pede links novos e abre de novo
    if (b.id === "b-sair"){ var g0 = ler(); if (!M && g0 && g0.m) M = g0.m; chamar({ acao: "sair" }).catch(function(){}); gravar(null); dados = null; history.replaceState(null, "", location.pathname + (M ? "?m=" + encodeURIComponent(M) : "")); telaLogin(); return; }
    if (b.dataset.job){ location.hash = "p=" + encodeURIComponent(b.dataset.job); return; }
    if (b.hasAttribute("data-voltar")){ location.hash = ""; return; }
    // assistir: abre o player por cima da página (sem rolar); fechar volta para a grade
    if (b.dataset.entrega || b.hasAttribute("data-fechar")){
      var hj = hashJob(), abrir = b.dataset.entrega || "";
      // abrir empilha: o botão voltar do celular fecha o vídeo em vez de sair da página
      if (!abrir && history.state && history.state.pv){ history.back(); return; }
      history[abrir && !hj.e ? "pushState" : "replaceState"](abrir && !hj.e ? { pv: 1 } : history.state, "", location.pathname + location.search + "#p=" + encodeURIComponent(hj.job) + (abrir ? "&e=" + abrir : ""));
      desenhar();
      return;
    }
    var sec = b.closest("[data-envio]"); if (!sec) return;
    var form = sec.querySelector("[data-form]"), acoes = sec.querySelector(".acoes"), erro = sec.querySelector("[data-erro]");
    if (b.dataset.abrir){
      if (PREVIA) return;
      var tx = TEXTOS[b.dataset.abrir];
      form.dataset.tipo = b.dataset.abrir;
      form.querySelector("[data-form-titulo]").textContent = tx[0];
      form.querySelector("[data-form-dica]").textContent = tx[1];
      form.querySelector("[data-enviar]").textContent = tx[2];
      form.querySelector("[data-campo-texto]").firstChild.textContent = b.dataset.abrir === "aprovado" ? "Comentário (opcional)" : "O que precisa mudar?";
      erro.hidden = true; form.hidden = false; acoes.hidden = true;
      form.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (b.hasAttribute("data-cancelar")){
      form.hidden = true; acoes.hidden = false;
    } else if (b.hasAttribute("data-enviar")){
      if (ocupado) return;
      var id = sec.dataset.envio, tipo = form.dataset.tipo;
      var job = hashJob().job;
      var nome = document.getElementById("nome" + id).value.trim(), texto = document.getElementById("texto" + id).value.trim();
      var g = sec.querySelector('input[name="g' + id + '"]:checked');
      var falta = !nome ? "Escreva seu nome." : (tipo !== "aprovado" && texto.length < 3 ? "Explique o que precisa mudar." : "");
      if (falta){ erro.textContent = falta; erro.hidden = false; return; }
      ocupado = true; b.disabled = true; b.textContent = "Enviando...";
      try{ localStorage.setItem("mbPortalNome", nome); }catch(e){}
      chamar({ acao: "responder", job: job, envio: Number(id), tipo: tipo, nome: nome, texto: texto, gancho: g ? g.value : "" }).then(function(r){
        ocupado = false;
        if (r.sair){ gravar(null); telaLogin(r.error); return; }
        if (r.error && !r.versaoNova){ erro.textContent = r.error; erro.hidden = false; b.disabled = false; b.textContent = TEXTOS[tipo][2]; return; }
        // aprovou: fecha o player e mostra os pacotes extras (se a Mari cadastrou)
        if (tipo === "aprovado"){ ofertaJob = job; history.replaceState(null, "", location.pathname + location.search + "#p=" + encodeURIComponent(job)); }
        carregar();
      }).catch(function(){ ocupado = false; erro.textContent = "Sem conexão. Tente de novo."; erro.hidden = false; b.disabled = false; b.textContent = TEXTOS[tipo][2]; });
    }
  });
  // nome lembrado neste aparelho para não digitar de novo
  pagina.addEventListener("focusin", function(ev){
    var t = ev.target; if (!t.id || t.id.indexOf("nome") !== 0 || t.value) return;
    try{ t.value = localStorage.getItem("mbPortalNome") || ""; }catch(e){}
  });
  document.addEventListener("keydown", function(ev){
    if (ev.key !== "Escape" || !dados) return;
    var j = (dados.jobs || []).filter(function(x){ return x.id === hashJob().job; })[0]; if (!j) return;
    if (document.querySelector('[data-fundo="oferta"]')) fecharOferta(j); else if (hashJob().e) fecharVideo();
  });
  var jobNaTela = hashJob().job;
  window.addEventListener("hashchange", function(){ if (!dados) return; var k = hashJob().job, y = window.scrollY; desenhar(); window.scrollTo(0, k === jobNaTela ? y : 0); jobNaTela = k; });

  function carregar(){
    return chamar({ acao: "pasta" }).then(function(d){
      if (d.sair || d.status === 401){ gravar(null); telaLogin(d.error); return; }
      if (d.error){ telaErro(PREVIA ? "Prévia <em>indisponível</em>" : "Não <em>abriu</em>", d.error); return; }
      dados = d; desenhar();
    }).catch(function(){ telaErro("Sem <em>conexão</em>", "Atualize a página para tentar de novo."); });
  }
  // volta para a tela: busca de novo (a Mari pode ter mandado versão nova)
  document.addEventListener("visibilitychange", function(){ if (document.visibilityState === "visible" && dados && !ocupado && !document.querySelector("[data-form]:not([hidden]),[data-form-rq]:not([hidden]),.pv-fundo,[data-form-dia]")) carregar(); });

  if (PREVIA || ler()) carregar(); else telaLogin();
  // prévia da Mari: setinha fixa para voltar ao painel em qualquer tela (sem precisar fechar o app)
  if (PREVIA){ var vp = document.createElement("a"); vp.className = "volta-painel fixo"; vp.href = "../admin/#aprovacoes"; vp.textContent = "‹ Painel"; document.body.appendChild(vp); }
})();
