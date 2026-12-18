import { describe, expect, it } from "vitest";

import { recapitoDellaPagina, senzaNumeri, senzaWhatsapp } from "./whatsapp";

const GRUPPI = [{ codici: ["CAG", "OLB"] }, { codici: ["LIN"] }];
const chi = (pagina: string, da?: unknown) => recapitoDellaPagina(GRUPPI, pagina, da)?.codici[0];

describe("pulsante WhatsApp fisso", () => {
  it("scrive alla sede della ricerca, poi a quella della pagina, altrimenti al primo gruppo", () => {
    expect(chi("/prenota/auto", "LIN")).toBe("LIN");
    expect(chi("/prenota/auto", "OLB")).toBe("CAG");
    expect(chi("/sedi/lin")).toBe("LIN");
    expect(chi("/")).toBe("CAG");
    expect(chi("/", "XXX")).toBe("CAG");
    expect(chi("/", ["LIN"])).toBe("CAG");
    expect(recapitoDellaPagina([], "/", "LIN")).toBeUndefined();
  });
  it("non c'è dove si scrivono i dati o si paga, nel check-in e nell'area clienti", () => {
    for (const p of ["/prenota/dati", "/prenotazione/esito", "/prenotazione/ABC", "/checkin/ABC", "/area", "/area/documenti", "/accedi", "/gestisci", "/aziende", "/partner"]) expect(senzaWhatsapp(p)).toBe(true);
    for (const p of ["/", "/prenota/auto", "/prenota/protezione", "/prenota/extra", "/sedi/lin", "/contatti", "/furgoni"]) expect(senzaWhatsapp(p)).toBe(false);
  });
});

describe("aziende e partner senza numeri (A5 del 18/12/2026)", () => {
  it("solo quelle due pagine", () => {
    for (const p of ["/aziende", "/partner", "/aziende/"]) expect(senzaNumeri(p)).toBe(true);
    for (const p of ["/", "/contatti", "/sedi/lin", "/furgoni", "/aziendale"]) expect(senzaNumeri(p)).toBe(false);
  });
});
