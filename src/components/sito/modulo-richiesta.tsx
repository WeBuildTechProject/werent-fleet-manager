/**
 * Modulo di richiesta (pacchetto P12) per Aziende, Partner, Mensile, Lavora con noi e Contatti: campi minimi per tipo
 * (solo ciò che serve a rispondere, API-SITO §3quater), presa visione della privacy, Turnstile con la chiave di
 * `/config`, campo trappola. Invio con `inviaRichiesta` (src/lib/sito/richieste.ts, unico punto che parla col
 * gestionale). Se il gestionale non risponde: errore con l'email di booking@ e i campi restano come sono.
 */
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { Turnstile } from "@/components/booking/turnstile";
import { useLingua } from "@/i18n/contesto";
import { company } from "@/lib/company";
import { nomeModelli } from "@/lib/sito/prenotazione";
import { RE_DATA, RE_EMAIL, RE_PIVA, RE_SDI, inviaRichiesta, type TipoRichiesta } from "@/lib/sito/richieste";
import type { WConfig } from "@/lib/werent-booking.functions";

import { ErroreCampo, descrittoDa, fuocoSulPrimoErrore } from "./errore-campo";
import { Icona } from "./icona";
import { Riquadro } from "./percorso";

type Campo =
  | "companyName"
  | "vatNumber"
  | "sdiCode"
  | "pec"
  | "branchId"
  | "contactName"
  | "email"
  | "phone"
  | "rentalsPerMonth"
  | "activity"
  | "startDate"
  | "durationMonths"
  | "categoryId"
  | "message";

/** Campi per tipo: [campo, obbligatorio]. Ordine = ordine nel modulo. */
const CAMPI: Record<TipoRichiesta, [Campo, boolean][]> = {
  aziende: [
    ["companyName", true],
    ["vatNumber", true],
    ["sdiCode", false],
    ["pec", false],
    ["contactName", true],
    ["email", true],
    ["phone", true],
    ["branchId", true],
    ["rentalsPerMonth", true],
    ["message", false],
  ],
  partner: [
    ["contactName", true],
    ["activity", true],
    ["email", true],
    ["phone", true],
    ["message", true],
  ],
  mensile: [
    ["branchId", true],
    ["categoryId", true],
    ["startDate", true],
    ["durationMonths", true],
    ["contactName", true],
    ["email", true],
    ["phone", true],
    ["message", false],
  ],
  lavoro: [
    ["contactName", true],
    ["email", true],
    ["phone", true],
    ["message", true],
  ],
  contatti: [
    ["contactName", true],
    ["email", true],
    ["phone", false],
    ["branchId", false],
    ["message", true],
  ],
};

/** Fasce di noleggi al mese (solo un'indicazione per chi risponde, nessun prezzo legato). */
const FASCE_NOLEGGI = ["1-5", "6-10", "11-20", "21-50", "50+"];
const AUTOCOMPLETE: Partial<Record<Campo, string>> = {
  companyName: "organization",
  contactName: "name",
  email: "email",
  phone: "tel",
};

function vuoti(tipo: TipoRichiesta): Record<Campo, string> {
  const v = {} as Record<Campo, string>;
  for (const [c] of CAMPI[tipo]) v[c] = c === "durationMonths" ? "1" : "";
  return v;
}

/** Controllo nel browser, con le stesse regole del server (richieste.ts). Restituisce i campi sbagliati. */
export function campiSbagliati(tipo: TipoRichiesta, v: Partial<Record<Campo, string>>): Campo[] {
  const out: Campo[] = [];
  const val = (c: Campo) => (v[c] ?? "").trim();
  for (const [c, obbl] of CAMPI[tipo]) {
    const x = val(c);
    if (obbl && !x) out.push(c);
    else if (c === "email" && x && !RE_EMAIL.test(x)) out.push(c);
    else if (c === "pec" && x && !RE_EMAIL.test(x)) out.push(c);
    else if (c === "vatNumber" && x && !RE_PIVA.test(x)) out.push(c);
    else if (c === "sdiCode" && x && !RE_SDI.test(x)) out.push(c);
    else if (c === "phone" && x && x.length < 5) out.push(c);
    else if (c === "startDate" && x && !RE_DATA.test(x)) out.push(c);
    else if (c === "durationMonths" && x && !(Number.isInteger(Number(x)) && Number(x) >= 1 && Number(x) <= 36)) out.push(c);
  }
  // Aziende: serve il codice SDI oppure la PEC.
  if (tipo === "aziende" && !val("sdiCode") && !val("pec") && !out.includes("sdiCode")) out.push("sdiCode");
  return out;
}

