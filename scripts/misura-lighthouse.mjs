// Voti Lighthouse da telefono della compilazione di produzione (studio di design del 17/12/2026, punto 5): serve .output in
// locale con il gestionale finto e fa N giri per pagina, tenendo la mediana. Salva anche due schermate (telefono e computer).
//   PLAYWRIGHT=<cartella> LIGHTHOUSE=<cartella del pacchetto lighthouse> node scripts/misura-lighthouse.mjs <.output> <cartella esiti> [giri]
// I numeri sono del PC, non di Cloudflare: valgono per il confronto prima/dopo sullo stesso PC.
// Il server locale parla HTTP/2 come Cloudflare (certificato finto, creato al momento con openssl): con HTTP/1.1 la stima di Lighthouse
// mette in fila i file e gonfia l'LCP. «lcp» è la stima di Lighthouse; «lcpVero» e «fcpVero» si misurano con rete e processore rallentati davvero.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http2 from "node:http2";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const cartella = path.resolve(process.argv[2] ?? ".output");
const esiti = path.resolve(process.argv[3] ?? "prove-locali/lighthouse");
const GIRI = Number(process.argv[4] ?? 3);
mkdirSync(esiti, { recursive: true });
const PORTA = 3095, FINTO = 8094, SITO = `https://localhost:${PORTA}`;
const importa = (d, f) => import(pathToFileURL(path.join(d, f)).href);
const { chromium } = await importa(process.env.PLAYWRIGHT, "index.mjs");
const lighthouse = (await importa(process.env.LIGHTHOUSE, "core/index.js")).default;

