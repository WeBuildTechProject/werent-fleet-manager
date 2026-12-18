/**
 * Riquadro di ricerca (`ricercaHTML` della demo) collegato al gestionale: sedi, orari, stagioni e preavviso da
 * `GET /config`; niente regole scritte nel sito. Con le sedi in un elenco a scelta e date e ore nei campi del
 * browser: accessibili da tastiera e lettori di schermo, e il modulo funziona anche senza JavaScript (GET verso
 * /prenota/auto). Controlli semplici prima di partire; quello vero lo fa il gestionale.
 */
import { useRouter } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { useLingua } from "@/i18n/contesto";
import { euro } from "@/lib/sito/formati";
import { romeToIso } from "@/lib/sito/fuso";
import {
  aggiungiGiorni,
  chiusaQuelGiorno,
  controllaRicerca,
  fasceEta,
  fasciaScelta,
  giornoDellAnno,
  oggiRoma,
  orariDelGiorno,
  orariDivisi,
  sedePerCodice,
  type ProblemaRicerca,
  type Ricerca as StatoRicerca,
  ricercaDaIndirizzo,
} from "@/lib/sito/prenotazione";
import type { WBranch, WConfig } from "@/lib/werent-booking.functions";

import { Calendario } from "./calendario";
import { Icona } from "./icona";

type Scheda = "auto" | "furgone" | "mensile" | "aziende";

