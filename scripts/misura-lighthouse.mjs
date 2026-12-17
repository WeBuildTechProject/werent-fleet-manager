// Voti Lighthouse da telefono della compilazione di produzione (studio di design del 17/12/2026, punto 5): serve .output in
// locale con il gestionale finto e fa N giri per pagina, tenendo la mediana. Salva anche due schermate (telefono e computer).
//   PLAYWRIGHT=<cartella> LIGHTHOUSE=<cartella del pacchetto lighthouse> node scripts/misura-lighthouse.mjs <.output> <cartella esiti> [giri]
// I numeri sono del PC, non di Cloudflare: valgono per il confronto prima/dopo sullo stesso PC.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const cartella = path.resolve(process.argv[2] ?? ".output");
const esiti = path.resolve(process.argv[3] ?? "prove-locali/lighthouse");
const GIRI = Number(process.argv[4] ?? 3);
mkdirSync(esiti, { recursive: true });
const PORTA = 3095, FINTO = 8094, SITO = `http://localhost:${PORTA}`;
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
const server = http.createServer(async (req, res) => {
  const u = SITO + req.url;
  const f = statico(u);
  if (f) return manda(res, 200, { "content-type": tipoFile(f), "cache-control": "public, max-age=31536000, immutable" }, readFileSync(f), f);
  const corpo = req.method === "GET" || req.method === "HEAD" ? undefined : await new Promise((ok) => { const p = []; req.on("data", (d) => p.push(d)); req.on("end", () => ok(Buffer.concat(p))); });
  const r = await worker.fetch(new Request(u, { method: req.method, headers: req.headers, body: corpo }), env, { waitUntil() {}, passThroughOnException() {} });
  const h = Object.fromEntries(r.headers);
  delete h["content-encoding"];
  delete h["content-length"];
  manda(res, r.status, h, Buffer.from(await r.arrayBuffer()));
});
await new Promise((ok) => server.listen(PORTA, ok));

const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const q = `da=LIN&dal=${giorno(20)}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00`;
const PORTA_CDP = 9333;
const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORTA_CDP}`] });
const scatta = async (nome, u, opzioni) => {
  const c = await browser.newContext({ locale: "it-IT", ...opzioni });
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
    g.push({ prestazioni: Math.round(r.lhr.categories.performance.score * 100), accessibilita: Math.round(r.lhr.categories.accessibility.score * 100), pratiche: Math.round(r.lhr.categories["best-practices"].score * 100), seo: Math.round(r.lhr.categories.seo.score * 100), lcp: Math.round(a["largest-contentful-paint"].numericValue), cls: Number(a["cumulative-layout-shift"].numericValue.toFixed(3)), tbt: Math.round(a["total-blocking-time"].numericValue), kb: Math.round(a["total-byte-weight"].numericValue / 1024) });
    if (i === 0) console.log(nome, "da guardare:", Object.values(a).filter((x) => x.score !== null && x.score < 1 && ["accessibility", "best-practices", "seo"].some((c) => r.lhr.categories[c].auditRefs.some((y) => y.id === x.id && y.weight > 0))).map((x) => x.id).join(", ") || "niente");
  }
  tutti[nome] = Object.fromEntries(Object.keys(g[0]).map((k) => [k, mediana(g.map((x) => x[k]))]));
  console.log(nome, JSON.stringify(tutti[nome]));
}
writeFileSync(path.join(esiti, "lighthouse.json"), JSON.stringify(tutti, null, 1));
await browser.close();
server.close();
finto.kill();
process.exit(0);
