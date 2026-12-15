/**
 * Area cliente, «Segnalazioni» (scheda della demo, notte del 15/12/2026). In cima c'è sempre quello che serve subito: il
 * 112 e cosa non fare; in fondo i telefoni delle sedi. In mezzo, solo se il gestionale ha la funzione accesa
 * (`features.reports`, 1.0.264), il modulo con le foto e lo stato delle segnalazioni. Se è spenta o il gestionale è più
 * vecchio la pagina resta informativa: nessun modulo finto.
 * (revisione del 15/12/2026) 112 e telefoni stanno fuori dal controllo dell'accesso: servono anche con l'accesso scaduto o
 * con il gestionale spento.
 */
import { createFileRoute } from "@tanstack/react-router";

import { ConSessione, TestaArea } from "@/components/sito/area";
import { Icona } from "@/components/sito/icona";
import { Segnalazioni } from "@/components/sito/segnalazioni";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA, CHIAVI_SEGNALAZIONI_IN_PIU } from "@/i18n/gruppi";
import { branches } from "@/lib/company";
import { paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/area/segnalazioni")({
  ...paginaPrivata("/area/segnalazioni", "sito.area.scheda.segnalazioni", [...CHIAVI_AREA, ...CHIAVI_SEGNALAZIONI_IN_PIU], true),
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto attive={config?.features?.reports === true} />
    </LinguaProvider>
  );
}

function Contenuto({ attive }: { attive: boolean }) {
  const { t, percorso } = useLingua();
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaArea
        scheda="segnalazioni"
        titolo={t("sito.area.scheda.segnalazioni")}
        sotto={t(attive ? "sito.segnala.sotto" : "sito.area.segnalazioni_sotto")}
      />
      <div className="contenitore area-corpo">
        <section className="carta" aria-labelledby="t-urgenza">
          <h2 id="t-urgenza" className="area-h2">
            {t("segnalazioniHTML.prima_di_tutto")}
          </h2>
          <ul className="segnala-urgenza">
            <li>
              <a className="segnala-urgenza__112" href="tel:112">
                <bdi dir="ltr">112</bdi>
              </a>
              <span>{t("segnalazioniHTML.se_ci_sono_feriti_chiama")}</span>
            </li>
            <li>
              <Icona nome="chiave" />
              <span>{t("segnalazioniHTML.non_portare_il_mezzo_in")}</span>
            </li>
          </ul>
        </section>
        <ConSessione>{attive ? <Segnalazioni /> : null}</ConSessione>
        <section className="carta" aria-labelledby="t-chiama">
          <h2 id="t-chiama" className="area-h2">
            {t("sito.area.segnala_chiama_t")}
          </h2>
          <p>{t(attive ? "sito.segnala.chiama" : "sito.area.segnala_chiama")}</p>
          <ul className="segnala-sedi">
            {branches.map((b) => (
              <li key={b.id}>
                <a className="btn btn--contorno" href={b.phoneHref}>
                  <Icona nome="tel" />
                  {b.breve} <bdi dir="ltr">{b.phone}</bdi>
                </a>
              </li>
            ))}
          </ul>
          <p>
            <a href={percorso("/aiuto/danni")}>
              {t("segnalazioniHTML.danni_e_incidenti_le_regole")}
            </a>
          </p>
        </section>
      </div>
    </main>
  );
}
