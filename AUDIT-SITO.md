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
| Alto | 2 | 1 | 1 (aggiornamento del framework, da fare a parte) |
| Medio | 5 | 5 | 0 |
| Basso | 9 | 1 | 8 (annotati) |

## Alto

1. **Pacchetto del framework con un difetto di sicurezza noto** — NON corretto, **da fare a parte**.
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
   *Da fare*: aggiornamento coordinato di tutti i pacchetti `@tanstack/*` e di `vite`, in una sessione dedicata, con la prova
   `scripts/prova-prenotazione-locale.mjs` e le schermate. Finché non è fatto: le pagine pubbliche non mostrano dati
   personali e la politica dei contenuti (CSP) limita i danni, ma il punto resta alto.
2. **Altre dipendenze con avvisi alti** — corretto dove non rompe nulla. `npm audit fix` (senza forzature) ha aggiornato
   `seroval`, `source-map-js` e `dompurify` nel solo `package-lock.json`. Restano: `vite` 8.1.5 (avviso sullo strumento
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
