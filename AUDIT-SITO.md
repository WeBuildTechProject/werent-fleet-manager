# Audit del sito werentsrl.com — 27/11/2026

Fatto in locale sul ramo `prenotazione-nativa` (non pubblicato), con il sito avviato sul computer e un gestionale finto.
Strumenti: `scripts/audit-locale.mjs` (15 pagine, vista telefono: accessibilità di base, SEO tecnica, richieste, intestazioni),
`scripts/schermate.mjs` (10 pagine, computer e telefono), `npm audit`, lettura del codice. Schermate prima/dopo in
`prove-locali/prima` e `prove-locali/dopo`; risultati grezzi in `prove-locali/audit-prima.json` e `audit-dopo.json`
(cartella non salvata in git).

**Regole rispettate**: nessun contenuto, prezzo, testo legale, URL o struttura delle pagine indicizzate cambiati; landing di
Google Ads e tracciamento non toccati; niente pubblicato.

## Riepilogo

| Gravità | Trovati | Corretti qui | Restano |
| --- | --- | --- | --- |
| Alto | 2 | 1 (in locale, il 29/11: aggiornamento di sicurezza del framework) | 1 (altre dipendenze, da fare con chi pubblica); **il sito online resta scoperto finché non si pubblica** |
| Medio | 5 | 5 | 0 |
| Basso | 9 | 1 | 8 (annotati) |

## Alto

1. **Pacchetto del framework con un difetto di sicurezza noto** — **chiuso il 29/11 sul ramo locale, in un commit a parte**
   (vedi in fondo «Aggiornamento del framework»). **Quello che segue è la storia dei tentativi del 27/11, superata**: la
   correzione esiste anche nella serie in uso (dalla 1.168.60), quindi non servono né il salto alla 1.169.7 né la rinomina
   delle chiamate `.inputValidator` (38, non 39), che restano valide con un avviso di «deprecato».
   `@tanstack/react-start` 1.168.32 (e i suoi pacchetti collegati) ha un avviso «critico»: codice iniettabile nelle risposte
   delle funzioni server (XSS riflesso). La versione corretta è la 1.169.7 o successiva. **Vale anche per il sito oggi online.**
   Ho provato l'aggiornamento: con la sola 1.169.7 e poi anche con il router 1.170.46 il sito **non si compila più** (i pacchetti
   TanStack vanno aggiornati tutti insieme, con la configurazione Lovable e Vite 8.4). Sono tornato alle versioni di prima.
   **Seconda prova (27/11 sera), cosa ho capito**: aggiornando insieme `@tanstack/react-start@1.169.7`,
   `@tanstack/react-router@1.170.46` e `@tanstack/router-plugin@1.169.0` (senza `npm dedupe`, che rompe la libreria delle
   email) il sito **si compila**, ma nella versione corretta le funzioni server non hanno più `.inputValidator(...)`: il
   metodo si chiama `.validator(...)`. Vanno rinominate le 39 chiamate in `src/` e riprovate tutte le funzioni (prenotazione,
   area clienti, vecchio gestionale). Non l'ho fatto: tocca tutto il lato server di un progetto collegato a Lovable, e va
   fatto con chi lo pubblica. Sono tornato di nuovo alle versioni di prima.
   *Da fare (superato: vedi sopra e in fondo)*: aggiornamento coordinato di tutti i pacchetti `@tanstack/*` e di `vite`, in una sessione dedicata, con la prova
   `scripts/prova-prenotazione-locale.mjs` e le schermate. Finché non è fatto: le pagine pubbliche non mostrano dati
   personali e la politica dei contenuti (CSP) limita i danni, ma il punto resta alto.
2. **Altre dipendenze con avvisi alti** — **non corretto**, tranne `seroval`, chiuso il 29/11 insieme al punto 1 (ripensamento dopo la revisione indipendente). `npm audit fix`
   aggiornava `seroval`, `source-map-js` e `dompurify`, ma nel file dei pacchetti trascinava con sé altri 160 cambi (tra cui
   lo strumento di pubblicazione di Cloudflare e il suo motore), mai provati in una pubblicazione vera: ho rimesso
   `package-lock.json` uguale a quello di `main`. Questi aggiornamenti vanno fatti insieme al punto 1. Restano anche: `vite` 8.1.5 (avviso sullo strumento
   di sviluppo, non sul sito pubblicato; si chiude con il punto 1) e `zod` 3 (blocco per dati enormi: i campi del sito hanno
   già lunghezze massime; la versione corretta è un salto di versione maggiore, da fare con il punto 1).

