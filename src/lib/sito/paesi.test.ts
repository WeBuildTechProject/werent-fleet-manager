import { describe, expect, it } from "vitest";

import { paesi } from "./paesi";

describe("elenco dei paesi del check-in (controllo di qualità del 16/12/2026, n. 27)", () => {
  it("nomi nella lingua della pagina, sigla di due lettere come valore, senza doppioni né gruppi", () => {
    const it_ = paesi("it-IT");
    expect(it_.find((p) => p.codice === "IT")?.nome).toBe("Italia");
    expect(paesi("de-DE").find((p) => p.codice === "IT")?.nome).toBe("Italien");
    expect(it_.every((p) => /^[A-Z]{2}$/.test(p.codice))).toBe(true);
    const codici = it_.map((p) => p.codice);
    for (const x of ["EU", "UN", "UK", "SU", "YU", "ZZ"]) expect(codici).not.toContain(x);
    expect(codici).toContain("GB");
    expect(new Set(it_.map((p) => p.nome)).size).toBe(it_.length);
    expect(it_.length).toBeGreaterThan(200);
  });
});
