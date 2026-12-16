// Prova di deploy/pubblica-produzione.ps1 senza Cloudflare: si copia lo script in una cartella temporanea e OGNI comando
// esterno (wrangler, npm, tsc, node) diventa «finto», un programma locale che tiene in un file la versione «online».
// La copia non contiene più il nome del comando vero (controllato qui sotto): non può pubblicare niente.
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const VECCHIA = "11111111-1111-4111-8111-111111111111";
const NUOVA = "22222222-2222-4222-8222-222222222222";
const originale = readFileSync(path.resolve(import.meta.dirname, "../deploy/pubblica-produzione.ps1"), "utf8");

const FINTO = `
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const a = process.argv.slice(2).join(" ");
const s = JSON.parse(readFileSync("stato.json", "utf8"));
const salva = () => writeFileSync("stato.json", JSON.stringify(s));
appendFileSync("comandi.log", a + "\\n");
if (a.startsWith("cf deployments status")) console.log("avviso\\n" + JSON.stringify({ versions: [{ version_id: s.online, percentage: 100 }] }));
else if (a.startsWith("cf secret list")) console.log(JSON.stringify(s.segreti.map((name) => ({ name, type: "secret_text" })), null, 2));
else if (a.startsWith("cf deploy ")) {
  if (s.deployRotto) process.exit(1);
  s.online = "${NUOVA}"; salva();
  console.log("Current Version ID: ${NUOVA}");
} else if (a.startsWith("cf rollback ")) {
  if (s.ritornoRotto > 0) { s.ritornoRotto--; salva(); process.exit(1); }
  s.online = a.split(" ")[2]; salva();
} else if (a === "npm run build:produzione") {
  mkdirSync(".output/server", { recursive: true });
  writeFileSync(".output/server/wrangler.json", JSON.stringify({ name: s.worker ?? "werent-fleet-manager", main: "index.mjs", keep_vars: true, observability: { enabled: true },
    routes: [{ pattern: "www.werentsrl.com/*" }, { pattern: "werentsrl.com/*" }], assets: { binding: "ASSETS" }, vars: { ALTRA: "x" } }));
} else if (/prova-produzione\\.mjs http/.test(a)) process.exit(s.prove ?? 0);
else if (a.includes("controlla-approvazioni")) process.exit(s.bozze ? 1 : 0);
else if (a.includes("conversione-ads")) console.log("conversione Ads: " + (s.ads ?? "spenta"));
`;

let server;
let base;
let dir;
const stato = () => JSON.parse(readFileSync(path.join(dir, "stato.json"), "utf8"));
const comandi = () => readFileSync(path.join(dir, "comandi.log"), "utf8");
const imposta = (x) => writeFileSync(path.join(dir, "stato.json"), JSON.stringify({ online: VECCHIA, segreti: ["ALTRO", "WERENT_API_KEY"], ...x }));

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/api/health")
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, version: stato().gestionale ?? "1.0.272" }));
    const strane = stato().prenota ?? [];
    if (req.url === "/prenota" && strane.length) {
      imposta({ ...stato(), prenota: strane.slice(1) });
      return res.writeHead(strane[0]).end();
    }
    if (req.url === "/prenota" && stato().online === NUOVA) return res.writeHead(301, { location: "/" }).end();
    res.writeHead(200).end("ok");
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((ok) => server.close(ok)));

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "pubblica-"));
  const copia = originale
    .replaceAll("npx wrangler ", ".\\finto.cmd cf ")
    .replaceAll("npx tsc ", ".\\finto.cmd tsc ")
    .replaceAll('"npm ', '".\\finto.cmd npm ')
    .replaceAll('"node scripts/', '".\\finto.cmd node scripts/')
    .replaceAll(/Start-Sleep -Seconds \d+/g, "Start-Sleep -Seconds 0")
    .replace('$Sito = "https://www.werentsrl.com"', `$Sito = "${base}"`)
    .replace('$Gestionale = "https://gestionale.werentsrl.com"', `$Gestionale = "${base}"`);
  if (/npx |"npm |"node |= "https:/.test(copia)) throw new Error("nella copia c'è ancora un comando o un indirizzo vero");
  for (const d of ["deploy", "src"]) mkdirSync(path.join(dir, d));
  writeFileSync(path.join(dir, "deploy/pubblica-produzione.ps1"), copia);
  writeFileSync(path.join(dir, "src/routeTree.gen.ts"), "x\n");
  writeFileSync(path.join(dir, "finto.mjs"), FINTO);
  writeFileSync(path.join(dir, "finto.cmd"), `@"${process.execPath}" "%~dp0finto.mjs" %*\r\n`);
  writeFileSync(path.join(dir, ".gitignore"), "*.log\n.output\nstato.json\n");
  const git = (...a) => execFileSync("git", ["-c", "user.name=prova", "-c", "user.email=prova@example.test", "-c", "core.autocrlf=false", ...a], { cwd: dir, stdio: "ignore" });
  git("init", "-b", "prenotazione-nativa");
  git("add", ".");
  git("commit", "-m", "prova");
  writeFileSync(path.join(dir, "comandi.log"), "");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const lancia = (...opzioni) =>
  new Promise((ok) =>
    execFile(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "deploy/pubblica-produzione.ps1"), ...opzioni],
      { cwd: dir, timeout: 90_000 },
      (err, out, errOut) => ok({ rc: err ? err.code : 0, out: out + errOut }),
    ),
  );

