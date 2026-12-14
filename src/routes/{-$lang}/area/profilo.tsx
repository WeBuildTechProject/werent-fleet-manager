/**
 * Area cliente, «I miei dati» (pacchetto P8, scheda «dati» della demo). Il gestionale oggi dà solo nome, email e
 * livello WeRent First (`/member/me`): si mostrano così come sono. Dati del conducente, cambio email, password,
 * passkey e consensi sono «in arrivo» (contratti in docs/differenze-demo-gestionale.md, P8). Nessun dato inventato.
 */
import { createFileRoute } from "@tanstack/react-router";

import { ConSessione, InArrivo, TestaArea, useMe } from "@/components/sito/area";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/area/profilo")({
  ...paginaPrivata("/area/profilo", "sito.area.scheda.profilo", CHIAVI_AREA),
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
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaArea scheda="profilo" titolo={t("sito.area.scheda.profilo")} sotto={t("sito.area.profilo_sotto")} />
      <div className="contenitore area-corpo">
        <ConSessione>
          <Profilo />
        </ConSessione>
      </div>
    </main>
  );
}

function Profilo() {
  const { t } = useLingua();
  const me = useMe();
  const d = me.data?.ok ? me.data.data : null;
  return (
    <div className="area-griglia">
      <section className="carta" aria-labelledby="t-dati">
        <h2 id="t-dati" className="area-h2">{t("sito.area.dati_t")}</h2>
        <dl className="orari">
          <dt>{t("sito.area.nome")}</dt>
          <dd>{d?.name || "—"}</dd>
          <dt>{t("sito.prenota.email")}</dt>
          <dd>
            <bdi dir="ltr">{d?.email ?? "—"}</bdi>
          </dd>
          <dt>WeRent First</dt>
          <dd>{d?.label || t("sito.area.first_nessuno")}</dd>
        </dl>
        <p className="nota-piccola" style={{ marginTop: 12 }}>
          {t("sito.area.dati_nota")}
        </p>
      </section>
      <InArrivo titolo={t("sito.area.conducente_t")} testo={t("sito.area.conducente_p")} />
      <InArrivo titolo={t("sito.area.sicurezza_t")} testo={t("sito.area.sicurezza_p")} />
      <InArrivo titolo={t("sito.area.consensi_t")} testo={t("sito.area.consensi_p")} />
    </div>
  );
}
