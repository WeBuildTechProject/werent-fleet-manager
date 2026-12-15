/**
 * Diventa partner (pacchetto P4, vetrina). Il programma partner non è nel gestionale: niente provvigioni, sconti,
 * codici o bonifici scritti qui (la demo li descriveva). (P12) La richiesta va al gestionale (`POST /richieste`, «partner»).
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { Passi, Punti, SchedeFoto, Vantaggi } from "@/components/sito/vetrina";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_PARTNER } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { ModuloRichiesta } from "@/components/sito/modulo-richiesta";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "partner-villa";

/** Le sei categorie della demo, con la loro foto. */
const TIPI = [
  ["hotel", "pt-hotel"],
  ["host", "pt-host"],
  ["agenzia", "pt-agenzia"],
  ["officina", "pt-officina"],
  ["studio", "pt-studio"],
  ["altro", "pt-eventi"],
] as const;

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
      <TestaPagina
        foto={FOTO}
        titolo={t("paginaPartner.il_noleggio_per_gli_ospiti")}
        sotto={t("sito.partner.sotto")}
        sopra={<span className="bollo">WeRent Partner</span>}
        sottoAzioni={<Punti voci={[t("paginaPartner.condizioni_in_un_contratto_scritto"), t("sito.aziende.sedi_t")]} />}
      >
        <a className="btn btn--primario btn--grande" href="#t-inizia">
          {t("paginaPartner.candidati_come_partner")}
        </a>
      </TestaPagina>
      <Sezione id="t-chi" titolo={t("paginaPartner.per_chi_e")}>
        <SchedeFoto
          voci={TIPI.map(([tipo, foto]) => ({ foto, titolo: t(`pt_tipi.${tipo}.2`), testo: t(`pt_tipi.${tipo}.4`) }))}
        />
      </Sezione>
      <Sezione id="t-come" titolo={t("paginaPartner.come_funziona")} variante="grigia">
        <Passi
          voci={[
            [t("paginaPartner.ti_candidi_online"), t("paginaPartner.la_tua_attivita_cosa_fai")],
            [t("sito.partner.passo2_t"), t("sito.partner.passo2")],
            [t("sito.partner.passo3_t"), t("sito.partner.passo3")],
          ]}
        />
      </Sezione>
      <Sezione id="t-clienti" titolo={t("paginaPartner.cosa_trovano_i_tuoi_clienti")} variante="scura">
        <Vantaggi
          voci={[
            ["euro", t("sito.partner.prezzo_t"), t("sito.partner.c1")],
            ["aereo", t("sito.partner.aeroporto_t"), t("sito.partner.c2")],
            ["globo", t("sito.partner.lingua_t"), t("sito.partner.c3")],
          ]}
        />
      </Sezione>
      <ModuloRichiesta tipo="partner" config={config} id="t-inizia" titolo={t("paginaPartner.vuoi_iniziare")} sotto={t("sito.partner.inizia")} />
      <AiutoBox />
    </main>
  );
}