## Medio (tutti corretti)

3. **Prenotazione nativa non allineata all'API del gestionale**: il sito aspettava il numero di prenotazione subito, ma il
   gestionale lo crea solo a pagamento riuscito. Aggiunta la pagina `/prenotazione/esito` e le funzioni per seguire il
   blocco dell'auto (commit `6248bfd`). Senza, attivando la prenotazione nativa il cliente sarebbe finito su una pagina vuota.
4. **Nessun freno alle richieste automatiche** su ricerca, preventivo e prenotazione: aggiunto il limite per indirizzo
   (`CF-Connecting-IP`), il campo trappola e Turnstile predisposto (spento).
5. **Fuoco da tastiera poco visibile** sui fondi verdi: contorno blu di 2 px come nel gestionale.
6. **Bersagli al tocco troppo piccoli** (sotto i 24 px): cambio lingua e link del piè di pagina. In home da 19 a 1, in
   «Dove siamo» da 22 a 7 (quelli rimasti sono link dentro il testo, ammessi).
7. **Campi senza nome per i lettori di schermo**: ricerca della sede e codice promo nel modulo di ricerca. Aggiunte le etichette.

## Basso

8. **Corretto**: con Turnstile acceso la politica dei contenuti avrebbe bloccato il suo riquadro; ora il dominio entra tra
   quelli ammessi solo quando c'è la chiave.
9. Titoli del piè di pagina di livello 3 subito dopo il titolo di livello 1 in alcune pagine (`/prenota`, pagine legali): non
   toccato, è struttura delle pagine indicizzate.
