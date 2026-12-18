// Rastreio dos produtos que as marcas mandam (dez/2026, pedido da Mari).
// Usa a API do 17TRACK (plano grátis: cada código novo gasta 1 da cota do mês; depois de registrado,
// o 17TRACK acompanha sozinho e ler as atualizações não gasta nada). Não usa IA.
// Ações: status, chave {chave}, listar {job_id?}, adicionar {job_id, codigo, nome?}, remover {id},
// atualizar {job_id?} (a dona) e cron {} (cabeçalho x-cron, 8h07 e 20h07 de Brasília).
// Quando o status muda, grava um lembrete (aviso no celular e no e-mail pelo disparar-lembretes).
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resposta = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const API = "https://api.17track.net/track/v2.2/";

const STATUS: Record<string, string> = {
  NotFound: "Ainda sem informação", InfoReceived: "Etiqueta criada", InTransit: "Em trânsito",
  Expired: "Sem atualização há muito tempo", AvailableForPickup: "Disponível para retirada",
  OutForDelivery: "Saiu para entrega", DeliveryFailure: "Tentativa de entrega sem sucesso",
  Delivered: "Entregue", Exception: "Problema na entrega",
};

function adm() { return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!); }

async function eDona(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  const jwt = auth.replace(/^Bearer\s+/i, "");
  if (!jwt || jwt.startsWith("sb_")) return false;
  const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await supa.auth.getUser(jwt);
  if (!user) return false;
  const { data } = await supa.rpc("e_a_dona");
  return data === true;
}

async function chave(a: any) {
  const { data } = await a.from("segredos_servidor").select("valor").eq("chave", "17track").maybeSingle();
  return data?.valor || "";
}

