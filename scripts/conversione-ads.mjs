// Stato della conversione Google Ads della compilazione (src/lib/sito/conversione-ads.ts), per il riepilogo di
// deploy/pubblica-produzione.ps1. Esce sempre con 0: spenta non è un errore.
import { CONVERSIONE } from "../src/lib/sito/conversione-ads.ts";

console.log(`conversione Ads: ${CONVERSIONE ? `accesa (${CONVERSIONE.sendTo})` : "spenta"}`);
