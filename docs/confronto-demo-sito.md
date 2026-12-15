# Confronto tra la demo approvata e il sito

Notte del 15/12/2026, ramo `prenotazione-nativa`. Demo: `WeRent-demo/sito` (sola lettura). Stati: **presente**,
**diverso per scelta** (con il motivo), **mancante** (con cosa serve). Le regole che spiegano le differenze volute sono
in `docs/differenze-demo-gestionale.md`: prezzi e regole solo dal gestionale, niente promesse o numeri commerciali non
confermati, niente dati aziendali inventati, recensioni solo vere.

## Parti comuni

| Parte della demo | Stato | Note |
|---|---|---|
| Testata con menù a tendina, lingua, account | presente | Aggiunto il collegamento «Aiuto» |
| Cassetto su telefono | presente | |
| Piè di pagina a 5 colonne con fascia app | diverso per scelta | L'app è «In arrivo»: niente bottoni degli store, l'app non è pubblicata |
| Ricerca con linguette, sede, date, ore, altra sede, codice | presente | Campi del browser (funzionano senza JavaScript) |
| Calendario a due mesi | presente | Aggiunto, un mese solo su telefono, frecce della tastiera, arabo da destra a sinistra |
| Riquadro «Hai bisogno di aiuto?» | presente | Telefoni e WhatsApp delle sedi |
| Pagina 404 e pagina di errore | presente | Rifatte con la grafica e i testi nelle 9 lingue |
| Banner e preferenze dei cookie | diverso per scelta | Testi veri delle memorie usate; «Solo necessari» con lo stesso peso |
| Caratteri | diverso per scelta | Titoli in Archivo invece di Inter Tight, scelta già presa nei pacchetti precedenti |
| Foto | diverso per scelta | Stesse foto della demo; scartate o ritoccate quelle con un marchio in primo piano |

## Home e vetrine

| Pagina e sezione | Stato | Note |
|---|---|---|
| Home: testata con ricerca, flotta, servizi con foto, altri prodotti, perché WeRent, domande, centro aiuto, app | presente | Servizi, prodotti, domande e centro aiuto rifatti più ricchi |
| Home: recensioni | diverso per scelta | Solo quelle pubblicate nel gestionale; frecce al posto dello scorrimento automatico |
| Home: «Business −15 %», «24 ore», «48 ore», km illimitati | diverso per scelta | Numeri e promesse non confermati dal gestionale |
| Furgoni: testata, categorie, usi con foto, vantaggi, domande | presente | Categorie e patenti dal gestionale; niente misure inventate |
| Mensile: testata, per chi è, come funziona, domande | presente | |
| Mensile: pacchetti chilometri, canoni e prenotazione online | in parte | Canoni del listino quando il gestionale (1.0.264) li accende; niente pacchetti né prenotazione, si chiede un preventivo |
| Sedi: elenco e pagina di ogni sede | presente | Aggiunti ricerca con la sede già scelta e punto d'incontro (se lo staff lo scrive) |
| Aziende: testata, vantaggi, schede con foto, domande, richiesta | presente | Senza percentuali né «attivo in 24 ore» |
| Aziende: registrazione e area Business (riepilogo, noleggi, fatture, persone) | mancante | Serve l'API. La pagina dice che l'area è in preparazione |
| Partner: testata, tipi di partner con foto, come funziona, candidatura | presente | Senza provvigioni né soglie; la candidatura è il modulo del gestionale |
| Partner: area partner (codice, provvigioni, segnalazioni) | mancante | Serve l'API |
| First: carta, vantaggi, iscrizione | diverso per scelta | «In preparazione», senza livelli né soglie. Il livello vero si vede nell'area se il gestionale lo manda |
| App: telefono disegnato, funzioni | diverso per scelta | «In arrivo», senza date |
| Chi siamo: storia, numeri, sedi | diverso per scelta | Solo numeri verificabili (sedi, lingue); tolta «flotta max 2 anni» |
| Contatti: sedi, risposte rapide, modulo | presente | Aggiunte le risposte rapide |
| Lavora con noi | diverso per scelta | Niente annuncio di Linate: è un esempio della demo. Candidatura spontanea |

