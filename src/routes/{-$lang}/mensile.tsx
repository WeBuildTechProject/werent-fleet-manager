/**
 * Noleggio mensile (pacchetto P4): vetrina con «richiedi un preventivo». Niente durate, pacchetti di km o prezzi scritti
 * qui (la demo diceva «da 1 a 12 mesi», «1.500–5.000 km»): i canoni si vedono solo se li manda il gestionale
 * (`features.monthlyPrices`, 1.0.264).
 * (P12) La richiesta di preventivo va al gestionale (`POST /richieste`, tipo «mensile», src/lib/sito/richieste.ts).
 */
import { createFileRoute } from "@tanstack/react-router";

import { Motto, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { CanoniMensili } from "@/components/sito/canoni-mensili";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_MENSILE } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { datiPagina } from "@/lib/sito/pagina";
import { ModuloRichiesta } from "@/components/sito/modulo-richiesta";
import { Recensioni } from "@/components/sito/recensioni";
import {
  CentroAiuto,
  DOMANDE_MENSILE,
  Domande,
  FlottaCategorie,
  OltreNoleggio,
  Perche,
  RAPIDI_MENSILE,
  ServiziFoto,
} from "@/components/sito/vetrina";
import { caricaRecensioni, type WRecensioni } from "@/lib/sito/recensioni";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "mensile-crossover";

export const Route = createFileRoute("/{-$lang}/mensile")({
  loader: async ({ params }) => {
    const [dati, recensioni] = await Promise.all([datiPagina(params.lang, CHIAVI_MENSILE), caricaRecensioni()]);
    return { ...dati, recensioni };
  },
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
  const { lingua, testi, config, recensioni } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} recensioni={recensioni} />
    </LinguaProvider>
  );
}

function Contenuto({ config, recensioni }: { config: WConfig | null; recensioni: WRecensioni | null }) {
  const { t } = useLingua();
  return (
    <main id="contenuto" tabIndex={-1} className="vetrina">
      <TestaPagina foto={FOTO} titolo={t("h1_mensile")} sotto={t("sito.mensile.sotto")}>
        <a className="btn btn--primario btn--grande" href="#t-richiesta">
          <Icona nome="posta" />
          {t("sito.comune.richiedi_preventivo")}
        </a>
        <a className="btn btn--bianco btn--grande" href={company.phoneHref}>
          <Icona nome="tel" />
          {t("paginaContatti.chiama")}
        </a>
      </TestaPagina>
      <Motto frase={t("mottoTesti.noleggio_mensile_di_qualita_a")} riga={t("sito.mensile.sotto")} />
      {config?.categories.length ? (
        <Sezione id="t-mezzi" titolo={t("mensileSezioniHTML.scegli_l_auto_o_il")} sotto={t("sito.mensile.mezzi_sotto")}>
          <FlottaCategorie categorie={config.categories} href="#t-richiesta" />
        </Sezione>
      ) : null}
      {config?.features?.monthlyPrices === true ? <CanoniMensili sedi={config.branches} /> : null}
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
      </Sezione>
      <ModuloRichiesta tipo="mensile" config={config} id="t-richiesta" titolo={t("sito.comune.richiedi_preventivo")} sotto={t("sito.richiesta.mensile_sotto")} />
      <Perche
        id="t-perche"
        foto="mensile-crossover"
        titolo={t("sito.mensile.perche_t")}
        voci={[
          [t("sito.mensile.v1_t"), t("sito.mensile.v1")],
          [t("sito.mensile.v2_t"), t("sito.mensile.v2")],
          [t("sito.mensile.v3_t"), t("sito.mensile.v3")],
        ]}
      >
        <a className="btn btn--bianco btn--grande" href="#t-richiesta">
          {t("sito.comune.richiedi_preventivo")}
        </a>
      </Perche>
      <OltreNoleggio terzo="business" />
      <Recensioni dati={recensioni} />
      <ServiziFoto />
      <CentroAiuto rapidi={RAPIDI_MENSILE} />
      <Domande config={config} domande={DOMANDE_MENSILE} />
    </main>
  );
}
