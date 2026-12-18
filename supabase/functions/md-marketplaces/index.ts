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
const FORMATO_TIPO = { chamada: "Chamada de grupo", link: "Link do dia", reels: "Reels" };
const HORA_TIPO = { chamada: "12:00", link: "10:00", reels: "19:00" };
const CTA_A = "Clique aqui embaixo e garanta o seu";
const CTA_B = "Clique na sacolinha aqui";

const CATEGORIAS = ["cozinha e preparo", "limpeza e lavanderia", "organização da casa", "beleza e cabelo", "moda e acessórios", "cama, banho e decoração", "tecnologia do dia a dia", "viagem, carro e praia"];
// cada uma recebe 2 categorias por semana, que giram: não repete produto entre elas
function foco(inf: any, dia: string) {
  const sem = Math.floor(Date.parse(dia + "T12:00:00Z") / (7 * 86400e3)), k = ((Number(inf.ordem) || 1) - 1 + sem) * 2;
  return CATEGORIAS[k % 8] + " e " + CATEGORIAS[(k + 1) % 8];
}

async function roteirosIA(adm: any, inf: any, vagas: Vaga[], extra = "") {
  const chave = Deno.env.get("GROQ_API_KEY") || "";
  if (!chave) throw new Error("Falta a chave do Groq no Supabase.");
  const de = vagas[0].data, ate = vagas[vagas.length - 1].data;
  const [{ data: evs }, { data: usados }] = await Promise.all([
    adm.from("md_eventos").select("nome, inicio, confirmado").gte("inicio", de).lte("inicio", maisDias(ate, 10)).order("inicio").limit(4),
    adm.from("md_acoes").select("titulo").not("tipo", "is", null).gte("data", maisDias(de, -21)).lte("data", maisDias(ate, 7)).order("criado_em", { ascending: false }).limit(45),
  ]);
  const SEM = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const prompt = `Você escreve roteiros de afiliada (Shopee, Mercado Livre, TikTok Shop) para a influencer ${inf.nome}, orientada pela assessora Mari.
${inf.estilo ? "Sobre ela: " + txt(inf.estilo, 900) : "Não sabemos detalhes da vida dela: não invente família, casa, profissão nem histórico."}
LÓGICA QUE VENDE (perfis de referência): começa pela cena real da rotina com uma DOR que muita gente tem, mostra o produto resolvendo na mão, fala para quem ele é e fecha com o pedido do link. Um produto por vídeo. Fala de amiga no áudio: frases curtas, reação, "gente, olha isso", prova na tela (antes e depois, aplicação, print).
CHAMADA DE GRUPO: convidar para o grupo de ofertas, onde saem promoções, produtos com preço com bug e cupom exclusivo. Diferencial: gravação de tela ou print do grupo, "eu tenho esse em casa, paguei [seu valor], olha por quanto saiu no grupo".
LINK DO DIA: Stories com 1 produto em 2 telas. Tela 1 = a dor numa situação real; tela 2 = o produto em uso, para quem é e o pedido do link. Cada fala com 22 a 40 palavras.
REELS: mini história de 30 a 45 segundos, 80 a 120 palavras faladas no total: cena 1 um flagra da rotina (gancho específico, com detalhe que dá para ver), cena 2 por que isso irrita e o que a pessoa já tentou, cena 3 o produto entrando, mostrando COMO funciona, cena 4 a prova na tela (antes e depois) e para quem é, cena 5 o fecho com o pedido do link.
EXEMPLO DO NÍVEL (não copie): "Eu abro essa gaveta umas dez vezes por dia e nas dez eu me irrito. Tampa sem pote, pote sem tampa, e eu ali de pé com o feijão esfriando."
GANCHOS: cada item começa de um jeito diferente (confissão, pergunta, flagra, aposta, reclamação, comparação). Proibido começar com "Gente, olha isso", "Testei", "Chega de", "Adeus", "Cansada de". Nada de elogio vazio ("super prático", "incrível", "perfeito"): diga o que o produto faz.
CATEGORIAS DESTA SEMANA PARA ELA: ${foco(inf, de)}.
PRODUTOS: sugira tipos de produto baratos, de uso diário e com cara de viral (casa, cozinha, organização, limpeza, beleza, moda, tecnologia), de preferência algo que ela já tenha em casa. Um produto diferente por dia, sem repetir estes títulos: ${(usados || []).map((u: any) => u.titulo).join(" | ").slice(0, 1500) || "nenhum"}.
REGRAS: nunca invente preço, desconto, cupom, comissão, prazo de entrega, número ou resultado (use [colchetes] para ela preencher). Nunca coloque criança ou bebê em cena. Nunca fale "link na bio", "arrasta para cima" nem cite Instagram, porque o vídeo vai também para Shopee Vídeos e TikTok Shop. Não use travessão, "não é X, é Y", "descobri o segredo", "você sabia", "sem complicação". A última fala é sempre "${CTA_A}" ou "${CTA_B}".
DATAS PRÓXIMAS: ${(evs || []).map((e: any) => `${e.nome} ${dataBR(e.inicio)}${e.confirmado ? "" : " (previsão)"}`).join(", ") || "nenhuma"}.
${extra}
Escreva um item para CADA linha, na ordem:
${vagas.map((v, i) => `${i + 1}. ${SEM[new Date(v.data + "T12:00:00Z").getUTCDay()]} ${dataBR(v.data)} · ${v.tipo.toUpperCase()}${v.fase ? " · " + v.fase : ""}`).join("\n")}
Responda só JSON: {"itens":[{"n":1,"titulo":"até 55 letras, a situação ou a dor, sem a palavra Reels","produto":"o que buscar no marketplace","dor":"1 frase","para_quem":"1 frase","beneficio":"1 frase","cenas":[{"mostra":"o que aparece","fala":"fala literal","tela":"texto curto na tela ou vazio"}]}]}
LINK tem 2 cenas, CHAMADA 3 ou 4, REELS 5.`;
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "openai/gpt-oss-120b", temperature: 0.8, max_tokens: vagas.length > 2 ? 5000 : 2800, reasoning_effort: "low", response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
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
    const ult = cenas[cenas.length - 1];
    if (![CTA_A, CTA_B].some((c) => String(ult.fala).toLowerCase().includes(c.toLowerCase()))) ult.fala = String(ult.fala).replace(/\s*$/, " ") + (i % 2 ? CTA_B : CTA_A) + ".";
    return { ...v, titulo: txt(x.titulo, 120) || txt(x.produto, 120), descricao: montarTexto(x, cenas, v.tipo) };
  }).filter(Boolean) as (Vaga & { titulo: string; descricao: string })[];
}
function montarTexto(x: any, cenas: any[], tipo: string) {
  return [
    `PRODUTO: ${txt(x.produto, 200)}`, `DOR QUE RESOLVE: ${txt(x.dor, 300)}`, `PARA QUEM É: ${txt(x.para_quem, 300)}`, `BENEFÍCIO: ${txt(x.beneficio, 300)}`, "",
    ...cenas.flatMap((c, i) => [`CENA ${i + 1}: ${txt(c.mostra, 300)}`, `FALA: "${txt(c.fala, 600).replace(/^["“]|["”]$/g, "")}"`, ...(txt(c.tela) ? [`NA TELA: ${txt(c.tela, 120)}`] : []), ""]),
    "ANTES DE POSTAR",
    "• Marca d'água com o seu @ no meio do vídeo, do começo ao fim.",
    "• Escolha o produto entre os mais vendidos com comissão extra no seu painel de afiliada e gere o seu link.",
    tipo === "chamada" ? "• Para Shopee Vídeos e TikTok Shop, corte a parte que fala do grupo e deixe só o produto." : "• Guarde o vídeo limpo (só com o seu @) para usar também no Shopee Vídeos e no TikTok Shop.",
  ].join("\n");
}
async function gerarSemana(adm: any, inf: any, seg: string, refazer = false) {
  const hoje = hojeBR();
  const { data: tem } = await adm.from("md_acoes").select("id, data, tipo, aprovacao, criado_em, atualizado_em").eq("influencer_id", inf.id).not("tipo", "is", null).gte("data", seg).lte("data", maisDias(seg, 6));
  // refazer: troca só link e Reels em rascunho que ninguém editou
  const troca = new Map<string, string>((refazer ? tem || [] : []).filter((a: any) => a.aprovacao === "rascunho" && a.tipo !== "chamada" && Math.abs(Date.parse(a.atualizado_em) - Date.parse(a.criado_em)) < 60e3).map((a: any) => [a.tipo + a.data, a.id]));
  const ja = new Set((tem || []).map((a: any) => a.tipo + a.data));
  const vagas = vagasDaSemana(seg, inf.reels_vespera !== false).filter((v) => v.data >= hoje && (troca.has(v.tipo + v.data) || !ja.has(v.tipo + v.data)));
  if (!vagas.length) return 0;
  const { data: evs } = await adm.from("md_eventos").select("id, inicio").eq("plataforma", "shopee").gte("inicio", seg).lte("inicio", maisDias(seg, 8));
  let n = 0;
  // primeiro Reels e chamadas, depois os links: pedidos menores saem com mais capricho, e o que já saiu fica gravado
  for (const parte of [vagas.filter((v) => v.tipo !== "link"), vagas.filter((v) => v.tipo === "link")]) {
    if (!parte.length) continue;
    for (const p of await roteirosIA(adm, inf, parte)) {
      const id = troca.get(p.tipo + p.data);
      const { error } = id
        ? await adm.from("md_acoes").update({ titulo: p.titulo, descricao: p.descricao, atualizado_em: new Date().toISOString() }).eq("id", id).eq("aprovacao", "rascunho")
        : await adm.from("md_acoes").insert({
          influencer_id: inf.id, plataforma: "shopee", data: p.data, horario: HORA_TIPO[p.tipo], formato: FORMATO_TIPO[p.tipo], tipo: p.tipo, titulo: p.titulo, descricao: p.descricao, aprovacao: "rascunho",
          evento_id: p.fase ? (evs || []).find((e: any) => Math.abs(diasEntre(e.inicio, p.data)) <= 1)?.id || null : null,
        });
      if (error) throw new Error(error.message);
      n++;
    }
  }
  return n;
}
async function semanaCron(adm: any, inicio: string | null) {
  const seg = segundaDe(inicio || hojeBR(7));
  const { data: infs } = await adm.from("md_influencers").select("*").eq("ativo", true).order("ordem");
  for (const inf of infs || []) {
    const criadas = await gerarSemana(adm, inf, seg);
    if (!criadas) continue;
    return { influencer: inf.nome, criadas };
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
        return resposta({ eu: q, ...(await dados(adm, q)) });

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
        return resposta({ ok: true, criadas: await gerarSemana(adm, inf, segundaDe(ini), corpo.refazer === true) });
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
