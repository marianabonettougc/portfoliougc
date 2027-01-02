// Abre e fecha o app do WeUp (weup/app.enc). A chave fica só no banco (weup_chave), nunca em arquivo.
// Uso: WEUP_CHAVE=... node ferramentas/weup-cripto.mjs abrir app.json   |   ... fechar app.json
import { readFileSync, writeFileSync } from "node:fs";
import { webcrypto as c } from "node:crypto";
// Receitas (textos e fotos): acrescente receitas.enc no fim. Ex.: ... abrir receitas.bin receitas.enc
const [acao, arq, qual = "app.enc"] = process.argv.slice(2), enc = new URL("../weup/" + qual, import.meta.url);
const k = await c.subtle.importKey("raw", Buffer.from(process.env.WEUP_CHAVE, "hex"), "AES-GCM", false, ["encrypt", "decrypt"]);
if (acao === "abrir") { const b = readFileSync(enc); writeFileSync(arq, Buffer.from(await c.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, k, b.subarray(12)))); }
else if (acao === "fechar") { const iv = c.getRandomValues(new Uint8Array(12)); writeFileSync(enc, Buffer.concat([iv, Buffer.from(await c.subtle.encrypt({ name: "AES-GCM", iv }, k, readFileSync(arq)))])); }
