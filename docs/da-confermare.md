# Frasi da confermare

**Esito (decisione del responsabile del 16/12/2026): si usano le versioni prudenti, in tutte e 9 le lingue.** Fatto lo stesso
giorno; `src/lib/sito/frasi-prudenti.test.ts` impedisce che le frasi tolte tornino. Le tabelle sotto restano per memoria.

| Punto | Com'è adesso |
|---|---|
| 1. Sedi | «Vicino all'aeroporto» ovunque, anche in `llms.txt` e nella descrizione per Google; nei numeri di Chi siamo solo «sedi». |
| 2. Fattura | «Intestata all'azienda: ci dai il codice SDI o la PEC quando prenoti o al banco». Tolto «a ogni noleggio». |
| 3. Flotta | «Auto, minibus e furgoni» e «Scegli il mezzo adatto al tuo viaggio». «Auto controllate prima di ogni ritiro» non è confermata e non c'è; tolta anche la frase simile in Lavora con noi. |
| 4. Carte | Carte di credito o di debito dei principali circuiti, per pagamento e cauzione, in tutte le sedi (**confermato dal responsabile**). Carte aziendali senza il nome del conducente e altri tipi di carta: chiedi alla sede. Tolta la validità dopo la riconsegna. |
| Mancato ritiro | «Se non ritiri l'auto senza avvisarci, la sede valuta il caso: chiamaci appena puoi». |
| Offerte | Casella del consenso nascosta finché il gestionale non conferma via email: interruttore in `src/lib/sito/consenso-marketing.ts`. |
| 4. Protezioni | Cosa copre e cosa esclude si vede nel passo Protezione; la franchigia si dice in sede. |
| 4. Furgoni | «Chiedi alla sede»: la scheda del furgone oggi non dice la patente richiesta. |

**Testi legali che dicono altro (non cambiati, servono il responsabile e il legale)**:
- Sintesi dei termini nelle 8 lingue straniere, sezione sulla cauzione (`sito.legale.termini.s5`): «Le carte prepagate non sono
  accettate»; il centro aiuto ora dice di chiedere alla sede.
- Stessa sintesi, sezione sull'annullamento (`sito.legale.termini.s3`): «o se non ti presenti, si applica una penale… il resto ti viene
  rimborsato». Deciso il 16/12/2026: sul mancato ritiro decide la sede, caso per caso; il centro aiuto lo dice già così.
- Condizioni generali dal gestionale: per la cauzione chiedono «una carta di credito o altro mezzo di garanzia accettato dal
  Locatore», senza nominare le carte di debito, e prevedono addebiti «sulla carta di credito indicata». Non vietano le carte
  di debito, ma conviene scriverlo.
- Condizioni generali: patente «idonea alla categoria del veicolo noleggiato, rilasciata da almeno 12 mesi». Il centro aiuto non
  lo contraddice.

