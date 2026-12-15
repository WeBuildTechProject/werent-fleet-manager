// Prova dell'ingresso dell'anteprima sulla COMPILAZIONE vera (revisione del 14/12/2026, punto ALTO).
// Uso (dopo `npm run build` e la riscrittura della configurazione fatta da deploy/pubblica-anteprima-auto.ps1):
//   node scripts/prova-ingresso-anteprima.mjs [cartella .output]
// La lancia lo script di pubblicazione dell'anteprima prima del deploy: se un controllo non torna esce con 1 e non si
// pubblica niente. Carica `.output/server/index.mjs` (il Worker generato da nitro) e lo chiama come farebbe Cloudflare,
// con un collegamento ai file finto che conta le chiamate. Nessuna chiamata vera: il gestionale è finto (dati inventati).
//
// Controlla:
// 1. la configurazione riscritta: collegamento dei file ASSETS_ANTEPRIMA, run_worker_first, log spenti, ANTEPRIMA=1,
//    ingresso deploy/ingresso-anteprima.mjs (si carica quello, come farebbe Cloudflare);
// 2. senza accesso: /, /llms.txt, un file vero di /img, /assets e /font → 302 all'accesso del gestionale, mai 200, e il
//    collegamento ai file mai chiamato, e ogni risposta «private, no-store» (mai «public»/«immutable», che nitro mette su
//    /assets/**: il browser terrebbe il rimando per un anno); senza chiave API → 403 «anteprima-riservata»;
// 3. indirizzo dell'anteprima senza ANTEPRIMA=1 → cancello acceso lo stesso;
// 4. con l'accesso (gettone firmato da una chiave finta) i file arrivano, con noindex e no-store;
// 5. controprova: con il nome predefinito ASSETS (quello del sito vero) nitro serve i file da solo, prima del cancello.
//    È il motivo per cui nell'anteprima il collegamento ha un altro nome.
// 6. (revisione del 14/12/2026, secondo giro) intestazioni di sicurezza minime anche sulle risposte che nitro dà prima di
//    src/server.ts (400 su «/%»): noindex, nosniff, frame-ancestors; e su tutte quelle senza accesso.
// 7. (revisione del 15/12/2026) con l'accesso, nelle pagine ogni script ha il nonce della CSP, diverso a ogni richiesta.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { controllaNonce } from "./prova-nonce.mjs";

const OUT = path.resolve(process.argv[2] ?? ".output");
const NOME_COLLEGAMENTO = "ASSETS_ANTEPRIMA";
const HOST = "anteprima.werentsrl.com";
const ACCESSO = "https://gestionale.werentsrl.com/anteprima-accesso";

let errori = 0;
const ok = (cond, testo) => {
  console.log(`${cond ? "ok  " : "NO  "} ${testo}`);
  if (!cond) errori++;
};

// --- 1. configurazione riscritta
const conf = JSON.parse(readFileSync(path.join(OUT, "server", "wrangler.json"), "utf8"));
ok(conf.assets?.binding === NOME_COLLEGAMENTO, `collegamento dei file = ${NOME_COLLEGAMENTO} (è ${conf.assets?.binding})`);
ok(conf.assets?.run_worker_first === true, "assets.run_worker_first = true");
ok(conf.observability?.enabled === false, "observability.enabled = false (niente log delle richieste)");
ok(conf.vars?.ANTEPRIMA === "1", "vars.ANTEPRIMA = 1");
ok(conf.main === "ingresso-anteprima.mjs", `main = ingresso-anteprima.mjs (è ${conf.main})`);
const sicurezzaMinima = (r) =>
  (r.headers.get("x-robots-tag") ?? "").includes("noindex") &&
  r.headers.get("x-content-type-options") === "nosniff" &&
  /frame-ancestors 'self'/.test(r.headers.get("content-security-policy") ?? "");
const nienteCache = (r) => {
  const cc = r.headers.get("cache-control") ?? "";
  return /no-store/.test(cc) && !/public|immutable/.test(cc);
};

