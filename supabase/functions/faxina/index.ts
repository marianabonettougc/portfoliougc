// =========================================================
// FAXINA (Edge Function do Supabase) - criada em 28/11/2026 a pedido da Mari
// Só roda com o cabeçalho x-cron (segredos_servidor 'cron_painel'), chamada pelo cron do banco.
// - { acao: "transcricoes", dias }: apaga o VÍDEO das referências transcritas (pasta videos/transcricoes/)
//   quando o roteiro já está pronto, tem transcrição e tem CAPA. A capa, a transcrição e a análise ficam.
//   'dias' = quantos dias o vídeo fica guardado depois de transcrito (padrão 2, para dar tempo de ver as cenas).
//   Também apaga arquivos soltos da pasta transcricoes/ (sem roteiro ligado) com mais de 'dias' dias.
// - { acao: "aprovacao", envios: [ids] }: apaga a prévia com marca d'água de envios de vídeo já respondidos
//   (aprovado/ajustes). O histórico fica e o link em alta do Drive continua para a marca baixar.
// =========================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return resposta({ error: "Use POST." }, 405);
  const adm = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const { data: seg } = await adm.from("segredos_servidor").select("valor").eq("chave", "cron_painel").maybeSingle();
    if (!seg?.valor || req.headers.get("x-cron") !== seg.valor) return resposta({ error: "Não autorizado" }, 401);
    const corpo = await req.json().catch(() => ({}));

    if (corpo.acao === "transcricoes") {
      const dias = Number.isFinite(Number(corpo.dias)) ? Math.max(0, Number(corpo.dias)) : 2;
      const limite = Date.now() - dias * 86400000;
      const { data: rots, error } = await adm.from("roteiros")
        .select("id, video_path, status, criado_em, atualizado_em, tem_capa:capa, transcricao")
        .like("video_path", "transcricoes/%");
      if (error) throw error;
      const prontos = (rots || []).filter((r: any) => r.status === "pronto" && String(r.tem_capa || "").length > 50 && String(r.transcricao || "").trim()
        && new Date(r.atualizado_em || r.criado_em).getTime() <= limite);
      const ligados = new Set((rots || []).map((r: any) => r.video_path));
      // arquivos soltos (sem roteiro) mais velhos que o limite
      const { data: objs } = await adm.storage.from("videos").list("transcricoes", { limit: 1000 });
      const soltos = (objs || []).filter((o: any) => o.name && !ligados.has("transcricoes/" + o.name) && new Date(o.created_at).getTime() <= limite).map((o: any) => "transcricoes/" + o.name);
      const caminhos = [...prontos.map((r: any) => r.video_path), ...soltos];
      let apagados: string[] = [];
      if (caminhos.length) {
        const { data, error: e2 } = await adm.storage.from("videos").remove(caminhos);
        if (e2) throw e2;
        apagados = (data || []).map((o: any) => o.name);
      }
      const ids = prontos.filter((r: any) => apagados.includes(r.video_path)).map((r: any) => r.id);
      if (ids.length) await adm.from("roteiros").update({ video_path: null, video_tamanho: null }).in("id", ids);
      return resposta({ ok: true, apagados: apagados.length, roteiros: ids.length, soltos: soltos.length });
    }

    if (corpo.acao === "aprovacao") {
      const ids = (Array.isArray(corpo.envios) ? corpo.envios : []).map(Number).filter(Number.isFinite);
      if (!ids.length) return resposta({ error: "Sem envios." }, 400);
      const { data: envs, error } = await adm.from("aprovacao_envios").select("id, tipo, situacao, video").in("id", ids);
      if (error) throw error;
      const alvo = (envs || []).filter((e: any) => e.tipo === "video" && ["aprovado", "ajustes", "refacao"].includes(e.situacao) && e.video?.path && String(e.video.path).startsWith("aprovacoes/"));
      let apagados: string[] = [];
      if (alvo.length) {
        const { data, error: e2 } = await adm.storage.from("videos").remove(alvo.map((e: any) => e.video.path));
        if (e2) throw e2;
        apagados = (data || []).map((o: any) => o.name);
      }
      const agora = new Date().toISOString();
      for (const e of alvo.filter((x: any) => apagados.includes(x.video.path))) {
        const { path: _p, ...resto } = e.video;
        await adm.from("aprovacao_envios").update({ video: { ...resto, previa_apagada_em: agora } }).eq("id", e.id);
      }
      return resposta({ ok: true, apagados: apagados.length, envios: alvo.map((e: any) => e.id) });
    }

    return resposta({ error: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return resposta({ error: String((e as Error).message || e) }, 500);
  }
});
