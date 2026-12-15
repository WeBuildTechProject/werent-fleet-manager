# Sito nuovo: differenze tra la demo e il gestionale

Pacchetti P4 (pagine) e P5 (percorso di prenotazione), ramo `prenotazione-nativa`, 14/12/2026. Aggiornato lo stesso
giorno con P6–P8 e P11–P14 e allineato ai **contratti veri del gestionale 1.0.257** (`docs/werent/API-SITO.md` §3quater
del gestionale): le ipotesi di prima sono state tolte.

Regola del responsabile (14/12/2026): **le regole commerciali le decide solo il gestionale**. Prezzi, disponibilità,
protezioni, extra, età, preavviso, anticipo e stagioni arrivano da `/config`, `/search` e `/quote`. Nei testi del sito
non c'è nessun numero commerciale. I testi della demo che contraddicono il gestionale sono stati riscritti o tolti.

## Cosa il sito legge dal gestionale

| Dato | Da dove | Dove si vede |
|---|---|---|
| Sedi: nome, codice, indirizzo, telefono, email, orari per giorno, stagione, chiusure | `/config.branches` | Ricerca, Sedi, pagina di ogni sede, Contatti, riepilogo |
| Età minima e massima del conducente | `/config.rules` | Data di nascita (aiuto e controllo), errore `driver_age` |
| Preavviso minimo in ore | `/config.rules.minLeadHours` | Ricerca, errore `too_soon` |
| Quota da pagare online | `/quote` (righe, `payNow`, `payAtPickup`) | Riepilogo, bottone «Prenota e paga», esito |
| Categorie, foto di categoria, posti, valigie, cambio | `/search` | Passo «Auto», Furgoni |
| Protezioni con franchigie e cauzione per categoria | `/config.insurancePackages` (`byCategory`) | Passo «Protezione» |
| Extra con prezzo al giorno o a noleggio | `/config.extras` | Passo «Extra» |
| Prenotazione online accesa o spenta, pagamenti veri sì o no | `/config` | Avvisi della ricerca e dei dati |
| Chiave Turnstile | `/config.turnstileSiteKey` | Passo «Dati» |
| Prenotazione di prova | `/config.siteTest`, codici `PROVA-` | Nastro giallo e «numero di prova» |
| Esito e gestione della prenotazione | `/bookings/…` | Esito, «La mia prenotazione», annullamento |
| WhatsApp, punto d'incontro e navetta della sede (null se mancano) | `/config.branches[].whatsapp`, `meetingPoint`, `shuttleInfo` | Pagina della sede, aiuto |
| Quantità massima di ogni extra | `/config.extras[].maxQuantity` (il sito la tiene tra 1 e 5) | Passo «Extra» |
| Testi legali (Markdown in `body`, `version`, `effectiveFrom`) | `GET /testi-legali/:tipo` (privacy, cookie, condizioni, termini) | Pagine legali in italiano |
| Recensioni pubblicate dallo staff e riepilogo per sede | `GET /recensioni?branchId&lang` | Home, pagina della sede |
| Richieste di aziende, partner, mensile, lavoro, contatti | `POST /richieste` → 201 `{ok, code, siteTest}` | Moduli delle 5 pagine |
| Area cliente (1.0.259): accesso con codice o password, passkey, registrazione, profilo, documenti, noleggi, fatture e PDF | `/member/*` (tabella nella sezione P8–P13) | Accedi, Registrati, Area |
| Check-in online (1.0.259) | `/checkin/:code` | Check-in |

Il sito manda a `/bookings` anche `lang`, `gclid` e i campi `utm_*` della prima visita. Il Worker inoltra a ogni
chiamata l'intestazione `CF-Connecting-IP` (indirizzo del visitatore), presa solo lato server.

## Cosa manca nell'API (da chiedere al gestionale)

Recensioni, richieste, punto d'incontro, navetta, WhatsApp per sede e quantità massima degli extra ora ci sono (1.0.257).
Area cliente completa e check-in online ci sono dalla 1.0.259 e il sito li usa (sezione P8–P13 più sotto). Manca ancora
l'accesso con Google.

