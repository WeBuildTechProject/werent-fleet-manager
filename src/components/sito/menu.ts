/**
 * Voci di menu e piè del sito nuovo (gruppi della demo: `gruppiMenu`, `disegnaPiede` in app.js).
 * Per ora puntano alle pagine che esistono già (in italiano); le voci della demo senza pagina (mensile, aiuto, chi
 * siamo, partner, First, check-in, accessibilità) arrivano con i pacchetti P4-P12. «Accedi» e «Gestisci prenotazione»
 * aprono il foglio «In arrivo» finché non ci sono le pagine nuove (P6, P8).
 */
import type { NomeIcona } from "./icona";

export type Voce =
  | { chiave: string; icona: NomeIcona; href: string; inArrivo?: never }
  | { chiave: string; icona: NomeIcona; inArrivo: true; href?: never };

export type Gruppo = { titolo: string; voci: Voce[] };

export const GRUPPI_CASSETTO: Gruppo[] = [
  {
    titolo: "disegnaCassetto.il_tuo_account",
    voci: [{ chiave: "m_accedi", icona: "utente", inArrivo: true }],
  },
  {
    titolo: "m_prenota",
    voci: [
      { chiave: "m_auto", icona: "auto-l", href: "/prenota" },
      { chiave: "m_furgoni", icona: "furgone-l", href: "/veicoli-commerciali" },
      { chiave: "gruppiMenu.per_aziende", icona: "palazzo", href: "/business" },
    ],
  },
  { titolo: "m_tuo", voci: [{ chiave: "gestisci", icona: "doc", inArrivo: true }] },
  {
    titolo: "m_assistenza",
    voci: [
      { chiave: "m_contatti", icona: "chat", href: "/contatti" },
      { chiave: "m_sedi", icona: "pin", href: "/dove-siamo" },
    ],
  },
];

export const LEGALI = [
  { chiave: "m_privacy", href: "/privacy-policy" },
  { chiave: "m_cookie", href: "/cookie-policy" },
  { chiave: "m_termini", href: "/termini-e-condizioni" },
] as const;

export const COLONNE_PIEDE: { titolo: string; voci: { chiave: string; href: string }[] }[] = [
  {
    titolo: "p_prodotti",
    voci: [
      { chiave: "m_auto", href: "/prenota" },
      { chiave: "m_furgoni", href: "/veicoli-commerciali" },
    ],
  },
  // «WeRent Business» è un nome: si scrive uguale in tutte le lingue (come nella demo).
  { titolo: "p_aziende", voci: [{ chiave: "=WeRent Business", href: "/business" }] },
  {
    titolo: "p_assistenza",
    voci: [
      { chiave: "m_contatti", href: "/contatti" },
      { chiave: "m_sedi", href: "/dove-siamo" },
    ],
  },
  {
    titolo: "p_sedi",
    voci: [
      { chiave: "dati.sedi.CAG.breve", href: "/dove-siamo" },
      { chiave: "dati.sedi.OLB.breve", href: "/dove-siamo" },
      { chiave: "dati.sedi.LIN.breve", href: "/dove-siamo" },
    ],
  },
];

/** Testo di una voce: le chiavi che iniziano con «=» sono nomi da scrivere così come sono. */
export function testoVoce(chiave: string, t: (k: string) => string): string {
  return chiave.startsWith("=") ? chiave.slice(1) : t(chiave);
}
