// =========================================================
// LER BRIEFING (Edge Function do Supabase), nov/2026, pedido da Mari
// Ela anexa o briefing do cliente (PDF, imagem ou texto) na hora de criar ou
// revisar um roteiro com a Skill UGC. O navegador tira o texto do PDF (pdf.js);
// PDF escaneado e imagem chegam aqui como imagens e o modelo de visão do Groq
// transcreve o texto de cada página. Depois o modelo de texto separa os campos
// que a Skill usa (marca, produto, objetivo, público, formato, duração, falas
// obrigatórias, proibições, menções) sem inventar nada.
// Corpo JSON: { texto?: string, imagens?: dataURL[] (até 6), nome?: string, url?: string }
// Devolve: { texto, campos, paginas, cortado } (com url: também titulo e fonte;
// se o link for um PDF, devolve { pdf: base64, nome } e o navegador lê com o pdf.js)
// Links (dez/2026, pedido da Mari): Google Docs, Apresentações e Planilhas, arquivo
// do Drive, Dropbox, PDF ou imagem direto e páginas comuns (Notion público, site).
// Chave do Groq só no segredo GROQ_API_KEY. Só a dona do painel pode usar.
// =========================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

// e-mail da dona lido do banco (função email_da_dona, só o servidor chama): nenhum e-mail escrito no código
const EMAIL_DONA: string = await (async () => {
  try {
    const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/email_da_dona`, { method: "POST", headers: { apikey: k, Authorization: `Bearer ${k}`, "Content-Type": "application/json" }, body: "{}" });
    const e = await r.json();
    return typeof e === "string" && e.includes("@") ? e : "-";
  } catch { return "-"; }
})();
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
const txt = (x: unknown, n = 800) => semTravessao(x).slice(0, n);
const lista = (x: unknown, n = 15, tam = 300) => (Array.isArray(x) ? x : x ? [x] : []).map((i) => txt(typeof i === "string" ? i : (i?.texto || i?.item || ""), tam)).filter(Boolean).slice(0, n);
const FORMATOS = ["Reels", "TikTok", "Stories", "Carrossel", "Anúncio (ads)", "YouTube Shorts"];

let modelosGroq: { texto: string; visao: string } | null = null;
async function modelos(chave: string) {
  if (modelosGroq) return modelosGroq;
  let ids: string[] = [];
  try {
    const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${chave}` } });
    const j = await r.json();
    ids = (j.data || []).filter((m: any) => m.active !== false).map((m: any) => String(m.id));
  } catch { /* nomes padrão */ }
  const texto = ["openai/gpt-oss-120b", "moonshotai/kimi-k2-instruct-0905", "qwen/qwen3-32b", "openai/gpt-oss-20b"].find((p) => ids.includes(p)) || "openai/gpt-oss-120b";
  const visao = ["qwen/qwen3.8-27b", "meta-llama/llama-4-maverick-17b-128e-instruct", "meta-llama/llama-4-scout-17b-16e-instruct"].find((p) => ids.includes(p)) || ids.find((id) => /qwen3\.[5-9]|vision|llama-4|-vl/i.test(id)) || "qwen/qwen3.8-27b";
  if (ids.length) modelosGroq = { texto, visao };
  return { texto, visao };
}

async function groq(chave: string, corpo: Record<string, unknown>) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" }, body: JSON.stringify(corpo),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return String(j.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (r.status === 429) {
      const s = Number(String(j?.error?.message || "").match(/try again in ([\d.]+)s/)?.[1] || 0);
      if (tentativa < 2 && s && s <= 20) { await esperar(s * 1000 + 300); continue; }
      throw new Limite("groq");
    }
    throw new Error("Groq: " + (j?.error?.message || r.status));
  }
  throw new Limite("groq");
}

