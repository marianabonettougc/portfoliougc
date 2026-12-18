// =========================================================
// MD · MARKETPLACES (Edge Function do Supabase, verify_jwt false: faz a própria checagem)
// App /md/: cronograma de divulgação das influencers na Shopee e no Mercado Livre,
// datas sazonais e de campanha com ideias de conteúdo e avisos no celular.
// Quem entra:
//  - a dona (Mari, login do painel, JWT): faz tudo, inclusive criar os links de acesso;
//  - a agência (MD) pelo link /md/?k=<token>: faz tudo menos os links;
//  - cada influencer pelo link dela: vê só o cronograma dela + as datas, marca feito e comenta.
// O token vai no cabeçalho x-md-token. Tabelas md_* com RLS só da dona; aqui usa a service role.
// Ações: eu, dados, acao_salvar, acao_excluir, acao_marcar, evento_salvar, evento_excluir,
// influencer_salvar, acessos, acesso_criar, acesso_trocar, acesso_ativo, push_chave,
// push_inscrever, push_teste, ideias (IA do Groq) e disparar (cron diário, cabeçalho x-cron).
// Chaves VAPID: as mesmas do painel (tabela chaves_push), nunca em arquivo.
// =========================================================
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const APP = "https://marianabonetto.com.br/md/";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-md-token, x-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const txt = (x: unknown, n = 300) => String(x ?? "").replace(/\s*[—–]\s*/g, ", ").trim().slice(0, n);
const dataOk = (x: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) ? String(x) : null;
const PLAT_ACAO = ["shopee", "mercadolivre", "ambas"];
const PLAT_EVENTO = ["shopee", "mercadolivre", "geral"];
const NOME_PLAT: Record<string, string> = { shopee: "Shopee", mercadolivre: "Mercado Livre", ambas: "Shopee e Mercado Livre", geral: "Todas" };

const servidor = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function hojeBR(somaDias = 0) {
  const d = new Date(Date.now() - 3 * 3600e3 + somaDias * 86400e3);
  return d.toISOString().slice(0, 10);
}
function diasEntre(a: string, b: string) {
  return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400e3);
}
const dataBR = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);
function tokenNovo() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(b, (x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("");
}

type Quem = { papel: "dona" | "agencia" | "influencer"; nome: string; influencer_id: string | null; acesso_id: string | null };

async function quemE(req: Request, adm: any): Promise<Quem | null> {
  const token = (req.headers.get("x-md-token") || "").trim();
  if (token) {
    const { data } = await adm.from("md_acessos").select("id, nome, papel, influencer_id, ativo").eq("token", token).maybeSingle();
    if (!data || !data.ativo) return null;
    adm.from("md_acessos").update({ ultimo_acesso: new Date().toISOString() }).eq("id", data.id).then(() => null, () => null);
    return { papel: data.papel, nome: data.nome, influencer_id: data.influencer_id, acesso_id: data.id };
  }
  const auth = req.headers.get("Authorization") || "";
  const jwt = auth.replace(/^Bearer\s+/i, "");
  if (!jwt || jwt.startsWith("sb_")) return null;
  const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await supa.auth.getUser(jwt);
  if (!user) return null;
  const { data: dona } = await supa.rpc("e_a_dona");
  if (dona !== true) return null;
  return { papel: "dona", nome: "Mari", influencer_id: null, acesso_id: null };
}

async function chaves(adm: any) {
  const { data } = await adm.from("chaves_push").select("publica, privada").eq("id", 1).maybeSingle();
  return data;
}

// manda para os celulares escolhidos (filtro por influencer ou papel)
async function enviarPush(adm: any, alvo: { influencer_id?: string | null; equipe?: boolean; todos?: boolean }, titulo: string, texto: string, url = APP, tag?: string) {
  const k = await chaves(adm);
  if (!k) return 0;
  webpush.setVapidDetails("mailto:avisos@marianabonetto.com.br", k.publica, k.privada);
  let q = adm.from("md_push").select("*");
  if (!alvo.todos) {
    if (alvo.influencer_id && alvo.equipe) q = q.or(`influencer_id.eq.${alvo.influencer_id},papel.in.(agencia,dona)`);
    else if (alvo.influencer_id) q = q.eq("influencer_id", alvo.influencer_id);
    else if (alvo.equipe) q = q.in("papel", ["agencia", "dona"]);
  }
  const { data: lista } = await q;
  const carga = JSON.stringify({ titulo, texto, url, tag });
  let ok = 0;
  for (const s of lista || []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 86400, urgency: "high" });
      ok++;
    } catch (e) {
      const st = (e as any)?.statusCode;
      if (st === 404 || st === 410) await adm.from("md_push").delete().eq("endpoint", s.endpoint);
    }
  }
  return ok;
}

// aviso no painel da Mari (lembretes: o cron disparar-lembretes manda para o celular e e-mail dela)
async function avisarMari(adm: any, titulo: string, detalhe: string, id: string) {
  await adm.from("lembretes").insert({ item_tipo: "md", item_id: id + "-" + Date.now(), titulo, detalhe, url: APP, quando: new Date().toISOString() }).then(() => null, () => null);
}

