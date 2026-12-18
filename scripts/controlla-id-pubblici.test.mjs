// Prova di scripts/controlla-id-pubblici.mjs su una compilazione finta: identificativi del repository, diversi o assenti.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = path.resolve(import.meta.dirname, "controlla-id-pubblici.mjs");
let dir;
const repo = (id = "null", etichetta = "null") => {
  mkdirSync(path.join(dir, "src/lib/sito"), { recursive: true });
  writeFileSync(path.join(dir, "src/lib/tracking.tsx"), 'const DEFAULT_GA4_ID = "G-PROVA12345";\nconst DEFAULT_GOOGLE_ADS_ID = "AW-1111111111";\n');
  writeFileSync(path.join(dir, "src/lib/sito/conversione-ads.ts"), `export const CONVERSIONE_ADS = {\n  /** forma AW-1234567890 */\n  id: ${id},\n  etichetta: ${etichetta},\n};\n`);
};
const compilazione = (testo) => {
  mkdirSync(path.join(dir, ".output/public/assets"), { recursive: true });
  writeFileSync(path.join(dir, ".output/public/assets/app.js"), testo);
};
const lancia = () => {
  try {
    return { rc: 0, out: execFileSync(process.execPath, [SCRIPT, path.join(dir, ".output"), dir]).toString() };
  } catch (e) {
    return { rc: e.status, out: e.stdout.toString() };
  }
};

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "id-pubblici-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("controlla-id-pubblici", () => {
  it("identificativi del repository: 0; i commenti con forme d'esempio non contano", () => {
    repo();
    compilazione('var a="G-PROVA12345",b="AW-1111111111";\n// forma AW-1234567890\n');
    expect(lancia()).toMatchObject({ rc: 0 });
  });
  it("Analytics o Ads cambiati da variabili locali: 1, con l'identificativo trovato", () => {
    repo();
    compilazione('var a="G-ALTRO98765",b="AW-1111111111";');
    const r = lancia();
    expect(r.rc).toBe(1);
    expect(r.out).toContain("G-ALTRO98765");
    compilazione('var a="G-PROVA12345",b="AW-2222222222";');
    expect(lancia().rc).toBe(1);
  });
  it("identificativo atteso assente: 1", () => {
    repo();
    compilazione('var b="AW-1111111111";');
    expect(lancia().rc).toBe(1);
  });
  it("conversione accesa nel repository: deve esserci con la sua etichetta", () => {
    repo('"AW-1111111111"', '"EtichettaProva1"');
    compilazione('var a="G-PROVA12345",b="AW-1111111111";');
    expect(lancia().rc).toBe(1);
    compilazione('var a="G-PROVA12345",b="AW-1111111111",c="AW-1111111111/EtichettaProva1";');
    expect(lancia().rc).toBe(0);
    // Come esce davvero dalla compilazione: ID ed etichetta separati.
    compilazione('var a="G-PROVA12345",b="AW-1111111111",c={id:`AW-1111111111`,etichetta:`EtichettaProva1`};');
    expect(lancia().rc).toBe(0);
  });
});
