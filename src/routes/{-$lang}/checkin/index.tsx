/**
 * Ingresso del check-in online (demo: «paginaCheckin» senza numero; notte del 15/12/2026). Il gestionale non apre il
 * check-in con numero e cognome, quindi qui si chiede il link per email come in Gestisci prenotazione; dalla pagina
 * della prenotazione si passa al check-in. Chi ha un account lo trova già nella sua area.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, TestaPagina } from "@/components/sito/blocchi";
import { CercaPrenotazione, CosaPuoiFare } from "@/components/sito/cerca-prenotazione";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_GESTISCI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "checkin-telefono";

export const Route = createFileRoute("/{-$lang}/checkin/")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_GESTISCI),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/checkin",
      lingua: loaderData.lingua,
      titolo: t("paginaGestisci.check_in_online"),
      descrizione: t("sito.gestisci_cerca.checkin_descrizione"),
      altriLink: precaricaFotoLarga(FOTO),
      // Come Gestisci prenotazione: è una ricerca di dati personali, il Worker la tiene fuori dai motori di ricerca.
      privata: true,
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
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina foto={FOTO} titolo={t("paginaGestisci.check_in_online")} sotto={t("sito.gestisci_cerca.checkin_sotto")} />
      <CercaPrenotazione config={config} />
      <div className="contenitore">
        <CosaPuoiFare
          titolo={t("sito.gestisci_cerca.serve_t")}
          voci={[
            ["utente", t("altriProdottiHTML.dati_del_conducente"), t("paginaCheckin.nome_data_di_nascita_e")],
            ["patente", t("altriProdottiHTML.patente"), t("sito.gestisci_cerca.foto_patente")],
            ["doc", t("serve_2_t"), t("sito.gestisci_cerca.foto_doc")],
          ]}
        />
        <p className="gs-account">
          <strong>{t("sito.gestisci_cerca.account_t")}</strong> {t("paginaGestisci.con_l_account_vedi_tutte")}{" "}
          <a href={percorso("/accedi")}>{t("paginaGestisci.accedi")}</a>
        </p>
      </div>
      <AiutoBox />
    </main>
  );
}
