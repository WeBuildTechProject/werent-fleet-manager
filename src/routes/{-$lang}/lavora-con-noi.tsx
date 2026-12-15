/**
 * Lavora con noi (pacchetto P4, dalla pagina della demo): il lavoro in sede e la candidatura. Nessuna posizione
 * inventata: la demo aveva un annuncio d'esempio (Linate) che non è un dato aziendale; finché non ci sono annunci veri
 * c'è la candidatura spontanea per email (indirizzo della società; l'indirizzo dedicato alle candidature è «da completare», 15/12/2026).
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_LAVORA } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { ModuloRichiesta } from "@/components/sito/modulo-richiesta";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "lv-banco";

export const Route = createFileRoute("/{-$lang}/lavora-con-noi")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_LAVORA),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/lavora-con-noi",
      lingua: loaderData.lingua,
      titolo: t("sito.lavora.titolo"),
      descrizione: t("paginaLavora.lavora_in_werent_banco_flotta"),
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
      <TestaPagina foto={FOTO} titolo={t("sito.lavora.titolo")} sotto={t("paginaLavora.lavora_in_werent_banco_flotta")}>
        <a className="btn btn--primario btn--grande" href="#t-candidatura">
          {t("paginaLavora.candidati")}
        </a>
      </TestaPagina>
      <Sezione id="t-sede" titolo={t("paginaLavora.il_lavoro_in_sede")}>
        <div className="griglia-3">
          <Carta icona="chiave" titolo={t("paginaLavora.al_banco")} testo={t("paginaLavora.contratti_consegne_e_rientri_dei")} />
          <Carta icona="auto" titolo={t("paginaLavora.in_piazzale")} testo={t("paginaLavora.ogni_mezzo_controllato_e_preparato")} />
          <Carta icona="foto" titolo={t("paginaLavora.sui_social")} testo={t("paginaLavora.foto_video_e_storie_dalla")} />
        </div>
      </Sezione>
      <Sezione id="t-posizioni" titolo={t("paginaLavora.posizioni_aperte")} variante="grigia">
        <p className="avviso-riga">
          <Icona nome="info" />
          <span>{t("sito.lavora.nessuna_posizione")}</span>
        </p>
      </Sezione>
      <Sezione id="t-candidatura" titolo={t("paginaLavora.come_ci_si_candida")}>
        <ol className="passi-numerati">
          <li>
            <h3>{t("sito.richiesta.lavoro_passo")}</h3>
            <p>{t("sito.richiesta.lavoro_cosa")}</p>
          </li>
          <li>
            <h3>{t("paginaLavora.leggiamo_ogni_candidatura")}</h3>
            <p>{t("paginaLavora.ti_rispondiamo_via_email_se")}</p>
          </li>
          <li>
            <h3>{t("paginaLavora.colloquio")}</h3>
            <p>{t("sito.lavora.colloquio")}</p>
          </li>
        </ol>
      </Sezione>
      <ModuloRichiesta tipo="lavoro" config={config} id="t-modulo" titolo={t("paginaLavora.candidatura_spontanea")} sotto={t("paginaLavora.usiamo_i_dati_che_ci")} />
      <AiutoBox />
    </main>
  );
}