10. Immagini delle fasce promozionali senza misure scritte: stanno in riquadri a misura fissa, quindi la pagina non «salta».
11. I caratteri (Archivo, Manrope) arrivano da Google Fonts: una richiesta in più e un dato (indirizzo IP) a Google. Tenerli
    sul sito è più veloce e più semplice per la privacy: **decisione del responsabile** (tocca l'informativa).
12. `script-src` della politica dei contenuti ammette `'unsafe-inline'` e ogni `https:`: serve ai tag di Google così come
    sono montati; stringerla richiede di provare bene il tracciamento. Non toccato (regola: non rompere il tracciamento).
13. `sitemap.xml` è un file scritto a mano: va ricordato a ogni pagina nuova. Oggi è coerente (le pagine «noindex» non ci sono).
14. `/condizioni-generali` e `/termini-e-condizioni` in locale provano a leggere i testi da un servizio che qui non risponde e
    mostrano il testo di riserva: comportamento giusto, ma in produzione va controllato che il servizio risponda.
15. Colore della barra del browser e icone: vedi `FAMILY-FEELING.md` (decisioni del responsabile).
16. Nel progetto restano il vecchio gestionale Lovable e l'area clienti (spenti con `VITE_PUBLIC_SITE_ONLY`): codice in più da
    mantenere e da tenere aggiornato; si potrà togliere quando il gestionale nuovo è a regime.

## Controllato senza problemi

- **SEO tecnica**: un solo titolo principale per pagina; titolo, descrizione e indirizzo canonico su tutte le pagine; dati
  strutturati presenti; `robots.txt` esclude gestionale, accesso e area clienti; pagina inesistente risponde 404;
  `noindex` su privacy, cookie e sulla landing dei veicoli commerciali (com'era).
- **Accessibilità**: lingua della pagina dichiarata, nessuna immagine senza testo alternativo, nessun link o pulsante senza
  nome, nessun `id` doppio, nessuna pagina che scorre in orizzontale a 390 px, movimento ridotto rispettato.
- **Sicurezza**: la chiave del gestionale resta sul server (verificato nella prova: il browser non chiama mai il gestionale);
  in produzione ci sono CSP, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; link esterni
  con `noopener`; i dati dei moduli sono validati sul server.
- **Prestazioni**: immagine principale con misure e priorità alta, le altre caricate quando servono; nessun errore
  JavaScript nelle 15 pagine.

## Non verificato

- Prestazioni reali (tempi di caricamento su rete mobile, punteggi Lighthouse): servono il sito pubblicato o uno strumento
  che qui non c'è.
- Contrasto dei colori misurato pagina per pagina con uno strumento dedicato.
- Flusso con il gestionale vero e Stripe di prova (serve la chiave Stripe di test).
- Il tracciamento di Google con i tag veri (in locale non partono senza consenso e senza i codici).

## Revisione indipendente del ramo (27/11 sera)

Un revisore in sola lettura ha riletto tutto il ramo `prenotazione-nativa`. Esito: nessun problema critico; la chiave del
gestionale non arriva al browser; il contratto con l'API coincide campo per campo. Ha trovato 8 punti medi, **tutti corretti**:

| N. | Cosa | Stato |
| --- | --- | --- |
| M1 | 18 file di servizio del Mac (`._*`) finiti per errore in un commit | Tolti dal ramo; `._*` in `.gitignore` |
| M2 | `package-lock.json` con molti più cambi di quelli dichiarati | Rimesso uguale a `main` (vedi punto 2 sopra) |
| M3 | Contorno del fuoco anche al clic nei campi e attorno a finestre e menu | Regola ristretta a link e pulsanti, dentro il livello «base» |
| M4 | «Paga» nella pagina «la mia prenotazione» chiamava una rotta che nel gestionale non esiste | Usa l'indirizzo di pagamento che arriva con la prenotazione |
| M5 | I codici personali dei link (`?t=…`, `?h=…`) finivano in Google Analytics | Sulle pagine `/prenotazione/…` alla misurazione va l'indirizzo senza parametri |
| M6 | Codice promo scritto ma non applicato: si pagava il prezzo pieno | «Paga» lo applica e chiede di ricontrollare il totale; Invio vale «Applica» |
| M7 | Un solo visitatore poteva consumare gran parte delle richieste che il gestionale concede a tutto il sito | Limiti per visitatore dimezzati; la pagina di esito rilegge ogni 3, poi 5, poi 10 secondi |
| M8 | Con Turnstile acceso, dopo un errore il gettone era già consumato | Il riquadro si rifà dopo ogni risposta non riuscita |

**Da fare PRIMA di accendere la prenotazione nativa** (`VITE_BOOKING_ENGINE=werent`), non risolvibile dal solo sito:
- il punto alto 1 (aggiornamento del framework): fatto in locale il 29/11, **va pubblicato**;
- nel gestionale, un limite di richieste **per chiave del sito** più alto di quello per indirizzo: oggi tutti i visitatori del
  sito condividono 120 ricerche e 60 letture dell'esito al minuto (decisione e modifica nel gestionale);
- accendere Turnstile (decisione del responsabile): il limite per indirizzo del sito è un freno, non una garanzia (vale per
  istanza e per singolo indirizzo);
- provare il flusso con il gestionale vero e Stripe di test.

**Con l'unione a `main` il sito di OGGI (con RentHub) cambia in tre cose visibili**, da approvare guardando le schermate
`prove-locali/prima` e `prove-locali/dopo`: icona del browser (logo D), colori di errore/riuscito/attenzione (compreso il
pallino «live» delle landing), contorno blu del fuoco da tastiera su link e pulsanti. Contenuti, URL, titoli, `sitemap.xml`,
`robots.txt` e codice del tracciamento non cambiano.

**Bassi annotati**: limite aggirabile ruotando l'indirizzo IPv6; reti condivise che possono incontrare il limite dei 6
tentativi in 10 minuti; messaggi del gestionale solo in italiano anche con il sito in inglese; `aria-live` della pagina di
esito che rilegge tutto il riquadro; stati `preventivo` e `aperta` senza etichetta nella pagina della prenotazione; note
senza lunghezza massima nel modulo; icone `icon-192` e `icon-512` non richiamate da un manifest.

**Nota sulla prova locale**: il limite di tentativi sta nella memoria del server; tra due giri di
`scripts/prova-prenotazione-locale.mjs` a meno di 10 minuti il server locale del sito va riavviato.

## Seconda revisione indipendente (28/11 04:17)

Ricontrollate le correzioni M1–M8: M1, M2, M4, M7 e M8 reggono. Trovati e corretti:

| | Cosa non andava | Correzione |
| --- | --- | --- |
| Alto | Codice promo rifiutato che restava nel campo: **Paga** lo riapplicava ogni volta e non si arrivava al pagamento (nato dalla correzione M6) | Il campo si svuota quando il codice viene rifiutato, dal preventivo o alla prenotazione; prova aggiunta nello script |
| Medio | Con «Vedi la prenotazione» l'indirizzo dell'esito, codici compresi, poteva arrivare alla misurazione come pagina di provenienza (M5 chiuso a metà) | Link senza provenienza (`rel="noreferrer"`) e provenienza ripulita dei parametri quando è una pagina `/prenotazione/…` |
| Medio | Il contorno blu non compariva sui pulsanti a pillola (Paga, Cerca) e sulle caselle: vinceva il loro anello verde di 1 px (da M3) | Anello dei pulsanti e delle caselle blu, 2 px, staccato di 2 px. **Cambia l'aspetto: da approvare sulle schermate** |
| Basso | Campo promo svuotato: il messaggio diceva «abbiamo applicato» | Messaggio «abbiamo tolto il codice promo» |
| Basso | Tornando indietro dal pagamento e cambiando i dati, il primo **Paga** falliva | Al ritorno: chiave del tentativo nuova e verifica antispam rifatta |
| Basso | Preventivo riletto a ogni ritorno sulla scheda e riprovato 3 volte dopo un errore (avvicina il limite dei 40 al minuto) | Niente rilettura al ritorno, un solo nuovo tentativo |
| Basso | Etichetta nascosta «Website» del campo trappola, doppio import | Sistemati |

**Corretti subito dopo**: nella pagina della prenotazione, tornando indietro dal pagamento **Paga** e **Annulla** si
riaccendono; la pagina di esito «in verifica», dopo una decina di minuti, rilegge una volta al minuto invece che ogni 10 secondi.

**Resta (basso, non fatto)**: i campi del modulo di ricerca non hanno un segno di fuoco (come sul sito di oggi).

**Non verificabile in locale**: cosa inviano davvero i tag di Google (va guardato in DebugView con i tag veri).

**Prima di unire il ramo**: approvare le schermate (colori, fuoco). I due file non tracciati nella cartella del sito
(`HANDOVER-GESTIONALE-WE-RENT.md`, `vehicles_20260930-11_26.xlsx`) non sono stati aggiunti e non vanno aggiunti.

## Terza revisione indipendente (28/11 17:54)

Ricontrollate le correzioni della seconda revisione. Reggono: misurazione, anello blu, rilettura più rada dell'esito,
ritorno nella pagina della prenotazione. **Due difetti nati da quelle correzioni, corretti:**

| | Cosa non andava | Correzione |
| --- | --- | --- |
| Alto | Tornando indietro dal pagamento il sito cambiava la chiave del tentativo: ripremendo **Paga** senza cambiare nulla il gestionale apriva un **secondo blocco dell'auto e una seconda pagina di pagamento** (due pagamenti possibili; un coupon con limite per cliente risultava già usato; con l'ultima auto «non più disponibile») | La chiave resta la stessa finché i dati non cambiano: chi torna e ripreme **Paga** ritrova la stessa pagina di pagamento. Al ritorno si rifà solo la verifica antispam |
| Medio | Un codice promo rifiutato e riscritto entro 30 secondi compariva come «applicato» (il preventivo veniva preso dalla memoria) | Con un codice promo il preventivo si rilegge sempre |
| Basso | Il campo promo poteva essere svuotato mentre il cliente scriveva un altro codice | Si svuota solo se contiene ancora il codice rifiutato |
| Basso | **Paga** acceso con l'importo vecchio mentre il preventivo si ricalcola | Spento durante il ricalcolo |
| Basso | Anello blu con uno stacco bianco sui fondi scuri | Lo stacco prende il colore del fondo della pagina (da guardare sulle schermate) |

**Restano aperti**
- **Da verificare con i tag veri di Google** (DebugView): nelle navigazioni interne senza ricarica, partendo da una pagina
  `/prenotazione/…`, la misurazione potrebbe ricevere come provenienza l'indirizzo con i codici. Proposta: togliere `t` e `h`
  dalla barra dopo la lettura, oppure ricaricare la pagina sui link in uscita da quelle pagine.
- **Da decidere nel gestionale prima di accendere**: «un solo blocco per cliente e viaggio» (oggi il tetto è 2, provvisorio);
  un nuovo tentativo dello stesso cliente dovrebbe chiudere il suo blocco precedente.
- Dopo un errore di rete durante **Paga** il tentativo successivo ha una chiave nuova: se la prima richiesta era arrivata lo
  stesso, nasce un secondo blocco (raro; legato al punto sopra).
- Anello verde rimasto in tendine, interruttori, schede, chiusure delle finestre, calendario.

**Non provato**: il ritorno indietro vero da Stripe (serve Stripe di test); la prova locale copre il resto.

## Aggiornamento del framework (29/11/2026, commit a parte)

Chiude il punto **alto 1**. È un commit separato sul ramo locale `prenotazione-nativa`: si può tenere o togliere da solo.

**Cosa ho capito.** Le prove precedenti puntavano alla 1.169.7, che è un salto di serie e toglie `.inputValidator(...)`.
Non serve arrivare lì: la correzione di sicurezza è stata pubblicata anche nella **stessa serie** che usa il sito, dalla
`@tanstack/react-start` **1.168.60** in poi (per `npm audit` sono a rischio le versioni fino alla 1.168.59, e il pacchetto
interno `@tanstack/start-server-core` fino alla 1.169.38). Ho preso l'ultima della serie, la 1.168.61 (del 10/10/2026).
Non ho preso la 1.170.0 proposta da `npm audit`: è uscita il 28/11 ed è un salto più grande.

**Cosa è stato aggiornato** (solo questi tre in `package.json`, a versione fissa come prima; il resto lo trascinano loro):

| Pacchetto | Prima | Dopo |
| --- | --- | --- |
| `@tanstack/react-start` | 1.168.32 | 1.168.61 |
| `@tanstack/react-router` | 1.170.18 | 1.170.42 (quella che la 1.168.61 richiede) |
| `@tanstack/router-plugin` | 1.168.23 | 1.168.43 (quella che la 1.168.61 richiede) |
| interni: `start-server-core` | 1.169.17 | 1.169.40 |
| interni: `start-plugin-core`, `start-client-core`, `router-core` | 1.171.24, 1.170.14, 1.171.15 | 1.171.50, 1.170.35, 1.171.35 |
| trascinati: `seroval` | 1.6.4 | 1.8.2 (chiude anche il suo avviso alto) |

In `package-lock.json` cambiano 27 pacchetti: i `@tanstack/*` del router e di Start, `seroval`, `seroval-plugins`, e pochi
piccoli di contorno (`unplugin`, `vitefu`, `ansis`, `use-sync-external-store`, `zod` 4 interno agli strumenti TanStack).
**Non cambiano** `vite` (8.1.5), `nitro`, la configurazione Lovable, lo strumento di pubblicazione di Cloudflare, `zod` del sito.
Fatto con `npm install` dei tre pacchetti a versione esatta; niente `npm audit fix`, niente `npm dedupe`.

**Cosa è cambiato nel codice**: una sola riga di tipo in `src/routes/__root.tsx` (più due righe di commento). Con il router
nuovo l'errore passato alla pagina «Questa pagina non si è caricata» ha tipo `unknown` invece di `Error`; lì l'errore viene
solo scritto nel registro e segnalato, quindi il comportamento è identico. Nessun testo, stile o pagina toccati.
**Le 38 chiamate `.inputValidator(...)` NON sono state rinominate**: ho controllato nei tipi e nel codice installato
(`node_modules/@tanstack/start-client-core/dist/esm/createServerFn.d.ts` e `.js`) che nella 1.168.61 esistono tutti e due i
nomi, `.validator` e `.inputValidator` (segnato «deprecato»), e fanno la stessa cosa. Nessuna modifica a `vite.config.ts`.

**Come è stato verificato** (tutto in locale, dati inventati):
- controllo dei tipi `npx tsc --noEmit`: nessun errore;
- compilazione di produzione (`npx vite build`): riuscita;
- prova della prenotazione nativa con il gestionale finto (`scripts/prova-prenotazione-locale.mjs`): «Prova superata (6 punti)»;
- navigazione a campione con il motore di oggi (RentHub), a 1280 e a 390 px: home, `/dove-siamo`, `/flotta`, `/contatti`,
  `/noleggio-auto`, `/noleggio-van`, `/business`, `/prenota`, `/condizioni-generali`, `/privacy-policy`, più tre passaggi
  interni senza ricarica: nessun errore JavaScript; l'iframe RentHub c'è in home, flotta, landing e `/prenota`. Uniche righe
  rosse in console, già note: il servizio dei testi legali che in locale non risponde (punto 14) e la pagina inesistente (404 voluto).

**Nota per le prove locali**: nella cartella c'è un file di ambiente locale che accende la prenotazione nativa. Per vedere
il sito con RentHub il server va avviato con `VITE_BOOKING_ENGINE=` (vuoto) davanti al comando, altrimenti `/prenota`
mostra il motore nativo.

**Cosa dice ora `npm audit`**: da 24 avvisi (6 critici, 10 alti, 7 medi, 1 basso) a **18** (1 critico, 9 alti, 7 medi,
1 basso). Chiusi i 5 critici di TanStack Start e l'alto di `seroval`.

**Cosa resta**
- 1 critico `shell-quote`: arriva dagli strumenti di sviluppo TanStack dentro la configurazione Lovable («apri il file
  nell'editor»); funziona solo sul computer di chi sviluppa, non nel sito pubblicato. Si chiude aggiornando
  `@lovable.dev/vite-tanstack-config`, da fare con chi pubblica.
- Alti rimasti (punto 2, non toccati): `vite` 8.1.5 e `launch-editor` (solo server di sviluppo), lo strumento di
  pubblicazione di Cloudflare con `miniflare`, `sharp`, `undici`, poi `source-map-js`, `brace-expansion`, `zod` 3.
- Il server di sviluppo ora avvisa che `.inputValidator()` è deprecato: nella serie 1.169 sparisce. Al prossimo salto di
  serie vanno rinominate le 38 chiamate in `.validator(...)` (rinomina pura, già accettata dalla versione di oggi).
- **Il sito oggi online ha ancora la versione vecchia**: l'avviso si chiude davvero solo con una pubblicazione. Questo
  commit tocca solo `package.json`, `package-lock.json` e una riga di tipo: può essere portato su `main` anche da solo,
  prima del resto del ramo (decisione del responsabile; va verificato che Lovable usi `package-lock.json` e non rigeneri
  le versioni per conto suo).
- Non provato: la pubblicazione vera su Cloudflare e le funzioni dell'area clienti e del vecchio gestionale Lovable
  (spente con `VITE_PUBLIC_SITE_ONLY`): compilano e passano il controllo dei tipi, ma non sono state esercitate.

### Revisione indipendente del commit di aggiornamento (29/11 09:44)

«Il commit regge», nessun riscontro critico o alto: cambiano solo le tre dipendenze dichiarate (a versione fissa), tutti i
pacchetti arrivano dal registro ufficiale con la loro impronta, l'unico file sorgente toccato è `src/routes/__root.tsx`,
il critico rimasto (`shell-quote`) è solo negli strumenti di sviluppo. **Da sapere**: insieme al framework salgono
`@tanstack/store` e `@tanstack/react-store` da 0.9.3 a 0.11.x (li usa solo il router; in una serie 0.x è un salto che
può cambiare comportamenti): prima di pubblicare conviene allargare la prova a moduli, area clienti e ritorno dal
pagamento. I «27 pacchetti cambiati» sono circa 24 voci modificate, una nuova e una tolta.
**Prima di pubblicare sul sito vero**: verificare che chi pubblica installi da `package-lock.json`; rilanciare
`npm audit` e la compilazione in quell'ambiente; provare le funzioni server spente in locale (area clienti, vecchio
gestionale) e il ritorno vero da Stripe.
