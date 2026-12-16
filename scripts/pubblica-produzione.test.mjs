// Prova di deploy/pubblica-produzione.ps1 senza Cloudflare: si copia lo script in una cartella temporanea e OGNI comando
// esterno (wrangler, npm, tsc, node) diventa «finto», un programma locale che tiene in un file la versione «online».
// La copia non contiene più il nome del comando vero (controllato qui sotto): non può pubblicare niente.
import { execFile, execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const VECCHIA = "11111111-1111-4111-8111-111111111111";
const NUOVA = "22222222-2222-4222-8222-222222222222";
const originale = readFileSync(path.resolve(import.meta.dirname, "../deploy/pubblica-produzione.ps1"), "utf8");

const FINTO = `
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const a = process.argv.slice(2).join(" ");
const s = JSON.parse(readFileSync("stato.json", "utf8"));
const salva = () => writeFileSync("stato.json", JSON.stringify(s));
appendFileSync("comandi.log", a + "\\n");
// Lavoro lento a un passo scelto, per chiudere chi lancia (o il lavoro) a meta'.
const dorme = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
if (s.lentoCi && a.startsWith("npm ci")) dorme(s.lentoCi);
if (s.lento && a.startsWith("cf deploy ")) dorme(s.lento);
// Il deploy vero usa node dal PATH del lavoro: se node non risponde piu' (cartella sparita) il deploy fallisce.
if (s.serveNode && a.startsWith("cf deploy ")) { try { execSync("node --version", { stdio: "ignore" }); } catch { process.exit(1); } }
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
else if (a.includes("controlla-approvazioni")) {
  // Come cmd quando node non c'e': messaggio "non riconosciuto" e uscita 9009.
  if (s.nodeAssente) { console.log("'node' non \u00e8 riconosciuto come comando interno o esterno"); process.exit(9009); }
  process.exit(s.bozze ? 1 : 0);
}
else if (a.includes("controlla-id-pubblici")) { console.log(s.idDiversi ? "identificativi pubblici DIVERSI dal repository: Analytics G-ALTRO" : "identificativi pubblici: come nel repository"); process.exit(s.idDiversi ? 1 : 0); }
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
    .replace('$Gestionale = "https://gestionale.werentsrl.com"', `$Gestionale = "${base}"`)
    // Guasti imprevisti a richiesta (revisione del 16/12/2026, M2): un file nella cartella fa partire un errore.
    .replace('$ap = Passo "testi approvati', 'if (Test-Path "guasto-prima.txt") { throw "guasto di prova prima" }\n$ap = Passo "testi approvati')
    .replace('$nuova = if ($r.out -match', 'if (Test-Path "guasto-dopo.txt") { throw "guasto di prova dopo il deploy" }\n$nuova = if ($r.out -match');
  if (!copia.includes("guasto-prima.txt") || !copia.includes("guasto-dopo.txt")) throw new Error("guasti di prova non inseriti");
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
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

/** Ambiente di chi lancia con il PATH dato (una sola variabile, come la vede Windows). */
const conPath = (cartelle) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PATH"));
  return { ...env, Path: cartelle.join(";") };
};
const lanciaCon = (env, ...opzioni) =>
  new Promise((ok) =>
    execFile(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "deploy/pubblica-produzione.ps1"), ...opzioni],
      { cwd: dir, timeout: 90_000, env },
      (err, out, errOut) => ok({ rc: err ? err.code : 0, out: out + errOut }),
    ),
  );
const lancia = (...opzioni) =>
  new Promise((ok) =>
    execFile(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "deploy/pubblica-produzione.ps1"), ...opzioni],
      { cwd: dir, timeout: 90_000 },
      (err, out, errOut) => ok({ rc: err ? err.code : 0, out: out + errOut }),
    ),
  );

/** Chi lancia, come processo a parte (per poterlo chiudere a meta'). */
const avvia = (...opzioni) => {
  const p = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "deploy/pubblica-produzione.ps1"), ...opzioni], { cwd: dir });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  const fine = new Promise((ok) => p.on("exit", (rc) => ok({ rc, out })));
  return { p, fine, out: () => out };
};
const chiudiAlbero = (pid) => execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
const blocco = () => path.join(dir, "deploy/lavoro-produzione-in-corso.log");
const registroLavoro = () => {
  const f = readdirSync(path.join(dir, "deploy")).filter((n) => /^lavoro-produzione-\d/.test(n)).sort().at(-1);
  return f ? readFileSync(path.join(dir, "deploy", f), "latin1") : "";
};
const aspetta = async (cond, ms = 60_000) => {
  for (const fine = Date.now() + ms; Date.now() < fine; await new Promise((ok) => setTimeout(ok, 250))) if (cond()) return;
  throw new Error("tempo scaduto");
};
/** Ora di .NET (tick locali) di adesso meno i minuti dati, come testo: il numero non sta in un Number di JavaScript. */
const tick = (minutiFa = 0) => String((BigInt(Date.now() - new Date().getTimezoneOffset() * 60_000 - minutiFa * 60_000) * 10_000n) + 621_355_968_000_000_000n);
const inizioDi = (pid) => execFileSync("powershell", ["-NoProfile", "-Command", `(Get-Process -Id ${pid}).StartTime.Ticks`]).toString().trim();
/** Un processo cmd vivo per qualche secondo, che fa da lavoro in corso. */
const finto_lavoro = (secondi) => spawn("cmd.exe", ["/c", `ping -n ${secondi} 127.0.0.1 >nul`]);
const scriviBlocco = ({ pid, inizio, modo = "pubblica", firma = "", minutiFa = 0, registro = path.join(dir, "deploy/lavoro-produzione-20261216-000000-000.log") }) =>
  writeFileSync(blocco(), `{"processi":[{"pid":${pid},"inizio":${inizio}}],"registro":${JSON.stringify(registro)},"modo":"${modo}","firma":"${firma}","commit":"c0ffee","partito":${tick(minutiFa)}}`);
const invecchia = (f) => utimesSync(f, new Date(Date.now() - 120_000), new Date(Date.now() - 120_000));
/** Un altro programma tiene il file aperto in esclusiva (nessuno puo' scriverci) finche' non lo si chiude. */
const bloccaFile = async (f) => {
  const p = spawn("powershell", ["-NoProfile", "-Command", `$f = [IO.File]::Open('${f}', 'OpenOrCreate', 'ReadWrite', 'None'); 'bloccato'; Start-Sleep 60`]);
  await new Promise((ok) => p.stdout.on("data", (d) => String(d).includes("bloccato") && ok()));
  return p;
};
const commitPieno = () => execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir }).toString().trim();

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
    expect(r.out).toContain("Pubblicato e provato: online c'e' il sito nuovo.");
    // Hash completo del commit all'inizio e alla fine.
    expect(r.out.split(`commit: ${commitPieno()}`).length).toBe(3);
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
    expect(r.out).toContain("Tornato da solo al sito vecchio");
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
    const due = await lancia();
    expect(due.rc).toBe(2);
    expect(due.out).toContain("Online c'e' ancora il sito vecchio");
    imposta({ prove: 1, ritornoRotto: 3 });
    const r = await lancia();
    expect(r.rc).toBe(4);
    expect(r.out).toContain("URGENTE");
    expect(r.out).toContain("NON e' riuscito a tornare indietro: lanciare subito powershell -ExecutionPolicy Bypass -File ..\\werent-site\\deploy\\pubblica-produzione.ps1 -TornaIndietro");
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
  it("identificativi di Google diversi da quelli del repository: niente pubblicato", async () => {
    imposta({ idDiversi: true });
    const r = await lancia();
    expect(r.rc).toBe(1);
    expect(r.out).toContain("identificativi pubblici diversi da quelli del repository");
    expect(comandi()).not.toContain("cf deploy ");
  });

  it("chi lancia viene chiuso a meta' (dopo il deploy): il lavoro va avanti fino all'esito", async () => {
    imposta({ lento: 5_000 });
    const a = avvia();
    await aspetta(() => registroLavoro().includes("deploy su Cloudflare"));
    chiudiAlbero(a.p.pid);
    await a.fine;
    expect(a.out()).toContain("registro del lavoro:");
    await aspetta(() => /^ESITO 0\s*$/m.test(registroLavoro()), 90_000);
    expect(stato().online).toBe(NUOVA);
    await aspetta(() => !existsSync(blocco()));
    expect(comandi()).toContain("prova-produzione.mjs http");
  });

  it("due lanci insieme: il secondo segue il primo, un solo deploy", async () => {
    imposta({ lento: 4_000 });
    const a = avvia();
    await aspetta(() => existsSync(blocco()) && registroLavoro().length > 0);
    const b = await lancia();
    const ra = await a.fine;
    expect([ra.rc, b.rc]).toEqual([0, 0]);
    expect(b.out).toContain("C'e' gia' lo stesso lavoro in corso");
    expect(b.out).toContain("ESITO 0 : sito NUOVO pubblicato e provato");
    expect(comandi().match(/cf deploy /g)).toHaveLength(1);
  });

  it("blocco di un processo che non c'e' piu': non vale", async () => {
    imposta();
    writeFileSync(blocco(), JSON.stringify({ processi: [{ pid: 999_999, inizio: 1 }], registro: "x.log", modo: "pubblica", firma: "", commit: "x" }));
    invecchia(blocco());
    const r = await lancia();
    expect(r.rc).toBe(0);
    expect(r.out).not.toContain("lavoro in corso");
  });

  it("lavoro morto senza esito dopo il deploy: 4, fermo e comando del ritorno", async () => {
    imposta({ lento: 60_000 });
    const a = avvia();
    await aspetta(() => registroLavoro().includes("deploy su Cloudflare"));
    chiudiAlbero(JSON.parse(readFileSync(blocco(), "utf8")).processi[0].pid);
    const r = await a.fine;
    expect(r.rc).toBe(4);
    expect(r.out).toContain("SENZA ESITO");
    expect(r.out).toContain("pubblica-produzione.ps1 -TornaIndietro");
    expect(existsSync(path.join(dir, "deploy/fermo-produzione.log"))).toBe(true);
    expect(existsSync(blocco())).toBe(false);
  });

  it("lavoro morto senza esito prima di toccare il sito: 1, online il sito vecchio", async () => {
    imposta({ lentoCi: 60_000 });
    const a = avvia();
    await aspetta(() => registroLavoro().includes("npm ci"));
    chiudiAlbero(JSON.parse(readFileSync(blocco(), "utf8")).processi[0].pid);
    const r = await a.fine;
    expect(r.rc).toBe(1);
    expect(r.out).toContain("Online c'e' ancora il sito vecchio");
    expect(existsSync(path.join(dir, "deploy/fermo-produzione.log"))).toBe(false);
    expect(stato().online).toBe(VECCHIA);
  });
  it("A1: lavoro in corso di un altro tipo: il comando NON parte e non segue, esito 1 subito", async () => {
    imposta();
    const altro = finto_lavoro(15);
    try {
      scriviBlocco({ pid: altro.pid, inizio: inizioDi(altro.pid), modo: "prova", firma: "-Prova" });
      const t0 = Date.now();
      const r = await lancia();
      expect(r.rc).toBe(1);
      expect(Date.now() - t0).toBeLessThan(10_000);
      expect(r.out).toContain("il tuo comando NON e' stato eseguito: e' in corso un altro lavoro, prova (-Prova)");
      expect(r.out).toContain("lavoro-produzione-20261216-000000-000.log");
      expect(r.out).toContain("Aspetta la riga ESITO");
      // Ritorno indietro a un'altra versione: anche questo e' un lavoro diverso.
      scriviBlocco({ pid: altro.pid, inizio: inizioDi(altro.pid), modo: "ritorno", firma: `-TornaIndietro -Versione ${VECCHIA}` });
      const v = await lancia("-TornaIndietro", "-Versione", NUOVA);
      expect(v.rc).toBe(1);
      expect(v.out).toContain("ritorno indietro con -TornaIndietro -Versione " + VECCHIA);
      expect(comandi()).not.toMatch(/cf (deploy |rollback)/);
    } finally {
      altro.kill();
    }
  });

  it("A1 e tempo massimo: lavoro identico che dura da oltre 45 minuti: si segue e lo si dice", async () => {
    imposta();
    const altro = finto_lavoro(6);
    const registro = path.join(dir, "deploy/lavoro-produzione-20261216-000000-000.log");
    writeFileSync(registro, "inizio di un lavoro di prova\r\n");
    scriviBlocco({ pid: altro.pid, inizio: inizioDi(altro.pid), minutiFa: 60, registro });
    invecchia(blocco());
    const r = await lancia();
    expect(r.out).toContain("C'e' gia' lo stesso lavoro in corso");
    expect(r.out).toContain("dura da piu' di 45 minuti: potrebbe essere bloccato");
    // Il processo finisce senza ESITO e prima del deploy: 1.
    expect(r.rc).toBe(1);
    expect(comandi()).not.toContain("cf deploy ");
  });

  it("M1: un processo vivo che non e' cmd o powershell non tiene il blocco", async () => {
    imposta();
    scriviBlocco({ pid: process.pid, inizio: inizioDi(process.pid) });
    invecchia(blocco());
    const r = await lancia();
    expect(r.rc).toBe(0);
    expect(r.out).not.toContain("lavoro in corso");
  });

  it("B1: chi lancia chiuso appena preso il blocco: un secondo lancio segue, un solo deploy", async () => {
    imposta({ lento: 4_000 });
    const a = avvia();
    // Appena il lavoro e' partito (nel blocco c'e' un processo che non e' chi lancia), prima che si scriva da solo.
    const altri = () => { try { return JSON.parse(readFileSync(blocco(), "utf8")).processi.some((x) => x.pid !== a.p.pid); } catch { return false; } };
    await aspetta(altri);
    chiudiAlbero(a.p.pid);
    const b = await lancia();
    expect(b.rc).toBe(0);
    expect(b.out).toContain("C'e' gia' lo stesso lavoro in corso");
    expect(comandi().match(/cf deploy /g)).toHaveLength(1);
  });

  it("B1: blocco appena preso da chi e' sparito prima di avviare: nessun secondo lavoro, poi 1 senza toccare il sito", async () => {
    imposta();
    // Blocco fresco di un processo che non c'e' piu' e registro mai creato: per 20 secondi vale (avvio in corso).
    scriviBlocco({ pid: 999_999, inizio: 1, registro: path.join(dir, "deploy/lavoro-produzione-20261216-000000-001.log") });
    const r = await lancia();
    expect(r.out).toContain("C'e' gia' lo stesso lavoro in corso");
    expect(r.rc).toBe(1);
    expect(r.out).toContain("prima di toccare il sito");
    expect(comandi()).toBe("");
  });

  it("B3: -Versione di forma sbagliata: si ferma prima di avviare il lavoro", async () => {
    imposta();
    const r = await lancia("-TornaIndietro", "-Versione", 'x" & echo guasto');
    expect(r.rc).toBe(1);
    expect(r.out).toContain("non ha la forma di un ID di versione");
    expect(registroLavoro()).toBe("");
    expect(comandi()).toBe("");
  });

  it("M2: errore imprevisto prima del deploy: 1, niente pubblicato", async () => {
    imposta();
    writeFileSync(path.join(dir, "guasto-prima.txt"), "x");
    const r = await lancia();
    expect(r.rc).toBe(1);
    expect(r.out).toContain("errore imprevisto prima di toccare il sito");
    expect(comandi()).not.toContain("cf deploy ");
  });

  it("M2: errore imprevisto dopo il deploy: torna indietro (3), o 4 con il fermo se il ritorno non riesce", async () => {
    imposta();
    writeFileSync(path.join(dir, "guasto-dopo.txt"), "x");
    const r = await lancia();
    expect(r.rc).toBe(3);
    expect(r.out).toContain("errore imprevisto");
    expect(stato().online).toBe(VECCHIA);
    imposta({ ritornoRotto: 3 });
    const u = await lancia();
    expect(u.rc).toBe(4);
    expect(existsSync(path.join(dir, "deploy/fermo-produzione.log"))).toBe(true);
  });
  it("R1: registro bloccato da un altro programma sull'esito 0: resta 0, nessun ritorno", async () => {
    imposta({ lento: 3_000 });
    const a = avvia();
    await aspetta(() => registroLavoro().includes("deploy su Cloudflare"));
    const chi = await bloccaFile(path.join(dir, "deploy/rilasci-sito.log"));
    try {
      const r = await a.fine;
      expect(r.rc).toBe(0);
      expect(r.out).toContain("non scrivibile");
      expect(r.out).toContain("Pubblicato e provato");
      expect(stato().online).toBe(NUOVA);
      expect(comandi()).not.toContain("cf rollback");
    } finally {
      chi.kill();
    }
  });

  it("R1: registro bloccato durante un -TornaIndietro riuscito: 0, nessun falso 4", async () => {
    imposta();
    expect((await lancia()).rc).toBe(0);
    const chi = await bloccaFile(path.join(dir, "deploy/rilasci-sito.log"));
    try {
      const r = await lancia("-TornaIndietro");
      expect(r.rc).toBe(0);
      expect(r.out).not.toContain("ESITO 4");
      expect(stato().online).toBe(VECCHIA);
      expect(existsSync(path.join(dir, "deploy/fermo-produzione.log"))).toBe(false);
    } finally {
      chi.kill();
    }
  });
  it("ambiente di chi lancia: il lavoro staccato trova un programma in una cartella speciale del PATH", async () => {
    imposta();
    const speciale = path.join(dir, "cartella speciale");
    mkdirSync(speciale);
    // git e non npx: la cartella vera di node (con npx) va in testa al Path (N1).
    // Risponde lui a --version; il resto lo passa al git vero.
    const gitVero = execFileSync("where", ["git"]).toString().split(/\r?\n/)[0].trim();
    writeFileSync(path.join(speciale, "git.cmd"), `@if "%~1"=="--version" (echo git-finto-9.9.9& exit /b 0)\r\n@"${gitVero}" %*\r\n`);
    const r = await lanciaCon(conPath([speciale, ...(process.env.Path ?? process.env.PATH ?? "").split(";")]), "-Prova");
    expect(r.out).toContain("git: git-finto-9.9.9");
    expect(r.out).toContain("node: v");
    expect(r.rc).toBe(0);
  });

  it("N1: cartella di node in un collegamento che sparisce dopo l'avvio del lavoro: il lavoro arriva in fondo", async () => {
    imposta({ lentoCi: 4_000, serveNode: true });
    const vera = path.dirname(realpathSync(process.execPath));
    const collegamento = path.join(dir, "sessione-node");
    symlinkSync(vera, collegamento, "junction");
    const windows = process.env.SystemRoot ?? "C:\\Windows";
    const git = path.dirname(execFileSync("where", ["git"]).toString().split(/\r?\n/)[0].trim());
    const env = conPath([collegamento, path.join(windows, "System32"), path.join(windows, "System32", "WindowsPowerShell", "v1.0"), git]);
    const p = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "deploy/pubblica-produzione.ps1")], { cwd: dir, env });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    const fine = new Promise((ok) => p.on("exit", (rc) => ok(rc)));
    await aspetta(() => registroLavoro().includes("node da:"));
    // Come fnm a fine sessione: il collegamento sparisce a lavoro avviato.
    rmdirSync(collegamento);
    expect(existsSync(collegamento)).toBe(false);
    expect(await fine).toBe(0);
    expect(out).toContain("ESITO 0");
    expect(stato().online).toBe(NUOVA);
    const reg = registroLavoro();
    expect(reg.toLowerCase()).toContain(`node da: ${vera}`.toLowerCase());
    expect(reg).not.toContain("sessione-node");
  });

  it("N1: npm o npx assenti accanto al node vero: esito 1 prima di avviare il lavoro", async () => {
    imposta();
    const sola = path.join(dir, "solo-node");
    mkdirSync(sola);
    copyFileSync(process.execPath, path.join(sola, "node.exe"));
    const windows = process.env.SystemRoot ?? "C:\\Windows";
    const r = await lanciaCon(conPath([sola, path.join(windows, "System32"), path.join(windows, "System32", "WindowsPowerShell", "v1.0")]));
    expect(r.rc).toBe(1);
    expect(r.out).toContain("mancano npm.cmd e npx.cmd");
    expect(existsSync(blocco())).toBe(false);
    expect(comandi()).toBe("");
  });

  /** Esegue AmbienteDiChiLancia dello script con una tabella di variabili data (prove di N1 e N2). */
  const ambiente = (righePs) => {
    const testo = originale.slice(originale.indexOf("function AmbienteDiChiLancia"), originale.indexOf("function Processo("));
    const f = path.join(dir, "ambiente.ps1");
    writeFileSync(f, testo + "\n" + righePs + "\n");
    return execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", f], { cwd: dir }).toString().split(/\r?\n/).filter(Boolean);
  };

  it("N2: Path e PATH insieme: prima le cartelle della variabile che si chiama esattamente Path, in qualunque ordine arrivino", () => {
    for (const ordine of [["PATH", "Path", "pAtH"], ["pAtH", "PATH", "Path"], ["Path", "pAtH", "PATH"]]) {
      const valori = { Path: "C:\\prima;C:\\comune", PATH: "C:\\dopo;C:\\comune", pAtH: "C:\\terza" };
      const aggiunte = ordine.map((n) => `$t.Add("${n}", "${valori[n]}")`).join("; ");
      const righe = ambiente(`$t = New-Object System.Collections.Hashtable; ${aggiunte}; $t.Add("ALTRA", "x"); AmbienteDiChiLancia "" $t`);
      const cartelle = righe[0].replace(/^Path=/, "").split(";");
      expect(righe[0].startsWith("Path=")).toBe(true);
      expect(cartelle.slice(0, 2)).toEqual(["C:\\prima", "C:\\comune"]);
      expect(cartelle.filter((c) => c === "C:\\comune")).toHaveLength(1);
      expect(cartelle).toContain("C:\\dopo");
      expect(cartelle).toContain("C:\\terza");
      expect(righe.filter((r) => /^path=/i.test(r))).toHaveLength(1);
    }
  });

  it("N1: la cartella vera di node in testa, il collegamento della sessione tolto", () => {
    const vera = path.dirname(realpathSync(process.execPath));
    const collegamento = path.join(dir, "fnm_multishells_finta");
    symlinkSync(vera, collegamento, "junction");
    const righe = ambiente(`$t = New-Object System.Collections.Hashtable; $t.Add("Path", "C:\\uno;${collegamento};C:\\due"); AmbienteDiChiLancia "${vera}" $t`);
    const cartelle = righe[0].replace(/^Path=/, "").split(";");
    expect(cartelle[0]).toBe(vera);
    expect(cartelle).not.toContain(collegamento);
    expect(cartelle.slice(1, 3)).toEqual(["C:\\uno", "C:\\due"]);
    rmdirSync(collegamento);
  });

  it("N3: -TornaIndietro con solo node e npx nel PATH: torna indietro; la pubblicazione invece si ferma", async () => {
    imposta();
    expect((await lancia()).rc).toBe(0);
    expect(stato().online).toBe(NUOVA);
    const solo = path.join(dir, "solo node e npx");
    mkdirSync(solo);
    // node finto che non dice la sua cartella vera: il Path resta quello dato (senza npm ne' git).
    writeFileSync(path.join(solo, "node.cmd"), `@if "%~1"=="-p" (echo C:\\non-esiste\\node.exe& exit /b 0)\r\n@"${process.execPath}" %*\r\n`);
    writeFileSync(path.join(solo, "npx.cmd"), "@echo npx-finto-9.9.9\r\n");
    const windows = process.env.SystemRoot ?? "C:\\Windows";
    const env = conPath([solo, path.join(windows, "System32"), path.join(windows, "System32", "WindowsPowerShell", "v1.0")]);
    const pubblica = await lanciaCon(env);
    expect(pubblica.rc).toBe(1);
    expect(pubblica.out).toContain("nel lavoro non rispondono: npm, git");
    const r = await lanciaCon(env, "-TornaIndietro");
    expect(r.out).not.toContain("non rispondono");
    expect(r.rc).toBe(0);
    expect(stato().online).toBe(VECCHIA);
  });

  it("node mancante nel lavoro: esito 1 con il nome di cio' che manca, prima di ogni passo", async () => {
    imposta();
    const windows = process.env.SystemRoot ?? "C:\\Windows";
    const git = path.dirname(execFileSync("where", ["git"]).toString().split(/\r?\n/)[0].trim());
    // node finto che dice una cartella che non c'e' e non risponde a --version: chi lancia parte, il lavoro si ferma.
    const rotto = path.join(dir, "node rotto");
    mkdirSync(rotto);
    writeFileSync(path.join(rotto, "node.cmd"), `@if "%~1"=="-p" (echo C:\\non-esiste\\node.exe& exit /b 0)\r\n@exit /b 1\r\n`);
    const r = await lanciaCon(conPath([rotto, path.join(windows, "System32"), path.join(windows, "System32", "WindowsPowerShell", "v1.0"), git]));
    expect(r.rc).toBe(1);
    expect(r.out).toContain("nel lavoro non rispondono: node, npm, npx");
    expect(r.out).not.toContain("TESTI NON APPROVATI");
    expect(comandi()).toBe("");
  });

  /** Ambiente senza node nel PATH, con FNM_DIR e APPDATA scelti dalla prova (mai quelli veri). */
  const senzaNode = ({ fnmDir, appData }) => {
    const windows = process.env.SystemRoot ?? "C:\\Windows";
    const git = path.dirname(execFileSync("where", ["git"]).toString().split(/\r?\n/)[0].trim());
    const env = conPath([path.join(windows, "System32"), path.join(windows, "System32", "WindowsPowerShell", "v1.0"), git]);
    delete env.FNM_DIR;
    for (const k of Object.keys(env)) if (k.toUpperCase() === "FNM_DIR" || k.toUpperCase() === "APPDATA") delete env[k];
    if (fnmDir) env.FNM_DIR = fnmDir;
    env.APPDATA = appData ?? path.join(dir, "appdata-vuota");
    mkdirSync(env.APPDATA, { recursive: true });
    return env;
  };
  /** Una cartella fnm finta: aliases\\default e' un collegamento alla cartella vera di node, come fa fnm. */
  const fnmFinto = (radice) => {
    mkdirSync(path.join(radice, "aliases"), { recursive: true });
    symlinkSync(path.dirname(realpathSync(process.execPath)), path.join(radice, "aliases", "default"), "junction");
    return radice;
  };

  it("PATH senza node: si usa la copia stabile di fnm (FNM_DIR o APPDATA), per pubblicare e per tornare indietro", async () => {
    imposta();
    const vera = path.dirname(realpathSync(process.execPath));
    const r = await lanciaCon(senzaNode({ fnmDir: fnmFinto(path.join(dir, "fnm-finto")) }));
    expect(r.out).toContain("uso la copia di fnm in " + vera);
    expect(r.rc).toBe(0);
    expect(stato().online).toBe(NUOVA);
    expect(registroLavoro().toLowerCase()).toContain(`node da: ${vera}`.toLowerCase());
    const appData = path.join(dir, "appdata-finta");
    fnmFinto(path.join(appData, "fnm"));
    const t = await lanciaCon(senzaNode({ appData }), "-TornaIndietro");
    expect(t.out).toContain("uso la copia di fnm in " + vera);
    expect(t.rc).toBe(0);
    expect(stato().online).toBe(VECCHIA);
  });

  it("PATH senza node e nessuna copia di fnm: esito 1 con cosa fare, niente avviato, anche per tornare indietro", async () => {
    imposta();
    for (const opzioni of [[], ["-TornaIndietro"]]) {
      const r = await lanciaCon(senzaNode({ fnmDir: path.join(dir, "fnm-che-non-c-e") }), ...opzioni);
      expect(r.rc).toBe(1);
      expect(r.out).toContain("node non risponde e non c'e' nemmeno la copia di fnm");
      expect(r.out).toContain("fnm-che-non-c-e");
      expect(r.out).toContain("Cosa fare: aprire una finestra di PowerShell nuova");
      // Nel ritorno indietro online c'e' il sito nuovo: il messaggio non deve dire che c'e' quello vecchio.
      if (opzioni.length) expect(r.out).not.toContain("ancora il sito vecchio");
      expect(r.out).toContain(opzioni.length ? "Il ritorno indietro NON e' stato fatto" : "Online c'e' ancora il sito vecchio");
      expect(existsSync(blocco())).toBe(false);
    }
    expect(comandi()).toBe("");
    expect(readdirSync(path.join(dir, "deploy")).filter((n) => /^lavoro-produzione-\d/.test(n))).toHaveLength(0);
  });

  it("cartelle di rete nel Path: non si interrogano e restano dove sono", () => {
    const vera = path.dirname(realpathSync(process.execPath));
    const inizio = Date.now();
    // 192.0.2.1 e' un indirizzo di documentazione: interrogarlo farebbe aspettare il tempo della rete.
    const righe = ambiente(`$t = New-Object System.Collections.Hashtable; $t.Add("Path", "\\\\192.0.2.1\\condivisa;C:\\uno"); AmbienteDiChiLancia "${vera}" $t`);
    expect(Date.now() - inizio).toBeLessThan(8_000);
    expect(righe[0].replace(/^Path=/, "").split(";").slice(0, 3)).toEqual([vera, "\\\\192.0.2.1\\condivisa", "C:\\uno"]);
  });

  it("controllo dei testi con node che non parte: non dice TESTI NON APPROVATI", async () => {
    imposta({ nodeAssente: true });
    for (const opzioni of [[], ["-Prova"]]) {
      const r = await lancia(...opzioni);
      expect(r.rc).toBe(1);
      expect(r.out).toContain("non e' un problema dei testi");
      expect(r.out).not.toContain("TESTI NON APPROVATI");
    }
    expect(comandi()).not.toContain("cf deploy ");
  });
});
