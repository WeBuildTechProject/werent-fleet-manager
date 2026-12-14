// Prove del Markdown semplice dei testi legali del gestionale (P7): blocchi, testo in linea, collegamenti sicuri,
// ancore delle clausole come le pagine di prima.
import { describe, expect, it } from "vitest";

import { ancoraClausola, hrefSicuro, leggiMarkdown, pezziInLinea } from "./markdown";

describe("Markdown dei testi legali", () => {
  it("titoli, paragrafi su più righe, elenchi puntati e numerati", () => {
    const b = leggiMarkdown("# Titolo\n\nRiga uno\nriga due\n\n- a\n- b\n\n1. x\n2) y\n\n## Fine");
    expect(b.map((x) => x.tipo)).toEqual(["titolo", "paragrafo", "elenco", "elenco", "titolo"]);
    expect(b[1]).toEqual({ tipo: "paragrafo", pezzi: [{ tipo: "testo", testo: "Riga uno riga due" }] });
    expect(b[2]).toMatchObject({ tipo: "elenco", numerato: false });
    expect(b[3]).toMatchObject({ tipo: "elenco", numerato: true });
    expect(b[4]).toMatchObject({ tipo: "titolo", livello: 2 });
  });

  it("grassetto, corsivo e collegamenti", () => {
    expect(pezziInLinea("un **forte** e *lieve* e [link](https://www.example.com)")).toEqual([
      { tipo: "testo", testo: "un " },
      { tipo: "grassetto", figli: [{ tipo: "testo", testo: "forte" }] },
      { tipo: "testo", testo: " e " },
      { tipo: "corsivo", figli: [{ tipo: "testo", testo: "lieve" }] },
      { tipo: "testo", testo: " e " },
      { tipo: "link", href: "https://www.example.com", figli: [{ tipo: "testo", testo: "link" }] },
    ]);
    // Il segno «*» di una moltiplicazione o di un elenco nel testo non diventa corsivo.
    expect(pezziInLinea("3 * 4")).toEqual([{ tipo: "testo", testo: "3 * 4" }]);
  });

  it("solo collegamenti sicuri: https, mailto, tel e pagine del sito", () => {
    expect(hrefSicuro("https://a.it/x")).toBe("https://a.it/x");
    expect(hrefSicuro("mailto:info@example.test")).toBe("mailto:info@example.test");
    expect(hrefSicuro("/privacy-policy")).toBe("/privacy-policy");
    expect(hrefSicuro("javascript:alert(1)")).toBeNull();
    expect(hrefSicuro("http://a.it")).toBeNull();
    expect(hrefSicuro("//altro.sito")).toBeNull();
    // Anche con le parentesi dentro l'indirizzo il collegamento si legge tutto (niente «)» avanzata nel testo).
    expect(pezziInLinea("[x](javascript:alert(1)).")).toEqual([{ tipo: "testo", testo: "x" }, { tipo: "testo", testo: "." }]);
    expect(pezziInLinea("[w](https://it.wikipedia.org/wiki/A_(b))")[0]).toMatchObject({ tipo: "link", href: "https://it.wikipedia.org/wiki/A_(b)" });
  });

  it("niente HTML: i segni restano testo", () => {
    const b = leggiMarkdown("<script>alert(1)</script>");
    expect(b).toEqual([{ tipo: "paragrafo", pezzi: [{ tipo: "testo", testo: "<script>alert(1)</script>" }] }]);
  });

  it("ancore delle clausole uguali alle pagine di prima", () => {
    expect(ancoraClausola("A.10 Danni")).toBe("a10");
    expect(ancoraClausola("B. Prenotazione")).toBe("b");
    expect(ancoraClausola("Premessa")).toBeNull();
    expect(leggiMarkdown("### A.10 Danni")[0]).toMatchObject({ tipo: "titolo", livello: 3, id: "a10" });
  });
});
