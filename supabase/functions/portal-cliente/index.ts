// =========================================================
// PORTAL DO CLIENTE (Edge Function do Supabase, verify_jwt false; faz a própria checagem)
// A marca abre o link marianabonetto.com.br/cliente/?m=<código> e digita só a senha que a Mari criou no painel
// (tabela portal_marcas, senha em PBKDF2) e vê SÓ a pasta dela: os jobs ligados a ela
// (aprovacao_links.portal_marca_id), com o roteiro enviado, as versões e o histórico.
// Nunca devolve valores, briefing, observações nem nada de outra marca.
// Ações da marca: marca {m}, entrar {login: código do link, senha}, sair {s}, pasta {s}, responder {s, job, envio, tipo, nome, texto, gancho}
// Vídeo: a marca vê a cópia com marca d'água; o original em alta (Drive) só aparece depois que ela aprova.
// Cada projeto leva a etapa do job (aprovacao_links.etapa, gravada pelo painel: Roteirização, Gravação, Edição...).
// Ação da Mari (com o login dela no painel): previa {marca_id} = a pasta como a marca vê, sem registrar nada.
// v9 (23/11/2026): vários vídeos por projeto. Cada vídeo é uma ENTREGA (título, ex. "Vertical sem Black Friday") com
// versões próprias; "atual" = o envio mais novo da mesma entrega. Pedir refação saiu: é tudo "ajustes".
// v10 (28/11/2026): vídeo com video.previa (prévia no Drive) vai como drive/driveId; sem path, não assina link do bucket.
// v11 (04/12/2026, pedido da Mari): o roteiro volta para dentro da página (cada roteiro num quadro, ganchos para escolher,
// comentar qualquer trecho, aprovar cada roteiro com nome, gancho, dia e hora). aprovacao_links.extra (gravado pelo painel)
// traz logo, publi, legenda, observação do briefing, referências, dias ocupados e pacotes extras. Pacote: a marca compra,
// recebe o Pix (BR Code com a chave de configuracoes "pix") e o link do pacote só aparece depois que a Mari confirma o pagamento.
// Ações novas: comentar, aprovar_parte, data, comprar, paguei.
// v12 (04/12/2026, pedido da Mari, igual ao da Lara): avisos com emoji (👀 abriu, 💬 comentou, ✏️ sugeriu mudança, ✅ aprovou),
// "vi" registra cada abertura (no máximo uma a cada 30 min; aviso só na primeira), sugestão de mudança (tipo "sugestao"),
// respostas em conversa (aprovacao_eventos.resposta_a): a marca responde pela página e a Mari pela prévia (mari_responde).
// v15 (07/12/2026, pedido da Mari): extra.capas (opções de foto de capa) e ação "capa" (a marca escolhe uma; grava
// extra.capaEscolhida/capaPor/capaEm e avisa a Mari).
// v16 (07/12/2026, pedido da Mari): ação "video" {job, envio} devolve o arquivo da prévia do Drive (o player do Drive travava);
// a página toca num <video> normal. "data" aceita hora (18h a 22h) e grava extra.horaPostagem.
// v17 (15/12/2026, pedido da Mari: "tire a senha, deixe só um link seguro para cada cliente"): o código do link
// (portal_marcas.login) agora termina com 32 letras/números aleatórios. Link assim abre a pasta direto (ação "link"),
// sem senha. O código antigo e curto fica em login_antigo e continua pedindo a senha (links que já foram mandados).
// v18 (15/12/2026): vídeo por GET com Range (toca enquanto carrega no celular).
// v19 (15/12/2026, pedido da Mari: "tem que abrir rápido"): "link" já devolve a pasta junto (um pedido em vez de dois),
// links do bucket assinados de uma vez e foto de capa do vídeo (video.capa) para a lista não baixar o vídeo inteiro.
// v20 (15/12/2026, pedido da Mari: "não sobrecarregar meu Supabase", sem gastar): conta o vídeo que sai do bucket (tabela
// uso_videos, RPC contar_video, ação "tocou"). Em 2 GB no mês (RPC freio_videos) o vídeo passa a vir do Drive (video.reserva)
// até virar o mês, e o vídeo do Drive deixa de passar por esta função. Ação "faxina" (cron, cabeçalho x-cron): vídeo aprovado
// há mais de 1 hora perde a cópia leve do bucket, mas SÓ depois de o arquivo final responder no Drive com o tamanho certo.
// =========================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, range",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const txt = (v: unknown, max: number) => String(v ?? "").replace(/\u0000/g, "").trim().slice(0, max);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function novoToken() { const b = new Uint8Array(32); crypto.getRandomValues(b); return b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }

// senha guardada como "pbkdf2$<voltas>$<sal base64>$<hash base64>" (o painel calcula igual no navegador)
async function confereSenha(senha: string, guardado: string) {
  const p = String(guardado || "").split("$");
  if (p.length !== 4 || p[0] !== "pbkdf2") return false;
  const voltas = Number(p[1]);
  if (!(voltas >= 50000 && voltas <= 1000000)) return false;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: deB64(p[2]), iterations: voltas }, chave, 256));
  const esperado = deB64(p[3]);
  if (esperado.length !== bits.length) return false;
  let dif = 0; for (let i = 0; i < bits.length; i++) dif |= bits[i] ^ esperado[i];
  return dif === 0;
}

const SAIU = "Sua sessão terminou. Abra de novo o link que a Mari enviou.";
const ERRO_LOGIN = "Senha não confere. Confira e tente de novo.";
const FRASE: Record<string, string> = { aprovado: "aprovou", ajustes: "pediu ajustes", refacao: "pediu refação" };
const DOC_APROVACAO_URL = "https://script.google.com/macros/s/AKfycbwS94UkHT7R-rMzBgx60sRec76oH4VoRj3OTLvrctkAvBv-hZjEBvuBldLppftg26t4CA/exec";
const DIAS_SESSAO = 30, MAX_FALHAS = 5, MIN_BLOQUEIO = 15;
// link seguro: o último pedaço do código tem 32 ou mais letras/números aleatórios (impossível de adivinhar)
const linkSeguro = (login: string) => /-[a-z0-9]{32,}$/.test(login);
async function acessoPeloCodigo(adm: Adm, login: string, campos: string) {
  if (!login) return null;
  const { data: a } = await adm.from("portal_marcas").select(campos).eq("login", login).maybeSingle();
  if (a) return a;
  const { data: b } = await adm.from("portal_marcas").select(campos).eq("login_antigo", login).maybeSingle();
  return b || null;
}