describe.skipIf(process.platform !== "win32")("pubblica-produzione.ps1", { timeout: 120_000 }, () => {
  it("-Prova: controlla tutto e non pubblica", async () => {
    imposta();
    const r = await lancia("-Prova");
    expect(r.out).toContain("PROVA riuscita");
    expect(r.out).toContain("conversione Ads: spenta");
    expect(r.rc).toBe(0);
    expect(comandi()).not.toMatch(/cf (deploy |rollback|secret put)/);
    const c = JSON.parse(readFileSync(path.join(dir, ".output/server/wrangler.json"), "utf8"));
    expect(c.observability).toEqual({ enabled: false });
    expect(c.vars).toEqual({ ALTRA: "x", SITE_URL: base, WERENT_API_URL: base, ANTEPRIMA: "0" });
  });

  it("conversione Ads nel riepilogo e nel registro, accesa o spenta, senza fermarsi", async () => {
    imposta({ ads: "accesa (AW-123456789/EtichettaProva)" });
    const r = await lancia();
    expect(r.rc).toBe(0);
    expect(readFileSync(path.join(dir, "deploy/rilasci-sito.log"), "utf8")).toContain("conversione Ads: accesa (AW-123456789/EtichettaProva)");
  });

  it("senza WERENT_API_KEY, o con un altro Worker, si ferma prima di pubblicare", async () => {
    imposta({ segreti: ["ALTRO"] });
    const r = await lancia();
    expect(r.rc).toBe(1);
    expect(r.out).toContain("manca il segreto WERENT_API_KEY");
    imposta({ worker: "werent-anteprima" });
    expect((await lancia()).rc).toBe(1);
    expect(comandi()).not.toContain("cf deploy ");
  });

  it("testi non approvati: non pubblica, nemmeno con le altre opzioni; -Prova controlla il resto e dà 1", async () => {
    imposta({ bozze: true });
    for (const opzioni of [[], ["-PrenotazioniSpente"]]) {
      const r = await lancia(...opzioni);
      expect(r.rc).toBe(1);
      expect(r.out).toContain("TESTI NON APPROVATI");
    }
    expect(comandi()).not.toContain("npm ci");
    const p = await lancia("-Prova");
    expect(p.rc).toBe(1);
    expect(p.out).toContain("tutto il resto e' a posto");
    expect(comandi()).not.toContain("cf deploy ");
    // Il ritorno indietro invece funziona sempre.
    imposta({ bozze: true, online: NUOVA });
    expect((await lancia("-TornaIndietro", "-Versione", VECCHIA)).rc).toBe(0);
    expect(stato().online).toBe(VECCHIA);
  });

  it("pubblica, poi -TornaIndietro riporta la versione di prima", async () => {
    imposta();
    const r = await lancia();
    expect(r.out).toContain("sito NUOVO pubblicato e provato");
    expect(r.rc).toBe(0);
    expect(stato().online).toBe(NUOVA);
    expect((await lancia("-TornaIndietro", "-Prova")).out).toMatch(new RegExp(`${VECCHIA}[^]*circa 15 minuti`));
    expect(stato().online).toBe(NUOVA);
    expect((await lancia("-TornaIndietro")).rc).toBe(0);
    expect(stato().online).toBe(VECCHIA);
  });

  it.each([
    [1, "SITO ROTTO"],
    [2, "GESTIONALE NON PRONTO"],
  ])("prove fallite (%i): torna indietro da solo e dice perché", async (prove, motivo) => {
    imposta({ prove });
    const r = await lancia();
    expect(r.rc).toBe(3);
    expect(r.out).toMatch(new RegExp(`ESITO 3 : ${motivo}`));
    expect(stato().online).toBe(VECCHIA);
  });

  it("giro completo: guasto con ritorno automatico, due pubblicazioni buone, poi -TornaIndietro -SitoVecchio", async () => {
    imposta({ prove: 1 });
    const guasto = await lancia();
    expect([guasto.rc, stato().online]).toEqual([3, VECCHIA]);
    expect(comandi()).toMatch(new RegExp(`cf deploy [^]*prova-produzione\\.mjs http[^]*cf rollback ${VECCHIA} `));
    imposta();
    for (let i = 0; i < 2; i++) expect([(await lancia()).rc, stato().online]).toEqual([0, NUOVA]);
    // Dopo due pubblicazioni la versione «di prima» è già il sito nuovo: serve quella con RentHub.
    const r = await lancia("-TornaIndietro", "-SitoVecchio");
    expect([r.rc, stato().online]).toEqual([0, VECCHIA]);
    // Per leggere il giro: MOSTRA=<file> npx vitest run scripts/pubblica-produzione.test.mjs
    if (process.env.MOSTRA) writeFileSync(process.env.MOSTRA, readFileSync(path.join(dir, "deploy/rilasci-sito.log")));
  });

  it("deploy non riuscito: 2; ritorno non riuscito: 4", async () => {
    imposta({ deployRotto: true });
    expect((await lancia()).rc).toBe(2);
    imposta({ prove: 1, ritornoRotto: 3 });
    const r = await lancia();
    expect(r.rc).toBe(4);
    expect(r.out).toContain("URGENTE");
    expect(comandi().match(/cf rollback/g)).toHaveLength(3);
    // Dopo un esito 4 non si pubblica finché un ritorno non riesce.
    imposta({ online: NUOVA });
    const fermo = await lancia();
    expect(fermo.rc).toBe(1);
    expect(fermo.out).toContain("FERMO");
    expect((await lancia("-TornaIndietro")).rc).toBe(0);
    expect((await lancia()).rc).toBe(0);
  });

  it("ritorno riuscito al terzo tentativo: 3", async () => {
    imposta({ prove: 1, ritornoRotto: 2 });
    expect((await lancia()).rc).toBe(3);
    expect(stato().online).toBe(VECCHIA);
  });

  it("le prove dopo la pubblicazione hanno al massimo 5 minuti", async () => {
    imposta();
    await lancia();
    const entro = Number(/prova-produzione\.mjs http\S+ --entro=(\d+)/.exec(comandi())?.[1]);
    expect(entro).toBeGreaterThan(200);
    expect(entro).toBeLessThanOrEqual(300);
  });

  it.each([
    ["1.0.271", 1],
    ["1.0.99", 1],
    ["boh", 1],
    ["1.0.272", 0],
    ["1.1.0", 0],
  ])("gestionale %s: esito %i", async (gestionale, rc) => {
    imposta({ gestionale });
    const r = await lancia("-Prova");
    expect(r.rc).toBe(rc);
    if (rc) expect(r.out).toContain("GESTIONALE NON PRONTO");
  });

  it("/prenota che non dice quale sito c'è: si riprova, poi ci si ferma prima di pubblicare", async () => {
    imposta({ prenota: [503, 500] });
    const r = await lancia("-Prova");
    expect(r.rc).toBe(0);
    expect(r.out).toContain("sito di prima, RentHub");
    imposta({ prenota: [503, 503, 503, 503, 503] });
    expect((await lancia()).rc).toBe(1);
    expect(comandi()).not.toContain("cf deploy ");
  });

  it("ultima versione con RentHub sconosciuta: si ferma, oppure si dà con -Versione", async () => {
    imposta({ online: NUOVA });
    const r = await lancia();
    expect(r.rc).toBe(1);
    expect(r.out).toContain("ultima versione con RentHub");
    expect(comandi()).not.toContain("cf deploy ");
    expect((await lancia("-Versione", VECCHIA)).rc).toBe(0);
    expect((await lancia("-TornaIndietro", "-SitoVecchio")).rc).toBe(0);
    expect(stato().online).toBe(VECCHIA);
  });
});
