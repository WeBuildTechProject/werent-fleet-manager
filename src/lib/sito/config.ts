/**
 * Catalogo del gestionale per i loader delle pagine (`GET /config`): sedi, categorie, extra, protezioni, regole.
 * Se il gestionale non risponde (o il sito non è collegato) la pagina si apre lo stesso, senza i dati dinamici:
 * mai un errore che rompe la vetrina. Nel browser il catalogo resta in memoria 5 minuti per lingua.
 */
import type { Lingua } from "@/i18n/lingue";
import { werentConfig, type WConfig } from "@/lib/werent-booking.functions";

const inMemoria = new Map<Lingua, { scade: number; dati: Promise<WConfig | null> }>();

export function caricaConfig(lingua: Lingua): Promise<WConfig | null> {
  const fai = () =>
    werentConfig({ data: { lang: lingua } })
      .then((r) => (r.ok ? r.data : null))
      .catch(() => null);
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

/** Prenotare si può? Le prove dell'anteprima non dipendono dall'interruttore del sito vero (API-SITO §3bis). */
export function prenotabileOnline(config: WConfig | null): boolean {
  if (!config) return false;
  return config.siteTest === true || config.rules.onlineBooking?.enabled !== false;
}