- **WhatsApp per sede**: si usa il campo `whatsapp` della sede se c'è, altrimenti il numero di `company.ts`.
- **Elenco sedi per la sitemap**: cag, olb e lin sono scritte fisse in `src/lib/sitemap.ts`. Una sede nuova va aggiunta
  lì a mano.

Dal confronto della notte del 15/12/2026 (`docs/confronto-demo-sito.md`) mancano anche, per pagine che la demo ha e il
sito oggi dichiara «in preparazione» o manda alla sede:

- **Area aziende**, **area partner**, **iscrizione a First**, check-in con **numero e cognome**.

Funzioni della 1.0.264 del gestionale (API-SITO §3sexies). Il sito è pronto ma non ne dipende: con un gestionale più vecchio
o con gli interruttori spenti resta com'era.

| Funzione | Quando si vede | Altrimenti |
|---|---|---|
| Segnalazione con foto (`/area/segnalazioni`) | `GET /config` → `features.reports` vero | Cosa fare subito e telefoni delle sedi |
| Richiesta di cambio date (pagina della prenotazione) | `GET /bookings/:code` ha il campo `change` | La sezione non c'è |
| Canoni del mensile (`/mensile`) | `features.monthlyPrices` vero | Solo la richiesta di preventivo |

## Testi della demo tolti o riscritti

| Testo della demo | Ora |
|---|---|
| Business −15% e codice aziendale | Tolti. La pagina Aziende presenta il servizio senza percentuali e ha il modulo di richiesta (P12) |
| Attivazione Business in 24 ore | Tolta |
| Cancellazione gratuita fino a 48 ore | Tolta. Le condizioni di annullamento le dà il gestionale nella pagina della prenotazione |
| Età minima 18 anni, supplemento giovane 7 € | Tolti. Età da `/config` |
| Riconsegna in un'altra sede a 100 € | Tolta. Resta la casella, il prezzo lo calcola `/quote` |
| Cauzione restituita in 30 giorni | Tolta. La cauzione per protezione e categoria arriva da `/config` |
| WeRent First Silver, Gold e Black con soglie | Ora solo «in preparazione», senza livelli né soglie |
| App con funzioni e date | Ora solo «in arrivo» |
| Mensile da 1 a 12 mesi, pacchetti chilometri | Ora «richiedi un preventivo», senza durate né chilometri |
| Assistenza 24 ore | Ora «Assistenza», senza orario |
| Ritiro notturno | Tolto |
| Flotta «max 2 anni» | Tolto, perché non è nel gestionale |
| Commissioni partner | Tolte. «Ti spieghiamo come funziona la collaborazione» |
| Offerta di lavoro per Linate | Non usata. C'è la candidatura spontanea |
| Recensioni con nomi e voti | Tolte quelle della demo. Ora solo quelle pubblicate dallo staff nel gestionale (P13) |

Le foto della demo restano. Dalla foto del SUV è stato cancellato il marchio.

## Da verificare

1. ~~Sede legale~~: Via Stamira 10, 09134 Cagliari. Confermata dal responsabile il 15/12/2026.
2. **Email per le candidature**: **da completare** (il responsabile la deve dare). Fino ad allora le candidature arrivano
   al gestionale come richieste `lavoro`, senza allegati (il curriculum si chiede dopo).
3. **Referente per aziende e partner**: **da completare** (il responsabile lo deve dare). Fino ad allora le richieste
   arrivano al gestionale.
4. ~~Telefono e WhatsApp delle sedi~~: confermati dal responsabile il 15/12/2026. Cagliari e Olbia +39 389 286 5597,
   Milano Linate +39 392 899 3220. Stanno in `company.ts` e sono la riserva: se il gestionale manda `whatsapp` (o il
   telefono) della sede in `/config`, vale quello. Si vedono in sedi, contatti, «Hai bisogno di aiuto?» e piè di pagina.
5. **Punti d'incontro e navetta delle sedi**: li scrive lo staff nel gestionale; senza testo il sito non mostra nulla.
6. **Quantità massima per extra**: dal gestionale (`maxQuantity`), il sito non va comunque oltre 5.
7. **Vecchio percorso `/prenota`** (solo italiano): usa ancora la chiave Turnstile dell'ambiente, non quella di
   `/config`.
