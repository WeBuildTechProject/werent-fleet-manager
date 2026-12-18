/**
 * Esito del pagamento (pacchetto P5, grafica della demo): qui torna il cliente dalla pagina di Stripe del gestionale
 * (`/prenotazione/esito?h=<blocco>&t=<codice>&esito=ok|annullato`). Finché il pagamento non è confermato non c'è un
 * numero di prenotazione: c'è il blocco temporaneo dell'auto, che la pagina segue chiedendo al gestionale (stessa
 * logica della pagina di prima: attese crescenti, riprendi il pagamento, rinuncia).
 * - `purchase` una volta sola alla conferma (deduplicato per codice), mai per le prenotazioni di prova (`siteTest`,
 *   codici PROVA-…), che hanno il nastro «prenotazione di prova».
 * - L'indirizzo del gestionale non ha la lingua: si riapre nella lingua del percorso (sessionStorage).
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ReactNode } from "react";

import { ConfermaCompleta, CopiaCodice } from "@/components/sito/conferma-completa";
import { Icona } from "@/components/sito/icona";
import { Errore, NastroProva, Riquadro, useTestoErrore } from "@/components/sito/percorso";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_ESITO } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { erroreChiamata, riprovaLettura } from "@/lib/sito/chiamate";
import { euro, soloOra } from "@/lib/sito/formati";
import { useLinguaDelPercorso } from "@/lib/sito/lingua-esito";
import { datiPagina } from "@/lib/sito/pagina";
import { acquistoDaContare, eCodiceProva } from "@/lib/sito/prenotazione";
import { dettagliAcquisto, trackBookingConversion, useConsent } from "@/lib/tracking";
import { safeCheckoutUrl } from "@/lib/werent-ui";
import { werentBooking, werentHold, werentHoldCancel, werentHoldPay, type WHoldView } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/prenotazione/esito")({
  validateSearch: (s: Record<string, unknown>) => ({
    h: typeof s["h"] === "string" ? s["h"].slice(0, 40) : "",
    t: typeof s["t"] === "string" ? s["t"].slice(0, 128) : "",
    ...(s["esito"] === "ok" || s["esito"] === "annullato" ? { esito: s["esito"] as "ok" | "annullato" } : {}),
  }),
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_ESITO, false),
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: "/prenotazione/esito",
      lingua: loaderData.lingua,
      titolo: t("sito.esito.titolo"),
      descrizione: t("sito.esito.titolo"),
      privata: true,
    });
  },
  component: Pagina,
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Pagina() {
  const { lingua, testi } = Route.useLoaderData();
  const { lang } = Route.useParams();
  useLinguaDelPercorso(lingua, lang !== undefined);
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Esito />
    </LinguaProvider>
  );
}

function Esito() {
  const { h, t: gettone, esito } = Route.useSearch();
  const { t, lingua, info, percorso } = useLingua();
  const testoErrore = useTestoErrore();
  const qc = useQueryClient();
  const leggi = useServerFn(werentHold);
  const leggiPrenotazione = useServerFn(werentBooking);
  const pagaFn = useServerFn(werentHoldPay);
  const rinunciaFn = useServerFn(werentHoldCancel);
  const { consent } = useConsent();
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const valido = UUID.test(h) && gettone.length >= 10;
  const chiave = ["sito-hold", h, gettone];

  const q = useQuery({
    queryKey: chiave,
    queryFn: async () => {
      const r = await leggi({ data: { h, t: gettone } });
      if (!r.ok) throw r;
      return r.data;
    },
    enabled: valido,
    retry: riprovaLettura(1),
    // Il pagamento può arrivare qualche secondo dopo il ritorno da Stripe: si ricontrolla con attese crescenti (il
    // gestionale conta le richieste di tutto il sito insieme), poi una volta al minuto.
    refetchInterval: (query) => {
      const s = query.state.data?.state;
      if (s === "in_verifica" || (s === "in_attesa_pagamento" && esito === "ok")) {
        const n = query.state.dataUpdateCount;
        return n < 5 ? 3000 : n < 12 ? 5000 : n < 70 ? 10_000 : 60_000;
      }
      if (s === "in_attesa_pagamento" && query.state.data) {
        const resta = new Date(query.state.data.expiresAt).getTime() - Date.now();
        return resta > 0 ? Math.min(resta + 1500, 20 * 60_000) : false;
      }
      return false;
    },
  });
  const hold = q.data;
  const prova = Boolean(hold?.siteTest) || eCodiceProva(hold?.booking?.code);
  // (18/12/2026, conferma completa come il modello) A prenotazione confermata si leggono i dettagli con il codice di
  // gestione del blocco. Se la lettura non riesce resta la conferma breve con il link a «La mia prenotazione».
  const confermata = hold?.state === "confermata" ? hold.booking : null;
  const dettagli = useQuery({
    queryKey: ["sito-conferma", confermata?.code, lingua],
    queryFn: async () => {
      const r = await leggiPrenotazione({ data: { code: confermata!.code, t: confermata!.manageToken, lang: lingua } });
      if (!r.ok) throw r;
      return r.data;
    },
    enabled: Boolean(confermata),
    retry: riprovaLettura(1),
    staleTime: 5 * 60_000,
  });
  // (revisione del 18/12/2026) Solo per una prenotazione ancora da ritirare: se nel frattempo è stata annullata o è
  // già iniziata, resta la conferma breve con il link a «La mia prenotazione», che sa dire com'è finita.
  const completa = confermata && dettagli.data && (dettagli.data.state === "confermata" || dettagli.data.state === "in_preparazione") ? dettagli.data : null;

  useEffect(() => {
    const acquisto = acquistoDaContare(hold);
    if (acquisto) trackBookingConversion({ ...acquisto, dettagli: dettagliAcquisto(h, hold?.summary) });
  }, [hold, consent]);

  const esegui = async (fn: () => Promise<void>) => {
    setOccupato(true);
    setErrore(null);
    try {
      await fn();
    } catch (e) {
      const x = erroreChiamata(e);
      setErrore(testoErrore(x.code, x.message));
      void q.refetch();
    } finally {
      setOccupato(false);
    }
  };
  const riprendi = () =>
    esegui(async () => {
      const diretto = hold?.payment?.url;
      if (diretto && safeCheckoutUrl(diretto)) {
        window.location.href = diretto;
        return;
      }
      const r = await pagaFn({ data: { h, t: gettone } });
      if (!r.ok) throw r;
      if (!safeCheckoutUrl(r.data.checkout.url)) throw { code: "payments_unavailable" };
      window.location.href = r.data.checkout.url;
    });
  const rinuncia = () =>
    esegui(async () => {
      const r = await rinunciaFn({ data: { h, t: gettone } });
      if (!r.ok) throw r;
      qc.setQueryData<WHoldView>(chiave, r.data.hold);
    });

  const rifai = (
    <a className="btn btn--bianco" href={percorso("/")}>
      {t("sito.esito.rifai")}
    </a>
  );

  let corpo: ReactNode;
  // (controllo di qualità del 16/12/2026, n. 8) Link non valido: si può chiedere il link della prenotazione da Gestisci.
  if (!valido)
    corpo = (
      <Riquadro segno="errore" titolo={t("sito.esito.link_non_valido")} testo={t("sito.esito.se_hai_pagato")}>
        <a className="btn btn--bianco" href={percorso("/gestisci")}>
          {t("sito.errori.link_expired_btn")}
        </a>
      </Riquadro>
    );
  else if (q.isLoading)
    corpo = <Riquadro segno="attesa" titolo={t("sito.esito.verifica")} testo={t("sito.esito.verifica_p")} gira />;
  else if (q.error || !hold) {
    const x = q.error ? erroreChiamata(q.error) : null;
    corpo = (
      <Riquadro segno="errore" titolo={t("sito.esito.non_leggibile")} testo={`${testoErrore(x?.code ?? "error", x?.message)} ${t("sito.esito.se_hai_pagato")}`}>
        <button type="button" className="btn btn--bianco" onClick={() => void q.refetch()}>
          {t("sito.esito.riprova")}
        </button>
      </Riquadro>
    );
  } else if (hold.state === "confermata" && hold.booking) {
    const al = hold.totalCents - hold.payNowCents;
    corpo = (
      <Riquadro segno="ok" titolo={t("paginaConferma.prenotazione_confermata")} testo={t("sito.esito.email")}>
        <div className="esito__codice">
          <span>{t("paginaConferma.numero_di_prenotazione")}</span>
          <strong data-testid="booking-code">{hold.booking.code}</strong>
          <CopiaCodice codice={hold.booking.code} />
          {prova ? <span className="bollo">{t("paginaConferma.numero_di_prova")}</span> : null}
        </div>
        {/* Con la scheda completa sotto, le cifre stanno lì (dalla prenotazione): qui non si ripetono. */}
        <dl className="righe" hidden={Boolean(completa)} style={{ borderColor: "rgba(255,255,255,.2)" }}>
          <div>
            <dt style={{ color: "#c5ccc8" }}>{t("sito.esito.pagato")}</dt>
            <dd>{euro(hold.payNowCents, info.locale)}</dd>
          </div>
          {al > 0 ? (
            <div>
              <dt style={{ color: "#c5ccc8" }}>{t("sito.prenota.al_ritiro")}</dt>
              <dd>{euro(al, info.locale)}</dd>
            </div>
          ) : null}
          <div>
            <dt style={{ color: "#c5ccc8" }}>{t("riepilogoHTML.totale")}</dt>
            <dd>{euro(hold.totalCents, info.locale)}</dd>
          </div>
        </dl>
        <div className="esito__azioni">
          {/* Caricamento completo: la misurazione riparte con l'indirizzo senza il codice (vedi tracking). */}
          <a
            className="btn btn--primario"
            href={`${percorso(`/prenotazione/${encodeURIComponent(hold.booking.code)}`)}?t=${encodeURIComponent(hold.booking.manageToken)}`}
            rel="noreferrer"
          >
            {t("paginaConferma.gestisci_questa_prenotazione")}
          </a>
          <a className="btn btn--contorno-chiaro" href={percorso("/")}>
            {t("paginaConferma.torna_alla_home")}
          </a>
        </div>
      </Riquadro>
    );
  } else if (hold.state === "in_verifica" || (hold.state === "in_attesa_pagamento" && esito === "ok"))
    corpo = <Riquadro segno="attesa" titolo={t("sito.esito.verifica")} testo={t("sito.esito.verifica_p")} gira />;
  else if (hold.state === "in_attesa_pagamento")
    corpo = (
      <Riquadro
        segno="attesa"
        titolo={t("sito.esito.non_completato")}
        testo={t("sito.esito.riservata_fino", { ora: soloOra(hold.expiresAt, info.locale), importo: euro(hold.payNowCents, info.locale) })}
      >
        <div className="esito__azioni">
          <button type="button" className="btn btn--primario" disabled={occupato} onClick={() => void riprendi()}>
            <Icona nome="carta" />
            {t("sito.esito.riprendi")}
          </button>
          <button type="button" className="btn btn--contorno-chiaro" disabled={occupato} onClick={() => void rinuncia()}>
            {t("sito.esito.rinuncia")}
          </button>
        </div>
      </Riquadro>
    );
  else if (hold.state === "rimborsata")
    corpo = (
      <Riquadro segno="errore" titolo={t("sito.esito.rimborso_t")} testo={t("sito.esito.rimborso_p")}>
        {rifai}
      </Riquadro>
    );
  else
    corpo = (
      <Riquadro segno="errore" titolo={t("sito.esito.non_riuscita_t")} testo={t("sito.esito.non_riuscita_p")}>
        {rifai}
      </Riquadro>
    );

  return (
    <main id="contenuto" tabIndex={-1}>
      {prova ? <NastroProva /> : null}
      <div className="contenitore pagina" style={{ maxWidth: 880 }}>
        <div aria-live="polite">{corpo}</div>
        {completa ? (
          <div className="conferma-completa" data-testid="conferma-completa">
            <ConfermaCompleta b={completa} gettone={confermata!.manageToken} prova={prova} />
          </div>
        ) : null}
        {errore ? (
          <div style={{ marginTop: 16 }}>
            <Errore>{errore}</Errore>
          </div>
        ) : null}
        <p className="nota-piccola" style={{ marginTop: 16 }}>
          {t("sito.prenota.serve_aiuto")}{" "}
          <a href={company.phoneHref}>
            <bdi dir="ltr">{company.phone}</bdi>
          </a>{" "}
          · <a href={`mailto:${company.email}`}>{company.email}</a>
        </p>
      </div>
    </main>
  );
}
