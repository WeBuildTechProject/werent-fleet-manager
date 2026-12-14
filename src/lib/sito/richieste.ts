/**
 * Richieste dal sito che il gestionale non riceve ancora (preventivo mensile, aziende, partner, candidature): si
 * apre il programma di posta con il messaggio pronto verso l'indirizzo della società (company.ts). Nessun dato passa
 * dal sito. Quando il gestionale avrà un endpoint per le richieste, si cambia solo qui (docs/differenze-demo-gestionale.md).
 */
import { company } from "@/lib/company";

export function mailtoRichiesta(oggetto: string, corpo: string, a: string = company.email): string {
  return `mailto:${a}?subject=${encodeURIComponent(oggetto)}&body=${encodeURIComponent(corpo)}`;
}
