// =========================================================
// GANCHO COM IA (Edge Function do Supabase), dez/2026, pedido da Mari
// Conteúdos > janela do conteúdo > Ganchos magnéticos (js/painel-conteudo.js, ganchoComIA).
// Recebe { conteudo: {tema, marca, nicho, formato, tipo_roteiro, tipo_ugc, funil, proposito, hook,
//          desenvolvimento, cta, notas, referencia}, auto, ganchos: [{id, texto, tipo, exemplo, status, favorito}] }
// - auto = true: escolhe o gancho da lista que mais combina com o conteúdo e adapta ao produto.
// - auto = false: vem um gancho só; só adapta ao produto.
// Devolve { id, texto (o gancho adaptado, pronto para entrar no roteiro), porque }.
// Tipos: Verbal (fala de abertura), Textual (texto na tela), Visual (cena de abertura), Microgancho (frase no meio).
// Regras da Skill UGC: sem travessão, sem construção banida, sem gancho batido, nunca inventar dado
// (o que não está no conteúdo vai entre colchetes "[confirme: ...]").
// Chave do Groq só no segredo GROQ_API_KEY. Só a dona do painel (função e_a_dona() do banco).
// =========================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Limite extends Error {}
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const semTravessao = (t: unknown) => String(t ?? "").replace(/\s*[—–]\s*/g, ", ").replace(/,\s*,/g, ",").trim();
const txt = (x: unknown, n = 600) => semTravessao(typeof x === "string" || typeof x === "number" ? x : "").slice(0, n);
const lerJson = (t: string) => { try { return JSON.parse(t); } catch { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : {}; } catch { return {}; } } };

// mesmas travas da Skill UGC (supabase/functions/skill-ugc)
const FRASE_PROIBIDA = /\bn[aã]o [eé] (s[oó] |sobre |isso|apenas )[^.!?]{0,60}, [eé] |o problema n[aã]o [eé]|a[ií] eu (descobri|conheci)|hoje eu descobri|foi a[ií] que|foi quando|[eé] o tipo de|voc[eê] j[aá] reparou|voc[eê] sabia que|e sinceramente\?|isso muda (tudo|o jogo)|ol[aá],? pessoal|hoje vou falar sobre|queria compartilhar com voc[eê]s|hoje vim indicar|at[eé] que (eu )?(descobri|conheci|encontrei)|n[aã]o [eé] [^.!?,]{1,40}, [eé] [^.!?]{1,40}|\bdescobri (o|a|os|as|esse|essa|este|esta|um|uma)\b|\b(a[ií]|ent[aã]o) (eu )?conheci\b|eu sou a mari|meu nome [eé]|\bsem (drama|esfor[cç]o)\b/i;
// "sem drama" e "sem esforço": JAMAIS (regra da Mari). Se a IA insistir, a expressão sai do texto aqui.
// Fala obrigatória da marca fica literal. O sinal \u0001 marca o lugar para arrumar só a pontuação em volta.
const semFraseVetada = (t: string) => !/\bsem (drama|esfor[cç]o)\b/i.test(t) ? t : t
  .replace(/,?[ \t]*(?:\be[ \t]+)?\bsem (?:drama|esfor[cç]o)\b(?:[ \t]+(?:nenhum|algum))?/gi, "\u0001")
  .replace(/\u0001+/g, "\u0001")
  .replace(/(^|[.!?\n:•"“(-])[ \t]*\u0001[ \t]*[,;:]*[ \t]*(\p{L})/gu, (_m, a, b) => a + (/[.!?:•-]/.test(a) ? " " : "") + b.toUpperCase())
  .replace(/(^|[.!?\n])[ \t]*\u0001[ \t]*[,;:.!?]*[ \t]*/g, "$1 ")
  .replace(/[ \t]*[,;:]?[ \t]*\u0001(?=[ \t]*(?:[,;:.!?]|$))/gm, "")
  .replace(/\u0001/g, "").replace(/\n /g, "\n").trim();
function semVetadas(x: any, literais: string[] = []): any {
  if (typeof x === "string") return literais.some((l) => l && x.toLowerCase().includes(l.toLowerCase())) ? x : semFraseVetada(x);
  if (Array.isArray(x)) return x.map((i) => semVetadas(i, literais));
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, semVetadas(v, literais)]));
  return x;
}
const GANCHO_BATIDO = /^\s*(voc[eê] j[aá] (cansou|acordou|se sentiu|sofreu)|cansad[ao] de|sabia que|descobri o segredo|chega de|quer saber como|\d+ passos simples|j[aá] acordou|adeus)/i;

