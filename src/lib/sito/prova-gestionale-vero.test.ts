// Differenze trovate provando il sito con il gestionale vero 1.0.268 in locale (16/12/2026, scripts/gestionale-vero.mts):
// con il gestionale finto non si vedevano. Dati inventati.
import { describe, expect, it } from "vitest";

import { avvisoPosto, postoLiberato, type CheckinStato } from "./checkin";
import { dataLunga, euro, numero } from "./formati";
import { motivoComune, nomeModelli, prezzoExtra } from "./prenotazione";
import { nomeRiga } from "./righe";

const pulito = (x: string) => x.replace(/[  ]/g, " ");

describe("prova con il gestionale vero", () => {
  it("extra: le categorie della seconda fascia pagano il loro prezzo", () => {
    const x = { priceCents: 700, priceTier2Cents: 900 };
    expect(prezzoExtra(x, { protectionTier: 1 })).toBe(700);
    expect(prezzoExtra(x, { protectionTier: 2 })).toBe(900);
    expect(prezzoExtra({ ...x, priceTier2Cents: null }, { protectionTier: 2 })).toBe(700);
    expect(prezzoExtra(x, null)).toBe(700);
  });

  it("nessuna auto: si dice il motivo che vale per tutte", () => {
    const chiuso = { reason: "x", reasonCode: "branch_closed_day" };
    const esaurita = { reason: "Esaurita per queste date", reasonCode: "not_available" };
    const durata = (n: number) => ({ reason: "x", reasonCode: "min_duration", reasonValue: n });
    expect(motivoComune([esaurita, chiuso])).toEqual({ chiave: "sito.errori.branch_closed_day" });
    expect(motivoComune([{ reason: "x", reasonCode: "after_hours_not_available", reasonLeg: "pickup" }])).toEqual({ chiave: "sito.motivo.orario.pickup" });
    expect(motivoComune([durata(3), durata(3)])).toEqual({ chiave: "sito.motivo.durata_minima", valori: { n: 3 } });
    expect(motivoComune([durata(3), durata(5)])).toBeNull();
    expect(motivoComune([esaurita, esaurita])).toBeNull();
    expect(motivoComune([esaurita, durata(3)])).toBeNull();
    expect(motivoComune([])).toBeNull();
  });

  it("importi e numeri con il punto delle migliaia anche in italiano", () => {
    expect(pulito(euro(350000, "it-IT"))).toBe("3.500,00 €");
    expect(pulito(euro(120000, "es-ES"))).toBe("1.200,00 €");
    expect(pulito(euro(13600, "it-IT"))).toBe("136,00 €");
    expect(numero(2000, "it-IT")).toBe("2.000");
  });

  it("un istante dopo mezzanotte ha il giorno di Roma, una data resta quella", () => {
    expect(dataLunga("2026-12-15T23:42:44.000Z", "it-IT")).toBe("16 dicembre 2026");
    expect(dataLunga("2026-12-15", "it-IT")).toBe("15 dicembre 2026");
    expect(dataLunga("non una data", "it-IT")).toBe("non una data");
  });

  it("riga di una prenotazione importata: niente «1 giorno» inventato", () => {
    const t = (k: string) => (k === "sito.riga.noleggio" ? "Miete" : "");
    const tp = (_k: string, n: number) => `${n} Tage`;
    expect(nomeRiga({ kind: "noleggio", code: "noleggio", label: "Rental", quantity: 1 }, "de", t, tp)).toBe("Miete");
    expect(nomeRiga({ kind: "noleggio", code: "noleggio", label: "Rental, 3 days", quantity: 3 }, "de", t, tp)).toBe("Miete · 3 Tage");
  });

  it("«o similare» dello staff diventa quello della lingua, una volta sola", () => {
    expect(nomeModelli("Fiat Panda o similare", "oder ähnlich")).toBe("Fiat Panda oder ähnlich");
    expect(nomeModelli("Citroën C3, Toyota Aygo X o similari", "or similar")).toBe("Citroën C3, Toyota Aygo X or similar");
    expect(nomeModelli("Fiat Panda", "o similare")).toBe("Fiat Panda o similare");
    expect(nomeModelli("Fiat Panda o simile", "")).toBe("Fiat Panda");
    expect(nomeModelli(null, "o similare")).toBeNull();
  });

  it("check-in: la stessa persona scritta in un altro posto libera il primo", () => {
    const st = (...n: number[]) => ({ drivers: n.map((x) => ({ n: x })) }) as Pick<CheckinStato, "drivers">;
    expect(postoLiberato(st(1), st(2))).toBe(1);
    expect(postoLiberato(st(1), st(1, 2))).toBeNull();
    expect(postoLiberato(st(), st(1))).toBeNull();
    // Rosso solo se manca il principale; un aggiuntivo doppione è una nota e non c'è niente da reinserire.
    expect(avvisoPosto(postoLiberato(st(1), st(2)), st(2))).toBe("manca_principale");
    expect(avvisoPosto(postoLiberato(st(1, 2), st(1)), st(1))).toBe("doppione");
    expect(avvisoPosto(postoLiberato(st(1, 2, 3), st(1, 3)), st(1, 3))).toBe("doppione");
    expect(avvisoPosto(1, st(1, 2))).toBeNull();
    expect(avvisoPosto(null, st(1))).toBeNull();
  });
});
