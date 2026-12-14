/**
 * Collegamenti tra le versioni in lingua di una pagina: canonical, hreflang per le 9 lingue e x-default (italiano).
 * Si usano nell'head() delle pagine nuove; la sitemap usa la stessa tabella (src/lib/sitemap.ts).
 */
import { absoluteUrl } from "@/lib/seo";

import { LINGUE, percorsoInLingua, type Lingua } from "./lingue";

export function linkLingue(percorsoBase: string, lingua: Lingua) {
  return [
    { rel: "canonical", href: absoluteUrl(percorsoInLingua(percorsoBase, lingua)) },
    ...LINGUE.map((l) => ({
      rel: "alternate",
      hrefLang: l.tag,
      href: absoluteUrl(percorsoInLingua(percorsoBase, l.codice)),
    })),
    {
      rel: "alternate",
      hrefLang: "x-default",
      href: absoluteUrl(percorsoInLingua(percorsoBase, "it")),
    },
  ];
}

/**
 * (P4) Testa di una pagina nuova: titolo, descrizione, Open Graph, canonical e hreflang; `privata` = noindex (pagine
 * del percorso di prenotazione e della prenotazione: non vanno nei motori di ricerca).
 */
export function headPagina(opz: {
  percorsoBase: string;
  lingua: Lingua;
  titolo: string;
  descrizione: string;
  privata?: boolean;
  altriLink?: Record<string, unknown>[];
}) {
  const titolo = opz.titolo.includes("WeRent") ? opz.titolo : `${opz.titolo} | WeRent`;
  const links = linkLingue(opz.percorsoBase, opz.lingua);
  return {
    meta: [
      { title: titolo },
      { name: "description", content: opz.descrizione },
      { property: "og:title", content: titolo },
      { property: "og:description", content: opz.descrizione },
      { property: "og:url", content: links[0]!.href },
      ...(opz.privata ? [{ name: "robots", content: "noindex, nofollow" }] : []),
    ],
    links: [...(opz.privata ? [] : links), ...(opz.altriLink ?? [])],
  };
}
