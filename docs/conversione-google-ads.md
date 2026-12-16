# Conversione Google Ads «prenotazione»

Oggi è **spenta**: a Google Ads non parte nessun evento di acquisto. Il «purchase» di GA4 parte lo stesso, con il consenso
alle statistiche, e va solo a GA4.

Quando è accesa parte **un solo evento** per prenotazione (`conversion`): solo a prenotazione pagata e confermata
(pagina di esito), solo con il consenso alla pubblicità. Porta importo, valuta (EUR) e codice prenotazione come
`transaction_id`, nessun dato della persona. Non riparte ricaricando l'esito nella stessa scheda; se l'esito si riapre in
un'altra scheda, Google Ads scarta il doppione con lo stesso `transaction_id`.

## Per accenderla

1. In `src/lib/sito/conversione-ads.ts` scrivere **tutti e due** i valori dati dal responsabile: `id` (forma `AW-1234567890`)
   ed `etichetta`. Con uno solo, o con una forma sbagliata, resta spenta.
2. In Google Ads la conversione deve contare **una** conversione per clic. Non importare anche il «purchase» di GA4 come
   conversione primaria: si conterebbe due volte.
   **Controllo da fare quando si accende** (revisione del 16/12/2026): in Google Ads, *Obiettivi → Conversioni →
   Riepilogo*, guardare se c'è un «purchase» importato da GA4. Se c'è, deve essere un'azione **secondaria**, non
   principale: con tutte e due principali ogni prenotazione conta due volte nelle offerte e nei rapporti.
3. Commit, poi `npm test` e `npm run build:produzione`, e ripubblicare il sito con `deploy\pubblica-produzione.ps1`. Nel
   riepilogo deve comparire «conversione Ads: accesa (AW-…/…)».

`VITE_GOOGLE_ADS_PURCHASE_LABEL` non si legge più: l'etichetta di prima (attiva per difetto nel codice) è stata tolta il
16/12/2026.
