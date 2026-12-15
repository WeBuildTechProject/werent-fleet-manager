# Audit delle pagine nuove

## Secondo giro: 15/12/2026, sulla compilazione di produzione

Ramo `prenotazione-nativa`, in locale, gestionale finto, nulla pubblicato. Il sito è compilato per la produzione con il
preset node di nitro (`NITRO_PRESET=node-server`, solo per la misura) e servito in HTTP/2 con compressione brotli, come
fa Cloudflare. Lighthouse 12.8 con Chromium, un giro per pagina: i numeri piccoli ballano (soprattutto il TBT, che dipende
da cos'altro fa il PC).

### Velocità, prima → dopo

«Simulato» è il telefono lento calcolato da Lighthouse; «rallentato davvero» è la stessa rete (1,6 Mb/s, 150 ms) e CPU
(quattro volte più lenta) applicate al browser. Obiettivo LCP sotto 2,5 s.

| Pagina | Voto telefono | LCP simulato (s) | LCP rallentato davvero (s) | CLS | TBT (ms) | Peso (KB) | Computer: voto / LCP (s) |
|---|---|---|---|---|---|---|---|
| `/` | 90 → 97 | 3,1 → 2,3 | 3,7 → 2,2 | 0,001 | 0 → 130 | 614 → 368 | 100 / 0,5 |
| `/furgoni` | 86 → 96 | 3,5 → 2,5 | 3,8 → 2,6 | 0,001 | 0 → 117 | 569 → 395 | 100 / 0,6 |
| `/mensile` | 88 → 94 | 3,3 → 2,4 | 3,4 → 2,4 | 0 | 10 → 200 | 537 → 368 | 100 / 0,5 |
| `/sedi` | 91 → 98 | 3,0 → 2,3 | 3,4 → 2,3 | 0 | 0 → 47 | 436 → 304 | 100 / 0,5 |
| `/sedi/cag` | 90 → 96 | 3,1 → 2,5 | 3,4 → 2,4 | 0 | 24 → 124 | 578 → 342 | 100 / 0,5 |
| `/aziende` | 91 → 97 | 3,0 → 2,4 | 3,4 → 2,3 | 0 | 0 → 60 | 558 → 392 | 100 / 0,5 |
| `/aiuto` | 91 → 97 | 3,0 → 2,3 | 3,5 → 2,3 | 0 | 5 → 132 | 436 → 306 | 100 / 0,5 |
| `/aiuto/cauzione` | 92 → 98 | 3,0 → 2,3 | 4,0 → 2,2 | 0 | 9 → 66 | 424 → 293 | 100 / 0,5 |
| `/accedi` | 87 → 94 | 3,4 → 2,9 | 3,6 → 2,3 | 0 | 71 → 87 | 465 → 330 | 100 / 0,5 |
| `/area` | 88 → 96 | 3,3 → 2,6 | 3,5 → 2,4 | 0,073 | 55 → 65 | 496 → 362 | 100 / 0,6 |
| `/checkin` | 91 → 97 | 3,0 → 2,4 | 3,4 → 2,1 | 0 | 11 → 32 | 444 → 313 | 100 / 0,5 |
| `/prenota/auto` | 91 → 97 | 3,0 → 2,3 | 6,5 → 5,3 | 0 | 94 → 46 | 484 → 351 | 100 / 0,5 |
| `/prenota/protezione` | 90 → 97 | 3,0 → 2,3 | 5,1 → 3,8 | 0,001 | 89 → 75 | 438 → 305 | 100 / 0,5 |
| `/prenota/extra` | 91 → 97 | 3,0 → 2,3 | 5,2 → 3,8 | 0 | 40 → 107 | 438 → 305 | 100 / 0,5 |
| `/prenota/dati` | 90 → 96 | 3,1 → 2,4 | 5,1 → 4,0 | 0 | 52 → 72 | 453 → 320 | 100 / 0,5 |
| `/ru` | 85 → 94 | 3,6 → 2,9 | 3,6 → 2,4 | 0 | 0 → 46 | 645 → 399 | 100 / 0,6 |
| `/ar` | 87 → 94 | 3,4 → 2,7 | 3,5 → 2,3 | 0,001 | 13 → 73 | 615 → 369 | 100 / 0,5 |

- **Ancora sopra 2,5 s nel simulato**: accedi 2,9, area 2,6, `/ru` 2,9 e `/ar` 2,7; con il rallentamento vero sono tutte
  sotto. Con il rallentamento vero `/furgoni` è a 2,6.
- Il TBT simulato è salito (prima quasi zero, ora fino a 200 ms), probabilmente perché il codice sta in pochi file più grandi: con il rallentamento vero invece è sceso.
- **INP** sul telefono con CPU quattro volte più lenta: massimo 168 ms in due giri (apertura del calendario); menu 40–112,
  ricerca con errore 48–56, scrittura nel centro aiuto 72.
- **Passi della prenotazione aperti da freddo**: nella tabella 3,8–5,3 s; risolto nel terzo giro, qui sotto.

### Terzo giro, sera del 15/12/2026: prezzi dal server (ramo `prezzi-dal-server`)

LCP con il rallentamento vero, tre giri per pagina e valore di mezzo (russo e arabo un giro solo):

| Pagina | Prima (s) | Dopo (s) |
|---|---|---|
| `/prenota/auto` | 5,28 | 2,16 |
| `/prenota/protezione` | 3,84 | 2,00 |
| `/prenota/extra` | 3,82 | 1,99 |
| `/prenota/dati` | 3,87 | 2,00 |
| `/furgoni` | 2,38 | 2,14 |
| `/accedi` | 2,27 | 2,15 |
| `/area` | 2,10 | 2,15 |
| `/ru` | 2,37 | 2,21 |
| `/ar` | 2,25 | 2,19 |
| `/` | 2,12 | 2,05 |

Rimisurati il 16/12/2026 dopo le correzioni della revisione (`2d5d2e3`, stesso metodo, tre giri): `/prenota/auto` 2,17,
`/prenota/protezione` 1,94, `/prenota/dati` 2,14, `/` 2,00, `/accedi` 2,16. Differenze fino a 0,14 s dalla tabella, tutte sotto
2,5 s.

- Nel calcolo simulato di Lighthouse accedi passa da 2,47 a 2,70–2,74 e area da 2,25 a 2,66 (uno scatto del modello, forse
  per le poche centinaia di byte in più di pagina e stile); `/furgoni` da 2,48 a 2,43.
- Catalogo e prezzi della prima schermata li chiede il server (`src/lib/sito/prezzi.server.ts`), al massimo in 2,5 secondi:
  se il gestionale è più lento la pagina esce lo stesso e li chiede il browser. Pagina mai in cache, limite per visitatore,
  ricontrollo quando si torna sulla pagina dopo un po'.
- Il banner dei cookie esce già scritto dal server: prima era l'ultimo testo grande a comparire. Il consenso non cambia.
- Arabo e cinese usano solo i caratteri del sistema, anche per cifre e parole latine (73 KB in meno).

Cosa è cambiato:
- la libreria dell'archivio di prima (212 KB) e la cornice di prima si caricano solo nelle pagine che le usano;
- il nastro dell'anteprima non porta più con sé tutto il dizionario italiano (67 KB);
- menu e foglio «in arrivo» si scaricano quando servono (il menu appena il dito o il fuoco arriva sul pulsante);
- telaio comune in pochi file invece di una trentina (`vite.config.ts`);
- nelle pagine di lettura il codice si scarica dopo stile, carattere e foto (`src/lib/precedenze.ts`), dal terzo giro anche nella
  prenotazione;
- carattere anticipato secondo la lingua (cirillico in russo, niente in arabo e cinese);
- sul telefono le sezioni lontane si disegnano quando ci si avvicina;
- `public/_headers`: caratteri un anno, foto un mese, icone un giorno, `nosniff` anche sui file.

### Accessibilità (WCAG 2.2 AA)

axe su 30 pagine e su calendario, menu, banner aperto, ricerca con errore, moduli vuoti e risultati dell'aiuto: in italiano,
russo e arabo a 1440 e 390 px, zero violazioni sulla compilazione con le correzioni. A 320 px (zoom al 400 %) nessuna
pagina scorre di lato nelle 9 lingue, salvo 2 px in russo nei dati della prenotazione. Giro con Tab su 8 pagine: fuoco
sempre visibile. Corretto:
- nome mancante di «Aiuto» e «Gestisci» nella testata sul telefono; nome del pulsante della lingua uguale al testo a vista;
- 404 dentro una lingua (`/en/pagina-sbagliata`): aveva due testate e due contenuti principali;
- fuoco coperto dal banner dei cookie, dalla barra del totale e dalla testata (2.4.11);
- anello mancante sul pulsante del calendario dei campi data; link legali del menu alti almeno 24 px;
- dati della prenotazione che a 320 px scorrevano di lato;
- «Riduci i movimenti» rispettato anche da frecce delle recensioni e foto; contorni con il contrasto elevato di Windows.
- L'elemento vuoto del centro aiuto è l'annuncio per i lettori di schermo («3 risposte»): deve esistere già vuoto per
  essere letto quando cambia. Non si tocca.

### Sicurezza

- **CSP con nonce e `'strict-dynamic'`** (`src/server.ts`, `src/lib/nonce.ts`): partono solo gli script della pagina e quelli
  che caricano loro; `script-src-attr 'none'`. Provata sull'indirizzo vero mappato in locale con il tag di Google (invii
  bloccati) e il Turnstile di prova di Cloudflare: funzionano, uno script iniettato non parte.
