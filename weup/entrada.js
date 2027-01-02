// WeUp, app privado: login, dados na nuvem, fotos e abertura sem internet.
// O app em si vai criptografado (app.enc). A chave está no banco e só as contas liberadas conseguem ler.
"use strict";
(() => {
  const banco = window.banco, raiz = document.getElementById("app");
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  const T = "weup_docs", visto = {};
  let iniciou = false, ultimo = "", ouvinte = null, buscando = false;
  const limite = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error("demorou")), ms))]);
  const pendentes = () => { try { return new Set(JSON.parse(ls.get("weup:pend")) || []); } catch (e) { return new Set(); } };

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { });

  function limparAparelho() {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith("weup:")) localStorage.removeItem(k); } catch (e) { }
  }

  function aviso(titulo, texto, botao, acao) {
    raiz.innerHTML = '<div class="en"><div class="cx"><h1>We<b>Up</b></h1><p></p><button type="button"></button></div></div>';
    raiz.querySelector("p").textContent = texto; const b = raiz.querySelector("button"); b.textContent = botao; b.onclick = acao;
  }

  function telaEntrar(msg) {
    raiz.innerHTML = `<div class="en"><form novalidate><h1>We<b>Up</b></h1><small>by Mari Bonetto</small>
      <label for="e">E-mail</label><input id="e" type="email" autocomplete="username" autocapitalize="none" required>
      <label for="s">Senha</label><input id="s" type="password" autocomplete="current-password" required>
      <p role="alert" id="m"></p><button type="submit">Entrar</button><button type="button" class="l">Esqueci a senha</button></form></div>`;
    const q = (x) => raiz.querySelector(x), diz = (t) => { q("#m").textContent = t; }; diz(msg || "");
    q("form").onsubmit = async (ev) => {
      ev.preventDefault(); const b = q("button[type=submit]"); b.disabled = true; diz("");
      try {
        const { error } = await banco.auth.signInWithPassword({ email: q("#e").value.trim().toLowerCase(), password: q("#s").value });
        if (error) { diz(error.status === 400 ? "E-mail ou senha não conferem." : "Não consegui entrar agora. Confira a internet e tente de novo."); b.disabled = false; return; }
        await abrir();
      } catch (e) { diz("Não consegui entrar agora. Confira a internet e tente de novo."); b.disabled = false; }
    };
    q(".l").onclick = async () => {
      const email = q("#e").value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(email)) return diz("Escreva o seu e-mail ali em cima e toque de novo.");
      const { error } = await banco.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/financeiro/" });
      diz(error ? "Não consegui mandar o link agora. Tente daqui a pouco." : "Se esse e-mail tiver acesso, chegou um link para criar a senha nova (é a mesma do Finanças). Depois, volte aqui e entre.");
    };
  }

  /* ---------- dados ---------- */
  async function buscar() {
    let q = banco.from(T).select("id,j,t").order("t").limit(1000);
    if (ultimo) q = q.gte("t", new Date(new Date(ultimo).getTime() - 10000).toISOString());
    const { data, error } = await q; if (error) throw error;
    const novos = data.filter((d) => !visto[d.id] || d.t > visto[d.id]);
    for (const d of novos) { visto[d.id] = d.t; if (d.t > ultimo) ultimo = d.t; }
    return novos;
  }
  async function sincronizar(primeira) {
    if (!ouvinte || buscando || (document.hidden && !primeira)) return; buscando = true;
    try {
      const docs = (await limite(buscar(), 12000)).map((d) => ({ id: d.id, data: () => ({ j: JSON.stringify(d.j) }) }));
      ouvinte.ok({ docs, first: !!primeira });
    } catch (e) { ouvinte.erro(e); } finally { buscando = false; }
  }
  const db = {
    doc: (c) => ({
      async set(v) {
        const id = c.split("/")[1];
        const { data, error } = await limite(banco.from(T).upsert({ id, j: JSON.parse(v.j) }).select("t").single(), 12000);
        if (error) throw error; visto[id] = data.t;
      }
    }),
    collection: () => ({ onSnapshot(ok, erro) { ouvinte = { ok, erro }; sincronizar(true); setInterval(sincronizar, 20000); } })
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
  addEventListener("online", () => sincronizar());

  /* ---------- fotos: guardadas em lugar privado, abertas por link que vence ---------- */
  const links = {};
  async function pintarFotos() {
    for (const img of document.querySelectorAll("img[data-foto]:not([src])")) {
      const id = img.dataset.foto;
      if (!links[id] || links[id].ate < Date.now()) links[id] = { ate: Date.now() + 50 * 60000, p: banco.storage.from("weup").createSignedUrl(id, 3600).then((r) => r.data && r.data.signedUrl) };
      try { const u = await links[id].p; if (u) img.src = u; else delete links[id]; } catch (e) { delete links[id]; }
    }
  }
  const fotos = {
    async upload(blob, pasta) {
      const id = (pasta || "") + crypto.randomUUID() + ".jpg"; const { error } = await banco.storage.from("weup").upload(id, blob, { contentType: "image/jpeg" });
      if (error) throw new Error("Não consegui salvar a foto. Confira a internet e tente de novo."); return { id };
    }
  };
  async function sair() { try { await banco.auth.signOut({ scope: "local" }); } catch (e) { } limparAparelho(); location.reload(); }

  async function fn(corpo) {
    const { data } = await banco.auth.getSession(); if (!data.session) throw new Error("Entre de novo no WeUp.");
    let r; try { r = await limite(fetch(window.BANCO_URL + "/functions/v1/weup", { method: "POST", headers: { "Content-Type": "application/json", apikey: window.BANCO_CHAVE, Authorization: "Bearer " + data.session.access_token }, body: JSON.stringify(corpo) }), 60000); } catch (e) { throw new Error("Sem conexão agora. Tente de novo."); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Algo deu errado. Tente de novo."); return j;
  } // const fn =
  window.weup = { use: async (n) => { if (n === "db") return db; throw new Error("sem " + n); }, fotos, pintarFotos, sair, fn, eu: ls.get("weup:eu") };

  /* ---------- versão nova: o celular deixa o app aberto na memória, então ele confere ao voltar e a cada 5 min ---------- */
  let aberta = null, nova = false, vendo = false;
  const igual = (x, y) => { if (x.byteLength !== y.byteLength) return false; const a = new Uint8Array(x), b = new Uint8Array(y); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  async function conferirVersao() {
    if (!aberta || nova || vendo || document.hidden) return; vendo = true;
    try { const r = await fetch("app.enc"); if (r.ok) nova = !igual(await r.arrayBuffer(), aberta); } catch (e) { } finally { vendo = false; } trocar();
  }
  // só recarrega sem janela aberta, sem campo em uso e com tudo salvo
  function trocar() {
    if (!nova || document.hidden || document.querySelector("#modal .sheet") || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "") || pendentes().size) return;
    nova = false; location.reload();
  }
  document.addEventListener("visibilitychange", conferirVersao); addEventListener("pageshow", conferirVersao);
  setInterval(conferirVersao, 300000); setInterval(trocar, 2000);

  /* ---------- abrir ---------- */
  async function iniciarApp(chave) {
    if (iniciou) return;
    const r = await fetch("app.enc"); if (!r.ok) throw new Error("app"); const b = await r.arrayBuffer();
    const k = await crypto.subtle.importKey("raw", new Uint8Array(chave.match(/../g).map((x) => parseInt(x, 16))), "AES-GCM", false, ["decrypt"]);
    const app = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, k, b.slice(12))));
    iniciou = true; aberta = b;
    const st = document.createElement("style"); st.textContent = app.css; document.head.appendChild(st);
    const sc = document.createElement("script"); sc.textContent = app.js; document.body.appendChild(sc);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  }
  async function abrir() {
    const guardada = ls.get("weup:chave");
    try {
      const { data, error } = await limite(banco.auth.getSession(), guardada ? 3500 : 15000);
      if (!data.session) {
        if (error && guardada) throw error;                                   // sem internet para renovar o login
        if (navigator.onLine === false && guardada) throw new Error("offline");
        return telaEntrar();
      }
      const [c, p] = await limite(Promise.all([banco.from("weup_chave").select("chave").maybeSingle(), banco.rpc("weup_perfil")]), guardada ? 3500 : 15000);
      if (c.error || p.error) throw c.error || p.error;
      if (!c.data) { limparAparelho(); return aviso("", "Este e-mail não tem acesso ao WeUp.", "Entrar com outro e-mail", sair); }
      // traz a versão da nuvem antes de abrir, para um aparelho novo nunca gravar vazio por cima
      const pend = pendentes();
      for (const d of await limite(buscar(), guardada ? 4000 : 15000)) if (!pend.has(d.id)) ls.set("weup:d:" + d.id, JSON.stringify(d.j));
      ls.set("weup:eu", p.data); window.weup.eu = p.data;
      if (!ls.get("weup:ui")) ls.set("weup:ui", JSON.stringify({ who: p.data }));
      ls.set("weup:chave", c.data.chave);
      await iniciarApp(c.data.chave);
    } catch (e) {
      for (const k in visto) delete visto[k]; ultimo = "";
      try { if (!guardada) throw e; await iniciarApp(guardada); }
      catch (e2) { aviso("", "Não consegui abrir agora. Confira a internet.", "Tentar de novo", () => location.reload()); }
    }
  }
  if (!banco) aviso("", "Não consegui abrir agora. Confira a internet.", "Tentar de novo", () => location.reload()); else abrir();
})();
