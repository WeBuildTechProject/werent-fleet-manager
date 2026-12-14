/**
 * Categoria del centro aiuto (P7, `paginaAiutoCat` della demo): articoli della categoria con un estratto e riquadro
 * «Ti serve ancora aiuto?». Categoria sconosciuta: 404.
 */
import { createFileRoute, notFound } from "@tanstack/react-router";

import { IndietroAiuto, LatoAiuto, hrefArticolo, useTestiAiuto } from "@/components/sito/aiuto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AIUTO } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { articoliDi, categoria, chiaveCategoria, estratto, type IdCategoria } from "@/lib/sito/aiuto";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/aiuto/cat/$categoria")({
  loader: async ({ params }) => {
    const c = categoria(params.categoria);
    if (!c) throw notFound();
    const dati = await datiPagina(params.lang, CHIAVI_AIUTO);
    return { ...dati, cat: c.id };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    const nomeCat = t(chiaveCategoria(loaderData.cat));
    return headPagina({
      percorsoBase: `/aiuto/cat/${loaderData.cat}`,
      lingua: loaderData.lingua,
      titolo: t("aggiornaMeta.centro_aiuto_2", { nomeCat }),
      descrizione: t("aggiornaMeta.le_risposte_del_centro_aiuto", { nomeCat }),
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config, cat } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} cat={cat} />
    </LinguaProvider>
  );
}

function Contenuto({ config, cat }: { config: WConfig | null; cat: IdCategoria }) {
  const { t, percorso } = useLingua();
  const testi = useTestiAiuto(config);
  return (
    <main id="contenuto" tabIndex={-1} className="as-pagina">
      <div className="contenitore">
        <IndietroAiuto href={percorso("/aiuto")} testo={t("m_centro")} />
        <div className="as-griglia">
          <div className="as-articolo">
            <h1>{t(chiaveCategoria(cat))}</h1>
            <ul className="as-lista as-lista--grande">
              {articoliDi(cat).map((a) => (
                <li key={a.id}>
                  <a href={percorso(hrefArticolo(a.id))}>
                    <span>
                      <b>{testi.titolo(a.id)}</b>
                      <span>{estratto(testi.testo(a).join(" "), "")}</span>
                    </span>
                    <Icona nome="dx" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <LatoAiuto config={config} aziende={cat === "aziende"} />
        </div>
      </div>
    </main>
  );
}
