/* =========================================================
   Aba #md do painel: o CRM da MD (js/md-crm.js) com o login da Mari.
   Monta na primeira vez que a aba abre e atualiza quando ela volta para a aba.
   O link das influencers e da agência (/md/) usa a mesma tela.
   ========================================================= */
(function () {
  const ABA = "md";
  let crm = null;
  async function api(acao, corpo = {}) {
    const { data } = await window.banco.auth.getSession();
    const h = { "Content-Type": "application/json", apikey: window.BANCO_CHAVE };
    if (data?.session) h.Authorization = "Bearer " + data.session.access_token;
    const r = await fetch(window.BANCO_URL + "/functions/v1/md-marketplaces", { method: "POST", headers: h, body: JSON.stringify({ acao, ...corpo }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) { const e = new Error(j.error || "Não deu certo agora. Tente de novo."); e.status = r.status; throw e; }
    return j;
  }
  function abrir() {
    const sec = document.getElementById("aba-md");
    if (!sec) return;
    if (crm) { crm.recarregar().catch(() => null); return; }
    crm = window.MDCRM.montar(sec, { api, semTitulo: true });
    crm.pronto.catch((e) => {
      sec.innerHTML = `<div class="mdc"><div class="mdc-vazio">Não deu para abrir agora: ${String(e.message || e).replace(/</g, "&lt;")}<br><button class="mdc-btn" style="margin-top:12px" type="button">Tentar de novo</button></div></div>`;
      sec.querySelector("button").onclick = () => { crm = null; abrir(); };
    });
  }
  document.addEventListener("painel:aba", (e) => { if (e.detail === ABA) abrir(); });
  document.addEventListener("visibilitychange", () => { if (crm && document.visibilityState === "visible" && !document.getElementById("aba-md")?.hidden) crm.recarregar().catch(() => null); });
  if (location.hash === "#" + ABA) setTimeout(abrir, 0);
})();
