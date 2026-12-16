/**
 * «Cambiare le date» nella pagina della prenotazione (gestionale 1.0.264). Prima il prezzo indicativo, poi la richiesta:
 * niente cambia da solo, la sede conferma. Si vede solo se il gestionale manda il campo `change`.
 */
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef, useState, type FormEvent, type RefObject } from "react";

import { useLingua } from "@/i18n/contesto";
import { cambioPreventivo, cambioRichiedi, giornoEOra, percheNo, richiestaDaMostrare, type WCambioPreventivo, type WRichiestaCambio } from "@/lib/sito/cambio-date";
import { inviaConChiave, type Invio } from "@/lib/sito/chiave-invio";
import { codiceEccezione } from "@/lib/sito/chiamate";
import { euro, istanteLungo } from "@/lib/sito/formati";
import { useFuocoTra } from "@/lib/sito/fuoco";
import { ERRORI_CON_TESTO, hrefTelefono, oggiRoma } from "@/lib/sito/prenotazione";
import type { WBookingView } from "@/lib/werent-booking.functions";

import { Icona } from "./icona";
import { Errore, useTestoErrore } from "./percorso";

const STATI = ["ricevuta", "in_gestione", "chiusa", "applicata"];

export function CambioDate({ b, gettone, rileggi }: { b: WBookingView; gettone: string; rileggi: () => void }) {
  const { t, info } = useLingua();
  const quando = (iso: string) => istanteLungo(iso, info.locale);
  const [aperto, setAperto] = useState(false);
  const [inviata, setInviata] = useState<WRichiestaCambio | null>(null);
  // (controllo di qualità del 16/12/2026, n. 16) Fuoco sul modulo all'apertura e di nuovo sul bottone alla chiusura.
  const bottone = useRef<HTMLButtonElement>(null);
  const modulo = useRef<HTMLFormElement>(null);
  useFuocoTra(aperto, modulo, bottone);
  const c = b.change;
  // Prenotazione annullata, chiusa o non ritirata: non c'è niente da cambiare e niente da dire.
  if (!c || (!c.possible && !c.request && !inviata && c.reason === "stato")) return null;
  const richiesta = richiestaDaMostrare(c.request, inviata);
  // Appena mandata e prenotazione non ancora riletta: non si propone di mandarne un'altra.
  const possibile = c.possible && (!inviata || richiesta !== inviata);
  const tel = b.pickup.branch.phone;
  const perche = c.possible ? null : percheNo(c.reason);
  return (
    <section className="blocco" aria-labelledby="t-cambio">
      <h2 id="t-cambio" style={{ margin: 0, fontSize: 21 }}>
        {t("sito.cambio.titolo")}
      </h2>
      {richiesta ? (
        <div className="avviso-riga" role="status">
          <Icona nome={richiesta.status === "applicata" ? "check" : "info"} />
          <div>
            <p>
              <strong>{t("sito.cambio.richiesta_t", { codice: richiesta.code })}</strong>
            </p>
            <p>{t("sito.cambio.date_chieste", { dal: quando(richiesta.pickupAt), al: quando(richiesta.returnAt) })}</p>
            {/* Le date che valgono sono sempre quelle della prenotazione, scritte per intero: mai «qui sopra». */}
            {STATI.includes(richiesta.status) ? <p>{t(`sito.cambio.stato.${richiesta.status}`, { dal: quando(b.pickup.at), al: quando(b.return.at) })}</p> : null}
          </div>
        </div>
      ) : null}
      {possibile && aperto ? <Modulo fuoco={modulo} b={b} gettone={gettone} rileggi={rileggi} mandata={(r) => {
        setInviata(r);
        setAperto(false);
        rileggi();
      }} chiudi={() => setAperto(false)} /> : null}
      {possibile && !aperto ? (
        <>
          <p style={{ margin: 0 }}>{t("sito.cambio.sotto")}</p>
          <div>
            <button ref={bottone} type="button" className="btn btn--contorno" onClick={() => setAperto(true)}>
              <Icona nome="cal" />
              {t("sito.cambio.bottone")}
            </button>
          </div>
        </>
      ) : null}
      {perche ? (
        <p style={{ margin: 0 }}>
          {t(perche.chiave)}{" "}
          {tel && perche.telefono ? (
            <a href={hrefTelefono(tel)}>
              <bdi dir="ltr">{tel}</bdi>
            </a>
          ) : null}
        </p>
      ) : null}
    </section>
  );
}

