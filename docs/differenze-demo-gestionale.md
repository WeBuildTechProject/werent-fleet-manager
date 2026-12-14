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
9. **Banner dei cookie**: è ancora quello del sito di prima e resta in inglese o in italiano anche nelle altre lingue.
   Va tradotto in un pacchetto successivo.
10. **Righe del preventivo** («Noleggio 3 giorni», nomi di protezioni ed extra): arrivano dal gestionale. Con il
    gestionale finto sono in italiano. Bisogna controllare che quello vero le mandi nella lingua `lang`.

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
