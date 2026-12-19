/**
 * Percorso di prenotazione breve (pacchetto P5, grafica della demo): ricerca → auto → protezione → extra → dati e
 * pagamento (Stripe Checkout del gestionale) → esito (/prenotazione/esito).
 *
 * - Tutto quello che conta arriva dal gestionale: sedi, regole e protezioni da `/config`, auto e prezzi da `/search`,
 *   righe, totale, quanto si paga ora e al ritiro, cauzione da `/quote` (decisione del responsabile del 14/12/2026).
 * - La ricerca e le scelte stanno nell'indirizzo (`?da=CAG&dal=…&cat=…&prot=…&extra=…`): Indietro e Ricarica
 *   funzionano; i dati della persona no (restano nella pagina, mai nell'indirizzo né salvati).
 * - Turnstile solo se `/config.turnstileSiteKey` c'è; il gettone lo verifica il gestionale.
 * - Lingua, gclid e utm (letti all'arrivo, src/lib/tracking.tsx) vanno a `POST /bookings`.
 * - `siteTest`: nastro «prenotazione di prova», niente misurazioni.
 * - Misurazioni: add_to_cart alla scelta dell'auto, begin_checkout all'apertura dei dati, purchase nell'esito.
 */
import { whatsappSede } from "@/components/sito/sedi";
import { company } from "@/lib/company";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { Turnstile } from "@/components/booking/turnstile";
import { ErroreCampo, descrittoDa, fuocoSulPrimoErrore } from "@/components/sito/errore-campo";
import { Icona } from "@/components/sito/icona";
import {
  BarraPercorso,
  Errore,
  NastroProva,
  PassoMobile,
  Riepilogo,
  Sagome,
  SchedaAuto,
  useTestoErrore,
  type Viaggio,
} from "@/components/sito/percorso";
import { Ricerca, testoProblema } from "@/components/sito/ricerca";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_PRENOTA } from "@/i18n/gruppi";
import { linguaDaParametro } from "@/i18n/lingue";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { CONSENSO_MARKETING_ATTIVO } from "@/lib/sito/consenso-marketing";
import { erroreChiamata } from "@/lib/sito/chiamate";
import { annulloScaduto, frasiEta, frasiPrimaDiPagare, valoriAiuto, valoriTesto } from "@/lib/sito/aiuto";
import { caricaConfig, prenotabileOnline, ricordaConfig } from "@/lib/sito/config";
import { datiPrenota } from "@/lib/sito/dati-prenota";
import { euro } from "@/lib/sito/formati";
import { romeToIso } from "@/lib/sito/fuso";
import {
  CHIAVE_LINGUA_ESITO,
  PASSI,
  controllaRicerca,
  dopoIlRitorno,
  dopoLaChiusura,
  extraDaTesto,
  extraInTesto,
  leggiRicerca,
  perTipo,
  problemaEta,
  viaggioDa,
  limitiExtra,
  massimoExtra,
  mostraAnnulloGratis,
  hrefWhatsappSede,
  scelteDiPagamento,
  motivoComune,
  nomeModelli,
  totaleExtraDaRighe,
  prezzoExtra,
  type Passo,
  type Ricerca as StatoRicerca,
  hrefTelefono,
  franchigiaPerCliente,
  iconaExtra,
} from "@/lib/sito/prenotazione";
import { chiavePreventivo, chiaveRicerca, partenza, protezioneObbligatoria, protezioneScelta, soloConLaSede, type PrezziPagina } from "@/lib/sito/prezzi";
import { nomeExtra, nomeProtezione, senzaProtezione } from "@/lib/sito/righe";
import { attribuzionePrenotazione, ricordaAcquisto, trackAddToCart, trackBeginCheckout } from "@/lib/tracking";
import { safeCheckoutUrl } from "@/lib/werent-ui";
import {
  werentBook,
  werentHold,
  werentHoldCancel,
  werentQuote,
  werentSearch,
  type WCategory,
  type WConfig,
  type WFullQuote,
  type WProtection,
} from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/prenota/$passo")({
  validateSearch: (s: Record<string, unknown>) => leggiRicerca(s),
  // La ricerca si legge dall'indirizzo e non da `loaderDeps`: conta solo per la prima pagina, preparata dal server. Con
  // `loaderDeps` ogni scelta (extra, protezione) rifarebbe la pagina da capo e si perderebbero i dati scritti nel modulo.
  loader: async ({ params, location }) => {
    if (!(PASSI as readonly string[]).includes(params.passo)) throw notFound();
    return datiPrenota(params.lang, linguaDaParametro(params.lang), params.passo, location.search as Record<string, unknown>, CHIAVI_PRENOTA);
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    return headPagina({
      percorsoBase: `/prenota/${params.passo}`,
      lingua: loaderData.lingua,
      titolo: t(`passi.${params.passo}.1`) || "WeRent",
      descrizione: t("sito.prenota.descrizione"),
      privata: true,
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config: dellaPagina, prezzi } = Route.useLoaderData();
  // Gestionale troppo lento quando il server ha preparato la pagina: il catalogo lo richiede il browser, con più tempo.
  const dopo = useQuery({
    queryKey: ["sito-config", lingua],
    queryFn: () => caricaConfig(lingua),
    enabled: !dellaPagina,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (dellaPagina) ricordaConfig(lingua, dellaPagina);
  }, [lingua, dellaPagina]);
  const config = dellaPagina ?? dopo.data ?? null;
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      {!config && dopo.isPending ? <InAttesa /> : <Percorso config={config} prezzi={prezzi} />}
    </LinguaProvider>
  );
}

function InAttesa() {
  const { t } = useLingua();
  // (controllo di qualità del 16/12/2026, n. 25) Chi cerca un furgone non legge «Cerca un'auto».
  const tipo = leggiRicerca(Route.useSearch()).tipo ?? "auto";
  return (
    <Guscio>
      <div className="contenitore pagina">
        <div className="pagina__titolo">
          <h1>{tipo === "furgone" ? t("sito.ricerca.etichetta") : t("sito.prenota.cerca_t")}</h1>
        </div>
        <Sagome tipo={tipo} />
      </div>
    </Guscio>
  );
}

/** Passo senza la scelta che gli serve (indirizzo incompleto): si torna al passo giusto, senza una voce in più. */
function Rimanda({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.history.replace(href);
  }, [router, href]);
  return null;
}

function Percorso({ config, prezzi }: { config: WConfig | null; prezzi: PrezziPagina | null }) {
  const { t, percorso, info } = useLingua();
  const { passo: p } = Route.useParams();
  const passo = p as Passo;
  // Il router rimette nell'indirizzo letto anche i valori scartati (una data «x» rompeva il riquadro di ricerca): si
  // rilegge qui, così arrivano solo quelli buoni.
  const indirizzo = Route.useSearch();
  const r = useMemo(() => leggiRicerca(indirizzo), [indirizzo]);
  const router = useRouter();
  const viaggio = useMemo(() => viaggioDa(r, config), [r, config]);
  const tipo = r.tipo ?? "auto";
  const hrefRicerca = `${percorso(tipo === "furgone" ? "/furgoni" : "/")}?${new URLSearchParams(
    Object.entries({
      da: r.da,
      a: r.a,
      dal: r.dal,
      oraDal: r.oraDal,
      al: r.al,
      oraAl: r.oraAl,
      codice: r.codice,
      eta: r.eta != null ? String(r.eta) : undefined,
    }).filter((e): e is [string, string] => typeof e[1] === "string"),
  ).toString()}`;
  const href = (np: Passo, cambi: Partial<StatoRicerca> = {}) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...r, ...cambi }))
      if ((typeof v === "string" && v) || typeof v === "number") q.set(k, String(v)); // numero: l'età della ricerca
    return `${percorso(`/prenota/${np}`)}?${q.toString()}`;
  };
  const vai = (np: Passo, cambi: Partial<StatoRicerca> = {}, sostituisci = false) => {
    const h = href(np, cambi);
    if (sostituisci) router.history.replace(h);
    else router.history.push(h);
    if (!sostituisci) window.scrollTo({ top: 0 });
  };

  if (!config)
    return (
      <Guscio>
        <div className="contenitore pagina">
          {/* (controllo di qualità del 16/12/2026, n. 8) Riprova: le regole si rileggono ricaricando la pagina. */}
          <Errore
            azioni={
              <button type="button" className="btn btn--primario btn--piccolo" onClick={() => window.location.reload()}>
                {t("sito.prenota.riprova")}
              </button>
            }
          >
            {t("sito.errori.unreachable")}
          </Errore>
        </div>
      </Guscio>
    );
  // (gestionale 1.0.271) Nessuna protezione vendibile: si dice prima di far scegliere auto e scrivere i dati.
  if (soloConLaSede(config))
    return (
      <Guscio prova={config.siteTest}>
        <div className="contenitore pagina">
          <SoloConLaSede telefoni={viaggio ? [viaggio.ritiro] : config.branches} />
        </div>
      </Guscio>
    );
  // (controllo di qualità del 16/12/2026, n. 24) Indirizzo incompleto: `controllaRicerca` distingue la sede mancante dalle
  // date mancanti; prima diceva sempre «Scegli dove ritiri».
  const problema = controllaRicerca(r, config, Date.now(), romeToIso) ?? (viaggio ? null : ({ codice: "sede" } as const));
  if (!viaggio || problema)
    return (
      <Guscio prova={config.siteTest}>
        <div className="contenitore pagina">
          <div className="pagina__titolo">
            <h1>{tipo === "furgone" ? t("sito.ricerca.etichetta") : t("sito.prenota.cerca_t")}</h1>
            {problema ? <p role="alert">{testoProblema(problema, t, info.locale)}</p> : null}
          </div>
          <Ricerca config={config} tipo={tipo} iniziale={r} />
        </div>
      </Guscio>
    );

  const categorie = perTipo(config.categories, tipo);
  const categoria = r.cat ? (config.categories.find((c) => c.id === r.cat) ?? null) : null;
  // Senza auto scelta i passi dopo non hanno senso: si torna alla scelta.
  if (passo !== "auto" && !categoria)
    return (
      <Guscio prova={config.siteTest}>
        <Rimanda href={href("auto", { cat: undefined })} />
      </Guscio>
    );
  // Protezione obbligatoria e non ancora scelta: i passi dopo aspettano.
  if ((passo === "extra" || passo === "dati") && protezioneObbligatoria(config) && !protezioneScelta(config, r))
    return (
      <Guscio prova={config.siteTest}>
        <Rimanda href={href("protezione", { prot: undefined })} />
      </Guscio>
    );
  const fatti: Passo[] = categoria ? ["auto", "protezione", "extra"] : [];
  return (
    <Guscio prova={config.siteTest}>
      <Contenuto
        config={config}
        prezzi={prezzi}
        viaggio={viaggio}
        passo={passo}
        r={r}
        categorie={categorie}
        categoria={categoria}
        fatti={fatti}
        href={href}
        vai={vai}
        hrefRicerca={hrefRicerca}
      />
    </Guscio>
  );
}