async function dados(adm: any, q: Quem) {
  const de = hojeBR(-120), ate = hojeBR(420);
  const [{ data: influencers }, { data: eventos }] = await Promise.all([
    adm.from("md_influencers").select("id, nome, instagram, cor, ordem, ativo, estilo, reels_vespera").order("ordem"),
    adm.from("md_eventos").select("*").gte("inicio", hojeBR(-60)).lte("inicio", ate).order("inicio"),
  ]);
  let qa = adm.from("md_acoes").select("*").gte("data", de).lte("data", ate).order("data").order("horario", { nullsFirst: true });
  if (q.papel === "influencer") qa = qa.eq("influencer_id", q.influencer_id);
  // sugestão ainda sem o ok da Mari só aparece para ela
  if (q.papel !== "dona") qa = qa.eq("aprovacao", "aprovado");
  const { data: acoes } = await qa;
  const infs = q.papel === "influencer" ? (influencers || []).filter((i: any) => i.id === q.influencer_id) : (influencers || []).filter((i: any) => i.ativo);
  return { influencers: infs, eventos: eventos || [], acoes: acoes || [], hoje: hojeBR() };
}

async function ideiasIA(evento: any, pedido: string) {
  const chave = Deno.env.get("GROQ_API_KEY") || "";
  if (!chave) throw new Error("Falta a chave do Groq no Supabase.");
  const prompt = `Você ajuda uma assessoria de influencers que divulgam produtos na Shopee e no Mercado Livre (comissão por venda, link na bio e nos Stories).
Data: ${evento.nome} (${NOME_PLAT[evento.plataforma] || evento.plataforma}), em ${evento.inicio}. ${evento.descricao || ""}
${pedido ? "Pedido da equipe: " + pedido : ""}
Crie 5 ideias de conteúdo para Reels e Stories que levem a pessoa a comprar pelo link. Cada ideia em 1 ou 2 frases, em português do Brasil, concretas (o que mostrar e o gancho da primeira frase).
Regras: nunca invente preço, desconto, cupom, frete ou número; não use travessão; não use "não é X, é Y".
Responda só JSON: {"ideias": ["...", "..."]}`;
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "openai/gpt-oss-120b", temperature: 0.8, max_tokens: 1800, reasoning_effort: "low", response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
  });
  if (r.status === 429) throw new Error("A IA está no limite agora. Tente de novo em 1 minuto.");
  if (!r.ok) throw new Error("A IA não respondeu agora.");
  const j = await r.json();
  const out = JSON.parse(j.choices?.[0]?.message?.content || "{}");
  return (Array.isArray(out.ideias) ? out.ideias : []).map((x: unknown) => txt(x, 400)).filter(Boolean).slice(0, 6);
}

// cron diário (8h30 de Brasília): avisos das datas com antecedência e das ações do dia
async function disparar(adm: any) {
  const hoje = hojeBR();
  const enviados: string[] = [];
  const jaFoi = async (chave: string) => {
    const { error } = await adm.from("md_avisos").insert({ chave });
    return Boolean(error); // chave repetida = já mandou
  };
  // 1) datas sazonais e campanhas
  const { data: eventos } = await adm.from("md_eventos").select("*").gte("inicio", hoje).lte("inicio", hojeBR(60));
  for (const ev of eventos || []) {
    const faltam = diasEntre(hoje, ev.inicio);
    const marcos = [...(ev.avisar_dias || []), 0];
    if (!marcos.includes(faltam)) continue;
    const chave = `ev:${ev.id}:${faltam}`;
    if (await jaFoi(chave)) continue;
    const quando = faltam === 0 ? "É hoje" : faltam === 1 ? "É amanhã" : `Faltam ${faltam} dias`;
    const ideia = (ev.ideias || [])[0];
    const texto = `${NOME_PLAT[ev.plataforma]} · ${dataBR(ev.inicio)}${ev.confirmado ? "" : " (previsão)"}.` + (ideia ? ` Ideia: ${ideia}` : "");
    const n = await enviarPush(adm, { todos: true }, `${quando}: ${ev.nome}`, texto, APP + "#datas", "ev-" + ev.id);
    await adm.from("md_avisos").update({ resultado: { celulares: n } }).eq("chave", chave);
    enviados.push(chave);
  }
  // 2) ações de hoje e de amanhã, por influencer
  const { data: acoes } = await adm.from("md_acoes").select("*").eq("feito", false).eq("aprovacao", "aprovado").in("data", [hoje, hojeBR(1)]);
  const porInf: Record<string, any[]> = {};
  for (const a of acoes || []) (porInf[a.influencer_id] ||= []).push(a);
  for (const [inf, lista] of Object.entries(porInf)) {
    for (const dia of [hoje, hojeBR(1)]) {
      const doDia = lista.filter((a) => a.data === dia);
      if (!doDia.length) continue;
      const chave = `ac:${inf}:${dia}:${dia === hoje ? "hoje" : "vespera"}`;
      if (await jaFoi(chave)) continue;
      const titulo = (dia === hoje ? "Hoje no cronograma: " : "Amanhã no cronograma: ") + doDia.length + (doDia.length > 1 ? " divulgações" : " divulgação");
      const texto = doDia.slice(0, 3).map((a) => `${a.horario ? a.horario + " " : ""}${a.titulo} (${NOME_PLAT[a.plataforma]})`).join(" · ");
      await enviarPush(adm, { influencer_id: inf }, titulo, texto, APP + "#cronograma", "ac-" + inf + "-" + dia);
      enviados.push(chave);
    }
  }
  // 3) resumo de atrasadas para a equipe (uma vez por dia)
  const { data: atrasadas } = await adm.from("md_acoes").select("id, influencer_id").eq("feito", false).eq("aprovacao", "aprovado").lt("data", hoje).gte("data", hojeBR(-30));
  if ((atrasadas || []).length && !(await jaFoi(`atrasadas:${hoje}`))) {
    const { data: infs } = await adm.from("md_influencers").select("id, nome");
    const nomes = new Map((infs || []).map((i: any) => [i.id, i.nome]));
    const cont: Record<string, number> = {};
    for (const a of atrasadas || []) cont[nomes.get(a.influencer_id) || "?"] = (cont[nomes.get(a.influencer_id) || "?"] || 0) + 1;
    const texto = Object.entries(cont).map(([n, c]) => `${n}: ${c}`).join(" · ");
    await enviarPush(adm, { equipe: true }, `${(atrasadas || []).length} divulgações sem check`, texto, APP + "#cronograma", "atrasadas");
    enviados.push("atrasadas");
  }
  // limpeza dos registros antigos de aviso
  await adm.from("md_avisos").delete().lt("enviado_em", new Date(Date.now() - 400 * 86400e3).toISOString());
  return enviados;
}

