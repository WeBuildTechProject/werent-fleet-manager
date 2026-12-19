/**
 * Pezzi del percorso di prenotazione breve (pacchetto P5, grafica della demo): barra con il riassunto della ricerca e
 * i passi, scheda dell'auto, riepilogo con le righe di `/quote`, testi degli errori del gestionale nelle 9 lingue,
 * nastro della prenotazione di prova. Prezzi e importi solo dal gestionale.
 */
import type { ReactNode } from "react";

import { useLingua } from "@/i18n/contesto";
import { company } from "@/lib/company";
import { euro, giornoBreve, istante } from "@/lib/sito/formati";
import { nomeRiga, rigaProtezione } from "@/lib/sito/righe";
import { PASSI, chiaveErrore, fotoCategoria, franchigiaPerCliente, motivoNonDisponibile, nomeModelli, prezzoAlGiorno, type Passo } from "@/lib/sito/prenotazione";
import type { WBranch, WCategory, WFullQuote, WLine, WProtection, WSearchRow } from "@/lib/werent-booking.functions";

import { FotoAuto } from "./foto";
import { Icona } from "./icona";

/** Testo di un errore del gestionale nella lingua della pagina (in italiano il messaggio del gestionale, se generico). */
export function useTestoErrore() {
  const { t, lingua } = useLingua();
  return (codice: string, messaggio?: string | null, valori?: Record<string, string | number>) => {
    const chiave = chiaveErrore(codice);
    if (chiave === "sito.errori.generico" && lingua === "it" && messaggio) return messaggio;
    return t(chiave, valori) || t("sito.errori.generico");
  };
}

export function NastroProva() {
  const { t } = useLingua();
  return (
    <div className="nastro-prenotazione-prova" role="note">
      {t("sito.prova.nastro")}
    </div>
  );
}

export function Errore({ children, azioni }: { children: ReactNode; azioni?: ReactNode }) {
  const { t } = useLingua();
  return (
    <div className="avviso-riga avviso-riga--errore" role="alert">
      <Icona nome="info" />
      <div style={{ display: "grid", gap: 10 }}>
        <p>{children}</p>
        {azioni ? (
          <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
            {azioni}
          </div>
        ) : null}
        <p className="nota-piccola" style={{ color: "inherit" }}>
          {t("sito.prenota.serve_aiuto")}{" "}
          <a href={company.phoneHref}>
            <bdi dir="ltr">{company.phone}</bdi>
          </a>{" "}
          ·{" "}
          <a href={company.whatsapp} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </p>
      </div>
    </div>
  );
}

export type Viaggio = {
  ritiro: WBranch;
  riconsegna: WBranch;
  trip: { dateFrom: string; timeFrom: string; dateTo: string; timeTo: string };
};

