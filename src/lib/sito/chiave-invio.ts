/**
 * Chiave di invio (`Idempotency-Key`, API-SITO §3sexies) per segnalazioni e cambio date: una nuova per ogni richiesta, la
 * stessa solo se si ripete lo stesso invio (risposta persa, doppio clic). Se cambia anche un solo dato la chiave cambia:
 * la stessa chiave con dati diversi il gestionale la rifiuta.
 */
export type Invio = { firma: string; chiave: string };

export function chiaveInvio(ultimo: Invio | null, dati: unknown, nuova: () => string = () => `web-${crypto.randomUUID()}`): Invio {
  const firma = JSON.stringify(dati);
  return ultimo && ultimo.firma === firma ? ultimo : { firma, chiave: nuova() };
}

/** Forma accettata dal gestionale. */
export const RE_CHIAVE_INVIO = /^[A-Za-z0-9_-]{8,80}$/;
