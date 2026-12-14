/**
 * Voci di menu e piè del sito nuovo (gruppi della demo: `gruppiMenu`, `disegnaPiede` in app.js).
 * (P4, 14/12/2026) Le voci puntano alle pagine nuove e si scrivono nella lingua della pagina (`hrefVoce`); le legali
 * restano le pagine di prima, solo in italiano. Le voci della demo ancora senza pagina (centro aiuto, check-in,
 * accessibilità) arrivano con i pacchetti P6-P12. «Accedi» e «Gestisci prenotazione» aprono il foglio «In arrivo»
 * finché non ci sono le pagine nuove (P6, P8).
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
  { titolo: "m_tuo", voci: [{ chiave: "gestisci", icona: "doc", href: "/gestisci" }] },
  {
    titolo: "m_assistenza",
    voci: [
      { chiave: "m_centro", icona: "aiuto", href: "/aiuto" },
      { chiave: "m_contatti", icona: "chat", href: "/contatti" },
      { chiave: "m_sedi", icona: "pin", href: "/sedi" },
    ],
  },
  {
    titolo: "m_info",
    voci: [
      { chiave: "m_chi", icona: "info", href: "/chi-siamo" },
      { chiave: "m_partner", icona: "stretta", href: "/partner" },
      { chiave: "m_first", icona: "stella", href: "/first" },
      { chiave: "m_app", icona: "smartphone", href: "/app" },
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
      { chiave: "m_app", href: "/app" },
    ],
  },
  // «WeRent Business» è un nome: si scrive uguale in tutte le lingue (come nella demo).
  {
    titolo: "p_aziende",
    voci: [
      { chiave: "=WeRent Business", href: "/aziende" },
      { chiave: "m_partner", href: "/partner" },
    ],
  },
  {
    titolo: "p_assistenza",
    voci: [
      { chiave: "m_centro", href: "/aiuto" },
      { chiave: "gestisci", href: "/gestisci" },
      { chiave: "m_contatti", href: "/contatti" },
      { chiave: "m_sedi", href: "/sedi" },
      { chiave: "m_chi", href: "/chi-siamo" },
      { chiave: "m_lavora", href: "/lavora-con-noi" },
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