- La CSP blocca ancora due invii di Google Ads, `ad.doubleclick.net/ccm` e `google.com/ccm/form-data`, come prima. Il
  secondo serve alle conversioni avanzate (dati dei moduli): aprirlo è una scelta di privacy, non è stato aperto.
- **Cancello dell'anteprima**: 121 indirizzi (tutte le rotte, percorsi malformati) per 8 metodi, cookie falsi, intestazioni
  truccate: mai una pagina senza accesso. Nella prova i file statici li serve node; quelli di Cloudflare li copre
  `scripts/prova-ingresso-anteprima.mjs`.
- Nessun segreto in `.output/public`, nessuna mappa dei sorgenti, nessun dato personale scritto nei log dal codice nuovo.
- Pagina d'errore 500 nella lingua dell'indirizzo e senza script (prima solo in inglese).
- **`npm audit`**: 20 avvisi (2 critici, 11 alti, 7 medi), quasi tutti negli strumenti di sviluppo; 4 alti tra le librerie
  del sito (zod, dompurify attraverso jspdf nelle pagine di prima, source-map-js). Da aggiornare in un giro a parte.

### Qualità e SEO

648 pagine raggiunte seguendo i link in 9 lingue e 260 file: nessun link rotto, nessuna immagine mancante; sitemap (540
indirizzi), canonical e hreflang reciproci a posto. Dati strutturati: ogni sede punta alla sua pagina (prima a
`/dove-siamo`, che è un 301) e il logo è un PNG (prima l'icona .ico). Foto guardate a vista, 38 su 38 tra quelle di
ambiente: nessun marchio leggibile; alcune auto restano riconoscibili dalla forma.

### Codici 409 del gestionale 1.0.261

`account_changed` (sessione chiusa: si torna all'accesso; ancora buona: si riprova) e `driver_changed` (si rilegge lo stato
e si ricarica la foto), con testi nelle 9 lingue, test e gestionale finto.

### Prove finali

`tsc`, 171 test, `npm run lingue` (0 errori, 16 avvisi) e `npm run build` a posto; `prova-area`, `prova-percorso` e
`prova-aiuto` in italiano, inglese e arabo a 1440 e 390 px: nessun problema. `prova-ingresso-anteprima` a posto su una copia
della compilazione con la configurazione riscritta a mano come fa lo script di pubblicazione.

Non verificato: la velocità dietro Cloudflare vero, Safari e Firefox, un telefono e un lettore di schermo veri, la CSP con
gli invii di Google accesi.

---

# Primo giro — 14/12/2026

Ramo `prenotazione-nativa`, in locale con il gestionale finto allineato alla 1.0.257 (`scripts/gestionale-finto.mjs`).
Nulla è stato pubblicato. Pagine controllate: accedi, area-riservata, area (4 schede), registrati, checkin, aziende,
partner, mensile, lavora con noi, contatti, home e sedi (recensioni), cookie policy e privacy (sezione sulla misurazione),
prenotazione con link scaduto.

## Lighthouse 12 (server di sviluppo, Chromium di Playwright)

| Pagina | Accessibilità | Pratiche consigliate | SEO |
|---|---|---|---|
| `/accedi` | 100 | 100 | 66 (voluto `noindex`) |
| `/area` | 100 | 100 | 66 (voluto `noindex`) |
| `/aziende` | 100 | 100 | 100 |
| `/contatti` | 100 | 100 | 100 |
| `/ar/mensile` | 100 | 100 | 100 |
| `/en/checkin/WR-PROVA-1` | 100 | 100 | 66 (voluto `noindex`) |
| `/cookie-policy` | 100 | 100 | 66 (`noindex` come prima) |
| `/sedi/cag` | 100 | 100 | 100 |

- Unico avviso: `label-content-name-mismatch` sul bottone della lingua della testata (`aria-label` «IT · Italiano ·
  Lingua» con testo visibile «IT»). È un controllo sperimentale che non pesa sul voto; il testo visibile è contenuto nel
  nome, quindi non si cambia.
- La velocità sul server di sviluppo non è indicativa (codice non compresso): va misurata sull'anteprima. La build di
  produzione (`npm run build`) riesce, ma qui non si può servire senza gli strumenti di Cloudflare.

## Accessibilità

- `scripts/prova-area.mjs` in it, en, ar a 1440 e 390 px: un solo `h1`, ordine dei titoli senza salti, tutti i campi
  con etichetta, bottoni e link con nome, nessun id doppio, nessuno scorrimento orizzontale, nessuna chiave non tradotta
  a vista. Corretti durante l'audit: titoli h1→h3 in registrati e check-in; tabella delle fatture che allargava la pagina
  a 390 px; testi dei moduli che non arrivavano alle pagine.
- **Tastiera**: campo email e bottone di Accedi, messaggio, consenso e invio dei moduli (anche in arabo), bottoni di
  Registrati raggiunti con Tab e con il fuoco visibile. Le schede dell'area hanno il fuoco visibile (`:focus-visible`).
- **Lettori di schermo**: errori dei campi con `aria-invalid`, `aria-describedby` e `role="alert"`; esito dei moduli con
  il fuoco sul titolo; scheda corrente con `aria-current="page"`; stelle delle recensioni con `role="img"` e testo
  («4,6 su 5»); citazioni con `lang` della recensione; numeri e codici in `<bdi dir="ltr">`.
- **RTL**: `dir="rtl"` in arabo, CSS nuovo solo con proprietà logiche (`inline`/`block`); schermate in
  `schermate-p8` (area, accedi, recensioni in arabo a 1440 e 390).

## Sicurezza

- **Intestazioni** (`src/server.ts`) su tutte le risposte: `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microfono, posizione, pagamenti, usb spenti),
  `Cross-Origin-Opener-Policy` e `-Resource-Policy: same-origin`. Sugli host veri e dell'anteprima in più: HSTS
  (2 anni, sottodomini, preload), `X-Frame-Options: SAMEORIGIN` e CSP con `frame-ancestors 'self'`, `object-src 'none'`,
  `form-action 'self'`, `frame-src` con Turnstile. In locale (localhost) HSTS e CSP non si mettono: è voluto.
- **Da migliorare (non bloccante)**: la CSP ammette `script-src 'unsafe-inline' https:` per il tag di Google e lo script
  dell'ambiente. Si può stringere con nonce o hash in un pacchetto a parte.
- **Nessun segreto nel bundle**: cercati in `.output/public` chiave del gestionale, segreto Turnstile, chiavi Stripe,
  `x-api-key`, nome del cookie dell'area, percorsi `/member/*`: nessuno; solo i codici di errore («antispam»).
  Indirizzo del visitatore e cookie dell'area letti solo con `createServerOnlyFn` (prima l'import finiva nel browser
  e Vite lo bloccava: corretto).
- **Moduli validati lato server**: richieste (zod, stesse regole del gestionale, SDI o PEC, privacy `true`), accesso
  all'area (email, limite 5 ogni 10 minuti per indirizzo, campo trappola), Gestisci (già dal P6). Risposta uguale
  qualunque cosa succeda dove serve (link di accesso, ricerca della prenotazione).
- **Sessione dell'area**: cookie `__Host-werent_area` HttpOnly, Secure, SameSite=Lax, Path=/; il token non passa mai
  nel browser. Codici nei link (`?accesso`, `?t`) tolti dall'indirizzo visibile e dalla misurazione.
- **CF-Connecting-IP**: inoltrato al gestionale in tutte le chiamate (verificato sul gestionale finto: 0 chiamate senza).
- **Revisione dell'anteprima del 14/12/2026 (corretta)**:
  - *file statici dietro il cancello*: nella configurazione dell'anteprima `assets.run_worker_first = true`, collegamento
    dei file `ASSETS_ANTEPRIMA` (nitro serve da solo i file di `env.ASSETS`, prima di `src/server.ts`: con un altro nome
    non li vede e li serve `src/server.ts` solo dopo il cancello) e ingresso `deploy/ingresso-anteprima.mjs`, che rimette
    `private, no-store` (nitro mette `public, immutable` su `/assets/**`, anche al 302 dell'accesso). Prova sulla
    compilazione vera: `scripts/prova-ingresso-anteprima.mjs`, lanciata dallo script di pubblicazione prima del deploy;
    dopo il deploy lo script controlla `/`, `/llms.txt` e un file vero di `/img`, `/assets` e `/font`. Sito vero invariato;
  - *log delle richieste* spenti nell'anteprima (`observability.enabled = false`: gli indirizzi contengono codici);
  - cancello acceso anche dal solo indirizzo `anteprima.werentsrl.com`; gettoni con `iat` nel futuro (oltre 60 s) o
    `nbf` non ancora valido rifiutati; pagina d'errore 500 con le intestazioni di sicurezza; tag Google spento
    nell'anteprima.
- **Da decidere (responsabile)**: sul **sito vero** i log delle richieste di Cloudflare (`observability.enabled` in
  `wrangler.jsonc`) restano accesi e registrano gli indirizzi completi, che nelle pagine della prenotazione, dell'area e
  del check-in possono contenere codici personali (`?t=`, `?h=`, `?accesso=`). Proposta: spegnerli o tenerli solo per
  gli errori, prima della messa online del sito nuovo. Non cambiato in questo giro.

## SEO

- **hreflang e canonical**: le pagine pubbliche hanno canonical e alternate nelle 9 lingue (es. `/aziende`).
- **noindex** con `<meta name="robots">` e con l'intestazione `X-Robots-Tag: noindex, nofollow` (più `Cache-Control:
  private, no-store`) su accedi, registrati, area, area-riservata, checkin, gestisci, prenotazione e percorso di
  prenotazione (`src/lib/percorsi-privati.ts`, provato in `percorsi-privati.test.ts`).
- **Sitemap**: 544 indirizzi, nessuna pagina privata (le uniche corrispondenze sono gli articoli d'aiuto `aiuto/checkin`).
- **Anteprima** (`ANTEPRIMA=1`): `X-Robots-Tag: noindex, nofollow` su ogni pagina (provato su 5 pagine in 3 lingue) e
  `robots.txt` con `Disallow: /`.
- **Dati strutturati**: `AggregateRating` solo con il riepilogo vero della sede (vedi «Da verificare» in
  `docs/differenze-demo-gestionale.md`, punto P8–P13 n. 2).

## Esito

Nessun problema bloccante. Da fare prima della messa online: Lighthouse sull'anteprima (velocità), CSP più stretta,
decisione su `AggregateRating` e validazione dei testi sulla misurazione da parte del consulente privacy.