// ---------- cronograma semanal (regras da Mari, 18/12/2026) ----------
// link de produto todo dia; chamada de grupo 1x (terça); Reels 1x (quinta).
// Data dupla (1.1, 2.2...): chamada na véspera, no dia e no dia seguinte; Reels na véspera
// só para quem tem md_influencers.reels_vespera (Mari, Day e Gra). Tudo nasce como rascunho.
const maisDias = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const segundaDe = (d: string) => maisDias(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const ehDupla = (d: string) => d.slice(5, 7) === d.slice(8, 10);
const numDupla = (d: string) => Number(d.slice(8, 10)) + "." + Number(d.slice(5, 7));
function faseDe(d: string) {
  if (ehDupla(maisDias(d, 1))) return "ANTECIPAÇÃO do " + numDupla(maisDias(d, 1)) + " (é amanhã: montar carrinho, guardar cupom)";
  if (ehDupla(d)) return "É O DIA do " + numDupla(d) + " (correr e garantir hoje)";
  if (ehDupla(maisDias(d, -1))) return "RESSACA do " + numDupla(maisDias(d, -1)) + " (o que ainda dá para aproveitar de quem perdeu ontem)";
  return "";
}
type Vaga = { data: string; tipo: "chamada" | "link" | "reels"; fase: string };
function vagasDaSemana(seg: string, vespera: boolean): Vaga[] {
  const dias = [0, 1, 2, 3, 4, 5, 6].map((n) => maisDias(seg, n));
  const dupla = dias.filter((d) => faseDe(d));
  const vesp = dias.find((d) => ehDupla(maisDias(d, 1)));
  const chamadas = dupla.length ? dupla : [dias[1]];
  const reels = vespera && vesp ? vesp : dias[3];
  return dias.flatMap((d) => [
    { data: d, tipo: "link" as const, fase: faseDe(d) },
    ...(chamadas.includes(d) ? [{ data: d, tipo: "chamada" as const, fase: faseDe(d) }] : []),
    ...(d === reels ? [{ data: d, tipo: "reels" as const, fase: faseDe(d) }] : []),
  ]);
}
const FORMATO_TIPO = { chamada: "Story · chamada de grupo", link: "Story · link do dia", reels: "Reels" };
const HORA_TIPO = { chamada: "12:00", link: "10:00", reels: "19:00" };
const CTA_A = "Clique aqui embaixo e garanta o seu";
const CTA_B = "Clique na sacolinha aqui";

const CATEGORIAS = ["cozinha e preparo", "limpeza e lavanderia", "organização da casa", "beleza e cabelo", "moda e acessórios", "cama, banho e decoração", "tecnologia do dia a dia", "viagem, carro e praia"];
// cada uma recebe 2 categorias por semana, que giram: não repete produto entre elas
function foco(inf: any, dia: string) {
  const sem = Math.floor(Date.parse(dia + "T12:00:00Z") / (7 * 86400e3)), k = ((Number(inf.ordem) || 1) - 1 + sem) * 2;
  return CATEGORIAS[k % 8] + " e " + CATEGORIAS[(k + 1) % 8];
}

// regras de roteiro da Mari: ela edita na aba Aprovar (configuracoes "md_regras"); sem nada salvo, vale este resumo do método dela
const REGRAS_PADRAO = `Estrutura: GANCHO, IDENTIFICAÇÃO, SOLUÇÃO, PROVA, FECHAMENTO.
Gancho diz o essencial na primeira frase, específico, sobre uma dor grande e comum. Se o gancho já é a dor, a cena seguinte não repete a dor.
O produto entra como consequência da história, nunca como motivo dela.
Toda afirmação tem prova na tela (demonstração, uso real, antes e depois).
Um pedido só no final.
Linguagem falada, primeira pessoa, frases curtas que não travam na boca.
Proibido: "não é X, é Y", "não é só X", "aí eu descobri", "foi aí que", "até que", "você sabia", "você já reparou", "isso muda tudo", "hoje vou falar", "sem complicação", elogio genérico e travessão.
Nunca inventar número, preço, cupom, prazo ou resultado: usar [colchetes].
Criança e bebê nunca aparecem.
Story: telas de até 20 segundos, direto ao ponto.
Usar o recurso das referências, nunca copiar a frase delas.`;
// o papel de cada dia na semana (índice 0 = domingo)
const ESTRATEGIA = [
  { nome: "ESCUTA", obj: "ouvir o que a seguidora precisa para escolher os produtos da semana seguinte", inter: "caixinha de perguntas" },
  { nome: "DOR", obj: "fazer a seguidora se reconhecer no problema", inter: "enquete de sim ou não sobre a dor" },
  { nome: "GRUPO", obj: "levar gente para o grupo, onde a venda se repete", inter: "enquete com duas respostas engraçadas sobre o tema" },
  { nome: "PROVA", obj: "tirar a dúvida de quem quase comprou", inter: "print real de seguidora (com autorização, nome e foto cobertos)" },
  { nome: "ALCANCE", obj: "trazer gente nova com o Reels e mandar os stories para ele", inter: "quiz com 3 alternativas sobre o problema" },
  { nome: "DESEJO", obj: "mostrar o resultado e fechar a venda da semana", inter: "barrinha de reação com emoji" },
  { nome: "ROTINA", obj: "mostrar o produto no uso de verdade, sem cara de anúncio", inter: "enquete A ou B entre duas formas de usar" },
];
const semanaDia = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
const ehReels = (t: string) => t === "reels";
async function regrasDela(adm: any) {
  const { data } = await adm.from("configuracoes").select("valor").eq("chave", "md_regras").maybeSingle();
  const v = typeof data?.valor === "string" ? data.valor : data?.valor ? String(data.valor.texto || "") : "";
  return v.trim() || REGRAS_PADRAO;
}
// posts que mais rodaram das referências dela (sem conteúdo de criança)
async function referencias(adm: any, giro: number) {
  const { data } = await adm.from("biblioteca").select("perfil, link, legenda, transcricao, visualizacoes").in("perfil", ["taliramos", "lar_dacamila", "priscilamelloblog"]).order("visualizacoes", { ascending: false, nullsFirst: false }).limit(60);
  const l = (data || []).filter((p: any) => p.link && String(p.legenda || "").length > 25 && !/filh|matern|beb[eê]|crian|infanti|reborn|mochila/i.test(p.legenda));
  const n = Math.min(8, l.length);
  return Array.from({ length: n }, (_, i) => l[(giro * 3 + i) % l.length]);
}

async function roteirosIA(adm: any, inf: any, vagas: Vaga[], extra = "") {
  const chave = Deno.env.get("GROQ_API_KEY") || "";
  if (!chave) throw new Error("Falta a chave do Groq no Supabase.");
  const de = vagas[0].data, ate = vagas[vagas.length - 1].data;
  const [{ data: evs }, { data: usados }, regras, refs] = await Promise.all([
    adm.from("md_eventos").select("nome, inicio").gte("inicio", de).lte("inicio", maisDias(ate, 10)).order("inicio").limit(3),
    adm.from("md_acoes").select("descricao").not("tipo", "is", null).gte("data", maisDias(de, -21)).lte("data", maisDias(ate, 7)).order("atualizado_em", { ascending: false }).limit(50),
    regrasDela(adm), referencias(adm, (Number(inf.ordem) || 0) + semanaDia(de)),
  ]);
  const jaUsou = [...new Set((usados || []).map((u: any) => (String(u.descricao || "").match(/^PRODUTO: (.+)$/m) || [])[1]).filter(Boolean))].join("; ").slice(0, 1100);
  const SEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const prompt = `Você é estrategista e roteirista de afiliadas (Shopee, Mercado Livre, TikTok Shop). Escreva para ${inf.nome} gravar.
${inf.estilo ? "Sobre ela: " + txt(inf.estilo, 700) : "Não sabemos a vida dela: não invente família, profissão nem histórico."}
REGRAS DE ROTEIRO DA MARI (obrigatórias):
${regras.slice(0, 2200)}
FORMATOS
STORY: 3 telas, uma fala de 15 a 35 palavras em cada. Assertivo: tela 1 a dor numa cena concreta, tela 2 o produto funcionando e o que ele faz, tela 3 para quem é e o pedido. Em uma das telas entra a interação do dia.
REELS: 5 cenas, 90 a 120 palavras faladas no total, história com começo, meio e fim.
CHAMADA: é STORY convidando para o grupo de ofertas (promoção, produto com bug no preço, cupom exclusivo), com gravação de tela ou print do grupo: "eu tenho esse em casa, paguei [seu valor], olha o valor no grupo".
NÍVEL ESPERADO (não copie): "Eu abro essa gaveta umas dez vezes por dia e nas dez eu me irrito. Tampa sem pote, pote sem tampa, e eu ali de pé com o feijão esfriando."
Cada item começa de um jeito diferente. Nunca comece com "Gente", "Olha isso", "Testei", "Chega de", "Adeus", "Cansada". Um pedido só no fim: nada de curtir, seguir ou comentar junto. Não diga "descobri". O texto na tela tem até 5 palavras e nunca repete a fala. Em "recurso", descreva o recurso sem citar número de referência. A dor precisa ser mesmo resolvida por aquele produto. Não fale "link na bio" nem cite Instagram.
PRODUTOS: baratos, de uso diário, com cara de viral, nas categorias ${foco(inf, de)}. Nome simples do produto, sem marca. Já usados, não repita: ${jaUsou || "nenhum"}.
DATAS PRÓXIMAS: ${(evs || []).map((e: any) => `${e.nome} ${dataBR(e.inicio)}`).join(", ") || "nenhuma"}.
REFERÊNCIAS (posts reais; escolha a que combina com a ideia e diga qual RECURSO aproveitar, só pelo que está escrito aqui):
${refs.map((p: any, i: number) => `${i + 1}) @${p.perfil}: ${txt(p.transcricao || p.legenda, 130).replace(/\s+/g, " ")}`).join("\n")}
${extra}
ITENS, na ordem:
${vagas.map((v, i) => { const e = ESTRATEGIA[semanaDia(v.data)]; return `${i + 1}. ${SEM[semanaDia(v.data)]} ${dataBR(v.data)} · ${ehReels(v.tipo) ? "REELS" : v.tipo === "chamada" ? "CHAMADA (STORY)" : "STORY"} · papel do dia: ${v.fase || e.nome + ", " + e.obj}${ehReels(v.tipo) ? "" : " · interação: " + e.inter}`; }).join("\n")}
Responda só JSON: {"itens":[{"n":1,"titulo":"até 55 letras, a situação","estrategia":"1 frase: por que este conteúdo neste dia","produto":"","dor":"1 frase","para_quem":"1 frase","beneficio":"1 frase concreta","cenas":[{"mostra":"","fala":"","tela":"texto curto"}],"interacao":"texto pronto do sticker e em qual tela entra (vazio em Reels)","ref":1,"recurso":"o que aproveitar da referência"}]}`;
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "openai/gpt-oss-120b", temperature: 0.7, max_tokens: 4600, reasoning_effort: "medium", response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
  });
  if (r.status === 429) throw Object.assign(new Error("A IA está no limite deste minuto."), { status: 429 });
  if (!r.ok) { console.error(await r.text()); throw new Error("A IA não respondeu agora. Tente de novo."); }
  let out: any = {};
  try { out = JSON.parse((await r.json()).choices?.[0]?.message?.content || "{}"); } catch { throw new Error("A IA devolveu pela metade. Tente de novo."); }
  const itens = Array.isArray(out.itens) ? out.itens : [];
  return vagas.map((v, i) => {
    const x = itens.find((y: any) => Number(y?.n) === i + 1);
    const cenas = (Array.isArray(x?.cenas) ? x.cenas : []).filter((c: any) => c?.fala).slice(0, 6);
    if (!x || !cenas.length) return null;
    const falas = cenas.map((c: any) => txt(c.fala, 600)).join(" ");
    // Story pede o toque embaixo (figurinha do link); Reels pede a sacolinha
    const cta = ehReels(v.tipo) ? CTA_B : CTA_A;
    const ult = cenas[cenas.length - 1];
    if (!String(ult.fala).toLowerCase().includes(cta.toLowerCase())) ult.fala = txt(ult.fala, 560).replace(/clique (aqui embaixo e garanta o seu|na sacolinha aqui)[.!]?/gi, "").trim().replace(/([^.!?])$/, "$1.") + " " + cta + ".";
    const fraco = falas.split(/\s+/).length < (ehReels(v.tipo) ? 60 : 32) || /^["“]?(gente|olha isso|testei|chega de|adeus|cansad)/i.test(txt(cenas[0].fala)) || /\bdescobri\b|me segue|deixa (um |o )?like|curte|não é só |aí eu descobri|foi aí que|você sabia|link na bio|sem complicação|\b(crianças?|bebês?)\b/i.test(falas);
    return { ...v, fraco, titulo: txt(x.titulo, 120) || txt(x.produto, 120), descricao: montarTexto(x, cenas, v, refs[Number(x.ref) - 1]) };
  }).filter(Boolean) as (Vaga & { titulo: string; descricao: string; fraco: boolean })[];
}
function montarTexto(x: any, cenas: any[], v: Vaga, ref: any) {
  const reels = ehReels(v.tipo), e = ESTRATEGIA[semanaDia(v.data)], parte = reels ? "CENA" : "TELA";
  return [
    `FORMATO: ${reels ? "REELS (30 a 45 segundos)" : `STORY (${cenas.length} telas de até 20 segundos)`}`,
    `PAPEL NA SEMANA: ${v.fase || e.nome + ", " + e.obj}`, `ESTRATÉGIA: ${txt(x.estrategia, 300)}`, "",
    `PRODUTO: ${txt(x.produto, 200)}`, `DOR QUE RESOLVE: ${txt(x.dor, 300)}`, `PARA QUEM É: ${txt(x.para_quem, 300)}`, `BENEFÍCIO: ${txt(x.beneficio, 300)}`, "",
    ...cenas.flatMap((c, i) => [`${parte} ${i + 1}: ${txt(c.mostra, 300)}`, `FALA: "${txt(c.fala, 600).replace(/^["“]|["”]$/g, "")}"`, ...(txt(c.tela) ? [`TEXTO NA TELA: ${txt(c.tela, 70)}`] : []), ""]),
    ...(reels ? [] : [`INTERAÇÃO: ${txt(x.interacao, 300) || e.inter}`, ""]),
    ...(ref ? [`REFERÊNCIA DE CONTEÚDO: ${ref.link}`, `O QUE APROVEITAR: ${txt(x.recurso, 300).replace(/\s*(da|na|de|do post da)?\s*refer[eê]ncia \d+/gi, "")}`, ""] : []),
    "ANTES DE POSTAR",
    ...(reels ? ["• Marca d'água com o seu @ no vídeo inteiro.", "• Guarde o vídeo para o Shopee Vídeos e o TikTok Shop."] : ["• Coloque a figurinha do link na última tela."]),
    "• Escolha o produto entre os mais vendidos com comissão extra no seu painel de afiliada e gere o seu link.",
  ].join("\n");
}
// escreve de 3 em 3 (limite grátis da IA): devolve quantos criou e quantos faltam. Quem chama repete até faltar 0.
async function gerarSemana(adm: any, inf: any, seg: string, aceitar = false) {
  const hoje = hojeBR();
  const { data: tem } = await adm.from("md_acoes").select("id, data, tipo, aprovacao, descricao").eq("influencer_id", inf.id).not("tipo", "is", null).gte("data", seg).lte("data", maisDias(seg, 6));
  // rascunho no modelo antigo (sem o FORMATO no topo) é reescrito no lugar
  const troca = new Map<string, string>((tem || []).filter((a: any) => a.aprovacao === "rascunho" && !String(a.descricao || "").startsWith("FORMATO:")).map((a: any) => [a.tipo + a.data, a.id]));
  const ja = new Set((tem || []).map((a: any) => a.tipo + a.data));
  const vagas = vagasDaSemana(seg, inf.reels_vespera !== false).filter((v) => v.data >= hoje && (troca.has(v.tipo + v.data) || !ja.has(v.tipo + v.data)));
  if (!vagas.length) return { criadas: 0, faltam: 0 };
  vagas.sort((x, y) => (x.tipo === "link" ? 1 : 0) - (y.tipo === "link" ? 1 : 0));
  const { data: evs } = await adm.from("md_eventos").select("id, inicio").eq("plataforma", "shopee").gte("inicio", seg).lte("inicio", maisDias(seg, 8));
  let n = 0;
  for (const p of await roteirosIA(adm, inf, vagas.slice(0, 3))) {
    if (p.fraco && !aceitar) continue;
    const id = troca.get(p.tipo + p.data);
    const { error } = id
      ? await adm.from("md_acoes").update({ titulo: p.titulo, descricao: p.descricao, formato: FORMATO_TIPO[p.tipo], atualizado_em: new Date().toISOString() }).eq("id", id).eq("aprovacao", "rascunho")
      : await adm.from("md_acoes").insert({
        influencer_id: inf.id, plataforma: "shopee", data: p.data, horario: HORA_TIPO[p.tipo], formato: FORMATO_TIPO[p.tipo], tipo: p.tipo, titulo: p.titulo, descricao: p.descricao, aprovacao: "rascunho",
        evento_id: p.fase ? (evs || []).find((e: any) => Math.abs(diasEntre(e.inicio, p.data)) <= 1)?.id || null : null,
      });
    if (error) throw new Error(error.message);
    n++;
  }
  return { criadas: n, faltam: vagas.length - n };
}
async function semanaCron(adm: any, inicio: string | null) {
  const seg = segundaDe(inicio || hojeBR(7));
  const { data: infs } = await adm.from("md_influencers").select("*").eq("ativo", true).order("ordem");
  for (const inf of infs || []) {
    const g = await gerarSemana(adm, inf, seg, new Date().getUTCMinutes() >= 30);
    if (!g.criadas && !g.faltam) continue;
    return { influencer: inf.nome, ...g };
  }
  const { error } = await adm.from("md_avisos").insert({ chave: "semana:" + seg });
  if (!error) await avisarMari(adm, "Roteiros das meninas esperando o seu ok", `Semana de ${dataBR(seg)}: abra MD > Marketplaces > Aprovar.`, "semana");
  return { pronto: true };
}