export function BarraPercorso({
  viaggio,
  passo,
  fatti,
  hrefPasso,
  hrefModifica,
  totale,
  onContinua,
  onModifica,
  modificaAperta,
}: {
  viaggio: Viaggio;
  passo: Passo;
  fatti: Passo[];
  hrefPasso: (p: Passo) => string;
  hrefModifica: string;
  totale: number | null;
  /** «Continua» accanto al totale, come nella demo: solo dove il passo non ha campi da compilare. */
  onContinua?: (() => void) | undefined;
  /**
   * (18/12/2026, come il modello) «Modifica» apre la ricerca nella stessa pagina, senza uscire dal percorso. Senza
   * JavaScript resta il collegamento alla pagina della ricerca.
   */
  onModifica?: (() => void) | undefined;
  modificaAperta?: boolean;
}) {
  const { t, info } = useLingua();
  const i = PASSI.indexOf(passo);
  const date = `${giornoBreve(viaggio.trip.dateFrom, info.locale)} ${viaggio.trip.timeFrom} – ${giornoBreve(viaggio.trip.dateTo, info.locale)} ${viaggio.trip.timeTo}`;
  return (
    <div className="barra-percorso">
      <div className="contenitore barra-percorso__dentro">
        <div className="riass-ricerca">
          <span className="codice-sede">{viaggio.ritiro.code}</span>
          <div className="riass-ricerca__testo">
            <strong>
              {viaggio.ritiro.name}
              {viaggio.riconsegna.id !== viaggio.ritiro.id ? ` → ${viaggio.riconsegna.name}` : ""}
            </strong>
            <span>{date}</span>
          </div>
          <a
            href={hrefModifica}
            aria-expanded={onModifica ? Boolean(modificaAperta) : undefined}
            aria-controls={onModifica && modificaAperta ? "pannello-modifica" : undefined}
            role={onModifica ? "button" : undefined}
            onClick={(e) => {
              if (!onModifica) return;
              e.preventDefault();
              onModifica();
            }}
          >
            {t("barraPercorso.modifica")}
          </a>
        </div>
        <nav aria-label={t("barraPercorso.passi_della_prenotazione")}>
          <ol className="passi">
            {PASSI.map((p, n) => {
              const stato = p === passo ? "attivo" : fatti.includes(p) && n < i ? "fatto" : "";
              const dentro = (
                <>
                  <span className="n">{stato === "fatto" ? <Icona nome="check" /> : n + 1}</span>
                  {t(`passi.${p}.1`)}
                </>
              );
              return (
                <li key={p} className={stato} aria-current={p === passo ? "step" : undefined}>
                  {stato === "fatto" ? <a href={hrefPasso(p)}>{dentro}</a> : dentro}
                </li>
              );
            })}
          </ol>
        </nav>
        {totale != null ? (
          <div className="totale-barra">
            <div className="totale-barra__cifra">
              <small>{t("barraPercorso.totale")}</small>
              <strong>{euro(totale, info.locale)}</strong>
            </div>
            {onContinua ? (
              <button type="button" className="btn btn--primario btn--piccolo" onClick={onContinua}>
                {t("barraPercorso.continua")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** «Passo 2 di 4 · Protezione» sopra il titolo, su telefono (i passi completi stanno nella barra da 1024 px). */
export function PassoMobile({ passo }: { passo: Passo }) {
  const { t } = useLingua();
  return (
    <p className="passo-mobile">
      {t("sito.prenota.passo_di", { n: PASSI.indexOf(passo) + 1, tot: PASSI.length })} ·{" "}
      {t(`passi.${passo}.1`)}
    </p>
  );
}

export function Sagome({ n = 6, tipo = "auto" }: { n?: number; tipo?: "auto" | "furgone" }) {
  const { t } = useLingua();
  // (controllo di qualità del 16/12/2026, n. 25) Chi cerca un furgone legge «furgoni», non «auto».
  const testo = t(tipo === "furgone" ? "sito.prenota.caricamento_furgoni" : "sito.prenota.caricamento");
  return (
    <>
      {/* (controllo di qualità del 16/12/2026, n. 17) L'etichetta delle sagome da sola può non essere letta: una regione
          di stato la annuncia ai lettori di schermo. */}
      <p className="sr" role="status">
        {testo}
      </p>
      <ul className="elenco-auto" aria-busy="true" aria-label={testo}>
        {Array.from({ length: n }, (_, i) => (
          <li key={i} className="sagoma" />
        ))}
      </ul>
    </>
  );
}

/** Alimentazioni del gestionale (`FUEL_TYPES`) che il sito sa scrivere (chiavi `dati.alimentazione.*`); un valore nuovo non si scrive. */
const ALIMENTAZIONI = ["benzina", "diesel", "ibrida", "ibrida_plugin", "elettrica", "gpl", "metano"];

export function SchedaAuto({
  categoria,
  riga,
  onScegli,
  scelta,
  pigra,
  ferma = false,
  aperta = false,
  onApri,
}: {
  categoria: WCategory;
  riga: WSearchRow | undefined;
  onScegli: () => void;
  /** (19/12/2026, come il modello) «Scegli» apre il dettaglio sotto la riga; da lì «Continua» va al passo dopo. */
  aperta?: boolean;
  onApri?: () => void;
  scelta: boolean;
  pigra: boolean;
  /** Prezzi non ricontrollati: si vedono ma non si scelgono. */
  ferma?: boolean;
}) {
  const { t, tp, info, lingua } = useLingua();
  const disponibile = Boolean(riga?.available && riga.quote);
  const alGiorno = riga?.quote ? prezzoAlGiorno(riga.quote.totalCents, riga.quote.days) : null;
  const motivo = motivoNonDisponibile(riga, categoria.minDriverAge);
  const automatico = categoria.transmission?.toLowerCase().startsWith("auto");
  // Alimentazione: solo i valori che il sito sa dire nelle 9 lingue; un valore nuovo del gestionale non si scrive.
  const alimentazione = categoria.fuelType && ALIMENTAZIONI.includes(categoria.fuelType) ? t(`dati.alimentazione.${categoria.fuelType}`) : null;
  const idDettaglio = `dettaglio-${categoria.id}`;
  const dettagli = (
    <>
      {categoria.description ? <p>{categoria.description}</p> : null}
      <ul className="elenco-spunte">
        {categoria.doors ? <Voce testo={tp("plurale.porte", categoria.doors)} /> : null}
        {alimentazione ? <Voce testo={alimentazione.charAt(0).toUpperCase() + alimentazione.slice(1)} /> : null}
        {categoria.minDriverAge ? (
          <Voce testo={t("sito.prenota.eta_min", { n: categoria.minDriverAge })} />
        ) : null}
        {/* (revisione del 15/12/2026) Quella della ricerca (sede e protezione di base), non quella del catalogo. */}
        {riga?.depositCents != null ? (
          <Voce
            testo={`${t("sito.prenota.cauzione")}: ${euro(riga.depositCents, info.locale)}, ${t("sito.prenota.cauzione_dipende")}`}
          />
        ) : null}
      </ul>
      <p>{t("dettaglioHTML.prenoti_la_categoria_ricevi_questo")}</p>
    </>
  );
  return (
    <article
      className={`auto${disponibile ? "" : " auto--esaurita"}${scelta ? " auto--scelta" : ""}${aperta && disponibile ? " auto--aperta" : ""}`}
    >
      <div className="auto__testa">
        <span className="auto__cat">{categoria.name}</span>
        <h2 className="auto__nome">
          {nomeModelli(categoria.exampleModels, "") ?? categoria.name}
          {categoria.exampleModels ? <small> {t("o_simile")}</small> : null}
        </h2>
      </div>
      <div className="auto__foto">
        <FotoAuto nome={fotoCategoria(categoria)} alt="" pigra={pigra} />
      </div>
      <ul className="auto__dati">
        {categoria.seats ? (
          <li>
            <Icona nome="posti" />
            {tp("plurale.posti", categoria.seats)}
          </li>
        ) : null}
        {categoria.largeBags ? (
          <li>
            <Icona nome="valigia" />
            {tp("plurale.valigie", categoria.largeBags)}
          </li>
        ) : null}
        {categoria.transmission ? (
          <li>
            <Icona nome="cambio" />
            {automatico ? t("schedaAuto.automatico") : t("schedaAuto.manuale")}
          </li>
        ) : null}
      </ul>
      {/* Senza il dettaglio che si apre (auto non disponibile, o pagine che non lo usano): resta l'elenco a tendina. */}
      {disponibile && onApri ? null : (
        <details className="auto__dettagli">
          <summary>
            {t("sito.prenota.dettagli")}
            <span className="sr"> {categoria.name}</span>
          </summary>
          {dettagli}
        </details>
      )}
      <div className="auto__prezzo">
        {disponibile && riga?.quote ? (
          <>
            <button
              type="button"
              className="btn btn--bianco btn--piccolo"
              disabled={ferma}
              onClick={onApri ?? onScegli}
              data-testid="auto-scegli"
              {...(onApri ? { "aria-expanded": aperta, "aria-controls": idDettaglio } : {})}
            >
              {t(onApri && aperta ? "schedaAuto.chiudi" : "schedaAuto.scegli")}
              <span className="sr"> {categoria.name}</span>
            </button>
            <div className="auto__totale">
              <small>
                {t("sito.prenota.totale_per", { giorni: tp("plurale.giorni", riga.quote.days) })}
              </small>
              <strong>{euro(riga.quote.totalCents, info.locale)}</strong>
              {/* (18/12/2026, come il modello) Prezzo al giorno: media del totale mostrato (src/lib/sito/prenotazione.ts). */}
              {/* (gestionale 1.0.285) Con lo sconto «Paga ora» acceso: la cifra di chi paga tutto subito, se è più bassa. */}
              {riga.payNowOption?.applied && riga.payNowOption.totalCents < riga.quote.totalCents ? (
                <small className="auto__paga-ora">{t("sito.prenota.paga_ora_scheda", { importo: euro(riga.payNowOption.totalCents, info.locale) })}</small>
              ) : null}
              {alGiorno != null ? (
                <span className="auto__giorno">
                  <strong>{euro(alGiorno, info.locale)}</strong> {t("unitaTesto.al_giorno")}
                </span>
              ) : null}
              {/* (prova da cliente del 16/12/2026, n. 9) Il supplemento è già nel totale: senza dirlo si scopriva solo al passo dopo. */}
              {riga.quote.lines
                .filter((l) => l.kind === "fuori_orario" && l.totalCents > 0)
                .map((l, i) => (
                  <small key={i}>
                    {t("sito.prenota.gia_compreso", { voce: nomeRiga(l, lingua, t, tp), importo: euro(l.totalCents, info.locale) })}
                  </small>
                ))}
            </div>
          </>
        ) : (
          <span className="auto__motivo">
            {t(motivo.chiave, motivo.valori)}
          </span>
        )}
      </div>
      {disponibile && onApri && aperta ? (
        <div className="auto__dettagli auto__aperto" id={idDettaglio}>
          {dettagli}
          <button type="button" className="btn btn--primario" disabled={ferma} onClick={onScegli} data-testid="auto-continua">
            {t("dettaglioHTML.continua")}
            <span className="sr"> {categoria.name}</span>
            <Icona nome="freccia" />
          </button>
        </div>
      ) : null}
    </article>
  );
}

function Voce({ testo }: { testo: string }) {
  return (
    <li>
      <Icona nome="check" />
      <span>{testo}</span>
    </li>
  );
}

/**
 * Righe del prezzo, con quella della protezione anche quando non c'è («Protezione: nessuna») e la sua franchigia. I conti
 * restano quelli del gestionale: la riga aggiunta vale 0 €. `<bdi>`: il testo della franchigia è solo in italiano e in
 * inglese, e nella pagina in arabo importi e parentesi si mescolavano.
 */
export function RighePrezzo({
  lines,
  protezione,
  franchigia,
}: {
  lines: WLine[];
  protezione: Pick<WProtection, "code"> | null | undefined;
  /** Testo della franchigia per il cliente; null = non si scrive. */
  franchigia: string | null;
}) {
  const { t, tp, info, lingua } = useLingua();
  const voce = rigaProtezione(lines, protezione);
  const sotto =
    franchigia && voce.franchigia ? (
      <small className="righe__nota">
        {t("sito.prenota.franchigia")}: <bdi>{franchigia}</bdi>
      </small>
    ) : null;
  return (
    <dl className="righe">
      {lines.map((l, i) => (
        <div key={i} className={l.totalCents < 0 ? "righe--sconto" : undefined}>
          <dt>
            {nomeRiga(l, lingua, t, tp)}
            {l.kind === "protezione" ? sotto : null}
          </dt>
          <dd>{euro(l.totalCents, info.locale)}</dd>
        </div>
      ))}
      {voce.mancante ? (
        <div>
          <dt>
            {t("sito.riga.protezione_nessuna")}
            {sotto}
          </dt>
          <dd>{euro(0, info.locale)}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** Riepilogo a lato (o sotto, su telefono): auto, viaggio, righe del preventivo del gestionale, totale e pagamenti. */
export function Riepilogo({
  categoria,
  viaggio,
  protezione,
  preventivo,
  caricamento,
  errore,
  onRiprova,
}: {
  categoria: WCategory | null;
  viaggio: Viaggio;
  /** Protezione scelta: null finché non si è scelta. */
  protezione: WProtection | null;
  preventivo: WFullQuote | undefined;
  caricamento: boolean;
  errore: string | null;
  /** (controllo di qualità del 16/12/2026, n. 8) Prezzo non arrivato: si richiede senza ricaricare la pagina. */
  onRiprova?: (() => void) | undefined;
}) {
  const { t, info, lingua } = useLingua();
  const iso = (d: string, o: string) => `${giornoBreve(d, info.locale)}, ${o}`;
  return (
    <section
      className="riepilogo"
      id="riepilogo"
      aria-labelledby="t-riepilogo"
      aria-busy={caricamento}
    >
      {categoria ? (
        <div className="riepilogo__auto">
          <div>
            <span>{categoria.name}</span>
            <strong id="t-riepilogo">{nomeModelli(categoria.exampleModels, t("o_simile")) ?? categoria.name}</strong>
          </div>
          <FotoAuto nome={fotoCategoria(categoria)} alt="" />
        </div>
      ) : (
        <h2 className="sr" id="t-riepilogo">
          {t("paginaExtra.riepilogo")}
        </h2>
      )}
      <div className="riepilogo__corpo">
        <div className="viaggio">
          <div>
            <strong>{t("ritiro")}</strong>
            <span>
              {viaggio.ritiro.name} · {iso(viaggio.trip.dateFrom, viaggio.trip.timeFrom)}
            </span>
          </div>
          <div>
            <strong>{t("riconsegna")}</strong>
            <span>
              {viaggio.riconsegna.name} · {iso(viaggio.trip.dateTo, viaggio.trip.timeTo)}
            </span>
          </div>
        </div>
        {errore ? (
          <p className="campo__errore" role="alert">
            {errore}
          </p>
        ) : null}
        {errore && onRiprova ? (
          <button type="button" className="btn btn--contorno btn--piccolo" disabled={caricamento} onClick={onRiprova}>
            {t("sito.prenota.riprova")}
          </button>
        ) : null}
        {preventivo ? (
          <>
            <RighePrezzo
              lines={preventivo.quote.lines}
              protezione={protezione}
              franchigia={protezione ? (franchigiaPerCliente(protezione, lingua, t) ?? t("sito.prenota.franchigia_in_sede")) : null}
            />
            <div className="totale">
              <span>{t("riepilogoHTML.totale")}</span>
              <strong>{euro(preventivo.quote.totalCents, info.locale)}</strong>
            </div>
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
              {preventivo.depositCents != null ? (
                <div>
                  <span>{t("sito.prenota.cauzione")}</span>
                  <strong>{euro(preventivo.depositCents, info.locale)}</strong>
                </div>
              ) : null}
            </div>
            <p className="nota-piccola">{t("sito.prenota.iva_inclusa")}</p>
          </>
        ) : caricamento ? (
          <div className="sagoma" style={{ minHeight: 120 }} />
        ) : null}
      </div>
    </section>
  );
}

/** Data e ora di un istante del gestionale, per l'esito e la pagina della prenotazione. */
export function useIstante() {
  const { info } = useLingua();
  return (iso: string) => istante(iso, info.locale);
}

/** Riquadro scuro dell'esito e della prenotazione: segno, titolo, testo e azioni. */
export function Riquadro({
  segno,
  titolo,
  testo,
  gira,
  children,
  livello = "h1",
}: {
  livello?: "h1" | "h2";
  segno: "ok" | "attesa" | "errore";
  titolo: string;
  testo?: string;
  gira?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="esito">
      <span
        className={`esito__segno${segno === "ok" ? "" : ` esito__segno--${segno}`}`}
        aria-hidden="true"
      >
        <Icona
          nome={segno === "ok" ? "check" : segno === "attesa" ? "orologio" : "info"}
          {...(gira ? { className: "gira" } : {})}
        />
      </span>
      {livello === "h1" ? <h1>{titolo}</h1> : <h2 className="esito__h2">{titolo}</h2>}
      {testo ? <p>{testo}</p> : null}
      {children}
    </section>
  );
}
