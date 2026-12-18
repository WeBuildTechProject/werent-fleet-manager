/**
 * Due interruttori della misurazione (18/12/2026, richieste A2 e A3 di Alessio Biddiri, che segue gli annunci).
 * Tutti e due SPENTI: accenderli rovescia la decisione del responsabile del 16/12/2026 («senza consenso niente a Google»)
 * e contraddice l'informativa pubblicata (`sito.legale.misura.google_1` e `annunci_2`: «Senza il tuo consenso il sito non
 * carica il tag di Google e non invia nulla a Google»). Si accendono solo insieme al testo nuovo dell'informativa, nelle
 * 9 lingue, dopo il sì consapevole del responsabile (meglio se sentito il consulente privacy): proposta di testo e passi
 * in docs/consenso-sempre-caricato.md. Il codice dei due modi è già scritto e provato (src/lib/tracking.test.ts).
 */

/**
 * A3, Consent Mode v2 «avanzato»: il tag di Google si carica sempre, con tutto negato finché il cliente non sceglie
 * (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage` = denied, `wait_for_update: 500`) e con
 * `ads_data_redaction` finché la pubblicità è rifiutata. Google riceve segnali senza cookie anche da chi rifiuta.
 */
export const TAG_SEMPRE: boolean = false;

/**
 * A2, provenienza dell'annuncio (gclid, gbraid, wbraid, utm_*) tenuta nella memoria della scheda e mandata con la
 * prenotazione anche senza il sì alla pubblicità.
 */
export const PROVENIENZA_SEMPRE: boolean = false;

/**
 * Pagina di arrivo (prima pagina pubblica vista, con i soli parametri utm) salvata nella scheda e mandata con la
 * prenotazione, sempre e solo con il sì alla pubblicità. SPENTA: l'informativa (`sito.legale.misura.annunci_1` e il testo
 * integrale del gestionale) nomina i codici di Google e i parametri UTM, non la pagina di arrivo — rilievo della revisione
 * indipendente della 1.0.284 del gestionale, 18/12/2026. Si accende insieme alla versione nuova dell'informativa.
 */
export const PAGINA_DI_ARRIVO: boolean = false;
