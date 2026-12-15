/**
 * Dati dei passi `/prenota/…`. Sul server: testi, catalogo e prezzi insieme (`prezzi.server.ts`). Nel browser, passando
 * da un passo all'altro: solo testi e catalogo, i prezzi li chiede la pagina mentre si vede già.
 */
import { createIsomorphicFn } from "@tanstack/react-start";

import type { Lingua } from "@/i18n/lingue";
import type { WConfig } from "@/lib/werent-booking.functions";

import { datiPagina, type DatiPagina } from "./pagina";
import type { PrezziPagina } from "./prezzi";
import { primaSchermata } from "./prezzi.server";

type Prima = { config: WConfig | null; prezzi: PrezziPagina | null };

const dalServer = createIsomorphicFn()
  .server((lingua: Lingua, passo: string, indirizzo: Record<string, unknown>): Promise<Prima> | null => primaSchermata(lingua, passo, indirizzo))
  .client((): Promise<Prima> | null => null);

export async function datiPrenota(
  lang: string | undefined,
  lingua: Lingua,
  passo: string,
  indirizzo: Record<string, unknown>,
  chiavi: readonly string[],
): Promise<DatiPagina & { prezzi: PrezziPagina | null }> {
  const prima = dalServer(lingua, passo, indirizzo);
  const [dati, server] = await Promise.all([datiPagina(lang, chiavi, !prima), prima]);
  return { ...dati, ...(server ?? { prezzi: null }) };
}