function Guscio({ children, prova }: { children?: React.ReactNode; prova?: boolean | undefined }) {
  return (
    <main id="contenuto" tabIndex={-1}>
      {prova ? <NastroProva /> : null}
      {children}
    </main>
  );
}

/** Online non si può concludere: telefono della sede (di tutte, se non è ancora scelta) ed email. */
function SoloConLaSede({ telefoni }: { telefoni: { id: string; name: string; phone: string | null }[] }) {
  const { t } = useLingua();
  return (
    <div className="vuoto solo-sede">
      <h1>{t("sito.prenota.solo_sede_t")}</h1>
      <p>{t("sito.prenota.solo_sede_p")}</p>
      {telefoni.map((s) =>
        s.phone ? (
          <a key={s.id} className="btn btn--primario" href={hrefTelefono(s.phone)}>
            <Icona nome="tel" />
            <span>
              {s.name} <bdi dir="ltr">{s.phone}</bdi>
            </span>
          </a>
        ) : null,
      )}
      <a className="btn btn--contorno" href={`mailto:${company.email}`}>
        <bdi dir="ltr">{company.email}</bdi>
      </a>
    </div>
  );
}

/**
 * Pagina ripresa dalla memoria del browser (Indietro da Stripe o da un altro sito): torna com'era, con i prezzi di allora.
 * Quelli scaduti si richiedono.
 */
function useRicontrolla() {
  const qc = useQueryClient();
  useEffect(() => {
    const ripresa = (ev: PageTransitionEvent) => {
      if (ev.persisted) void qc.refetchQueries({ type: "active", stale: true }, { cancelRefetch: false });
    };
    window.addEventListener("pageshow", ripresa);
    return () => window.removeEventListener("pageshow", ripresa);
  }, [qc]);
}

type Trip = NonNullable<ReturnType<typeof viaggioDa>>["trip"];

