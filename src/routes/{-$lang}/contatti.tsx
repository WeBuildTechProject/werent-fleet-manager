/**
 * Contatti (pacchetto P4): telefono e WhatsApp per gruppo di sedi (Cagliari e Olbia, Milano Linate: dal gestionale dove
 * ci sono, altrimenti i numeri confermati dal responsabile il 15/12/2026 in src/lib/company.ts), email della società e
 * schede delle sedi dal gestionale (`GET /config`). Sostituisce la pagina /contatti di prima (solo italiano).
 */
import { createFileRoute } from "@tanstack/react-router";

import { Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { ModuloRichiesta } from "@/components/sito/modulo-richiesta";
import { Icona } from "@/components/sito/icona";
import { SedeCarta, SediNonDisponibili, gruppiRecapiti } from "@/components/sito/sedi";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_CONTATTI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { datiPagina } from "@/lib/sito/pagina";
import { hrefTelefono } from "@/lib/sito/prenotazione";
import type { WConfig } from "@/lib/werent-booking.functions";

const FOTO = "contatti-banco";

export const Route = createFileRoute("/{-$lang}/contatti")({
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_CONTATTI),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/contatti",
      lingua: loaderData.lingua,
      titolo: t("sito.contatti.titolo"),
      descrizione: t("sito.contatti.descrizione"),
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

/** Le quattro risposte della demo. */
const RAPIDE = [
  ["/aiuto/cancellazione", "m_canc", "cal"],
  ["/aiuto/cauzione", "m_cauzione", "carta"],
  ["/checkin", "m_checkin", "checkin"],
  ["/aiuto/danni", "m_danni", "scudo"],
] as const;

function Contenuto({ config }: { config: WConfig | null }) {
  const { t, info, percorso } = useLingua();
  const elenco = new Intl.ListFormat(info.locale, { type: "conjunction" });
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina foto={FOTO} titolo={t("sito.contatti.titolo")} sotto={t("paginaContatti.al_telefono_e_su_whatsapp")} />
      <Sezione id="t-scrivici" titolo={t("sito.contatti.come_t")}>
        <div className="griglia-3">
          {gruppiRecapiti(config?.branches).map((g) => (
            <div key={g.codici.join("-")} className="contatto-grande contatto-grande--sede">
              <small>{elenco.format(g.nomi)}</small>
              <a href={hrefTelefono(g.telefono)}>
                <strong>
                  <bdi dir="ltr">{g.telefono}</bdi>
                </strong>
                <span className="nota-piccola">{t("sito.contatti.telefono")}</span>
              </a>
              {g.whatsapp ? (
                <a href={`https://wa.me/${g.whatsapp}`} target="_blank" rel="noreferrer">
                  <Icona nome="wa" /> WhatsApp
                </a>
              ) : null}
            </div>
          ))}
          <a className="contatto-grande" href={`mailto:${company.email}`}>
            <small>{t("paginaContatti.assistenza_clienti")}</small>
            <strong style={{ fontSize: "clamp(18px, 2.2vw, 24px)", overflowWrap: "anywhere" }}>{company.email}</strong>
          </a>
        </div>
        <p className="nota-piccola" style={{ marginTop: 12 }}>
          {t("paginaContatti.danni_pratiche_fatture_e_privacy")}
        </p>
      </Sezione>
      <ModuloRichiesta tipo="contatti" config={config} id="t-modulo" titolo={t("sito.richiesta.contatti_t")} sotto={t("sito.richiesta.contatti_sotto")} />
      <Sezione id="t-sedi" titolo={t("paginaContatti.sedi_di_ritiro")} variante="grigia">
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
      <Sezione id="t-rapide" titolo={t("paginaContatti.risposte_rapide")}>
        <ul className="rapide">
          {RAPIDE.map(([href, chiave, icona]) => (
            <li key={href}>
              <a href={percorso(href)}>
                <Icona nome={icona} />
                <b>{t(chiave)}</b>
                <Icona nome="dx" />
              </a>
            </li>
          ))}
        </ul>
        <p>
          <a className="sezione__link" href={percorso("/aiuto")}>
            {t("paginaContatti.vai_al_centro_aiuto")}
          </a>
        </p>
      </Sezione>
      <Sezione id="t-societa" titolo={t("sito.contatti.societa_t")}>
        <dl className="orari">
          <dt>{t("sito.contatti.ragione_sociale")}</dt>
          <dd>{company.name}</dd>
          <dt>{t("sito.contatti.sede_legale")}</dt>
          <dd>{company.legalAddress}</dd>
          <dt>{t("sito.contatti.partita_iva")}</dt>
          <dd>
            <bdi dir="ltr">IT{company.vat}</bdi>
          </dd>
        </dl>
      </Sezione>
    </main>
  );
}