const finto = spawn(process.execPath, [path.resolve(import.meta.dirname, "gestionale-finto.mjs")], { env: { ...process.env, PORT_FINTO: String(FINTO), SITO_URL: SITO, WERENT_API_KEY: "wr_prova_chiave-finta" }, stdio: "ignore" });
process.on("exit", () => finto.kill());
for (let i = 0; ; i++) {
  if (await fetch(`http://localhost:${FINTO}/__prova/stato`).then(() => true, () => false)) break;
  if (i > 40) throw new Error("il gestionale finto non parte");
  await new Promise((f) => setTimeout(f, 250));
}
Object.assign(process.env, { SITE_URL: SITO, ANTEPRIMA: "0", WERENT_API_URL: `http://localhost:${FINTO}`, WERENT_API_KEY: "wr_prova_chiave-finta" });
const worker = (await importa(cartella, "server/index.mjs")).default;
const pubblici = path.join(cartella, "public");
const TIPI = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".ico": "image/x-icon", ".json": "application/json", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
const statico = (u) => {
  const f = path.join(pubblici, decodeURIComponent(new URL(u).pathname));
  return f.startsWith(pubblici) && existsSync(f) && statSync(f).isFile() ? f : null;
};
const tipoFile = (f) => TIPI[path.extname(f)] ?? "application/octet-stream";
const env = { ASSETS: { fetch: async (r) => { const f = statico(r.url); return f ? new Response(readFileSync(f), { headers: { "content-type": tipoFile(f) } }) : new Response("non trovato", { status: 404 }); } } };
const compressi = new Map();
/** Come Cloudflare: testi in brotli, file con impronta in cache per un anno. */
const manda = (res, stato, h, corpo, chiave) => {
  const testo = /text|javascript|json|svg|manifest/.test(h["content-type"] ?? "");
  let b = corpo;
  if (testo && corpo.length > 500) {
    b = (chiave && compressi.get(chiave)) || brotliCompressSync(corpo, { params: { [constants.BROTLI_PARAM_QUALITY]: chiave ? 9 : 4 } });
    if (chiave) compressi.set(chiave, b);
    h["content-encoding"] = "br";
  }
  res.writeHead(stato, h);
  res.end(b);
};
const chiavi = mkdtempSync(path.join(os.tmpdir(), "werent-misura-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=localhost", "-keyout", "chiave.pem", "-out", "cert.pem"], { cwd: chiavi, stdio: "ignore", env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
const server = http2.createSecureServer({ key: readFileSync(path.join(chiavi, "chiave.pem")), cert: readFileSync(path.join(chiavi, "cert.pem")), allowHTTP1: true }, async (req, res) => {
  const u = SITO + req.url;
  const f = statico(u);
  if (f) return manda(res, 200, { "content-type": tipoFile(f), "cache-control": "public, max-age=31536000, immutable" }, readFileSync(f), f);
  const corpo = req.method === "GET" || req.method === "HEAD" ? undefined : await new Promise((ok) => { const p = []; req.on("data", (d) => p.push(d)); req.on("end", () => ok(Buffer.concat(p))); });
  const r = await worker.fetch(new Request(u, { method: req.method, headers: Object.fromEntries(Object.entries(req.headers).filter(([k]) => !k.startsWith(":"))), body: corpo }), env, { waitUntil() {}, passThroughOnException() {} });
  const h = Object.fromEntries(r.headers);
  delete h["content-encoding"];
  delete h["content-length"];
  for (const k of ["connection", "keep-alive", "transfer-encoding"]) delete h[k];
  manda(res, r.status, h, Buffer.from(await r.arrayBuffer()));
});
await new Promise((ok) => server.listen(PORTA, ok));

const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const q = `da=LIN&dal=${giorno(20)}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00`;
const PORTA_CDP = 9333;
const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORTA_CDP}`, "--ignore-certificate-errors"] });
const scatta = async (nome, u, opzioni) => {
  const c = await browser.newContext({ locale: "it-IT", ignoreHTTPSErrors: true, ...opzioni });
  const p = await c.newPage();
  await p.goto(SITO + u, { waitUntil: "networkidle" });
  // Banner dei cookie: «Solo necessari» (il primo pulsante apre solo le scelte).
  const b = p.locator(".banner-cookie .btn--primario").first();
  if (await b.count()) await b.click();
  await p.locator(".banner-cookie").waitFor({ state: "detached", timeout: 5000 }).catch(() => console.log(nome, "banner ancora aperto"));
  if (u.includes("/prenota/auto")) await p.screenshot({ path: path.join(esiti, `${nome}-intera.png`), fullPage: true });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(esiti, `${nome}.png`) });
  const cat = await p.evaluate(() => ({ larga: document.documentElement.scrollWidth > innerWidth + 1, inVista: [...document.querySelectorAll(".elenco-auto .auto")].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).length, altezza: Math.round(document.querySelector(".elenco-auto .auto")?.getBoundingClientRect().height ?? 0), wa: document.querySelector(".wa-fisso")?.href ?? null, primaCat: new URL(location.href).pathname }));
  await c.close();
  return cat;
};
const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const PC = { viewport: { width: 1440, height: 900 } };
const cfg = await fetch(`http://localhost:${FINTO}/api/public/v1/config`, { headers: { authorization: "Bearer wr_prova_chiave-finta", "x-api-key": "wr_prova_chiave-finta" } }).then((r) => r.json()).catch(() => null);
const cat = cfg?.categories?.find((c) => !c.isCommercial)?.id;
const PAGINE = [["home", "/"], ["auto", `/prenota/auto?${q}`], ...(cat ? [["protezione", `/prenota/protezione?${q}&cat=${cat}`], ["dati", `/prenota/dati?${q}&cat=${cat}&prot=${cfg.protections?.[0]?.id ?? ""}`]] : [])];
for (const [nome, u] of PAGINE) {
  console.log(nome, "telefono", JSON.stringify(await scatta(`${nome}-390`, u, TEL)));
  console.log(nome, "computer", JSON.stringify(await scatta(`${nome}-1440`, u, PC)));
}
console.log("auto 320", JSON.stringify(await scatta("auto-320", PAGINE[1][1], { ...TEL, viewport: { width: 320, height: 640 } })));
console.log("auto arabo", JSON.stringify(await scatta("auto-390-ar", `/ar${PAGINE[1][1]}`, TEL)));
console.log("auto russo", JSON.stringify(await scatta("auto-390-ru", `/ru${PAGINE[1][1]}`, TEL)));
const mediana = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const tutti = {};
for (const [nome, u] of PAGINE) {
  const g = [];
  for (let i = 0; i < GIRI; i++) {
    const r = await lighthouse(SITO + u, { port: PORTA_CDP, output: "json", logLevel: "error", onlyCategories: ["performance", "accessibility", "best-practices", "seo"] });
    const a = r.lhr.audits;
    const v = (await lighthouse(SITO + u, { port: PORTA_CDP, output: "json", logLevel: "error", onlyCategories: ["performance"], throttlingMethod: "devtools" })).lhr;
    g.push({ prestazioni: Math.round(r.lhr.categories.performance.score * 100), accessibilita: Math.round(r.lhr.categories.accessibility.score * 100), pratiche: Math.round(r.lhr.categories["best-practices"].score * 100), seo: Math.round(r.lhr.categories.seo.score * 100), lcp: Math.round(a["largest-contentful-paint"].numericValue), cls: Number(a["cumulative-layout-shift"].numericValue.toFixed(3)), lcpVero: Math.round(v.audits["largest-contentful-paint"].numericValue), fcpVero: Math.round(v.audits["first-contentful-paint"].numericValue), prestazioniVere: Math.round(v.categories.performance.score * 100), tbt: Math.round(a["total-blocking-time"].numericValue), js: Math.round(a["network-requests"].details.items.filter((x) => x.resourceType === "Script").reduce((n, x) => n + x.transferSize, 0) / 1024), kb: Math.round(a["total-byte-weight"].numericValue / 1024) });
    if (i === 0) writeFileSync(path.join(esiti, `${nome}-lhr.json`), JSON.stringify(r.lhr));
    if (i === 0) console.log(nome, "da guardare:", Object.values(a).filter((x) => x.score !== null && x.score < 1 && ["accessibility", "best-practices", "seo"].some((c) => r.lhr.categories[c].auditRefs.some((y) => y.id === x.id && y.weight > 0))).map((x) => x.id).join(", ") || "niente");
  }
  tutti[nome] = Object.fromEntries(Object.keys(g[0]).map((k) => [k, mediana(g.map((x) => x[k]))]));
  console.log(nome, JSON.stringify(tutti[nome]));
}
writeFileSync(path.join(esiti, "lighthouse.json"), JSON.stringify(tutti, null, 1));
// Limiti dello studio di design (punto 5), approvati il 17/12/2026: se uno è superato lo script esce con 1 e non si pubblica.
// Le pagine della prenotazione sono escluse apposta dai motori di ricerca: lì il voto SEO non si guarda. L'INP si legge dai visitatori veri.
const fuori = Object.entries(tutti).flatMap(([nome, v]) => [
  ...["prestazioni", "accessibilita", "pratiche", ...(nome === "home" ? ["seo"] : [])].filter((k) => v[k] < 95).map((k) => `${nome}: ${k} ${v[k]}, almeno 95`),
  ...(v.lcpVero >= 2000 ? [`${nome}: contenuto visibile in ${v.lcpVero} ms, meno di 2000`] : []),
  ...(v.cls >= 0.05 ? [`${nome}: spostamenti ${v.cls}, meno di 0,05`] : []),
  ...(v.js >= 200 ? [`${nome}: ${v.js} KB di JavaScript, meno di 200`] : []),
]);
// Il limite di 95 è sul voto normale di Lighthouse (rete lenta simulata); con rete e processore rallentati davvero il voto è più severo: si
// scrive sempre, così il confronto è completo.
for (const [nome, v] of Object.entries(tutti)) console.log(`${nome}: voto ${v.prestazioni} (rallentato davvero ${v.prestazioniVere}), contenuto visibile ${v.lcpVero} ms (stima di Lighthouse ${v.lcp} ms)`);
console.log(fuori.length ? `LIMITI SUPERATI\n${fuori.join("\n")}` : "Tutti i limiti rispettati");
await browser.close();
server.close();
finto.kill();
process.exit(fuori.length ? 1 : 0);