// --- file veri della compilazione
const PUB = path.join(OUT, "public");
function primoFile(cartella, filtro = () => true) {
  const dir = path.join(PUB, cartella);
  const trova = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = `${rel}/${e.name}`;
      if (e.isDirectory()) {
        const x = trova(path.join(d, e.name), r);
        if (x) return x;
      } else if (filtro(e.name)) return r;
    }
    return null;
  };
  return trova(dir, `/${cartella}`);
}
const percorsi = [
  "/",
  "/llms.txt",
  primoFile("img", (n) => /\.(jpe?g|png|webp|avif|svg)$/i.test(n)),
  primoFile("assets", (n) => n.endsWith(".js")),
  primoFile("font", (n) => n.endsWith(".woff2")),
  "/favicon.ico",
];
ok(percorsi.every(Boolean), `file veri trovati: ${percorsi.join(" ")}`);

// --- ambiente come nel Worker: le variabili in process.env (nodejs_compat), i collegamenti in env
const varsBase = { ...conf.vars, WERENT_API_KEY: "chiave-sito-finta" };
function impostaVariabili(v) {
  for (const k of ["ANTEPRIMA", "WERENT_API_URL", "WERENT_API_KEY", "SITE_URL"]) delete process.env[k];
  for (const [k, val] of Object.entries(v)) if (typeof val === "string") process.env[k] = val;
}
function collegamentoFinto() {
  const chiamate = [];
  return {
    chiamate,
    fetch: async (req) => {
      chiamate.push(new URL(req.url).pathname);
      const p = new URL(req.url).pathname;
      if (p === "/") return new Response("non trovato", { status: 404 });
      return new Response(`file ${p}`, {
        status: 200,
        headers: { "content-type": "application/octet-stream", "cache-control": "public, max-age=31536000, immutable" },
      });
    },
  };
}
const ctx = { waitUntil() {}, passThroughOnException() {} };

impostaVariabili(varsBase);
const worker = (await import(pathToFileURL(path.join(OUT, "server", conf.main)).href)).default;
const chiama = (p, env, headers = {}) => worker.fetch(new Request(`https://${HOST}${p}`, { headers }), env, ctx);

// --- 2. senza accesso
{
  const files = collegamentoFinto();
  const env = { [NOME_COLLEGAMENTO]: files };
  for (const p of percorsi.filter(Boolean)) {
    const r = await chiama(p, env);
    const loc = r.headers.get("location") ?? "";
    ok(r.status === 302 && loc.startsWith(ACCESSO), `senza accesso ${p} → ${r.status} ${loc.slice(0, 60)}`);
    ok(nienteCache(r), `senza accesso ${p}: cache-control «${r.headers.get("cache-control")}»`);
    ok(sicurezzaMinima(r), `senza accesso ${p}: noindex, nosniff e frame-ancestors`);
  }
  ok(files.chiamate.length === 0, `collegamento ai file mai chiamato senza accesso (${files.chiamate.length} chiamate)`);

  impostaVariabili({ ...varsBase, WERENT_API_KEY: "" });
  for (const p of ["/", "/llms.txt"]) {
    const r = await chiama(p, env);
    const corpo = await r.text();
    ok(r.status === 403 && corpo.includes("anteprima-riservata"), `senza chiave API ${p} → ${r.status} anteprima-riservata`);
  }
  ok(files.chiamate.length === 0, "collegamento ai file mai chiamato senza chiave API");
}

// --- 3. indirizzo dell'anteprima senza ANTEPRIMA=1
{
  const { ANTEPRIMA: _tolta, ...senza } = varsBase;
  impostaVariabili(senza);
  const files = collegamentoFinto();
  for (const p of ["/", "/llms.txt"]) {
    const r = await chiama(p, { [NOME_COLLEGAMENTO]: files });
    ok(r.status === 302 && (r.headers.get("location") ?? "").startsWith(ACCESSO), `host dell'anteprima senza ANTEPRIMA ${p} → ${r.status}`);
  }
  ok(files.chiamate.length === 0, "collegamento ai file mai chiamato (host senza ANTEPRIMA)");
}

