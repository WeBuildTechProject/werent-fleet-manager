// I 301 delle pagine di prima con gclid e utm (scripts/prova-redirect.mjs) dentro vitest, quando c'è la compilazione
// (`npm run build`). Senza compilazione la prova si salta qui; la fa comunque lo script di pubblicazione dell'anteprima.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const RADICE = path.resolve(import.meta.dirname, "..");
const compilato = existsSync(path.join(RADICE, ".output", "server", "index.mjs"));

describe.skipIf(!compilato)("301 delle pagine di prima sul sito vero (compilazione)", () => {
  it("gclid e utm restano nell'indirizzo", async () => {
    const out = await new Promise((ok, no) =>
      execFile(process.execPath, ["scripts/prova-redirect.mjs", ".output"], { cwd: RADICE, timeout: 120_000 }, (err, stdout) =>
        err ? no(new Error(stdout)) : ok(stdout),
      ),
    );
    expect(out).toContain("PROVA DEI REDIRECT RIUSCITA.");
    expect(out).toContain("/noleggio-van?gclid=X1 → 301 /furgoni?gclid=X1");
    expect(out).toContain("/flotta?gclid=abc&utm_source=g → 301 /?gclid=abc&utm_source=g");
    expect(out).toContain("/prenota?gclid=Z&pickup=OLB → 301 /?gclid=Z&pickup=OLB");
  }, 150_000);
});
