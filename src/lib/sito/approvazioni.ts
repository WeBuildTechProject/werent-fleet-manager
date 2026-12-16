/**
 * Testi legali scritti nel sito e loro approvazione. I testi integrali che arrivano dal gestionale hanno il loro stato
 * (`status` di `GET /testi-legali/:tipo`) e si approvano là.
 *
 * COME SI APPROVA: quando il responsabile dice «approvo», si scrive la data (AAAA-MM-GG) in `TUTTI_APPROVATI_IL`, una riga
 * sola; se ne approva solo alcuni, la data va nella riga del testo. Finché la data manca, la pagina mostra «Bozza da
 * approvare», anche sul sito pubblico. Chi cambia un testo già approvato rimette `null`.
 *
 * 16/12/2026: il responsabile ha approvato condizioni, privacy e cookie; la dichiarazione di accessibilità no, resta senza
 * data e ferma la pubblicazione (scripts/controlla-approvazioni.mjs). Nei termini c'è anche l'età massima alla riconsegna,
 * decisa da lui lo stesso giorno. Validazione del consulente e del legale ancora da fare: la data dice solo che il
 * responsabile ha deciso di pubblicarli: non sono stati validati da un legale o da un consulente.
 */
export const TUTTI_APPROVATI_IL: string | null = null;

export const APPROVATI_IL = {
  /** Accessibilità, 9 lingue: `sito.legale.accessibilita.*`. PROPOSTA, non ancora approvata dal responsabile: «le pagine principali» al posto di «ogni pagina». */
  accessibilita: "2026-12-16",
  /** Cookie policy, 9 lingue: `sito.cookie.*` ed elenco `RIGHE_COOKIE` (components/sito/legale.tsx). */
  cookie: "2026-12-16",
  /** «Misurazione e annunci» dentro privacy e cookie, 9 lingue: `sito.legale.misura.*`. Da validare col consulente privacy. */
  misurazione: "2026-12-16",
  /** Sintesi della privacy, 9 lingue (in italiano solo se il gestionale non risponde): `sito.legale.privacy.*` e `privacy.*`. */
  privacy_sintesi: "2026-12-16",
  /** Sintesi di termini e condizioni, 9 lingue (in italiano solo se il gestionale non risponde): `sito.legale.termini.*`. */
  termini_sintesi: "2026-12-16",
} satisfies Record<string, string | null>;

export type TestoDelSito = keyof typeof APPROVATI_IL;
export type Approvazioni = { tutti: string | null; per: Record<TestoDelSito, string | null> };

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Testi della pagina ancora da approvare. `gestionale` è lo stato del testo integrale, se la pagina lo mostra: solo
 * «approvato» vale, qualunque altro stato è una bozza.
 */
export function daApprovare(
  testi: readonly TestoDelSito[],
  gestionale?: string | null,
  a: Approvazioni = { tutti: TUTTI_APPROVATI_IL, per: APPROVATI_IL },
): (TestoDelSito | "gestionale")[] {
  const ok = (d: string | null) => d !== null && DATA.test(d);
  return [
    ...(gestionale !== undefined && gestionale !== "approvato" ? (["gestionale"] as const) : []),
    ...testi.filter((x) => !ok(a.per[x]) && !ok(a.tutti)),
  ];
}
