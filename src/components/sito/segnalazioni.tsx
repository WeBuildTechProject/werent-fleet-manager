/**
 * Modulo e stato delle segnalazioni dell'area cliente (gestionale 1.0.264). Il 112 sta nella pagina, sopra questo modulo,
 * e torna accanto a ogni errore: chi ha un'urgenza non deve aspettare una risposta del sito.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { useLingua } from "@/i18n/contesto";
import { codiceEccezione } from "@/lib/sito/chiamate";
import { branches } from "@/lib/company";
import { inviaConChiave, type Invio } from "@/lib/sito/chiave-invio";
import { ACCEPT_FILE } from "@/lib/sito/file";
import { istante } from "@/lib/sito/formati";
import { hrefTelefono } from "@/lib/sito/prenotazione";
import {
  MAX_FOTO,
  STATI_SEGNALAZIONE,
  TIPI_SEGNALAZIONE,
  areaMandaSegnalazione,
  areaSegnalazioni,
  chiedeFeriti,
  chiedeGuida,
  fotoEscluse,
  noleggioProposto,
  segnalabili,
  type Segnalazione,
  type TipoSegnalazione,
} from "@/lib/sito/segnalazioni";

import { AvvisoErrore, LETTURA, mandaFile, useErroreArea, useNoleggi, useUltimoValido } from "./area";
import { Icona } from "./icona";

/** 112 e telefoni delle sedi, da premere: accanto a un'urgenza o a un errore non si cerca il numero nella pagina. */
function Telefoni() {
  return (
    <p className="segnala-telefoni">
      <a className="segnala-urgenza__112" href="tel:112">
        <bdi dir="ltr">112</bdi>
      </a>
      {branches.map((b) => (
        <a key={b.id} className="btn btn--contorno" href={b.phoneHref}>
          <Icona nome="tel" />
          {b.breve} <bdi dir="ltr">{b.phone}</bdi>
        </a>
      ))}
    </p>
  );
}

/** Accesso scaduto a metà: si rientra in un'altra scheda, così testo e foto di questa pagina restano. */
function Rientra() {
  const { t, percorso } = useLingua();
  return (
    <>
      <p>{t("sito.segnala.rientra")}</p>
      <p>
        <a className="btn btn--contorno" href={percorso("/accedi")} target="_blank" rel="noopener">
          {t("sito.area.vai_accedi")}
        </a>
      </p>
    </>
  );
}

/** Foto scelta, con un numero suo: due foto del telefono possono avere lo stesso nome. */
type Foto = { n: number; file: File };
type Mancata = Foto & { errore: string };

