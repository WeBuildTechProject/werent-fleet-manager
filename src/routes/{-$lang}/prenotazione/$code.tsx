/**
 * «La mia prenotazione» (pacchetto P5: la pagina di prima rifatta con la grafica nuova e le 9 lingue). Si apre dal
 * link nell'email e dall'esito del pagamento: accesso con il codice di gestione nel link (?t=…), niente account.
 * Tutto dal gestionale (`GET /bookings/:code`): righe, pagato, da pagare al ritiro, cauzione, annullamento con
 * penale e rimborso calcolati dal gestionale. Prenotazioni di prova (PROVA-…, `siteTest`): nastro.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";

import { CambioDate } from "@/components/sito/cambio-date";
import { FotoAuto } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import {
  Errore,
  NastroProva,
  RighePrezzo,
  Riquadro,
  useIstante,
  useTestoErrore,
} from "@/components/sito/percorso";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_ESITO } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { company } from "@/lib/company";
import { erroreChiamata, riprovaLettura } from "@/lib/sito/chiamate";
import { caricaConfig } from "@/lib/sito/config";
import { euro } from "@/lib/sito/formati";
import { useFuocoTra } from "@/lib/sito/fuoco";
import { useLinguaDelPercorso } from "@/lib/sito/lingua-esito";
import { datiPagina } from "@/lib/sito/pagina";
import { eCodiceProva, fotoCategoriaNota, franchigiaPerCliente, hrefTelefono, nomeModelli, percheNonAnnulla } from "@/lib/sito/prenotazione";
import { scaricaCalendario } from "@/lib/sito/calendario";
import { safeCheckoutUrl } from "@/lib/werent-ui";
import { werentBooking, werentCancel, type WBookingView } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/prenotazione/$code")({
  validateSearch: (s: Record<string, unknown>) => ({
    t: typeof s["t"] === "string" ? s["t"].slice(0, 64) : "",
    ...(s["esito"] === "ok" || s["esito"] === "annullato"
      ? { esito: s["esito"] as "ok" | "annullato" }
      : {}),
  }),
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_ESITO, false),
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: `/prenotazione/${params.code}`,
      lingua: loaderData.lingua,
      titolo: t("sito.gestisci.titolo"),
      descrizione: t("sito.gestisci.titolo"),
      privata: true,
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi } = Route.useLoaderData();
  const { lang } = Route.useParams();
  useLinguaDelPercorso(lingua, lang !== undefined);
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Prenotazione />
    </LinguaProvider>
  );
}

const STATI = [
  "in_attesa_pagamento",
  "confermata",
  "richiesta",
  "in_preparazione",
  "in_corso",
  "restituita",
  "chiusa",
  "annullata",
  "no_show",
];

/** Stati del gestionale (packages/domain/src/enums.ts) con un altro nome nei testi di questa pagina. */
const STATI_DEL_GESTIONALE: Record<string, string> = { rientrata: "restituita", aperta: "richiesta", preventivo: "richiesta" };

