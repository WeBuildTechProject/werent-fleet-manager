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
