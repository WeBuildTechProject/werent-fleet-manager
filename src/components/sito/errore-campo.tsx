/**
 * (controllo di qualità del 16/12/2026, n. 14 — WCAG 3.3.1 e 3.3.3) Errori dei moduli collegati ai campi: un testo
 * sotto ogni campo sbagliato, legato con `aria-describedby`, e il fuoco sul primo campo sbagliato all'invio. Prima il
 * campo prendeva solo il bordo rosso e il messaggio era generico, in fondo al modulo.
 */
import { useLingua } from "@/i18n/contesto";

export type TipoErroreCampo = "vuoto" | "email" | "spunta";

export function ErroreCampo({ id, tipo }: { id: string; tipo: TipoErroreCampo }) {
  const { t } = useLingua();
  return (
    <span className="campo__errore" id={id}>
      {t(`sito.errori.campo_${tipo}`)}
    </span>
  );
}

/** Valore di `aria-describedby` con i soli identificativi presenti, o undefined. */
export function descrittoDa(...ids: (string | false | null | undefined)[]): string | undefined {
  const x = ids.filter((i): i is string => typeof i === "string" && i.length > 0);
  return x.length ? x.join(" ") : undefined;
}

/**
 * Fuoco sul primo campo segnato come sbagliato (`aria-invalid="true"`) dentro la radice, dopo il disegno che lo segna.
 * Senza campi sbagliati non si muove niente.
 */
export function fuocoSulPrimoErrore(radice: ParentNode | null | undefined) {
  if (typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() => {
    radice?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  });
}
