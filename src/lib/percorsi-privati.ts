/**
 * (P8/P14, 14/12/2026) Pagine private e risposte delle funzioni del server: mai nei motori di ricerca né nelle cache
 * condivise (area cliente, accesso, check-in, gestione e percorso della prenotazione), in tutte le lingue. La vecchia
 * pagina `/prenota` (motore RentHub, sito vero) resta com'è: solo i passi nuovi `/prenota/<passo>`.
 * (gestionale 1.0.259) Anche le rotte dei file dell'area cliente e del check-in, `/api/sito/…`.
 */
export const PERCORSI_PRIVATI =
  /^(\/(en|de|es|fr|pt|ru|ar|zh))?\/((accedi|registrati|area|area-riservata|checkin|gestisci|prenotazione)(\/|$)|prenota\/)|^\/_serverFn\/|^\/api\/sito\//i;
export function percorsoPrivato(pathname: string): boolean {
  return PERCORSI_PRIVATI.test(pathname);
}

