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

/**
 * Manda con la sua chiave. Se il gestionale risponde `idempotency_mismatch` (quella chiave ce l'ha già con altri dati: non
 * ha salvato niente) si rimanda da soli una volta sola, con una chiave nuova. La chiave resta nel `posto` prima di ogni
 * invio: se la risposta si perde, premere di nuovo ripete lo stesso invio e non ne crea un secondo.
 */
export async function inviaConChiave<R extends { ok: boolean; code?: string }>(
  posto: { current: Invio | null },
  dati: unknown,
  manda: (chiave: string) => Promise<R>,
): Promise<R> {
  posto.current = chiaveInvio(posto.current, dati);
  const r = await manda(posto.current.chiave);
  if (r.ok || r.code !== "idempotency_mismatch") return r;
  posto.current = chiaveInvio(null, dati);
  return manda(posto.current.chiave);
}