function Modulo({ fuoco, b, gettone, rileggi, mandata, chiudi }: { fuoco: RefObject<HTMLFormElement | null>; b: WBookingView; gettone: string; rileggi: () => void; mandata: (r: WRichiestaCambio) => void; chiudi: () => void }) {
  const { t, lingua, info } = useLingua();
  const id = useId();
  const testoErrore = useTestoErrore();
  const chiedi = useServerFn(cambioPreventivo);
  const manda = useServerFn(cambioRichiedi);
  const [date, setDate] = useState(() => {
    const r = giornoEOra(b.pickup.at);
    const c = giornoEOra(b.return.at);
    return { dal: r.giorno, oraDal: r.ora, al: c.giorno, oraAl: c.ora };
  });
  const [messaggio, setMessaggio] = useState("");
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [prezzo, setPrezzo] = useState<WCambioPreventivo | null>(null);
  const invio = useRef<Invio | null>(null);
  const completo = Boolean(date.dal && date.oraDal && date.al && date.oraAl);

  const mostra = (codice: string, testo?: string) =>
    // Le ore di preavviso qui non si conoscono: in italiano le dice il messaggio del gestionale, altrove «chiama la sede».
    setErrore(codice === "too_soon" ? (lingua === "it" && testo ? testo : t("sito.errori.change_not_possible")) : testoErrore(codice, testo));
  const fai = async (cosa: () => Promise<void>) => {
    setOccupato(true);
    setErrore(null);
    try {
      await cosa();
    } catch (e) {
      mostra(codiceEccezione(e));
    } finally {
      setOccupato(false);
    }
  };
  const base = { code: b.code, t: gettone, ...date, lang: lingua };

  const vedi = (e: FormEvent) => {
    e.preventDefault();
    if (!completo || occupato) return;
    void fai(async () => {
      const r = await chiedi({ data: base });
      if (r.ok) setPrezzo(r.data);
      else mostra(r.code, r.message);
    });
  };
  const invia = () =>
    fai(async () => {
      const dati = { ...base, message: messaggio.trim() || null };
      const r = await inviaConChiave(invio, dati, (chiave) => manda({ data: { ...dati, chiave } }));
      if (r.ok) return mandata(r.data);
      // Intanto in sede è cambiato qualcosa: si rilegge, così la pagina mostra com'è adesso.
      if (r.code === "change_not_possible") rileggi();
      mostra(r.code, r.message);
    });
  const cambia = (k: keyof typeof date, v: string) => {
    setDate((d) => ({ ...d, [k]: v }));
    setPrezzo(null); // il prezzo mostrato vale solo per le date con cui è stato chiesto
    setErrore(null);
  };
  const campo = (k: keyof typeof date, etichetta: string, tipo: "date" | "time") => (
    <div className="campo">
      <label htmlFor={`${id}-${k}`}>{etichetta}</label>
      <input id={`${id}-${k}`} name={k} type={tipo} dir="ltr" required value={date[k]} min={tipo === "date" ? (k === "al" ? date.dal : oggiRoma()) : undefined} onChange={(e) => cambia(k, e.target.value)} />
    </div>
  );
  const problema = prezzo?.problem;
  const problemaNoto = problema && problema.code !== "price_unavailable" && problema.code !== "too_soon" && (ERRORI_CON_TESTO as readonly string[]).includes(problema.code);
  return (
    <form ref={fuoco} tabIndex={-1} className="cambio" onSubmit={vedi} noValidate>
      <p style={{ margin: 0 }}>{t("sito.cambio.sotto")}</p>
      <div className="campi campi--2">
        {campo("dal", t("sito.cambio.giorno_ritiro"), "date")}
        {campo("oraDal", t("ora_ritiro"), "time")}
        {campo("al", t("sito.cambio.giorno_riconsegna"), "date")}
        {campo("oraAl", t("ora_riconsegna"), "time")}
      </div>
      <div aria-live="polite">
        {prezzo ? (
          <div className="cambio">
            {prezzo.available ? null : (
              <div className="avviso-riga">
                <Icona nome="info" />
                <p>{t("sito.cambio.senza_posto")}</p>
              </div>
            )}
            {prezzo.quote ? (
              <>
                <dl className="righe" style={{ margin: 0 }}>
                  <div>
                    <dt>{t("sito.cambio.adesso")}</dt>
                    <dd>{euro(prezzo.currentTotalCents, info.locale)}</dd>
                  </div>
                  <div>
                    <dt>{t("sito.cambio.nuovo")}</dt>
                    <dd>
                      <strong>{euro(prezzo.quote.totalCents, info.locale)}</strong>
                    </dd>
                  </div>
                  {prezzo.differenceCents != null ? (
                    <div>
                      <dt>{t("sito.cambio.differenza")}</dt>
                      <dd>
                        <bdi>
                          {prezzo.differenceCents > 0 ? "+" : ""}
                          {euro(prezzo.differenceCents, info.locale)}
                        </bdi>
                      </dd>
                    </div>
                  ) : null}
                </dl>
                <p className="nota-piccola">{t("sito.cambio.indicativo")}</p>
              </>
            ) : (
              <p style={{ margin: 0 }}>
                {problemaNoto ? `${testoErrore(problema.code, problema.message)} ` : null}
                {t("sito.cambio.prezzo_sede")}
              </p>
            )}
          </div>
        ) : null}
      </div>
      {prezzo ? (
        <div className="campo">
          <label htmlFor={`${id}-messaggio`}>{t("sito.cambio.messaggio")}</label>
          <textarea id={`${id}-messaggio`} name="messaggio" rows={3} maxLength={1000} value={messaggio} onChange={(e) => setMessaggio(e.target.value)} />
        </div>
      ) : null}
      {errore ? <Errore>{errore}</Errore> : null}
      <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
        <button type="button" className="btn btn--contorno" disabled={occupato} onClick={chiudi}>
          {t("sito.gestisci.indietro")}
        </button>
        {prezzo ? (
          <button type="button" className="btn btn--primario" disabled={occupato} onClick={() => void invia()}>
            {occupato ? <Icona nome="orologio" className="gira" /> : null}
            {t("sito.cambio.manda")}
          </button>
        ) : (
          <button type="submit" className="btn btn--primario" disabled={occupato || !completo}>
            {occupato ? <Icona nome="orologio" className="gira" /> : null}
            {t("sito.cambio.vedi")}
          </button>
        )}
      </div>
    </form>
  );
}