function Prenotazione() {
  const { code } = Route.useParams();
  const { t: gettone, esito } = Route.useSearch();
  const { t, lingua, info, percorso } = useLingua();
  const quando = useIstante();
  const testoErrore = useTestoErrore();
  const qc = useQueryClient();
  const leggi = useServerFn(werentBooking);
  const annullaFn = useServerFn(werentCancel);
  const [conferma, setConferma] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  // Motivo di un annullo rifiutato: la pagina era aperta da prima che non si potesse più.
  const [rifiuto, setRifiuto] = useState<string | null>(null);
  // (gestionale 1.0.270) 409 cancel_in_progress: un altro invio sta già annullando. Si rilegge finché non si sa com'è finita.
  const [inCorso, setInCorso] = useState(false);
  const chiave = ["sito-booking", code, gettone, lingua];
  // (controllo di qualità del 16/12/2026, n. 16) Fuoco sul riquadro di conferma dell'annullo e di nuovo sul bottone.
  const bottoneAnnulla = useRef<HTMLButtonElement>(null);
  const riquadroAnnulla = useRef<HTMLDivElement>(null);
  useFuocoTra(conferma, riquadroAnnulla, bottoneAnnulla);

  const q = useQuery({
    queryKey: chiave,
    queryFn: async () => {
      const r = await leggi({ data: { code, t: gettone, lang: lingua } });
      if (!r.ok) throw r;
      return r.data;
    },
    enabled: gettone.length >= 10,
    retry: riprovaLettura(3),
    refetchInterval: (query) =>
      inCorso || (query.state.data?.state === "in_attesa_pagamento" && esito === "ok") ? 4000 : false,
  });
  const b = q.data;
  // (prova da cliente del 16/12/2026, n. 1) Franchigia della protezione: la prenotazione non la porta, si legge dal catalogo con
  // il suo codice. Solo prima del ritiro: dopo vale quella scritta nel contratto. Se il catalogo non risponde non si scrive.
  const primaDelRitiro = Boolean(b && ["confermata", "in_attesa_pagamento"].includes(b.state) && new Date(b.pickup.at).getTime() > Date.now());
  const codiceProtezione = b?.protection?.code;
  const catalogo = useQuery({
    queryKey: ["sito-config", lingua],
    queryFn: () => caricaConfig(lingua),
    enabled: primaDelRitiro && Boolean(codiceProtezione),
    staleTime: 5 * 60_000,
  });
  const inCatalogo = primaDelRitiro ? catalogo.data?.protections.find((p) => p.code === codiceProtezione) : undefined;
  const finito = b ? b.state === "annullata" || !b.cancellation.possible : false;
  useEffect(() => {
    if (!inCorso) return;
    if (finito) return setInCorso(false);
    // Dopo un minuto e mezzo il primo invio è finito o si è perso: torna il bottone, e un nuovo invio è sicuro.
    const fine = setTimeout(() => setInCorso(false), 90_000);
    return () => clearTimeout(fine);
  }, [inCorso, finito]);
  useEffect(() => {
    const indietro = (ev: PageTransitionEvent) => {
      if (ev.persisted) setOccupato(false);
    };
    window.addEventListener("pageshow", indietro);
    return () => window.removeEventListener("pageshow", indietro);
  }, []);

  const guscio = (dentro: React.ReactNode, prova = false) => (
    <main id="contenuto" tabIndex={-1}>
      {prova ? <NastroProva /> : null}
      <div className="contenitore pagina" style={{ maxWidth: 1000 }}>
        {dentro}
      </div>
    </main>
  );
  // (controllo di qualità del 16/12/2026, n. 8) Ogni pagina d'errore ha una via d'uscita: qui chiedere un link nuovo.
  if (gettone.length < 10)
    return guscio(
      <Riquadro segno="errore" titolo={t("sito.gestisci.link_non_valido")}>
        <div className="esito__azioni">
          <a className="btn btn--bianco" href={percorso("/gestisci")}>
            {t("sito.errori.link_expired_btn")}
          </a>
        </div>
      </Riquadro>,
    );
  if (q.isLoading) return guscio(<div className="sagoma" style={{ minHeight: 320 }} />);
  const x = q.error ? erroreChiamata(q.error) : null;
  // Una rilettura andata male non toglie la pagina: resta l'ultima prenotazione letta, con l'errore sopra.
  if (!b) {
    // (1.0.257) Link «a tempo» di Gestisci prenotazione scaduto (30 minuti): se ne chiede uno nuovo.
    if (x?.code === "link_expired")
      return guscio(
        <Riquadro
          segno="errore"
          titolo={t("sito.gestisci.link_non_valido")}
          testo={t("sito.errori.link_expired")}
        >
          <div className="esito__azioni">
            <a className="btn btn--bianco" href={percorso("/gestisci")}>
              {t("sito.errori.link_expired_btn")}
            </a>
          </div>
        </Riquadro>,
      );
    return guscio(
      <>
        <div className="pagina__titolo">
          <h1>{t("sito.gestisci.titolo")}</h1>
        </div>
        <Errore
          azioni={
            x?.code === "not_found" ? (
              <a className="btn btn--contorno btn--piccolo" href={percorso("/gestisci")}>
                {t("sito.errori.link_expired_btn")}
              </a>
            ) : (
              <button type="button" className="btn btn--primario btn--piccolo" disabled={q.isFetching} onClick={() => void q.refetch()}>
                {t("sito.esito.riprova")}
              </button>
            )
          }
        >
          {x?.code === "not_found"
            ? t("sito.gestisci.non_trovata")
            : testoErrore(x?.code ?? "error", x?.message)}
        </Errore>
      </>,
    );
  }

  const prova = Boolean(b.siteTest) || eCodiceProva(b.code);
  const attesa = b.state === "in_attesa_pagamento";
  const annullata = b.state === "annullata";
  // Passi successivi solo per una prenotazione confermata, vera e non ancora iniziata.
  const inArrivo = b.state === "confermata" && new Date(b.pickup.at).getTime() > Date.now();
  const telSede = b.pickup.branch.phone;
  const mappa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.pickup.branch.name} ${b.pickup.branch.address}`)}`;
  const noto = STATI_DEL_GESTIONALE[b.state] ?? b.state;
  const stato = STATI.includes(noto) ? t(`sito.gestisci.stato.${noto}`) : b.state;
  // Il motivo il gestionale lo scrive solo in italiano: nelle altre lingue basta «Annullata».
  const motivo = fatto ?? (lingua === "it" ? b.cancelReason : null);

  const noAnnullo = percheNonAnnulla(rifiuto ?? (b.cancellation.possible ? null : b.cancellation.reason), b.state);

  const annulla = async () => {
    setOccupato(true);
    setErrore(null);
    // (controllo di qualità del 16/12/2026, n. 7) Rete caduta durante l'annullo: prima i bottoni restavano spenti, senza
    // messaggio. Ora si dice che il sistema non risponde e si rilegge la prenotazione, così il cliente vede se è annullata.
    let r: Awaited<ReturnType<typeof annullaFn>>;
    try {
      r = await annullaFn({ data: { code, t: gettone, lang: lingua } });
    } catch (e) {
      setErrore(testoErrore(erroreChiamata(e).code));
      void qc.invalidateQueries({ queryKey: chiave });
      return;
    } finally {
      setOccupato(false);
      setConferma(false);
    }
    if (!r.ok && r.code === "not_cancellable") {
      setRifiuto(r.motivo ?? "stato");
      void qc.invalidateQueries({ queryKey: chiave });
      return;
    }
    if (!r.ok && r.code === "cancel_in_progress") return setInCorso(true);
    if (!r.ok) return setErrore(testoErrore(r.code, r.message));
    setFatto(
      r.data.refundedCents > 0
        ? t("sito.gestisci.rimborso_in_arrivo", {
            importo: euro(r.data.refundedCents, info.locale),
          })
        : null,
    );
    qc.setQueryData<WBookingView>(chiave, r.data.booking);
  };

  return guscio(
    <div style={{ display: "grid", gap: 20 }}>
      <div className="pagina__titolo" style={{ marginBottom: 0 }}>
        <h1>{t("sito.gestisci.titolo")}</h1>
      </div>
      {x ? (
        <Errore
          azioni={
            x.code === "link_expired" ? (
              <a className="btn btn--contorno btn--piccolo" href={percorso("/gestisci")}>
                {t("sito.errori.link_expired_btn")}
              </a>
            ) : undefined
          }
        >
          {testoErrore(x.code ?? "error", x.message)}
        </Errore>
      ) : null}
      {attesa && esito === "ok" ? (
        <Riquadro
          livello="h2"
          segno="attesa"
          titolo={t("sito.esito.verifica")}
          testo={t("sito.esito.verifica_p")}
          gira
        />
      ) : attesa ? (
        <div className="avviso-riga avviso-riga--prova" role="status">
          <Icona nome="info" />
          <p>
            {t("sito.gestisci.da_pagare", { ora: b.paymentDueBy ? quando(b.paymentDueBy) : "" })}
          </p>
        </div>
      ) : annullata ? (
        <div className="avviso-riga" role="status">
          <Icona nome="info" />
          <p>
            <strong>{t("sito.gestisci.stato.annullata")}</strong> {motivo ?? ""}
          </p>
        </div>
      ) : null}

      <article className="riepilogo">
        <div className="riepilogo__auto">
          <div>
            <span>
              {b.code} · {stato}
            </span>
            <strong>{nomeModelli(b.category.exampleModels, t("o_simile")) ?? b.category.name}</strong>
            <span>{b.category.name}</span>
          </div>
          {fotoCategoriaNota(b.category.code) ? (
            <FotoAuto nome={fotoCategoriaNota(b.category.code)!} alt="" pigra={false} />
          ) : null}
        </div>
        <div className="riepilogo__corpo">
          {b.customer.firstName ? (
            <p style={{ margin: 0 }}>
              {b.customer.firstName} {b.customer.lastName}
            </p>
          ) : null}
          <div className="viaggio">
            <div>
              <strong>{t("ritiro")}</strong>
              <span>
                {quando(b.pickup.at)} · {b.pickup.branch.name}, {b.pickup.branch.address}
              </span>
            </div>
            <div>
              <strong>{t("riconsegna")}</strong>
              <span>
                {quando(b.return.at)} · {b.return.branch.name}, {b.return.branch.address}
              </span>
            </div>
          </div>
          <RighePrezzo
            lines={b.lines}
            protezione={b.protection}
            franchigia={inCatalogo ? franchigiaPerCliente(inCatalogo, lingua, t) : null}
          />
          <div className="totale">
            <span>{t(annullata ? "sito.gestisci.totale_annullata" : "riepilogoHTML.totale")}</span>
            <strong>{euro(b.totalCents, info.locale)}</strong>
          </div>
          {/* (prova da cliente del 16/12/2026, n. 11) Dopo l'annullo `paidCents` è al netto dei rimborsi: «Pagato 0,00 €» accanto al
              totale sembrava un errore. Si scrive solo se resta qualcosa, e si dice che cos'è. */}
          {annullata && b.paidCents <= 0 ? null : (
            <div className="pagamenti">
              <div>
                <span>{t(annullata ? "sito.gestisci.pagato_netto" : "sito.esito.pagato")}</span>
                <strong>{euro(b.paidCents, info.locale)}</strong>
              </div>
              {!annullata && b.payAtPickupCents > 0 ? (
                <div>
                  <span>{t("sito.prenota.al_ritiro")}</span>
                  <strong>{euro(b.payAtPickupCents, info.locale)}</strong>
                </div>
              ) : null}
              {!annullata && b.depositCents != null ? (
                <div>
                  <span>{t("sito.prenota.cauzione")}</span>
                  <strong>{euro(b.depositCents, info.locale)}</strong>
                </div>
              ) : null}
            </div>
          )}
          {attesa && b.payment ? (
            <button
              type="button"
              className="btn btn--primario btn--grande"
              disabled={occupato}
              onClick={() => {
                const url = b.payment?.url;
                if (!safeCheckoutUrl(url)) return setErrore(t("sito.errori.payments_unavailable"));
                setOccupato(true);
                window.location.href = url!;
              }}
            >
              <Icona nome="lucchetto" />
              {t("sito.prenota.prenota_e_paga", {
                importo: euro(b.payment.amountCents, info.locale),
              })}
            </button>
          ) : null}
        </div>
      </article>

      {inArrivo ? (
        <section className="blocco" aria-labelledby="t-adesso">
          <h2 id="t-adesso" style={{ margin: 0, fontSize: 21 }}>
            {t("paginaConferma.cosa_succede_adesso")}
          </h2>
          <ol className="passi-numerati">
            <li>
              <h3>{t("paginaConferma.controlla_l_email")}</h3>
              <p>{t("paginaConferma.trovi_il_numero_di_prenotazione")}</p>
            </li>
            <li>
              <h3>{t("paginaConferma.fai_il_check_in_online")}</h3>
              <p>{t("paginaConferma.dati_del_conducente_e_foto")}</p>
              {prova ? null : (
                <a
                  className="btn btn--primario btn--piccolo"
                  style={{ marginTop: 12 }}
                  href={`${percorso(`/checkin/${encodeURIComponent(b.code)}`)}?t=${encodeURIComponent(gettone)}`}
                >
                  {t("paginaConferma.check_in_online")}
                </a>
              )}
            </li>
            <li>
              <h3>{t("ritiro")}</h3>
              <p>
                {b.pickup.branch.name}, {quando(b.pickup.at)}
              </p>
            </li>
          </ol>
          <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="btn btn--contorno"
              onClick={() =>
                scaricaCalendario({
                  codice: b.code,
                  titolo: `WeRent · ${t("ritiro")} ${b.code}`,
                  luogo: `${b.pickup.branch.name}, ${b.pickup.branch.address}`,
                  dal: b.pickup.at,
                  al: b.return.at,
                })
              }
            >
              <Icona nome="cal" />
              {t("paginaConferma.aggiungi_al_calendario")}
            </button>
            <a className="btn btn--contorno" href={mappa} target="_blank" rel="noreferrer">
              <Icona nome="pin" />
              {t("paginaConferma.dove_ci_incontriamo")}
            </a>
          </div>
        </section>
      ) : null}

      {annullata ? null : <CambioDate b={b} gettone={gettone} rileggi={() => void qc.invalidateQueries({ queryKey: chiave })} />}

      <section className="blocco" aria-labelledby="t-ritiro">
        <h2 id="t-ritiro" style={{ margin: 0, fontSize: 21 }}>
          {t(annullata ? "sito.prenota.serve_aiuto" : "paginaConferma.cosa_portare")}
        </h2>
        {/* (n. 11) Annullata: niente «Cosa portare», restano i contatti. */}
        {annullata ? null : (
          <ul className="elenco-spunte">
            <li>
              <Icona nome="patente" />
              <span>{t("paginaConferma.patente_valida")}</span>
            </li>
            <li>
              <Icona nome="doc" />
              <span>{t("paginaConferma.carta_d_identita_o_passaporto")}</span>
            </li>
            <li>
              <Icona nome="carta" />
              <span>{t("sito.gestisci.carta")}</span>
            </li>
          </ul>
        )}
        <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
          <a
            className="btn btn--contorno"
            href={`${company.whatsapp}?text=${encodeURIComponent(t("sito.gestisci.wa", { codice: b.code }))}`}
            target="_blank"
            rel="noreferrer"
          >
            <Icona nome="wa" />
            WhatsApp
          </a>
          <a
            className="btn btn--contorno"
            href={telSede ? hrefTelefono(telSede) : company.phoneHref}
          >
            <Icona nome="tel" />
            {t("paginaContatti.chiama")}
          </a>
        </div>
        {inCorso && !finito ? (
          <p className="avviso-riga annullo-in-corso" role="status">
            <Icona nome="orologio" className="gira" />
            <span>{t("sito.gestisci.annullo_in_corso")}</span>
          </p>
        ) : noAnnullo ? (
          <p className="avviso-riga no-annullo" role="status">
            <Icona nome="info" />
            <span>{t(noAnnullo)}</span>
          </p>
        ) : b.cancellation.possible ? (
          <div style={{ borderTop: "1px solid var(--linea)", paddingTop: 16 }}>
            {!conferma ? (
              <button ref={bottoneAnnulla} type="button" className="btn btn--contorno" onClick={() => setConferma(true)}>
                {t("sito.gestisci.annulla")}
              </button>
            ) : (
              <div ref={riquadroAnnulla} tabIndex={-1} className="avviso-riga" role="group" aria-label={t("sito.gestisci.annulla")}>
                <div style={{ display: "grid", gap: 12 }}>
                  <p>
                    {b.cancellation.free
                      ? t("sito.gestisci.annulla_gratis", {
                          importo: euro(b.cancellation.refundCents, info.locale),
                        })
                      : t("sito.gestisci.annulla_penale", {
                          penale: euro(b.cancellation.penaltyCents, info.locale),
                          importo: euro(b.cancellation.refundCents, info.locale),
                        })}
                  </p>
                  <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className="btn btn--contorno btn--piccolo"
                      disabled={occupato}
                      onClick={() => setConferma(false)}
                    >
                      {t("sito.gestisci.indietro")}
                    </button>
                    <button
                      type="button"
                      className="btn btn--scuro btn--piccolo"
                      disabled={occupato}
                      onClick={() => void annulla()}
                    >
                      {t("sito.gestisci.conferma_annulla")}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </section>
      {errore ? <Errore>{errore}</Errore> : null}
      <p className="nota-piccola" style={{ textAlign: "center" }}>
        <a href={percorso("/")}>{t("paginaConferma.torna_alla_home")}</a>
      </p>
    </div>,
    prova,
  );
}
