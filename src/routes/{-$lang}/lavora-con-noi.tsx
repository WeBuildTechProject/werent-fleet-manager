/**
 * Lavora con noi (pacchetto P4, dalla pagina della demo): il lavoro in sede e la candidatura. Nessuna posizione
 * inventata: la demo aveva un annuncio d'esempio (Linate) che non è un dato aziendale; finché non ci sono annunci veri
 * c'è la candidatura spontanea per email (indirizzo della società; un indirizzo dedicato ai CV è «da verificare»).
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_LAVORA } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { datiPagina } from "@/lib/sito/pagina";
import { mailtoRichiesta } from "@/lib/sito/richieste";

const FOTO = "lv-banco";

export const Route = createFileRoute("/{-$lang}/lavora-con-noi")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_LAVORA, false),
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
  const { lingua, testi } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto />
    </LinguaProvider>
  );
}

function Contenuto() {
  const { t } = useLingua();
  const mail = mailtoRichiesta(t("paginaLavora.candidatura_spontanea"), t("sito.lavora.corpo"));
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
            <h3>
              {t("paginaLavora.scrivi_a")} <a href={mail}>{company.email}</a>
            </h3>
            <p>{t("sito.lavora.cosa_mandare")}</p>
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
        <div className="testa-pagina__azioni" style={{ marginTop: 20 }}>
          <a className="btn btn--primario" href={mail}>
            <Icona nome="posta" />
            {t("paginaLavora.candidatura_spontanea")}
          </a>
        </div>
        <p className="nota-piccola" style={{ marginTop: 12 }}>
          {t("paginaLavora.usiamo_i_dati_che_ci")} {t("sito.comune.mailto_nota")}
        </p>
      </Sezione>
      <AiutoBox />
    </main>
  );
}