export function Segnalazioni() {
  const { t, lingua, info } = useLingua();
  const leggi = useServerFn(areaSegnalazioni);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["area-segnalazioni", lingua], queryFn: () => leggi({ data: { lang: lingua } }), ...LETTURA });
  const { dati, errore } = useUltimoValido(q);
  const rileggi = () => void qc.invalidateQueries({ queryKey: ["area-segnalazioni"] });
  return (
    <>
      {dati?.soccorso ? (
        <p className="carta segnala-soccorso">
          <span>{t("sito.segnala.soccorso")}</span>
          <a className="btn btn--contorno" href={hrefTelefono(dati.soccorso)}>
            <Icona nome="tel" />
            <bdi dir="ltr">{dati.soccorso}</bdi>
          </a>
        </p>
      ) : null}
      {/* Spente proprio adesso nel gestionale: niente modulo, ma le segnalazioni già fatte si vedono ancora. */}
      {dati?.accese === false ? null : <Modulo dopo={rileggi} />}
      <section className="carta" aria-labelledby="t-elenco">
        <h2 id="t-elenco" className="area-h2">
          {t("segnalazioniHTML.le_tue_segnalazioni")}
        </h2>
        {errore ? <AvvisoErrore codice={errore} /> : null}
        {q.isPending ? (
          <p className="nota-piccola">{t("sito.area.caricamento")}</p>
        ) : !dati ? null : dati.elenco.length === 0 ? (
          <p>{t("segnalazioniHTML.nessuna_segnalazione_quando_ne_mandi")}</p>
        ) : (
          <ul className="segnala-elenco">
            {dati.elenco.map((s) => (
              <li key={s.code}>
                <div>
                  <strong>{(TIPI_SEGNALAZIONE as readonly string[]).includes(s.type) ? t(`sito.segnala.tipo.${s.type}`) : s.type}</strong>
                  <span className="nota-piccola">
                    <bdi dir="ltr">{s.code}</bdi> · <bdi dir="ltr">{s.reservationCode}</bdi>
                    {s.createdAt ? ` · ${istante(s.createdAt, info.locale)}` : ""}
                    {s.photos ? ` · ${t("sito.segnala.foto_n", { n: s.photos })}` : ""}
                  </span>
                </div>
                <span className={`stato${s.status === "chiusa" ? " stato--ok" : ""}`}>
                  {(STATI_SEGNALAZIONE as readonly string[]).includes(s.status) ? t(`sito.segnala.stato.${s.status}`) : s.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function SiNo({ nome, domanda, valore, cambia, sbagliato }: { nome: string; domanda: string; valore: boolean | null; cambia: (v: boolean) => void; sbagliato: boolean }) {
  const { t } = useLingua();
  return (
    <fieldset className="segnala-sino">
      <legend>{domanda}</legend>
      {[true, false].map((v) => (
        <label key={String(v)} className="consenso">
          <input type="radio" name={nome} checked={valore === v} aria-invalid={sbagliato || undefined} onChange={() => cambia(v)} />
          <span>{t(v ? "sito.segnala.si" : "sito.segnala.no")}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** «2026-12-15T21:05» dell'orologio del cliente, per il massimo del campo: l'ora non può essere nel futuro. */
const adessoLocale = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function Modulo({ dopo }: { dopo: () => void }) {
  const { t, lingua, info } = useLingua();
  const id = useId();
  const noleggi = useNoleggi();
  const testoErrore = useErroreArea();
  const manda = useServerFn(areaMandaSegnalazione);
  const elenco = noleggi.data?.ok ? segnalabili(noleggi.data.data) : [];
  const [scelto, setScelto] = useState<string | null>(null);
  const noleggio = scelto ?? noleggioProposto(elenco);
  const [tipo, setTipo] = useState<TipoSegnalazione | "">("");
  const [guida, setGuida] = useState<boolean | null>(null);
  const [feriti, setFeriti] = useState<boolean | null>(null);
  const [testo, setTesto] = useState("");
  const [dove, setDove] = useState("");
  const [quando, setQuando] = useState("");
  const [telefono, setTelefono] = useState("");
  const [foto, setFoto] = useState<Foto[]>([]);
  const [escluse, setEscluse] = useState(0);
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatta, setFatta] = useState<Segnalazione | null>(null);
  const [mancate, setMancate] = useState<Mancata[]>([]);
  const invio = useRef<Invio | null>(null);
  const contaFoto = useRef(0);
  const campoFoto = useRef<HTMLInputElement>(null);
  const esito = useRef<HTMLElement>(null);

  useEffect(() => {
    if (fatta) esito.current?.focus();
  }, [fatta]);

  const ora = quando ? new Date(quando) : null;
  const sbagliati = {
    noleggio: !noleggio,
    tipo: !tipo,
    guida: chiedeGuida(tipo) && guida === null,
    feriti: chiedeFeriti(tipo) && feriti === null,
    testo: testo.trim().length < 5,
    quando: ora !== null && (Number.isNaN(ora.getTime()) || ora.getTime() > Date.now() + 60_000),
  };
  const valido = !Object.values(sbagliati).some(Boolean);

  const mandaFoto = async (codice: string, daMandare: Foto[]) => {
    const no: Mancata[] = [];
    // Una alla volta: per strada la rete è poca. Rimandarne una già arrivata non la raddoppia.
    for (const f of daMandare) {
      const r = await mandaFile(`/api/sito/area/segnalazioni?code=${encodeURIComponent(codice)}`, f.file);
      if (!r.ok) no.push({ n: f.n, file: f.file, errore: r.code });
    }
    setMancate(no);
    if (daMandare.length) dopo();
  };

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    if (!valido || occupato) return;
    setOccupato(true);
    const dati = {
      reservationCode: noleggio,
      type: tipo,
      message: testo.trim(),
      // Le risposte a domande non più visibili (tipo cambiato dopo) non partono.
      ...(chiedeGuida(tipo) ? { vehicleDrivable: guida } : {}),
      ...(chiedeFeriti(tipo) ? { injuries: feriti } : {}),
      location: dove.trim() || null,
      occurredAt: ora ? ora.toISOString() : null,
      phone: telefono.trim() || null,
      lang: lingua,
    };
    try {
      const r = await inviaConChiave(invio, dati, (chiave) => manda({ data: { chiave, dati } }));
      if (r.ok) {
        invio.current = null;
        setFatta(r.data);
        dopo();
        await mandaFoto(r.data.code, foto);
      } else setErrore(r.code); // anche l'accesso scaduto: ricaricare la pagina farebbe perdere testo e foto
    } catch (err) {
      setErrore(codiceEccezione(err));
    } finally {
      setOccupato(false);
    }
  };

  const daCapo = () => {
    setFatta(null);
    setTipo("");
    setGuida(null);
    setFeriti(null);
    setTesto("");
    setDove("");
    setQuando("");
    setFoto([]);
    setEscluse(0);
    setMancate([]);
    setProva(false);
  };

  if (fatta)
    return (
      <section className="carta segnala-fatta" aria-labelledby={`${id}-fatta`} ref={esito} tabIndex={-1}>
        <h2 id={`${id}-fatta`} className="area-h2">
          <Icona nome="check" />
          {t("sito.segnala.inviata_t")}
        </h2>
        <p>{t("sito.segnala.inviata", { codice: fatta.code })}</p>
        {fatta.urgent ? (
          <div className="avviso-riga avviso-riga--errore segnala-urgente">
            <Icona nome="tel" />
            <div>
              <p>
                <strong>{t("sito.segnala.urgente_p")}</strong>
              </p>
              <Telefoni />
            </div>
          </div>
        ) : null}
        <div aria-live="polite">
          {occupato ? <p className="nota-piccola">{t("sito.segnala.invio")}</p> : null}
          {!occupato && mancate.length ? (
            <div className="avviso-riga avviso-riga--errore">
              <Icona nome="info" />
              <div>
                <p>{t("sito.segnala.foto_non_passate")}</p>
                <ul>
                  {mancate.map((f) => (
                    <li key={f.n}>
                      <bdi>{f.file.name}</bdi>: {testoErrore(f.errore)}
                    </li>
                  ))}
                </ul>
                {mancate.some((f) => f.errore === "member_auth") ? <Rientra /> : null}
              </div>
            </div>
          ) : null}
        </div>
        <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
          {!occupato && mancate.length ? (
            <button
              type="button"
              className="btn btn--primario"
              onClick={() => {
                setOccupato(true);
                void mandaFoto(fatta.code, mancate).finally(() => setOccupato(false));
              }}
            >
              {t("sito.segnala.foto_rimanda")}
            </button>
          ) : null}
          <button type="button" className="btn btn--contorno" disabled={occupato} onClick={daCapo}>
            {t("sito.segnala.altra")}
          </button>
        </div>
      </section>
    );

  if (noleggi.isPending) return <p className="nota-piccola">{t("sito.area.caricamento")}</p>;
  if (!noleggi.data?.ok) return <AvvisoErrore codice={noleggi.data ? noleggi.data.code : codiceEccezione(noleggi.error)} />;
  if (!elenco.length) return <p className="carta">{t("segnalazioniHTML.puoi_fare_una_segnalazione_quando")}</p>;

  const facoltativo = <span className="campo__facoltativo"> {t("segnalazioniHTML.facoltativo")}</span>;
  return (
    <section className="carta" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="area-h2">
        {t("segnalazioniHTML.nuova_segnalazione")}
      </h2>
      <form className="segnala-modulo" onSubmit={invia} noValidate>
        <div className="campi campi--2">
          <div className="campo">
            <label htmlFor={`${id}-noleggio`}>{t("segnalazioniHTML.noleggio")}</label>
            <select id={`${id}-noleggio`} name="noleggio" value={noleggio} required aria-invalid={(prova && sbagliati.noleggio) || undefined} onChange={(e) => setScelto(e.target.value)}>
              <option value="">{t("sito.richiesta.scegli")}</option>
              {elenco.map((n) => (
                <option key={n.code} value={n.code}>
                  {n.code} · {istante(n.pickupAt, info.locale)}
                  {n.categoryName ? ` · ${n.categoryName}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor={`${id}-tipo`}>{t("segnalazioniHTML.cosa_e_successo")}</label>
            <select id={`${id}-tipo`} name="tipo" value={tipo} required aria-invalid={(prova && sbagliati.tipo) || undefined} onChange={(e) => setTipo(e.target.value as TipoSegnalazione | "")}>
              <option value="">{t("sito.richiesta.scegli")}</option>
              {TIPI_SEGNALAZIONE.map((k) => (
                <option key={k} value={k}>
                  {t(`sito.segnala.tipo.${k}`)}
                </option>
              ))}
            </select>
          </div>
          {chiedeFeriti(tipo) ? <SiNo nome="feriti" domanda={t("segnalazioniHTML.ci_sono_feriti")} valore={feriti} cambia={setFeriti} sbagliato={prova && sbagliati.feriti} /> : null}
          {chiedeGuida(tipo) ? <SiNo nome="guida" domanda={t("segnalazioniHTML.il_mezzo_si_puo_ancora")} valore={guida} cambia={setGuida} sbagliato={prova && sbagliati.guida} /> : null}
          <div className="campo">
            <label htmlFor={`${id}-quando`}>
              {t("segnalazioniHTML.quando")}
              {facoltativo}
            </label>
            <input id={`${id}-quando`} name="quando" type="datetime-local" dir="ltr" value={quando} max={adessoLocale()} aria-invalid={(prova && sbagliati.quando) || undefined} onChange={(e) => setQuando(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-dove`}>
              {t("segnalazioniHTML.dove")} {t("segnalazioniHTML.indirizzo_o_luogo")}
              {facoltativo}
            </label>
            <input id={`${id}-dove`} name="dove" value={dove} maxLength={300} onChange={(e) => setDove(e.target.value)} />
          </div>
          <div className="campo campo--largo">
            <label htmlFor={`${id}-testo`}>{t("segnalazioniHTML.raccontaci_cosa_e_successo")}</label>
            <textarea id={`${id}-testo`} name="testo" value={testo} rows={5} maxLength={3000} required aria-invalid={(prova && sbagliati.testo) || undefined} onChange={(e) => setTesto(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor={`${id}-tel`}>
              {t("segnalazioniHTML.telefono_per_richiamarti")}
              {facoltativo}
            </label>
            <input id={`${id}-tel`} name="telefono" type="tel" autoComplete="tel" dir="ltr" value={telefono} maxLength={40} onChange={(e) => setTelefono(e.target.value)} />
          </div>
        </div>
        <div className="segnala-foto">
          <strong>
            {t("segnalazioniHTML.foto_e_documenti")}
            {facoltativo}
          </strong>
          <p className="nota-piccola" id={`${id}-foto`}>
            {t("sito.segnala.foto_aiuto", { n: MAX_FOTO })}
          </p>
          {foto.length ? (
            <ul>
              {foto.map((f) => (
                <li key={f.n}>
                  <bdi>{f.file.name}</bdi>
                  <button type="button" className="link-bottone" onClick={() => {
                    setFoto((x) => x.filter((y) => y.n !== f.n));
                    setEscluse(0);
                  }}>
                    <Icona nome="x" />
                    <span className="sr">{t("sito.segnala.foto_togli", { nome: f.file.name })}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <input
            ref={campoFoto}
            type="file"
            multiple
            accept={ACCEPT_FILE}
            hidden
            tabIndex={-1}
            aria-label={t("sito.segnala.foto_aggiungi")}
            onChange={(e) => {
              const nuove = [...(e.target.files ?? [])].map((file) => ({ n: ++contaFoto.current, file }));
              setFoto([...foto, ...nuove].slice(0, MAX_FOTO));
              setEscluse(fotoEscluse(foto.length, nuove.length));
              e.target.value = "";
            }}
          />
          <div aria-live="polite">
            {escluse ? <p className="campo__errore">{t("sito.segnala.foto_troppe", { n: MAX_FOTO, m: escluse })}</p> : null}
          </div>
          <button type="button" className="btn btn--contorno" disabled={foto.length >= MAX_FOTO} aria-describedby={`${id}-foto`} onClick={() => campoFoto.current?.click()}>
            <Icona nome="foto" />
            {t("sito.segnala.foto_aggiungi")}
          </button>
        </div>
        {prova && !valido ? (
          <p className="campo__errore" role="alert">
            {t("sito.richiesta.controlla")}
          </p>
        ) : null}
        {errore ? (
          <div className="avviso-riga avviso-riga--errore" role="alert">
            <Icona nome="info" />
            <div>
              {errore === "member_auth" ? <Rientra /> : <p>{testoErrore(errore)}</p>}
              <p>{t("sito.segnala.errore_chiama")}</p>
              <Telefoni />
            </div>
          </div>
        ) : null}
        <button className="btn btn--primario btn--grande" type="submit" disabled={occupato}>
          {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="posta" />}
          {occupato ? t("sito.segnala.invio") : t("segnalazioniHTML.invia_la_segnalazione")}
        </button>
      </form>
    </section>
  );
}