export function Ricerca({
  config,
  tipo = "auto",
  iniziale,
  schede = true,
  attiva,
  daIndirizzo = false,
}: {
  config: WConfig | null;
  tipo?: "auto" | "furgone";
  iniziale?: StatoRicerca | undefined;
  /** Le linguette Auto / Furgoni / Mensile / Aziende in cima (nella home e nelle vetrine). */
  schede?: boolean;
  attiva?: Scheda;
  /**
   * (18/12/2026, richiesta A4 di Alessio Biddiri) Home e furgoni: i campi partono dai parametri dell'indirizzo (`da`, o
   * il vecchio `from` degli annunci; date e orari di una ricerca già fatta). Si leggono nel browser, a pagina montata:
   * la pagina che arriva dal server è la stessa per tutti (src/lib/cache-pagine.ts) e prima la sede restava vuota.
   */
  daIndirizzo?: boolean;
}) {
  const { t, info, percorso } = useLingua();
  const router = useRouter();
  const id = useId();
  const oggi = oggiRoma();
  const [da, setDa] = useState(iniziale?.da ?? "");
  const [altra, setAltra] = useState(Boolean(iniziale?.a && iniziale.a !== iniziale.da));
  const [a, setA] = useState(iniziale?.a ?? "");
  const [dal, setDal] = useState(iniziale?.dal ?? aggiungiGiorni(oggi, 2));
  const [oraDal, setOraDal] = useState(iniziale?.oraDal ?? "10:00");
  const [al, setAl] = useState(iniziale?.al ?? aggiungiGiorni(oggi, 5));
  const [oraAl, setOraAl] = useState(iniziale?.oraAl ?? "10:00");
  const [codice, setCodice] = useState(iniziale?.codice ?? "");
  const [conCodice, setConCodice] = useState(Boolean(iniziale?.codice));
  // (18/12/2026, come il modello) Età del conducente: fasce dal gestionale. Vuoto = fascia senza supplemento.
  const [eta, setEta] = useState(iniziale?.eta != null ? String(iniziale.eta) : "");
  const fasce = useMemo(() => fasceEta(config), [config]);
  // (revisione del 18/12/2026) La fascia si riconosce dall'età minima: con due fasce senza supplemento la tendina non salta.
  const fascia = fasciaScelta(fasce, eta);
  const [problema, setProblema] = useState<ProblemaRicerca | null>(null);
  const [calendario, setCalendario] = useState<"dal" | "al" | null>(null);

  // Una volta sola, appena c'è il catalogo: dopo, i campi sono del cliente (il catalogo si rinnova ogni 5 minuti e a
  // ogni cambio di lingua, e non deve rimettere la sede e le date dell'indirizzo sopra le sue scelte).
  const lettoIndirizzo = useRef(false);
  useEffect(() => {
    if (!daIndirizzo || lettoIndirizzo.current || !config) return;
    lettoIndirizzo.current = true;
    const r = ricercaDaIndirizzo(window.location.search);
    // Solo sedi che il gestionale conosce, scritte come le scrive lui: un codice sbagliato lascia il campo vuoto.
    const sede = (c: string | undefined) => (c && config ? (sedePerCodice(config, c)?.code ?? null) : null);
    // Nella pagina di una sede il ritiro è quella sede: dall'indirizzo arrivano solo date, riconsegna e codice.
    const ritiroLetto = iniziale?.da ? (sede(iniziale.da) ?? null) : sede(r.da);
    const riconsegnaLetta = sede(r.a);
    if (ritiroLetto && !iniziale?.da) setDa(ritiroLetto);
    if (ritiroLetto && riconsegnaLetta && riconsegnaLetta !== ritiroLetto) {
      setAltra(true);
      setA(riconsegnaLetta);
    }
    if (r.dal) setDal(r.dal);
    if (r.oraDal) setOraDal(r.oraDal);
    if (r.al) setAl(r.al);
    if (r.oraAl) setOraAl(r.oraAl);
    if (r.codice) {
      setCodice(r.codice);
      setConCodice(true);
    }
    if (r.eta != null) setEta(String(r.eta));
  }, [daIndirizzo, config, iniziale?.da]);

  const sedi = config?.branches ?? [];
  const ritiro = config && da ? sedePerCodice(config, da) : null;
  const riconsegna = config ? (altra && a ? sedePerCodice(config, a) : ritiro) : null;
  const orariRitiro = useMemo(
    () => (ritiro ? orariDelGiorno({ ...ritiro, orari: ritiro.pickupHours }, dal) : tuttoIlGiorno),
    [ritiro, dal],
  );
  const orariRiconsegna = useMemo(
    () =>
      riconsegna
        ? orariDelGiorno({ ...riconsegna, orari: riconsegna.returnHours }, al)
        : tuttoIlGiorno,
    [riconsegna, al],
  );
  // (controllo di qualità del 16/12/2026, n. 10) Ore di apertura e ore fuori orario in due gruppi, con il supplemento
  // della sede scritto dal gestionale (`afterHoursFeeCents`); senza importo si dice solo «Fuori orario».
  const etichettaFuori = (s: WBranch | null) =>
    s?.afterHoursFeeCents
      ? t("sito.ricerca.fuori_orario", { importo: euro(s.afterHoursFeeCents, info.locale) })
      : t("sito.ricerca.fuori_orario_senza");
  const gruppiRitiro = ritiro && dal ? orariDivisi(ritiro, dal, "pickup") : null;
  const gruppiRiconsegna = riconsegna && al ? orariDivisi(riconsegna, al, "return") : null;
  // Ora non più proposta (cambio di sede o di giorno): si passa alla prima ora utile dalle 10 in poi.
  useEffect(() => {
    if (orariRitiro.length && !orariRitiro.includes(oraDal)) setOraDal(primaUtile(orariRitiro));
  }, [orariRitiro, oraDal]);
  useEffect(() => {
    if (orariRiconsegna.length && !orariRiconsegna.includes(oraAl))
      setOraAl(primaUtile(orariRiconsegna));
  }, [orariRiconsegna, oraAl]);
  // (controllo di qualità del 16/12/2026, n. 11) Il gestionale accetta il noleggio in giornata (riconsegna dopo il
  // ritiro, almeno un giorno di prezzo): la riconsegna lo stesso giorno resta com'è e l'ora la controlla `controllaRicerca`
  // all'invio («ordine»). Si sposta solo una riconsegna rimasta PRIMA del ritiro, che il campo non ammette più.
  useEffect(() => {
    if (al < dal) setAl(aggiungiGiorni(dal, 3));
  }, [dal, al]);

  const invia = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!config) return;
    const r: StatoRicerca = {
      da: da || undefined,
      ...(altra && a ? { a } : {}),
      dal,
      oraDal,
      al,
      oraAl,
      ...(tipo === "furgone" ? { tipo } : {}),
      ...(conCodice && codice.trim() ? { codice: codice.trim() } : {}),
      // Con supplemento: l'età va al gestionale. Senza supplemento ma non la predefinita: resta nell'indirizzo solo per
      // ritrovare la scelta nella tendina alla pagina dopo (`viaggioDa` non la manda).
      ...(fascia && (fascia.valore != null || fascia !== fasciaScelta(fasce, "")) ? { eta: fascia.min } : {}),
    };
    const p = controllaRicerca(r, config, Date.now(), romeToIso, altra);
    setProblema(p);
    if (p) return;
    const q = new URLSearchParams(Object.entries(r).filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
    router.history.push(`${percorso("/prenota/auto")}?${q.toString()}`);
  };

  // (controllo di qualità del 16/12/2026, n. 9) Sede chiusa quel giorno: si dice subito sotto le date, senza aspettare
  // l'invio; `controllaRicerca` ferma comunque l'invio con lo stesso motivo.
  const chiusura: ProblemaRicerca | null =
    ritiro && dal && chiusaQuelGiorno(ritiro, dal, "pickup")
      ? { codice: "chiusa", parte: "pickup" }
      : riconsegna && al && chiusaQuelGiorno(riconsegna, al, "return")
        ? { codice: "chiusa", parte: "return" }
        : null;
  const mostrato = problema ?? chiusura;
  const messaggio = mostrato ? testoProblema(mostrato, t, info.locale) : null;
  const errId = `${id}-errore`;
  const linguette: {
    k: Scheda;
    href: string;
    testo: string;
    icona: "auto-l" | "furgone-l" | "mese" | "palazzo";
  }[] = [
    { k: "auto", href: percorso("/"), testo: t("tab_auto"), icona: "auto-l" },
    { k: "furgone", href: percorso("/furgoni"), testo: t("tab_furgoni"), icona: "furgone-l" },
    { k: "mensile", href: percorso("/mensile"), testo: t("tab_mensile"), icona: "mese" },
    { k: "aziende", href: percorso("/aziende"), testo: t("tab_aziende"), icona: "palazzo" },
  ];

  return (
    <form
      className="ricerca"
      method="get"
      action={percorso("/prenota/auto")}
      onSubmit={invia}
      noValidate
      aria-label={t("sito.ricerca.etichetta")}
    >
      {schede ? (
        <nav className="ricerca__schede" aria-label={t("ricercaHTML.tipo_di_noleggio")}>
          {linguette.map((l) => (
            <a
              key={l.k}
              className="ricerca__scheda"
              href={l.href}
              aria-current={(attiva ?? tipo) === l.k ? "page" : undefined}
            >
              <Icona nome={l.icona} />
              {l.testo}
            </a>
          ))}
        </nav>
      ) : null}
      {tipo === "furgone" ? <input type="hidden" name="tipo" value="furgone" /> : null}
      <div className="ricerca__riga">
        <div className={`ricerca__campi${altra ? " ricerca__campi--due-sedi" : ""}`}>
          <CampoSede
            nome="da"
            etichetta={altra ? t("ritiro") : t("campoSedeHTML.e_riconsegna", { t: t("ritiro") })}
            valore={da}
            sedi={sedi}
            onCambia={setDa}
            errore={
              problema?.codice === "sede" ||
              (problema?.codice === "stagione" && problema.sede.code === da)
            }
            descritto={messaggio ? errId : undefined}
          />
          {altra ? (
            <CampoSede
              nome="a"
              etichetta={t("riconsegna")}
              valore={a}
              sedi={sedi}
              onCambia={setA}
              errore={
                problema?.codice === "sede_riconsegna" ||
                (problema?.codice === "stagione" && problema.sede.code === a)
              }
              descritto={messaggio ? errId : undefined}
            />
          ) : null}
          <CampoData
            etichetta={t("ritiro")}
            nomeData="dal"
            nomeOra="oraDal"
            data={dal}
            ora={oraDal}
            min={oggi}
            orari={orariRitiro}
            gruppi={gruppiRitiro}
            etichettaFuori={etichettaFuori(ritiro)}
            onData={setDal}
            onCalendario={() => setCalendario("dal")}
            onOra={setOraDal}
            etichettaOra={t("ora_ritiro")}
            errore={
              problema?.codice === "preavviso" ||
              problema?.codice === "date" ||
              (mostrato?.codice === "chiusa" && mostrato.parte === "pickup")
            }
            descritto={messaggio ? errId : undefined}
          />
          <CampoData
            etichetta={t("riconsegna")}
            nomeData="al"
            nomeOra="oraAl"
            data={al}
            ora={oraAl}
            min={dal}
            orari={orariRiconsegna}
            gruppi={gruppiRiconsegna}
            etichettaFuori={etichettaFuori(riconsegna)}
            onData={setAl}
            onCalendario={() => setCalendario("al")}
            onOra={setOraAl}
            etichettaOra={t("ora_riconsegna")}
            errore={problema?.codice === "ordine" || (mostrato?.codice === "chiusa" && mostrato.parte === "return")}
            descritto={messaggio ? errId : undefined}
          />
        </div>
        <button
          className="btn btn--primario btn--grande ricerca__invia"
          type="submit"
          disabled={!config}
        >
          {tipo === "furgone" ? t("mostra_furgoni") : t("mostra_auto")}
        </button>
      </div>
      <div className="ricerca__sotto">
        <label className="casella">
          <input type="checkbox" checked={altra} onChange={(e) => setAltra(e.target.checked)} />
          {t("altra_sede")}
        </label>
        {fasce.length ? (
          <span className="ricerca__codice ricerca__eta">
            <label htmlFor={`${id}-eta`}>{t("sito.ricerca.eta")}</label>
            <select
              id={`${id}-eta`}
              name="eta"
              value={fascia ? String(fascia.min) : ""}
              onChange={(e) => setEta(e.target.value)}
            >
              {fasce.map((f) => (
                <option key={f.min} value={f.min}>
                  {t("sito.ricerca.eta_fascia", { min: f.min, max: f.max })}
                </option>
              ))}
            </select>
          </span>
        ) : null}
        {conCodice ? (
          <span className="ricerca__codice">
            <label htmlFor={`${id}-codice`}>{t("sito.ricerca.codice_promo")}</label>
            <input
              id={`${id}-codice`}
              name="codice"
              value={codice}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setCodice(e.target.value)}
            />
          </span>
        ) : (
          <button type="button" className="collegamento" onClick={() => setConCodice(true)}>
            {t("ricercaHTML.ho_un_codice")}
          </button>
        )}
      </div>
      {!config ? (
        <p className="ricerca__errore" role="status">
          {t("sito.ricerca.non_disponibile")}
        </p>
      ) : messaggio ? (
        <p className="ricerca__errore" id={errId} role="alert">
          {messaggio}
        </p>
      ) : null}
      {calendario ? (
        <Calendario
          dal={dal}
          al={al}
          min={oggi}
          parte={calendario}
          onDate={(d, r) => {
            setDal(d);
            setAl(r);
            setProblema(null);
          }}
          onChiudi={() => setCalendario(null)}
        />
      ) : null}
    </form>
  );
}

