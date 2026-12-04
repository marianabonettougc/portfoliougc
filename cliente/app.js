// =========================================================
// ÁREA DO CLIENTE (marianabonetto.com.br/cliente/)
// A marca abre o link que a Mari mandou (/cliente/?m=<código da marca>) e digita só a senha
// criada no painel (Aprovações > Área do cliente). Vê só a pasta dela: os projetos, o roteiro para aprovar, as versões e o histórico.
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
  function tokenDaMari(){
    try{ for (var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)){ var v = JSON.parse(localStorage.getItem(k)); if (v && v.access_token) return v.access_token; } } }catch(e){}
    return "";
  }
  function chamar(corpo){
    var auth = CHAVE;
    if (PREVIA){ corpo.acao = corpo.acao === "pasta" ? "previa" : corpo.acao; corpo.marca_id = PREVIA; auth = tokenDaMari() || CHAVE; }
    else { var g = ler(); if (g) corpo.s = g.s; }
    return fetch(FN, { method:"POST", headers:{ "Content-Type":"application/json", apikey:CHAVE, Authorization:"Bearer " + auth }, body:JSON.stringify(corpo) })
      .then(function(r){ return r.json().then(function(j){ j.status = r.status; return j; }); });
  }
  var topo = '<span class="rot">Mari Bonetto · UGC Creator</span>';

  // ---------- entrar: só a senha (a marca vem do link) ----------
  function telaLogin(aviso){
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
        if (r.marca) t.innerHTML = "Área da <em>" + esc(r.marca) + "</em>";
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
    var h = '<div class="barra">' + topo + (PREVIA ? "" : '<button id="b-sair" type="button">Sair</button>') + "</div>";
    h += "<h1>Olá, <em>" + esc(dados.marca || "marca") + "</em></h1>";
    h += '<p class="meta" style="margin:-8px 0 2px">Acompanhe por aqui o andamento dos seus conteúdos, aprovações e entregas.</p>';
    if (PREVIA) h += '<p class="feito aj">Prévia: é assim que a marca vê a pasta dela. Os botões ficam desligados aqui.</p>';
    h += '<div class="num"><div><strong>' + cont.esp + '</strong><span>Para você aprovar</span></div><div><strong>' + cont.prod + '</strong><span>Em produção</span></div><div><strong>' + cont.ent + '</strong><span>Entregues</span></div></div>';
    h += '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px"><h2>Seus projetos</h2><span class="rot">Acompanhamento</span></div>';
    if (!jobs.length) h += '<p class="cartao">Ainda não há projetos na sua pasta. Assim que a Mari enviar um roteiro, ele aparece aqui.</p>';
    else {
      var ord = jobs.slice().sort(function(a, b){ return (situacaoDoJob(a).cls === "enviado" ? 0 : 1) - (situacaoDoJob(b).cls === "enviado" ? 0 : 1); });
      h += '<div class="lista">' + ord.map(function(j){
        var s = situacaoDoJob(j);
        return '<button type="button" class="job" data-job="' + esc(j.id) + '"><span class="info"><span class="nome">' + esc(j.produto || j.marca || "Projeto") + "</span>" +
          (j.resumo ? '<span class="meta">' + esc(j.resumo) + "</span>" : "") +
          (j.etapa_em ? '<span class="meta" style="font-size:11.5px">Atualizado em ' + quando(j.etapa_em) + "</span>" : "") +
          '<span class="et-agora"><b>' + esc(nomeEtapa(j)) + "</b>" + barraHtml(j) + "</span>" + etapasHtml(j) + "</span>" +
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
  }

  // ---------- um projeto ----------
  function hashJob(){ var m = location.hash.match(/^#p=([^&]+)(?:&e=(\d+))?/); return m ? { job: decodeURIComponent(m[1]), e: m[2] ? Number(m[2]) : 0 } : { job: "", e: 0 }; }
  // miniaturas pequenas no topo; tocar abre o vídeo embaixo
  function videosHtml(j, abertoId){
    var es = entregasDe(j); if (!es.length) return "";
    var aberto = es.filter(function(x){ return x.envios.some(function(e){ return e.id === abertoId; }); })[0] || null;
    var h = '<section class="cartao videos"><div class="topo"><h2>Vídeos para aprovação</h2>' + (es.length > 1 ? '<span class="meta">' + es.length + " vídeos</span>" : "") + "</div>";
    h += '<p class="meta">Toque no vídeo para assistir, ler o recado da Mari e responder.</p>';
    h += '<div class="minis">' + es.map(function(x){
      var e = x.atual;
      return '<button type="button" class="mini' + (aberto === x ? " aberta" : "") + '" data-entrega="' + e.id + '">' +
        '<span class="ord">' + ordinal(x.n) + "</span>" +
        '<span class="quadro">' + (e.drive ? '<img src="https://drive.google.com/thumbnail?id=' + esc(e.driveId) + '&sz=w400" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">' : e.video ? '<video src="' + esc(e.video) + '#t=0.8" muted playsinline preload="metadata" tabindex="-1"></video>' : "") + '<span class="play" aria-hidden="true">▶</span></span>' +
        '<span class="tit">' + esc(x.titulo) + "</span>" +
        '<span class="pil p-' + e.situacao + '">' + ROTULO[e.situacao] + "</span></button>";
    }).join("") + "</div>";
    if (aberto) h += entregaHtml(aberto);
    return h + "</section>";
  }
  // player do vídeo: prévia no Drive (desde 28/11/2026) ou link assinado do painel; vídeo já aprovado sem prévia guardada não mostra erro
  function playerHtml(e, atual){
    if (e.drive) return '<iframe class="player" src="' + esc(e.drive) + '" allow="autoplay; fullscreen" allowfullscreen style="width:100%;height:min(72vh,620px);border:0;background:#000"></iframe>';
    if (e.video) return '<video class="player" src="' + esc(e.video) + '" controls playsinline preload="' + (atual ? "metadata" : "none") + '" controlslist="nodownload"></video>';
    if (!atual || e.situacao !== "enviado") return "";
    return '<p class="meta">O vídeo não carregou. Atualize a página.</p>';
  }
  function entregaHtml(x){
    var e = x.atual;
    var h = '<div class="entrega" data-envio="' + e.id + '">';
    h += '<div class="topo"><h3><span class="ord">' + ordinal(x.n) + "</span> " + esc(x.titulo) + '</h3><button type="button" class="fechar" data-fechar aria-label="Fechar o vídeo">×</button></div>';
    h += '<div class="meta">' + revisao(x, e) + "enviado em " + quando(e.enviado_em) + "</div>";
    if (e.conteudo) h += '<div class="recado"><b>Recado da Mari</b>' + esc(e.conteudo).split(/\n+/).map(function(l){ return "<p>" + l + "</p>"; }).join("") + "</div>";
    h += playerHtml(e, true);
    if (e.situacao !== "aprovado" && e.marcaDagua) h += '<p class="aviso-md">Vídeo de aprovação, com marca d\'água. O arquivo em alta qualidade, sem marca d\'água, é liberado aqui depois da aprovação.</p>';
    if (e.situacao === "aprovado") h += e.alta
      ? '<div class="alta"><b>Arquivo final em alta qualidade, sem marca d\'água</b><a class="botao" href="' + esc(e.alta.url) + '" target="_blank" rel="noopener">Baixar em alta qualidade</a><span class="meta">Abre no Google Drive. Toque no ícone de download no alto da tela.</span></div>'
      : '<p class="aviso-md">Vídeo aprovado. A Mari vai liberar o arquivo em alta qualidade aqui em breve.</p>';
    if (e.situacao === "enviado"){
      h += '<div class="acoes"><button class="ok" data-abrir="aprovado">Aprovar vídeo</button><button data-abrir="ajustes">Pedir ajustes</button></div>';
      h += '<div class="caixa" data-form hidden><strong data-form-titulo></strong><span class="meta" data-form-dica></span>' +
        '<label data-campo-texto>O que precisa mudar?<textarea id="texto' + e.id + '" maxlength="4000"></textarea></label>' +
        '<label>Seu nome<input type="text" id="nome' + e.id + '" maxlength="80" autocomplete="name"></label>' +
        '<p class="erro" data-erro hidden></p><div class="dupla"><button data-cancelar>Voltar</button><button class="pri" data-enviar>Confirmar</button></div></div>';
    } else {
      h += '<p class="feito' + (e.situacao === "aprovado" ? "" : " aj") + '">' + ROTULO[e.situacao] + " em " + quando(e.respondido_em) + ". A Mari já foi avisada." + (e.situacao === "aprovado" ? "" : " A nova versão aparece aqui.") + "</p>";
    }
    var antigas = x.envios.filter(function(y){ return y !== e; });
    if (antigas.length){
      h += '<details><summary>Versões anteriores deste vídeo (' + antigas.length + ")</summary>" + antigas.slice().reverse().map(function(y){
        return '<div class="meta" style="margin-top:12px">' + revisao(x, y) + "enviado em " + quando(y.enviado_em) + " · " + ROTULO[y.situacao] + "</div>" +
          playerHtml(y, false) +
          (y.conteudo ? '<div class="recado"><b>Recado da Mari</b><p>' + esc(y.conteudo) + "</p></div>" : "");
      }).join("") + "</details>";
    }
    return h + "</div>";
  }
  // ---------- um projeto, no visual limpo (dez/2026): abas Roteiro | Entrega | Mais conteúdos ----------
  var abaAtual = {}; // job -> aba
  var escolhaDia = {}; // job -> dia escolhido antes de confirmar
  function brl(v){ return "R$ " + Number(v || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function dataBR(iso){ return iso ? iso.split("-").reverse().join("/") : ""; }
  function nomeSalvo(){ try{ return localStorage.getItem("mbPortalNome") || ""; }catch(e){ return ""; } }
  function campoNome(id){ return '<label>Seu nome<input type="text" id="' + id + '" maxlength="80" autocomplete="name" value="' + esc(nomeSalvo()) + '"></label>'; }
  // roteiro: cada "ROTEIRO 01..." vira um quadro; dentro, ganchos, partes (ETAPA/CENA) e rótulos (cena, ângulo, tela, fala)
  var ROT_CAMPO = /^(cena|imagem|cena \/ imagem|[âa]ngulo|enquadramento|texto na tela|lettering|fala|voz|voice ?over|b-?roll|a[çc][ãa]o|obs(erva[çc][ãa]o)?)\s*[:\-]\s*(.*)$/i;
  function roteirosDe(texto){
    var L = String(texto || "").replace(/\r/g, "").split("\n"), blocos = [], cur = null;
    L.forEach(function(l){
      if (/^\s*roteiro\s*\d+/i.test(l)){ cur = { titulo: l.trim(), linhas: [] }; blocos.push(cur); return; }
      if (!cur){ cur = { titulo: "", linhas: [] }; blocos.push(cur); }
      cur.linhas.push(l);
    });
    blocos = blocos.filter(function(b){ return b.titulo || b.linhas.join("").trim(); });
    if (blocos.length > 1 && !blocos[0].titulo && blocos[0].linhas.join("").trim().length < 400) blocos.shift(); // cabeçalho do documento
    return blocos.map(function(b, i){
      var n = String(i + 1), m = b.titulo.match(/roteiro\s*(\d+)/i); if (m) n = String(Number(m[1]));
      var ganchos = ganchosDe(b.linhas.join("\n")), partes = [], intro = [], p = null;
      b.linhas.forEach(function(l){
        var t = l.trim(); if (!t || /^[-_=]{5,}$/.test(t)) return;
        if (ganchos.length && /^[\s☐□•*\-]*gancho\s*\d+/i.test(t)) return;
        if (ganchos.some(function(g){ return g.fala === t; })) return;
        if (/^(etapa|cena|parte|bloco)\s*\d+/i.test(t) && t.length < 90){ p = { titulo: t, itens: [] }; partes.push(p); return; }
        var c = t.match(ROT_CAMPO);
        var item = c && c[3] ? { rot: c[1], txt: c[3] } : { rot: "", txt: t };
        (p ? p.itens : intro).push(item);
      });
      return { n: n, titulo: b.titulo ? b.titulo.replace(/^\s*roteiro\s*\d+\s*[:·\-–]?\s*/i, "") : "", ganchos: ganchos, intro: intro, partes: partes };
    });
  }
  function itemHtml(it, parte){
    return '<p class="pg-tx" data-trecho="' + esc(it.txt.slice(0, 380)) + '" data-parte="' + esc(parte) + '" tabindex="0">' + (it.rot ? '<b class="pg-rot">' + esc(it.rot) + "</b>" : "") + esc(it.txt) + "</p>";
  }
  function quadroRoteiro(j, env, r, aberto){
    var evs = j.historico.filter(function(x){ return x.envio_id === env.id && String(x.parte || "") === r.n; });
    var apr = evs.filter(function(x){ return x.tipo === "aprovado"; })[0];
    var aprTudo = env.situacao === "aprovado" && !apr && roteirosDe(env.conteudo).length === 1 ? j.historico.filter(function(x){ return x.envio_id === env.id && x.tipo === "aprovado"; })[0] : apr;
    var coms = evs.filter(function(x){ return x.tipo === "comentario"; });
    var h = '<section class="pg-rq' + (aberto ? " aberto" : "") + '" data-rq="' + esc(r.n) + '">';
    h += '<button type="button" class="pg-rq-cab" data-rq-abrir="' + esc(r.n) + '"><span><span class="pg-mini">Roteiro ' + esc(r.n.padStart(2, "0")) + "</span><b>" + esc(r.titulo || "Roteiro " + r.n) + "</b></span>" +
      (aprTudo ? '<span class="pill ok">Aprovado</span>' : '<span class="pill">Para aprovar</span>') + '<span class="seta">' + (aberto ? "−" : "+") + "</span></button>";
    if (!aberto) return h + "</section>";
    h += '<div class="pg-rq-corpo">';
    if (j.extra && j.extra.obs) h += '<div class="pg-obs"><b>Observação principal do briefing</b>' + esc(j.extra.obs) + "</div>";
    if (r.ganchos.length){
      var esc0 = aprTudo && aprTudo.gancho;
      h += '<div class="pg-bloco"><h4>Escolha o gancho</h4><div class="pg-ganchos">' + r.ganchos.map(function(g, k){
        var marcado = esc0 ? esc0 === g.fala : k === 0;
        return '<label class="pg-g"><input type="radio" name="g' + env.id + "-" + r.n + '" value="' + esc(g.fala) + '"' + (marcado ? " checked" : "") + (aprTudo ? " disabled" : "") + '><span><span class="pg-mini">Opção ' + esc(g.n) + "</span>" +
          '<span>' + esc(g.fala) + "</span></span></label>";
      }).join("") + "</div></div>";
    }
    if (r.intro.length) h += '<div class="pg-bloco">' + r.intro.map(function(it){ return itemHtml(it, r.n); }).join("") + "</div>";
    r.partes.forEach(function(p){ h += '<div class="pg-parte"><h4>' + esc(p.titulo) + "</h4>" + p.itens.map(function(it){ return itemHtml(it, r.n); }).join("") + "</div>"; });
    if (coms.length) h += '<div class="pg-coms"><h4>Comentários</h4>' + coms.map(function(c){ return '<p><b>' + esc(c.autor || "Marca") + "</b> · " + quando(c.em) + "<br>" + esc(c.texto) + "</p>"; }).join("") + "</div>";
    if (aprTudo) h += '<p class="pg-feito">Aprovado por <b>' + esc(aprTudo.autor || "Marca") + "</b> em " + quando(aprTudo.em) + (aprTudo.gancho ? '<br>Gancho escolhido: “' + esc(aprTudo.gancho) + "”" : "") + "</p>";
    else if (env.situacao === "ajustes") h += '<p class="pg-feito aj">Ajustes pedidos. A Mari vai mandar a nova versão aqui.</p>';
    else {
      h += '<div class="pg-form" data-form-rq hidden><strong data-ft></strong><p class="pg-trecho" data-trecho-sel hidden></p>' +
        '<label data-campo-com>Seu comentário<textarea data-com maxlength="2000"></textarea></label>' + campoNome("n" + env.id + "-" + r.n) +
        '<p class="erro" data-erro hidden></p><div class="dupla"><button data-cancelar-rq>Voltar</button><button class="pri" data-enviar-rq>Enviar</button></div></div>';
      h += '<div class="pg-acoes" data-acoes-rq><button data-rq-com>Comentar</button><button class="pri" data-rq-apr>Aprovar roteiro</button></div>';
    }
    return h + "</div></section>";
  }
  function abaRoteiro(j){
    var env = j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual; })[0];
    if (j.doc) return '<section class="pg-sec"><p class="meta">Toque para abrir o roteiro, escolher o gancho, comentar e aprovar.</p><a class="botao" href="' + esc(j.doc) + '" target="_blank" rel="noopener">Abrir o roteiro</a></section>';
    if (!env || !String(env.conteudo || "").trim()) return '<p class="pg-vazio">O roteiro aparece aqui assim que a Mari enviar.</p>';
    var rs = roteirosDe(env.conteudo), ab = abaAtual[j.id + ":rq"];
    var h = '<p class="pg-instr">Escolha uma opção de gancho para cada vídeo. Toque em qualquer texto para sugerir uma mudança ou comentar. Quando estiver tudo certo, aprove no fim de cada roteiro.</p>';
    h += '<div class="pg-meta-v">Versão ' + env.versao + " · enviada em " + quando(env.enviado_em) + "</div>";
    h += rs.map(function(r, i){ return quadroRoteiro(j, env, r, ab ? ab === r.n : (rs.length === 1 || i === 0)); }).join("");
    h += refsHtml(j);
    var antigos = j.envios.filter(function(e){ return e.tipo === "roteiro" && !e.atual; });
    if (antigos.length) h += '<details class="pg-sec"><summary>Versões anteriores (' + antigos.length + ")</summary>" + antigos.reverse().map(function(e){ return '<div class="meta">Versão ' + e.versao + " · " + ROTULO[e.situacao] + '</div><div class="roteiro">' + roteiroHtml(e.conteudo) + "</div>"; }).join("") + "</details>";
    return h;
  }
  function refsHtml(j){
    var r = (j.extra && j.extra.refs) || {}, ls = r.links || [], pode = r.pode || [], nao = r.naoPode || [];
    if (!ls.length && !pode.length && !nao.length) return "";
    var h = '<section class="pg-sec"><h3>Referências para ver antes de aprovar</h3>';
    var imgs = ls.filter(function(l){ return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(l); }), links = ls.filter(function(l){ return imgs.indexOf(l) < 0; });
    if (imgs.length) h += '<div class="pg-imgs">' + imgs.map(function(l){ return '<a href="' + esc(l) + '" target="_blank" rel="noopener"><img src="' + esc(l) + '" alt="" loading="lazy"></a>'; }).join("") + "</div>";
    if (links.length) h += '<ul class="pg-links">' + links.map(function(l){ return '<li><a href="' + esc(l) + '" target="_blank" rel="noopener">' + esc(l.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)) + "</a></li>"; }).join("") + "</ul>";
    if (pode.length || nao.length) h += '<div class="pg-pode"><div><b>Pode falar</b><ul>' + pode.map(function(x){ return "<li>" + esc(x) + "</li>"; }).join("") + '</ul></div><div class="nao"><b>Não pode falar</b><ul>' + nao.map(function(x){ return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div></div>";
    return h + "</section>";
  }
  // calendário da postagem (só publi): dias ocupados riscados, passado desligado
  function calendarioHtml(j){
    var x = j.extra || {}, hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var mesK = abaAtual[j.id + ":mes"] || (x.dataPostagem ? x.dataPostagem.slice(0, 7) : hoje.toISOString().slice(0, 7));
    var a = Number(mesK.slice(0, 4)), mm = Number(mesK.slice(5, 7)) - 1, ini = new Date(a, mm, 1), dias = new Date(a, mm + 1, 0).getDate();
    var nomeMes = ini.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    var sel = escolhaDia[j.id] || x.dataPostagem || "";
    var h = '<div class="pg-cal"><div class="pg-cal-cab"><b>' + esc(nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)) + '</b><span><button data-mes="-1" aria-label="Mês anterior">‹</button><button data-mes="1" aria-label="Próximo mês">›</button></span></div><div class="pg-cal-g">';
    h += ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map(function(d){ return "<i>" + d + "</i>"; }).join("");
    for (var k = 0; k < ini.getDay(); k++) h += "<span></span>";
    for (var d = 1; d <= dias; d++){
      var iso = a + "-" + String(mm + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0"), dt = new Date(a, mm, d);
      var oc = (x.ocupados || []).indexOf(iso) >= 0 && iso !== x.dataPostagem, pass = dt < hoje;
      h += '<button type="button" class="d' + (iso === sel ? " sel" : oc ? " oc" : pass ? " pa" : " li") + '"' + (oc || pass ? " disabled" : "") + ' data-dia="' + iso + '">' + d + (oc ? "<small>ocupado</small>" : "") + "</button>";
    }
    h += '</div><div class="pg-leg"><span class="li"></span>Livre <span class="sel"></span>Escolhido <span class="pa"></span>Indisponível</div></div>';
    if (x.dataPostagem && !escolhaDia[j.id]) h += '<p class="pg-ok">Postagem combinada para <b>' + dataBR(x.dataPostagem) + "</b>. Para trocar, toque em outro dia livre.</p>";
    else if (escolhaDia[j.id]) h += '<div class="pg-form" data-form-dia>' + campoNome("n-dia") + '<p class="erro" data-erro hidden></p><button class="pri" data-confirmar-dia>Confirmar ' + dataBR(escolhaDia[j.id]) + "</button></div>";
    else h += '<p class="pg-ok neutro">Escolha um dia livre no calendário.</p>';
    return h;
  }
  function abaEntrega(j, abertoId){
    var x = j.extra || {}, h = "";
    var v = videosHtml(j, abertoId);
    h += v || '<p class="pg-vazio">Os arquivos aparecem aqui assim que a Mari enviar o vídeo.</p>';
    if (x.publi || x.legenda){
      h += '<div class="pg-duas">';
      if (x.publi) h += '<section class="pg-sec"><h3>Data da postagem</h3><p class="meta">Os dias em verde estão livres na agenda da Mari.</p>' + calendarioHtml(j) + "</section>";
      if (x.legenda) h += '<section class="pg-sec"><h3>Legenda</h3><p class="meta">Vai no perfil' + (x.publi ? " da marca." : ".") + '</p><div class="pg-leg-tx">' + esc(x.legenda) + '</div><button data-copiar-leg>Copiar legenda</button></section>';
      h += "</div>";
    }
    return h;
  }
  var pixAberto = {}; // pacote -> resposta do comprar
  function abaMais(j){
    var ps = ((j.extra || {}).pacotes || []);
    var h = '<p class="pg-instr">Gostou do resultado? Leve mais conteúdos deste mesmo projeto. Pague pelo Pix e o arquivo é liberado aqui assim que a Mari confirmar.</p><div class="pg-pacs">';
    h += ps.map(function(p){
      var c = p.compra, px = pixAberto[p.id];
      var s = '<section class="pg-pac"><h3>' + esc(p.nome) + "</h3>" + (p.descricao ? '<p class="meta">' + esc(p.descricao) + "</p>" : "") + '<div class="pg-preco">' + brl(p.valor) + "</div>";
      if (p.link) s += '<a class="botao" href="' + esc(p.link) + '" target="_blank" rel="noopener">Baixar</a><p class="pg-ok">Pagamento confirmado.</p>';
      else if (px) s += '<div class="pg-pix"><div class="qr" data-qr="' + esc(px.pix) + '"></div><p class="meta">Abra o app do banco, escolha Pix e leia o código, ou use o Pix copia e cola.</p>' +
        '<textarea readonly class="pg-cc">' + esc(px.pix) + '</textarea><button data-copiar-pix="' + esc(p.id) + '">Copiar código Pix</button>' +
        (c && c.pagador && c.situacao === "aguardando" && px.avisou ? '<p class="pg-ok">Pagamento avisado. A Mari confere e libera o download aqui.</p>' : campoNome("n-pix-" + p.id) + '<p class="erro" data-erro hidden></p><button class="pri" data-paguei="' + esc(p.id) + '">Já paguei</button>') + "</div>";
      else if (c && c.situacao === "aguardando") s += '<p class="pg-ok neutro">Aguardando a Mari confirmar o pagamento.</p><button data-comprar="' + esc(p.id) + '">Ver o Pix de novo</button>';
      else s += '<button class="pri" data-comprar="' + esc(p.id) + '">Comprar</button>';
      return s + "</section>";
    }).join("");
    return h + "</div>";
  }
  function telaJob(j, abertoId){
    var x = j.extra || {}, temMais = (x.pacotes || []).length && j.envios.some(function(e){ return e.atual && e.situacao === "aprovado" && e.tipo === "video"; });
    var temVideo = j.envios.some(function(e){ return e.tipo === "video"; });
    var aba = abaAtual[j.id] || (abertoId || temVideo ? "entrega" : "roteiro");
    if (aba === "mais" && !temMais) aba = "entrega";
    document.body.classList.add("branco");
    var h = '<header class="pg-topo">' + (x.logo ? '<img class="pg-logo" src="' + esc(x.logo) + '" alt="' + esc(j.marca || "") + '" onerror="this.remove()">' : '<b class="pg-marca">' + esc(j.marca || dados.marca || "") + "</b>") +
      '<nav class="pg-abas"><button data-aba="roteiro"' + (aba === "roteiro" ? ' class="on"' : "") + '>Roteiro</button><button data-aba="entrega"' + (aba === "entrega" ? ' class="on"' : "") + ">Entrega</button>" +
      (temMais ? '<button data-aba="mais"' + (aba === "mais" ? ' class="on"' : "") + ">Mais conteúdos</button>" : "") + "</nav>" +
      '<span class="pg-quem">' + (aba === "roteiro" ? "Roteiro UGC" : "Entrega UGC") + "<br><small>por Mari Bonetto</small></span></header>";
    h += '<button type="button" class="voltar" data-voltar>‹ Seus projetos</button>';
    h += '<div class="pg-sobre">' + (aba === "entrega" ? "Entrega do vídeo" : aba === "mais" ? "Mais conteúdos" : "Roteiro para aprovação") + " · " + esc(nomeEtapa(j)) + "</div>";
    h += '<h1 class="pg-h1">' + esc(j.produto || j.marca || "Seu projeto") + "</h1><p class=\"meta\">" + esc([j.marca, j.resumo].filter(Boolean).join(" · ")) + "</p>";
    if (PREVIA) h += '<p class="feito aj">Prévia: os botões ficam desligados aqui.</p>';
    h += aba === "roteiro" ? abaRoteiro(j) : aba === "mais" ? abaMais(j) : abaEntrega(j, abertoId);
    h += '<details class="pg-sec"><summary>Andamento e histórico</summary>' + barraHtml(j, true) + (j.historico.length ? '<div class="hist">' + j.historico.slice().reverse().map(function(y){
      var oque = y.tipo === "data" ? "escolheu o dia " + dataBR(y.texto) : y.tipo === "comentario" ? "comentou o roteiro" + (y.parte ? " " + y.parte : "") : (FRASE[y.tipo] || y.tipo) + " · " + (y.de === "video" ? (y.titulo ? "vídeo " + y.titulo : "vídeo") : "roteiro" + (y.parte ? " " + y.parte : ""));
      return "<div><time>" + quando(y.em) + "</time>" + esc(y.autor || "Marca") + " " + esc(oque) + (y.gancho ? "<q>Gancho: " + esc(y.gancho) + "</q>" : "") + (y.texto && y.tipo !== "data" ? "<q>" + esc(y.texto) + "</q>" : "") + "</div>";
    }).join("") + "</div>" : "") + "</details>";
    h += '<p class="pe">Entrega feita por Mari Bonetto · UGC Creator</p>';
    pagina.innerHTML = h;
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
    var tx = t.closest(".pg-tx");
    if (tx && !t.closest("label input")){
      var q = tx.closest(".pg-rq"), f = q && q.querySelector("[data-form-rq]"); if (!f || PREVIA) return true;
      abrirFormRq(q, "com", tx.dataset.trecho); return true;
    }
    var b = t.closest("button"); if (!b) return false;
    if (b.dataset.aba){ abaAtual[j.id] = b.dataset.aba; telaJob(j, hashJob().e); return true; }
    if (b.dataset.rqAbrir){ var k = j.id + ":rq"; abaAtual[k] = abaAtual[k] === b.dataset.rqAbrir ? "-" : b.dataset.rqAbrir; telaJob(j, 0); return true; }
    if (b.dataset.mes){ var m0 = abaAtual[j.id + ":mes"] || ((j.extra || {}).dataPostagem || new Date().toISOString()).slice(0, 7), d0 = new Date(Number(m0.slice(0, 4)), Number(m0.slice(5, 7)) - 1 + Number(b.dataset.mes), 1);
      abaAtual[j.id + ":mes"] = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0"); telaJob(j, hashJob().e); return true; }
    if (b.dataset.dia){ if (PREVIA) return true; escolhaDia[j.id] = b.dataset.dia; telaJob(j, hashJob().e); return true; }
    if (b.hasAttribute("data-copiar-leg")){ copiar((j.extra || {}).legenda || "", b); return true; }
    if (b.dataset.copiarPix){ copiar((pixAberto[b.dataset.copiarPix] || {}).pix || "", b); return true; }
    var box = b.closest(".pg-rq");
    if (b.hasAttribute("data-rq-com")){ if (!PREVIA) abrirFormRq(box, "com", ""); return true; }
    if (b.hasAttribute("data-rq-apr")){ if (!PREVIA) abrirFormRq(box, "apr", ""); return true; }
    if (b.hasAttribute("data-cancelar-rq")){ box.querySelector("[data-form-rq]").hidden = true; box.querySelector("[data-acoes-rq]").hidden = false; return true; }
    var env = j.envios.filter(function(e){ return e.tipo === "roteiro" && e.atual; })[0];
    if (b.hasAttribute("data-enviar-rq")){
      var f = box.querySelector("[data-form-rq]"), n = box.dataset.rq, nome = f.querySelector('input[type=text]').value.trim(), er = f.querySelector("[data-erro]");
      var g = box.querySelector('input[type=radio]:checked'), com = f.querySelector("[data-com]").value.trim();
      if (!nome){ er.textContent = "Escreva seu nome."; er.hidden = false; return true; }
      if (f.dataset.modo === "com" && com.length < 2){ er.textContent = "Escreva o comentário."; er.hidden = false; return true; }
      guardaNome(nome); return enviar(b, f.dataset.modo === "com" ? { acao: "comentar", texto: com, trecho: f.dataset.trecho || "" } : { acao: "aprovar_parte", gancho: g ? g.value : "" }, { job: j.id, envio: env.id, parte: n, nome: nome }, er);
    }
    if (b.hasAttribute("data-confirmar-dia")){
      var nd = document.getElementById("n-dia").value.trim(), e2 = b.parentNode.querySelector("[data-erro]");
      if (!nd){ e2.textContent = "Escreva seu nome."; e2.hidden = false; return true; }
      guardaNome(nd); var dia = escolhaDia[j.id];
      return enviar(b, { acao: "data", data: dia }, { job: j.id, nome: nd }, e2, function(){ delete escolhaDia[j.id]; });
    }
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
  function abrirFormRq(box, modo, trecho){
    var f = box.querySelector("[data-form-rq]"); if (!f) return;
    f.dataset.modo = modo; f.dataset.trecho = trecho || "";
    f.querySelector("[data-ft]").textContent = modo === "com" ? "Comentar ou sugerir mudança" : "Confirmar aprovação deste roteiro";
    var ts = f.querySelector("[data-trecho-sel]"); ts.hidden = !trecho; ts.textContent = trecho ? "“" + trecho + "”" : "";
    f.querySelector("[data-campo-com]").hidden = modo !== "com";
    f.querySelector("[data-enviar-rq]").textContent = modo === "com" ? "Enviar comentário" : "Aprovar roteiro";
    f.querySelector("[data-erro]").hidden = true; f.hidden = false; box.querySelector("[data-acoes-rq]").hidden = true;
    f.scrollIntoView({ behavior: "smooth", block: "nearest" });
    if (modo === "com") f.querySelector("[data-com]").focus();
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
    if (j) telaJob(j, hj.e); else { document.body.classList.remove("branco"); telaPasta(); }
  }

  var TEXTOS = {
    aprovado: ["Confirmar aprovação", "Ao confirmar, a aprovação fica registrada com seu nome, data e hora.", "Confirmar aprovação"],
    ajustes: ["Pedir ajustes", "Diga o que precisa mudar: o trecho e como deve ficar.", "Enviar pedido de ajustes"]
  };
  pagina.addEventListener("click", function(ev){
    if (cliqueNovo(ev)) return;
    var b = ev.target.closest("button"); if (!b) return;
    if (b.id === "b-sair"){ var g0 = ler(); if (!M && g0 && g0.m) M = g0.m; chamar({ acao: "sair" }).catch(function(){}); gravar(null); dados = null; history.replaceState(null, "", location.pathname + (M ? "?m=" + encodeURIComponent(M) : "")); telaLogin(); return; }
    if (b.dataset.job){ location.hash = "p=" + encodeURIComponent(b.dataset.job); return; }
    if (b.hasAttribute("data-voltar")){ location.hash = ""; return; }
    // miniatura: abre (ou fecha) o vídeo embaixo, sem rolar a página para o topo
    if (b.dataset.entrega || b.hasAttribute("data-fechar")){
      var hj = hashJob(), abrir = b.dataset.entrega && Number(b.dataset.entrega) !== hj.e ? b.dataset.entrega : "";
      history.replaceState(null, "", location.pathname + location.search + "#p=" + encodeURIComponent(hj.job) + (abrir ? "&e=" + abrir : ""));
      desenhar();
      var alvo = document.querySelector(".entrega") || document.querySelector(".videos");
      if (alvo) alvo.scrollIntoView({ behavior: "smooth", block: "start" });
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
        carregar();
      }).catch(function(){ ocupado = false; erro.textContent = "Sem conexão. Tente de novo."; erro.hidden = false; b.disabled = false; b.textContent = TEXTOS[tipo][2]; });
    }
  });
  // nome lembrado neste aparelho para não digitar de novo
  pagina.addEventListener("focusin", function(ev){
    var t = ev.target; if (!t.id || t.id.indexOf("nome") !== 0 || t.value) return;
    try{ t.value = localStorage.getItem("mbPortalNome") || ""; }catch(e){}
  });
  window.addEventListener("hashchange", function(){ if (dados){ desenhar(); window.scrollTo(0, 0); } });

  function carregar(){
    return chamar({ acao: "pasta" }).then(function(d){
      if (d.sair || d.status === 401){ gravar(null); telaLogin(d.error); return; }
      if (d.error){ pagina.innerHTML = topo + '<p class="cartao">' + esc(d.error) + "</p>"; return; }
      dados = d; desenhar();
    }).catch(function(){ pagina.innerHTML = topo + '<p class="cartao">Sem conexão. Atualize a página para tentar de novo.</p>'; });
  }
  // volta para a tela: busca de novo (a Mari pode ter mandado versão nova)
  document.addEventListener("visibilitychange", function(){ if (document.visibilityState === "visible" && dados && !ocupado && !document.querySelector("[data-form]:not([hidden])")) carregar(); });

  if (PREVIA || ler()) carregar(); else telaLogin();
})();
