/**
 * Catalogo del gestionale per i loader delle pagine (`GET /config`): sedi, categorie, extra, protezioni, regole.
 * Se il gestionale non risponde (o il sito non è collegato) la pagina si apre lo stesso, senza i dati dinamici:
 * mai un errore che rompe la vetrina. Nel browser il catalogo resta in memoria 5 minuti per lingua.
 */
import type { Lingua } from "@/i18n/lingue";
import { werentConfig, type WConfig } from "@/lib/werent-booking.functions";

import { segnaDatoMancato } from "./incompleta";

const inMemoria = new Map<Lingua, { scade: number; dati: Promise<WConfig | null> }>();

export function caricaConfig(lingua: Lingua): Promise<WConfig | null> {
  const fai = () =>
    werentConfig({ data: { lang: lingua } })
      .then((r) => (r.ok ? r.data : null))
      .catch(() => null)
      .then((c) => {
        // Pagina senza catalogo: si apre lo stesso, ma non resta nella memoria delle pagine (src/lib/cache-pagine.ts).
        if (!c) segnaDatoMancato();
        return c;
      });
  if (typeof window === "undefined") return fai();
  const v = inMemoria.get(lingua);
  if (v && v.scade > Date.now()) return v.dati;
  const dati = fai().then((c) => {
    if (!c) inMemoria.delete(lingua);
    return c;
  });
  inMemoria.set(lingua, { scade: Date.now() + 5 * 60_000, dati });
  return dati;
}

/**
 * Catalogo arrivato dentro la pagina dal server: si tiene come se l'avesse chiesto il browser, così il passo dopo non lo
 * richiede. Solo se non ce n'è già uno: non si allunga la vita a un catalogo vecchio.
 */
export function ricordaConfig(lingua: Lingua, config: WConfig) {
  if (typeof window === "undefined" || inMemoria.has(lingua)) return;
  inMemoria.set(lingua, { scade: Date.now() + 5 * 60_000, dati: Promise.resolve(config) });
}

/**
 * Prenotare si può? Le prove dell'anteprima non dipendono dagli interruttori del sito vero (API-SITO §3bis). Con Stripe vero
 * (`mode: "live"`) servono tutti e due gli interruttori, prenotazioni e pagamenti: con uno solo il gestionale rifiuta
 * (`live_payments_off`) e il cliente lo scoprirebbe dopo aver scritto i dati (revisione del 16/12/2026).
 */
export function prenotabileOnline(config: WConfig | null): boolean {
  if (!config) return false;
  if (config.siteTest === true) return true;
  const o = config.rules.onlineBooking;
  return !o || (o.enabled && !(o.mode === "live" && !o.live));
}
