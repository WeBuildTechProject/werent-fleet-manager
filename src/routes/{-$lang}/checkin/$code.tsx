/**
 * Check-in online (pacchetto P11, `paginaCheckin` della demo) collegato al gestionale 1.0.259 (API-SITO §3quinquies
 * punto 9; decisioni del responsabile del 14/12/2026). Si apre dal link «Gestisci» (email di conferma o area cliente) con
 * il gettone `t`. Tre passi, ricalcolati dal gestionale a ogni risposta:
 *  1. dati dei conducenti (principale e aggiuntivi fino a `maxDrivers`), con gli stessi controlli della consegna;
 *  2. foto di patente e documento, fronte e retro, di ogni conducente (JPEG, PNG o PDF fino a 10 MB), «da verificare»;
 *  3. presa visione e accettazione delle condizioni in vigore (testo e versione dal gestionale) con il nome scritto.
 * Il contratto NON si firma online: si firma al banco, dove lo staff controlla gli originali.
 * Il gettone non resta nell'indirizzo (né nella misurazione): la pagina lo toglie e lo tiene nella memoria della scheda
 * (`sessionStorage`), così una ricarica non perde il check-in.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";

import { CaricaDocumento, LETTURA, mandaFile, useErroreArea, useUltimoValido } from "@/components/sito/area";
import { AiutoBox } from "@/components/sito/blocchi";
import { ErroreCampo, descrittoDa, fuocoSulPrimoErrore } from "@/components/sito/errore-campo";
import { Icona } from "@/components/sito/icona";
import { TestoMarkdown } from "@/components/sito/legale";
import { Riquadro } from "@/components/sito/percorso";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_AREA } from "@/i18n/gruppi";
import { TIPI_DOCUMENTO } from "@/lib/sito/area";
import {
  CAMPI_OBBLIGATORI,
  TIPI_DOCUMENTO_IDENTITA,
  campiConducenteSbagliati,
  checkinFirma,
  checkinLeggi,
  checkinSalvaConducente,
  gettoneCheckin,
  giaSalvato,
  cosaRifare,
  avvisoPosto,
  postoLiberato,
  passoAttivo,
  type CheckinConducente,
  type CheckinStato,
  perCheChiuso,
} from "@/lib/sito/checkin";
import { codiceEccezione } from "@/lib/sito/chiamate";
import { dataLunga, istante } from "@/lib/sito/formati";
import { paesi } from "@/lib/sito/paesi";
import { datiPagina, paginaPrivata } from "@/lib/sito/pagina";

export const Route = createFileRoute("/{-$lang}/checkin/$code")({
  validateSearch: (s: Record<string, unknown>) => (typeof s["t"] === "string" ? { t: s["t"].slice(0, 64) } : {}),
  loader: ({ params }) => datiPagina(params.lang, CHIAVI_AREA, false),
  head: ({ loaderData }) => paginaPrivata("/checkin", "sito.checkin.titolo", CHIAVI_AREA).head({ loaderData }),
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

const memoria = (numero: string) => `werent-checkin:${numero}`;

function Contenuto() {
  const { t } = useLingua();
  const { code } = Route.useParams();
  const { t: dalLink } = Route.useSearch();
  const numero = /^[A-Za-z0-9-]{4,40}$/.test(code) ? code.toUpperCase() : null;
  // undefined = ancora da leggere (prima del rendering nel browser), gettone null = nessun gettone. Con il numero: il
  // gettone già letto vale solo per la sua prenotazione.
  const [letto, setLetto] = useState<{ numero: string | null; gettone: string | null } | undefined>(undefined);
  const gettone = letto === undefined || letto.numero !== numero ? undefined : letto.gettone;
  useEffect(() => {
    if (!numero) return setLetto({ numero: null, gettone: null });
    let inMemoria: string | null = null;
    try {
      if (dalLink) sessionStorage.setItem(memoria(numero), dalLink);
      else inMemoria = sessionStorage.getItem(memoria(numero));
    } catch {
      // memoria della scheda non disponibile (navigazione privata rigida): vale il gettone del link
    }
    // replaceState qui sotto fa ripassare di qui senza `t`: il gettone già letto resta (gettoneCheckin).
    setLetto((prima) => ({ numero, gettone: gettoneCheckin(dalLink, inMemoria, prima?.numero === numero ? prima.gettone : null) }));
    if (dalLink) window.history.replaceState(null, "", window.location.pathname);
  }, [numero, dalLink]);

  return (
    <main id="contenuto" tabIndex={-1}>
      <section className="testa-pagina testa-pagina--senza-foto" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro">
          <p className="legale-occhiello">{numero ? <bdi dir="ltr">{numero}</bdi> : null}</p>
          <h1 id="t-pagina">{t("sito.checkin.titolo")}</h1>
          <p className="testa-pagina__sotto">{t("sito.checkin.sotto")}</p>
        </div>
      </section>
      <div className="contenitore area-corpo">
        {gettone === undefined ? (
          <p className="nota-piccola" role="status">
            {t("sito.area.caricamento")}
          </p>
        ) : !numero || !gettone ? (
          <LinkNonValido codice="not_found" />
        ) : (
          <Checkin key={`${numero}:${gettone}`} numero={numero} gettone={gettone} />
        )}
      </div>
      <AiutoBox />
    </main>
  );
}

function LinkNonValido({ codice }: { codice: string }) {
  const { t, percorso } = useLingua();
  const testoErrore = useErroreArea("checkin");
  return (
    <Riquadro segno="errore" livello="h2" titolo={t("sito.checkin.link_t")} testo={testoErrore(codice)}>
      <div className="esito__azioni">
        <a className="btn btn--bianco" href={percorso("/gestisci")}>
          {t("sito.errori.link_expired_btn")}
        </a>
      </div>
    </Riquadro>
  );
}

function Checkin({ numero, gettone }: { numero: string; gettone: string }) {
  const { t, lingua, info } = useLingua();
  const leggi = useServerFn(checkinLeggi);
  const testoErrore = useErroreArea("checkin");
  const chiave = ["checkin", numero, lingua];
  const q = useQuery({ queryKey: chiave, queryFn: () => leggi({ data: { code: numero, t: gettone, lang: lingua } }), ...LETTURA });
  const { dati: st, errore } = useUltimoValido(q);
  const qc = useQueryClient();
  // (gestionale 1.0.260) Un conducente cambiato può annullare l'accettazione e le foto di patente o documento: lo stato
  // che torna dal salvataggio (`steps`, `documents`, `signature`) sostituisce tutto quello che c'era, e si dice cosa rifare.
  const [daRifare, setDaRifare] = useState<{ foto: boolean; firma: boolean } | null>(null);
  const [spostato, setSpostato] = useState<number | null>(null);
  const aggiorna = (nuovo: CheckinStato) => {
    if (st) {
      setDaRifare(cosaRifare(st, nuovo));
      setSpostato(postoLiberato(st, nuovo));
    }
    qc.setQueryData(chiave, { ok: true, data: nuovo });
  };
  const rileggi = () => qc.invalidateQueries({ queryKey: chiave });
  const ultimoLetto = () => {
    const r = qc.getQueryData<{ ok: boolean; data?: CheckinStato }>(chiave);
    return r?.ok ? (r.data ?? null) : null;
  };

  if (q.isPending)
    return (
      <p className="nota-piccola" role="status">
        {t("sito.area.caricamento")}
      </p>
    );
  if (!st) {
    const c = errore ?? "unreachable";
    if (c === "not_found" || c === "link_expired") return <LinkNonValido codice={c} />;
    return (
      <div className={`avviso-riga${c === "site_test_checkin" ? "" : " avviso-riga--errore"}`} role="alert">
        <Icona nome="info" />
        <div style={{ display: "grid", gap: 10 }}>
          <p>{testoErrore(c)}</p>
          {/* (controllo di qualità del 16/12/2026, n. 8) Lettura non riuscita: si riprova senza ricaricare. */}
          {c === "site_test_checkin" ? null : (
            <div>
              <button type="button" className="btn btn--contorno btn--piccolo" disabled={q.isFetching} onClick={() => void rileggi()}>
                {t("sito.prenota.riprova")}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
  const passo = passoAttivo(st);
  const perche = perCheChiuso(st, lingua);
  const chiuso = "testo" in perche ? perche.testo : t(perche.chiave);
  // Senza condizioni pubblicate l'accettazione non si fa dal sito.
  const firmaAlBanco = !st.terms && !st.signature;

  const avviso = avvisoPosto(spostato, st);
  return (
    <>
      {/* Una rilettura andata male non toglie i moduli: resta l'ultimo stato valido, con l'errore qui sopra. */}
      {errore ? (
        <div className="avviso-riga avviso-riga--errore" role="alert">
          <Icona nome="info" />
          <p>{testoErrore(errore)}</p>
        </div>
      ) : null}
      <section className="carta checkin-testa" aria-label={t("sito.checkin.prenotazione")}>
        <dl className="orari">
          {st.categoryName ? (
            <>
              <dt>{t("sito.area.categoria")}</dt>
              <dd>{st.categoryName}</dd>
            </>
          ) : null}
          <dt>{t("ritiro")}</dt>
          <dd>
            {istante(st.pickupAt, info.locale)}
            {st.pickupBranchName ? ` · ${st.pickupBranchName}` : ""}
          </dd>
          <dt>{t("riconsegna")}</dt>
          <dd>{istante(st.returnAt, info.locale)}</dd>
        </dl>
      </section>
      {st.completed ? (
        <Riquadro segno="ok" livello="h2" titolo={t("sito.checkin.fatto_t")} testo={st.verified ? t("sito.checkin.verificato") : t("sito.checkin.fatto_p")} />
      ) : !st.open ? (
        <div className="avviso-riga avviso-riga--errore" role="status">
          <Icona nome="info" />
          <p>{chiuso}</p>
        </div>
      ) : null}
      <ol className="checkin-passi" aria-label={t("sito.checkin.passi")}>
        {(["dati", "documenti", "firma"] as const).map((p, i) => (
          <li key={p} className={st.steps[p] ? "fatto" : passo === p ? "attivo" : undefined} aria-current={passo === p ? "step" : undefined}>
            <span className="checkin-passi__n" aria-hidden="true">
              {st.steps[p] ? <Icona nome="check" /> : i + 1}
            </span>
            <span>
              {t(`sito.checkin.${p}_t`)}
              <span className="sr"> — {st.steps[p] ? t("sito.checkin.passo_fatto") : p === "firma" && firmaAlBanco ? t("sito.checkin.passo_al_banco") : t("sito.checkin.passo_da_fare")}</span>
            </span>
          </li>
        ))}
      </ol>
      {st.warnings.length ? (
        <div className="avviso-riga" role="status">
          <Icona nome="info" />
          <p>{lingua === "it" ? st.warnings.join(" · ") : t("sito.checkin.avviso_scadenza")}</p>
        </div>
      ) : null}
      {daRifare && ((daRifare.foto && !st.steps.documenti) || (daRifare.firma && !st.steps.firma)) ? (
        <div className="avviso-riga" role="status">
          <Icona nome="info" />
          <p>
            {daRifare.foto && !st.steps.documenti ? `${t("sito.checkin.rifai_foto")} ` : ""}
            {daRifare.firma && !st.steps.firma ? t("sito.checkin.rifai_firma") : ""}
          </p>
        </div>
      ) : null}
      {avviso === "manca_principale" ? (
        <div className="avviso-riga avviso-riga--errore" role="alert">
          <Icona nome="info" />
          <p>{t("sito.checkin.stessa_persona", { posto: t("sito.checkin.principale") })}</p>
        </div>
      ) : avviso === "doppione" ? (
        <div className="avviso-riga" role="status">
          <Icona nome="info" />
          <p>{t("sito.checkin.doppione")}</p>
        </div>
      ) : null}
      <Conducenti st={st} numero={numero} gettone={gettone} aggiorna={aggiorna} />
      <Documenti st={st} numero={numero} gettone={gettone} rileggi={() => void rileggi()} />
      <Condizioni st={st} numero={numero} gettone={gettone} aggiorna={aggiorna} rileggi={rileggi} ultimoLetto={ultimoLetto} />
      <p className="avviso-riga">
        <Icona nome="patente" />
        <span>{t("sito.checkin.al_banco")}</span>
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ 1. conducenti */

type Campo =
  | "firstName"
  | "lastName"
  | "birthDate"
  | "birthPlace"
  | "nationality"
  | "email"
  | "phone"
  | "licenseNumber"
  | "licenseCountry"
  | "licenseCategory"
  | "licenseIssuedBy"
  | "licenseIssuedOn"
  | "licenseExpiresOn"
  | "idDocumentType"
  | "idDocumentNumber"
  | "idDocumentIssuedBy"
  | "idDocumentIssuedOn"
  | "idDocumentExpiresOn"
  | "residenceAddress"
  | "residenceCountry";

const GRUPPI: { titolo: string; campi: Campo[] }[] = [
  { titolo: "persona", campi: ["firstName", "lastName", "birthDate", "birthPlace", "nationality"] },
  { titolo: "patente", campi: ["licenseNumber", "licenseCountry", "licenseCategory", "licenseIssuedBy", "licenseIssuedOn", "licenseExpiresOn"] },
  { titolo: "documento", campi: ["idDocumentType", "idDocumentNumber", "idDocumentIssuedBy", "idDocumentIssuedOn", "idDocumentExpiresOn"] },
  { titolo: "contatti", campi: ["email", "phone", "residenceAddress", "residenceCountry"] },
];
const DATE: Campo[] = ["birthDate", "licenseIssuedOn", "licenseExpiresOn", "idDocumentIssuedOn", "idDocumentExpiresOn"];
const SINISTRA: Campo[] = ["email", "phone", "licenseNumber", "licenseCountry", "idDocumentNumber"];
const AUTO: Partial<Record<Campo, string>> = { firstName: "given-name", lastName: "family-name", birthDate: "bday", email: "email", phone: "tel", residenceAddress: "street-address" };

const vuoto = (): Record<Campo, string> => Object.fromEntries(GRUPPI.flatMap((g) => g.campi).map((c) => [c, ""])) as Record<Campo, string>;
/** Per modificare un conducente già salvato: i numeri arrivano mascherati e vanno riscritti. */
const daConducente = (d: CheckinConducente): Record<Campo, string> => ({
  ...vuoto(),
  firstName: d.firstName ?? "",
  lastName: d.lastName ?? "",
  birthDate: d.birthDate ?? "",
  licenseCountry: d.licenseCountry ?? "",
  licenseExpiresOn: d.licenseExpiresOn ?? "",
  idDocumentType: d.idDocumentType ?? "",
  idDocumentExpiresOn: d.idDocumentExpiresOn ?? "",
});

function Sezione({ id, titolo, fatto, children }: { id: string; titolo: string; fatto: boolean; children: ReactNode }) {
  const { t } = useLingua();
  return (
    <section className="carta blocco checkin-sezione" aria-labelledby={id}>
      <h2 id={id} className="area-h2">
        {titolo}
        {fatto ? <span className="stato stato--ok">{t("sito.checkin.passo_fatto")}</span> : null}
      </h2>
      {children}
    </section>
  );
}

function Conducenti({ st, numero, gettone, aggiorna }: { st: CheckinStato; numero: string; gettone: string; aggiorna: (s: CheckinStato) => void }) {
  const { t, info } = useLingua();
  const [aperto, setAperto] = useState<number | null>(st.drivers.length ? null : 1);
  const liberi = Array.from({ length: st.maxDrivers }, (_, i) => i + 1).filter((n) => !st.drivers.some((d) => d.n === n));
  return (
    <Sezione id="t-conducenti" titolo={`1. ${t("sito.checkin.dati_t")}`} fatto={st.steps.dati}>
      <p>{t("sito.checkin.dati_p")}</p>
      {st.drivers.length ? (
        <ul className="area-elenco">
          {st.drivers.map((d) => (
            <li key={d.n} className="checkin-conducente">
              <div>
                <strong>
                  {d.n === 1 ? t("sito.checkin.principale") : t("sito.checkin.aggiuntivo", { n: d.n - 1 })}: {[d.firstName, d.lastName].filter(Boolean).join(" ")}
                </strong>
                <p className="nota-piccola">
                  {t("sito.checkin.campo.licenseNumber")} <bdi dir="ltr">{d.licenseNumber ?? "—"}</bdi>
                  {d.licenseExpiresOn ? ` · ${t("sito.checkin.scade", { data: dataLunga(d.licenseExpiresOn, info.locale) })}` : ""}
                </p>
              </div>
              {st.open && aperto !== d.n ? (
                <button type="button" className="btn btn--contorno" onClick={() => setAperto(d.n)}>
                  {t("sito.checkin.modifica")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {st.open && aperto !== null ? (
        <ModuloConducente
          key={aperto}
          n={aperto}
          iniziale={st.drivers.find((d) => d.n === aperto)}
          numero={numero}
          gettone={gettone}
          fatto={(s) => {
            aggiorna(s);
            setAperto(null);
          }}
          annulla={st.drivers.length ? () => setAperto(null) : undefined}
        />
      ) : null}
      {st.open && aperto === null && liberi.length ? (
        <div>
          <button type="button" className="btn btn--contorno" onClick={() => setAperto(liberi[0]!)}>
            <Icona nome="piu" />
            {st.drivers.some((d) => d.n === 1) ? t("sito.checkin.aggiungi_conducente") : t("sito.checkin.inserisci_principale")}
          </button>
          {st.drivers.some((d) => d.n === 1) ? <p className="nota-piccola">{t("sito.checkin.aggiuntivi_nota", { n: st.maxDrivers - 1 })}</p> : null}
        </div>
      ) : null}
    </Sezione>
  );
}

function ModuloConducente({
  n,
  iniziale,
  numero,
  gettone,
  fatto,
  annulla,
}: {
  n: number;
  iniziale: CheckinConducente | undefined;
  numero: string;
  gettone: string;
  fatto: (s: CheckinStato) => void;
  annulla: (() => void) | undefined;
}) {
  const { t, info } = useLingua();
  const id = useId();
  const salva = useServerFn(checkinSalvaConducente);
  const testoErrore = useErroreArea("checkin");
  const [v, setV] = useState<Record<Campo, string>>(() => (iniziale ? daConducente(iniziale) : vuoto()));
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const sbagliati = campiConducenteSbagliati(v);
  const elencoPaesi = useMemo(() => paesi(info.locale), [info.locale]);

  const invia = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    // (controllo di qualità del 16/12/2026, n. 14) Sul telefono i campi sono una ventina: il fuoco va sul primo sbagliato.
    if (sbagliati.length) fuocoSulPrimoErrore(e.currentTarget);
    if (sbagliati.length || occupato) return;
    setOccupato(true);
    try {
      const r = await salva({ data: { code: numero, t: gettone, n, driver: v } });
      if (r.ok) return fatto(r.data);
      // I dati scritti restano nel modulo: il cliente corregge e salva di nuovo.
      if (r.code === "driver_duplicate" && r.n) setErrore(t("sito.checkin.gia_inserito", { posto: nomePosto(r.n) }));
      else if (r.code === "driver_age_category" && r.n) setErrore(t("sito.checkin.eta_categoria", { n: r.n }));
      // Senza l'età: il testo della ricerca dice «scegli un'altra categoria», che qui non si può più fare.
      else if (r.code === "driver_age_category") setErrore(testoErrore("driver_troppo_giovane"));
      else setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(false);
    }
  };
  const nomePosto = (posto: number) => (posto === 1 ? t("sito.checkin.principale") : t("sito.checkin.aggiuntivo", { n: posto - 1 }));

  const campo = (c: Campo) => {
    const fid = `${id}-${c}`;
    const obbl = (CAMPI_OBBLIGATORI as readonly string[]).includes(c);
    // (controllo di qualità del 16/12/2026, n. 14) Testo sotto il campo sbagliato: vuoto o email scritta male; gli altri
    // formati li spiega l'aiuto del campo.
    const tipoErrore = !(prova && sbagliati.includes(c)) ? null : !v[c].trim() ? "vuoto" : c === "email" ? "email" : null;
    // Dei facoltativi già salvati il gestionale dice solo il nome: un vuoto non li cancella, e qui si dice.
    // (controllo di qualità del 16/12/2026, n. 27) I paesi si scelgono da un elenco; senza elenco (browser senza
    // Intl.DisplayNames) resta il campo con la sigla e il suo aiuto (revisione del 16/12/2026, M1).
    const paese = c === "licenseCountry" || c === "residenceCountry";
    const conElenco = paese && elencoPaesi.length > 0;
    const aiuto = giaSalvato(iniziale, v, c)
      ? t("sito.checkin.gia_salvato")
      : paese && !conElenco
        ? t("sito.checkin.aiuto_paese")
        : (c === "licenseNumber" || c === "idDocumentNumber") && iniziale
          ? t("sito.checkin.riscrivi_numero")
          : null;
    const comuni = {
      id: fid,
      value: v[c],
      required: obbl,
      "aria-invalid": (prova && sbagliati.includes(c)) || undefined,
      "aria-describedby": descrittoDa(tipoErrore && `${fid}-errore`, aiuto && `${fid}-aiuto`),
      onChange: (e: { target: { value: string } }) => setV((x) => ({ ...x, [c]: e.target.value })),
    };
    return (
      <div className="campo" key={c}>
        <label htmlFor={fid}>
          {t(`sito.checkin.campo.${c}`)}
          {obbl ? null : <span className="campo__facoltativo"> ({t("sito.richiesta.facoltativo")})</span>}
        </label>
        {c === "idDocumentType" ? (
          <select {...comuni}>
            <option value="">{t("sito.richiesta.scegli")}</option>
            {TIPI_DOCUMENTO_IDENTITA.map((x, i) => (
              <option key={x} value={x}>
                {t(`sito.checkin.tipo_id.${i}`)}
              </option>
            ))}
          </select>
        ) : conElenco ? (
          // (controllo di qualità del 16/12/2026, n. 27) Elenco dei paesi nella lingua della pagina; il valore resta la
          // sigla di due lettere. Un valore già salvato che non è una sigla dell'elenco resta scelto com'era.
          <select {...comuni} autoComplete={c === "residenceCountry" ? "country" : "off"}>
            <option value="">{t("sito.richiesta.scegli")}</option>
            {v[c] && !elencoPaesi.some((p) => p.codice === v[c]) ? <option value={v[c]}>{v[c]}</option> : null}
            {elencoPaesi.map((p) => (
              <option key={p.codice} value={p.codice}>
                {p.nome}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...comuni}
            type={DATE.includes(c) ? "date" : c === "email" ? "email" : c === "phone" ? "tel" : "text"}
            maxLength={c === "licenseCountry" ? 2 : c === "residenceAddress" ? 200 : 80}
            autoComplete={AUTO[c] ?? "off"}
            dir={SINISTRA.includes(c) || DATE.includes(c) ? "ltr" : undefined}
            autoCapitalize={c === "licenseCountry" || c === "licenseNumber" || c === "idDocumentNumber" ? "characters" : undefined}
            spellCheck={false}
          />
        )}
        {tipoErrore ? <ErroreCampo id={`${fid}-errore`} tipo={tipoErrore} /> : null}
        {aiuto ? (
          <span className="campo__aiuto" id={`${fid}-aiuto`}>
            {aiuto}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <form className="checkin-modulo blocco" onSubmit={invia} noValidate aria-label={n === 1 ? t("sito.checkin.principale") : t("sito.checkin.aggiuntivo", { n: n - 1 })}>
      <h3>{n === 1 ? t("sito.checkin.principale") : t("sito.checkin.aggiuntivo", { n: n - 1 })}</h3>
      {GRUPPI.map((g) => (
        <fieldset key={g.titolo}>
          <legend>{t(`sito.checkin.gruppo.${g.titolo}`)}</legend>
          <div className="campi campi--2">{g.campi.map(campo)}</div>
        </fieldset>
      ))}
      {prova && sbagliati.length ? (
        <p className="campo__errore" role="alert">
          {t("sito.registrati.controlla")}
        </p>
      ) : null}
      {errore ? (
        <p className="campo__errore" role="alert">
          {errore}
        </p>
      ) : null}
      <div className="accedi__azioni">
        <button type="submit" className="btn btn--primario" disabled={occupato} aria-disabled={occupato}>
          {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="check" />}
          {t("sito.checkin.salva_conducente")}
        </button>
        {annulla ? (
          <button type="button" className="btn btn--contorno" onClick={annulla}>
            {t("sito.checkin.annulla")}
          </button>
        ) : null}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ 2. documenti */

function Documenti({ st, numero, gettone, rileggi }: { st: CheckinStato; numero: string; gettone: string; rileggi: () => void }) {
  const { t } = useLingua();
  return (
    <Sezione id="t-documenti" titolo={`2. ${t("sito.checkin.documenti_t")}`} fatto={st.steps.documenti}>
      <p>{t("sito.checkin.documenti_p")}</p>
      {!st.drivers.length ? (
        <p className="nota-piccola">{t("sito.checkin.prima_dati")}</p>
      ) : (
        st.drivers.map((d) => (
          <div key={d.n} className="checkin-doc-conducente">
            <h3>{[d.firstName, d.lastName].filter(Boolean).join(" ") || t("sito.checkin.principale")}</h3>
            <div className="doc-griglia">
              {TIPI_DOCUMENTO.map((k) => {
                const ultimo = d.documents.filter((x) => x.kind === k).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))[0];
                return st.open ? (
                  <CaricaDocumento
                    key={k}
                    titolo={t(`sito.documenti.tipo.${k}`)}
                    stato={ultimo?.status ?? null}
                    caricatoIl={ultimo?.uploadedAt ?? null}
                    invia={(f) => mandaFile(`/api/sito/checkin/${encodeURIComponent(numero)}/documenti?n=${d.n}&kind=${k}`, f, { "x-checkin-t": gettone })}
                    dopo={rileggi}
                    dove="checkin"
                  />
                ) : (
                  <div key={k} className="carta doc-slot">
                    <strong>{t(`sito.documenti.tipo.${k}`)}</strong>
                    <p className="nota-piccola">{ultimo ? t(`sito.documenti.stato.${ultimo.status}`) : t("sito.documenti.mancante")}</p>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </Sezione>
  );
}

/* ------------------------------------------------------------------ 3. condizioni */

function Condizioni({ st, numero, gettone, aggiorna, rileggi, ultimoLetto }: { st: CheckinStato; numero: string; gettone: string; aggiorna: (s: CheckinStato) => void; rileggi: () => Promise<void>; ultimoLetto: () => CheckinStato | null }) {
  const { t, info, lingua } = useLingua();
  const id = useId();
  const firma = useServerFn(checkinFirma);
  const testoErrore = useErroreArea("checkin");
  const [nome, setNome] = useState("");
  const [accetto, setAccetto] = useState(false);
  const [spunte, setSpunte] = useState<Record<string, boolean>>({});
  const [prova, setProva] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const terms = st.terms;
  // Le spunte valgono solo per la versione su cui sono state messe: anche una rilettura dovuta ad altro (una foto, un
  // conducente) può portare un testo nuovo. Il nome scritto resta.
  const versione = terms?.version ?? null;
  const inVista = useRef(versione);
  useEffect(() => {
    if (inVista.current === versione) return;
    inVista.current = versione;
    setAccetto(false);
    setSpunte({});
    setProva(false);
  }, [versione]);
  // (gestionale 1.0.260) Accettazione annullata da un dato cambiato: si riaccetta da capo, niente spunte già messe.
  const accettata = Boolean(st.signature);
  const eraAccettata = useRef(accettata);
  useEffect(() => {
    if (eraAccettata.current && !accettata) {
      setAccetto(false);
      setSpunte({});
      setProva(false);
    }
    eraAccettata.current = accettata;
  }, [accettata]);
  const pronto = st.steps.dati && st.steps.documenti;
  const mancano = terms ? terms.declarations.filter((d) => d.required && !spunte[d.key]) : [];

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setProva(true);
    setErrore(null);
    if (!terms || nome.trim().length < 3 || !accetto || mancano.length || occupato) return;
    setOccupato(true);
    try {
      const r = await firma({ data: { code: numero, t: gettone, name: nome.trim(), accept: true, acceptances: spunte, userAgent: navigator.userAgent.slice(0, 300), termsVersion: terms.version } });
      if (r.ok) return aggiorna(r.data);
      if (r.code === "terms_changed" || r.code === "no_legal_text") {
        // Testo cambiato o tolto mentre si leggeva: si ricarica e le spunte di prima non valgono più (il nome resta).
        setAccetto(false);
        setSpunte({});
        setProva(false);
        await rileggi();
        // Rilettura non riuscita: sopra c'è ancora il testo vecchio, non si dice che è quello in vigore.
        const letto = ultimoLetto();
        if (r.code === "terms_changed" && (!letto || letto.terms?.version === terms.version)) return setErrore(testoErrore("unreachable"));
      }
      setErrore(testoErrore(r.code));
    } catch (e) {
      setErrore(testoErrore(codiceEccezione(e)));
    } finally {
      setOccupato(false);
    }
  };

  return (
    <Sezione id="t-condizioni" titolo={`3. ${t("sito.checkin.firma_t")}`} fatto={st.steps.firma}>
      {terms || st.signature ? <p>{t("sito.checkin.firma_p")}</p> : null}
      <p className="avviso-riga">
        <Icona nome="info" />
        <span>{t("sito.checkin.contratto_al_banco")}</span>
      </p>
      {st.signature ? (
        <p className="avviso-riga" role="status">
          <Icona nome="check" />
          <span>
            {t("sito.checkin.accettate", { data: istante(st.signature.signedAt, info.locale), nome: st.signature.name ?? "" })}
            {st.signature.termsVersion ? (
              <>
                {" "}
                (<bdi dir="ltr">{st.signature.termsVersion}</bdi>)
              </>
            ) : null}
          </span>
        </p>
      ) : !terms ? (
        <p className="avviso-riga" role="status">
          <Icona nome="info" />
          <span>{t("sito.checkin.condizioni_al_banco")}</span>
        </p>
      ) : (
        <>
          <h3>
            {terms.title} <span className="nota-piccola">· {t("sito.checkin.versione", { v: terms.version })}</span>
          </h3>
          {lingua !== "it" ? <p className="nota-piccola">{t("sito.checkin.solo_italiano")}</p> : null}
          <div className="checkin-condizioni" tabIndex={0} role="region" aria-label={terms.title} lang="it" dir="ltr">
            <TestoMarkdown md={terms.body} />
          </div>
          {!pronto ? (
            <p className="nota-piccola">{t("sito.checkin.prima_documenti")}</p>
          ) : st.open ? (
            <form className="blocco" onSubmit={invia} noValidate>
              {terms.declarations.map((d) => (
                <label key={d.key} className="consenso" htmlFor={`${id}-${d.key}`}>
                  <input
                    id={`${id}-${d.key}`}
                    type="checkbox"
                    checked={spunte[d.key] === true}
                    aria-invalid={(prova && d.required && !spunte[d.key]) || undefined}
                    onChange={(e) => setSpunte((x) => ({ ...x, [d.key]: e.target.checked }))}
                  />
                  <span lang="it" dir="ltr">
                    <strong>{d.title}</strong>
                    {d.required ? null : <span className="campo__facoltativo"> ({t("sito.richiesta.facoltativo")})</span>}
                    {d.text ? <> — {d.text}</> : null}
                  </span>
                </label>
              ))}
              <label className="consenso" htmlFor={`${id}-accetto`}>
                <input id={`${id}-accetto`} type="checkbox" checked={accetto} required aria-invalid={(prova && !accetto) || undefined} onChange={(e) => setAccetto(e.target.checked)} />
                <span>{t("sito.checkin.accetto", { v: terms.version })}</span>
              </label>
              <div className="campo">
                <label htmlFor={`${id}-nome`}>{t("sito.checkin.nome_firma")}</label>
                <input id={`${id}-nome`} value={nome} maxLength={160} autoComplete="name" required aria-invalid={(prova && nome.trim().length < 3) || undefined} onChange={(e) => setNome(e.target.value)} />
              </div>
              {prova && (mancano.length || !accetto || nome.trim().length < 3) ? (
                <p className="campo__errore" role="alert">
                  {t("sito.errori.acceptance_required")}
                </p>
              ) : null}
              {errore ? (
                <p className="campo__errore" role="alert">
                  {errore}
                </p>
              ) : null}
              <div>
                <button type="submit" className="btn btn--primario btn--grande" disabled={occupato} aria-disabled={occupato}>
                  {occupato ? <Icona nome="orologio" className="gira" /> : <Icona nome="check" />}
                  {t("sito.checkin.conferma")}
                </button>
              </div>
            </form>
          ) : null}
        </>
      )}
    </Sezione>
  );
}
