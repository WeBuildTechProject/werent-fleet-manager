# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS

## Prenotazione collegata al gestionale We Rent (lotto 7b)

`/prenota` può usare tre motori, scelti alla pubblicazione (`src/lib/site-mode.ts`):

- `VITE_BOOKING_ENGINE=werent`: prenotazione nativa collegata al **WE RENT MANAGEMENT SYSTEM**
  (disponibilità, prezzi, protezioni, servizi, pagamento Stripe, pagina «la mia prenotazione»
  su `/prenotazione/<codice>?t=…` dal link nell'email);
- `VITE_PUBLIC_SITE_ONLY=true` senza la variabile sopra: iframe RentHub (fase provvisoria, oggi online);
- nessuna delle due: vecchio flusso Lovable/Supabase (non più usato).

Il sito non calcola prezzi: chiama l'API del gestionale dalle funzioni server (`src/lib/werent-booking.functions.ts`),
con la chiave che resta sul server. Prova sul Mac: vedi `.env.werent.example` (porta del sito 3000, API 8080;
nel gestionale l'impostazione «Indirizzo del sito» va messa a `http://localhost:3000` durante le prove).

### Aggiornamento del 27/11/2026 (ramo locale `prenotazione-nativa`, non pubblicato)

Il sito segue l'API del gestionale descritta in `werent-management-system/docs/werent/API-SITO.md`:

- **Nessun numero di prenotazione finché il cliente non paga.** `POST /bookings` crea solo il blocco temporaneo
  dell'auto e la pagina di pagamento Stripe. Dopo il pagamento il cliente torna su **`/prenotazione/esito?h=…&t=…`**
  (`src/routes/prenotazione.esito.tsx`), che chiede l'esito al gestionale: confermata (con il numero WR e il link
  «Vedi la prenotazione»), in verifica, pagamento non completato (riprendi o rinuncia), non riuscita, rimborsata.
- **Prenotazioni online spente nel gestionale** (`rules.onlineBooking.enabled = false`): il sito mostra ricerca e
  prezzi ma al posto del pagamento compare «chiamaci o scrivici».
- **Codice promo**: arriva dal modulo di ricerca o si scrive nel modulo; lo valuta il gestionale (`couponCode`). Se non vale,
  sotto il campo compare il motivo, il campo si svuota (se il cliente non sta già scrivendo un altro codice) e il prezzo resta quello senza codice. Un codice scritto e non
  applicato lo applicano **Paga** (che si ferma e chiede di ricontrollare il totale) e il tasto Invio.
- **Consenso marketing**: casella facoltativa, mai preselezionata; il valore va al gestionale, che lo registra con data e
  canale «sito». Le due accettazioni obbligatorie (condizioni e privacy) restano separate.
- **Antispam** (`src/lib/antispam.server.ts`): indirizzo reale del visitatore da `CF-Connecting-IP`, limite di
  richieste per indirizzo (ricerca, preventivo, prenotazione, esito), campo trappola invisibile nel modulo.
- **Turnstile predisposto e SPENTO**: si accende solo mettendo tutte e due le chiavi, `VITE_TURNSTILE_SITE_KEY`
  (pagina) e `TURNSTILE_SECRET_KEY` (segreto del server). Senza chiavi il sito non carica nulla da Cloudflare per
  questa verifica. Accenderlo è una decisione del responsabile (va citato nell'informativa privacy).
- L'iframe RentHub resta il motore in uso: la prenotazione nativa parte solo con `VITE_BOOKING_ENGINE=werent`.

## Sito nuovo su www.werentsrl.com (dal 16/12/2026)

Si pubblica solo con `deploy/pubblica-produzione.ps1`, dalla cartella del gestionale. Opzioni ed esiti sono in testa allo script.

1. Il responsabile inserisce la chiave con `deploy/imposta-segreto-produzione.ps1` (una volta, prima di pubblicare).
2. `pubblica-produzione.ps1 -Prova`: controlli, compilazione e prove, senza pubblicare.
3. `pubblica-produzione.ps1`: pubblica, prova il sito vero e torna indietro da solo se una prova fallisce.
4. `pubblica-produzione.ps1 -TornaIndietro`: riporta la versione di prima. **Prima** spegnere le prenotazioni online nel
   gestionale e aspettare circa 15 minuti: chi sta pagando troverebbe il sito di prima, senza pagina di esito. Il ritorno
   automatico dopo una pubblicazione andata male parte invece subito. Dopo un esito 4 (ritorno non riuscito) lo script non
   pubblica più finché un `-TornaIndietro` non riesce.

Chiave sbagliata già salvata: si rilancia `imposta-segreto-produzione.ps1` con quella giusta, poi si pubblica di nuovo. Vale
anche dopo un ritorno indietro (errore 10215 di Cloudflare): la chiave si salva senza toccare il sito online.

Variabili del Worker (le mette lo script): `SITE_URL`, `WERENT_API_URL`, `ANTEPRIMA=0`. Segreto necessario: solo `WERENT_API_KEY`.
Turnstile lo verifica il gestionale: sul sito non serve nessuna chiave. I rimandi delle pagine di prima stanno in
`src/lib/rimandi.ts`. `deploy/pubblica-sito-auto.ps1` pubblica il sito di prima (RentHub): da questo ramo si rifiuta.