function limparAcao(c: any) {
  const o: Record<string, unknown> = {
    influencer_id: c.influencer_id,
    plataforma: PLAT_ACAO.includes(c.plataforma) ? c.plataforma : "shopee",
    data: dataOk(c.data),
    horario: txt(c.horario, 10) || null,
    formato: txt(c.formato, 40) || null,
    titulo: txt(c.titulo, 160),
    descricao: txt(c.descricao, 3000) || null,
    link: txt(c.link, 500) || null,
    evento_id: c.evento_id || null,
    atualizado_em: new Date().toISOString(),
  };
  if (!o.influencer_id || !o.data || !o.titulo) throw new Error("Preencha influencer, data e título.");
  return o;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta({ error: "Use POST." }, 405);
  try {
    const corpo = await req.json().catch(() => ({}));
    const adm = servidor();

    if (corpo.acao === "disparar") {
      const { data: seg } = await adm.from("segredos_servidor").select("valor").eq("chave", "cron_painel").maybeSingle();
      if (!seg?.valor || req.headers.get("x-cron") !== seg.valor) return resposta({ error: "Não autorizado" }, 401);
      return resposta({ enviados: await disparar(adm) });
    }
    // sexta de manhã: cada chamada monta a semana seguinte de UMA influencer (limite grátis da IA)
    if (corpo.acao === "semana_cron") {
      const { data: seg } = await adm.from("segredos_servidor").select("valor").eq("chave", "cron_painel").maybeSingle();
      if (!seg?.valor || req.headers.get("x-cron") !== seg.valor) return resposta({ error: "Não autorizado" }, 401);
      return resposta(await semanaCron(adm, dataOk(corpo.inicio)));
    }
    if (corpo.acao === "push_chave") return resposta({ chave: (await chaves(adm))?.publica || null });

    const q = await quemE(req, adm);
    if (!q) return resposta({ error: "Link inválido ou desligado. Peça um link novo para a assessoria." }, 401);
    const equipe = q.papel === "dona" || q.papel === "agencia";
    const soEquipe = () => { if (!equipe) throw Object.assign(new Error("Só a assessoria pode fazer isso."), { status: 403 }); };

    switch (corpo.acao) {
      case "eu":
        return resposta(q);
      case "dados":
        return resposta({ eu: q, ...(await dados(adm, q)), ...(q.papel === "dona" ? { regras: await regrasDela(adm) } : {}) });

      case "acao_salvar": {
        soEquipe();
        const lista = Array.isArray(corpo.acoes) ? corpo.acoes : [corpo.item];
        const salvos = [];
        for (const c of lista.slice(0, 60)) {
          const o = limparAcao(c || {});
          const r = c.id ? await adm.from("md_acoes").update(o).eq("id", c.id).select().single() : await adm.from("md_acoes").insert(o).select().single();
          if (r.error) throw new Error(r.error.message);
          salvos.push(r.data);
        }
        return resposta({ ok: true, acoes: salvos });
      }
      case "acao_excluir": {
        soEquipe();
        await adm.from("md_acoes").delete().eq("id", corpo.id);
        return resposta({ ok: true });
      }
      case "acao_marcar": {
        const { data: a } = await adm.from("md_acoes").select("*").eq("id", corpo.id).maybeSingle();
        if (!a) return resposta({ error: "Divulgação não encontrada." }, 404);
        if (q.papel !== "dona" && a.aprovacao !== "aprovado") return resposta({ error: "Divulgação não encontrada." }, 404);
        if (q.papel === "influencer" && a.influencer_id !== q.influencer_id) return resposta({ error: "Essa divulgação não é sua." }, 403);
        const feito = Boolean(corpo.feito);
        const upd: Record<string, unknown> = { feito, feito_em: feito ? new Date().toISOString() : null, feito_por: feito ? q.nome : null, atualizado_em: new Date().toISOString() };
        if ("comentario" in corpo) upd.comentario = txt(corpo.comentario, 1500) || null;
        if ("link_postado" in corpo) upd.link_postado = txt(corpo.link_postado, 500) || null;
        const { data: novo, error } = await adm.from("md_acoes").update(upd).eq("id", a.id).select().single();
        if (error) throw new Error(error.message);
        if (feito && !a.feito && q.papel === "influencer") {
          const titulo = `${q.nome} marcou como feito`;
          const det = `${a.titulo} · ${NOME_PLAT[a.plataforma]} · ${dataBR(a.data)}` + (upd.comentario ? ` · "${upd.comentario}"` : "");
          await enviarPush(adm, { equipe: true }, titulo, det, APP + "#cronograma", "feito-" + a.id);
          await avisarMari(adm, titulo, det, a.id);
        }
        return resposta({ ok: true, acao: novo });
      }

      // ---------- cronograma semanal com o ok da Mari ----------
      case "semana_gerar": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari gera a semana." }, 403);
        const ini = dataOk(corpo.inicio);
        const { data: inf } = await adm.from("md_influencers").select("*").eq("id", corpo.influencer_id).maybeSingle();
        if (!ini || !inf) return resposta({ error: "Escolha a semana e a influencer." }, 400);
        return resposta({ ok: true, ...(await gerarSemana(adm, inf, segundaDe(ini), corpo.aceitar === true)) });
      }
      case "regras_salvar": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari muda as regras." }, 403);
        const { error } = await adm.from("configuracoes").upsert({ chave: "md_regras", valor: String(corpo.texto || "").trim().slice(0, 4000) }, { onConflict: "chave" });
        if (error) throw new Error(error.message);
        return resposta({ ok: true, regras: await regrasDela(adm) });
      }
      case "roteiro_refazer": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari refaz." }, 403);
        const { data: a } = await adm.from("md_acoes").select("*").eq("id", corpo.id).eq("aprovacao", "rascunho").maybeSingle();
        if (!a) return resposta({ error: "Essa sugestão já foi enviada ou excluída." }, 404);
        const { data: inf } = await adm.from("md_influencers").select("*").eq("id", a.influencer_id).maybeSingle();
        const tipo = a.tipo || "reels";
        const [novo] = await roteirosIA(adm, inf, [{ data: a.data, tipo, fase: faseDe(a.data) }], `Esta é a versão atual:\n${a.titulo}\n${txt(a.descricao, 2000)}\nReescreva atendendo ao pedido da Mari: ${txt(corpo.pedido, 500) || "faça outra ideia, com outro produto e outro gancho"}`);
        if (!novo) throw new Error("A IA não devolveu um roteiro. Tente de novo.");
        const { data, error } = await adm.from("md_acoes").update({ titulo: novo.titulo, descricao: novo.descricao, atualizado_em: new Date().toISOString() }).eq("id", a.id).eq("aprovacao", "rascunho").select().single();
        if (error) throw new Error(error.message);
        return resposta({ ok: true, acao: data });
      }
      case "aprovar": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari aprova." }, 403);
        const ids = (Array.isArray(corpo.ids) ? corpo.ids : []).slice(0, 120);
        const agora = new Date().toISOString();
        const { data, error } = await adm.from("md_acoes").update({ aprovacao: "aprovado", aprovado_em: agora, atualizado_em: agora }).in("id", ids).eq("aprovacao", "rascunho").select();
        if (error) throw new Error(error.message);
        const por: Record<string, any[]> = {};
        for (const a of data || []) (por[a.influencer_id] ||= []).push(a);
        let celulares = 0;
        for (const [id, l] of Object.entries(por)) {
          celulares += await enviarPush(adm, { influencer_id: id }, l.length > 1 ? `${l.length} roteiros novos no seu cronograma` : "Roteiro novo no seu cronograma", l.slice(0, 3).map((a) => `${dataBR(a.data)} ${a.titulo}`).join(" · "), APP + "#cronograma", "ok-" + id);
        }
        return resposta({ ok: true, acoes: data || [], celulares });
      }

      case "evento_salvar": {
        soEquipe();
        const c = corpo.item || {};
        const o: Record<string, unknown> = {
          plataforma: PLAT_EVENTO.includes(c.plataforma) ? c.plataforma : "geral",
          nome: txt(c.nome, 120), inicio: dataOk(c.inicio), fim: dataOk(c.fim),
          tipo: ["sazonal", "campanha", "evento"].includes(c.tipo) ? c.tipo : "campanha",
          confirmado: Boolean(c.confirmado), descricao: txt(c.descricao, 1500) || null,
          ideias: (Array.isArray(c.ideias) ? c.ideias : []).map((x: unknown) => txt(x, 400)).filter(Boolean).slice(0, 20),
          avisar_dias: (Array.isArray(c.avisar_dias) ? c.avisar_dias : [14, 7, 1]).map((n: unknown) => Math.max(1, Math.min(90, Number(n) || 0))).filter(Boolean).slice(0, 6),
        };
        if (!o.nome || !o.inicio) return resposta({ error: "Preencha nome e data." }, 400);
        const r = c.id ? await adm.from("md_eventos").update(o).eq("id", c.id).select().single() : await adm.from("md_eventos").insert(o).select().single();
        if (r.error) throw new Error(r.error.message);
        return resposta({ ok: true, evento: r.data });
      }
      case "evento_excluir": {
        soEquipe();
        await adm.from("md_eventos").delete().eq("id", corpo.id);
        return resposta({ ok: true });
      }
      case "ideias": {
        const { data: ev } = await adm.from("md_eventos").select("*").eq("id", corpo.id).maybeSingle();
        if (!ev) return resposta({ error: "Data não encontrada." }, 404);
        const novas = await ideiasIA(ev, txt(corpo.pedido, 400));
        const todas = [...(ev.ideias || []), ...novas.filter((n: string) => !(ev.ideias || []).includes(n))].slice(0, 20);
        await adm.from("md_eventos").update({ ideias: todas }).eq("id", ev.id);
        return resposta({ ok: true, ideias: todas, novas });
      }

      case "influencer_salvar": {
        soEquipe();
        const c = corpo.item || {};
        const o = { nome: txt(c.nome, 80), instagram: txt(c.instagram, 80) || null, cor: /^#[0-9a-f]{6}$/i.test(c.cor || "") ? c.cor : "#a87058", ativo: c.ativo !== false, ordem: Number(c.ordem) || 0, ...("estilo" in c ? { estilo: txt(c.estilo, 1200) || null } : {}) };
        if (!o.nome) return resposta({ error: "Escreva o nome." }, 400);
        const r = c.id ? await adm.from("md_influencers").update(o).eq("id", c.id).select().single() : await adm.from("md_influencers").insert(o).select().single();
        if (r.error) throw new Error(r.error.message);
        return resposta({ ok: true, influencer: r.data });
      }

      case "acessos": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari vê os links." }, 403);
        const { data } = await adm.from("md_acessos").select("id, nome, papel, influencer_id, token, ativo, ultimo_acesso, criado_em").order("criado_em");
        return resposta({ acessos: data || [] });
      }
      case "acesso_criar": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari cria links." }, 403);
        const papel = corpo.papel === "agencia" ? "agencia" : "influencer";
        let nome = txt(corpo.nome, 80);
        if (papel === "influencer") {
          const { data: inf } = await adm.from("md_influencers").select("nome").eq("id", corpo.influencer_id).maybeSingle();
          if (!inf) return resposta({ error: "Escolha a influencer." }, 400);
          nome = nome || inf.nome;
        }
        const { data, error } = await adm.from("md_acessos").insert({ nome: nome || "Agência MD", papel, influencer_id: papel === "influencer" ? corpo.influencer_id : null, token: tokenNovo() }).select().single();
        if (error) throw new Error(error.message);
        return resposta({ ok: true, acesso: data });
      }
      case "acesso_trocar": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari troca links." }, 403);
        const { data, error } = await adm.from("md_acessos").update({ token: tokenNovo() }).eq("id", corpo.id).select().single();
        if (error) throw new Error(error.message);
        await adm.from("md_push").delete().eq("acesso_id", corpo.id);
        return resposta({ ok: true, acesso: data });
      }
      case "acesso_ativo": {
        if (q.papel !== "dona") return resposta({ error: "Só a Mari liga e desliga links." }, 403);
        await adm.from("md_acessos").update({ ativo: Boolean(corpo.ativo) }).eq("id", corpo.id);
        return resposta({ ok: true });
      }

      case "push_inscrever": {
        const s = corpo.inscricao || {};
        if (!s.endpoint || !s.keys?.p256dh || !s.keys?.auth) return resposta({ error: "Inscrição inválida." }, 400);
        const { error } = await adm.from("md_push").upsert({ endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, acesso_id: q.acesso_id, papel: q.papel, influencer_id: q.influencer_id, aparelho: txt(corpo.aparelho, 120) }, { onConflict: "endpoint" });
        if (error) throw new Error(error.message);
        return resposta({ ok: true });
      }
      case "push_teste": {
        const s = corpo.endpoint ? { endpoint: corpo.endpoint } : null;
        const k = await chaves(adm);
        webpush.setVapidDetails("mailto:avisos@marianabonetto.com.br", k.publica, k.privada);
        const { data: lista } = s ? await adm.from("md_push").select("*").eq("endpoint", s.endpoint) : { data: [] };
        let ok = 0;
        for (const p of lista || []) {
          try { await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ titulo: "MD · Marketplaces", texto: `Oi, ${q.nome}! Os avisos das datas e do seu cronograma vão chegar assim.`, url: APP }), { TTL: 3600 }); ok++; } catch { /* */ }
        }
        if (!ok) return resposta({ error: "Este celular ainda não está ativado." }, 400);
        return resposta({ ok: true });
      }
    }
    return resposta({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return resposta({ error: String((e as Error).message || "Algo deu errado.") }, (e as any)?.status || 502);
  }
});
