// Peso del primo caricamento (16/12/2026): JS, CSS, immagini e font scaricati da una pagina, misurati sulla compilazione
// di produzione (.output) servita in locale con il gestionale finto. Compresso = brotli (come Cloudflare) e gzip.
//   PLAYWRIGHT=<cartella di playwright> node scripts/peso-pagine.mjs [.output] [larghezza]
import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const cartella = path.resolve(process.argv[2] ?? ".output");
const LARGHEZZA = Number(process.argv[3] ?? 390);
const PORTA = 3095;
const FINTO = 8094;
const SITO = `http://localhost:${PORTA}`;
const { chromium } = process.env.PLAYWRIGHT
  ? await import(pathToFileURL(path.join(process.env.PLAYWRIGHT, "index.mjs")).href)
  : await import("playwright");

const finto = spawn(process.execPath, [path.resolve(import.meta.dirname, "gestionale-finto.mjs")], {
  env: { ...process.env, PORT_FINTO: String(FINTO), SITO_URL: SITO, WERENT_API_KEY: "wr_prova_chiave-finta" },
  stdio: "ignore",
});
process.on("exit", () => finto.kill());
for (let i = 0; ; i++) {
  try {
    await fetch(`http://localhost:${FINTO}/__prova/stato`);
    break;
  } catch {
    if (i > 40) throw new Error("il gestionale finto non parte");
    await new Promise((f) => setTimeout(f, 250));
  }
}
Object.assign(process.env, { SITE_URL: SITO, ANTEPRIMA: "0", WERENT_API_URL: `http://localhost:${FINTO}`, WERENT_API_KEY: "wr_prova_chiave-finta" });
const worker = (await import(pathToFileURL(path.join(cartella, "server", "index.mjs")).href)).default;
const pubblici = path.join(cartella, "public");
const TIPI = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".ico": "image/x-icon", ".json": "application/json", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
const statico = (u) => {
  const f = path.join(pubblici, decodeURIComponent(new URL(u).pathname));
  return f.startsWith(pubblici) && existsSync(f) && statSync(f).isFile() ? f : null;
};
const env = {
  ASSETS: {
    fetch: async (r) => {
      const f = statico(r.url);
      return f ? new Response(readFileSync(f), { headers: { "content-type": TIPI[path.extname(f)] ?? "application/octet-stream" } }) : new Response("non trovato", { status: 404 });
    },
  },
};
const server = http.createServer(async (req, res) => {
  const u = SITO + req.url;
  const f = statico(u);
  if (f) {
    res.writeHead(200, { "content-type": TIPI[path.extname(f)] ?? "application/octet-stream" });
    return res.end(readFileSync(f));
  }
  const corpo = req.method === "GET" || req.method === "HEAD" ? undefined : await new Promise((ok) => { const p = []; req.on("data", (d) => p.push(d)); req.on("end", () => ok(Buffer.concat(p))); });
  const r = await worker.fetch(new Request(u, { method: req.method, headers: req.headers, body: corpo }), env, { waitUntil() {}, passThroughOnException() {} });
  const h = Object.fromEntries(r.headers);
  delete h["content-encoding"];
  delete h["content-length"];
  res.writeHead(r.status, h);
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((ok) => server.listen(PORTA, ok));

const giorno = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const PAGINE = [["home", "/"], ["auto", `/prenota/auto?da=CAG&dal=${giorno(20)}&oraDal=10:00&al=${giorno(23)}&oraAl=10:00`]];
const tipo = (url, ct) => {
  const e = path.extname(new URL(url).pathname).toLowerCase();
  if (e === ".js" || e === ".mjs" || /javascript/.test(ct)) return "JS";
  if (e === ".css" || /css/.test(ct)) return "CSS";
  if (e === ".woff2" || e === ".woff" || /font/.test(ct)) return "font";
  if (/image/.test(ct) || [".png", ".jpg", ".webp", ".avif", ".svg", ".ico"].includes(e)) return "immagini";
  if (/html/.test(ct)) return "HTML";
  return "altro";
};
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
const browser = await chromium.launch();
for (const [nome, p] of PAGINE) {
  const ctx = await browser.newContext({ viewport: { width: LARGHEZZA, height: 900 }, isMobile: LARGHEZZA < 600 });
  const page = await ctx.newPage();
  const risposte = [];
  page.on("response", (r) => risposte.push(r));
  await page.goto(SITO + p, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const somme = {};
  const grandi = [];
  for (const r of risposte) {
    if (!r.url().startsWith(SITO) || r.status() !== 200) continue;
    const corpo = await r.body().catch(() => null);
    if (!corpo) continue;
    const t = tipo(r.url(), r.headers()["content-type"] ?? "");
    const giaCompresso = t === "font" || (t === "immagini" && !/svg/.test(r.headers()["content-type"] ?? ""));
    const br = giaCompresso ? corpo.length : brotliCompressSync(corpo, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
    const gz = giaCompresso ? corpo.length : gzipSync(corpo, { level: 9 }).length;
    const s = (somme[t] ??= { n: 0, crudo: 0, br: 0, gz: 0 });
    s.n++;
    s.crudo += corpo.length;
    s.br += br;
    s.gz += gz;
    grandi.push([br, t, new URL(r.url()).pathname]);
  }
  console.log(`\n${nome} (${p.split("?")[0]}, ${LARGHEZZA} px): primo caricamento, senza consenso ai cookie`);
  let tot = { crudo: 0, br: 0, gz: 0 };
  for (const [t, s] of Object.entries(somme).sort()) {
    console.log(`  ${t.padEnd(9)} ${String(s.n).padStart(3)} file  ${kb(s.crudo).padStart(10)} non compressi  ${kb(s.br).padStart(9)} brotli  ${kb(s.gz).padStart(9)} gzip`);
    tot = { crudo: tot.crudo + s.crudo, br: tot.br + s.br, gz: tot.gz + s.gz };
  }
  console.log(`  ${"totale".padEnd(9)}            ${kb(tot.crudo).padStart(10)} non compressi  ${kb(tot.br).padStart(9)} brotli  ${kb(tot.gz).padStart(9)} gzip`);
  console.log("  i più pesanti (brotli):");
  for (const [br, t, u] of grandi.sort((a, b) => b[0] - a[0]).slice(0, 8)) console.log(`    ${kb(br).padStart(9)}  ${t.padEnd(8)} ${u}`);
  await ctx.close();
}
await browser.close();
server.close();
finto.kill();
process.exit(0);
