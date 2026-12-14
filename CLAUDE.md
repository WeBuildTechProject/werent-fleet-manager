# Regole di lavoro — sito www.werentsrl.com (We Rent S.r.l.)

Sito pubblico di We Rent (TanStack Start su Cloudflare Workers, collegato a Lovable: vedi `AGENTS.md`, mai riscrivere la
storia già spinta). Il gestionale è nel repository accanto, `..\werent-management-system`: le sue regole
(`CLAUDE.md`, `docs/werent/REGISTRO.md`) valgono anche qui per lingua, segreti e dati dei clienti.

## Fase di release a raffica (decisione del responsabile dell'11/12/2026)
Valida fino all'avvio operativo, e comunque non oltre il 31/01/2027 (scadenza della chiave di rilascio del gestionale e
degli script automatici).

**Ciclo di ogni rilascio**:
1. **Domande prima**: tutte in un solo blocco, ognuna con la proposta consigliata.
2. **Sviluppo**, sul ramo `main` (oggi si pubblica da `main` con la compilazione «provvisoria», motore RentHub).
   `prenotazione-nativa` resta in locale finché il responsabile non decide.
3. **Collaudo verde**: controllo dei tipi (`npx tsc --noEmit`) e compilazione, più le prove dell'area toccata.
4. **Revisione indipendente**, poi le correzioni.
5. **Pubblicazione automatica**, da lanciare dalla cartella del gestionale:
   `powershell -ExecutionPolicy Bypass -File ..\werent-site\deploy\pubblica-sito-auto.ps1`.
   Se non si è sicuri, prima `-Prova`.
6. **Verifica dopo la pubblicazione**: home e /prenota rispondono. Lo script lo controlla da solo e, se le pagine non
   rispondono, torna da solo alla versione di prima.
7. **Resoconto**: uno solo, a fine giro, con l'ID della versione nuova e di quella precedente (`deploy\rilasci-sito.log`).

Si procede senza chiedere conferme. Ci si ferma **solo** in questi casi:
- decisioni legali, fiscali, di privacy o di costo;
- un controllo fallito due volte;
- una pubblicazione tornata indietro da sola (esito 3 o 4 dello script).

## Divieti (invariati)
- Mai aprire `.env`, `.env.*` (tranne gli `.example`), `.dev.vars`, chiavi, `Password.kdbx` o file di password: li usa solo
  la compilazione.
- Mai pubblicare da Lovable, mai `wrangler` a mano: solo lo script. Nessun push su GitHub senza richiesta del
  responsabile: il push arriva a Lovable.
- Nessun dato personale dei clienti in output, log o commit.
- Mai toccare il server o i servizi di We Build Tech (wbt-allegati compreso).
- Italiano nei testi, nei commenti e nei commit; parole semplici nelle risposte al responsabile.