// deno-lint-ignore no-explicit-any
type Adm = any;

// ---------- Pix (BR Code estático com valor) ----------
const asc = (t: unknown, n: number) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 .\-@+]/g, "").trim().slice(0, n);
const emv = (id: string, v: string) => id + String(v.length).padStart(2, "0") + v;
function crc16(s: string) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
function pixPayload(chave: string, nome: string, cidade: string, valor: number, txid: string) {
  const p = emv("00", "01") + emv("26", emv("00", "br.gov.bcb.pix") + emv("01", chave.trim())) + emv("52", "0000") + emv("53", "986") +
    emv("54", valor.toFixed(2)) + emv("58", "BR") + emv("59", asc(nome, 25) || "Mari Bonetto") + emv("60", asc(cidade, 15) || "BRASIL") +
    emv("62", emv("05", (txid.replace(/[^A-Za-z0-9]/g, "") || "***").slice(0, 25))) + "6304";
  return p + crc16(p);
}
async function lerConfig(adm: Adm, chave: string) {
  const { data } = await adm.from("configuracoes").select("valor").eq("chave", chave).maybeSingle();
  try { return data && data.valor ? (typeof data.valor === "string" ? JSON.parse(data.valor) : data.valor) : null; } catch (_) { return null; }
}
const totalRoteiros = (t: string) => Math.max(1, (String(t || "").match(/^roteiro\s*\d+/gim) || []).length);
const PLACEHOLDER = /^Roteiro no Google Doc/i;
// o que vai para a marca do extra: pacote sem o link (só depois de pago)
function extraParaMarca(x: Adm, compras: Adm[]) {
  const e = x || {};
  return {
    logo: /^data:image\//.test(String(e.logo || "")) ? String(e.logo).slice(0, 120000) : txt(e.logo, 600),
    logos: (e.logos || []).slice(0, 4).map((l: unknown) => /^data:image\//.test(String(l || "")) ? String(l).slice(0, 120000) : txt(l, 600)),
    paleta: e.paleta && Array.isArray(e.paleta.cores) ? { principal: txt(e.paleta.principal, 9), titulo: txt(e.paleta.titulo, 9), destaque: txt(e.paleta.destaque, 9), fundo: txt(e.paleta.fundo, 9), cores: e.paleta.cores.slice(0, 8).map((c: Adm) => ({ hex: txt(c && c.hex, 9), nome: txt(c && c.nome, 40) })) } : null,
    publi: !!e.publi, legenda: txt(e.legenda, 4000), obs: txt(e.obs, 2000),
    refs: { links: (e.refs?.links || []).slice(0, 20).map((l: unknown) => txt(l, 600)), pode: (e.refs?.pode || []).slice(0, 30).map((l: unknown) => txt(l, 300)), naoPode: (e.refs?.naoPode || []).slice(0, 30).map((l: unknown) => txt(l, 300)) },
    ocupados: (e.ocupados || []).slice(0, 200), dataPostagem: txt(e.dataPostagem, 10), horaPostagem: txt(e.horaPostagem, 5),
    pacotes: (e.pacotes || []).slice(0, 12).map((p: Adm) => {
      const c = compras.filter((y: Adm) => y.pacote_id === p.id && y.situacao !== "cancelado").slice(-1)[0];
      return { id: p.id, nome: txt(p.nome, 120), descricao: txt(p.descricao, 600), valor: Number(p.valor) || 0,
        compra: c ? { id: c.id, situacao: c.situacao, pagador: c.pagador || "", em: c.criado_em } : null,
        link: c && c.situacao === "pago" ? txt(p.link, 600) : "" };
    }),
    // fotos de capa (dez/2026): opções que a Mari mandou; a marca escolhe uma (ação "capa")
    capas: (e.capas || []).slice(0, 6).map((o: Adm) => ({ id: txt(o && o.id, 40), nome: txt(o && o.nome, 40),
      url: /^data:image\//.test(String(o && o.url || "")) ? String(o.url).slice(0, 400000) : txt(o && o.url, 600), baixar: txt(o && o.baixar, 600) })).filter((o: Adm) => o.id && o.url),
    capaEscolhida: txt(e.capaEscolhida, 40), capaPor: txt(e.capaPor, 80),
  };
}

// vídeo em alta (nov/2026): fica no Drive da Mari; quando a marca aprova, o Apps Script dela (configuracoes
// "google_ponte" = {url, segredo}) libera o arquivo para quem tem o link, e o link aparece na pasta da marca.
async function liberarNoDrive(adm: Adm, arquivo: string) {
  const { data } = await adm.from("configuracoes").select("valor").eq("chave", "google_ponte").maybeSingle();
  let c: Adm = null; try { c = data && data.valor ? (typeof data.valor === "string" ? JSON.parse(data.valor) : data.valor) : null; } catch (_) { c = null; }
  if (!c || !c.url || !c.segredo) return null;
  const r = await fetch(c.url, { method: "POST", body: JSON.stringify({ segredo: c.segredo, acao: "liberar", arquivo }), redirect: "follow" });
  const j = await r.json().catch(() => null);
  return j && j.ok ? { url: j.url, baixar: j.baixar } : null;
}
// arquivo da prévia (cópia com marca d'água, pequena) direto do Drive; o arquivo é "qualquer pessoa com o link"
const HORAS = ["18:00", "19:00", "20:00", "21:00", "22:00"];
async function arquivoDoDrive(id: string, range = "") {
  if (!/^[\w-]{20,}$/.test(id)) return resposta({ error: "Vídeo não encontrado." }, 404);
  for (const u of ["https://drive.usercontent.google.com/download?id=" + id + "&export=download&confirm=t", "https://drive.google.com/uc?export=download&confirm=t&id=" + id]) {
    try {
      const r = await fetch(u, { redirect: "follow", headers: range ? { Range: range } : {} });
      const tipo = r.headers.get("content-type") || "";
      if (!(r.ok || r.status === 206) || /text\/html/.test(tipo)) { await r.body?.cancel(); continue; }
      const h: Record<string, string> = { ...CORS, "Content-Type": /video/.test(tipo) ? tipo : "video/mp4", "Cache-Control": "private, max-age=3600", "Accept-Ranges": "bytes",
        "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges" };
      for (const k of ["content-length", "content-range"]) { const v = r.headers.get(k); if (v) h[k === "content-length" ? "Content-Length" : "Content-Range"] = v; }
      return new Response(r.body, { status: r.status === 206 ? 206 : 200, headers: h });
    } catch (_) { /* tenta o outro */ }
  }
  return resposta({ error: "O Drive não entregou o vídeo agora." }, 502);
}
// ---------- freio e faxina dos vídeos (v20) ----------
async function freioLigado(adm: Adm) { const { data } = await adm.rpc("freio_videos"); return data === true; }
const reservaDe = (v: Adm) => { const x = v && ((v.previa && v.previa.id && v.previa) || (v.reserva && v.reserva.id && v.reserva)); return x ? String(x.id) : ""; };
const altaLiberada = (e: Adm) => !!(e.situacao === "aprovado" && e.video && e.video.alta && e.video.alta.id && e.video.alta.liberado && e.video.alta.url);
// o arquivo final está mesmo no Drive? Pede só o primeiro pedaço e confere tipo e tamanho total com o que foi enviado
async function finalNoDrive(id: string, tamanho: number) {
  if (!/^[\w-]{20,}$/.test(id) || !(tamanho > 0)) return false;
  try {
    const r = await fetch("https://drive.usercontent.google.com/download?id=" + id + "&export=download&confirm=t", { redirect: "follow", headers: { Range: "bytes=0-1023" } });
    const total = Number((r.headers.get("content-range") || "").split("/")[1] || 0), tipo = r.headers.get("content-type") || "";
    await r.body?.cancel();
    return r.status === 206 && !/text\/html/.test(tipo) && total === tamanho;
  } catch (_) { return false; }
}
async function faxinaDosAprovados(adm: Adm, soVer: boolean) {
  const { data } = await adm.from("aprovacao_envios").select("id, situacao, respondido_em, video").eq("tipo", "video").eq("situacao", "aprovado")
    .lt("respondido_em", new Date(Date.now() - 3600000).toISOString()).not("video->>path", "is", null).limit(20);
  const feito: Adm[] = [];
  for (const e of data || []) {
    const path = String(e.video.path || "");
    if (!/^aprovacoes\//.test(path)) continue;
    if (!altaLiberada(e) || !(await finalNoDrive(String(e.video.alta.id), Number(e.video.alta.tamanho)))) { feito.push({ id: e.id, apagado: false, motivo: "final não confirmado no Drive" }); continue; }
    if (soVer) { feito.push({ id: e.id, apagado: false, motivo: "pronto para limpar" }); continue; }
    const { error } = await adm.storage.from("videos").remove([path]);
    if (error) { feito.push({ id: e.id, apagado: false, motivo: "erro ao apagar" }); continue; }
    const { path: _p, ...resto } = e.video;
    await adm.from("aprovacao_envios").update({ video: { ...resto, copia_limpa_em: new Date().toISOString() } }).eq("id", e.id);
    feito.push({ id: e.id, apagado: true });
  }
  return feito;
}
// v18 (15/12/2026, pedido da Mari: vídeo lento no celular): GET ?acao=video&job&envio&s (ou &marca_id&t na prévia)
// para o <video> tocar enquanto carrega, com Range (o iPhone pede o vídeo em pedaços).
async function videoPorGet(req: Request) {
  const q = new URL(req.url).searchParams, adm = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const job = txt(q.get("job"), 80), envio = Number(q.get("envio")), range = req.headers.get("range") || "";
  if (q.get("acao") !== "video" || !job || !envio) return resposta({ error: "Pedido inválido." }, 400);
  let marcaId = "";
  if (q.get("marca_id")) {
    const eu = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + txt(q.get("t"), 4000) } } });
    const { data: dona } = await eu.rpc("e_a_dona");
    if (dona !== true) return resposta({ error: "Só a Mari vê a prévia." }, 403);
    marcaId = txt(q.get("marca_id"), 60);
  } else {
    const s = txt(q.get("s"), 200);
    if (!/^[A-Za-z0-9_-]{30,}$/.test(s)) return resposta({ error: SAIU }, 401);
    const { data: sessao } = await adm.from("portal_sessoes").select("marca_id, expira_em").eq("token_hash", await sha256(s)).maybeSingle();
    if (!sessao || new Date(sessao.expira_em).getTime() < Date.now()) return resposta({ error: SAIU }, 401);
    marcaId = sessao.marca_id;
  }
  return pelaFuncao(adm, await previaDoEnvio(adm, job, envio, marcaId), range);
}
// vídeo do Drive passando por aqui também gasta o tráfego do Supabase: conta, e com o freio ligado não passa
async function pelaFuncao(adm: Adm, id: string, range = "") {
  if (await freioLigado(adm)) return resposta({ error: "Abra pelo player do Drive." }, 409);
  const r = await arquivoDoDrive(id, range), n = Number(r.headers.get("Content-Length") || 0);
  if (r.ok && n > 0) await adm.rpc("contar_video", { p_path: "", p_bytes: n }).then(() => null, () => null);
  return r;
}
async function previaDoEnvio(adm: Adm, jobId: string, envioId: number, marcaId: string) {
  const { data: link } = await adm.from("aprovacao_links").select("job_id").eq("job_id", jobId).eq("portal_marca_id", marcaId).eq("ativo", true).maybeSingle();
  if (!link) return "";
  const { data: env } = await adm.from("aprovacao_envios").select("video").eq("id", envioId).eq("job_id", jobId).eq("tipo", "video").maybeSingle();
  return env ? reservaDe(env.video) : "";
}
// o vídeo do bucket começou a tocar: soma o tamanho dele no mês
async function contarToque(adm: Adm, jobId: string, envioId: number, marcaId: string) {
  const { data: link } = await adm.from("aprovacao_links").select("job_id").eq("job_id", jobId).eq("portal_marca_id", marcaId).eq("ativo", true).maybeSingle();
  if (!link) return resposta({ ok: true });
  const { data: env } = await adm.from("aprovacao_envios").select("video").eq("id", envioId).eq("job_id", jobId).eq("tipo", "video").maybeSingle();
  if (env && env.video && env.video.path) await adm.rpc("contar_video", { p_path: String(env.video.path) });
  return resposta({ ok: true });
}
// o que a marca vê do vídeo: o player sempre; o arquivo em alta só depois de aprovar
function videoParaMarca(e: Adm, assinado: string, capa = "") {
  if (e.tipo !== "video") return { video: "" };
  const v = e.video || {}, a = v.alta || null, dr = v.previa && v.previa.id ? String(v.previa.id) : altaLiberada(e) ? "" : reservaDe(v);
  return {
    video: assinado || "", capa,
    // prévia com marca d'água no Drive (28/11/2026): a marca assiste pelo player do Drive, sem tráfego do Supabase
    drive: dr ? "https://drive.google.com/file/d/" + encodeURIComponent(dr) + "/preview" : "",
    driveId: dr,
    marcaDagua: !!v.marcaDagua,
    temAlta: !!a,
    alta: e.situacao === "aprovado" && a && a.liberado && a.url ? { url: a.url, baixar: a.baixar || "", nome: a.nome || "" } : null,
  };
}

// entrega = tipo + título normalizado (roteiro tem uma entrega só)
const normT = (t: unknown) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const chaveEntrega = (e: Adm) => e.tipo === "roteiro" ? "roteiro" : "video:" + normT(e.titulo);

async function montarPasta(adm: Adm, marcaId: string, registrar: boolean) {
  const { data: links } = await adm.from("aprovacao_links").select("job_id, marca, produto, resumo, doc_aba, doc_tab, etapa, etapa_em, criado_em, extra")
    .eq("portal_marca_id", marcaId).eq("ativo", true).order("criado_em", { ascending: false });
  const ls = links || [];
  if (!ls.length) return [];
  const ids = ls.map((l: Adm) => l.job_id);
  const [{ data: envios }, { data: eventos }, { data: compras }, freio] = await Promise.all([
    adm.from("aprovacao_envios").select("id, job_id, tipo, versao, titulo, conteudo, video, situacao, enviado_em, respondido_em").in("job_id", ids).order("enviado_em", { ascending: true }),
    adm.from("aprovacao_eventos").select("id, envio_id, job_id, tipo, autor, texto, gancho, parte, resposta_a, criado_em").in("job_id", ids).order("criado_em", { ascending: true }),
    adm.from("portal_compras").select("id, job_id, pacote_id, situacao, pagador, criado_em").eq("portal_marca_id", marcaId).order("criado_em", { ascending: true }),
    freioLigado(adm),
  ]);
  const todos = envios || [], evs = eventos || [];
  // freio ligado: o vídeo sai do Drive (a foto de capa continua daqui, é minúscula). Sem reserva no Drive, segue daqui.
  const doBucket = (e: Adm) => e.video && e.video.path && !(freio && (reservaDe(e.video) || altaLiberada(e))) ? String(e.video.path) : "";
  // vídeos para aprovar: link assinado de 24 horas (o aparelho reaproveita o mesmo link e não baixa de novo) do bucket privado "videos" (a marca nunca vê o caminho)
  const assinados: Record<string, string> = {};
  const caminhos = [...new Set(todos.filter((e: Adm) => e.tipo === "video" && e.video).flatMap((e: Adm) => [doBucket(e), e.video.capa]).filter(Boolean).map(String))];
  if (caminhos.length) {
    const { data } = await adm.storage.from("videos").createSignedUrls(caminhos, 24 * 3600);
    for (const x of data || []) if (x && x.signedUrl && !x.error && x.path) assinados[x.path] = x.signedUrl;
  }
  const jobs = [];
  for (const l of ls) {
    const lista = todos.filter((e: Adm) => e.job_id === l.job_id);
    const ultDaEntrega = (e: Adm) => lista.filter((x: Adm) => chaveEntrega(x) === chaveEntrega(e)).slice(-1)[0];
    // roteiro sempre pela página de aprovação do Doc (nome da aba ou o código t.xxxx que o painel guarda); o texto nunca vai para o portal
    const doDoc = String(l.doc_aba || "").trim() || String(l.doc_tab || "").trim();
    // roteiro dentro da página (v11); o link do Doc só serve quando o envio é o aviso "Roteiro no Google Doc"
    const rotAtual = lista.filter((e: Adm) => e.tipo === "roteiro").slice(-1)[0];
    const soDoc = !!doDoc && (!rotAtual || PLACEHOLDER.test(String(rotAtual.conteudo || "")));
    void registrar;
    jobs.push({
      id: l.job_id, marca: l.marca, produto: l.produto, resumo: l.resumo || "", etapa: l.etapa || "", etapa_em: l.etapa_em || null,
      extra: extraParaMarca(l.extra, (compras || []).filter((c: Adm) => c.job_id === l.job_id)),
      doc: soDoc ? DOC_APROVACAO_URL + "?r=" + encodeURIComponent(doDoc) : "",
      envios: lista.map((e: Adm) => ({ id: e.id, tipo: e.tipo, versao: e.versao, titulo: e.titulo, conteudo: e.tipo === "roteiro" && PLACEHOLDER.test(String(e.conteudo || "")) ? "" : e.conteudo, situacao: e.situacao === "refacao" ? "ajustes" : e.situacao,
        entrega: chaveEntrega(e), freio,
        ...videoParaMarca(e, assinados[doBucket(e) || ""], assinados[(e.video && e.video.capa) || ""] || ""),
        enviado_em: e.enviado_em, respondido_em: e.respondido_em, atual: ultDaEntrega(e).id === e.id })),
      historico: evs.filter((x: Adm) => x.job_id === l.job_id && x.tipo !== "abriu").map((x: Adm) => {
        const e = lista.find((y: Adm) => y.id === x.envio_id);
        return { id: x.id, resposta_a: x.resposta_a || null, tipo: x.tipo === "refacao" ? "ajustes" : x.tipo, autor: x.autor, texto: x.texto, gancho: x.gancho, parte: x.parte || "", em: x.criado_em, de: e ? e.tipo : "roteiro", versao: e ? e.versao : 1, titulo: e ? e.titulo || "" : "", envio_id: x.envio_id };
      }),
    });
  }
  return jobs;
}

// aviso para a Mari (celular e e-mail, pelo cron disparar-lembretes)
const avisarJa = (adm: Adm, titulo: string, detalhe: string, id: string, quando: string) => adm.from("lembretes").insert({ item_tipo: "aprovacao", item_id: id, titulo: titulo.slice(0, 120),
  detalhe: detalhe.slice(0, 600), url: "https://marianabonetto.com.br/admin/#aprovacoes", quando }).then(() => null, () => null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method === "GET") { try { return await videoPorGet(req); } catch (_) { return resposta({ error: "Não consegui abrir o vídeo." }, 500); } }
  if (req.method !== "POST") return resposta({ error: "Use POST." }, 405);
  try {
    const corpo = await req.json().catch(() => ({}));
    const acao = txt(corpo.acao, 20);
    const adm = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // ---------- faxina: só o agendamento do banco chama (segredo no cabeçalho) ----------
    if (acao === "faxina") {
      const { data: seg } = await adm.from("segredos_servidor").select("valor").eq("chave", "cron_painel").maybeSingle();
      const veio = req.headers.get("x-cron") || "";
      if (!seg || !seg.valor || veio !== seg.valor) return resposta({ error: "Sem permissão." }, 403);
      return resposta({ ok: true, feito: await faxinaDosAprovados(adm, corpo.so_ver === true) });
    }
    // ---------- prévia da Mari: o vídeo tocou (conta o tráfego) ----------
    if (acao === "tocou" && corpo.marca_id) {
      const eu = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") } } });
      const { data: dona } = await eu.rpc("e_a_dona");
      if (dona !== true) return resposta({ error: "Só a Mari vê a prévia." }, 403);
      return contarToque(adm, txt(corpo.job, 80), Number(corpo.envio), txt(corpo.marca_id, 60));
    }
    // ---------- prévia da Mari: confere que quem chama é a dona (pelo login dela no painel) ----------
    if (acao === "video" && corpo.marca_id) {
      const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const eu = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + jwt } } });
      const { data: dona } = await eu.rpc("e_a_dona");
      if (dona !== true) return resposta({ error: "Só a Mari vê a prévia." }, 403);
      return pelaFuncao(adm, await previaDoEnvio(adm, txt(corpo.job, 80), Number(corpo.envio), txt(corpo.marca_id, 60)));
    }
    if (acao === "previa") {
      const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const eu = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + jwt } } });
      const { data: dona } = await eu.rpc("e_a_dona");
      if (dona !== true) return resposta({ error: "Só a Mari vê a prévia." }, 403);
      const { data: m } = await adm.from("portal_marcas").select("id, marca").eq("id", txt(corpo.marca_id, 60)).maybeSingle();
      if (!m) return resposta({ error: "Acesso não encontrado." }, 404);
      return resposta({ marca: m.marca, previa: true, jobs: await montarPasta(adm, m.id, false) });
    }

    // ---------- a Mari responde um comentário pela prévia (mesma checagem da dona) ----------
    if (acao === "mari_responde") {
      const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const eu = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + jwt } } });
      const { data: dona } = await eu.rpc("e_a_dona");
      if (dona !== true) return resposta({ error: "Só a Mari responde por aqui." }, 403);
      const texto = txt(corpo.texto, 2000);
      if (texto.length < 1) return resposta({ error: "Escreva a resposta." }, 400);
      const { data: pai } = await adm.from("aprovacao_eventos").select("id, envio_id, job_id, parte").eq("id", Number(corpo.evento)).maybeSingle();
      if (!pai) return resposta({ error: "Comentário não encontrado." }, 404);
      await adm.from("aprovacao_eventos").insert({ envio_id: pai.envio_id, job_id: pai.job_id, tipo: "resposta", autor: "Mari", texto, parte: pai.parte, resposta_a: pai.id, aplicado: true });
      return resposta({ ok: true });
    }

    // ---------- nome da marca do link (para a tela de senha dizer de quem é a área) ----------
    if (acao === "marca") {
      const login = txt(corpo.m, 120).toLowerCase();
      const m = await acessoPeloCodigo(adm, login, "marca, ativo");
      if (!m || !m.ativo) return resposta({ error: "Este link não está ativo. Fale com a Mari para receber o link certo." }, 404);
      return resposta({ marca: m.marca });
    }

    // ---------- link seguro: abre a pasta da marca sem senha ----------
    if (acao === "link") {
      const login = txt(corpo.m, 120).toLowerCase();
      if (!linkSeguro(login)) return resposta({ senha: true });
      const { data: m } = await adm.from("portal_marcas").select("id, marca, ativo").eq("login", login).maybeSingle();
      if (!m || !m.ativo) { await new Promise((r) => setTimeout(r, 600)); return resposta({ error: "Este link não está ativo. Fale com a Mari para receber o link certo." }, 404); }
      const s = novoToken(), expira = new Date(Date.now() + DIAS_SESSAO * 86400000).toISOString();
      const agora = new Date().toISOString();
      const [jobs, nova] = await Promise.all([
        montarPasta(adm, m.id, true),
        adm.from("portal_sessoes").insert({ token_hash: await sha256(s), marca_id: m.id, expira_em: expira }),
        adm.from("portal_sessoes").delete().eq("marca_id", m.id).lt("expira_em", agora),
        adm.from("portal_marcas").update({ ultimo_acesso: agora }).eq("id", m.id),
      ]);
      if (nova.error) throw nova.error;
      return resposta({ ok: true, s, marca: m.marca, expira, jobs });
    }

    // ---------- entrar (o "login" é o código do link: ?m=<código>) ----------
    if (acao === "entrar") {
      const login = txt(corpo.login, 120).toLowerCase(), senha = String(corpo.senha ?? "").slice(0, 200);
      if (!login) return resposta({ error: "Abra a área pelo link que a Mari enviou." }, 400);
      if (!senha) return resposta({ error: "Escreva sua senha." }, 400);
      const m = await acessoPeloCodigo(adm, login, "id, marca, senha_hash, ativo, falhas, bloqueado_ate");
      if (!m || !m.ativo) { await new Promise((r) => setTimeout(r, 600)); return resposta({ error: ERRO_LOGIN }, 401); }
      if (m.bloqueado_ate && new Date(m.bloqueado_ate).getTime() > Date.now())
        return resposta({ error: `Muitas tentativas erradas. Tente de novo em ${MIN_BLOQUEIO} minutos.` }, 429);
      if (!(await confereSenha(senha, m.senha_hash))) {
        const falhas = (m.falhas || 0) + 1;
        await adm.from("portal_marcas").update(falhas >= MAX_FALHAS
          ? { falhas: 0, bloqueado_ate: new Date(Date.now() + MIN_BLOQUEIO * 60000).toISOString() }
          : { falhas }).eq("id", m.id);
        return resposta({ error: ERRO_LOGIN }, 401);
      }
      const s = novoToken(), expira = new Date(Date.now() + DIAS_SESSAO * 86400000).toISOString();
      await adm.from("portal_sessoes").delete().eq("marca_id", m.id).lt("expira_em", new Date().toISOString());
      await adm.from("portal_sessoes").insert({ token_hash: await sha256(s), marca_id: m.id, expira_em: expira });
      await adm.from("portal_marcas").update({ falhas: 0, bloqueado_ate: null, ultimo_acesso: new Date().toISOString() }).eq("id", m.id);
      return resposta({ ok: true, s, marca: m.marca, expira });
    }

    // ---------- daqui para baixo precisa de sessão ----------
    const s = txt(corpo.s, 200);
    if (!/^[A-Za-z0-9_-]{30,}$/.test(s)) return resposta({ error: SAIU, sair: true }, 401);
    const hs = await sha256(s);
    const { data: sessao } = await adm.from("portal_sessoes").select("marca_id, expira_em").eq("token_hash", hs).maybeSingle();
    if (!sessao || new Date(sessao.expira_em).getTime() < Date.now()) return resposta({ error: SAIU, sair: true }, 401);
    const { data: m } = await adm.from("portal_marcas").select("id, marca, ativo").eq("id", sessao.marca_id).maybeSingle();
    if (!m || !m.ativo) return resposta({ error: "Este acesso foi desligado. Fale com a Mari.", sair: true }, 401);

    if (acao === "sair") { await adm.from("portal_sessoes").delete().eq("token_hash", hs); return resposta({ ok: true }); }

    if (acao === "video") return pelaFuncao(adm, await previaDoEnvio(adm, txt(corpo.job, 80), Number(corpo.envio), m.id));
    if (acao === "tocou") return contarToque(adm, txt(corpo.job, 80), Number(corpo.envio), m.id);

    if (acao === "pasta") {
      const [jobs] = await Promise.all([montarPasta(adm, m.id, true), adm.from("portal_marcas").update({ ultimo_acesso: new Date().toISOString() }).eq("id", m.id)]);
      return resposta({ marca: m.marca, jobs });
    }

    // ---------- ações novas da página (v11) ----------
    if (["comentar", "aprovar_parte", "data", "capa", "comprar", "paguei", "vi", "falar"].includes(acao)) {
      const jobId = txt(corpo.job, 80);
      const { data: link } = await adm.from("aprovacao_links").select("job_id, marca, extra").eq("job_id", jobId).eq("portal_marca_id", m.id).eq("ativo", true).maybeSingle();
      if (!link) return resposta({ error: "Não encontrei este projeto na sua pasta." }, 404);
      const nome = txt(corpo.nome, 80), agora = new Date().toISOString(), quem = m.marca || link.marca || "A marca";
      // abriu o roteiro ou o vídeo: registra no máximo uma vez a cada 30 min; o aviso vai só na primeira vez
      if (acao === "vi") {
        const { data: env } = await adm.from("aprovacao_envios").select("id, tipo, titulo").eq("id", Number(corpo.envio)).eq("job_id", jobId).maybeSingle();
        if (!env) return resposta({ ok: true });
        const { data: abs } = await adm.from("aprovacao_eventos").select("criado_em").eq("envio_id", env.id).eq("tipo", "abriu").order("criado_em", { ascending: false }).limit(1);
        const ult = (abs || [])[0];
        if (ult && Date.now() - new Date(ult.criado_em).getTime() < 30 * 60000) return resposta({ ok: true });
        await adm.from("aprovacao_eventos").insert({ envio_id: env.id, job_id: jobId, tipo: "abriu", aplicado: true }).then(() => null, () => null);
        if (!ult) await avisarJa(adm, `👀 ${quem} abriu ${env.tipo === "video" ? (env.titulo ? `o vídeo "${env.titulo}"` : "o vídeo") : "o roteiro"}`, "Primeira vez que a marca abriu.", "v" + env.id, agora);
        return resposta({ ok: true });
      }
      if (!nome) return resposta({ error: "Escreva seu nome." }, 400);
      const avisar = (titulo: string, detalhe: string, id: string) => adm.from("lembretes").insert({ item_tipo: "aprovacao", item_id: id, titulo: titulo.slice(0, 120),
        detalhe: detalhe.slice(0, 600), url: "https://marianabonetto.com.br/admin/#aprovacoes", quando: agora }).then(() => null, () => null);
      const pegaEnvio = async () => {
        const { data: envs } = await adm.from("aprovacao_envios").select("id, tipo, versao, situacao, conteudo").eq("job_id", jobId).eq("tipo", "roteiro").order("enviado_em", { ascending: true });
        const ult = (envs || []).slice(-1)[0];
        return ult && ult.id === Number(corpo.envio) ? ult : null;
      };
      // conteúdo extra: quer NF ou falar antes de comprar (dez/2026); avisa no painel, celular e e-mail
      if (acao === "falar") {
        const msg = txt(corpo.texto, 1500);
        await avisar(`📩 ${nome} (${quem}) quer falar sobre conteúdo extra`, msg || "Quer falar antes de comprar.", "f" + Date.now());
        return resposta({ ok: true });
      }
      if (acao === "comentar") {
        const env = await pegaEnvio(); if (!env) return resposta({ error: "A Mari já mandou uma versão nova. Atualize a página.", versaoNova: true }, 409);
        const texto = txt(corpo.texto, 2000), trecho = txt(corpo.trecho, 400), parte = txt(corpo.parte, 40);
        const sug = txt(corpo.modo, 20) === "sugestao";
        if (texto.length < 2) return resposta({ error: "Escreva o comentário." }, 400);
        // resposta numa conversa: o comentário de cima precisa ser deste projeto
        let paiId: number | null = null;
        if (corpo.resposta_a) {
          const { data: pai } = await adm.from("aprovacao_eventos").select("id, job_id").eq("id", Number(corpo.resposta_a)).maybeSingle();
          if (!pai || pai.job_id !== jobId) return resposta({ error: "Comentário não encontrado." }, 404);
          paiId = pai.id;
        }
        const t2 = (trecho && !paiId ? `Sobre "${trecho}": ` : "") + texto;
        const { data: ev, error: erroEv } = await adm.from("aprovacao_eventos").insert({ envio_id: env.id, job_id: jobId, tipo: paiId ? "resposta" : sug ? "sugestao" : "comentario", autor: nome, texto: t2, parte: parte || null, resposta_a: paiId, aplicado: true }).select("id").single();
        if (erroEv) { console.error("comentar", erroEv); return resposta({ error: "Não consegui guardar agora. Tente de novo em instantes." }, 500); }
        const titulo = paiId ? `💬 ${nome} respondeu no roteiro ${quem}` : sug ? `✏️ ${nome} sugeriu uma mudança` : `💬 ${nome} comentou no roteiro ${quem}`;
        await avisar(titulo, `${nome}: ${t2}`, "c" + (ev?.id || Date.now()));
        return resposta({ ok: true });
      }
      if (acao === "aprovar_parte") {
        const env = await pegaEnvio(); if (!env) return resposta({ error: "A Mari já mandou uma versão nova. Atualize a página.", versaoNova: true }, 409);
        if (env.situacao === "aprovado") return resposta({ ok: true, repetido: true });
        const parte = txt(corpo.parte, 40) || "1", gancho = txt(corpo.gancho, 600);
        const { data: feitos } = await adm.from("aprovacao_eventos").select("parte").eq("envio_id", env.id).eq("tipo", "aprovado");
        const ja = new Set((feitos || []).map((x: Adm) => String(x.parte || "")));
        if (ja.has(parte)) return resposta({ ok: true, repetido: true });
        const total = totalRoteiros(env.conteudo), fim = ja.size + 1 >= total;
        if (fim) await adm.from("aprovacao_envios").update({ situacao: "aprovado", respondido_em: agora }).eq("id", env.id);
        // só a última aprovação vai para o painel (aplicado false): aí o job anda para Gravação
        const { data: ev } = await adm.from("aprovacao_eventos").insert({ envio_id: env.id, job_id: jobId, tipo: "aprovado", autor: nome, gancho: gancho || null, parte, aplicado: !fim }).select("id").single();
        await avisar(fim ? `✅ ${nome} aprovou ${total > 1 ? "todos os roteiros" : "o roteiro"} ${quem}` : `✅ ${nome} aprovou o roteiro ${parte} ${quem}`, `Por ${nome}.` + (gancho ? ` Gancho: ${gancho}` : ""), "a" + (ev?.id || Date.now()));
        return resposta({ ok: true, fim });
      }
      if (acao === "data") {
        const d = txt(corpo.data, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return resposta({ error: "Escolha um dia." }, 400);
        if ((link.extra?.ocupados || []).includes(d)) return resposta({ error: "Este dia não está livre. Escolha outro." }, 400);
        const hora = txt(corpo.hora, 5);
        if (!HORAS.includes(hora)) return resposta({ error: "Escolha o horário." }, 400);
        await adm.from("aprovacao_links").update({ extra: { ...(link.extra || {}), dataPostagem: d, horaPostagem: hora, dataPor: nome, dataEm: agora } }).eq("job_id", jobId);
        const { data: env } = await adm.from("aprovacao_envios").select("id").eq("job_id", jobId).order("enviado_em", { ascending: false }).limit(1).maybeSingle();
        if (env) await adm.from("aprovacao_eventos").insert({ envio_id: env.id, job_id: jobId, tipo: "data", autor: nome, texto: d + " " + hora, aplicado: true }).then(() => null, () => null);
        const br = d.split("-").reverse().join("/");
        await avisar(`📅 ${quem} escolheu ${br} às ${hora.slice(0, 2)}h para postar`, `Por ${nome}.`, "d" + jobId + d + hora);
        return resposta({ ok: true });
      }
      if (acao === "capa") {
        const caps = link.extra?.capas || [], id = txt(corpo.capa, 40), i = caps.findIndex((o: Adm) => o && o.id === id);
        if (i < 0) return resposta({ error: "Essa opção de capa não existe mais. Atualize a página." }, 404);
        await adm.from("aprovacao_links").update({ extra: { ...(link.extra || {}), capaEscolhida: id, capaPor: nome, capaEm: agora } }).eq("job_id", jobId);
        await avisar(`🖼️ ${quem} escolheu a capa: opção ${i + 1}`, `Por ${nome}.`, "k" + jobId + id);
        return resposta({ ok: true });
      }
      if (acao === "comprar") {
        const p = (link.extra?.pacotes || []).find((x: Adm) => x.id === txt(corpo.pacote, 60));
        if (!p || !(Number(p.valor) > 0)) return resposta({ error: "Pacote não encontrado." }, 404);
        const pix = await lerConfig(adm, "pix");
        if (!pix || !pix.chave) return resposta({ error: "A Mari ainda não cadastrou o Pix. Fale com ela." }, 400);
        let { data: c } = await adm.from("portal_compras").select("id, situacao").eq("job_id", jobId).eq("pacote_id", p.id).neq("situacao", "cancelado").maybeSingle();
        if (!c) ({ data: c } = await adm.from("portal_compras").insert({ job_id: jobId, portal_marca_id: m.id, pacote_id: p.id, nome: txt(p.nome, 120), valor: Number(p.valor), pagador: nome }).select("id, situacao").single());
        return resposta({ ok: true, compra: c.id, situacao: c.situacao, valor: Number(p.valor), chave: pix.chave, favorecido: pix.nome || "Mari Bonetto",
          pix: pixPayload(pix.chave, pix.nome || "Mari Bonetto", pix.cidade || "", Number(p.valor), "MB" + c.id) });
      }
      if (acao === "paguei") {
        const { data: c } = await adm.from("portal_compras").select("id, nome, valor, situacao").eq("id", Number(corpo.compra)).eq("job_id", jobId).maybeSingle();
        if (!c) return resposta({ error: "Compra não encontrada." }, 404);
        await adm.from("portal_compras").update({ pagador: nome }).eq("id", c.id);
        await avisar(`${quem} pagou ${c.nome} (R$ ${Number(c.valor).toFixed(2).replace(".", ",")})`, `Por ${nome}. Confira o Pix e confirme em Aprovações para liberar o download.`, "p" + c.id);
        return resposta({ ok: true });
      }
    }

    if (acao === "responder") {
      const jobId = txt(corpo.job, 80);
      const { data: link } = await adm.from("aprovacao_links").select("job_id, marca, doc_aba, doc_tab").eq("job_id", jobId).eq("portal_marca_id", m.id).eq("ativo", true).maybeSingle();
      if (!link) return resposta({ error: "Não encontrei este projeto na sua pasta." }, 404);
      const tipo0 = txt(corpo.tipo, 20), tipo = tipo0 === "refacao" ? "ajustes" : tipo0, nome = txt(corpo.nome, 80), texto = txt(corpo.texto, 4000), gancho = txt(corpo.gancho, 600);
      if (!FRASE[tipo]) return resposta({ error: "Resposta desconhecida." }, 400);
      const { data: envios } = await adm.from("aprovacao_envios").select("id, tipo, versao, titulo, situacao, video").eq("job_id", link.job_id).order("enviado_em", { ascending: true });
      const lista = envios || [];
      const envio = lista.find((e: Adm) => e.id === Number(corpo.envio));
      if (!envio) return resposta({ error: "Não encontrei este envio." }, 404);
      const ult = lista.filter((e: Adm) => chaveEntrega(e) === chaveEntrega(envio)).slice(-1)[0];
      if (ult.id !== envio.id) return resposta({ error: "A Mari já enviou uma versão mais nova. Atualize a página para ver.", versaoNova: true }, 409);
      if (envio.situacao !== "enviado") return resposta({ ok: true, repetido: true, situacao: envio.situacao });
      if (!nome) return resposta({ error: "Escreva seu nome para registrar a resposta." }, 400);
      if (tipo !== "aprovado" && texto.length < 3) return resposta({ error: "Explique o que precisa mudar." }, 400);
      const agora = new Date().toISOString();
      const { data: mudou } = await adm.from("aprovacao_envios").update({ situacao: tipo, respondido_em: agora }).eq("id", envio.id).eq("situacao", "enviado").select("id");
      if (!mudou || !mudou.length) return resposta({ ok: true, repetido: true });
      const { data: ev } = await adm.from("aprovacao_eventos").insert({ envio_id: envio.id, job_id: link.job_id, tipo, autor: nome, texto: texto || null, gancho: gancho || null }).select("id").single();
      // vídeo aprovado: libera o arquivo em alta do Drive para a marca baixar
      if (tipo === "aprovado" && envio.tipo === "video" && envio.video && envio.video.alta && envio.video.alta.id && !envio.video.alta.liberado) {
        try {
          // arquivo que ela já deixou aberto no Drive (alta.publico): só mostra o link guardado
          const a = envio.video.alta;
          const l = (await liberarNoDrive(adm, a.id)) || (a.publico && a.url ? { url: a.url, baixar: a.baixar || "" } : null);
          if (l) await adm.from("aprovacao_envios").update({ video: { ...envio.video, alta: { ...envio.video.alta, url: l.url, baixar: l.baixar, liberado: agora } } }).eq("id", envio.id);
        } catch (err) { console.error("liberar no Drive", err); }
      }
      const oque = envio.tipo === "video" ? (envio.titulo ? `o vídeo "${envio.titulo}"` : "o vídeo") : "o roteiro";
      const quem = m.marca || link.marca || "A marca";
      const titulo = tipo === "aprovado" ? `✅ ${nome} aprovou ${oque} ${quem}` : `✏️ ${nome} ${FRASE[tipo]} n${oque} ${quem}`;
      await adm.from("lembretes").insert({ item_tipo: "aprovacao", item_id: String(ev?.id || envio.id + "-" + tipo), titulo: titulo.slice(0, 120),
        detalhe: (texto ? `${nome}: ${texto}` : `Por ${nome}.`).slice(0, 600), url: "https://marianabonetto.com.br/admin/#aprovacoes", quando: agora }).then(() => null, () => null);
      return resposta({ ok: true, situacao: tipo, em: agora });
    }

    return resposta({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return resposta({ error: "Não consegui carregar agora. Tente de novo em instantes." }, 500);
  }
});