8. **Sedi nella sitemap**: scritte fisse (cag, olb, lin).
9. **Banner dei cookie**: dal P7 le pagine nuove hanno il banner nelle 9 lingue. Le pagine di prima (solo italiano)
   tengono quello di prima, in italiano o inglese.
10. ~~Righe del preventivo nella lingua della pagina~~: il gestionale le scrive in italiano e inglese; nelle altre 7
    lingue il sito le traduce dal `code` (`src/lib/sito/righe.ts`, notte del 15/12/2026). Extra e codici sconto restano
    come li manda il gestionale.

## Centro aiuto, pagine legali, banner dei cookie, Gestisci prenotazione (P6 e P7, 14/12/2026)

### Pagine fatte
- **Centro aiuto** `/{lingua}/aiuto`: ricerca mentre si scrive (senza maiuscole e accenti, sinonimi della demo in più
  lingue, anche arabo e cinese), 9 categorie (`/aiuto/cat/<categoria>`) e 33 articoli (`/aiuto/<articolo>`), riquadro
  «Hai bisogno di aiuto?» con telefono e WhatsApp della sede scelta. Elenco in `src/lib/sito/aiuto.ts`.
- **Pagine legali** in 9 lingue, stessi indirizzi di prima: `/privacy-policy`, `/cookie-policy`,
  `/termini-e-condizioni`, `/condizioni-generali`, più `/accessibilita`. In italiano il testo integrale arriva da
  `GET /api/public/v1/testi-legali/:tipo` (Markdown semplice, `src/lib/sito/markdown.ts`). Se il gestionale non
  risponde: privacy dai testi di prima (`lib/privacy.ts`), termini e condizioni dall'archivio dei documenti di prima,
  cookie e accessibilità dalla sintesi. Nelle altre lingue una sintesi e il riquadro «In caso di dubbio vale il testo
  italiano». Riquadro «Bozza da approvare» solo nell'anteprima. Privacy e cookie restano `noindex` come prima.
- **Banner dei cookie** nelle 9 lingue (arabo da destra a sinistra), «Solo necessari» con lo stesso peso di «Accetta
  tutto»; «Preferenze cookie» nel piè di ogni pagina nuova e nella cookie policy. La cookie policy elenca solo i cookie e
  le memorie veri: `werent.consent`, `__Host-anteprima`, memorie della scheda (`werent.lingua`, `wr_avviso_lingua`,
  `werent.attribution`, `werent.utm`, `werent.conversions`), `werent.lang`, Turnstile, GA4 e Google Ads con consenso.
- **Gestisci prenotazione** `/{lingua}/gestisci` (`noindex`): numero ed email, Turnstile con la chiave di `/config`,
  campo trappola, risposta sempre uguale («se i dati sono giusti ti abbiamo mandato il link»). Chiama
  `POST /api/public/v1/prenotazioni/cerca`. Testata, cassetto e piè portano qui (non più «In arrivo»).

### Numeri del centro aiuto
Nessun numero commerciale è scritto nei testi (una prova lo controlla in tutte le lingue). Vengono da `/config`: ore di
preavviso e penale minima di cancellazione, acconto e giorni per il saldo, età minima e massima, cauzione minima e
massima (categorie e protezioni). Se `/config` non risponde la frase si legge senza numero e rimanda al riepilogo della
prenotazione o al banco.