const tuttoIlGiorno = Array.from(
  { length: 96 },
  (_, i) =>
    `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`,
);
function primaUtile(orari: string[]): string {
  return orari.find((o) => o >= "10:00") ?? orari[0]!;
}

export function testoProblema(
  p: ProblemaRicerca,
  t: (k: string, v?: Record<string, string | number>) => string,
  locale: string,
): string {
  switch (p.codice) {
    case "sede":
      return t("err_sede");
    case "sede_riconsegna":
      return t("sito.ricerca.sede_riconsegna");
    case "date":
      return t("sito.ricerca.date");
    case "ordine":
      return t("err_date");
    case "preavviso":
      return t("sito.ricerca.preavviso", { ore: p.ore });
    case "chiusa":
      return t(`sito.ricerca.chiusa.${p.parte}`);
    case "stagione":
      return t("sito.ricerca.stagione", {
        sede: p.sede.name,
        dal: giornoDellAnno(p.sede.seasonStart ?? "01-01", locale),
        al: giornoDellAnno(p.sede.seasonEnd ?? "12-31", locale),
      });
  }
}

function CampoSede({
  nome,
  etichetta,
  valore,
  sedi,
  onCambia,
  errore,
  descritto,
}: {
  nome: string;
  etichetta: string;
  valore: string;
  sedi: WBranch[];
  onCambia: (v: string) => void;
  errore?: boolean;
  descritto?: string | undefined;
}) {
  const { t } = useLingua();
  const id = useId();
  return (
    <div className={`campo-r${errore ? " errore" : ""}`}>
      <Icona nome="pin" />
      <span className="campo-r__testo">
        <label className="campo-r__etichetta" htmlFor={id}>
          {etichetta}
        </label>
        <select
          id={id}
          name={nome}
          value={valore}
          onChange={(e) => onCambia(e.target.value)}
          aria-invalid={errore || undefined}
          aria-describedby={errore ? descritto : undefined}
          required
        >
          <option value="" disabled>
            {t("sede_ph")}
          </option>
          {sedi.map((s) => (
            <option key={s.id} value={s.code}>
              {s.name}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}

function CampoData({
  etichetta,
  etichettaOra,
  nomeData,
  nomeOra,
  data,
  ora,
  min,
  orari,
  gruppi,
  etichettaFuori,
  onData,
  onOra,
  onCalendario,
  errore,
  descritto,
}: {
  etichetta: string;
  etichettaOra: string;
  nomeData: string;
  nomeOra: string;
  data: string;
  ora: string;
  min: string;
  orari: string[];
  gruppi?: { normali: string[]; fuori: string[] } | null;
  etichettaFuori?: string;
  onData: (v: string) => void;
  onOra: (v: string) => void;
  onCalendario: () => void;
  errore?: boolean;
  descritto?: string | undefined;
}) {
  const { t } = useLingua();
  const id = useId();
  return (
    <div className={`campo-r${errore ? " errore" : ""}`}>
      <button
        type="button"
        className="campo-r__cal"
        onClick={onCalendario}
        aria-label={`${t("sito.ricerca.apri_calendario")}: ${etichetta}`}
      >
        <Icona nome="cal" />
      </button>
      <span className="campo-r__testo">
        <label className="campo-r__etichetta" htmlFor={`${id}-d`}>
          {etichetta}
        </label>
        <span className="campo-r__coppia">
          <input
            id={`${id}-d`}
            type="date"
            name={nomeData}
            value={data}
            min={min}
            onChange={(e) => e.target.value && onData(e.target.value)}
            aria-invalid={errore || undefined}
            aria-describedby={errore ? descritto : undefined}
            required
          />
          <select
            name={nomeOra}
            value={ora}
            onChange={(e) => onOra(e.target.value)}
            aria-label={etichettaOra}
          >
            {gruppi && gruppi.fuori.length && gruppi.normali.length ? (
              <>
                <optgroup label={t("sito.ricerca.orario_sede")}>
                  {gruppi.normali.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={etichettaFuori}>
                  {gruppi.fuori.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </optgroup>
              </>
            ) : gruppi && gruppi.fuori.length ? (
              <optgroup label={etichettaFuori}>
                {gruppi.fuori.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </optgroup>
            ) : (
              (orari.length ? orari : [ora]).map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))
            )}
          </select>
        </span>
      </span>
    </div>
  );
}
