/**
 * Prova del sito con gli occhi di un cliente (16/12/2026): una prova per ogni correzione. Le regole pure si provano qui; ciò che
 * vive nei componenti si controlla sul sorgente, perché le prove girano senza browser.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CHIAVI_ESITO, CHIAVI_PRENOTA } from "@/i18n/gruppi";
import { CODICI_LINGUA } from "@/i18n/lingue";
import { chiaveChiesta } from "@/i18n/risolvi";

import { rigaProtezione, senzaProtezione } from "./righe";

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