### Articoli della demo riscritti (tutti i 33 restano, nessuno tolto)
| Articolo | Perché |
|---|---|
| Cancellazione | Penale e rimborso come nel gestionale (una tariffa giornaliera, minimo da `/config`); niente «paghi al ritiro». |
| Modifica | L'API non permette modifiche online: si chiede alla sede. |
| Volo in ritardo | Tolta l'«1 ora» di tolleranza, non verificata. |
| Orari | Il fuori orario è un servizio a pagamento per sede. |
| Dove ritiro | Il punto d'incontro non è nell'API: si rimanda alla pagina della sede. |
| Riconsegna in ritardo | Tolleranza e regole di rimborso non verificate. |
| Carburante | I 3 €/l della demo contraddicono il gestionale (2 €/l più servizio): niente cifre. |
| Riconsegna in altra sede | I 100 € non sono un prezzo fisso. |
| Check-in online | Descrive il check-in del sito (dal 15/12/2026, gestionale 1.0.259). |
| Cauzione | Importi da `/config`; tolti i 30 giorni. |
| Carte | Falso che la carta non serva per prenotare; tolti i 30 giorni. |
| Pagamento | Lo sconto 5 % e il pagamento al ritiro non esistono; acconto e saldo da `/config`. |
| Fattura | Nel modulo non c'è la casella della fattura. |
| Documenti al ritiro | Anzianità della patente di un anno non verificata. |
| Età | 18 anni e 7 € contraddicono il gestionale; età da `/config`, supplemento su riga a parte. |
| Protezioni | I 3 pacchetti della demo e i loro numeri non sono quelli del gestionale. |
| Danni | Tolte le spese di pratica 20/40/75; assistenza@ sostituita da booking@. |
| Assistenza stradale | Tolti il «24 ore» e l'extra «estesa». |
| Accessori | Fasce di peso dei seggiolini e ombrellone solo d'estate non sono nel gestionale. |
| Furgoni: patente | Tolte le misure del Ducato. |
| Minibus | Tolto il modello. |
| Mensile (3 articoli) | Non c'è un'API del mensile: tolti pacchetti e 0,15 €/km; si chiede un preventivo. |
| Business e First | Il −15 % non esiste. |
| Registrare l'azienda | Registrazione non disponibile. |
| Fattura elettronica | Tolto il legame con Business. |
| Account | Accesso con codice o password e registrazione (dal 15/12/2026); passkey «presto disponibili». |
| App | Non pubblicata. |
| First | Tolte le soglie. |

Restano come nella demo: categoria garantita, conducente aggiuntivo, viaggi all'estero.

### Da verificare (P6 e P7)
1. ~~Contratti dei due endpoint nuovi~~ **Allineati alla 1.0.257**: `POST /prenotazioni/cerca` risponde 202
   `{ok:true}` e il link dell'email è `<site_url>/prenotazione/<code>?t=<token>` (la rotta c'è; link scaduto → 410
   `link_expired` con rimando a Gestisci); `GET /testi-legali/:tipo` con `privacy`, `cookie`, `condizioni`, `termini`,
   risposta `{…, version, effectiveFrom, status, body}`. **Accessibilità non c'è nel gestionale**: resta il testo del sito.
2. **Consent Mode v2**: decisione del responsabile del 14/12/2026 (conferma di quella del 06/11): tag caricato con
   consenso negato di default, nessun cookie senza consenso. Descritto in cookie policy e privacy nelle 9 lingue;
   nell'anteprima l'avviso «da validare col consulente privacy».
3. **gclid e UTM**: stessa decisione; restano nella memoria della scheda e partono con la prenotazione. Descritti nelle
   informative, testi da validare col consulente privacy.
4. **Turnstile**: quali dati tratta Cloudflare, da scrivere nell'informativa.
5. ~~Sede legale~~: Via Stamira 10, 09134 Cagliari (responsabile, 15/12/2026).
6. **Email dell'assistenza**: booking@ (usata) o assistenza@ (demo).
7. **Patente B per tutti i furgoni**: da confermare.
8. **Carte**: circuiti accettati, carte aziendali, niente prepagate.
9. **Franchigia** «per ogni danno, pneumatici esclusi»: da confermare.
10. **Testo legale della penale** nella sintesi dei termini: da far vedere a chi segue la parte legale.
11. **Sintesi della privacy**: conservazione 10 anni / 24 mesi e i programmi Business, Partner e First citati.
12. **Sintesi nelle 8 lingue**: da approvare prima della messa online; traduzioni da far rileggere a madrelingua.
13. **Termini e condizioni di riserva**: vengono dall'archivio dei documenti di prima. Nella prova locale l'archivio non
    risponde: dopo 8 secondi la pagina dice che il testo non è disponibile e dà l'email.
