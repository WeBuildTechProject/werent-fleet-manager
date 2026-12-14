/**
 * Area cliente, «Documenti» (pacchetto P8): fatture emesse dal gestionale (`GET /member/invoices`: numero, data,
 * totale, stato; mai le bozze). Il PDF della fattura e il caricamento di patente e documento d'identità non hanno
 * ancora un'API: «in arrivo» (contratti in docs/differenze-demo-gestionale.md, P8).
 */
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import { ConSessione, InArrivo, NonRaggiungibile, TestaArea } from "@/components/sito/area";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { areaFatture } from "@/lib/sito/area";
import { dataLunga, euro } from "@/lib/sito/formati";
import { paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/area/documenti")({
  ...paginaPrivata("/area/documenti", "sito.area.scheda.documenti", CHIAVI_AREA),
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
      <TestaArea scheda="documenti" titolo={t("sito.area.scheda.documenti")} sotto={t("sito.area.documenti_sotto")} />
      <div className="contenitore area-corpo">
        <ConSessione>
          <Fatture />
          <div className="area-griglia" style={{ marginTop: 24 }}>
            <InArrivo titolo={t("sito.area.pdf_t")} testo={t("sito.area.pdf_p")} />
            <InArrivo titolo={t("sito.area.carica_t")} testo={t("sito.area.carica_p")} />
          </div>
        </ConSessione>
      </div>
    </main>
  );
}

function Fatture() {
  const { t, info } = useLingua();
  const leggi = useServerFn(areaFatture);
  const q = useQuery({ queryKey: ["area-fatture"], queryFn: () => leggi(), retry: 0 });
  return (
    <section aria-labelledby="t-fatture">
      <h2 id="t-fatture" className="area-h2">{t("sito.area.fatture_t")}</h2>
      {q.isPending ? (
        <p className="nota-piccola">{t("sito.area.caricamento")}</p>
      ) : !q.data || !q.data.ok ? (
        <NonRaggiungibile />
      ) : q.data.data.length === 0 ? (
        <p className="carta">{t("sito.area.nessuna_fattura")}</p>
      ) : (
        <div className="tabella-scorre" tabIndex={0} role="region" aria-label={t("sito.area.fatture_t")}>
          <table className="legale-tabella">
            <thead>
              <tr>
                <th scope="col">{t("sito.area.fattura_numero")}</th>
                <th scope="col">{t("sito.area.fattura_data")}</th>
                <th scope="col">{t("riepilogoHTML.totale")}</th>
              </tr>
            </thead>
            <tbody>
              {q.data.data.map((f) => (
                <tr key={f.id}>
                  <th scope="row">
                    <bdi dir="ltr">{f.number}</bdi>
                  </th>
                  <td>{dataLunga(f.issueDate, info.locale)}</td>
                  <td>{euro(f.totalCents, info.locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
