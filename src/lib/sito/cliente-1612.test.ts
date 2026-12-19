/**
 * Prova del sito con gli occhi di un cliente (16/12/2026): una prova per ogni correzione. Le regole pure si provano qui; ciò che
 * vive nei componenti si controlla sul sorgente, perché le prove girano senza browser.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { indirizzoSede } from "@/components/sito/sedi";
import { CHIAVI_ESITO, CHIAVI_PRENOTA } from "@/i18n/gruppi";
import { CODICI_LINGUA } from "@/i18n/lingue";
import { chiaveChiesta } from "@/i18n/risolvi";

import { annulloScaduto, frasiPrimaDiPagare } from "./aiuto";
import { romeToIso } from "./fuso";
import { franchigiaPerCliente, iconaExtra } from "./prenotazione";
import { EXTRA_DEL_CATALOGO, nomeExtra, nomeProtezione, nomeRiga, rigaProtezione, senzaProtezione } from "./righe";

const radice = path.resolve(import.meta.dirname, "../..");
const leggi = (f: string) => fs.readFileSync(path.join(radice, f), "utf8").replaceAll("\r\n", "\n");
const diz = Object.fromEntries(
  CODICI_LINGUA.map((l) => [l, JSON.parse(leggi(`i18n/sito/${l}.json`)) as Record<string, string>]),
) as Record<(typeof CODICI_LINGUA)[number], Record<string, string>>;
const PRENOTA = leggi("routes/{-$lang}/prenota.$passo.tsx");
const PRENOTAZIONE = leggi("routes/{-$lang}/prenotazione/$code.tsx");
const PERCORSO = leggi("components/sito/percorso.tsx");

describe("n. 1: chi resta senza protezione lo legge, con la franchigia", () => {
  const nessuna = { code: "NESSUNA_PROTEZIONE" };
  const basic = { code: "BASIC" };
  const noleggio = { kind: "noleggio" };
  const riga = { kind: "protezione" };
  it("la riga si aggiunge solo con «Nessuna protezione» e se il gestionale non ne manda una", () => {
    expect(senzaProtezione(nessuna)).toBe(true);
    expect(senzaProtezione(basic)).toBe(false);
    expect(senzaProtezione(null)).toBe(false);
    expect(rigaProtezione([noleggio], nessuna)).toEqual({ mancante: true, franchigia: true });
    expect(rigaProtezione([noleggio, riga], basic)).toEqual({ mancante: false, franchigia: true });
  });
  it("non scelta, o di una prenotazione che non la dice (broker, importate): nessuna riga inventata", () => {
    expect(rigaProtezione([noleggio], null)).toEqual({ mancante: false, franchigia: false });
    expect(rigaProtezione([noleggio, riga], null)).toEqual({ mancante: false, franchigia: false });
  });
  it("prezzo ancora della scelta di prima: niente franchigia accanto alla protezione sbagliata", () => {
    expect(rigaProtezione([noleggio, riga], nessuna)).toEqual({ mancante: false, franchigia: false });
    expect(rigaProtezione([noleggio], basic)).toEqual({ mancante: false, franchigia: false });
  });
  it("testo nelle 9 lingue, per il percorso e per la pagina della prenotazione", () => {
    for (const l of CODICI_LINGUA) expect(diz[l]["sito.riga.protezione_nessuna"], l).toBeTruthy();
    for (const g of [CHIAVI_PRENOTA, CHIAVI_ESITO])
      for (const k of ["sito.riga.protezione_nessuna", "sito.prenota.franchigia"]) expect(chiaveChiesta(k, g), k).toBe(true);
  });
  const t = (l: keyof typeof diz) => (k: string) => diz[l][k] ?? "";
  it("la scheda dice che resta senza nella lingua del cliente, finché il gestionale dà il nome italiano", () => {
    const p = { code: "NESSUNA_PROTEZIONE", name: "Nessuna protezione" };
    expect(nomeProtezione(p, "it", t("it"))).toBe("Nessuna protezione");
    expect(nomeProtezione(p, "en", t("en"))).toBe("Protection: none");
    for (const l of CODICI_LINGUA) if (l !== "it") expect(nomeProtezione(p, l, t(l)), l).not.toBe(p.name);
    expect(nomeProtezione({ ...p, name: "No protection" }, "de", t("de"))).toBe("No protection");
    expect(nomeProtezione({ code: "BASIC", name: "Basic" }, "de", t("de"))).toBe("Basic");
  });
  it("franchigia «up to the value of the vehicle» data a una lingua non scritta dall'ufficio: si legge tradotta (17/12/2026)", () => {
    const f = (deductibleNote: string, l: keyof typeof diz) =>
      franchigiaPerCliente({ deductibleNote, byCategory: [{ categoryId: "c", dailyPriceCents: 0, depositCents: null, damageVehicleValue: true }] }, l, t(l));
    const inglese = "up to the value of the vehicle";
    const visti = new Set<string | null>();
    for (const l of CODICI_LINGUA) {
      if (l === "it" || l === "en") {
        expect(f(inglese, l), l).toBe(inglese);
        continue;
      }
      expect(f(inglese, l), l).toBe(diz[l]["sito.riga.franchigia_valore"]);
      expect(f(inglese, l), l).not.toBe(inglese);
      for (const x of [" Up to the  value of the vehicle. ", "UP TO THE VALUE OF THE VEHICLE"]) expect(f(x, l), l).toBe(f(inglese, l));
      visti.add(f(inglese, l));
    }
    expect(visti.size).toBe(7);
    // Qualunque altro testo resta com'è: importi, frasi più lunghe, traduzioni scritte dall'ufficio.
    for (const x of ["€2,000 (€3,500 for SUVs, minibuses and vans)", "up to the value of the vehicle, theft included", "€2,000 up to the value of the vehicle", "bis zum Fahrzeugwert"])
      for (const l of CODICI_LINGUA) expect(f(x, l), l).toBe(x);
    for (const g of [CHIAVI_PRENOTA, CHIAVI_ESITO]) expect(chiaveChiesta("sito.riga.franchigia_valore", g)).toBe(true);
  });
  it("a costo zero niente «Inclusa»; riga e franchigia nel riepilogo, sopra il bottone e nella prenotazione", () => {
    expect(PRENOTA).not.toContain("paginaProtezione.inclusa");
    expect(PERCORSO.match(/<RighePrezzo/g)).toHaveLength(1);
    expect(PRENOTAZIONE.match(/<RighePrezzo/g)).toHaveLength(1);
    expect(PRENOTA).toContain('senzaProtezione(protezione) ? t("sito.riga.protezione_nessuna")');
  });
  it("n. 8: la franchigia è sempre isolata, anche nella pagina in arabo", () => {
    for (const f of [PRENOTA, PERCORSO]) expect(f).not.toMatch(/t\("sito\.prenota\.franchigia"\)\}:(<\/strong>)? \{/);
    expect(PRENOTA.match(/<bdi>\{franchigiaPerCliente/g)).toHaveLength(2);
    expect(PERCORSO).toContain("<bdi>{franchigia}</bdi>");
  });
});

describe("n. 2: termine per cancellare senza penale già passato", () => {
  const ritiro = romeToIso("2026-12-20", "10:00");
  const ora = (h: number) => new Date(ritiro).getTime() - h * 3_600_000;
  it("le ore sono quelle del gestionale: gratis se ne mancano almeno tante, come nel suo conto", () => {
    expect(annulloScaduto({ ore: 48 }, ritiro, ora(49))).toBe(false);
    expect(annulloScaduto({ ore: 48 }, ritiro, ora(48))).toBe(false);
    expect(annulloScaduto({ ore: 48 }, ritiro, ora(47.9))).toBe(true);
    expect(annulloScaduto({ ore: 24 }, ritiro, ora(47.9))).toBe(false);
    expect(annulloScaduto({}, ritiro, ora(1))).toBe(false);
  });
  it("scaduto: niente «senza penale fino a», si dice la penale; non scaduto: come prima", () => {
    expect(frasiPrimaDiPagare({ ore: 48, penale: "80,00 €" }, true, true)).toEqual([
      "sito.prenota.annullo_scaduto",
      "sito.prenota.annullo_scaduto_penale",
      "sito.aiuto_art.carte.3",
    ]);
    expect(frasiPrimaDiPagare({ ore: 48 }, false, true)).toEqual(["sito.prenota.annullo_scaduto", "sito.prenota.annullo_scaduto_penale_senza"]);
    expect(frasiPrimaDiPagare({ ore: 48 }, false, false)[0]).toBe("sito.aiuto_art.cancellazione.0");
    expect(frasiPrimaDiPagare({}, false, true)).toEqual([]);
  });
  it("testi nelle 9 lingue con i segnaposto, senza ore né importi scritti a mano", () => {
    for (const l of CODICI_LINGUA) {
      expect(diz[l]["sito.prenota.annullo_scaduto"], l).toContain("{ore}");
      expect(diz[l]["sito.prenota.annullo_scaduto_penale"], l).toContain("{penale}");
      for (const k of ["annullo_scaduto", "annullo_scaduto_penale", "annullo_scaduto_penale_senza"]) expect(diz[l][`sito.prenota.${k}`], `${l} ${k}`).toMatch(/^\D+$/);
    }
    expect(PRENOTA).toContain("annulloScaduto(valoriRegole, romeToIso(viaggio.trip.dateFrom, viaggio.trip.timeFrom), Date.now())");
  });
});

describe("n. 3: nomi degli extra nella lingua della pagina", () => {
  const t = (l: keyof typeof diz) => (k: string) => diz[l][k] ?? "";
  const tp = (k: string, n: number) => `${n} ${k}`;
  const catene = { code: "CATENE_DA_NEVE", name: "Catene da neve" };
  it("ogni extra del tariffario ha il nome nelle 9 lingue, e quello italiano è quello del gestionale", () => {
    for (const [code, nome] of Object.entries(EXTRA_DEL_CATALOGO)) {
      expect(diz.it[`sito.riga.extra.${code}`]).toBe(nome);
      for (const l of CODICI_LINGUA) {
        expect(diz[l][`sito.riga.extra.${code}`], `${l} ${code}`).toBeTruthy();
        if (l !== "it") expect(nomeExtra({ code, name: nome }, l, t(l)), `${l} ${code}`).not.toBe(nome);
      }
    }
    for (const g of [CHIAVI_PRENOTA, CHIAVI_ESITO]) expect(chiaveChiesta("sito.riga.extra.CATENE_DA_NEVE", g)).toBe(true);
  });
  it("si traduce solo il nome italiano del tariffario; un nome diverso del gestionale resta", () => {
    expect(nomeExtra(catene, "en", t("en"))).toBe("Snow chains");
    expect(nomeExtra({ ...catene, name: " catene da  NEVE" }, "de", t("de"))).toBe("Schneeketten");
    expect(nomeExtra({ ...catene, name: "Winter chains" }, "en", t("en"))).toBe("Winter chains");
    expect(nomeExtra({ code: "EXTRA_NUOVO", name: "Portabici" }, "en", t("en"))).toBe("Portabici");
  });
  it("i pesi dei seggiolini non vanno a capo in mezzo, e in arabo sono scritti a parole (il trattino si leggeva al contrario)", () => {
    for (const l of CODICI_LINGUA)
      if (l !== "it") for (const c of ["SEGGIOLINO_NEONATI", "SEGGIOLINO_BAMBINI"]) expect(diz[l][`sito.riga.extra.${c}`], `${l} ${c}`).not.toMatch(/\d-\d/);
    expect(diz.ar["sito.riga.extra.SEGGIOLINO_BAMBINI"]).toContain("من 9 إلى 18");
  });
  it("in italiano non cambia niente", () => {
    expect(nomeExtra(catene, "it", t("it"))).toBe("Catene da neve");
    expect(nomeExtra({ ...catene, name: "Catene" }, "it", t("it"))).toBe("Catene");
  });
  it("lo stesso nome nelle righe del prezzo, con «(WeRent First)» conservato", () => {
    const riga = (code: string, label: string) => ({ kind: "extra", code, label, quantity: 1 });
    expect(nomeRiga(riga("CATENE_DA_NEVE", "Catene da neve"), "en", t("en"), tp)).toBe("Snow chains");
    expect(nomeRiga(riga("CATENE_DA_NEVE", "Catene da neve"), "it", t("it"), tp)).toBe("Catene da neve");
    expect(nomeRiga(riga("CONDUCENTE_AGGIUNTIVO", "Conducente aggiuntivo (WeRent First)"), "fr", t("fr"), tp)).toBe("Conducteur supplémentaire (WeRent First)");
  });
});

describe("n. 7: icona degli extra", () => {
  it("il seggiolino solo ai seggiolini, la patente solo al conducente aggiuntivo", () => {
    const con = (i: string) => Object.keys(EXTRA_DEL_CATALOGO).filter((c) => iconaExtra(c) === i);
    expect(con("seggiolino")).toEqual(["SEGGIOLINO_NEONATI", "SEGGIOLINO_BAMBINI"]);
    expect(con("patente")).toEqual(["CONDUCENTE_AGGIUNTIVO"]);
    expect(con("neve")).toEqual(["CATENE_DA_NEVE"]);
  });
});

describe("n. 6: indirizzo della sede con la città una volta sola", () => {
  const ind = (address: string, city: string, postalCode: string | null = null, province: string | null = null) =>
    indirizzoSede({ address, city, postalCode, province });
  it("città già nell'indirizzo, anche con maiuscole diverse: resta l'indirizzo del gestionale", () => {
    expect(ind("Via Ruanda 11, 07026 Olbia (SS)", "Olbia")).toBe("Via Ruanda 11, 07026 Olbia (SS)");
    expect(ind("Via Ruanda 11, 07026 OLBIA (ss)", "Olbia", "07026", "SS")).toBe("Via Ruanda 11, 07026 OLBIA (ss)");
    expect(ind("Via A. Grandi 21/A, Peschiera Borromeo (MI)", "Peschiera  Borromeo")).toBe("Via A. Grandi 21/A, Peschiera Borromeo (MI)");
    expect(ind("Via Ruanda 11 07026 Olbia", "olbia")).toBe("Via Ruanda 11 07026 Olbia");
  });
  it("città assente o solo nel nome della via: si aggiunge, con CAP e provincia se ci sono", () => {
    expect(ind("Via Ruanda 11", "Olbia", "07026", "SS")).toBe("Via Ruanda 11, 07026 Olbia (SS)");
    expect(ind("Via Olbia 3", "Olbia")).toBe("Via Olbia 3, Olbia");
    expect(ind("Via Bacco 11, 09067 Elmas (CA)", "Cagliari")).toBe("Via Bacco 11, 09067 Elmas (CA), Cagliari");
    expect(ind("", "Olbia")).toBe("Olbia");
  });
});

describe("n. 9: supplemento fuori orario già nel prezzo dell'elenco", () => {
  it("la scheda dell'auto lo dice, con l'importo del gestionale, nelle 9 lingue", () => {
    for (const l of CODICI_LINGUA) expect(diz[l]["sito.prenota.gia_compreso"], l).toMatch(/\{voce\}.*\{importo\}/);
    const scheda = PERCORSO.slice(PERCORSO.indexOf("export function SchedaAuto"), PERCORSO.indexOf("function Voce("));
    expect(scheda).toContain('l.kind === "fuori_orario" && l.totalCents > 0');
    expect(scheda).toContain('t("sito.prenota.gia_compreso"');
  });
});

describe("(19/12/2026) scelta dell'auto come il modello: il dettaglio si apre sotto la riga", () => {
  const scheda = PERCORSO.slice(PERCORSO.indexOf("export function SchedaAuto"), PERCORSO.indexOf("function Voce("));
  it("«Scegli» apre il dettaglio, «Continua» va al passo dopo; lo stato per i lettori di schermo", () => {
    expect(scheda).toContain("onClick={onApri ?? onScegli}");
    expect(scheda).toMatch(/onClick=\{onScegli\} data-testid="auto-continua"/);
    expect(scheda).toContain('"aria-expanded": aperta');
    expect(scheda).toContain("disponibile && onApri && aperta");
  });
  it("stile del dettaglio aperto: la regola base batte quella dell'elenco a tendina, quella del telefono viene dopo", () => {
    const css = leggi("styles/sito-pagine.css");
    const base = css.indexOf(".auto .auto__aperto {\n    border-top");
    const telefono = css.indexOf(".auto .auto__aperto {\n      padding: 12px 16px 16px;");
    expect(base).toBeGreaterThan(0);
    expect(css.slice(base, base + 160)).toContain("padding: 12px 22px 18px;");
    expect(telefono).toBeGreaterThan(base);
    expect(css).toContain(".elenco-auto:has(.auto--aperta) > li {\n    align-self: start;");
  });
  it("testi del dettaglio nelle 9 lingue, per tutte le alimentazioni del gestionale", () => {
    const alimentazioni = /const ALIMENTAZIONI = \[([^\]]+)\]/.exec(PERCORSO)![1]!.split(",").map((x) => x.trim().replace(/"/g, ""));
    expect(alimentazioni).toEqual(["benzina", "diesel", "ibrida", "ibrida_plugin", "elettrica", "gpl", "metano"]);
    for (const l of CODICI_LINGUA) {
      const base = JSON.parse(leggi(`i18n/${l}.json`)) as Record<string, string>;
      for (const a of alimentazioni) expect(base[`dati.alimentazione.${a}`], `${l} ${a}`).toBeTruthy();
      for (const k of ["dettaglioHTML.continua", "schedaAuto.chiudi", "schedaAuto.scegli"]) expect(base[k], `${l} ${k}`).toBeTruthy();
    }
  });
});

describe("n. 11: prenotazione annullata", () => {
  it("niente «Cosa portare» né «Pagato 0,00 €»; totale e pagato dicono che cosa sono", () => {
    expect(PRENOTAZIONE).toContain('t(annullata ? "sito.prenota.serve_aiuto" : "paginaConferma.cosa_portare")');
    expect(PRENOTAZIONE).toMatch(/\{annullata \? null : \(\s*<ul className="elenco-spunte">/);
    expect(PRENOTAZIONE).toMatch(/annullata && b\.paidCents <= 0 \? null : \(\s*<div className="pagamenti">/);
    expect(PRENOTAZIONE).toContain('t(annullata ? "sito.gestisci.totale_annullata" : "riepilogoHTML.totale")');
    expect(PRENOTAZIONE).toContain('t(annullata ? "sito.gestisci.pagato_netto" : "sito.esito.pagato")');
    for (const l of CODICI_LINGUA)
      for (const k of ["sito.gestisci.totale_annullata", "sito.gestisci.pagato_netto", "sito.prenota.serve_aiuto"]) expect(diz[l][k], `${l} ${k}`).toBeTruthy();
  });
});
