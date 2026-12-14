/**
 * Gruppi di chiavi che le pagine chiedono al server (vedi chiaveChiesta in risolvi.ts: «.» o «_» finale = prefisso).
 * Ogni pagina nuova aggiunge il suo gruppo: al browser arriva solo quello che serve.
 */

/** Testata, cassetto del menu, piè di pagina, scelta della lingua, nastro dell'anteprima, finestre «in arrivo». */
export const CHIAVI_COMUNI = [
  "salta",
  "aiuto",
  "gestisci",
  "accedi_registrati",
  "menu",
  "logo_aria",
  "in_arrivo",
  "m_",
  "p_",
  "lingue.",
  "gruppiMenu.",
  "disegnaCassetto.",
  "disegnaPiede.",
  "dati.sedi.",
  "sito.anteprima.",
  "sito.in_arrivo.",
  "sito.chiudi",
] as const;

/** Home nuova (minima, pacchetto P3: testata, foto, piè; il resto della home è il pacchetto P4). */
export const CHIAVI_HOME = [
  "aggiornaMeta.noleggio_auto",
  "h1_auto",
  "mottoHTML.il_prezzo_totale_prima_di",
  "altSfondo.immagine_illustrativa_suv_a_noleggio",
  "sito.home.",
] as const;
