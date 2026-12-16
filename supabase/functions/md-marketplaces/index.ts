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
    adm.from("md_influencers").select("id, nome, instagram, cor, ordem, ativo").order("ordem"),
    adm.from("md_eventos").select("*").gte("inicio", hojeBR(-60)).lte("inicio", ate).order("inicio"),
  ]);
  let qa = adm.from("md_acoes").select("*").gte("data", de).lte("data", ate).order("data").order("horario", { nullsFirst: true });
  if (q.papel === "influencer") qa = qa.eq("influencer_id", q.influencer_id);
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
  const { data: acoes } = await adm.from("md_acoes").select("*").eq("feito", false).in("data", [hoje, hojeBR(1)]);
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
  const { data: atrasadas } = await adm.from("md_acoes").select("id, influencer_id").eq("feito", false).lt("data", hoje).gte("data", hojeBR(-30));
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
        const o = { nome: txt(c.nome, 80), instagram: txt(c.instagram, 80) || null, cor: /^#[0-9a-f]{6}$/i.test(c.cor || "") ? c.cor : "#a87058", ativo: c.ativo !== false, ordem: Number(c.ordem) || 0 };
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
