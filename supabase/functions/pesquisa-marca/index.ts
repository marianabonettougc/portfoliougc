// =========================================================
// PESQUISA DE MARCA (dez/2026, pedido da Mari): na página Roteiros para marcas ela cola o @/link do
// Instagram ou TikTok da marca, ou o site. Instagram/TikTok: lê os posts públicos pelo Apify (segredo
// APIFY_TOKEN; nada usa a conta dela), pega os 3 vídeos com mais visualizações, transcreve pela Supadata
// (chave em configuracoes) e o Groq analisa tom de linguagem e o que fez viralizar. Site: lê o texto da
// página. Também aceita "videos": [3 links] colados à mão (sem Apify).
// Corpo: { url?, videos?: string[] }. Só a dona.
// =========================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const adm = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// deno-lint-ignore no-explicit-any
type A = any;

async function supadata(link: string) {
  const { data } = await adm().from("configuracoes").select("valor").eq("chave", "supadata_api_key").maybeSingle();
  const chave = String(data?.valor || "").trim();
  if (!chave) return "";
  const api = "https://api.supadata.ai/v1", h = { "x-api-key": chave };
  try {
    const q = new URLSearchParams({ url: link, mode: "auto", text: "true", lang: "pt" });
    const r = await fetch(`${api}/transcript?${q}`, { headers: h });
    let j: A = await r.json().catch(() => ({}));
    if (r.status === 202 && j.jobId) {
      for (let i = 0; i < 20; i++) {
        await new Promise((ok) => setTimeout(ok, 4000));
        j = await (await fetch(`${api}/transcript/${encodeURIComponent(j.jobId)}`, { headers: h })).json().catch(() => ({}));
        const st = String(j.status || "").toLowerCase();
        if (st === "completed") break; if (st === "failed") return "";
      }
    } else if (!r.ok) return "";
    const c = j.content;
    return (Array.isArray(c) ? c.map((s: A) => s.text).join(" ") : String(c || "")).replace(/\s+/g, " ").trim().slice(0, 3000);
  } catch { return ""; }
}

async function apify(ator: string, entrada: unknown) {
  const tk = Deno.env.get("APIFY_TOKEN");
  if (!tk) throw new Error("SEM_APIFY");
  const r = await fetch(`https://api.apify.com/v2/acts/${ator}/run-sync-get-dataset-items?token=${tk}&timeout=110`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entrada) });
  if (!r.ok) throw new Error("O Apify não leu o perfil (" + r.status + ").");
  return await r.json() as A[];
}

async function topVideos(url: string) {
  const u = url.trim();
  if (/tiktok\.com/i.test(u)) {
    const nome = (u.match(/@([\w.]+)/) || [])[1];
    const itens = await apify("clockworks~tiktok-scraper", { profiles: [nome || u], resultsPerPage: 30, shouldDownloadVideos: false });
    return itens.filter((x) => x.webVideoUrl).map((x) => ({ link: x.webVideoUrl, views: Number(x.playCount) || 0, curtidas: Number(x.diggCount) || 0, legenda: String(x.text || "").slice(0, 400), data: x.createTimeISO || "" }))
      .sort((a, b) => b.views - a.views).slice(0, 3);
  }
  const perfil = u.startsWith("@") ? "https://www.instagram.com/" + u.slice(1) + "/" : u;
  const itens = await apify("apify~instagram-scraper", { directUrls: [perfil], resultsType: "posts", resultsLimit: 30, addParentData: false });
  return itens.filter((x) => x.type === "Video" || x.videoViewCount || x.videoPlayCount).map((x) => ({ link: x.url, views: Number(x.videoPlayCount || x.videoViewCount) || 0, curtidas: Number(x.likesCount) || 0, legenda: String(x.caption || "").slice(0, 400), data: x.timestamp || "" }))
    .sort((a, b) => b.views - a.views).slice(0, 3);
}

async function textoSite(url: string) {
  const r = await fetch(url.startsWith("http") ? url : "https://" + url, { headers: { "User-Agent": "Mozilla/5.0" }, redirect: "follow" });
  const h = await r.text();
  return h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 6000);
}

async function groq(prompt: string) {
  const chave = Deno.env.get("GROQ_API_KEY")!;
  for (const modelo of ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"]) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" },
      body: JSON.stringify({ model: modelo, temperature: 0.4, max_tokens: 2500, response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }) });
    if (!r.ok) continue;
    const j = await r.json();
    try { return JSON.parse(j.choices[0].message.content); } catch { continue; }
  }
  throw new Error("A IA não respondeu agora. Tente de novo em 1 minuto.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const eu = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + jwt } } });
    const { data: dona } = await eu.rpc("e_a_dona");
    if (dona !== true) return resp({ error: "Só a Mari usa a pesquisa." }, 403);
    const c = await req.json().catch(() => ({}));
    const url = String(c.url || "").trim();
    const manuais = (Array.isArray(c.videos) ? c.videos : []).map((v: unknown) => String(v || "").trim()).filter(Boolean).slice(0, 3);
    let videos: A[] = [], site = "", aviso = "";
    const rede = /instagram\.com|tiktok\.com|^@/i.test(url);
    if (manuais.length) videos = manuais.map((link: string) => ({ link, views: 0, legenda: "" }));
    else if (rede) {
      try { videos = await topVideos(url); }
      catch (e) {
        if (String((e as Error).message) === "SEM_APIFY") return resp({ error: "Para achar sozinha os 3 vídeos que mais bombaram falta a chave do Apify no servidor. Enquanto isso, cole os links dos 3 vídeos no campo de baixo.", semApify: true }, 422);
        throw e;
      }
      if (!videos.length) aviso = "Não achei vídeos públicos nesse perfil.";
    } else if (url) site = await textoSite(url);
    else return resp({ error: "Cole o link do Instagram, TikTok ou site da marca." }, 400);

    for (const v of videos) v.transcricao = await supadata(v.link);
    const partes = videos.map((v, i) => `VÍDEO ${i + 1} (${v.views ? v.views + " visualizações" : "views não informadas"})\nLink: ${v.link}\nLegenda: ${v.legenda || "-"}\nFala: ${v.transcricao || "(sem fala transcrita)"}`).join("\n\n");
    const prompt = `Você é estrategista de conteúdo UGC no Brasil. Analise a marca para a creator Mari Bonetto (UGC de beleza, maternidade, casa e achadinhos; fala pra câmera, tom de amiga dando dica, sem esquete).
${site ? "TEXTO DO SITE DA MARCA:\n" + site : "VÍDEOS QUE MAIS BOMBARAM NO PERFIL DA MARCA:\n" + partes}
Responda SÓ em JSON, em português, sem travessão, sem inventar números:
{"tom": "tom de linguagem da marca em 2 frases", "linguagem": ["características (formal/informal, pessoa, gírias, emojis)"], "expressoes": ["palavras e expressões que a marca usa"], "publico": "para quem a marca fala", "porque_viralizou": ["por que esses vídeos funcionaram: gancho, formato, ritmo, prova"], "ganchos": ["ganchos usados, literais quando houver fala"], "formatos": ["formatos que mais funcionam"], "para_viralizar_o_seu": ["recomendações práticas para o vídeo UGC da Mari para essa marca"], "evitar": ["o que evitar com essa marca"]}`;
    const analise = await groq(prompt);
    return resp({ ok: true, fonte: site ? "site" : "videos", url, videos: videos.map((v) => ({ link: v.link, views: v.views, legenda: v.legenda, transcricao: v.transcricao })), analise, aviso, em: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    return resp({ error: (e as Error).message || "Não consegui pesquisar agora." }, 500);
  }
});