async function t17(k: string, rota: string, corpo: unknown) {
  const r = await fetch(API + rota, { method: "POST", headers: { "17token": k, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const txt = await r.text();
  let j: any = null; try { j = JSON.parse(txt); } catch { /* */ }
  if (!r.ok || !j) throw new Error("17TRACK respondeu " + r.status + (txt ? ": " + txt.slice(0, 160) : ""));
  if (j.code !== 0) throw new Error("17TRACK: " + (j.data?.errors?.[0]?.message || j.message || "código " + j.code));
  return j.data;
}

// tira o código de um link ou de um texto colado
function limparCodigo(s: string) {
  s = String(s || "").trim();
  const corr = s.toUpperCase().match(/\b[A-Z]{2}\d{9}[A-Z]{2}\b/);
  if (corr) return corr[0];
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      for (const p of ["codigo", "code", "tracking", "objeto", "objetos", "nums", "track", "id"]) { const v = u.searchParams.get(p); if (v) return v.split(",")[0].trim(); }
      const fim = u.pathname.split("/").filter(Boolean).pop() || "";
      if (/^[A-Za-z0-9-]{8,}$/.test(fim)) return fim;
    } catch { /* */ }
  }
  return s.replace(/\s+/g, "");
}

function eventosDe(info: any) {
  const ev: any[] = [];
  for (const p of info?.tracking?.providers || []) {
    for (const e of p.events || []) ev.push({ quando: e.time_iso || e.time_utc || "", texto: e.description || "", local: e.location || "", transportadora: p.provider?.name || "" });
  }
  ev.sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
  return ev.slice(0, 60);
}

async function aplicar(a: any, linhas: any[], aceitos: any[], avisar: boolean) {
  let mudaram = 0;
  for (const ac of aceitos) {
    const linha = linhas.find((l) => l.codigo === ac.number);
    if (!linha) continue;
    const info = ac.track_info || {};
    const st = info.latest_status?.status || "NotFound";
    const ult = info.latest_event || null;
    const eventos = eventosDe(info);
    const transp = eventos.find((e) => e.transportadora)?.transportadora || linha.transportadora || null;
    const ultimo = ult ? { quando: ult.time_iso || ult.time_utc || "", texto: ult.description || "", local: ult.location || "" } : (eventos[0] || null);
    const chaveNova = st + "|" + (ultimo?.quando || "") + "|" + (ultimo?.texto || "");
    const chaveVelha = (linha.status || "") + "|" + (linha.ultimo_evento?.quando || "") + "|" + (linha.ultimo_evento?.texto || "");
    const mudou = chaveNova !== chaveVelha;
    const upd: any = { status: st, sub_status: info.latest_status?.sub_status || null, ultimo_evento: ultimo, eventos, transportadora: transp,
      carrier: ac.carrier || linha.carrier, entregue: st === "Delivered", verificado_em: new Date().toISOString(), erro: null };
    if (mudou) upd.mudou_em = new Date().toISOString();
    await a.from("rastreios").update(upd).eq("id", linha.id);
    if (mudou && avisar && (linha.status || st !== "NotFound")) {
      mudaram++;
      const nome = linha.nome || linha.marca || "Seu produto";
      await a.from("lembretes").insert({
        item_tipo: "rastreio", item_id: linha.id + "-" + (ultimo?.quando || Date.now()),
        titulo: ("📦 " + nome + ": " + (STATUS[st] || st)).slice(0, 120),
        detalhe: [ultimo?.texto, ultimo?.local, "Código " + linha.codigo].filter(Boolean).join(" · ").slice(0, 600),
        url: "https://marianabonetto.com.br/admin/#campanhas", quando: new Date().toISOString(),
      }).then(() => null, () => null);
    }
  }
  return mudaram;
}

async function atualizar(a: any, k: string, jobId: string | null, avisar: boolean) {
  let q = a.from("rastreios").select("*").eq("entregue", false);
  if (jobId) q = q.eq("job_id", jobId);
  const { data: linhas } = await q;
  if (!linhas?.length) return { lidos: 0, mudaram: 0 };
  let mudaram = 0;
  for (let i = 0; i < linhas.length; i += 40) {
    const lote = linhas.slice(i, i + 40);
    const d = await t17(k, "gettrackinfo", lote.map((l: any) => l.carrier ? { number: l.codigo, carrier: l.carrier } : { number: l.codigo }));
    mudaram += await aplicar(a, lote, d?.accepted || [], avisar);
    for (const rj of d?.rejected || []) {
      await a.from("rastreios").update({ erro: rj.error?.message || "Código recusado", verificado_em: new Date().toISOString() }).eq("codigo", rj.number).eq("entregue", false);
    }
  }
  // entregue há mais de 3 dias: para de acompanhar (libera o 17TRACK)
  const { data: velhos } = await a.from("rastreios").select("id, codigo, carrier").eq("entregue", true).eq("parado", false).lt("mudou_em", new Date(Date.now() - 3 * 864e5).toISOString());
  if (velhos?.length) {
    await t17(k, "stoptrack", velhos.map((l: any) => l.carrier ? { number: l.codigo, carrier: l.carrier } : { number: l.codigo })).catch(() => null);
    await a.from("rastreios").update({ parado: true }).in("id", velhos.map((v: any) => v.id));
  }
  return { lidos: linhas.length, mudaram };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const corpo = await req.json().catch(() => ({}));
    const a = adm();
    const acao = corpo.acao || "status";

    if (acao === "cron") {
      const { data: seg } = await a.from("segredos_servidor").select("valor").eq("chave", "cron_painel").maybeSingle();
      if (!seg?.valor || req.headers.get("x-cron") !== seg.valor) return resposta({ error: "Não autorizado" }, 401);
      const k = await chave(a);
      if (!k) return resposta({ ok: true, semChave: true });
      return resposta({ ok: true, ...(await atualizar(a, k, null, true)) });
    }

    if (!(await eDona(req))) return resposta({ error: "Só a Mari pode usar o rastreio." }, 401);
    const k = await chave(a);

    if (acao === "chave") {
      const nova = String(corpo.chave || "").trim();
      if (!nova) { await a.from("segredos_servidor").delete().eq("chave", "17track"); return resposta({ ok: true, ligado: false }); }
      let cota: any = null;
      try { cota = await t17(nova, "getquota", {}); } catch (e) { return resposta({ error: "A chave não funcionou: " + (e as Error).message }, 400); }
      await a.from("segredos_servidor").upsert({ chave: "17track", valor: nova }, { onConflict: "chave" });
      return resposta({ ok: true, ligado: true, cota });
    }

    if (acao === "status") {
      if (!k) return resposta({ ligado: false });
      const cota = await t17(k, "getquota", {}).catch(() => null);
      return resposta({ ligado: true, cota });
    }

    if (acao === "listar") {
      let q = a.from("rastreios").select("*").order("criado_em", { ascending: true });
      if (corpo.job_id) q = q.eq("job_id", corpo.job_id);
      const { data } = await q;
      return resposta({ ligado: !!k, rastreios: data || [], nomes: STATUS });
    }

    if (acao === "remover") {
      const { data: l } = await a.from("rastreios").select("codigo, carrier, parado").eq("id", corpo.id).maybeSingle();
      if (l && k && !l.parado) await t17(k, "stoptrack", [l.carrier ? { number: l.codigo, carrier: l.carrier } : { number: l.codigo }]).catch(() => null);
      await a.from("rastreios").delete().eq("id", corpo.id);
      return resposta({ ok: true });
    }

    if (!k) return resposta({ error: "Cole a chave do 17TRACK primeiro.", semChave: true }, 400);

    if (acao === "adicionar") {
      const codigo = limparCodigo(corpo.codigo);
      if (!codigo || codigo.length < 6) return resposta({ error: "Não achei um código de rastreio aí. Cole só o código (ex.: AB123456789BR)." }, 400);
      const { data: ja } = await a.from("rastreios").select("id").eq("codigo", codigo).eq("job_id", corpo.job_id || "").maybeSingle();
      if (ja) return resposta({ error: "Esse código já está neste job." }, 400);
      const d = await t17(k, "register", [{ number: codigo }]);
      const rej = (d?.rejected || [])[0];
      const jaRegistrado = rej && String(rej.error?.code) === "-18019901";
      if (rej && !jaRegistrado) return resposta({ error: "O 17TRACK recusou: " + (rej.error?.message || "código inválido") }, 400);
      const acc = (d?.accepted || [])[0] || {};
      const { data: nova, error } = await a.from("rastreios").insert({
        job_id: corpo.job_id || null, nome: String(corpo.nome || "").slice(0, 80) || null, marca: corpo.marca || null,
        codigo, carrier: acc.carrier || null, status: null, registrado: true,
      }).select("*").single();
      if (error) throw error;
      // primeira leitura (às vezes o 17TRACK ainda está buscando: aparece "Ainda sem informação")
      await new Promise((r) => setTimeout(r, 1500));
      await atualizar(a, k, corpo.job_id || null, false).catch(() => null);
      const { data: lida } = await a.from("rastreios").select("*").eq("id", nova.id).maybeSingle();
      return resposta({ ok: true, rastreio: lida || nova });
    }

    if (acao === "atualizar") return resposta({ ok: true, ...(await atualizar(a, k, corpo.job_id || null, false)) });

    return resposta({ error: "Ação desconhecida" }, 400);
  } catch (e) {
    return resposta({ error: (e as Error).message || String(e) }, 500);
  }
});
