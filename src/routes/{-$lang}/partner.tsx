/**
 * Diventa partner (pacchetto P4, vetrina). Il programma partner non è nel gestionale: niente provvigioni, sconti,
 * codici o bonifici scritti qui (la demo li descriveva). (P12) La richiesta va al gestionale (`POST /richieste`, «partner»).
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Carta, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_PARTNER } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { ModuloRichiesta } from "@/components/sito/modulo-richiesta";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "pt-studio";

export const Route = createFileRoute("/{-$lang}/partner")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_PARTNER),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/partner",
      lingua: loaderData.lingua,
      titolo: t("paginaPartner.vuoi_iniziare"),
      descrizione: t("sito.partner.sotto"),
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
      <TestaPagina foto={FOTO} titolo={t("paginaPartner.il_noleggio_per_gli_ospiti")} sotto={t("sito.partner.sotto")}>
        <a className="btn btn--primario btn--grande" href="#t-inizia">
          <Icona nome="posta" />
          {t("sito.partner.scrivici")}
        </a>
      </TestaPagina>
      <Sezione id="t-chi" titolo={t("paginaPartner.per_chi_e")}>
        <div className="griglia-3">
          <Carta icona="palazzo" titolo={t("sito.partner.hotel_t")} testo={t("sito.partner.hotel_p")} />
          <Carta icona="chiave" titolo={t("sito.partner.host_t")} testo={t("sito.partner.host_p")} />
          <Carta icona="aereo" titolo={t("sito.partner.agenzie_t")} testo={t("sito.partner.agenzie_p")} />
        </div>
      </Sezione>
      <Sezione id="t-clienti" titolo={t("paginaPartner.cosa_trovano_i_tuoi_clienti")} variante="grigia">
        <ul className="elenco-spunte">
          <li>
            <Icona nome="check" />
            <span>{t("sito.partner.c1")}</span>
          </li>
          <li>
            <Icona nome="check" />
            <span>{t("sito.partner.c2")}</span>
          </li>
          <li>
            <Icona nome="check" />
            <span>{t("sito.partner.c3")}</span>
          </li>
        </ul>
      </Sezione>
      <ModuloRichiesta tipo="partner" config={config} id="t-inizia" titolo={t("paginaPartner.vuoi_iniziare")} sotto={t("sito.partner.inizia")} />
      <AiutoBox />
    </main>
  );
}
