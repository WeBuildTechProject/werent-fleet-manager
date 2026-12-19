// (19/12/2026) Le misure dichiarate delle foto per il telefono devono essere quelle vere dei file: se una foto cambia e
// l'elenco no, la pagina torna a spostarsi mentre carica (CLS), cosa che le regole di Alessio (B5) vietano.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MISURE_TEL, misureTel } from "@/components/sito/hero";

const cartella = path.resolve(import.meta.dirname, "../../../public/img/ai");

/** Larghezza e altezza di un WebP, dai primi byte del file (formati VP8, VP8L, VP8X). */
function misureWebp(file: string): [number, number] {
  const b = fs.readFileSync(file).subarray(0, 64);
  const tipo = b.toString("latin1", 12, 16);
  if (tipo === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (tipo === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  const n = b.readUInt32LE(21);
  return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1];
}

describe("foto per il telefono: spazio riservato giusto", () => {
  const foto = fs.readdirSync(cartella).filter((f) => f.endsWith("-tel.webp")).map((f) => f.slice(0, -"-tel.webp".length));
  it("ogni foto «-tel» è in elenco con le misure del file", () => {
    expect(foto.length).toBeGreaterThan(10);
    expect(Object.keys(MISURE_TEL).sort()).toEqual([...foto].sort());
    for (const nome of foto) expect([...MISURE_TEL[nome]!], nome).toEqual(misureWebp(path.join(cartella, `${nome}-tel.webp`)));
  });
  it("le due testate mettono le misure sulle sorgenti del telefono; una foto fuori elenco non ne ha", () => {
    expect(misureTel("sardegna-costa")).toEqual({ width: 900, height: 1100 });
    expect(misureTel("non-esiste")).toEqual({});
    for (const f of ["hero.tsx", "foto.tsx"]) {
      const sorgente = fs.readFileSync(path.resolve(import.meta.dirname, "../../components/sito", f), "utf8");
      expect(sorgente.match(/-tel\.(avif|webp)`\} \{\.\.\.misureTel\(/g), f).toHaveLength(2);
    }
  });
});
