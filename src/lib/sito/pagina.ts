/**
 * Dati comuni dei loader delle pagine nuove: i testi della pagina nella sua lingua e, se servono, il catalogo del
 * gestionale (sedi, categorie, regole). Le due richieste partono insieme.
 */
import { testiDellaPagina } from "@/i18n/carica";
import { linguaDaParametro, type Lingua } from "@/i18n/lingue";
import { creaTraduttore, type Testi } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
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

/**
 * (P8) Loader e testa delle pagine private (area cliente, check-in): solo i testi, niente catalogo; sempre noindex.
 * I dati del cliente si leggono nel browser con la sessione, mai nel rendering del server (niente cache condivise).
 */
export function paginaPrivata(percorsoBase: string, chiaveTitolo: string, chiavi: readonly string[], conConfig = false) {
  return {
    loader: ({ params }: { params: { lang?: string } }) => datiPagina(params.lang, chiavi, conConfig),
    head: ({ loaderData }: { loaderData?: DatiPagina | undefined }) => {
      if (!loaderData) return {};
      const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
      return headPagina({ percorsoBase, lingua: loaderData.lingua, titolo: t(chiaveTitolo), descrizione: t(chiaveTitolo), privata: true });
    },
  };
}
