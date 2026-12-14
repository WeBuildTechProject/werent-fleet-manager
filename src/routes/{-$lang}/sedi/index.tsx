/**
 * Sedi (pacchetto P4): elenco dal gestionale (`GET /config`), una scheda per sede con indirizzo, recapiti e stagione.
 * Sostituisce /dove-siamo (che ora rimanda qui con un 301).
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { SedeCarta, SediNonDisponibili } from "@/components/sito/sedi";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_SEDI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "cs-aeroporto";

export const Route = createFileRoute("/{-$lang}/sedi/")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_SEDI),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/sedi",
      lingua: loaderData.lingua,
      titolo: t("sito.sedi.titolo"),
      descrizione: t("sito.sedi.descrizione"),
      altriLink: precaricaFotoLarga(FOTO),
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} />
    </LinguaProvider>
  );
}

function Contenuto({ config }: { config: WConfig | null }) {
  const { t } = useLingua();
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina foto={FOTO} titolo={t("sito.sedi.titolo")} sotto={t("sito.sedi.sotto")} />
      <Sezione id="t-elenco" titolo={t("sito.sedi.elenco_t")}>
        {config?.branches.length ? (
          <div className="sedi-elenco">
            {config.branches.map((s) => (
              <SedeCarta key={s.id} sede={s} titolo="h3" />
            ))}
          </div>
        ) : (
          <SediNonDisponibili />
        )}
      </Sezione>
      <AiutoBox />
    </main>
  );
}