14. **Stato di approvazione** del testo legale: dalla 1.0.257 il gestionale manda `status`; il sito oggi mostra il riquadro
    «Bozza» solo nell'anteprima, comunque. Da decidere se legarlo a `status`.

## Area cliente, check-in, moduli, recensioni, informative (P8, P11–P13, 14/12/2026)

### Pagine fatte
- **Informative**: cookie policy e sintesi della privacy, nelle 9 lingue, hanno la sezione «Misurazione e annunci»
  (`#t-misurazione`): tag di Google con Consent Mode v2 avanzato e consenso negato di default, nessun cookie senza
  consenso; gclid e UTM nella memoria della scheda (`sessionStorage`) inviati con la prenotazione. Nell'anteprima il
  riquadro «Bozza da approvare» di privacy e cookie dice in più «da validare col consulente privacy».
- **Accedi** `/{lingua}/accedi` (dal 15/12/2026, gestionale 1.0.259): codice di 6 cifre via email (vale 10 minuti),
  password, «password dimenticata» con il codice, passkey. La risposta alla richiesta del codice è sempre uguale. Turnstile
  con la chiave di `/config`, campo trappola, limiti per indirizzo. Google resta «In arrivo» (decisione: niente Apple).
- **Sessione**: solo nel cookie `__Host-werent_area` (HttpOnly, Secure, SameSite=Lax, 30 giorni). Il gettone del
  gestionale non arriva mai al browser, nemmeno nelle risposte: lo legge e lo scrive solo il server del sito.
- **Vecchio link** `/{lingua}/area-riservata?accesso=…`: resta per le email già mandate (`POST /member/activate`).
- **Registrati** `/{lingua}/registrati`: nome, cognome, email, privacy obbligatoria, offerte facoltative; poi il codice
  via email. Nell'anteprima (`siteTest`) il gestionale non crea l'account e la pagina lo dice.
