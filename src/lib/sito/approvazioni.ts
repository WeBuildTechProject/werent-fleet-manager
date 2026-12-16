/**
 * Testi legali scritti nel sito e loro approvazione. I testi integrali che arrivano dal gestionale hanno il loro stato
 * (`status` di `GET /testi-legali/:tipo`) e si approvano là.
 *
 * COME SI APPROVA: quando il responsabile dice «approvo», si scrive la data (AAAA-MM-GG) in `TUTTI_APPROVATI_IL`, una riga
 * sola; se ne approva solo alcuni, la data va nella riga del testo. Finché la data manca, la pagina mostra «Bozza da
 * approvare», anche sul sito pubblico. Chi cambia un testo già approvato rimette `null`.
 */
export const TUTTI_APPROVATI_IL: string | null = null;

export const APPROVATI_IL = {
  /** Accessibilità, 9 lingue: `sito.legale.accessibilita.*`. */
  accessibilita: null,
  /** Cookie policy, 9 lingue: `sito.cookie.*` ed elenco `RIGHE_COOKIE` (components/sito/legale.tsx). */
  cookie: null,
  /** «Misurazione e annunci» dentro privacy e cookie, 9 lingue: `sito.legale.misura.*`. Da validare col consulente privacy. */
  misurazione: null,
  /** Sintesi della privacy nelle 8 lingue diverse dall'italiano: `sito.legale.privacy.*` e `privacy.*`. */
  privacy_sintesi: null,
  /** Sintesi di termini e condizioni nelle 8 lingue diverse dall'italiano: `sito.legale.termini.*`. */
  termini_sintesi: null,
  /** Riserva italiana se il gestionale non risponde: privacy del sito di prima (`lib/privacy.ts`). */
  privacy_riserva: null,
  /** Riserva italiana se il gestionale non risponde: termini e condizioni dall'archivio del sito di prima. */
  termini_riserva: null,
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
