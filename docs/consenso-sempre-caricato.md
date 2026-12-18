# Consenso «sempre caricato» (A3) e provenienza degli annunci: pronti, SPENTI

Stato al 18/12/2026. Richieste A2 (ultima parte) e A3 di Alessio Biddiri, che segue gli annunci
(`PROMPT-TRACCIAMENTO-STABILITA-ALESSIO-18-12.md`).

## Cosa c'è oggi online

- Senza consenso il sito **non carica** il tag di Google e non manda niente a Google (decisione del responsabile del
  16/12/2026).
- Chi sceglie: il tag parte con il Consent Mode v2 già giusto (`ad_storage`, `ad_user_data`, `ad_personalization`,
  `analytics_storage` secondo la scelta; `ads_data_redaction` se la pubblicità è rifiutata).
- La provenienza dell'annuncio (gclid, gbraid, wbraid, utm_*) si salva e va con la prenotazione solo con il sì alla
  pubblicità.
- L'informativa pubblicata lo promette per iscritto, nelle 9 lingue: `sito.legale.misura.google_1` («Senza il tuo
  consenso il sito non carica il tag di Google e non invia nulla a Google») e `sito.legale.misura.annunci_2` («Li
  conserviamo solo se accetti la pubblicità»).

## Cosa chiede Alessio

1. **A3**: caricare sempre il tag, con tutto negato finché il cliente non sceglie (`wait_for_update: 500`), così Google
   riceve i segnali senza cookie anche da chi rifiuta o non sceglie, e stima meglio le prenotazioni.
2. **A2**: salvare sempre la provenienza dell'annuncio e mandarla con la prenotazione.

## Perché non è stato acceso da Claude

Accenderli vuol dire che il sito manda dati a Google (indirizzo IP, browser, pagina) **anche a chi ha rifiutato**, e che
il testo pubblicato diventa falso finché non si cambia. È una scelta di privacy con un rischio verso il Garante (linee
guida sui cookie del 2021: gli strumenti non tecnici chiedono il consenso prima). Il beneficio è una stima migliore
delle campagne, non prenotazioni in più. **Proposta consigliata: accendere solo dopo un sì consapevole del responsabile,
meglio se sentito il consulente privacy.** Il testo già dice «da validare col consulente privacy».

## Come si accende (dieci minuti di lavoro più le prove)

1. In `src/lib/sito/consenso-google.ts` mettere `TAG_SEMPRE = true` e/o `PROVENIENZA_SEMPRE = true`.
2. Nello stesso commit cambiare i testi qui sotto nelle 9 lingue (`src/i18n/sito/*.json`) e la prova «oggi sono spenti»
   in `src/lib/tracking.test.ts`.
3. In `src/lib/sito/approvazioni.ts` aggiornare la data di `misurazione` e `cookie` al giorno del sì.
4. Adattare `scripts/prova-consenso.mjs` (oggi controlla «niente a Google senza consenso»).
5. Prove, revisione indipendente, pubblicazione, controllo C4 di Alessio (tag caricato in stato negato, nessun cookie
   di Google).

I due modi sono già scritti e provati in `src/lib/tracking.test.ts` («interruttori della misurazione»).

## Testo proposto (italiano; le altre 8 lingue seguono questo)

`sito.legale.misura.google_t` — Google Analytics e Google Ads

`sito.legale.misura.google_1` — Il sito carica il tag di Google su ogni pagina. Finché non scegli, o se rifiuti, il tag
lavora in modalità limitata: non scrive e non legge cookie, e manda a Google solo segnali tecnici senza identificativi
(pagina aperta, tipo di browser, indirizzo IP, stato del consenso), che Google usa per stime complessive. Statistiche e
pubblicità si accettano separatamente: i cookie e la misurazione completa si attivano solo per la voce che scegli.

`sito.legale.misura.google_3` — Il tag usa i cookie elencati nella cookie policy (_ga, _gcl_*) solo dopo il tuo
consenso. Puoi cambiare o revocare la scelta in ogni momento con «Preferenze cookie»: se revochi, cancelliamo quei
cookie e il tag torna in modalità limitata.

`sito.legale.misura.annunci_2` (solo se si accende la provenienza) — Li conserviamo nella memoria della scheda
(sessionStorage) fino alla sua chiusura e, se prenoti, li salviamo insieme alla prenotazione per sapere da quale
campagna è arrivata. A Google li mandiamo solo se accetti la pubblicità.