- **Area** `/{lingua}/area` con cinque schede: panoramica, prenotazioni (sede, categoria, link a Gestisci e al check-in),
  profilo (si cambiano solo telefono, lingua, residenza e consenso alle offerte; il resto è bloccato), documenti
  (patente e documento d'identità, fronte e retro, JPEG, PNG o PDF fino a 10 MB, «da verificare»; fatture in PDF) e
  accesso e sicurezza (password, passkey). Sessione scaduta: il cookie si toglie e la pagina rimanda ad Accedi.
- **Passkey**: WebAuthn del browser, senza librerie (`src/lib/sito/passkey.ts`). Finché il gestionale risponde 503
  `passkeys_unavailable` la pagina dice «presto disponibili»; quando saranno accese non serve cambiare il sito.
- **File**: passano dal server del sito (`/api/sito/…`, solo dalla stessa origine, mai in cache, tipo controllato dal
  contenuto). Il sito non li conserva e non li mostra.
- **Check-in online** `/{lingua}/checkin/<numero>?t=…`: conducenti (fino a 4), foto dei documenti, accettazione delle
  condizioni con testo, versione e dichiarazioni del gestionale. **Nessuna firma del contratto**: si firma al banco. Il
  gettone si toglie dall'indirizzo e resta nella memoria della scheda (`werent-checkin:<numero>`, nella cookie policy).
- **Moduli** (P12) in aziende, partner, mensile, lavora con noi, contatti, al posto dei `mailto:`. Campi minimi, privacy
  obbligatoria, Turnstile con la chiave di `/config`, campo trappola, controllo nel browser e di nuovo sul server (zod,
  stesse regole del gestionale). Tutta la chiamata in `src/lib/sito/richieste.ts`. Gestionale che non risponde: errore
  con booking@ e i dati restano scritti. Esito con il numero `RS-…` (e la nota «di prova» con `siteTest`).
- **Recensioni** (P13) in home e nelle sedi da `GET /recensioni`: liste vuote o errore → la sezione non c'è. Voti fuori
  1–5, conteggi mancanti e testi vuoti scartati. Nessun dato strutturato delle recensioni (vedi «Recensioni senza dati
  strutturati» più sotto).
- **Noindex**: accedi, registrati, area, area-riservata, checkin, gestisci, prenotazione e il percorso di prenotazione
  hanno `X-Robots-Tag: noindex, nofollow` e `Cache-Control: private, no-store` dal Worker (`src/lib/percorsi-privati.ts`).
  La misurazione toglie i parametri dagli indirizzi di prenotazione, area riservata e check-in in tutte le lingue.

### API usate (gestionale 1.0.259, `API-SITO.md` §3quinquies, sotto `/api/public/v1`)
| Funzione | Metodo e percorso |
|---|---|
| Codice via email | `POST /member/codice` (`purpose` accesso o password), `POST /member/codice/verifica` |
| Password | `POST /member/password/login`, `/member/password`, `/member/password/reimposta`; `GET /member/metodi` |
| Passkey (oggi 503) | `/member/passkey/registrazione[/opzioni]`, `/member/passkey/accesso[/opzioni]`, `GET` e `DELETE /member/passkey` |
| Registrazione | `POST /member/registrazione`, `/member/registrazione/verifica` |
| Profilo | `GET` e `PATCH /member/profilo` |
| Documenti | `GET` e `POST /member/documenti?kind=` (il file è il corpo della richiesta) |
| Noleggi e fatture | `GET /member/rentals?lang=`, `/member/invoices`, `/member/invoices/:id/pdf` |
| Check-in | `GET /checkin/:code`, `PUT …/conducenti/:n`, `POST …/documenti`, `POST …/firma` |

Manca ancora: `POST /member/google` (`{idToken}` → `{session}`).

### Da verificare (P8–P13)
1. **Testi su Consent Mode, gclid e UTM** nelle informative: da validare col consulente privacy.
2. ~~**`AggregateRating` con recensioni prese da Google**~~: deciso, tolto (vedi «Recensioni senza dati strutturati»).
3. **Fasce dei noleggi al mese** nel modulo aziende (1-5, 6-10, 11-20, 21-50, 50+): scelte dal sito.
4. ~~Lingua del link di accesso~~: si entra con il codice, non più con il link.
5. **rpId delle passkey**: anteprima e sito vero hanno host diversi; da decidere prima di accenderle.
6. **Testi solo in italiano nel check-in**: condizioni e dichiarazioni arrivano in italiano; nelle altre lingue la pagina lo
   dice. Il motivo di chiusura e gli avvisi del gestionale si mostrano solo in italiano, altrove un testo generico tradotto.
7. **Informative**: caricamento dei documenti, account e check-in vanno descritti nella privacy (consulente). La cookie
   policy elenca già il cookie dell'area e la memoria del check-in.
8. **Stato «aperta»** mostrato al cliente come «In attesa di conferma».

## Prove (14/12/2026, gestionale finto, in locale)

- `npx tsc --noEmit`: nessun errore. `npx vitest run`: 46 test passati. `npm run lingue`: 0 errori e 16 avvisi;
  gli avvisi riguardano tutti i dizionari della demo. `npm run build`: riuscita.
- `scripts/prova-percorso.mjs` in it, en e ar, a 1440 e 390 px. Percorso completo fino all'esito, pagina della
  prenotazione, errore di pagamento 503 `sandbox_live_payments` ed errore `too_soon`. In italiano a 1440 la
  prenotazione è di prova: nastro e codice `PROVA-`, nessuna misurazione. Negli altri giri ci sono `add_to_cart` e
  `begin_checkout`, e `purchase` parte una sola volta, anche ricaricando l'esito. Turnstile con la chiave di prova di
  Cloudflare: il gettone arriva al gestionale. Controlli semplici di accessibilità (un solo h1, etichette, nomi dei
  bottoni, id doppi, scorrimento orizzontale): nessun problema.
- Lighthouse 12 sul server di sviluppo. La build di produzione si prova solo con gli strumenti di Cloudflare, che qui
  non si usano.

  | Pagina | Accessibilità | Pratiche consigliate | SEO |
  |---|---|---|---|
  | Home | 100 | 100 | 100 |
  | Sede | 100 | 100 | 100 |
  | Passo «Auto» | 95 | 100 | 66 |

  - Il voto SEO del passo «Auto» è basso perché la pagina è voluta `noindex`.
  - I problemi trovati (contrasto, ordine dei titoli, etichetta del bottone della lingua) sono corretti.
  - La velocità (26–30) sul server di sviluppo non dice niente: va misurata sull'anteprima.

### Prove del P6 e P7 (14/12/2026)
- `npx tsc --noEmit`: nessun errore. `npx vitest run`: 70 test passati (6 file). `npm run lingue`: 0 errori, 16
  avvisi (tutti dei dizionari della demo). `npm run build`: riuscita.
- `scripts/prova-aiuto.mjs` in it, en e ar a 1440 e 390 px: banner alla prima visita e consenso salvato, 10 pagine
  con HTTP 200, `noindex` solo su privacy, cookie e gestisci, `dir=rtl` in arabo, ricerca con risultati e senza,
  «Preferenze cookie» che riapre il banner, Gestisci con campi vuoti e con dati (la richiesta arriva al gestionale
  finto con la lingua), testi di riserva con il gestionale spento. Nessun problema.
- Lighthouse sul server di sviluppo: accessibilità 100 e pratiche consigliate 100 su centro aiuto, articolo,
  categoria in arabo, cookie policy, termini in inglese e gestisci; SEO 100 (66 sulle pagine volute `noindex`).
  Velocità 27–34: sul server di sviluppo non conta, va misurata sull'anteprima.

### Prove del P8, P11–P14 (14/12/2026)
- `npx tsc --noEmit`: nessun errore. `npx vitest run`: 82 test passati (8 file; nuovi `p8-p13.test.ts` e
  `percorsi-privati.test.ts`). `npm run lingue`: 0 errori, 16 avvisi (dizionari della demo). `npm run build`: riuscita.
- `scripts/prova-area.mjs` in it, en e ar a 1440 e 390 px con il gestionale finto aggiornato alla 1.0.257: accesso con
  link, cookie di sessione HttpOnly/Secure/Lax non leggibile dagli script, 4 schede, uscita, area senza sessione,
  registrati, check-in, 5 moduli (errori, invio con numero `RS-`, gestionale giù con dati tenuti e booking@),
  recensioni con dati e senza, `AggregateRating` solo con dati, informative con la sezione sulla misurazione, link
  scaduto (410), `CF-Connecting-IP` su tutte le chiamate. Con `ANTEPRIMA=1`: `X-Robots-Tag` su ogni pagina e riquadro
  «Bozza» con l'avviso del consulente solo su privacy e cookie. Nessun problema. Esito completo in
  `docs/audit-anteprima.md`.

### Prove dell'area cliente e del check-in (15/12/2026, gestionale finto con le API della 1.0.259)
- `npx tsc --noEmit`: nessun errore. `npx vitest run`: 126 test passati (15 file; nuovo `area-1-0-259.test.ts`).
  `npm run lingue`: 0 errori, 16 avvisi (dizionari della demo). `npm run build`: riuscita.
- `scripts/prova-area.mjs` in it, en e ar a 1440 e 390 px, più de, ru e fr a 390: codice sbagliato e giusto, password,
  password dimenticata, registrazione, profilo, documenti (formato sbagliato rifiutato), PDF della fattura, passkey 503,
  check-in fino all'accettazione, anteprima (`site_test_checkin`), origine estranea rifiutata, gettone della sessione mai
  nelle risposte al browser. Nessun problema.
- Non provato: gestionale vero, passkey accese con un dispositivo vero, Turnstile su Accedi e Registrati.

### Correzioni della revisione dell'area cliente e del check-in (15/12/2026)
- **Chiave di prova**: password, profilo e documenti dell'area rispondono `409 site_test_member_write`; il sito dice che
  dall'anteprima l'area si guarda soltanto.
- **Check-in**: accanto ai facoltativi vuoti già nel gestionale (`saved`) c'è «già salvato»; senza condizioni pubblicate
  (`terms` null) l'accettazione si fa al banco; si manda `termsVersion` e con `409 terms_changed` le condizioni si
  ricaricano e si riaccettano.
- **Dati scritti**: area e check-in non si rileggono tornando sulla scheda del browser; se una rilettura va male resta
  l'ultimo stato valido con l'errore sopra (`LETTURA`, `useUltimoValido`).
- **Uscita**: «su tutti i dispositivi» solo se il gestionale lo conferma, altrimenti `/accedi?uscito=qui`.
- **Limite giornaliero dei file**: il gestionale usa lo stesso codice dei tentativi (`429 too_many_attempts`), quindi il
  sito lo riconosce dal messaggio («Troppi caricamenti oggi»). Da sistemare nel gestionale con un codice proprio
  (`too_many_uploads`, che il sito conosce già).
- **Accesso all'anteprima scaduto** durante area e check-in: «ricarica la pagina» (`src/lib/sito/chiamate.ts`).
- **Dati strutturati delle sedi**: tolti gli orari fissi 07:00–01:30.
- Non provato nel browser.

## Correzioni del secondo giro di revisione (14/12/2026)

### Recensioni senza dati strutturati
Le linee guida di Google escludono il markup delle recensioni che l'azienda pubblica su sé stessa («self-serving
reviews»): le recensioni del sito le copia lo staff da Google o da altri siti nel gestionale, quindi sono di questo tipo.
Per questo il sito **non** mette più dati strutturati schema.org delle recensioni: niente `AggregateRating` nella pagina
della sede (`src/routes/{-$lang}/sedi/$sede.tsx`, tolto il blocco JSON-LD che serviva solo a portare il voto) e niente
`Review` (`src/lib/sito/recensioni.ts`, tolta `aggregateRating`). Le recensioni restano visibili come testo in home e
nelle sedi, come prima. Prova: `src/lib/sito/p8-p13.test.ts` e `scripts/prova-area.mjs` (sede con recensioni, nessun
`AggregateRating`).