// --- 4. con l'accesso: gestionale finto, gettone firmato da una chiave finta
{
  impostaVariabili(varsBase);
  const b64url = (dati) => {
    const byte = typeof dati === "string" ? new TextEncoder().encode(dati) : dati;
    let bin = "";
    for (const b of byte) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const coppia = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", coppia.publicKey);
  const ora = Math.floor(Date.now() / 1000);
  const h = b64url(JSON.stringify({ alg: "EdDSA", typ: "JWT", kid: "prova" }));
  const c = b64url(
    JSON.stringify({ iss: "https://gestionale.werentsrl.com", aud: "anteprima", sub: "u-prova", name: "Prova", iat: ora, exp: ora + 3600, jti: "prova" }),
  );
  const s = b64url(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, coppia.privateKey, new TextEncoder().encode(`${h}.${c}`))));
  const fetchVero = globalThis.fetch;
  let inPagina = false;
  globalThis.fetch = async (input) => {
    const u = String(input instanceof Request ? input.url : input);
    if (u.endsWith("/api/public/v1/anteprima/chiave")) return Response.json({ keys: [{ ...jwk, kid: "prova", use: "sig", alg: "EdDSA" }] });
    if (u.includes("/api/public/v1/anteprima/verifica")) return Response.json({ attivo: true });
    // Il catalogo per le pagine del punto 7: il gestionale «non risponde», le pagine devono uscire lo stesso.
    if (u.includes("/api/public/v1/") && inPagina) return Response.json({ error: "prova" }, { status: 503 });
    throw new Error(`chiamata inattesa nella prova: ${u}`);
  };
  try {
    const files = collegamentoFinto();
    for (const p of percorsi.filter((x) => x && x !== "/")) {
      const r = await chiama(p, { [NOME_COLLEGAMENTO]: files }, { cookie: `__Host-anteprima=${h}.${c}.${s}` });
      ok(
        r.status === 200 && (r.headers.get("x-robots-tag") ?? "").includes("noindex") && nienteCache(r),
        `con l'accesso ${p} → ${r.status}, noindex, ${r.headers.get("cache-control")}`,
      );
    }
    ok(files.chiamate.length === percorsi.filter((x) => x && x !== "/").length, `file serviti dopo il cancello (${files.chiamate.length})`);

    // --- 7. nonce delle pagine, viste con l'accesso
    inPagina = true;
    const esiti = await controllaNonce(async (p) => {
      const r = await chiama(p, { [NOME_COLLEGAMENTO]: files }, { cookie: `__Host-anteprima=${h}.${c}.${s}` });
      return { stato: r.status, csp: r.headers.get("content-security-policy"), html: await r.text() };
    });
    for (const e of esiti) ok(e.ok, e.testo);
  } finally {
    globalThis.fetch = fetchVero;
  }
}

// --- 6. risposte che nitro dà prima di src/server.ts (indirizzi malformati): stesse intestazioni minime
{
  impostaVariabili(varsBase);
  const files = collegamentoFinto();
  for (const p of ["/%", "/%zz", "/a/%E0%A4%A"]) {
    const r = await chiama(p, { [NOME_COLLEGAMENTO]: files });
    ok(r.status >= 300 && r.status !== 304, `indirizzo malformato ${p} → ${r.status} (mai 2xx)`);
    ok(sicurezzaMinima(r), `indirizzo malformato ${p}: noindex, nosniff e frame-ancestors (${r.headers.get("content-security-policy")})`);
    ok(nienteCache(r), `indirizzo malformato ${p}: «private, no-store»`);
  }
  ok(files.chiamate.length === 0, "collegamento ai file mai chiamato con indirizzi malformati");
}

// --- 5. controprova: con il nome predefinito ASSETS nitro serve i file prima del cancello
{
  impostaVariabili(varsBase);
  const files = collegamentoFinto();
  const r = await chiama("/llms.txt", { ASSETS: files });
  ok(
    r.status === 200 && files.chiamate.length === 1,
    `controprova: con ASSETS nitro serve /llms.txt da solo (${r.status}): per questo nell'anteprima il nome è ${NOME_COLLEGAMENTO}`,
  );
}

if (errori) {
  console.log(`PROVA DELL'INGRESSO NON RIUSCITA: ${errori} controlli falliti.`);
  process.exit(1);
}
console.log("PROVA DELL'INGRESSO RIUSCITA.");
process.exit(0);
