/**
 * Percorso di una richiesta come lo intenderebbe il più generoso dei router (revisione del 16/12/2026). Prima i rimandi
 * guardavano l'indirizzo così com'era scritto, mentre il router decodifica: `/a%75th` apriva ancora la pagina di accesso di
 * prima. Serve solo per DECIDERE (rimandi e blocchi): alla pagina va sempre la richiesta originale.
 */

/** Oltre, l'indirizzo è costruito apposta: nessun collegamento vero è codificato più di due volte. */
const MASSIMO_DECODIFICHE = 4;

/** Decodificato fino in fondo, barre unite, `.` e `..` risolti, senza barra finale; null se non si può decodificare. */
export function percorsoSicuro(pathname: string): string | null {
  let p = pathname;
  for (let i = 0; ; i++) {
    let dopo: string;
    try {
      dopo = decodeURIComponent(p);
    } catch {
      return null;
    }
    if (dopo === p) break;
    if (i >= MASSIMO_DECODIFICHE) return null;
    p = dopo;
  }
  // Caratteri di controllo (a capo, NUL): nessuna pagina li ha e qualche lettore li salta.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(p)) return null;
  const pezzi: string[] = [];
  for (const x of p.split(/[\\/]+/)) {
    const pezzo = x.trim();
    if (pezzo === "..") pezzi.pop();
    else if (pezzo && pezzo !== ".") pezzi.push(pezzo);
  }
  return `/${pezzi.join("/")}`;
}

/** Pagine dello staff e area clienti del sito di prima: chiuse in ogni lingua e con ogni metodo. */
export const paginaChiusa = (percorso: string): boolean =>
  /^(\/(it|en|de|es|fr|pt|ru|ar|zh))?\/(auth|gestionale|area-clienti)(\/|$)/i.test(percorso);

/**
 * Rotte chiamate da altri programmi nel sito di prima: lavori a orario, avvisi di Stripe, email. Nel sito nuovo pagamenti,
 * email e comunicazioni passano dal gestionale e nessuna pagina le usa (16/12/2026).
 */
export const rottaDiPrima = (percorso: string): boolean => /^\/(api\/public|lovable)(\/|$)/i.test(percorso);

/** Funzioni del server del sito nuovo. Elenco delle ammesse, non delle vietate: un file nuovo fuori da qui resta chiuso. */
export const funzioneAmmessa = (file: string | undefined): boolean =>
  /^src\/(i18n\/testi\.functions|lib\/werent-booking\.functions|lib\/sito\/[\w-]+)\.ts$/.test((file ?? "").replace(/\\/g, "/"));