export function ModuloRichiesta({
  tipo,
  config,
  id: idSezione,
  titolo,
  sotto,
}: {
  tipo: TipoRichiesta;
  config: WConfig | null;
  id: string;
  titolo: string;
  sotto?: string;
}) {
  const { t, lingua, percorso } = useLingua();
  const invia = useServerFn(inviaRichiesta);
  const id = useId();
  const [valori, setValori] = useState<Record<Campo, string>>(() => vuoti(tipo));
  const [privacy, setPrivacy] = useState(false);
  const [trappola, setTrappola] = useState("");
  const [gettone, setGettone] = useState<string | null>(null);
  const [giroTurnstile, setGiroTurnstile] = useState(0);
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fuoriServizio, setFuoriServizio] = useState(false);
  const [esito, setEsito] = useState<{ codice: string | null; prova: boolean } | null>(null);
  const titoloEsito = useRef<HTMLDivElement>(null);
  const siteKey = config?.turnstileSiteKey ?? null;
  const sedi = config?.branches ?? [];
  const categorie = config?.categories ?? [];

  const sbagliati = campiSbagliati(tipo, valori);
  const sbagliato = (c: Campo) => prova && sbagliati.includes(c);
  const imposta = (c: Campo, x: string) => setValori((v) => ({ ...v, [c]: x }));

  const nuovoGettone = () => {
    setGettone(null);
    setGiroTurnstile((n) => n + 1);
  };

  const manda = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    setFuoriServizio(false);
    // (controllo di qualità del 16/12/2026, n. 14) Fuoco sul primo campo sbagliato.
    if (sbagliati.length || !privacy) fuocoSulPrimoErrore(e.currentTarget);
    if (sbagliati.length || !privacy || (siteKey && !gettone) || occupato) return;
    setOccupato(true);
    const dati: Record<string, unknown> = { kind: tipo, lang: lingua, acceptPrivacy: true, turnstileToken: gettone, website: trappola || null };
    for (const [c] of CAMPI[tipo]) {
      const x = valori[c].trim();
      if (c === "durationMonths") dati[c] = Number(x);
      else if (x) dati[c] = c === "sdiCode" ? x.toUpperCase() : x;
    }
    try {
      const r = await invia({ data: dati });
      if (r.ok) {
        setEsito({ codice: r.codice, prova: r.prova });
        requestAnimationFrame(() => titoloEsito.current?.focus());
        return;
      }
      if (r.errore === "unreachable") setFuoriServizio(true);
      else setErrore(t(`sito.richiesta.errore_${r.errore}`));
      // Un gettone di Turnstile vale una volta sola.
      nuovoGettone();
    } catch {
      setFuoriServizio(true);
      nuovoGettone();
    } finally {
      setOccupato(false);
    }
  };

  if (esito)
    return (
      <section className="sezione" aria-labelledby={idSezione}>
        <div className="contenitore">
          <div ref={titoloEsito} tabIndex={-1} className="richiesta__esito">
            <Riquadro segno="ok" livello="h2" titolo={t("sito.richiesta.inviata_t")} testo={t("sito.richiesta.inviata")}>
              {esito.codice ? (
                <p className="richiesta__codice">
                  {t("sito.richiesta.numero")} <strong dir="ltr">{esito.codice}</strong>
                </p>
              ) : null}
              {esito.prova ? <p className="nota-piccola">{t("sito.richiesta.prova")}</p> : null}
            </Riquadro>
            {/* Il titolo della sezione resta per l'indice della pagina; è nascosto alla vista. */}
            <h2 id={idSezione} className="sr">
              {titolo}
            </h2>
          </div>
        </div>
      </section>
    );

  const etichetta = (c: Campo, obbl: boolean) => (
    <>
      {t(`sito.richiesta.campo.${c}`)}
      {obbl ? null : <span className="campo__facoltativo"> ({t("sito.richiesta.facoltativo")})</span>}
    </>
  );
  const aiuto = (c: Campo): string | null =>
    c === "vatNumber" || c === "sdiCode" || c === "rentalsPerMonth" || c === "startDate" || c === "phone" ? t(`sito.richiesta.aiuto.${c}`) : null;

  const campo = (c: Campo, obbl: boolean): ReactNode => {
    const fid = `${id}-${c}`;
    const a = aiuto(c);
    // (controllo di qualità del 16/12/2026, n. 14) Testo sotto il campo: vuoto o email scritta male. Gli altri formati
    // (partita IVA, SDI, data…) li spiega già l'aiuto del campo, collegato anche lui.
    const vuoto = !valori[c].trim();
    const tipoErrore = !sbagliato(c) ? null : vuoto ? "vuoto" : c === "email" || c === "pec" ? "email" : null;
    const comuni = {
      id: fid,
      value: valori[c],
      required: obbl,
      "aria-invalid": sbagliato(c) || undefined,
      "aria-describedby": descrittoDa(tipoErrore && `${fid}-errore`, a && `${fid}-aiuto`),
    };
    let input: ReactNode;
    if (c === "message")
      input = <textarea {...comuni} maxLength={4000} rows={5} onChange={(e) => imposta(c, e.target.value)} />;
    else if (c === "branchId")
      input = (
        <select {...comuni} onChange={(e) => imposta(c, e.target.value)}>
          <option value="">{t("sito.richiesta.scegli")}</option>
          {sedi.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      );
    else if (c === "categoryId")
      input = (
        <select {...comuni} onChange={(e) => imposta(c, e.target.value)}>
          <option value="">{t("sito.richiesta.scegli")}</option>
          {categorie.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
              {k.exampleModels ? ` · ${nomeModelli(k.exampleModels, t("o_simile"))}` : ""}
            </option>
          ))}
        </select>
      );
    else if (c === "rentalsPerMonth")
      input = (
        <select {...comuni} onChange={(e) => imposta(c, e.target.value)}>
          <option value="">{t("sito.richiesta.scegli")}</option>
          {FASCE_NOLEGGI.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      );
    else if (c === "durationMonths")
      input = <input {...comuni} type="number" inputMode="numeric" min={1} max={36} step={1} dir="ltr" onChange={(e) => imposta(c, e.target.value)} />;
    else if (c === "startDate")
      input = <input {...comuni} type="date" dir="ltr" min={new Date().toISOString().slice(0, 10)} onChange={(e) => imposta(c, e.target.value)} />;
    else
      input = (
        <input
          {...comuni}
          type={c === "email" || c === "pec" ? "email" : c === "phone" ? "tel" : "text"}
          maxLength={c === "contactName" ? 120 : c === "phone" ? 40 : 200}
          autoComplete={AUTOCOMPLETE[c] ?? "off"}
          dir={c === "email" || c === "pec" || c === "phone" || c === "vatNumber" || c === "sdiCode" ? "ltr" : undefined}
          autoCapitalize={c === "sdiCode" || c === "vatNumber" ? "characters" : undefined}
          spellCheck={false}
          onChange={(e) => imposta(c, e.target.value)}
        />
      );
    return (
      <div className={`campo${c === "message" ? " campo--largo" : ""}`} key={c}>
        <label htmlFor={fid}>{etichetta(c, obbl)}</label>
        {input}
        {tipoErrore ? <ErroreCampo id={`${fid}-errore`} tipo={tipoErrore} /> : null}
        {a ? (
          <span className="campo__aiuto" id={`${fid}-aiuto`}>
            {a}
          </span>
        ) : null}
      </div>
    );
  };

  const elenco = CAMPI[tipo];
  const servonoSedi = elenco.some(([c, o]) => (c === "branchId" || c === "categoryId") && o);
  const senzaCatalogo = servonoSedi && (sedi.length === 0 || (tipo === "mensile" && categorie.length === 0));

  return (
    <section className="sezione richiesta" aria-labelledby={idSezione}>
      <div className="contenitore">
        <div className="sezione__testa">
          <div>
            <h2 id={idSezione}>{titolo}</h2>
            {sotto ? <p>{sotto}</p> : null}
          </div>
        </div>
        <form className="blocco richiesta__modulo" onSubmit={manda} noValidate>
          {tipo === "aziende" ? <p className="nota-piccola">{t("sito.richiesta.sdi_o_pec")}</p> : null}
          <div className="campi campi--2">{elenco.map(([c, o]) => campo(c, o))}</div>
          {/* Campo trappola: invisibile alle persone, un nome che i gestori di password non compilano. */}
          <div className="trappola" aria-hidden="true">
            <label htmlFor={`${id}-sito`}>Sito</label>
            <input id={`${id}-sito`} name="werent_hp_url" tabIndex={-1} autoComplete="off" value={trappola} onChange={(e) => setTrappola(e.target.value)} />
          </div>
          <label className="consenso" htmlFor={`${id}-privacy`}>
            <input
              id={`${id}-privacy`}
              type="checkbox"
              checked={privacy}
              required
              aria-invalid={(prova && !privacy) || undefined}
              aria-describedby={prova && !privacy ? `${id}-privacy-errore` : undefined}
              onChange={(e) => setPrivacy(e.target.checked)}
            />
            <span>
              {t("sito.richiesta.privacy")}{" "}
              <a href={percorso("/privacy-policy")} target="_blank" rel="noreferrer">
                {t("sito.richiesta.privacy_link")}
              </a>
            </span>
          </label>
          {prova && !privacy ? <ErroreCampo id={`${id}-privacy-errore`} tipo="spunta" /> : null}
          {siteKey ? (
            <Turnstile key={giroTurnstile} siteKey={siteKey} lang={lingua === "zh" ? "zh-cn" : lingua} onToken={setGettone} className="turnstile" />
          ) : null}
          {prova && sbagliati.length ? (
            <p className="campo__errore" role="alert">
              {t("sito.richiesta.controlla")}
            </p>
          ) : null}
          {prova && !sbagliati.length && !privacy ? (
            <p className="campo__errore" role="alert">
              {t("sito.richiesta.serve_privacy")}
            </p>
          ) : null}
          {prova && !sbagliati.length && privacy && siteKey && !gettone && !occupato && !errore && !fuoriServizio ? (
            <p className="campo__errore" role="alert">
              {t("sito.errori.turnstile_failed")}
            </p>
          ) : null}
          {senzaCatalogo ? <p className="avviso-riga">{t("sito.richiesta.senza_sedi", { email: company.email })}</p> : null}
          {errore ? (
            <p className="campo__errore" role="alert">
              {errore}
            </p>
          ) : null}
          {fuoriServizio ? (
            <div className="avviso-riga avviso-riga--errore" role="alert">
              <Icona nome="info" />
              <p>
                {t("sito.richiesta.non_inviata")}{" "}
                <a href={`mailto:${company.email}`}>
                  <bdi dir="ltr">{company.email}</bdi>
                </a>
              </p>
            </div>
          ) : null}
          <div>
            <button className="btn btn--primario btn--grande" type="submit" disabled={occupato} aria-disabled={occupato}>
              {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="posta" />}
              {t("sito.richiesta.invia")}
            </button>
          </div>
          <p className="nota-piccola">{t("sito.richiesta.nota")}</p>
        </form>
      </div>
    </section>
  );
}
