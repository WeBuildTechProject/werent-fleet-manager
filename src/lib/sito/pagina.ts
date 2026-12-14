/**
 * Dati comuni dei loader delle pagine nuove: i testi della pagina nella sua lingua e, se servono, il catalogo del
 * gestionale (sedi, categorie, regole). Le due richieste partono insieme.
 */
import { testiDellaPagina } from "@/i18n/carica";
import { linguaDaParametro, type Lingua } from "@/i18n/lingue";
import type { Testi } from "@/i18n/risolvi";
import type { WConfig } from "@/lib/werent-booking.functions";

import { caricaConfig } from "./config";

export type DatiPagina = { lingua: Lingua; testi: Testi; config: WConfig | null };

export async function datiPagina(
  lang: string | undefined,
  chiavi: readonly string[],
  conConfig = true,
): Promise<DatiPagina> {
  const lingua = linguaDaParametro(lang);
  const [testi, config] = await Promise.all([
    testiDellaPagina(lingua, chiavi),
    conConfig ? caricaConfig(lingua) : Promise.resolve(null),
  ]);
  return { lingua, testi, config };
}
