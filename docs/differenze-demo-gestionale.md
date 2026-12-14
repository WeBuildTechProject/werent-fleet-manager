# Sito nuovo: differenze tra la demo e il gestionale

Pacchetti P4 (pagine) e P5 (percorso di prenotazione), ramo `prenotazione-nativa`, 14/12/2026.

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

Il sito manda a `/bookings` anche `lang`, `gclid` e i campi `utm_*` della prima visita.

## Cosa manca nell'API (da chiedere al gestionale)

- **Recensioni**: non c'è un endpoint, quindi la home non le mostra.
- **Richieste Aziende, Partner, Mensile e candidature**: non c'è un endpoint. Si usa un `mailto:` a booking@werentsrl.com
  che apre il programma di posta con il messaggio pronto.
- **Punto d'incontro o navetta per sede**: il sito ha lo spazio, ma lo mostra solo se `/config` lo dà.
- **WhatsApp per sede**: si usa il campo `whatsapp` della sede se c'è, altrimenti il numero di `company.ts`.
- **Quantità massima per extra**: il sito accetta fino a 5 per extra.
- **Elenco sedi per la sitemap**: cag, olb e lin sono scritte fisse in `src/lib/sitemap.ts`. Una sede nuova va aggiunta
  lì a mano.

## Testi della demo tolti o riscritti

| Testo della demo | Ora |
|---|---|
| Business −15% e codice aziendale | Tolti. La pagina Aziende presenta il servizio senza percentuali e ha la richiesta via email |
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
| Recensioni con nomi e voti | Tolte, perché non c'è l'API |

Le foto della demo restano. Dalla foto del SUV è stato cancellato il marchio.

## Da verificare

1. **Sede legale** «Via Stamira 10, 09134 Cagliari (CA)» in `src/lib/company.ts`: da controllare con la visura.
2. **Indirizzo per le candidature**: oggi è booking@werentsrl.com. Serve un indirizzo dedicato ai curriculum?
3. **Referente per le aziende e i partner**: oggi le richieste vanno a booking@werentsrl.com.
4. **WhatsApp per sede**: i numeri sono in `company.ts` finché il gestionale non li dà.
5. **Punti d'incontro e navetta delle sedi**: non sono nell'API.
6. **Quantità massima per extra**: oggi 5, scelta dal sito.
7. **Vecchio percorso `/prenota`** (solo italiano): usa ancora la chiave Turnstile dell'ambiente, non quella di
   `/config`.
8. **Sedi nella sitemap**: scritte fisse (cag, olb, lin).
9. **Banner dei cookie**: dal P7 le pagine nuove hanno il banner nelle 9 lingue. Le pagine di prima (solo italiano)
   tengono quello di prima, in italiano o inglese.
10. **Righe del preventivo** («Noleggio 3 giorni», nomi di protezioni ed extra): arrivano dal gestionale. Con il
    gestionale finto sono in italiano. Bisogna controllare che quello vero le mandi nella lingua `lang`.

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
| Check-in online | Non disponibile. |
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
| Account | Non disponibile: si usa Gestisci prenotazione. |
| App | Non pubblicata. |
| First | Tolte le soglie. |

Restano come nella demo: categoria garantita, conducente aggiuntivo, viaggi all'estero.

### Da verificare (P6 e P7)
1. **Contratti dei due endpoint nuovi** (non ancora nel gestionale): `POST /prenotazioni/cerca` con
   `{code, email, lang, turnstileToken}` e l'intestazione `cf-connecting-ip`; `GET /testi-legali/:tipo` con `tipo` tra
   `privacy`, `cookie`, `termini`, `condizioni`, `accessibilita`. Nomi scelti dal sito, da allineare.
2. **Consent Mode v2**: il tag di Google si carica anche senza consenso (consenso negato, segnali senza cookie). Decisione
   di privacy da confermare.
3. **gclid e UTM** restano nella memoria della scheda anche senza consenso e partono con la prenotazione. Da confermare.
4. **Turnstile**: quali dati tratta Cloudflare, da scrivere nell'informativa.
5. **Sede legale**: Via Stamira (`company.ts`) o Via Archimede (demo).
6. **Email dell'assistenza**: booking@ (usata) o assistenza@ (demo).
7. **Patente B per tutti i furgoni**: da confermare.
8. **Carte**: circuiti accettati, carte aziendali, niente prepagate.
9. **Franchigia** «per ogni danno, pneumatici esclusi»: da confermare.
10. **Testo legale della penale** nella sintesi dei termini: da far vedere a chi segue la parte legale.
11. **Sintesi della privacy**: conservazione 10 anni / 24 mesi e i programmi Business, Partner e First citati.
12. **Sintesi nelle 8 lingue**: da approvare prima della messa online; traduzioni da far rileggere a madrelingua.
13. **Termini e condizioni di riserva**: vengono dall'archivio dei documenti di prima. Nella prova locale l'archivio non
    risponde: dopo 8 secondi la pagina dice che il testo non è disponibile e dà l'email.
14. **Stato di approvazione** del testo legale: il gestionale non lo manda; il riquadro «Bozza» si vede solo
    nell'anteprima.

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