function Contenuto({
  config,
  prezzi,
  viaggio,
  passo,
  r,
  categorie,
  categoria,
  fatti,
  href,
  vai,
  hrefRicerca,
}: {
  config: WConfig;
  prezzi: PrezziPagina | null;
  viaggio: Viaggio & { trip: Trip };
  passo: Passo;
  r: StatoRicerca;
  categorie: WCategory[];
  categoria: WCategory | null;
  fatti: Passo[];
  href: (p: Passo, c?: Partial<StatoRicerca>) => string;
  vai: (p: Passo, c?: Partial<StatoRicerca>, sostituisci?: boolean) => void;
  hrefRicerca: string;
}) {
  const { t, tp, lingua, info } = useLingua();
  const testoErrore = useTestoErrore();
  const quoteFn = useServerFn(werentQuote);
  const extra = useMemo(() => extraDaTesto(r.extra), [r.extra]);
  const [nascita, setNascita] = useState("");
  // (18/12/2026, come il modello) «Modifica» apre la ricerca qui sotto; una ricerca nuova la richiude.
  const [modifica, setModifica] = useState(false);
  const chiaveViaggio = `${r.da}|${r.a}|${r.dal}|${r.oraDal}|${r.al}|${r.oraAl}`;
  useEffect(() => setModifica(false), [chiaveViaggio]);
  // (revisione del 18/12/2026) La barra resta in vista scorrendo, il pannello no: all'apertura lo si porta in vista e il
  // fuoco va al primo campo; Esc lo chiude.
  const pannelloModifica = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!modifica) return;
    const el = pannelloModifica.current;
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.querySelector<HTMLElement>("select, input, button")?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModifica(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [modifica]);
  const nascitaValida = /^\d{4}-\d{2}-\d{2}$/.test(nascita) ? nascita : null;
  const [erroreCodice, setErroreCodice] = useState<string | null>(null);
  const valoriErrore = {
    ore: config.rules.minLeadHours,
    min: config.rules.driverAgeMin,
    max: config.rules.driverAgeMax,
    oltre: config.rules.driverAgeMax + 1,
  };

  // Blocco aperto da questa pagina: sta qui e non nel passo dei dati perché il suo posto è «occupato» solo per gli altri. Con
  // l'ultima auto il preventivo dice «non disponibile» a chi l'ha appena bloccata (revisione del 16/12/2026).
  const [tentativo, setTentativo] = useState<Tentativo | null>(null);
  const autoScelta = JSON.stringify([viaggio.trip, categoria?.id ?? null]);
  const bloccoSuo = tentativo?.auto === autoScelta;

  const protezioni = config.protections;
  const protezione = protezioneScelta(config, r);
  const [mancaProtezione, setMancaProtezione] = useState(false);
  const dopoProtezione = () => {
    if (protezione || !protezioneObbligatoria(config)) return vai("extra", { prot: protezione?.id });
    setMancaProtezione(true);
    document.querySelector<HTMLInputElement>(".prot input")?.focus();
  };
  useRicontrolla();

  const chiave = chiavePreventivo({
    trip: viaggio.trip,
    categoria: categoria?.id,
    protezione: protezione?.id,
    extra,
    nascita: nascitaValida,
    codice: r.codice,
    lingua,
    paga: r.paga,
  });
  const preventivo = useQuery({
    queryKey: chiave,
    ...partenza(prezzi, chiave, prezzi?.preventivo),
    enabled: Boolean(categoria) && passo !== "auto",
    queryFn: async (): Promise<WFullQuote> => {
      const dati = {
        ...viaggio.trip,
        lang: lingua,
        categoryId: categoria!.id,
        insurancePackageId: protezione?.id ?? null,
        extras: extra,
        driverBirthDate: nascitaValida,
        ...(r.paga === "ora" ? { payMode: "ora" as const } : {}),
      };
      if (r.codice) {
        const q = await quoteFn({ data: { ...dati, couponCode: r.codice } });
        if (q.ok) {
          setErroreCodice(null);
          return q.data;
        }
        if (q.code !== "invalid_coupon" && q.code !== "coupon_customer_limit") throw q;
        // Codice non valido: si dice accanto al campo e si mostra il prezzo senza codice.
        setErroreCodice(testoErrore(q.code, q.message));
        vai(passo, { codice: undefined }, true);
      }
      const q = await quoteFn({ data: dati });
      if (!q.ok) throw q;
      return q.data;
    },
    placeholderData: (prima) => prima,
    // Tornando sulla pagina i prezzi più vecchi di staleTime si ricontrollano (15/12/2026).
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    retry: 1,
  });
  const erroreQuote = preventivo.error ? erroreChiamata(preventivo.error) : null;
  const testoErroreQuote = erroreQuote
    ? testoErrore(erroreQuote.code ?? "error", erroreQuote.message, valoriErrore)
    : // Il gestionale dà il prezzo anche di un'auto esaurita (available: false): senza dirlo il bottone resta spento e basta.
      preventivo.data && !preventivo.data.available && !bloccoSuo
      ? t("sito.errori.not_available")
      : null;
  const totale = preventivo.data?.quote.totalCents ?? null;

  const tel = viaggio.ritiro.phone;
  const riepilogo = (
    <>
      <Riepilogo
        categoria={categoria}
        viaggio={viaggio}
        protezione={protezione}
        preventivo={preventivo.data}
        caricamento={preventivo.isFetching}
        errore={testoErroreQuote}
        onRiprova={erroreQuote ? () => void preventivo.refetch() : undefined}
      />
      {tel ? (
        <div className="aiuto-lato">
          <Icona nome="tel" />
          <p>
            <strong>{t("rendiPagina.serve_aiuto")}</strong> {t("rendiPagina.parla_con_la_sede_al")}{" "}
            <a href={hrefTelefono(tel)}>
              <bdi dir="ltr">{tel}</bdi>
            </a>
          </p>
        </div>
      ) : null}
    </>
  );

  return (
    <>
      <BarraPercorso
        viaggio={viaggio}
        passo={passo}
        fatti={fatti}
        hrefPasso={(p) => href(p)}
        hrefModifica={hrefRicerca}
        onModifica={() => setModifica((x) => !x)}
        modificaAperta={modifica}
        totale={passo === "auto" ? null : totale}
        onContinua={
          passo === "protezione"
            ? dopoProtezione
            : passo === "extra"
              ? () => vai("dati")
              : undefined
        }
      />
      {modifica ? (
        <div id="pannello-modifica" className="pannello-modifica" ref={pannelloModifica}>
          <div className="contenitore">
            <Ricerca config={config} tipo={r.tipo ?? "auto"} iniziale={r} schede={false} />
          </div>
        </div>
      ) : null}
      <div className="contenitore pagina">
        <PassoMobile passo={passo} />
        {/* Prenotazioni online spente: si dice già dalla scelta dell'auto; nel passo dei dati lo dice il modulo. */}
        {passo !== "dati" && !prenotabileOnline(config) ? (
          <div style={{ marginBottom: 16 }}>
            <Errore>{t("sito.errori.online_bookings_off")}</Errore>
          </div>
        ) : null}
        {passo === "auto" ? (
          <PassoAuto
            config={config}
            prezzi={prezzi}
            viaggio={viaggio}
            tipo={r.tipo ?? "auto"}
            categorie={categorie}
            scelta={r.cat}
            hrefRicerca={hrefRicerca}
            codice={r.codice}
            etaRicerca={r.eta}
            onScegli={(c, totaleCents) => {
              if (!config.siteTest) trackAddToCart(c.code, totaleCents);
              vai(protezioni.length ? "protezione" : "extra", { cat: c.id });
            }}
          />
        ) : passo === "protezione" ? (
          <div className="due-colonne">
            <PassoProtezione
              config={config}
              categoria={categoria!}
              giorni={preventivo.data?.quote.days ?? null}
              scelta={protezione?.id ?? null}
              onScegli={(id) => vai("protezione", { prot: id }, true)}
              manca={mancaProtezione && !protezione}
              onContinua={dopoProtezione}
            />
            <aside>{riepilogo}</aside>
          </div>
        ) : passo === "extra" ? (
          <div className="due-colonne">
            <PassoExtra
              config={config}
              categoria={categoria!}
              extra={extra}
              onCambia={(nuovi) => vai("extra", { extra: extraInTesto(nuovi) }, true)}
              onContinua={() => vai("dati")}
              // (revisione del 18/12/2026) Solo mentre arriva il prezzo di un'altra scelta: al ricontrollo dello stesso prezzo la scritta resta.
              righe={preventivo.isPlaceholderData ? undefined : preventivo.data?.quote.lines}
            />
            <aside>{riepilogo}</aside>
          </div>
        ) : (
          <div className="due-colonne">
            {/* (18/12/2026, come il modello) Sul telefono il riepilogo è sotto il modulo: in cima una riga con auto,
                giorni e totale, che porta al riepilogo. */}
            {categoria && totale != null ? (
              <a
                className="riepilogo-cima"
                href="#riepilogo"
                data-testid="riepilogo-cima"
                aria-busy={preventivo.isFetching || preventivo.isPlaceholderData}
              >
                <span className="sr">{t("paginaExtra.riepilogo")}: </span>
                <span>
                  <strong>{t("paginaDati.il_tuo_noleggio")}</strong>
                  <span>
                    {preventivo.data?.quote.days ? `${tp("plurale.giorni", preventivo.data.quote.days)} · ` : ""}
                    <bdi>{nomeModelli(categoria.exampleModels, t("o_simile")) ?? categoria.name}</bdi>
                  </span>
                </span>
                <strong>
                  <bdi>{euro(totale, info.locale)}</bdi>
                </strong>
              </a>
            ) : null}
            <PassoDati
              config={config}
              viaggio={viaggio}
              categoria={categoria!}
              protezione={protezione}
              extra={extra}
              r={r}
              nascita={nascita}
              setNascita={setNascita}
              preventivo={preventivo.data}
              tentativo={tentativo}
              setTentativo={setTentativo}
              autoScelta={autoScelta}
              erroreCodice={erroreCodice}
              onCodice={(c) => {
                setErroreCodice(null);
                vai("dati", { codice: c || undefined }, true);
              }}
              valoriErrore={valoriErrore}
              hrefAuto={href("auto")}
              preventivoInArrivo={preventivo.isFetching || preventivo.isPlaceholderData}
              onPaga={(m) => vai("dati", { paga: m === "ora" ? "ora" : undefined }, true)}
            />
            <aside>{riepilogo}</aside>
          </div>
        )}
      </div>
      {passo !== "auto" && totale != null ? (
        <div className="barra-basso">
          {passo === "dati" ? (
            // (18/12/2026, come il modello) All'ultimo passo il totale porta al riepilogo e il bottone prenota.
            <a className="barra-basso__totale" href="#riepilogo" aria-label={`${t("paginaExtra.riepilogo")}: ${t("barraBasso.totale")} ${euro(totale, info.locale)}`}>
              <small>{t("barraBasso.totale")}</small>
              <strong>{euro(totale, info.locale)}</strong>
            </a>
          ) : (
            <div>
              <small>{t("barraBasso.totale")}</small>
              <strong>{euro(totale, info.locale)}</strong>
            </div>
          )}
          {passo === "protezione" ? (
            <button
              type="button"
              className="btn btn--primario"
              onClick={dopoProtezione}
            >
              {t("barraPercorso.continua")}
            </button>
          ) : passo === "extra" ? (
            <button type="button" className="btn btn--primario" onClick={() => vai("dati")}>
              {t("barraPercorso.continua")}
            </button>
          ) : (
            <button type="submit" form="modulo-dati" className="btn btn--primario">
              <Icona nome="lucchetto" />
              {t("paginaDati.prenota")}
            </button>
          )}
        </div>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ passo 1: auto */

type Ordine = "prezzo" | "prezzo_alto" | "posti";

function PassoAuto({
  config,
  prezzi,
  viaggio,
  tipo,
  categorie,
  scelta,
  hrefRicerca,
  codice,
  etaRicerca,
  onScegli,
}: {
  /** Età della ricerca (inizio della fascia scelta): resta anche passando dai furgoni alle auto. */
  etaRicerca: number | undefined;
  /** Codice promo della ricerca: resta anche passando dai furgoni alle auto. */
  codice: string | undefined;
  config: WConfig;
  prezzi: PrezziPagina | null;
  viaggio: Viaggio & { trip: Trip };
  tipo: "auto" | "furgone";
  categorie: WCategory[];
  scelta: string | undefined;
  hrefRicerca: string;
  onScegli: (c: WCategory, totale: number | null) => void;
}) {
  const { t, lingua, info, percorso } = useLingua();
  const testoErrore = useTestoErrore();
  const searchFn = useServerFn(werentSearch);
  const giornoBreve = (iso: string) => new Intl.DateTimeFormat(info.locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  // Stessa ricerca, ma tra le auto: per chi cercava un furgone che non c'è.
  const hrefAuto = `${percorso("/prenota/auto")}?${new URLSearchParams({ da: viaggio.ritiro.code, ...(viaggio.riconsegna.code !== viaggio.ritiro.code ? { a: viaggio.riconsegna.code } : {}), dal: viaggio.trip.dateFrom, oraDal: viaggio.trip.timeFrom, al: viaggio.trip.dateTo, oraAl: viaggio.trip.timeTo, ...(codice ? { codice } : {}), ...(etaRicerca != null ? { eta: String(etaRicerca) } : {}) }).toString()}`;
  const valoriRegole = useMemo(() => valoriAiuto(config, info.locale), [config, info.locale]);
  const [soloAutomatico, setSoloAutomatico] = useState(false);
  // (19/12/2026, come il modello) Una scheda aperta alla volta; chi torna indietro ritrova aperta quella scelta.
  const [aperta, setAperta] = useState<string | null>(scelta ?? null);
  const [ordine, setOrdine] = useState<Ordine>("prezzo");
  const chiave = chiaveRicerca(viaggio.trip, lingua);
  const ricerca = useQuery({
    queryKey: chiave,
    ...partenza(prezzi, chiave, prezzi?.auto),
    queryFn: async () => {
      const q = await searchFn({ data: { ...viaggio.trip, lang: lingua } });
      if (!q.ok) throw q;
      return q.data.results;
    },
    refetchOnWindowFocus: true,
    staleTime: 60_000,
    retry: 1,
  });
  const righe = new Map((ricerca.data ?? []).map((x) => [x.categoryId, x]));
  const automatico = (c: WCategory) => Boolean(c.transmission?.toLowerCase().startsWith("auto"));
  const conRisposta = categorie.filter((c) => righe.has(c.id));
  const conAutomatico = conRisposta.filter(automatico).length;
  // (studio di design del 17/12/2026) «Tutte» da solo non serviva: il filtro c'è solo se divide davvero l'elenco, e si
  // toglie premendolo di nuovo.
  const filtroUtile = conAutomatico > 0 && conAutomatico < conRisposta.length;
  const elenco = conRisposta
    .filter((c) => !(soloAutomatico && filtroUtile) || automatico(c))
    .sort((a, b) => {
      const ra = righe.get(a.id)!;
      const rb = righe.get(b.id)!;
      // Le non disponibili in fondo.
      if (ra.available !== rb.available) return ra.available ? -1 : 1;
      if (ordine === "posti") return (b.seats ?? 0) - (a.seats ?? 0);
      const pa = ra.quote?.totalCents ?? Infinity;
      const pb = rb.quote?.totalCents ?? Infinity;
      return ordine === "prezzo" ? pa - pb : pb - pa;
    });
  const disponibili = categorie.filter((c) => righe.get(c.id)?.available);
  // Sede chiusa, fuori orario, durata minima: si dice il perché, non solo «prova con date vicine».
  const comune = disponibili.length ? null : motivoComune(categorie.flatMap((c) => righe.get(c.id) ?? []));
  const errore = ricerca.error ? erroreChiamata(ricerca.error) : null;
  const eta = frasiEta(valoriRegole)
    .map((k) => t(k, valoriTesto(valoriRegole)))
    .join(" ");

  return (
    <>
      <div className="pagina__titolo">
        <h1>
          {tipo === "furgone"
            ? t("paginaAuto.i_furgoni_per_le_tue")
            : t("paginaAuto.le_auto_per_le_tue")}
        </h1>
      </div>
      <ul className="vantaggi-riga">
        <li>
          <Icona nome="check" />
          {t("paginaAuto.prezzo_totale_prima_di_confermare")}
        </li>
        {/* (18/12/2026, come il modello) Le ore sono quelle del gestionale, mai scritte nel testo. */}
        {mostraAnnulloGratis(config.rules.cancellationNoticeHours, annulloScaduto(valoriRegole, romeToIso(viaggio.trip.dateFrom, viaggio.trip.timeFrom), Date.now())) ? (
          <li>
            <Icona nome="check" />
            {t("paginaAuto.cancellazione_gratuita_fino_a", { ore: config.rules.cancellationNoticeHours })}
          </li>
        ) : null}
        <li>
          <Icona nome="lucchetto" />
          {t("sito.prenota.pagamento_sicuro")}
        </li>
      </ul>
      {/* (controllo di qualità del 16/12/2026, n. 5) Età e supplemento detti prima di scegliere, non all'ultimo passo. */}
      <p className="nota-piccola nota-eta">{eta}</p>
      {/* (studio di design del 17/12/2026) Sul telefono erano quattro righe sopra le auto: una riga sola, con i limiti già scritti, che si apre. */}
      <details className="nota-piccola nota-eta nota-eta--stretta">
        <summary>
          {t(valoriRegole.min !== undefined && valoriRegole.max !== undefined ? "sito.prenota.eta_riga" : "sito.prenota.eta_riga_senza", valoriTesto(valoriRegole))}
          <Icona nome="giu" />
        </summary>
        <p>{eta}</p>
      </details>
      {errore && ricerca.data ? (
        // Ricontrollo non riuscito: l'elenco resta da guardare, ma non si sceglie su prezzi non verificati.
        <Errore
          azioni={
            <>
              <button type="button" className="btn btn--primario btn--piccolo" disabled={ricerca.isFetching} onClick={() => void ricerca.refetch()}>
                {t("sito.prenota.riprova")}
              </button>
              <a className="btn btn--contorno btn--piccolo" href={hrefRicerca}>
                {t("paginaAuto.cambia_date")}
              </a>
            </>
          }
        >
          {t("sito.prenota.non_ricontrollati")}
        </Errore>
      ) : null}
      {errore && !ricerca.data ? (
        <Errore
          azioni={
            <>
              {/* (controllo di qualità del 16/12/2026, n. 8) Rete caduta o gestionale lento: si riprova senza rifare la ricerca. */}
              <button type="button" className="btn btn--primario btn--piccolo" disabled={ricerca.isFetching} onClick={() => void ricerca.refetch()}>
                {t("sito.prenota.riprova")}
              </button>
              <a className="btn btn--contorno btn--piccolo" href={hrefRicerca}>
                {t("paginaAuto.cambia_date")}
              </a>
            </>
          }
        >
          {testoErrore(errore.code ?? "error", errore.message, {
            ore: config.rules.minLeadHours,
            min: config.rules.driverAgeMin,
            max: config.rules.driverAgeMax,
          })}
        </Errore>
      ) : ricerca.isLoading ? (
        <Sagome tipo={tipo} />
      ) : disponibili.length === 0 ? (
        <div className="vuoto">
          <h2>
            {tipo === "furgone"
              ? t("paginaAuto.nessun_furgone_disponibile")
              : t("paginaAuto.nessuna_auto_disponibile")}
          </h2>
          <p>{comune ? t(comune.chiave, comune.valori) : t("paginaAuto.prova_con_date_vicine_oppure")}</p>
          {/* (18/12/2026, come il modello) Oltre a «Cambia date»: le auto per chi cercava un furgone e WhatsApp della
              sede con il messaggio già scritto (sede e date della ricerca, nessun dato personale). */}
          <div className="vuoto__azioni">
            <a className="btn btn--primario" href={hrefRicerca}>
              {t("paginaAuto.cambia_date")}
            </a>
            {tipo === "furgone" ? (
              <a className="btn btn--contorno" href={hrefAuto}>
                {t("paginaAuto.guarda_le_auto")}
              </a>
            ) : null}
            <a
              className="btn btn--contorno"
              data-branch={viaggio.ritiro.code}
              href={hrefWhatsappSede(
                whatsappSede(viaggio.ritiro),
                company.whatsapp,
                t(tipo === "furgone" ? "sito.prenota.wa_nessun_furgone" : "sito.prenota.wa_nessuna_auto", {
                  sede: viaggio.ritiro.name,
                  dal: giornoBreve(viaggio.trip.dateFrom),
                  al: giornoBreve(viaggio.trip.dateTo),
                }),
              )}
              target="_blank"
              rel="noreferrer"
            >
              <Icona nome="wa" />
              {t("sito.prenota.chiedi_wa")}
            </a>
          </div>
        </div>
      ) : (
        <>
          <div className="filtri" role="group" aria-label={t("paginaAuto.filtri")}>
            {filtroUtile ? (
              <button
                type="button"
                className="chip"
                aria-pressed={soloAutomatico}
                onClick={() => setSoloAutomatico((v) => !v)}
              >
                {t("paginaAuto.automatico")} <span className="conta">{conAutomatico}</span>
              </button>
            ) : null}
            <label className="filtri__ordina">
              <span>{t("paginaAuto.ordina_per")}</span>
              <select value={ordine} onChange={(e) => setOrdine(e.target.value as Ordine)}>
                <option value="prezzo">{t("paginaAuto.prezzo_piu_basso")}</option>
                <option value="prezzo_alto">{t("paginaAuto.prezzo_piu_alto")}</option>
                <option value="posti">{t("paginaAuto.piu_posti")}</option>
              </select>
            </label>
          </div>
          {elenco.length === 0 ? (
            <div className="vuoto">
              <p>{t("paginaAuto.nessuna_auto_con_questi_filtri")}</p>
              <button
                type="button"
                className="btn btn--contorno"
                onClick={() => setSoloAutomatico(false)}
              >
                {t("paginaAuto.togli_i_filtri")}
              </button>
            </div>
          ) : (
            <ul className="elenco-auto">
              {elenco.map((c, i) => (
                <li key={c.id}>
                  <SchedaAuto
                    categoria={c}
                    riga={righe.get(c.id)}
                    scelta={c.id === scelta}
                    ferma={Boolean(errore)}
                    pigra={i > 2}
                    aperta={c.id === aperta}
                    onApri={() => setAperta((a) => (a === c.id ? null : c.id))}
                    onScegli={() => onScegli(c, righe.get(c.id)?.quote?.totalCents ?? null)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ passo 2: protezione */

function PassoProtezione({
  config,
  categoria,
  giorni,
  scelta,
  manca,
  onScegli,
  onContinua,
}: {
  config: WConfig;
  categoria: WCategory;
  giorni: number | null;
  scelta: string | null;
  /** Ha premuto «Continua» senza scegliere, e la scelta è obbligatoria. */
  manca: boolean;
  onScegli: (id: string) => void;
  onContinua: () => void;
}) {
  const { t, lingua, info } = useLingua();
  const nome = useId();
  const voci = config.protections.map((p) => {
    const perCat = p.byCategory?.find((b) => b.categoryId === categoria.id);
    return {
      p,
      giorno: perCat?.dailyPriceCents ?? p.dailyPriceCents,
      cauzione:
        perCat?.depositCents ?? p.depositByCategory[categoria.id] ?? categoria.depositCents ?? null,
    };
  });
  return (
    <div>
      <div className="pagina__titolo">
        <h1>{t("paginaProtezione.scegli_la_protezione")}</h1>
        <p>
          {categoria.isCommercial
            ? t("paginaProtezione.la_franchigia_e_quanto_paghi")
            : t("paginaProtezione.la_franchigia_e_quanto_paghi_2")}
        </p>
      </div>
      {/* Sopra le schede: «Continua» riporta alla prima, e sul telefono in fondo non si vedrebbe. */}
      {manca ? (
        <p className="campo__errore" role="alert" style={{ marginBottom: 12 }}>
          {t("sito.prenota.scegli_protezione")}
        </p>
      ) : null}
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="sr">{t("paginaProtezione.scegli_la_protezione")}</legend>
        <div className={`protezioni${voci.length > 2 ? " protezioni--molte" : ""}`}>
          {voci.map(({ p, giorno, cauzione }) => (
            <label key={p.id} className="prot">
              <input
                type="radio"
                name={nome}
                value={p.id}
                checked={scelta === p.id}
                onChange={() => onScegli(p.id)}
              />
              <span className="prot__testa">
                <span className="prot__riga">
                  <span className="prot__nome">{nomeProtezione(p, lingua, t)}</span>
                  <span className="prot__tondo" aria-hidden="true" />
                </span>
                {p.recommended ? (
                  <span className="badge-consigliata">{t("paginaProtezione.consigliata")}</span>
                ) : null}
                <span className="prot__prezzo">
                  {giorno > 0 ? (
                    <>
                      <strong>{euro(giorno, info.locale)}</strong> / {t("paginaProtezione.giorno")}
                      {giorni ? (
                        <span>
                          {euro(giorno * giorni, info.locale)} {t("paginaProtezione.in_tutto")}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {/* (prova da cliente del 16/12/2026, n. 1) Non «Inclusa»: accanto a «Nessuna protezione» sembrava che una ci fosse. */}
                      <strong>{euro(0, info.locale)}</strong>
                      <span>{t("paginaProtezione.nessun_costo_in_piu")}</span>
                    </>
                  )}
                </span>
              </span>
              <span className="prot__corpo">
                {p.description ? <p>{p.description}</p> : null}
                <dl className="prot__cifre">
                  {cauzione != null ? (
                    <>
                      <dt>{t("paginaProtezione.cauzione")}</dt>
                      <dd>{euro(cauzione, info.locale)}</dd>
                    </>
                  ) : null}
                </dl>
                {p.coveredDamages?.length ? (
                  <ul className="elenco-spunte">
                    {p.coveredDamages.map((d) => (
                      <li key={d}>
                        <Icona nome="check" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {/* (18/12/2026, come il modello) Gli esclusi in elenco con la croce, sotto i coperti: le schede si confrontano. */}
                {p.excludedDamages?.length ? (
                  <ul className="elenco-spunte elenco-spunte--no" data-testid="prot-esclusi">
                    {p.excludedDamages.map((d) => (
                      <li key={d}>
                        <Icona nome="x" />
                        <span>
                          <span className="sr">{t("sito.prenota.esclusi")}: </span>
                          {d}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {/* (decisione del responsabile del 16/12/2026) Né gli importi per categoria né la nota del tariffario, che è interna
                    («fascia 2»): solo il testo scritto per il cliente (gestionale 1.0.271); se non c'è, si dice in sede. */}
                <p className="prot__franchigia">
                  <strong>{t("sito.prenota.franchigia")}:</strong> <bdi>{franchigiaPerCliente(p, lingua, t) ?? t("sito.prenota.franchigia_in_sede")}</bdi>
                </p>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="nota-piccola" style={{ marginTop: 12 }}>
        {t("paginaProtezione.la_cauzione_viene_bloccata_sulla")}{" "}
        {/* (controllo di qualità del 16/12/2026, n. 4) Prepagate escluse: detto qui, non scoperto al banco. */}
        {t("sito.aiuto_art.carte.3")}
      </p>
      <div className="azioni-passo">
        <button type="button" className="btn btn--primario btn--grande" onClick={onContinua}>
          {t("paginaProtezione.continua")}
          <Icona nome="freccia" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ passo 3: extra */

function PassoExtra({
  config,
  categoria,
  extra,
  onCambia,
  onContinua,
  righe,
}: {
  config: WConfig;
  categoria: WCategory;
  extra: { extraId: string; quantity: number }[];
  onCambia: (e: { extraId: string; quantity: number }[]) => void;
  onContinua: () => void;
  /** (18/12/2026, come il modello) Righe del preventivo aggiornato: da qui «Aggiunto: … in tutto». Vuote solo mentre arriva il prezzo di un'altra scelta. */
  righe?: WFullQuote["quote"]["lines"] | undefined;
}) {
  const { t, tp, info, lingua } = useLingua();
  const q = (id: string) => extra.find((e) => e.extraId === id)?.quantity ?? 0;
  const inTutto = (code: string) => totaleExtraDaRighe(righe, code);
  const imposta = (id: string, n: number, max: number) =>
    onCambia([
      ...extra.filter((e) => e.extraId !== id),
      { extraId: id, quantity: Math.max(0, Math.min(max, n)) },
    ]);
  return (
    <div>
      <div className="pagina__titolo">
        <h1>{t("paginaExtra.personalizza_il_noleggio")}</h1>
        <p>{t("sito.prenota.extra_sotto")}</p>
      </div>
      {config.extras.length === 0 ? (
        <p className="avviso-riga">{t("sito.prenota.nessun_extra")}</p>
      ) : (
        <ul className="extra-elenco">
          {config.extras.map((x) => {
            const n = q(x.id);
            const max = massimoExtra(x);
            const nomeX = nomeExtra(x, lingua, t);
            return (
              <li key={x.id} className={`extra-riga${n > 0 ? " extra-riga--attiva" : ""}`}>
                <span className="extra-riga__ic" aria-hidden="true">
                  <Icona nome={iconaExtra(x.code)} />
                </span>
                <span className="extra-riga__testo">
                  <strong>{nomeX}</strong>
                  <span>
                    {euro(prezzoExtra(x, categoria), info.locale)} /{" "}
                    {x.pricing === "giorno" ? t("extraRiga.giorno") : t("extraRiga.noleggio")}
                    {limitiExtra(x).map((l) => (
                      <small key={l.chiave} className="extra-riga__limite">
                        {t(l.chiave, {
                          giorni: l.giorni ? tp("plurale.giorni", l.giorni) : "",
                          importo: l.centesimi ? euro(l.centesimi, info.locale) : "",
                        })}
                      </small>
                    ))}
                  </span>
                  {/* (revisione del 18/12/2026) Sempre nella pagina, vuota finché non c'è niente da dire: una zona che
                      nasce già piena i lettori di schermo non la leggono. */}
                  <span className="extra-riga__aggiunto" data-testid="extra-aggiunto" aria-live="polite">
                    {n > 0 && inTutto(x.code) != null ? (
                      <>
                        {t("extraRiga.aggiunto")}: <bdi>{t("extraRiga.in_tutto", { euro: euro(inTutto(x.code)!, info.locale) })}</bdi>
                      </>
                    ) : null}
                  </span>
                </span>
                {/* (19/12/2026, come il modello) Un extra che si prende una volta sola (guidatore aggiuntivo, un servizio):
                    un bottone «Aggiungi / Togli» al posto del contatore, che con un massimo di 1 confonde. */}
                {max === 1 ? (
                  <button
                    type="button"
                    className={`btn btn--piccolo extra-riga__scelta ${n > 0 ? "btn--scuro" : "btn--contorno"}`}
                    data-testid="extra-piu"
                    aria-label={`${t(n > 0 ? "extraRiga.togli" : "extraRiga.aggiungi")} ${nomeX}`}
                    onClick={() => imposta(x.id, n > 0 ? 0 : 1, max)}
                  >
                    {t(n > 0 ? "extraRiga.togli" : "extraRiga.aggiungi")}
                  </button>
                ) : null}
                <span className="quantita" hidden={max === 1}>
                  <button
                    type="button"
                    onClick={() => imposta(x.id, n - 1, max)}
                    disabled={n === 0}
                    aria-label={`${t("extraRiga.togli")} ${nomeX}`}
                  >
                    <Icona nome="meno" />
                  </button>
                  <output aria-live="polite" aria-label={nomeX}>
                    {n}
                  </output>
                  <button
                    type="button"
                    onClick={() => imposta(x.id, n + 1, max)}
                    disabled={n >= max}
                    data-testid={max === 1 ? undefined : "extra-piu"}
                    aria-label={`${t("extraRiga.aggiungi")} ${nomeX}`}
                  >
                    <Icona nome="piu" />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="azioni-passo">
        <button type="button" className="btn btn--primario btn--grande" onClick={onContinua}>
          {t("paginaExtra.continua")}
          <Icona nome="freccia" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ passo 4: dati e pagamento */

/** Blocco già aperto: con che chiave, quali dati e per quale auto e date. */
type Tentativo = { h: string; t: string; scadenza: string; chiave: string; firma: string; auto: string };

function PassoDati({
  config,
  viaggio,
  categoria,
  protezione,
  extra,
  r,
  nascita,
  setNascita,
  preventivo,
  tentativo,
  setTentativo,
  autoScelta,
  erroreCodice,
  onCodice,
  valoriErrore,
  hrefAuto,
  onPaga,
  preventivoInArrivo,
}: {
  /** (gestionale 1.0.285) Scelta fra «paga tutto ora» e acconto: cambia l'indirizzo e quindi il preventivo. */
  onPaga: (modo: "ora" | "acconto") => void;
  /** Il preventivo mostrato è ancora quello di prima (si sta ricaricando): non si prenota su cifre vecchie. */
  preventivoInArrivo: boolean;
  config: WConfig;
  viaggio: Viaggio & { trip: Trip };
  categoria: WCategory;
  protezione: WProtection | null;
  extra: { extraId: string; quantity: number }[];
  r: StatoRicerca;
  nascita: string;
  setNascita: (v: string) => void;
  preventivo: WFullQuote | undefined;
  tentativo: Tentativo | null;
  setTentativo: (x: Tentativo | null) => void;
  autoScelta: string;
  erroreCodice: string | null;
  onCodice: (c: string) => void;
  valoriErrore: Record<string, number>;
  hrefAuto: string;
}) {
  const { t, lingua, info, percorso } = useLingua();
  const testoErrore = useTestoErrore();
  const bookFn = useServerFn(werentBook);
  const bloccoFn = useServerFn(werentHold);
  const chiudiFn = useServerFn(werentHoldCancel);
  const id = useId();
  const [cliente, setCliente] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const [volo, setVolo] = useState("");
  const [note, setNote] = useState("");
  const [termini, setTermini] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [trappola, setTrappola] = useState("");
  const [codice, setCodice] = useState(r.codice ?? "");
  const [gettone, setGettone] = useState<string | null>(null);
  const [giroTurnstile, setGiroTurnstile] = useState(0);
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const misurato = useRef(false);
  const online = prenotabileOnline(config);
  const siteKey = config.turnstileSiteKey ?? null;
  // (controllo di qualità del 16/12/2026, n. 3 e 4) Regole di annullo e carta per la cauzione sopra il bottone di
  // pagamento, con i numeri delle regole del gestionale: prima si leggevano solo nel centro aiuto.
  const valoriRegole = useMemo(() => valoriAiuto(config, info.locale), [config, info.locale]);
  const cauzione = preventivo?.depositCents ?? null;
  const frasiPagamento = frasiPrimaDiPagare(
    valoriRegole,
    cauzione !== 0,
    annulloScaduto(valoriRegole, romeToIso(viaggio.trip.dateFrom, viaggio.trip.timeFrom), Date.now()),
  );
  // Il suo blocco tiene già il posto: si può andare avanti anche se per gli altri l'auto è esaurita.
  const prenotabile = Boolean(preventivo && (preventivo.available || tentativo?.auto === autoScelta));

  useEffect(() => {
    if (misurato.current || config.siteTest) return;
    misurato.current = true;
    trackBeginCheckout("werent", viaggio.ritiro.code);
  }, [config.siteTest, viaggio.ritiro.code]);
  // Tornando indietro dalla pagina di pagamento il browser può riproporre la pagina com'era: si riaccende il bottone e
  // si rifà solo la verifica antispam (il gettone vale una volta).
  useEffect(() => {
    const indietro = (ev: PageTransitionEvent) => {
      if (!ev.persisted) return;
      setOccupato(false);
      setGettone(null);
      setGiroTurnstile((n) => n + 1);
    };
    window.addEventListener("pageshow", indietro);
    return () => window.removeEventListener("pageshow", indietro);
  }, []);

  const nascitaScritta = /^\d{4}-\d{2}-\d{2}$/.test(nascita);
  const etaFuori = nascitaScritta ? problemaEta(nascita, viaggio.trip.dateFrom, viaggio.trip.dateTo, config.rules) : null;
  const errori = {
    firstName: !cliente.firstName.trim(),
    lastName: !cliente.lastName.trim(),
    email: !/^\S+@\S+\.\S+$/.test(cliente.email.trim()),
    phone: cliente.phone.replace(/\D/g, "").length < 6,
    nascita: !nascitaScritta || etaFuori !== null,
    termini: !termini,
    privacy: !privacy,
    turnstile: Boolean(siteKey) && !gettone,
  };
  const valido = !Object.values(errori).some(Boolean);
  // (controllo di qualità del 16/12/2026, n. 15) Il messaggio «Controlla i campi evidenziati» solo se c'è davvero un
  // campo sbagliato: se manca soltanto la verifica antispam si mostra solo il suo avviso.
  const campoSbagliato = Object.entries(errori).some(([k, v]) => k !== "turnstile" && v);
  const mostra = (k: keyof typeof errori) => prova && errori[k];

  const scelte = scelteDiPagamento(preventivo);
  // (revisione del 18/12/2026) Finché il preventivo non è quello della scelta fatta, il totale mostrato non è quello
  // che si pagherebbe: «Prenota» aspetta.
  const sceltaInArrivo = (preventivo?.payMode === "ora") !== (r.paga === "ora") && (preventivoInArrivo || Boolean(scelte));
  // «Paga tutto ora» rimasto nell'indirizzo ma senza più sconto (codice promo più conveniente, sconto spento): si torna
  // all'acconto, altrimenti il cliente pagherebbe tutto subito senza vantaggio e senza poter scegliere.
  const oraSenzaVantaggio = r.paga === "ora" && Boolean(preventivo) && !preventivoInArrivo && !scelte && (!preventivo?.payModes || Boolean(preventivo.payModes.acconto));
  useEffect(() => {
    if (oraSenzaVantaggio) onPaga("acconto");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oraSenzaVantaggio]);
  const invia = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Il bottone della barra in basso (telefono) non si spegne durante l'invio: un secondo tocco non fa niente.
    if (occupato) return;
    setProva(true);
    setErrore(null);
    // Campi mancanti: il messaggio lo mostra la pagina finché restano (sotto, `prova && campoSbagliato`), e il fuoco va
    // sul primo campo sbagliato (controllo di qualità del 16/12/2026, n. 14).
    if (!valido) fuocoSulPrimoErrore(e.currentTarget);
    if (!valido || !online || !prenotabile || sceltaInArrivo || oraSenzaVantaggio) return;
    // Codice promo scritto ma non applicato: lo si applica e si chiede di ricontrollare il totale.
    if (codice.trim() !== (r.codice ?? "")) {
      onCodice(codice.trim());
      setErrore(t("sito.prenota.codice_applicato"));
      return;
    }
    setOccupato(true);
    const dati = {
      ...viaggio.trip,
      lang: lingua,
      categoryId: categoria.id,
      insurancePackageId: protezione?.id ?? null,
      extras: extra,
      couponCode: r.codice ?? null,
      // (gestionale 1.0.285) «Paga tutto ora» solo se il preventivo mostrato era davvero in quel modo.
      ...(preventivo?.payMode === "ora" && r.paga === "ora" ? { payMode: "ora" as const } : {}),
      driverBirthDate: nascita,
      customer: {
        firstName: cliente.firstName.trim(),
        lastName: cliente.lastName.trim(),
        email: cliente.email.trim(),
        phone: cliente.phone.trim(),
      },
      flightNumber: volo.trim() || null,
      notes: note.trim() || null,
      acceptTerms: true as const,
      acceptPrivacy: true as const,
      marketingConsent: marketing,
      ...attribuzionePrenotazione(),
    };
    const firma = JSON.stringify(dati);
    // Una chiave per tentativo; resta la stessa finché i dati inviati non cambiano (terza revisione del 28/11): chi torna dal
    // pagamento e ripreme ritrova la stessa pagina di pagamento.
    let chiave = `web-${crypto.randomUUID()}`;
    if (tentativo) {
      const gettoneBlocco = { h: tentativo.h, t: tentativo.t };
      const vista = await bloccoFn({ data: gettoneBlocco }).catch(() => null);
      let che = dopoIlRitorno(vista?.ok ? vista.data : null, tentativo.scadenza);
      // Dati cambiati: il blocco di prima si libera, altrimenti con l'ultima auto occuperebbe il posto a lui stesso.
      if (che === "chiudi" || (che === "stessa" && firma !== tentativo.firma)) {
        const chiuso = await chiudiFn({ data: gettoneBlocco }).catch(() => null);
        // Rifiutata: magari l'ha appena chiuso il gestionale da solo. Si rilegge.
        const dopo = chiuso?.ok ? chiuso.data.hold : await bloccoFn({ data: gettoneBlocco }).then((x) => (x.ok ? x.data : null), () => null);
        che = dopoLaChiusura(dopo?.state);
      }
      // Già pagato, o forse pagato: l'esito, anche se nel frattempo ha cambiato i dati.
      if (che === "esito") {
        window.location.href = `${percorso("/prenotazione/esito")}?h=${encodeURIComponent(tentativo.h)}&t=${encodeURIComponent(tentativo.t)}`;
        return;
      }
      if (che === "stessa") chiave = tentativo.chiave;
    }
    const esito = await bookFn({
      data: {
        ...dati,
        turnstileToken: gettone,
        website: trappola || null,
        idempotencyKey: chiave,
      },
    }).catch((err: unknown) => ({ ok: false as const, message: undefined, ...erroreChiamata(err) }));
    if (!esito.ok) {
      setOccupato(false);
      setErrore(esito.code === "pay_now_off" ? t("sito.prenota.paga_ora_spento") : testoErrore(esito.code, esito.message, valoriErrore));
      // (gestionale 1.0.285) Sconto spento nel frattempo: si torna all'acconto e il preventivo si ricarica da solo.
      if (esito.code === "pay_now_off") onPaga("acconto");
      // Il gestionale ricorda anche le risposte di errore: il tentativo dopo ha una chiave nuova e un gettone nuovo.
      // Stava riprendendo lo stesso blocco (es. rete caduta): resta quello, la sua pagina di Stripe si può ancora pagare.
      if (chiave !== tentativo?.chiave) setTentativo(null);
      setGettone(null);
      setGiroTurnstile((n) => n + 1);
      if (esito.code === "invalid_coupon" || esito.code === "coupon_customer_limit") {
        setCodice("");
        onCodice("");
      }
      return;
    }
    setTentativo({ h: esito.data.holdId, t: esito.data.holdToken, scadenza: esito.data.expiresAt, chiave, firma, auto: autoScelta });
    // (18/12/2026, A2) Per l'evento di acquisto della pagina di esito: sede, tipo, pagamento e mezzo. Nessun dato personale.
    ricordaAcquisto(esito.data.holdId, {
      sede: viaggio.ritiro.code.toUpperCase(),
      tipo: categoria.isCommercial ? "furgone" : "auto",
      pagamento: esito.data.payNow.full ? "ora" : "al ritiro",
      categoria: categoria.code,
      modello: categoria.exampleModels ?? categoria.name,
    });
    if (!safeCheckoutUrl(esito.data.checkout.url)) {
      setOccupato(false);
      setErrore(t("sito.errori.payments_unavailable"));
      return;
    }
    try {
      // Per l'esito: l'indirizzo di ritorno del gestionale non ha la lingua (nessun dato personale).
      sessionStorage.setItem(CHIAVE_LINGUA_ESITO, lingua);
    } catch {
      /* navigazione privata: l'esito resta in italiano */
    }
    window.location.href = esito.data.checkout.url;
  };

  const campo = (
    k: "firstName" | "lastName" | "email" | "phone",
    etichetta: string,
    tipo: string,
    auto: string,
    aiuto?: string,
  ) => (
    <div className="campo">
      <label htmlFor={`${id}-${k}`}>{etichetta}</label>
      <input
        id={`${id}-${k}`}
        type={tipo}
        autoComplete={auto}
        value={cliente[k]}
        maxLength={k === "email" ? 200 : 80}
        required
        aria-invalid={mostra(k) || undefined}
        aria-describedby={descrittoDa(mostra(k) && `${id}-${k}-errore`, aiuto && `${id}-${k}-aiuto`)}
        onChange={(e) => setCliente({ ...cliente, [k]: e.target.value })}
      />
      {mostra(k) ? <ErroreCampo id={`${id}-${k}-errore`} tipo={k === "email" && cliente.email.trim() ? "email" : "vuoto"} /> : null}
      {aiuto ? (
        <span className="campo__aiuto" id={`${id}-${k}-aiuto`}>
          {aiuto}
        </span>
      ) : null}
    </div>
  );

  return (
    <form id="modulo-dati" onSubmit={invia} noValidate aria-describedby={errore ? `${id}-errore` : undefined}>
      <div className="pagina__titolo">
        <h1>{t("paginaDati.i_tuoi_dati")}</h1>
      </div>
      {!online ? (
        <div style={{ marginBottom: 16 }}>
          <Errore>{t("sito.errori.online_bookings_off")}</Errore>
        </div>
      ) : null}
      <section className="blocco" aria-labelledby={`${id}-t1`}>
        <div className="blocco__testa">
          <span className="carta__ic" aria-hidden="true">
            <Icona nome="patente" />
          </span>
          <div>
            <h2 id={`${id}-t1`}>{t("paginaDati.conducente_principale")}</h2>
            <p>{t("paginaDati.come_sulla_patente")}</p>
          </div>
        </div>
        <div className="campi campi--2">
          {campo("firstName", t("paginaDati.nome"), "text", "given-name")}
          {campo("lastName", t("paginaDati.cognome"), "text", "family-name")}
          {campo(
            "email",
            t("sito.prenota.email"),
            "email",
            "email",
            t("paginaDati.qui_ti_mandiamo_la_conferma"),
          )}
          {campo("phone", t("paginaDati.cellulare"), "tel", "tel")}
          <div className="campo">
            <label htmlFor={`${id}-nascita`}>{t("sito.prenota.nascita")}</label>
            <input
              id={`${id}-nascita`}
              type="date"
              autoComplete="bday"
              value={nascita}
              max={viaggio.trip.dateFrom}
              required
              aria-invalid={mostra("nascita") || undefined}
              aria-describedby={descrittoDa(mostra("nascita") && !nascitaScritta && `${id}-nascita-errore`, `${id}-nascita-aiuto`)}
              onChange={(e) => setNascita(e.target.value)}
            />
            {mostra("nascita") && !nascitaScritta ? <ErroreCampo id={`${id}-nascita-errore`} tipo="vuoto" /> : null}
            <span
              className={etaFuori ? "campo__errore" : "campo__aiuto"}
              id={`${id}-nascita-aiuto`}
            >
              {etaFuori
                ? t(etaFuori === "riconsegna" ? "sito.prenota.eta_riconsegna" : "sito.errori.driver_age", valoriErrore)
                : // (controllo di qualità del 16/12/2026, n. 5) Con l'età ammessa anche il possibile supplemento.
                  `${t("sito.prenota.nascita_aiuto", valoriErrore)} ${t("sito.aiuto_art.eta.1")}`}
            </span>
          </div>
          {viaggio.ritiro.showFlightDetails !== false ? (
            <div className="campo">
              <label htmlFor={`${id}-volo`}>{t("paginaDati.numero_del_volo")}</label>
              <input
                id={`${id}-volo`}
                value={volo}
                maxLength={20}
                onChange={(e) => setVolo(e.target.value)}
                aria-describedby={`${id}-volo-aiuto`}
              />
              <span className="campo__aiuto" id={`${id}-volo-aiuto`}>
                {/* (controllo di qualità del 16/12/2026, n. 12) Nessuna promessa di seguire il volo: si chiede di avvisare. */}
                {t("sito.prenota.volo_aiuto")}
              </span>
            </div>
          ) : null}
        </div>
        <div className="campo">
          <label htmlFor={`${id}-note`}>{t("sito.prenota.note")}</label>
          <textarea
            id={`${id}-note`}
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        {/* Campo trappola: invisibile alle persone, un nome che i gestori di password non compilano. */}
        <div className="trappola" aria-hidden="true">
          <label htmlFor={`${id}-sito`}>Sito</label>
          <input
            id={`${id}-sito`}
            name="werent_hp_url"
            tabIndex={-1}
            autoComplete="off"
            value={trappola}
            onChange={(e) => setTrappola(e.target.value)}
          />
        </div>
      </section>

      <section className="blocco" aria-labelledby={`${id}-t2`}>
        <div className="blocco__testa">
          <span className="carta__ic" aria-hidden="true">
            <Icona nome="euro" />
          </span>
          <div>
            <h2 id={`${id}-t2`}>{t("paginaDati.pagamento")}</h2>
            <p>{t("sito.prenota.pagamento_sotto")}</p>
          </div>
        </div>
        <div className="campo">
          <label htmlFor={`${id}-codice`}>{t("sito.ricerca.codice_promo")}</label>
          <span className="campo__riga">
            <input
              id={`${id}-codice`}
              value={codice}
              maxLength={40}
              autoComplete="off"
              aria-invalid={erroreCodice ? true : undefined}
              aria-describedby={`${id}-codice-esito`}
              onChange={(e) => setCodice(e.target.value)}
            />
            <button
              type="button"
              className="btn btn--contorno"
              onClick={() => onCodice(codice.trim())}
            >
              {t("sito.prenota.applica")}
            </button>
          </span>
          <span
            id={`${id}-codice-esito`}
            className={erroreCodice ? "campo__errore" : "campo__aiuto"}
            aria-live="polite"
          >
            {erroreCodice ?? (r.codice ? t("sito.prenota.codice_ok", { codice: r.codice }) : "")}
          </span>
        </div>
        {/* (gestionale 1.0.285, come il modello) La scelta c'è solo se il gestionale ha lo sconto acceso, se si può ancora
            pagare l'acconto e se lo sconto è davvero il più conveniente: altrimenti le due cifre sarebbero uguali. */}
        {scelte ? (
          <fieldset className="modi-pagamento">
            <legend>{t("sito.prenota.paga_titolo")}</legend>
            <label className="modo">
              <input type="radio" name="modo-pagamento" checked={r.paga === "ora"} onChange={() => onPaga("ora")} />
              <span className="modo__testa">
                <strong>{t("sito.prenota.paga_ora_t")}</strong>
                <strong>{euro(scelte.ora.totalCents, info.locale)}</strong>
              </span>
              <small>
                {t("sito.prenota.paga_ora_p", {
                  pct: scelte.ora.discountPct.toLocaleString(info.locale),
                  risparmio: euro(scelte.ora.discountCents, info.locale),
                })}
              </small>
            </label>
            <label className="modo">
              <input type="radio" name="modo-pagamento" checked={r.paga !== "ora"} onChange={() => onPaga("acconto")} />
              <span className="modo__testa">
                <strong>{t("sito.prenota.paga_acconto_t")}</strong>
                <strong>{euro(scelte.acconto.totalCents, info.locale)}</strong>
              </span>
              <small>
                {t("sito.prenota.paga_acconto_p", {
                  ora: euro(scelte.acconto.payNowCents, info.locale),
                  ritiro: euro(scelte.acconto.payAtPickupCents, info.locale),
                })}
              </small>
            </label>
          </fieldset>
        ) : null}
        {preventivo ? (
          <div className="pagamenti">
            <div>
              <span>{t("sito.prenota.paghi_ora")}</span>
              <strong>{euro(preventivo.payNow.amountCents, info.locale)}</strong>
            </div>
            {preventivo.payAtPickupCents > 0 ? (
              <div>
                <span>{t("sito.prenota.al_ritiro")}</span>
                <strong>{euro(preventivo.payAtPickupCents, info.locale)}</strong>
              </div>
            ) : null}
            {/* (n. 4) Sul telefono il riepilogo con la cauzione è sotto il modulo: l'importo si ripete qui. */}
            {cauzione != null && cauzione > 0 ? (
              <div>
                <span>{t("sito.prenota.cauzione")}</span>
                <strong>{euro(cauzione, info.locale)}</strong>
              </div>
            ) : null}
          </div>
        ) : null}
        {frasiPagamento.length || protezione ? (
          <div className="condizioni-pagamento">
            {/* (prova da cliente del 16/12/2026, n. 1) Sul telefono il riepilogo è sotto il bottone: protezione e franchigia si
                ripetono qui, prima di pagare. */}
            {protezione ? (
              <p className="nota-piccola">
                <strong>
                  {senzaProtezione(protezione) ? t("sito.riga.protezione_nessuna") : t("sito.riga.protezione", { nome: protezione.name })}
                </strong>{" "}
                · {t("sito.prenota.franchigia")}: <bdi>{franchigiaPerCliente(protezione, lingua, t) ?? t("sito.prenota.franchigia_in_sede")}</bdi>
              </p>
            ) : null}
            {frasiPagamento.map((k) => (
              <p key={k} className="nota-piccola">
                {t(k, valoriTesto(valoriRegole))}
              </p>
            ))}
          </div>
        ) : null}
        <label className="consenso">
          <input
            type="checkbox"
            checked={termini}
            onChange={(e) => setTermini(e.target.checked)}
            aria-invalid={mostra("termini") || undefined}
            aria-describedby={mostra("termini") ? `${id}-termini-errore` : undefined}
          />
          <span>
            {t("sito.prenota.accetto_termini")}{" "}
            <a href={percorso("/termini-e-condizioni")} target="_blank" rel="noreferrer">
              {t("paginaDati.termini_e_condizioni")}
            </a>
          </span>
        </label>
        {mostra("termini") ? <ErroreCampo id={`${id}-termini-errore`} tipo="spunta" /> : null}
        <label className="consenso">
          <input
            type="checkbox"
            checked={privacy}
            onChange={(e) => setPrivacy(e.target.checked)}
            aria-invalid={mostra("privacy") || undefined}
            aria-describedby={mostra("privacy") ? `${id}-privacy-errore` : undefined}
          />
          <span>
            <a href={percorso("/privacy-policy")} target="_blank" rel="noreferrer">
              {t("sito.prenota.letto_privacy")}
            </a>
          </span>
        </label>
        {mostra("privacy") ? <ErroreCampo id={`${id}-privacy-errore`} tipo="spunta" /> : null}
        {CONSENSO_MARKETING_ATTIVO ? (
          <label className="consenso">
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
            <span>{t("sito.prenota.marketing")}</span>
          </label>
        ) : null}
        {siteKey ? (
          <Turnstile
            key={giroTurnstile}
            siteKey={siteKey}
            lang={lingua === "zh" ? "zh-cn" : lingua}
            onToken={setGettone}
            className="turnstile"
          />
        ) : null}
        {mostra("turnstile") ? (
          <p className="campo__errore" role="alert">
            {t("sito.errori.turnstile_failed")}
          </p>
        ) : null}
        {prova && campoSbagliato ? (
          <p className="campo__errore" role="alert">
            {t("sito.prenota.controlla_campi")}
          </p>
        ) : null}
        {errore ? (
          <div id={`${id}-errore`}>
            <Errore>{errore}</Errore>
          </div>
        ) : null}
        {preventivo && !prenotabile ? (
          <Errore
            azioni={
              <a className="btn btn--contorno btn--piccolo" href={hrefAuto}>
                {t("sito.prenota.cambia_auto")}
              </a>
            }
          >
            {t("sito.errori.not_available")}
          </Errore>
        ) : null}
        <button
          type="submit"
          className="btn btn--primario btn--grande"
          disabled={occupato || !online || !prenotabile || sceltaInArrivo}
          aria-disabled={occupato || !online || !prenotabile || sceltaInArrivo}
        >
          {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="lucchetto" />}
          {preventivo
            ? t("sito.prenota.prenota_e_paga", {
                importo: euro(preventivo.payNow.amountCents, info.locale),
              })
            : t("paginaDati.prenota")}
        </button>
        <p className="nota-piccola">
          {t("sito.prenota.stripe_nota")} <a href={percorso("/contatti")}>{t("m_contatti")}</a>
        </p>
      </section>
    </form>
  );
}
