/**
 * Dati delle pagine legali (P7): testi della pagina, catalogo del gestionale (numeri della sintesi) e, nella pagina
 * italiana, il testo integrale in vigore dal gestionale (`GET /testi-legali/:tipo`). Se il gestionale non risponde il
 * testo è null e la pagina usa quello di riserva (src/components/sito/legale.tsx).
 */
import { CHIAVI_LEGALI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { werentTestoLegale, type TipoLegale, type WTestoLegale } from "@/lib/werent-booking.functions";

import { datiPagina, type DatiPagina } from "./pagina";

export type DatiLegali = DatiPagina & { tipo: TipoLegale; testo: WTestoLegale | null };

export async function caricaLegale(lang: string | undefined, tipo: TipoLegale): Promise<DatiLegali> {
  const [dati, testo] = await Promise.all([
    datiPagina(lang, CHIAVI_LEGALI),
    // L'accessibilità non è nel gestionale: testo del sito in tutte le lingue.
    (tipo !== "accessibilita" && (lang === undefined || lang === "it")
      ? werentTestoLegale({ data: { tipo } }).then((r) => (r.ok ? r.data : null))
      : Promise.resolve(null)
    ).catch(() => null),
  ]);
  return { ...dati, tipo, testo };
}

/** Testa della pagina: privacy e cookie restano fuori dai motori di ricerca, come le pagine di prima. */
export function headLegale(d: DatiLegali | undefined, percorsoBase: string) {
  if (!d) return {};
  const { t } = creaTraduttore(d.lingua, d.testi);
  return headPagina({
    percorsoBase,
    lingua: d.lingua,
    titolo: t(`sito.legale.${d.tipo}.titolo`),
    descrizione: t(`sito.legale.${d.tipo}.descrizione`),
    privata: d.tipo === "privacy" || d.tipo === "cookie",
  });
}
