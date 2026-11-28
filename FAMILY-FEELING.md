# Family feeling sito – gestionale

Proposta e applicazione del 27/11/2026, sul ramo locale `prenotazione-nativa` (non pubblicato).
Obiettivo: chi passa dal sito al gestionale (e il cliente che riceve email, link di firma e di pagamento dal gestionale)
riconosce la stessa azienda. Regola di partenza: **non cambiano contenuti, prezzi, testi legali, struttura delle pagine
indicizzate, URL, landing di Google Ads e tracciamento**.

## Com'era
Il sito era già vicino: stessi caratteri (Archivo per i titoli, Manrope per il testo), stesso verde salvia, scritta
«we**rent**» in due toni. Le differenze erano nei dettagli.

## Cosa si allinea

| Voce | Gestionale | Sito prima | Scelta | Stato |
| --- | --- | --- | --- | --- |
| **Logo** | Proposta D «scritta in due toni»: «we» chiaro, «rent» verde chiaro `#8fb39c` su fondo scuro; icona «w» su quadrato scuro | Scritta uguale in testata; nel piè «rent» in un verde più pallido; icona del browser «we» verde su bianco | Stesse icone del gestionale (`favicon.svg`, `.ico`, 32 px, Apple, 192 e 512); nel piè «rent» nel verde chiaro del logo | **Fatto** |
| **Verde del marchio** | `#4c735a`, al passaggio `#3e604a` | Stesso verde scritto in un'altra forma (differenza non visibile) | Valore esatto del gestionale, più il tono «al passaggio» disponibile | **Fatto** |
| **Nero-inchiostro** | `#0a0e11` (menu, logo) | Quasi uguale | Valore esatto | **Fatto** |
| **Colori di stato** | Errore `#b3261e`, riuscito `#1b7a3a`, attenzione `#9a6700`; il verde del marchio non è mai uno stato | Rosso più acceso, verde e giallo diversi | Valori del gestionale (i messaggi di errore diventano anche più leggibili) | **Fatto** |
| **Caratteri** | Archivo 700–800 per i titoli, Manrope per il testo | Uguali | Nessuna modifica | Già allineato |
| **Fuoco da tastiera** | Contorno blu `#2a78d6` di 2 px, sempre visibile | Anello verde, poco visibile sui fondi verdi | Contorno blu come nel gestionale su link, pulsanti e caselle (campi di testo, tendine, interruttori, schede e chiusure delle finestre tengono per ora il loro anello verde) | **Fatto** |
| **Numeri** | Cifre allineate in colonna nelle tabelle | Cifre proporzionali | Classe `tabular` pronta per prezzi e riepiloghi | Pronta, da usare dove serve |
| **Icone** | Tratto sottile, stile lineare | Lucide (tratto sottile, stile lineare) | Nessuna modifica: stessa famiglia visiva | Già allineato |
| **Moduli** | Etichetta sopra il campo, errori in rosso sotto, asterisco solo se serve | Uguale nella prenotazione nativa | Nessuna modifica | Già allineato |
| **Toni dei testi** | Frasi brevi, «tu», niente gergo | Uguale | Nessuna modifica ai contenuti (regola dell'incarico) | — |
| **Microinterazioni** | Movimenti brevi; chi ha chiesto «meno movimento» non li vede | Già rispettato per le animazioni principali | Nessuna modifica | Già allineato |

## Cosa resta specifico del sito
- **Pulsanti a pillola** e riquadri molto arrotondati: il sito è una vetrina, il gestionale uno strumento di lavoro con
  angoli più stretti (10 px). Non si uniformano.
- **Sfumature verdi, fotografie grandi, titoli molto grandi**: servono a vendere; nel gestionale non ci sono.
- **Colore della barra del browser** (`theme-color` verde chiaro): resta quello del sito.
- **Avviso dei cookie, recensioni, landing**: solo del sito.

## Cosa NON è stato toccato
Testi, prezzi, pagine legali, indirizzi delle pagine, `sitemap.xml`, `robots.txt`, dati strutturati, codici di Google
(GA4/Ads) e consenso ai cookie, iframe RentHub, landing `noleggio-auto`, `noleggio-van`, `noleggio-veicoli-commerciali`.

## File cambiati
`src/styles.css` (valori dei colori, fuoco da tastiera, classe `tabular`), `src/components/site-footer.tsx` (verde del
logo nel piè), `src/routes/__root.tsx` (icone), `public/` (icone del logo D copiate dal gestionale).

## Da decidere dal responsabile
1. Le **icone del browser** (quelle che compaiono anche nei risultati di Google) sul ramo sono **già sostituite**: da «we»
   verde su bianco a «w» verde chiaro su scuro (logo D). Se per il sito pubblico si preferisce tenere quella di prima, prima
   di unire il ramo basta rimettere i due file `favicon.ico` e `apple-touch-icon.png` di `main` e togliere le righe delle
   icone nuove in `src/routes/__root.tsx`.
2. Il **colore della barra del browser** sul telefono: verde chiaro (oggi) o scuro come il gestionale.
3. Usare la classe `tabular` nei riepiloghi dei prezzi (cambia solo l'allineamento delle cifre).

## Attenzione: cosa cambia sul sito di oggi quando il ramo viene unito
Anche con RentHub come motore, tre cose si vedono: l'icona del browser, i colori di stato (errori più scuri, pallino «live»
delle landing nel verde di stato del gestionale) e il contorno blu del fuoco da tastiera su link e pulsanti. Vanno approvate
dal responsabile sulle schermate prima/dopo. Dopo la revisione indipendente il contorno non compare più nei campi di testo
al clic né attorno a finestre e menu.

## Prove
Schermate prima/dopo in locale, computer e telefono, di 10 pagine: `prove-locali/prima` e `prove-locali/dopo`
(`scripts/schermate.mjs`). Prova della prenotazione nativa rifatta dopo le modifiche (`scripts/prova-prenotazione-locale.mjs`).
