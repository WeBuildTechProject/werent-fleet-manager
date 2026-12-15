/**
 * Gestisci prenotazione senza account (pacchetto P6, `paginaGestisci` della demo): numero di prenotazione ed email.
 * Il sito chiama `POST /prenotazioni/cerca` del gestionale, che risponde sempre allo stesso modo (non si capisce se la
 * prenotazione esiste) e manda per email il link alla pagina della prenotazione (/prenotazione/$code?t=…).
 * Turnstile con la chiave pubblica di `/config` (lo verifica il gestionale); campo trappola; pagina noindex.
 */
import { createFileRoute } from "@tanstack/react-router";

import { AiutoBox, TestaPagina } from "@/components/sito/blocchi";
import { CercaPrenotazione, CosaPuoiFare } from "@/components/sito/cerca-prenotazione";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_GESTISCI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import type { WConfig } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/gestisci")({
  // (P8) Dall'area cliente si arriva con il numero già scritto (mai l'email nell'indirizzo: finirebbe nei registri).
  validateSearch: (s: Record<string, unknown>) =>
    typeof s["numero"] === "string" && /^[A-Za-z0-9-]{4,40}$/.test(s["numero"]) ? { numero: s["numero"] } : {},
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_GESTISCI),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/gestisci",
      lingua: loaderData.lingua,
      titolo: t("gestisci"),
      descrizione: t("sito.gestisci_cerca.descrizione"),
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
  const pronti = Route.useSearch();
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina foto="gestisci-citta" titolo={t("gestisci")} sotto={t("sito.gestisci_cerca.sotto")} />
      <CercaPrenotazione config={config} numeroIniziale={pronti.numero} />
      <div className="contenitore">
        <CosaPuoiFare
          nascosto
          titolo={t("paginaApp.cosa_puoi_fare")}
          voci={[
            ["checkin", t("paginaGestisci.check_in_online"), t("paginaGestisci.carica_patente_e_documenti_prima")],
            ["cal", t("sito.gestisci_cerca.canc_t"), t("sito.gestisci_cerca.canc_p")],
            ["fattura", t("paginaGestisci.ricevuta_e_assistenza"), t("paginaGestisci.totale_pagamento_e_il_telefono")],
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
