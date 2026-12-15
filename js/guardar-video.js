// Vídeos guardados no painel (nov/2026, pedido da Mari: ela apaga o vídeo do celular depois de enviar)
// Bucket privado "videos" do Supabase (só a dona). Vídeo até 20 MB vai como está; maior é reduzido
// no navegador para 720p (MediaRecorder, leva o tempo do vídeo) antes de subir. Limite por arquivo: 50 MB.
// guardar(arq, {marcaDagua: "Mari Bonetto"}) sempre converte e grava o nome dela no meio (vídeo de aprovação).
(function () {
  const BUCKET = "videos";
  const MAX = 50 * 1024 * 1024;
  const SEM_REDUZIR = 20 * 1024 * 1024;
  const banco = () => window.banco;

  const ehVideo = (arq) => !!arq && (/^video\//.test(arq.type || "") || /\.(mp4|mov|m4v|webm|avi)$/i.test(arq.name || ""));
  const tipoGravador = () => {
    const op = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    return op.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
  };
  const extDoTipo = (t) => (/mp4/.test(t) ? "mp4" : /webm/.test(t) ? "webm" : /quicktime/.test(t) ? "mov" : "mp4");
  const limpo = (s) => String(s || "video").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 50) || "video";

  // marca d'água de aprovação v2 (dez/2026, pedido da Mari: mais bonita, com as fontes dela):
  // (04/12/2026: mais transparente, 24%, para a marca ver cenas e legendas)
  // "Mari Bonetto" em DM Serif Display itálica no meio, fio fino e "UGC CREATOR · VERSÃO DE APROVAÇÃO" em Poppins
  // espaçada embaixo; branco translúcido com sombra suave (sem contorno duro). Fica gravada na imagem.
  let fontesProntas = null;
  function prepararFontes() {
    if (fontesProntas) return fontesProntas;
    if (!document.querySelector("link[data-fontes-marca]")) {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.dataset.fontesMarca = "1";
      l.href = "https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Poppins:wght@500;600&display=swap";
      document.head.appendChild(l);
    }
    const carregar = Promise.all([
      document.fonts.load('italic 400 64px "DM Serif Display"'),
      document.fonts.load('600 24px "Poppins"'),
    ]).catch(() => {});
    fontesProntas = comLimite(carregar, 4000, "fontes").catch(() => {});
    return fontesProntas;
  }
  function marcaDagua(x, W, H, texto) {
    const cx = W / 2, cy = H / 2, base = Math.min(W, H);
    x.save();
    x.textAlign = "center"; x.textBaseline = "middle";
    // nome
    let t = Math.round(base * 0.15);
    x.font = `italic 400 ${t}px "DM Serif Display", Georgia, serif`;
    const larg = x.measureText(texto).width || 1;
    t = Math.max(20, Math.round(t * Math.min(1.5, (W * 0.62) / larg)));
    x.font = `italic 400 ${t}px "DM Serif Display", Georgia, serif`;
    x.shadowColor = "rgba(43,32,26,.22)"; x.shadowBlur = Math.round(t * 0.12); x.shadowOffsetY = 0;
    x.fillStyle = "rgba(255,253,249,.24)";
    x.fillText(texto, cx, cy - t * 0.12);
    // fio e assinatura
    const s = Math.max(9, Math.round(t * 0.15));
    x.font = `600 ${s}px Poppins, Arial, sans-serif`;
    if ("letterSpacing" in x) x.letterSpacing = `${Math.round(s * 0.32)}px`;
    const linha = "UGC CREATOR  ·  VERSÃO DE APROVAÇÃO";
    const ly = cy + t * 0.55;
    const lw = Math.min(W * 0.62, x.measureText(linha).width + s * 2);
    x.shadowBlur = Math.round(s * 0.6); x.shadowOffsetY = 0;
    x.fillStyle = "rgba(255,253,249,.3)";
    x.fillRect(cx - lw / 2, ly - s * 1.25, lw, Math.max(1, Math.round(s * 0.09)));
    x.fillText(linha, cx, ly);
    x.restore();
  }

  // som da conversão: o navegador só deixa ligar o áudio no toque dela. destravar() é chamado no clique do botão
  // (antes de abrir a escolha do arquivo) e deixa um AudioContext e um <video> já liberados para depois.
  let acComum = null, vComum = null;
  function destravar() {
    try {
      if (!acComum || acComum.state === "closed") acComum = new (window.AudioContext || window.webkitAudioContext)();
      if (acComum.state === "suspended") acComum.resume().catch(() => {});
    } catch (e) { acComum = null; }
    try { if (!vComum) { vComum = document.createElement("video"); vComum.playsInline = true; vComum.load(); } } catch (e) { vComum = null; }
  }
  // promessa com limite de tempo (nunca fica esperando para sempre)
  const comLimite = (p, ms, msg) => Promise.race([p, new Promise((_, erro) => setTimeout(() => erro(new Error(msg)), ms))]);

  // v3 (15/12/2026, pedido da Mari: o Vídeo 2 da Brinox chegou na marca sem a última palavra e demorando para abrir):
  // a cópia não é mais "filmada" enquanto o vídeo toca. A biblioteca mediabunny (js/mediabunny.min.mjs, MPL-2.0) relê o
  // arquivo quadro por quadro, põe a marca d'água e copia o áudio original sem mexer: começo e fim inteiros, mais leve,
  // mais rápido que o tempo do vídeo e com o índice no começo (abre na hora). No fim confere a duração com a do original.
  // Se o navegador não tiver o recurso, cai no reduzir() antigo, que agora grava uma sobra no fim.
  let bib = null;
  const biblioteca = () => bib || (bib = import(new URL("/js/mediabunny.min.mjs", location.origin).href).catch((e) => { bib = null; throw e; }));
  const paraJpg = (c) => new Promise((ok) => { try { c.toBlob((b) => ok(b), "image/jpeg", 0.8); } catch (e) { ok(null); } });
  async function converter(arq, aoProgresso, marca) {
    if (!window.VideoEncoder || !window.VideoDecoder) throw new Error("sem WebCodecs");
    const M = await comLimite(biblioteca(), 20000, "biblioteca");
    if (marca) await prepararFontes();
    const abrir = (b) => new M.Input({ source: new M.BlobSource(b), formats: M.ALL_FORMATS });
    const entrada = abrir(arq);
    const tv = await entrada.getPrimaryVideoTrack(), ta = await entrada.getPrimaryAudioTrack();
    if (!tv) throw new Error("sem imagem");
    const lw = await tv.getDisplayWidth(), lh = await tv.getDisplayHeight(), dur = await entrada.computeDuration();
    const fator = Math.min(1, 720 / Math.min(lw, lh));
    const W = Math.round((lw * fator) / 2) * 2, H = Math.round((lh * fator) / 2) * 2;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    let selo = null;
    if (marca) { selo = document.createElement("canvas"); selo.width = W; selo.height = H; marcaDagua(selo.getContext("2d"), W, H, marca); }
    let capa = null;
    const saida = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: "in-memory" }), target: new M.BufferTarget() });
    const conv = await M.Conversion.init({
      input: entrada, output: saida, tracks: "primary", showWarnings: false, tags: {},
      video: {
        width: W, height: H, fit: "fill", codec: "avc", bitrate: 1400000, frameRate: 30, keyFrameInterval: 2, allowTransformationMetadata: false,
        process: (q) => {
          q.draw(x, 0, 0, W, H);
          if (selo) x.drawImage(selo, 0, 0);
          if (!capa && q.timestamp >= Math.min(0.8, dur / 3)) capa = paraJpg(c);
          return c;
        },
      },
      audio: { codec: "aac" },
    });
    if (!conv.isValid || (ta && conv.discardedTracks.some((d) => d.track.type === "audio"))) throw new Error("formato sem conversão direta");
    // vigia: 40 s sem andar, desiste e usa o jeito antigo
    let andou = Date.now();
    conv.onProgress = (p) => { andou = Date.now(); if (aoProgresso) aoProgresso(Math.min(99, Math.round(p * 100))); };
    let vigia = null;
    const travou = new Promise((_, erro) => { vigia = setInterval(() => { if (document.hidden) { andou = Date.now(); return; } if (Date.now() - andou > 40000) { conv.cancel().catch(() => {}); erro(new Error("travou")); } }, 2000); });
    try { await Promise.race([conv.execute(), travou]); } finally { clearInterval(vigia); }
    const blob = new Blob([saida.target.buffer], { type: "video/mp4" });
    // prova final: a cópia tem que ter a mesma duração do original
    const durCopia = await abrir(blob).computeDuration();
    if (!blob.size || Math.abs(durCopia - dur) > 0.25) throw new Error("a cópia saiu com " + durCopia + " s e o original tem " + dur);
    blob.semSom = !ta; blob.capa = capa ? await capa : null;
    return blob;
  }

  // reduz para no máximo 720 de largura (ou altura, se deitado), uns 2,2 Mbps; toca o vídeo uma vez, sem som na caixa de som.
  // Nunca fica travado: se o vídeo não abre, não toca ou para no meio, devolve um erro explicando.
  async function reduzir(arq, aoProgresso, marca) {
    const tipo = tipoGravador();
    if (!tipo) throw new Error("Este navegador não consegue preparar o vídeo. Use o Chrome, o Edge ou o Safari atualizado.");
    if (marca) await prepararFontes(); // a marca d'água usa DM Serif itálica e Poppins
    const url = URL.createObjectURL(arq);
    const v = vComum || document.createElement("video"); vComum = null;
    v.removeAttribute("src");
    // dez/2026 (MOV do iPhone dava "não consegui abrir"): o Safari do iPhone não carrega nada do vídeo antes de tocar,
    // então o loadeddata nunca chegava. Agora começa mudo (o iPhone deixa tocar mudo), espera os metadados e, se
    // precisar, dá um play mudo e pausa para o primeiro quadro aparecer. O som volta antes de gravar.
    v.muted = true; v.setAttribute("muted", "");
    v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto";
    v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none";
    document.body.appendChild(v);
    let ac = null, guarda = null;
    try {
      const naoAbre = "Não consegui abrir esse vídeo neste navegador. Tente de novo pelo Safari ou pelo Chrome atualizado; se continuar, envie o vídeo pelo computador.";
      v.src = url;
      try { v.load(); } catch (e) { /* segue */ }
      await comLimite(new Promise((ok, erro) => {
        const pronto = () => { if (v.videoWidth && v.videoHeight) ok(); };
        v.onloadedmetadata = pronto; v.onloadeddata = pronto; v.oncanplay = pronto;
        v.onerror = () => erro(new Error(naoAbre));
        pronto();
        // empurrão do iPhone: play mudo e pausa logo, só para ele começar a ler o arquivo
        setTimeout(() => { if (!v.videoWidth) v.play().then(() => { v.pause(); pronto(); }).catch(() => {}); }, 800);
      }), 30000, naoAbre);
      if (!v.videoWidth || !v.videoHeight) throw new Error(naoAbre);
      v.muted = false; v.removeAttribute("muted");
      const dur = v.duration && isFinite(v.duration) ? v.duration : 0;
      const lado = Math.min(720, Math.min(v.videoWidth, v.videoHeight) || 720);
      const fator = lado / (Math.min(v.videoWidth, v.videoHeight) || lado);
      const W = Math.round((v.videoWidth * fator) / 2) * 2, H = Math.round((v.videoHeight * fator) / 2) * 2;
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d");
      const stream = c.captureStream(30);
      // áudio: pelo WebAudio (vai para a gravação e não sai na caixa de som). Se o navegador não liberar o som em 2 s,
      // segue pelo captureStream do próprio vídeo; nunca espera para sempre.
      let comSom = false;
      try {
        ac = acComum && acComum.state !== "closed" ? acComum : new (window.AudioContext || window.webkitAudioContext)();
        if (ac.state !== "running") await comLimite(ac.resume(), 2000, "sem som").catch(() => null);
        if (ac.state === "running") {
          const dest = ac.createMediaStreamDestination();
          ac.createMediaElementSource(v).connect(dest);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
          comSom = true;
        } else { ac = null; }
      } catch (e) { ac = null; }
      if (!comSom) {
        try {
          const cap = v.captureStream ? v.captureStream() : v.mozCaptureStream ? v.mozCaptureStream() : null;
          if (cap) { cap.getAudioTracks().forEach((t) => stream.addTrack(t)); comSom = cap.getAudioTracks().length > 0; v.volume = 0.0001; }
        } catch (e) { /* segue sem som */ }
      }
      const partes = [];
      const rec = new MediaRecorder(stream, { mimeType: tipo, videoBitsPerSecond: 2200000, audioBitsPerSecond: 128000 });
      rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
      const parou = new Promise((ok) => { rec.onstop = ok; });
      let vivo = true;
      const desenhar = () => {
        if (!vivo) return;
        try { x.drawImage(v, 0, 0, W, H); if (marca) marcaDagua(x, W, H, marca); } catch (e) { /* quadro ainda não pronto */ }
        if (aoProgresso && dur) aoProgresso(Math.min(99, Math.round((v.currentTime / dur) * 100)));
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(desenhar); else requestAnimationFrame(desenhar);
      };
      v.currentTime = 0;
      try { await comLimite(v.play(), 10000, "não tocou"); }
      catch (e) {
        // o navegador não deixou tocar com som: tenta sem som para não travar
        v.muted = true; comSom = false;
        await comLimite(v.play(), 10000, "Não consegui tocar esse vídeo para preparar a cópia. Toque em Enviar de novo e deixe esta tela aberta.");
      }
      rec.start(1000);
      const inicioRec = performance.now();
      desenhar();
      // fim: evento ended, ou chegou no fim parado; vigia: se ficar 20 s sem andar (com a tela aberta), para com erro
      await new Promise((ok, erro) => {
        let ultimo = -1, parado = 0;
        v.onended = ok;
        guarda = setInterval(() => {
          if (dur && v.currentTime >= dur - 0.15 && (v.paused || v.ended)) { ok(); return; }
          if (document.hidden) return; // aba escondida: o navegador pausa; espera ela voltar
          if (v.paused && !v.ended) v.play().catch(() => {});
          if (Math.abs(v.currentTime - ultimo) < 0.01) { parado += 1; if (parado >= 20) erro(new Error("O vídeo parou de tocar enquanto eu preparava a cópia com marca d'água. Deixe esta tela aberta e na frente e envie de novo.")); }
          else { parado = 0; ultimo = v.currentTime; }
        }, 1000);
      });
      vivo = false;
      // 15/12/2026: o som chega na gravação quase 1 s atrasado. Parar no "ended" cortava a última palavra
      // (Vídeo 2 da Brinox). Segura o último quadro por mais 1,6 s antes de parar.
      const sobra = setInterval(() => { try { x.drawImage(v, 0, 0, W, H); if (marca) marcaDagua(x, W, H, marca); } catch (e) { /* segue */ } }, 33);
      await new Promise((ok) => setTimeout(ok, 1600));
      clearInterval(sobra);
      const gravado = Math.max(dur, (performance.now() - inicioRec) / 1000);
      // dez/2026 (iPhone ficava em "A gravação da cópia não terminou"): o Safari só fecha o arquivo quando o canvas
      // manda mais um quadro depois do stop. Então continua redesenhando o último quadro até o stop chegar e,
      // se mesmo assim não chegar em 12 s, usa os pedaços que já foram gravados (vem um a cada segundo).
      const ultimoQuadro = () => { try { x.drawImage(v, 0, 0, W, H); if (marca) marcaDagua(x, W, H, marca); } catch (e) { /* segue */ } };
      ultimoQuadro();
      const manter = setInterval(ultimoQuadro, 33);
      try { rec.requestData(); } catch (e) { /* segue */ }
      try { rec.stop(); } catch (e) { /* já parou */ }
      try { await comLimite(parou, 12000, "fim"); }
      catch (e) {
        try { rec.requestData(); } catch (e2) { /* segue */ }
        await new Promise((ok) => setTimeout(ok, 1500));
        if (!partes.length) { clearInterval(manter); throw new Error("A gravação da cópia não terminou. Envie de novo deixando esta tela aberta, ou envie pelo computador."); }
      } finally { clearInterval(manter); }
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(partes, { type: tipo.split(";")[0] });
      if (!blob.size) throw new Error("A cópia saiu vazia. Envie de novo deixando esta tela aberta.");
      // dez/2026 (Vídeo 01 da Brinox tocava como se tivesse 2 s no iPhone): o MP4 em pedaços do Safari às vezes
      // sai com a duração do cabeçalho errada; o player confia nela e corta o vídeo. Grava a duração real.
      const certo = await corrigirDuracao(blob, dur ? gravado : 0).catch(() => blob);
      certo.semSom = !comSom;
      certo.capa = await paraJpg(c);
      return certo;
    } finally {
      if (guarda) clearInterval(guarda);
      try { v.pause(); } catch (e) { /* segue */ }
      v.remove(); URL.revokeObjectURL(url);
      // o AudioContext comum fica aberto para o próximo envio; um criado aqui é fechado
      if (ac && ac !== acComum) ac.close().catch(() => {});
    }
  }

  // reescreve a duração no moov do MP4 (mvhd, tkhd, mdhd e mehd) com a duração real do vídeo de origem
  async function corrigirDuracao(blob, seg) {
    if (!seg || !isFinite(seg) || !/mp4|quicktime/.test(blob.type || "")) return blob;
    const cab = async (pos) => new DataView(await blob.slice(pos, pos + 16).arrayBuffer());
    let pos = 0, moovIni = -1, moovTam = 0;
    while (pos + 8 <= blob.size) {
      const d = await cab(pos); let tam = d.getUint32(0);
      const nome = String.fromCharCode(d.getUint8(4), d.getUint8(5), d.getUint8(6), d.getUint8(7));
      if (tam === 1) tam = Number(d.getBigUint64(8)); else if (tam === 0) tam = blob.size - pos;
      if (tam < 8) break;
      if (nome === "moov") { moovIni = pos; moovTam = tam; break; }
      pos += tam;
    }
    if (moovIni < 0 || moovTam > 8e6) return blob;
    const buf = await blob.slice(moovIni, moovIni + moovTam).arrayBuffer(), dv = new DataView(buf);
    let escalaFilme = 0, mexeu = false;
    const poe = (o, v1, valor) => { if (v1) dv.setBigUint64(o, BigInt(Math.round(valor))); else dv.setUint32(o, Math.min(0xffffffff, Math.round(valor))); mexeu = true; };
    const andar = (ini, fim, escalaTrilha) => {
      let o = ini;
      while (o + 8 <= fim) {
        const tam = dv.getUint32(o), nome = String.fromCharCode(dv.getUint8(o + 4), dv.getUint8(o + 5), dv.getUint8(o + 6), dv.getUint8(o + 7));
        if (tam < 8 || o + tam > fim) break;
        const c = o + 8, v1 = dv.getUint8(c) === 1;
        if (nome === "mvhd") { escalaFilme = dv.getUint32(c + (v1 ? 20 : 12)); poe(c + (v1 ? 24 : 16), v1, seg * escalaFilme); }
        else if (nome === "tkhd" && escalaFilme) poe(c + (v1 ? 28 : 20), v1, seg * escalaFilme);
        else if (nome === "mdhd") { const esc = dv.getUint32(c + (v1 ? 20 : 12)); poe(c + (v1 ? 24 : 16), v1, seg * esc); }
        else if (nome === "mehd" && escalaFilme) poe(c + 4, v1, seg * escalaFilme);
        else if (/^(trak|mdia|mvex)$/.test(nome)) andar(c, o + tam, escalaTrilha);
        o += tam;
      }
    };
    andar(8, moovTam);
    if (!mexeu) return blob;
    return new Blob([blob.slice(0, moovIni), buf, blob.slice(moovIni + moovTam)], { type: blob.type });
  }

  // devolve o arquivo que vai ser guardado (o original se for leve; senão a versão reduzida)
  // com marcaDagua o vídeo SEMPRE passa pela conversão (a marca d'água fica gravada na imagem)
  async function preparar(arq, aoProgresso, marca) {
    if (!ehVideo(arq)) return null;
    if (!marca && arq.size <= SEM_REDUZIR) return arq;
    let b;
    try {
      try { b = await converter(arq, aoProgresso, marca); }
      catch (e) { console.warn("conversão direta não deu, usando a gravação", e); b = await reduzir(arq, aoProgresso, marca); }
    }
    catch (e) {
      // não deu para reduzir neste navegador: se o original cabe no limite, guarda ele mesmo (sem perder o vídeo)
      if (!marca && arq.size <= MAX) return arq;
      throw e;
    }
    if (b.size > MAX) throw new Error("Mesmo reduzido, esse vídeo passou de 50 MB. Envie um trecho mais curto.");
    return b;
  }

  // sobe para o bucket e devolve { path, tamanho }
  async function subir(blob, nome, pasta) {
    if (!blob) return null;
    if (blob.size > MAX) throw new Error("Esse vídeo passa de 50 MB, o limite para guardar no painel.");
    const tipo = blob.type || "video/mp4";
    const path = `${pasta || "referencias"}/${new Date().toISOString().slice(0, 10)}-${Date.now().toString(36)}-${limpo(nome)}.${extDoTipo(tipo)}`;
    const { error } = await banco().storage.from(BUCKET).upload(path, blob, { contentType: tipo, cacheControl: "31536000", upsert: false });
    if (error) throw new Error(/exceed|size/i.test(error.message || "") ? "O espaço do painel para vídeos encheu (1 GB do plano grátis). Apague vídeos antigos." : "Não consegui guardar o vídeo no painel: " + (error.message || "erro"));
    // foto de capa leve: a lista da marca mostra a foto e só baixa o vídeo quando ela toca em assistir
    let capa = "";
    if (blob.capa) {
      const pc = path.replace(/\.[^.]+$/, "") + "-capa.jpg";
      const r = await banco().storage.from(BUCKET).upload(pc, blob.capa, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false }).catch(() => ({ error: true }));
      if (!r.error) capa = pc;
    }
    return { path, tamanho: blob.size, ...(capa ? { capa } : {}) };
  }

  async function guardar(arq, { pasta, aoProgresso, marcaDagua: marca } = {}) {
    const b = await preparar(arq, aoProgresso, marca);
    const r = await subir(b, arq.name, pasta);
    return r && b && b.semSom ? { ...r, semSom: true } : r;
  }

  const cacheUrl = new Map();
  async function url(path) {
    if (!path) return "";
    const c = cacheUrl.get(path);
    if (c && c.ate > Date.now()) return c.url;
    const { data, error } = await banco().storage.from(BUCKET).createSignedUrl(path, 3600);
    if (error || !data) return "";
    cacheUrl.set(path, { url: data.signedUrl, ate: Date.now() + 50 * 60 * 1000 });
    if (!/\.jpg$/.test(path)) banco().rpc("contar_video", { p_path: path }).then(() => null, () => null); // freio de 2 GB por mês
    return data.signedUrl;
  }
  // freio do mês: com 2 GB de vídeo, o painel abre os vídeos pelo Drive até virar o mês (poupa o Supabase grátis)
  async function freio() { try { const { data } = await banco().rpc("freio_videos"); return data === true; } catch (e) { return false; } }
  async function baixar(path, nome) {
    const { data, error } = await banco().storage.from(BUCKET).createSignedUrl(path, 600, { download: nome || true });
    if (!error && data) window.open(data.signedUrl, "_blank", "noopener");
  }
  async function apagar(path) {
    if (!path) return;
    try { await banco().storage.from(BUCKET).remove([path]); } catch (e) { /* segue */ }
  }
  // <video data-video-path="..."> dentro da caixa: põe o link assinado
  async function tocarEm(caixa) {
    const els = (caixa || document).querySelectorAll("video[data-video-path]");
    for (const el of els) { if (!el.src) el.src = await url(el.dataset.videoPath); }
  }

  // vídeo enviado antes de o painel guardar vídeos (ou que falhou): ela escolhe o arquivo de novo e ele fica guardado na linha de roteiros
  function escolherVideo() {
    return new Promise((ok) => {
      const i = document.createElement("input"); i.type = "file"; i.accept = "video/*,.mov,.mp4,.m4v,.webm";
      i.style.cssText = "position:fixed;left:-9999px;opacity:0";
      i.addEventListener("change", () => { ok(i.files[0] || null); i.remove(); });
      document.body.appendChild(i); i.click();
    });
  }
  async function anexarAoRoteiro(r, aviso) {
    const arq = await escolherVideo();
    if (!arq) return null;
    if (!ehVideo(arq)) throw new Error("Escolha um arquivo de vídeo.");
    const msg = aviso || (() => {});
    msg("Guardando o vídeo no painel...");
    const g = await guardar(arq, { pasta: "transcricoes", aoProgresso: (p) => msg("Preparando o vídeo para guardar... " + p + "% (deixe a tela aberta)") });
    if (!g) throw new Error("Não consegui guardar o vídeo.");
    const { error } = await banco().from("roteiros").update({ video_path: g.path, video_tamanho: g.tamanho }).eq("id", r.id);
    if (error) { apagar(g.path); throw new Error("Não consegui ligar o vídeo à referência: " + error.message); }
    r.video_path = g.path; r.video_tamanho = g.tamanho;
    return g.path;
  }
  // janela do "vídeo não ficou guardado": pergunta e já guarda (usada pelas capas sem vídeo)
  async function oferecerAnexar(r, aviso, depois) {
    const pergunta = "Esse vídeo foi enviado antes de o painel guardar vídeos, então o arquivo não ficou salvo aqui. Quer escolher o vídeo de novo para ele ficar guardado nesta referência?";
    const sim = window.painelDialogo ? await window.painelDialogo.confirmar(pergunta, { ok: "Escolher o vídeo" }) : true;
    if (!sim) return;
    try { const p = await anexarAoRoteiro(r, aviso); if (p) { aviso && aviso("Vídeo guardado no painel."); if (depois) depois(r); } }
    catch (e) { aviso && aviso(e.message || "Não consegui guardar o vídeo.", true); }
  }

  window.painelVideos = { destravar, ehVideo, preparar, subir, guardar, url, freio, baixar, apagar, tocarEm, converter, reduzir, anexarAoRoteiro, oferecerAnexar };
})();
