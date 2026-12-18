/** Regole del pulsante WhatsApp fisso (src/components/sito/whatsapp.tsx): dove non c'è e a quale sede scrive. */

/**
 * Dati del conducente e pagamento, esito e gestione della prenotazione, check-in, accesso e area clienti.
 * (18/12/2026, richiesta A5 di Alessio Biddiri) Anche aziende e partner: lì il contatto è solo assistenza@werentsrl.com.
 */
const SENZA = /^\/(prenota\/dati|prenotazione|gestisci|checkin|accedi|registrati|area|area-riservata|aziende|partner)(\/|$)/;

/** (18/12/2026, A5) Aziende e partner: nessun numero nella pagina, nemmeno nel piede; si scrive ad assistenza@. */
export function senzaNumeri(pagina: string): boolean {
  return /^\/(aziende|partner)(\/|$)/.test(pagina);
}

/** `pagina`: percorso senza la lingua. */
export function senzaWhatsapp(pagina: string): boolean {
  return SENZA.test(pagina);
}

/** Sede cercata (`?da=LIN`), poi quella della pagina (`/sedi/lin`), altrimenti il primo gruppo. */
export function recapitoDellaPagina<G extends { codici: string[] }>(gruppi: readonly G[], pagina: string, cercata: unknown): G | undefined {
  const codice = typeof cercata === "string" && cercata ? cercata : /^\/sedi\/([a-z]{3})\/?$/i.exec(pagina)?.[1];
  return gruppi.find((g) => codice && g.codici.includes(codice.toUpperCase())) ?? gruppi[0];
}
