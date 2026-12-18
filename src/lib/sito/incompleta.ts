/**
 * (18/12/2026, revisione indipendente della memoria delle pagine, rilievo A1) Conta, sul server, le volte in cui un dato
 * del gestionale non è arrivato mentre si costruiva una pagina. `src/server.ts` guarda il conto prima e dopo: se è
 * cambiato, la pagina può essere uscita senza sedi o prezzi e non si tiene in memoria (src/lib/cache-pagine.ts).
 * Il conto è di tutto il processo: una pagina costruita insieme a un'altra andata male può non essere tenuta per
 * sbaglio, e si ricostruisce alla visita dopo. Mai il contrario.
 */
const g = globalThis as { __werentDatiMancati?: number };

export function segnaDatoMancato(): void {
  if (typeof window === "undefined") g.__werentDatiMancati = (g.__werentDatiMancati ?? 0) + 1;
}

export const datiMancati = (): number => g.__werentDatiMancati ?? 0;
