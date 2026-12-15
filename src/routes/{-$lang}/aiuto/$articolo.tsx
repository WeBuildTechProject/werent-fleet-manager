/**
 * Articolo del centro aiuto (P7, `paginaArticolo` della demo): paragrafi con i valori di `/config` (mai numeri scritti
 * nel testo), pulsante verso la pagina giusta, domande collegate della stessa categoria e riquadro «Ti serve ancora
 * aiuto?». Articolo sconosciuto: 404.
 */
import { createFileRoute, notFound } from "@tanstack/react-router";

import { IndietroAiuto, LatoAiuto, hrefArticolo, hrefCategoria, useTestiAiuto } from "@/components/sito/aiuto";
import { FotoRiquadro } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AIUTO } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { infoLingua } from "@/i18n/lingue";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { articoliDi, articolo, chiaveCategoria, chiaveTitolo, paragrafi, valoriAiuto, type Articolo } from "@/lib/sito/aiuto";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/aiuto/$articolo")({
  loader: async ({ params }) => {
    const a = articolo(params.articolo);
    if (!a) throw notFound();
    const dati = await datiPagina(params.lang, CHIAVI_AIUTO);
    return { ...dati, id: a.id };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    const a = articolo(loaderData.id)!;
    const valori = valoriAiuto(loaderData.config, infoLingua(loaderData.lingua).locale, company.email);
    const titoloArt = t(chiaveTitolo(a.id));
    return headPagina({
      percorsoBase: `/aiuto/${a.id}`,
      lingua: loaderData.lingua,
      titolo: t("aggiornaMeta.centro_aiuto", { titoloArt }),
      descrizione: paragrafi(a, valori, t).join(" ").slice(0, 160),
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config, id } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} a={articolo(id)!} />
    </LinguaProvider>
  );
}

/** Le tre guide della demo con la foto. */
const FOTO_ARTICOLO = new Set(["cancellazione", "cauzione", "danni"]);

function Contenuto({ config, a }: { config: WConfig | null; a: Articolo }) {
  const { t, percorso } = useLingua();
  const testi = useTestiAiuto(config);
  const collegati = articoliDi(a.cat)
    .filter((x) => x.id !== a.id)
    .slice(0, 4);
  return (
    <main id="contenuto" tabIndex={-1} className="as-pagina">
      <div className="contenitore">
        <IndietroAiuto href={percorso(hrefCategoria(a.cat))} testo={t(chiaveCategoria(a.cat))} />
        <div className="as-griglia">
          <article className="as-articolo">
            <h1>{testi.titolo(a.id)}</h1>
            {FOTO_ARTICOLO.has(a.id) ? (
              <div className="foto-riquadro as-foto" aria-hidden="true">
                <FotoRiquadro nome={`guida-${a.id}`} pigra={false} />
              </div>
            ) : null}
            <div className="as-testo">
              {testi.testo(a).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            {a.azione ? (
              <p className="as-azione">
                <a className="btn btn--primario" href={percorso(a.azione.href)}>
                  {t(a.azione.chiave)}
                  <Icona nome="freccia" />
                </a>
              </p>
            ) : null}
            {collegati.length ? (
              <>
                <h2 className="as-sotto">{t("paginaArticolo.domande_collegate")}</h2>
                <ul className="as-lista">
                  {collegati.map((x) => (
                    <li key={x.id}>
                      <a href={percorso(hrefArticolo(x.id))}>
                        <span>{testi.titolo(x.id)}</span>
                        <Icona nome="dx" />
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </article>
          <LatoAiuto config={config} aziende={a.cat === "aziende"} />
        </div>
      </div>
    </main>
  );
}