## Prenotazione

| Passo | Stato | Note |
|---|---|---|
| Barra con viaggio, passi, totale e «Continua» | presente | Aggiunto «Continua» nei passi protezione ed extra |
| Auto: schede, ordine, filtro automatico, dettagli | presente | Aggiunti i dettagli apribili (descrizione, porte, età, cauzione) |
| Auto: filtri per categoria | diverso per scelta | Il gestionale dà una scheda per categoria: un filtro per categoria lascerebbe una sola scheda |
| Auto: «paga ora» o «paga al ritiro» con sconto | diverso per scelta | Non esiste nel gestionale: anticipo e saldo li calcola `/quote` |
| Protezione | diverso per scelta | Pacchetti, franchigie e cauzione dal gestionale |
| Extra | diverso per scelta | Elenco unico del catalogo, senza gruppi: il gestionale non manda un gruppo. Niente vantaggi First |
| Dati, consensi, pagamento, «Serve aiuto?» | presente | Aggiunto il telefono della sede di ritiro a lato |
| Righe del prezzo | presente | Tradotte dal codice nelle 7 lingue che il gestionale manda in inglese |
| Conferma: numero, riepilogo, cosa succede adesso, calendario, dove ci incontriamo, check-in | presente | Aggiunti passi, file .ics, mappa e bottone del check-in nella pagina della prenotazione |

## Account, gestione, check-in

| Parte | Stato | Note |
|---|---|---|
| Accedi: codice, password, passkey | presente | Passkey «presto disponibili» finché il gestionale non le accende |
| Accedi con Google | mancante | Serve `POST /member/google` |
| Accedi con Apple | diverso per scelta | Decisione del responsabile: niente Apple |
| Registrati | presente | |
| Area: panoramica con numeri e ricerca | presente | Aggiunti numeri e ricerca |
| Area: prenotazioni, dati, documenti, fatture, sicurezza | presente | Ogni scheda ha la sua foto |
| Area: segnalazioni | presente | Modulo con foto quando il gestionale (1.0.264) ha la funzione accesa; altrimenti cosa fare e chi chiamare |
| Area: elimina account | mancante | Serve una decisione privacy e una API |
| Gestisci prenotazione | presente | Si chiede il link per email. Aggiunto «Cosa puoi fare» |
| Gestisci: cambio di date | presente | Prezzo indicativo e richiesta alla sede quando il gestionale (1.0.264) ha la funzione; la prenotazione cambia solo se la sede conferma. Con uno più vecchio si chiede alla sede |
| Check-in: ingresso `/checkin` | diverso per scelta | Numero ed email invece di numero e cognome: il gestionale non ha l'altra ricerca |
| Check-in: conducenti, documenti, condizioni | presente | |
| Check-in: carta per la cauzione | mancante | Non c'è nel gestionale; è anche una decisione di costo e di sicurezza dei dati |

## Aiuto e pagine legali

| Parte | Stato | Note |
|---|---|---|
| Centro aiuto, categorie, ricerca, 33 articoli | presente | Ricerca anche da altre pagine (`/aiuto?q=`), foto nelle tre guide |
| Contenuto degli articoli | diverso per scelta | Elenco in `differenze-demo-gestionale.md` |
| Privacy, cookie, termini, condizioni, accessibilità | presente | Italiano dal gestionale; sintesi nelle altre lingue, «in caso di dubbio vale il testo italiano» |

## Le 9 lingue

Italiano, inglese, tedesco, spagnolo, francese, portoghese, russo, arabo e cinese: tutte le pagine qui sopra esistono in
ogni lingua. Le chiavi del sito sono obbligatorie in tutte e 9 (`npm run lingue`). I testi scritti questa notte sono da
far rileggere a madrelingua come gli altri.
