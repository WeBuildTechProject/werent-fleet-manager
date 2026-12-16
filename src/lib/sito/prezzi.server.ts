/**
 * Lato server dei prezzi nella pagina (`prezzi.ts`): catalogo e prezzi della ricerca scritta nell'indirizzo, con gli
 * stessi controlli e gli stessi limiti per visitatore delle richieste del browser.
 *
 * Un solo tempo massimo per tutto: con il gestionale lento o spento la pagina esce lo stesso, senza prezzi, e li chiede il
 * browser come prima. Nessun errore del gestionale ferma la pagina.
 */
import { hashKey } from "@tanstack/react-query";

import type { Lingua } from "@/i18n/lingue";
import { cercaDalGestionale, configDalGestionale, preventivoDalGestionale, type WConfig } from "@/lib/werent-booking.functions";

import { romeToIso } from "./fuso";
import { controllaRicerca, extraDaTesto, leggiRicerca, viaggioDa } from "./prenotazione";
import { chiavePreventivo, chiaveRicerca, protezioneScelta, soloConLaSede, type PrezziPagina } from "./prezzi";

/** Quanto può aspettare in tutto la pagina (catalogo + prezzi) prima di uscire senza. */
export const ATTESA_MASSIMA_MS = 2_500;
/** Sotto questo tempo rimasto non vale la pena di cominciare: la richiesta si interromperebbe quasi sempre. */
const ATTESA_MINIMA_MS = 300;

export async function primaSchermata(
  lingua: Lingua,
  passo: string,
  indirizzo: Record<string, unknown>,
  attesaMassima = ATTESA_MASSIMA_MS,
): Promise<{ config: WConfig | null; prezzi: PrezziPagina | null }> {
  const inizio = Date.now();
  const config = await configDalGestionale(lingua, inizio, attesaMassima).catch(() => null);
  if (!config) return { config: null, prezzi: null };
  const resta = attesaMassima - (Date.now() - inizio);
  if (resta < ATTESA_MINIMA_MS) return { config, prezzi: null };
  return { config, prezzi: await prezziDi(config, lingua, passo, indirizzo, resta).catch(() => null) };
}

async function prezziDi(
  config: WConfig,
  lingua: Lingua,
  passo: string,
  indirizzo: Record<string, unknown>,
  attesa: number,
): Promise<PrezziPagina | null> {
  const r = leggiRicerca(indirizzo);
  const viaggio = viaggioDa(r, config);
  // Ricerca incompleta o che il gestionale rifiuterebbe: la pagina mostra il riquadro di ricerca, niente da chiedere.
  if (!viaggio || soloConLaSede(config) || controllaRicerca(r, config, Date.now(), romeToIso)) return null;
  const { trip } = viaggio;
  if (passo === "auto") {
    const { results } = await cercaDalGestionale({ ...trip, lang: lingua }, attesa);
    return { chiave: hashKey(chiaveRicerca(trip, lingua)), auto: results };
  }
  const categoria = config.categories.find((c) => c.id === r.cat);
  if (!categoria) return null;
  const protezione = protezioneScelta(config, r);
  const extra = extraDaTesto(r.extra);
  const preventivo = await preventivoDalGestionale(
    { ...trip, lang: lingua, categoryId: categoria.id, insurancePackageId: protezione?.id ?? null, extras: extra, couponCode: r.codice },
    attesa,
  );
  const chiave = chiavePreventivo({ trip, categoria: categoria.id, protezione: protezione?.id, extra, nascita: null, codice: r.codice, lingua });
  return { chiave: hashKey(chiave), preventivo };
}
