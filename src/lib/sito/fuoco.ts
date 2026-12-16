/**
 * (controllo di qualità del 16/12/2026, n. 16) Fuoco quando un bottone apre un riquadro al suo posto (annullo della
 * prenotazione, cambio delle date): il bottone sparisce e chi usa tastiera o lettore di schermo ripartiva dall'inizio
 * della pagina. All'apertura il fuoco va sul riquadro, alla chiusura torna sul bottone. Al primo disegno non si sposta.
 */
import { useEffect, useRef, type RefObject } from "react";

/** Dove portare il fuoco quando lo stato passa da `prima` a `ora` (`prima` null = primo disegno). */
export function prossimoFuoco(prima: boolean | null, ora: boolean): "riquadro" | "bottone" | null {
  if (prima === null || prima === ora) return null;
  return ora ? "riquadro" : "bottone";
}

export function useFuocoTra(
  aperto: boolean,
  riquadro: RefObject<HTMLElement | null>,
  bottone: RefObject<HTMLElement | null>,
) {
  const prima = useRef<boolean | null>(null);
  useEffect(() => {
    const dove = prossimoFuoco(prima.current, aperto);
    prima.current = aperto;
    if (dove === "riquadro") riquadro.current?.focus();
    else if (dove === "bottone") bottone.current?.focus();
  }, [aperto, riquadro, bottone]);
}