### Frasi commerciali rimaste (numeri che il gestionale non conferma)
Il gestionale vale su tutto: nessun testo fisso con «48 ore», «7 €», «100 €», «30 giorni», «15%», «24 ore» o «24/7».
- **Piè di pagina delle pagine di prima** (`src/components/site-footer.tsx`): era «Flotta nuova, tariffe trasparenti,
  assistenza 24/7»; ora «Autonoleggio di auto e furgoni in Sardegna e a Milano», senza promesse.
- **Orari delle sedi in `src/lib/company.ts`** («07:00 – 01:30 · assistenza 24/7», dalla scheda Google): tolti, non li
  usava nessuna pagina; gli orari veri arrivano dal gestionale (`openingHours` di `/config`).
- **`src/components/trust-strip.tsx`** («24/7», «48h»): tolto, non lo usava nessuna pagina. Tolto anche `includedItems`
  di `src/lib/fleet.ts` («assistenza stradale 24/7», «cancellazione gratuita fino a 48h»), anche quello non usato.
- **Testi della demo** (`src/i18n/<lingua>.json`): tolte le 81 chiavi italiane con quei numeri (70 nelle altre 8 lingue;
  le altre 11 sono `termini.*`, solo in italiano), nessuna chiesta da una pagina (Business −15%, cancellazione 48 ore,
  supplemento 7 €, sola andata 100 €, cauzione 30 giorni, attivazione entro 24 ore, assistenza 24 ore). Il testo dei
  termini della demo (`termini.*`, non usato: i termini veri vengono dal gestionale) resta quindi incompleto.
- Nessuna frase usata da una pagina aveva quei numeri: non ci sono testi da segnare «da verificare».
- **Da verificare**: `src/components/reviews-carousel.tsx` (non usato come componente, ne servono solo i due indirizzi
  delle recensioni in `src/lib/seo.ts`) contiene ancora le recensioni inventate della demo, una con «assistenza 24/7».
  Da togliere quando si decide cosa fare di quei due indirizzi.
- Prova: `src/lib/sito/frasi-commerciali.test.ts`.
