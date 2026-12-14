/**
 * Noleggio mensile (pacchetto P4): vetrina con «richiedi un preventivo». Il gestionale non ha ancora il mensile
 * online: niente durate, pacchetti di km o prezzi scritti qui (la demo diceva «da 1 a 12 mesi», «1.500–5.000 km»).
 * La richiesta parte per email (mailto) a booking@ finché il gestionale non avrà una richiesta di preventivo.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_MENSILE } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { datiPagina } from "@/lib/sito/pagina";
import { mailtoRichiesta } from "@/lib/sito/richieste";

const FOTO = "mensile-crossover";

export const Route = createFileRoute("/{-$lang}/mensile")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_MENSILE, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/mensile",
      lingua: loaderData.lingua,
      titolo: t("h1_mensile"),
      descrizione: t("sito.mensile.sotto"),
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
  const mail = mailtoRichiesta(t("sito.mensile.oggetto"), t("sito.mensile.corpo"));
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina foto={FOTO} titolo={t("h1_mensile")} sotto={t("sito.mensile.sotto")}>
        <a className="btn btn--primario btn--grande" href={mail}>
          <Icona nome="posta" />
          {t("sito.comune.richiedi_preventivo")}
        </a>
        <a className="btn btn--bianco btn--grande" href={company.phoneHref}>
          <Icona nome="tel" />
          {t("paginaContatti.chiama")}
        </a>
      </TestaPagina>
      <Sezione id="t-come" titolo={t("sito.mensile.come_t")}>
        <ol className="passi-numerati">
          <li>
            <h3>{t("sito.mensile.p1_t")}</h3>
            <p>{t("sito.mensile.p1")}</p>
          </li>
          <li>
            <h3>{t("sito.mensile.p2_t")}</h3>
            <p>{t("sito.mensile.p2")}</p>
          </li>
          <li>
            <h3>{t("sito.mensile.p3_t")}</h3>
            <p>{t("sito.mensile.p3")}</p>
          </li>
        </ol>
        <p className="nota-piccola" style={{ marginTop: 16 }}>
          {t("sito.comune.mailto_nota")}
        </p>
      </Sezione>
      <AiutoBox />
    </main>
  );
}
