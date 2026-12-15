/**
 * Chi siamo (pacchetto P4, dalla pagina della demo): il marchio, il modo di noleggiare, la flotta, le persone, la
 * società. Tolti i numeri e i programmi che il gestionale non ha («auto al massimo 2 anni», livelli Silver/Gold/Black,
 * «15% già nel prezzo», cauzione «entro 30 giorni»). Dati della società da src/lib/company.ts.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { FotoRiquadro, precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { FlottaCategorie, Invito, Passi, SchedeFoto } from "@/components/sito/vetrina";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_CHI_SIAMO } from "@/i18n/gruppi";
import { LINGUE } from "@/i18n/lingue";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "cs-tunnel";

export const Route = createFileRoute("/{-$lang}/chi-siamo")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_CHI_SIAMO),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/chi-siamo",
      lingua: loaderData.lingua,
      titolo: t("paginaChiSiamo.chi_siamo"),
      descrizione: t("paginaChiSiamo.noleggiamo_auto_e_furgoni_a"),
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
  const { t, percorso } = useLingua();
  // Solo numeri che il sito può contare da sé: sedi e categorie del gestionale, lingue delle pagine.
  const fatti: [number, string][] = [
    ...(config?.branches.length ? [[config.branches.length, t("sito.chi_siamo.f_sedi")] as [number, string]] : []),
    ...(config?.categories.length ? [[config.categories.length, t("sito.chi_siamo.f_categorie")] as [number, string]] : []),
    [LINGUE.length, t("sito.chi_siamo.f_lingue")],
  ];
  return (
    <main id="contenuto" tabIndex={-1} className="vetrina">
      <TestaPagina foto={FOTO} titolo={t("paginaChiSiamo.chi_siamo")} sotto={t("paginaChiSiamo.auto_e_furgoni_di_qualita")} />
      <Sezione id="t-marchio" titolo={t("paginaChiSiamo.il_marchio_di_noleggio_di")}>
        <div className="riga-media">
          <div className="testo-lungo">
            <p>{t("paginaChiSiamo.noleggiamo_auto_e_furgoni_a")}</p>
            <p>{t("sito.chi_siamo.regole")}</p>
          </div>
          <div className="foto-riquadro">
            <FotoRiquadro nome="cs-garage" />
          </div>
        </div>
      </Sezione>
      <section className="sezione sezione--stretta sezione--scura" aria-label={t("paginaChiSiamo.chi_siamo")}>
        <dl className="contenitore fatti-numeri">
          {fatti.map(([n, testo]) => (
            <div key={testo}>
              <dt>{testo}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Sezione id="t-modo" titolo={t("paginaChiSiamo.il_nostro_modo_di_noleggiare")} variante="grigia">
        <Passi
          voci={[
            [t("paginaChiSiamo.scegli"), t("paginaChiSiamo.auto_o_furgone_scegli_il")],
            [t("paginaChiSiamo.ti_prepari"), t("paginaChiSiamo.check_in_online_prima_di")],
            [t("paginaChiSiamo.atterri"), t("paginaChiSiamo.ritiro_e_riconsegna_in_aeroporto")],
            [t("paginaChiSiamo.viaggi"), t("paginaChiSiamo.assistenza_dalla_sede_al_telefono")],
            [t("paginaChiSiamo.riconsegni"), t("sito.chi_siamo.riconsegni")],
          ]}
        />
      </Sezione>
      <Sezione id="t-flotta" titolo={t("paginaChiSiamo.la_flotta")} sotto={t("sito.chi_siamo.flotta")}>
        {config?.categories.length ? <FlottaCategorie categorie={config.categories} /> : null}
      </Sezione>
      <Sezione id="t-persone" titolo={t("paginaChiSiamo.le_persone")} variante="scura">
        <div className="riga-media">
          <div className="testo-lungo">
            <p>{t("paginaChiSiamo.per_tutto_il_noleggio_parli")}</p>
            <p>{t("paginaChiSiamo.privati_aziende_e_partner_ognuno")}</p>
            <a className="btn btn--bianco" href={percorso("/contatti")}>
              {t("m_contatti")}
            </a>
          </div>
          <div className="foto-riquadro">
            <FotoRiquadro nome="lv-banco" />
          </div>
        </div>
      </Sezione>
      <Sezione id="t-percorsi" titolo={t("sito.chi_siamo.percorsi_t")}>
        <SchedeFoto
          voci={[
            {
              foto: "checkin-cliente",
              titolo: t("paginaChiSiamo.privati"),
              testo: t("sito.chi_siamo.privati_p"),
              href: percorso("/"),
              vai: t("paginaChiSiamo.prenota_un_auto"),
            },
            {
              foto: "az-trasferte",
              titolo: t("paginaChiSiamo.aziende"),
              testo: t("sito.chi_siamo.aziende_p"),
              href: percorso("/aziende"),
              vai: "WeRent Business",
            },
            {
              foto: "pt-hotel",
              titolo: t("paginaChiSiamo.hotel_e_agenzie"),
              testo: t("sito.chi_siamo.partner"),
              href: percorso("/partner"),
              vai: t("m_partner"),
            },
          ]}
        />
      </Sezione>
      <Sezione id="t-societa" titolo={t("paginaChiSiamo.la_societa")} variante="grigia">
        <dl className="orari">
          <dt>{t("paginaChiSiamo.ragione_sociale")}</dt>
          <dd>{company.name}</dd>
          <dt>{t("paginaChiSiamo.sede_legale")}</dt>
          <dd>{company.legalAddress}</dd>
          <dt>{t("paginaChiSiamo.partita_iva")}</dt>
          <dd>
            <bdi dir="ltr">IT{company.vat}</bdi>
          </dd>
        </dl>
      </Sezione>
      <Invito id="t-prenota" titolo={t("paginaChiSiamo.prenota_il_prossimo_viaggio")} testo={t("mottoHTML.il_prezzo_totale_prima_di")}>
        <a className="btn btn--bianco btn--grande" href={percorso("/")}>
          <Icona nome="auto-l" />
          {t("paginaChiSiamo.prenota_un_auto")}
        </a>
        <a className="btn btn--contorno-chiaro btn--grande" href={percorso("/furgoni")}>
          <Icona nome="furgone-l" />
          {t("paginaChiSiamo.prenota_un_furgone")}
        </a>
      </Invito>
      <AiutoBox />
    </main>
  );
}