Elenco del 15/12/2026 (revisione indipendente dell'audit). Le proposte erano di Claude.

## 1. Sedi «in aeroporto»

**Da sapere**: banco e auto sono dentro l'aeroporto, oppure nelle vicinanze con navetta o incontro? Vale per tutte e tre
le sedi (Elmas, Olbia, Milano Linate)?
**Proposta**: se anche una sola sede è fuori, scrivere «vicino all'aeroporto» nelle frasi generali e lasciare il punto
d'incontro esatto alla pagina della sede, dal gestionale.

| Pagina | Testo di oggi | Proposta, se non è confermato |
|---|---|---|
| Sedi | Ritiro e riconsegna in aeroporto. Indirizzi, orari e recapiti di ogni sede. | Ritiro e riconsegna vicino all'aeroporto. Indirizzi, orari e recapiti di ogni sede. |
| Chi siamo (anche descrizione per Google) | Noleggiamo auto e furgoni a privati, aziende e partner, con ritiro e riconsegna in aeroporto. | … con ritiro e riconsegna vicino all'aeroporto. |
| Chi siamo | Ritiro e riconsegna in aeroporto. Prima di arrivare ti diciamo esattamente dove trovarci. | Ritiro e riconsegna vicino all'aeroporto. Prima di arrivare ti diciamo esattamente dove trovarci. |
| Chi siamo, numeri | (numero) sedi in aeroporto | (numero) sedi |
| Aziende, Partner | Ritiro in aeroporto | Ritiro vicino all'aeroporto |
| Aziende | Nelle nostre sedi in aeroporto, all'arrivo dei tuoi colleghi. | Nelle nostre sedi vicino all'aeroporto, all'arrivo dei tuoi colleghi. |
| Aziende | Dall'aeroporto direttamente all'incontro di lavoro. | Può restare: non dice dov'è il banco. |
| Partner | In aeroporto / Ritiro e riconsegna in aeroporto. | Vicino all'aeroporto / Ritiro e riconsegna vicino all'aeroporto. |
| `llms.txt` (testo per i motori) | … con ritiro e riconsegna in aeroporto. | … con ritiro e riconsegna vicino all'aeroporto. |

## 2. Fattura elettronica a ogni noleggio

**Da sapere**: per le aziende la fattura elettronica parte davvero a ogni noleggio, già oggi e senza chiederla? Nel centro
aiuto c'è scritto di chiederla nelle note o al banco: le due cose vanno dette allo stesso modo.
**Proposta**: «La fattura elettronica intestata all'azienda: ci dai il codice SDI o la PEC quando prenoti o al banco».
È anche una domanda per il commercialista.

| Pagina | Testo di oggi | Proposta, se non è confermato |
|---|---|---|
| Aziende (testata e vantaggi) | Fattura elettronica per ogni noleggio | Fattura elettronica all'azienda |
| Aziende | A ogni noleggio ricevi la fattura elettronica intestata all'azienda, tramite codice SDI o PEC. | Ricevi la fattura elettronica intestata all'azienda: ci dai il codice SDI o la PEC quando prenoti o al banco. |
| Aziende, «Come si comincia» | I colleghi ritirano in sede e la fattura elettronica arriva all'azienda. | Può restare, se la fattura si fa su richiesta. |
| Aziende, area in preparazione | Ricevi la fattura elettronica intestata all'azienda | Può restare, se la fattura si fa su richiesta. |
| Furgoni, «Furgoni per la tua azienda» | Fattura elettronica — Emessa per ogni noleggio. | Fattura elettronica — Intestata all'azienda, con codice SDI o PEC. |
| Furgoni | Per le aziende prepariamo proposte su misura, con la fattura elettronica a ogni noleggio. Scrivici e ti ricontattiamo. | … proposte su misura, con la fattura elettronica. Scrivici e ti ricontattiamo. |
| Chi siamo | Una proposta su misura e la fattura elettronica a ogni noleggio. | Una proposta su misura e la fattura elettronica. |
| Centro aiuto, «Noleggio per le aziende» | Per le aziende prepariamo proposte su misura, con la fattura elettronica a ogni noleggio. | Per le aziende prepariamo proposte su misura, con la fattura elettronica. |
| Centro aiuto, «Fattura elettronica per aziende» (anche tra le domande di Aziende) | Emettiamo la fattura elettronica: indica il codice SDI o la PEC quando ci scrivi o al banco. | Può restare, se è quello che succede: va detto allo stesso modo nelle altre righe. |
| Centro aiuto, «Fattura» | Se ti serve la fattura intestata a un'azienda, scrivilo nelle note quando prenoti, con ragione sociale e partita IVA, oppure dillo al banco. | È la frase di riferimento: confermare che al banco si fa così. |

## 3. «Flotta sempre moderna»

**Da sapere**: c'è un'età massima delle auto che si rispetta davvero? Vale anche per i furgoni?
**Proposta**: togliere «sempre moderna» e dire solo quello che si vede.

| Pagina | Testo di oggi | Proposta, se non è confermato |
|---|---|---|
| Home, Furgoni, Mensile e pagina di ogni sede (riquadro dei servizi) | Flotta sempre moderna | Auto, minibus e furgoni |
| Home, Furgoni, Mensile e pagina di ogni sede (riquadro dei servizi) | Una flotta curata, pronta per ogni viaggio. | Auto controllate prima di ogni ritiro. (solo se il controllo si fa sempre) |

## 4. Regole scritte nel centro aiuto

Articoli di `/aiuto`. Devono dire la stessa cosa delle condizioni di noleggio e di quello che si fa al banco.

| Articolo | Testo di oggi | Proposta, se non è confermato |
|---|---|---|
| Quali carte accettate | Carte di credito o di debito Visa, Mastercard e American Express. | Carte di credito o di debito dei principali circuiti. |
| Quali carte accettate | La carta deve essere valida anche dopo la data di riconsegna. | Confermare; altrimenti toglierla. |
| Quali carte accettate | Accettiamo carte aziendali, anche intestate solo all'azienda. | Accettiamo carte aziendali: se sulla carta non c'è il nome del conducente, chiedi prima alla sede. |
| Quali carte accettate (anche Termini, riepilogo) | Le carte prepagate non sono accettate. | Confermare: per la cauzione è la regola più contestata al banco. |
| Cauzione; Cosa serve al ritiro | La cauzione si blocca su una carta di credito o di debito. Non si addebita. | Confermare che le carte di debito vanno bene per la cauzione in tutte le sedi. |
| Le protezioni | La franchigia si applica a ogni singolo danno. Gli pneumatici sono esclusi da ogni protezione. | Cosa copre e cosa esclude ogni protezione lo vedi nel passo Protezione. (lì l'elenco viene dal gestionale) |
| Furgoni con patente B | I furgoni della nostra flotta si guidano con la patente B. | Confermare per tutti i furgoni, compreso il cassone (massa a pieno carico fino a 3,5 t); altrimenti: «La patente richiesta è indicata nella scheda di ogni furgone». |