let modelosGroq: { texto: string; reserva: string } | null = null;
async function modelos(chave: string) {
  if (modelosGroq) return modelosGroq;
  let ids: string[] = [];
  try {
    const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${chave}` } });
    const j = await r.json();
    ids = (j.data || []).filter((m: any) => m.active !== false).map((m: any) => String(m.id));
  } catch { /* nomes padrão */ }
  const texto = ["openai/gpt-oss-120b", "moonshotai/kimi-k2-instruct-0905", "qwen/qwen3-32b", "openai/gpt-oss-20b"].find((p) => ids.includes(p)) || "openai/gpt-oss-120b";
  const reserva = ["qwen/qwen3.8-27b", "qwen/qwen3-32b", "openai/gpt-oss-20b"].find((p) => p !== texto && (!ids.length || ids.includes(p))) || "openai/gpt-oss-20b";
  const m = { texto, reserva };
  if (ids.length) modelosGroq = m;
  return m;
}
async function groq(chave: string, modelo: string, pedido: string) {
  const corpo: Record<string, unknown> = {
    model: modelo, temperature: 0.5, max_tokens: 1400, response_format: { type: "json_object" },
    ...(/gpt-oss/.test(modelo) ? { reasoning_effort: "low" } : /qwen/.test(modelo) ? { reasoning_effort: "none" } : {}),
    messages: [{ role: "user", content: pedido }],
  };
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" }, body: JSON.stringify(corpo),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return String(j.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (r.status === 429 || r.status === 413) {
      const s = Number(String(j?.error?.message || "").match(/try again in ([\d.]+)s/)?.[1] || 0);
      if (tentativa < 2 && s && s <= 20) { await esperar(s * 1000 + 300); continue; }
      throw new Limite("groq");
    }
    // modelo que não aceita alguma opção: tenta de novo sem ela
    if (r.status === 400 && corpo.reasoning_effort) { delete corpo.reasoning_effort; continue; }
    throw new Error("Groq: " + (j?.error?.message || r.status));
  }
  throw new Limite("groq");
}

const COMO: Record<string, string> = {
  Verbal: "FALA de abertura que a Mari diz olhando para a câmera, em primeira pessoa, até uns 3 segundos (no máximo 18 palavras)",
  Textual: "TEXTO NA TELA da abertura, curto (no máximo 10 palavras), para ler em 1 segundo",
  Visual: "CENA de abertura descrita em uma frase (o que aparece e o que acontece nos primeiros 2 segundos), sem fala",
  Microgancho: "frase curta para o MEIO do roteiro que segura quem já está assistindo (ex.: antecipa o resultado ou abre uma curiosidade), no máximo 15 palavras",
};

function montarPedido(c: any, ganchos: any[], auto: boolean) {
  const linha = (rot: string, v: unknown, n = 500) => { const t = txt(v, n); return t ? `- ${rot}: ${t}` : ""; };
  const conteudo = [
    linha("Tema", c.tema, 200), linha("Marca", c.marca, 80), linha("Nicho", c.nicho, 60), linha("Formato", c.formato, 40),
    linha("Tipo de roteiro", c.tipo_roteiro, 40), linha("Tipo de UGC", c.tipo_ugc, 60), linha("Funil", c.funil, 20), linha("Propósito", c.proposito, 300),
    linha("Hook atual", c.hook, 400), linha("Desenvolvimento", c.desenvolvimento, 1400), linha("CTA", c.cta, 200), linha("Observações", c.notas, 400),
    linha("Referência que inspirou", c.referencia, 400),
  ].filter(Boolean).join("\n") || "- (o conteúdo ainda está vazio; use só o tema)";
  const lista = ganchos.map((g, i) => `${i + 1}. [${g.tipo || "Verbal"}]${g.favorito ? " (favorito)" : ""}${g.status ? " (" + txt(g.status, 20) + ")" : ""} ${txt(g.texto, 200)}${g.exemplo ? " | exemplo: " + txt(g.exemplo, 160) : ""}`).join("\n");
  return `Você ajuda a Mari Bonetto (@maribonettougc), criadora de conteúdo UGC brasileira, a abrir os vídeos dela com ganchos que prendem.
${auto ? `Escolha UM gancho da lista abaixo que mais combina com este conteúdo (produto, público, funil, formato). Dê preferência aos favoritos e aos que ainda estão "Para testar" quando combinarem igualmente bem. Depois adapte o gancho escolhido a este conteúdo.` : `Adapte o gancho abaixo a este conteúdo.`}

CONTEÚDO
${conteudo}

GANCHO${auto ? "S DA LISTA DELA" : ""}
${lista}

COMO ADAPTAR
- Mantenha a lógica do gancho (a mecânica que faz prender) e troque o genérico pelo detalhe concreto deste produto e desta situação.
- O formato da adaptação depende do tipo do gancho escolhido: Verbal = ${COMO.Verbal}; Textual = ${COMO.Textual}; Visual = ${COMO.Visual}; Microgancho = ${COMO.Microgancho}.
- Português falado do Brasil, frases curtas, como amiga dando dica. Nunca use travessão. JAMAIS use as expressões "sem drama" e "sem esforço".
- Proibido: falso contraste ("não é X, é Y"), falsa revelação ("aí eu descobri", "foi aí que", "até que conheci"), "você sabia que", "olá pessoal", "hoje vou falar sobre", se apresentar pelo nome, e começar com "cansada de", "chega de", "sabia que", "você já cansou", "quer saber como".
- NUNCA invente número, preço, prazo, resultado, cupom, ingrediente ou claim que não esteja no conteúdo: o que faltar vai entre colchetes, ex.: "[confirme: tempo de uso]".

Responda SÓ com este JSON:
{"numero": ${auto ? "número do gancho escolhido na lista" : 1}, "texto": "o gancho adaptado, pronto para usar (sem aspas em volta e sem rótulo como TEXTO NA TELA)", "porque": "1 ou 2 frases curtas: por que esse gancho combina com este conteúdo"}`;
}

function problemas(t: string) {
  const e: string[] = [];
  if (!t) e.push("veio vazio");
  const m = t.match(FRASE_PROIBIDA); if (m) e.push(`construção proibida "${m[0]}"`);
  if (GANCHO_BATIDO.test(t)) e.push("começa com abertura batida");
  return e;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta({ error: "Use POST." }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: dona } = await supa.rpc("e_a_dona");
    if (dona !== true) return resposta({ error: "Não autorizado" }, 401);
    const chave = Deno.env.get("GROQ_API_KEY") || "";
    if (!chave) return resposta({ error: "Falta a chave do Groq no Supabase (GROQ_API_KEY)." }, 500);

    const c = await req.json().catch(() => ({}));
    const conteudo = c.conteudo && typeof c.conteudo === "object" ? c.conteudo : {};
    const ganchos = (Array.isArray(c.ganchos) ? c.ganchos : []).filter((g: any) => g && g.id != null && txt(g.texto, 10)).slice(0, 90);
    if (!ganchos.length) return resposta({ error: "Nenhum gancho na lista." }, 422);
    const auto = c.auto !== false && ganchos.length > 1;

    const { texto: modelo, reserva } = await modelos(chave);
    const pedido = montarPedido(conteudo, ganchos, auto);
    let bruto = "";
    try { bruto = await groq(chave, modelo, pedido); }
    catch (e) { if (!(e instanceof Limite)) throw e; bruto = await groq(chave, reserva, pedido); }
    let a = lerJson(bruto);
    let texto = txt(a.texto, 400).replace(/^["“”']+|["“”']+$/g, "").trim();
    // uma passada de conserto se veio vazio ou com construção proibida (no modelo reserva, cota separada)
    const erros = problemas(texto);
    if (erros.length) {
      try {
        const b = lerJson(await groq(chave, reserva, pedido + `\n\nATENÇÃO: uma tentativa anterior saiu com problema (${erros.join("; ")}). Corrija.`));
        const t2 = txt(b.texto, 400).replace(/^["“”']+|["“”']+$/g, "").trim();
        if (t2 && problemas(t2).length < erros.length) { a = { ...a, ...b }; texto = t2; }
      } catch { /* fica com o que tem */ }
    }
    if (!texto) return resposta({ error: "A IA não devolveu o gancho. Tente de novo em instantes." }, 502);

    const n = Math.round(Number(a.numero));
    const escolhido = auto && n >= 1 && n <= ganchos.length ? ganchos[n - 1] : ganchos[0];
    return resposta({ id: escolhido.id, texto: semFraseVetada(texto), porque: semFraseVetada(txt(a.porque, 300)) });
  } catch (e) {
    if (e instanceof Limite) return resposta({ error: "O limite grátis da IA encheu neste minuto. Espere 1 minuto e tente de novo." }, 429);
    console.error(e);
    return resposta({ error: "Não consegui escolher o gancho agora. Tente de novo em instantes." }, 502);
  }
});
