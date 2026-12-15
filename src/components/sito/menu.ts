/**
 * Voci di menu e piè del sito nuovo (gruppi della demo: `gruppiMenu`, `disegnaPiede` in app.js).
 * (P4, 14/12/2026) Le voci puntano alle pagine nuove e si scrivono nella lingua della pagina (`hrefVoce`); le legali
 * sono in 9 lingue dal P7. (notte del 15/12/2026) Stesse voci e stessi gruppi della demo; manca solo «Registra la tua
 * azienda», che nel gestionale non esiste (docs/confronto-demo-sito.md).
 */
import type { NomeIcona } from "./icona";

export type Voce =
  | { chiave: string; icona: NomeIcona; href: string; inArrivo?: never }
  | { chiave: string; icona: NomeIcona; inArrivo: true; href?: never };

export type Gruppo = { titolo: string; voci: Voce[] };

export const GRUPPI_CASSETTO: Gruppo[] = [
  {
    titolo: "disegnaCassetto.il_tuo_account",
    // (P8) Accesso all'area cliente.
    voci: [{ chiave: "m_accedi", icona: "utente", href: "/accedi" }],
  },
  {
    titolo: "m_prenota",
    voci: [
      { chiave: "m_auto", icona: "auto-l", href: "/" },
      { chiave: "m_furgoni", icona: "furgone-l", href: "/furgoni" },
      { chiave: "m_mensile", icona: "mese", href: "/mensile" },
      { chiave: "gruppiMenu.per_aziende", icona: "palazzo", href: "/aziende" },
    ],
  },
  // (P6) Gestisci prenotazione senza account: numero ed email.
  {
    titolo: "m_tuo",
    voci: [
      { chiave: "gestisci", icona: "doc", href: "/gestisci" },
      { chiave: "m_checkin", icona: "checkin", href: "/checkin" },
      { chiave: "m_first", icona: "stella", href: "/first" },
      { chiave: "m_app", icona: "smartphone", href: "/app" },
    ],
  },
  {
    titolo: "m_assistenza",
    voci: [
      { chiave: "m_centro", icona: "aiuto", href: "/aiuto" },
      { chiave: "gruppiMenu.cancellazione", icona: "cal", href: "/aiuto/cancellazione" },
      { chiave: "m_cauzione", icona: "carta", href: "/aiuto/cauzione" },
      { chiave: "m_danni", icona: "scudo", href: "/aiuto/danni" },
      { chiave: "m_contatti", icona: "chat", href: "/contatti" },
      { chiave: "m_sedi", icona: "pin", href: "/sedi" },
    ],
  },
  {
    titolo: "p_werent",
    voci: [
      { chiave: "m_chi", icona: "info", href: "/chi-siamo" },
      { chiave: "m_partner", icona: "stretta", href: "/partner" },
      { chiave: "m_lavora", icona: "utente", href: "/lavora-con-noi" },
    ],
  },
];

/** (P7) Pagine legali con la grafica nuova, in 9 lingue (stessi indirizzi di prima più /accessibilita). */
export const LEGALI = [
  { chiave: "m_privacy", href: "/privacy-policy" },
  { chiave: "m_cookie", href: "/cookie-policy" },
  { chiave: "m_termini", href: "/termini-e-condizioni" },
  { chiave: "sito.legale.accessibilita.titolo", href: "/accessibilita" },
] as const;

export const COLONNE_PIEDE: { titolo: string; voci: { chiave: string; href: string }[] }[] = [
  {
    titolo: "p_prodotti",
    voci: [
      { chiave: "m_auto", href: "/" },
      { chiave: "m_furgoni", href: "/furgoni" },
      { chiave: "m_mensile", href: "/mensile" },
      { chiave: "m_first", href: "/first" },
      { chiave: "m_app", href: "/app" },
    ],
  },
  // «WeRent Business» è un nome: si scrive uguale in tutte le lingue (come nella demo).
  {
    titolo: "p_aziende",
    voci: [
      { chiave: "=WeRent Business", href: "/aziende" },
      { chiave: "p_fattura", href: "/aiuto/fattura-elettronica" },
    ],
  },
  {
    titolo: "p_assistenza",
    voci: [
      { chiave: "m_centro", href: "/aiuto" },
      { chiave: "gestisci", href: "/gestisci" },
      { chiave: "m_checkin", href: "/checkin" },
      { chiave: "m_contatti", href: "/contatti" },
      { chiave: "disegnaPiede.cancellazione", href: "/aiuto/cancellazione" },
      { chiave: "m_cauzione", href: "/aiuto/cauzione" },
      { chiave: "m_danni", href: "/aiuto/danni" },
    ],
  },
  {
    titolo: "p_werent",
    voci: [
      { chiave: "m_chi", href: "/chi-siamo" },
      { chiave: "m_lavora", href: "/lavora-con-noi" },
      { chiave: "m_partner", href: "/partner" },
    ],
  },
  {
    titolo: "p_sedi",
    voci: [
      { chiave: "dati.sedi.CAG.breve", href: "/sedi/cag" },
      { chiave: "dati.sedi.OLB.breve", href: "/sedi/olb" },
      { chiave: "dati.sedi.LIN.breve", href: "/sedi/lin" },
    ],
  },
];

/** Indirizzo di una voce nella lingua della pagina (dal P7 anche le legali sono in 9 lingue). */
export function hrefVoce(href: string, percorso: (p: string) => string): string {
  return percorso(href);
}

/** Testo di una voce: le chiavi che iniziano con «=» sono nomi da scrivere così come sono. */
export function testoVoce(chiave: string, t: (k: string) => string): string {
  return chiave.startsWith("=") ? chiave.slice(1) : t(chiave);
}