// transcreve o texto de uma página (imagem) do briefing
async function lerPagina(chave: string, imagem: string, n: number) {
  const { visao } = await modelos(chave);
  return groq(chave, {
    model: visao, temperature: 0.1, max_tokens: 2200,
    messages: [{ role: "user", content: [
      { type: "text", text: "Esta é a página " + n + " de um briefing de marca para uma creator de UGC. Transcreva TODO o texto que aparece, na ordem de leitura, sem resumir e sem corrigir (copie frases, @, #, links, cupons e números exatamente). Tabelas viram linhas \"coluna: valor\". Se houver foto de produto ou exemplo visual, descreva em uma linha entre colchetes. Não acrescente nada que não está na imagem." },
      { type: "image_url", image_url: { url: imagem } },
    ] }],
  });
}

// conserta o texto tirado do PDF: ligadura "tt" que vira # ou !, números separados, links quebrados, linha repetida
function limparTextoBriefing(texto: unknown): string {
  let t = String(texto||"").replace(/\r/g, "").replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ");
  // ligadura tt de fontes como as do Canva: compri#a, le ! erings, h # ps
  t = t.replace(/([A-Za-zÀ-ÿ])[#!]([a-zà-ÿ])/g, "$1tt$2").replace(/([A-Za-zÀ-ÿ]) [#!] ([a-zà-ÿ])/g, "$1tt$2");
  // números e sinais com espaço no meio: 12 . 12, 09 / 12, 21 x, # 1 . 1, ( 1 )
  for(let k=0;k<3;k++) t = t.replace(/(\d) ([.,:\/]) (?=\d)/g, "$1$2").replace(/(\d) ([.,\/])(?=\d)/g, "$1$2");
  t = t.replace(/(\d) x\b/g, "$1x").replace(/# (\d)/g, "#$1").replace(/\( (\d+) \)/g, "($1)").replace(/(\d) \.(\s|$)/g, "$1.$2");
  const URLISH = /^[\w\-.~\/?#=&%:+@]+$/, NO_FIM = /https?:\/\/[^ \n]*(?: [\w\-.~\/?#=&%:+@]+)*$/;
  // link que continua na linha de baixo
  const linhas = t.split("\n"), juntas: string[] = [];
  for(let i=0;i<linhas.length;i++){
    let l = linhas[i];
    while(i+1 < linhas.length && NO_FIM.test(l)){
      const prox = linhas[i+1].trim(), m = prox.match(/^[\w\-.~\/?#=&%:+@]+/);
      if(!m) break;
      const fimEspecial = /[-\/?=&_.]$/.test(l), urlish = /[\/?=&_#%]/.test(m[0]) || /\d/.test(m[0]);
      if(!(fimEspecial || urlish)) break;
      if(/^[A-ZÀ-Ú]?[a-zà-ú]{3,}$/.test(m[0]) && !/-$/.test(l)) break;
      l = (/-$/.test(l) ? l.slice(0, -1) : l + " ") + prox;
      i++;
    }
    juntas.push(l);
  }
  // dentro de link não existe espaço
  const so = (x?: string) => /^\d+$/.test(x || "");
  t = juntas.join("\n").replace(/https?:\/\/[^\n]*/g, (m: string) => {
    const p = m.split(" "); let url = p.shift() || "", i = 0;
    while(i < p.length && URLISH.test(p[i]) && (/[\/?=&_#%.\-]/.test(p[i]) || /\d/.test(p[i]) || p[i].length <= 3 || so(p[i-1]) || (i === 0 && /\d$/.test(url)) || so(p[i+1]))) url += p[i++];
    return [url, ...p.slice(i)].join(" ");
  });
  // mesma frase repetida na virada de página: fica só a completa
  const sem: string[] = [];
  t.split("\n").forEach((l) => {
    const a = l.trim(); let k = sem.length - 1; while(k >= 0 && !sem[k].trim()) k--;
    if(k >= 0 && sem[k].trim().length > 20 && a.startsWith(sem[k].trim())) sem.length = k;
    sem.push(l);
  });
  return sem.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ----- briefing por link -----
class ErroLink extends Error {}
const decodificar = (t: string) => t.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
function textoDoHtml(html: string) {
  const titulo = decodificar((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim());
  const desc = decodificar(html.match(/<meta[^>]+(?:property|name)=["'](?:og:)?description["'][^>]*content=["']([^"']*)/i)?.[1] || "");
  let corpo = (html.match(/<body[\s\S]*<\/body>/i)?.[0] || html)
    .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ").replace(/<td[^>]*>/gi, " | ").replace(/<[^>]+>/g, " ");
  corpo = decodificar(corpo).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  return { titulo, texto: corpo.length > desc.length ? corpo : [desc, corpo].filter(Boolean).join("\n") };
}
function b64(bytes: Uint8Array) {
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
// troca o link de visualização pelo link que entrega o conteúdo
function linkDeLeitura(bruto: string) {
  let u: URL;
  try { u = new URL(bruto.trim()); } catch { throw new ErroLink("Esse link não parece válido. Copie o endereço inteiro (começa com https://)."); }
  if (!/^https?:$/.test(u.protocol)) throw new ErroLink("Só consigo abrir links que começam com https://.");
  const h = u.hostname.toLowerCase();
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)|\.local$|\.internal$/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) throw new ErroLink("Esse endereço não é público.");
  const id = u.pathname.match(/\/d\/([\w-]{10,})/)?.[1] || u.searchParams.get("id") || "";
  if (h === "docs.google.com") {
    if (/^\/document\//.test(u.pathname) && id) return { url: `https://docs.google.com/document/d/${id}/export?format=txt`, fonte: "Google Docs", google: true };
    if (/^\/presentation\//.test(u.pathname) && id) return { url: `https://docs.google.com/presentation/d/${id}/export/txt`, fonte: "Google Apresentações", google: true };
    if (/^\/spreadsheets\//.test(u.pathname) && id) { const gid = (u.hash.match(/gid=(\d+)/) || u.search.match(/gid=(\d+)/))?.[1]; return { url: `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? "&gid=" + gid : ""}`, fonte: "Google Planilhas", google: true }; }
    if (/^\/forms\//.test(u.pathname)) throw new ErroLink("Esse é um link de formulário do Google. Mande o link do documento do briefing.");
  }
  if (h === "drive.google.com") {
    if (/\/folders\//.test(u.pathname)) throw new ErroLink("Esse link é de uma pasta do Drive. Abra a pasta e copie o link do arquivo do briefing.");
    if (id) return { url: `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, fonte: "Google Drive", google: true };
  }
  if (/(^|\.)dropbox\.com$/.test(h)) { u.searchParams.set("dl", "1"); return { url: u.toString(), fonte: "Dropbox", google: false }; }
  if (/(^|\.)wetransfer\.com$|we\.tl$/.test(h)) throw new ErroLink("Link do WeTransfer não abre direto. Baixe o arquivo e anexe aqui.");
  return { url: u.toString(), fonte: h.replace(/^www\./, ""), google: false };
}
async function lerLink(bruto: string) {
  const alvo = linkDeLeitura(bruto);
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 25000);
  let r: Response;
  try { r = await fetch(alvo.url, { redirect: "follow", signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept-Language": "pt-BR,pt;q=0.9" } }); }
  catch { throw new ErroLink("O link não respondeu. Confira se ele abre no navegador."); }
  finally { clearTimeout(t); }
  const final = r.url || alvo.url, tipo = (r.headers.get("content-type") || "").toLowerCase();
  const privado = /accounts\.google\.com|ServiceLogin|\/signin|\/login/i.test(final) || r.status === 401 || r.status === 403;
  if (privado) throw new ErroLink(alvo.google ? "Esse arquivo do Google é privado. No Google, toque em Compartilhar e mude para \"Qualquer pessoa com o link\", depois tente de novo." : "Esse link pede login, então não consigo abrir. Baixe o briefing em PDF (ou tire print) e anexe aqui.");
  if (r.status === 404) throw new ErroLink("Esse link não existe mais (erro 404). Confira com a marca.");
  if (!r.ok) throw new ErroLink(`O site respondeu com erro ${r.status}. Baixe o briefing e anexe o arquivo.`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > 15_000_000) throw new ErroLink("O arquivo desse link é grande demais (mais de 15 MB). Baixe e anexe aqui.");
  const dec = (x: string) => { try { return decodeURIComponent(x); } catch { return x; } };
  const nomeCab = dec((r.headers.get("content-disposition") || "").match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1] || "");
  const nomeUrl = dec(new URL(final).pathname.split("/").pop() || "");
  const nome = nomeCab || (/\.\w{2,4}$/.test(nomeUrl) ? nomeUrl : "") || alvo.fonte;
  const comeco = new TextDecoder().decode(bytes.subarray(0, 5));
  if (/pdf/.test(tipo) || comeco === "%PDF-") return { pdf: b64(bytes), nome: /\.pdf$/i.test(nome) ? nome : nome + ".pdf", fonte: alvo.fonte };
  if (/^image\/(png|jpe?g|webp)/.test(tipo)) {
    if (bytes.length > 3_800_000) throw new ErroLink("A imagem desse link é grande demais. Baixe e anexe aqui (o painel reduz sozinho).");
    return { imagem: `data:${tipo.split(";")[0]};base64,${b64(bytes)}`, nome, fonte: alvo.fonte };
  }
  if (/officedocument|msword|opendocument/.test(tipo) || /\.(docx?|pptx?|xlsx?|odt)$/i.test(nome)) throw new ErroLink(`"${nome}" é um arquivo do Word/PowerPoint/Excel. Abra no Google Drive como Google Docs e mande esse link, ou salve em PDF e anexe.`);
  const texto = new TextDecoder().decode(bytes);
  if (/html/.test(tipo) || /^\s*<(!doctype|html)/i.test(texto)) {
    const h = textoDoHtml(texto);
    if (alvo.google && /drive\.usercontent|accounts\.google/.test(final + texto.slice(0, 3000)) && h.texto.length < 400) throw new ErroLink("O Google não liberou esse arquivo. Confira se está como \"Qualquer pessoa com o link\".");
    if (h.texto.replace(/\s/g, "").length < 200) throw new ErroLink("Essa página monta o conteúdo só no navegador (Canva, Notion privado, Figma...) e eu não consigo ler por fora. Baixe o briefing em PDF ou tire print e anexe aqui.");
    return { texto: h.texto, titulo: h.titulo, nome: h.titulo || nome, fonte: alvo.fonte };
  }
  const primeira = texto.split("\n").map((l) => l.trim()).find(Boolean) || "";
  return { texto, titulo: alvo.google ? primeira.slice(0, 120) : "", nome: alvo.google ? (primeira.slice(0, 80) || alvo.fonte) : nome, fonte: alvo.fonte };
}

const lerJson = (t: string) => { try { return JSON.parse(t); } catch { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : {}; } catch { return {}; } } };

async function separarCampos(chave: string, texto: string) {
  const { texto: modelo } = await modelos(chave);
  const pedido = `Abaixo está o briefing de uma marca para um vídeo UGC da creator Mari. Separe as informações em JSON. Regras: copie do briefing, nunca invente; o que não estiver escrito fica "" ou []. Falas obrigatórias são frases que a marca exige que sejam ditas (copie literal). Proibições incluem palavras, promessas, comparações com concorrentes, temas e cuidados de compliance. Menções são @, #, links, cupons e códigos; copie cada link inteiro, numa linha só, sem espaços. Prazos incluem "enviar até", "entregar até", "postar em", data de gravação e validade da campanha. Não deixe de fora nada que o briefing pede.

JSON:
{"marca":"","produto":"nome do produto e versão","objetivo":"o que a marca quer com o vídeo","publico":"","formato":"um destes se o briefing disser: ${FORMATOS.join(", ")}","duracao":0,"mensagens_chave":["mensagens ou benefícios que precisam aparecer"],"obrigatorias":["falas literais exigidas"],"proibicoes":["o que não pode"],"mencoes":["@, #, links, cupom"],"entregaveis":"cada entregável separado por ; (quantidade, formato, rede, duração, legenda, versões, especificações técnicas)","prazos":"cada prazo separado por ; com a data como está no briefing (ex.: Enviar até 09/12; Postar em ...; Texto legal: válido até ...)","tom":"tom de voz pedido","cenas":["cenas, enquadramentos ou demonstrações pedidas"],"resumo":"o briefing em tópicos curtos, só o que importa para escrever o roteiro"}

"duracao" em segundos (número; 0 se não disser). Responda só o JSON.

BRIEFING:
${texto}`;
  const bruto = await groq(chave, { model: modelo, temperature: 0.1, max_tokens: 2400, reasoning_effort: /gpt-oss/.test(modelo) ? "low" : undefined, response_format: { type: "json_object" }, messages: [{ role: "user", content: pedido }] });
  const j = lerJson(bruto);
  const formato = FORMATOS.find((f) => f.toLowerCase() === String(j.formato || "").toLowerCase()) || "";
  const dur = Math.round(Number(j.duracao) || 0);
  return {
    marca: txt(j.marca, 120), produto: txt(j.produto, 300), objetivo: txt(j.objetivo, 400), publico: txt(j.publico, 300), formato,
    duracao: dur >= 5 && dur <= 600 ? dur : 0,
    mensagens_chave: lista(j.mensagens_chave), obrigatorias: lista(j.obrigatorias, 10), proibicoes: lista(j.proibicoes, 20),
    mencoes: lista(j.mencoes, 15, 200), entregaveis: txt(j.entregaveis, 900), prazos: txt(j.prazos, 700), tom: txt(j.tom, 300),
    cenas: lista(j.cenas, 10), resumo: txt(j.resumo, 2500),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resposta({ error: "Use POST." }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await supa.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
    if (!user || user.email !== EMAIL_DONA) return resposta({ error: "Não autorizado" }, 401);
    const chave = Deno.env.get("GROQ_API_KEY") || "";
    if (!chave) return resposta({ error: "Falta a chave do Groq no Supabase (GROQ_API_KEY)." }, 500);

    const c = await req.json().catch(() => ({}));
    let doLink: any = null;
    if (c.url) {
      doLink = await lerLink(String(c.url));
      if (doLink.pdf) return resposta({ pdf: doLink.pdf, nome: doLink.nome, fonte: doLink.fonte });
      if (doLink.imagem) c.imagens = [doLink.imagem];
      if (doLink.texto) c.texto = doLink.texto;
    }
    const imagens = (Array.isArray(c.imagens) ? c.imagens : []).map(String).filter((i: string) => /^data:image\/(png|jpe?g|webp);base64,/.test(i) && i.length < 5_300_000).slice(0, 6);
    let texto = limparTextoBriefing(c.texto || "");
    const paginas: string[] = [];
    for (let i = 0; i < imagens.length; i++) paginas.push(await lerPagina(chave, imagens[i], i + 1));
    if (paginas.length) texto = [texto, ...paginas.map((p, i) => (paginas.length > 1 ? `[página ${i + 1}]\n` : "") + p)].filter(Boolean).join("\n\n");
    if (texto.replace(/\s/g, "").length < 20) return resposta({ error: "Não achei texto nesse briefing. Confira se o arquivo abre direitinho ou cole o texto." }, 422);
    // limite grátis do Groq: 8000 tokens por minuto, então o modelo lê no máximo uns 15 mil caracteres
    const cortado = texto.length > 15000;
    const campos = await separarCampos(chave, texto.slice(0, 15000));
    return resposta({ texto: semTravessao(texto).slice(0, 30000), campos, paginas: paginas.length, cortado, ...(doLink ? { titulo: doLink.titulo || "", nome: doLink.nome, fonte: doLink.fonte } : {}) });
  } catch (e) {
    if (e instanceof ErroLink) return resposta({ error: e.message, link: true }, 422);
    if (e instanceof Limite) return resposta({ error: "O limite grátis da IA (Groq) encheu neste minuto. Espere 1 minuto e tente de novo.", limite: true }, 429);
    console.error(e);
    return resposta({ error: "Não consegui ler o briefing agora. Tente de novo em instantes." }, 502);
  }
});
