/**
 * Area cliente, «Documenti e fatture» (pacchetto P8; gestionale 1.0.259, API-SITO §3quinquies punti 6 e 7):
 * - fatture emesse (`GET /member/invoices`) con il PDF di ognuna (rotta /api/sito/area/fattura/$id, che lo chiede al
 *   gestionale con la sessione del cookie);
 * - patente e documento d'identità, fronte e retro: JPEG, PNG o PDF fino a 10 MB (rotta /api/sito/area/documenti). Il file
 *   va nell'archivio del gestionale e resta «da verificare» finché lo staff non lo controlla. Il sito non mostra mai i file.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { AvvisoErrore, CaricaDocumento, ConSessione, LETTURA, TestaArea, mandaFile, useErroreArea, useUltimoValido } from "@/components/sito/area";
import { Icona } from "@/components/sito/icona";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { TIPI_DOCUMENTO, areaDocumenti, areaFatture, ultimoPerTipo } from "@/lib/sito/area";
import { codiceEccezione, fetchSito } from "@/lib/sito/chiamate";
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
          <Documenti />
          <Fatture />
        </ConSessione>
      </div>
    </main>
  );
}

function Documenti() {
  const { t } = useLingua();
  const leggi = useServerFn(areaDocumenti);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["area-documenti"], queryFn: () => leggi(), ...LETTURA });
  const { dati, errore } = useUltimoValido(q);
  const ultimi = dati ? ultimoPerTipo(dati) : {};
  return (
    <section aria-labelledby="t-documenti">
      <h2 id="t-documenti" className="area-h2">{t("sito.area.carica_t")}</h2>
      <p className="nota-piccola">{t("sito.documenti.regole")}</p>
      {errore ? <AvvisoErrore codice={errore} /> : null}
      {q.isPending ? (
        <p className="nota-piccola">{t("sito.area.caricamento")}</p>
      ) : !dati ? null : (
        <div className="doc-griglia">
          {TIPI_DOCUMENTO.map((k) => (
            <CaricaDocumento
              key={k}
              titolo={t(`sito.documenti.tipo.${k}`)}
              stato={ultimi[k]?.status ?? null}
              caricatoIl={ultimi[k]?.uploadedAt ?? null}
              invia={(f) => mandaFile(`/api/sito/area/documenti?kind=${k}`, f)}
              dopo={() => void qc.invalidateQueries({ queryKey: ["area-documenti"] })}
            />
          ))}
        </div>
      )}
      <p className="nota-piccola" style={{ marginTop: 12 }}>
        {t("sito.documenti.al_banco")}
      </p>
    </section>
  );
}

function Fatture() {
  const { t, info } = useLingua();
  const leggi = useServerFn(areaFatture);
  const testoErrore = useErroreArea();
  const q = useQuery({ queryKey: ["area-fatture"], queryFn: () => leggi(), ...LETTURA });
  const [scarica, setScarica] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  // Il PDF si chiede con fetch (sessione nel cookie) e si salva: un errore resta nella pagina, non apre una pagina vuota.
  const pdf = async (id: string, numero: string) => {
    setErrore(null);
    setScarica(id);
    try {
      const r = await fetchSito(`/api/sito/area/fattura/${encodeURIComponent(id)}`, { credentials: "same-origin" });
      if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("application/pdf")) {
        const j = (await r.json().catch(() => null)) as { code?: string } | null;
        if (j?.code === "member_auth") return window.location.reload();
        setErrore(testoErrore(j?.code ?? "unreachable"));
        return;
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${numero.replace(/[^A-Za-z0-9]/g, "_")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setScarica(null);
    }
  };

  return (
    <section aria-labelledby="t-fatture">
      <h2 id="t-fatture" className="area-h2">{t("sito.area.fatture_t")}</h2>
      {q.isPending ? (
        <p className="nota-piccola">{t("sito.area.caricamento")}</p>
      ) : !q.data || !q.data.ok ? (
        <AvvisoErrore codice={q.data ? q.data.code : codiceEccezione(q.error)} />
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
                <th scope="col">PDF</th>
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
                  <td>
                    <button type="button" className="link-bottone" onClick={() => void pdf(f.id, f.number)} disabled={scarica !== null} aria-label={`${t("sito.documenti.scarica_pdf")} ${f.number}`}>
                      {scarica === f.id ? <Icona nome="orologio" className="gira" /> : <Icona nome="scarica" />}
                      {t("sito.documenti.scarica_pdf")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {errore ? (
        <p className="campo__errore" role="alert">
          {errore}
        </p>
      ) : null}
    </section>
  );
}
