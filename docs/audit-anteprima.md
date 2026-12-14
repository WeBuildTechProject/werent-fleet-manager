# Audit delle pagine nuove (P14) — 14/12/2026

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
