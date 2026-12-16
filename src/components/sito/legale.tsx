/**
 * Pagine legali con la grafica nuova (pacchetto P7): privacy, cookie, termini e condizioni, condizioni generali,
 * accessibilità. Stessi indirizzi di prima (/privacy-policy, /cookie-policy, /termini-e-condizioni,
 * /condizioni-generali) più /accessibilita, in 9 lingue.
 * - Italiano: testo integrale dal gestionale (`GET /testi-legali/:tipo`, Markdown semplice). Se il gestionale non
 *   risponde, il testo di prima del sito: privacy da src/lib/privacy.ts, termini e condizioni generali dall'archivio
 *   dei documenti del sito di prima (`legalDocumentsQuery`), cookie e accessibilità dai testi nuovi del sito.
 * - Altre lingue: la sintesi del sito (`sito.legale.*`, allineata alle regole del gestionale, numeri da `/config`) e
 *   in evidenza «In caso di dubbio vale il testo italiano» con il collegamento.
 * - Riquadro «Bozza da approvare» finché un testo della pagina non è approvato, in anteprima e sul sito pubblico: lo
 *   stato è in src/lib/sito/approvazioni.ts (testi del sito) e nel gestionale (testi integrali italiani).
 */
import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";

import { useLingua } from "@/i18n/contesto";
import { percorsoInLingua } from "@/i18n/lingue";
import { ambienteSito } from "@/lib/ambiente";
import { company } from "@/lib/company";
import { privacySections } from "@/lib/privacy";
import { valoriAiuto, type Valori } from "@/lib/sito/aiuto";
import { daApprovare, type TestoDelSito } from "@/lib/sito/approvazioni";
import { dataLunga } from "@/lib/sito/formati";
import { leggiMarkdown, type Blocco, type Pezzo } from "@/lib/sito/markdown";
import { useConsent } from "@/lib/tracking";
import type { TipoLegale, WConfig, WTestoLegale } from "@/lib/werent-booking.functions";

import { Icona } from "./icona";

export const PERCORSI_LEGALI: Record<TipoLegale, string> = {
  privacy: "/privacy-policy",
  cookie: "/cookie-policy",
  termini: "/termini-e-condizioni",
  condizioni: "/condizioni-generali",
  accessibilita: "/accessibilita",
};

/* ------------------------------------------------------------------ Markdown → React */

function Pezzi({ pezzi }: { pezzi: Pezzo[] }) {
  return (
    <>
      {pezzi.map((p, i) => {
        if (p.tipo === "testo") return <Fragment key={i}>{p.testo}</Fragment>;
        if (p.tipo === "grassetto")
          return (
            <strong key={i}>
              <Pezzi pezzi={p.figli} />
            </strong>
          );
        if (p.tipo === "corsivo")
          return (
            <em key={i}>
              <Pezzi pezzi={p.figli} />
            </em>
          );
        const esterno = p.href.startsWith("https://");
        return (
          <a key={i} href={p.href} {...(esterno ? { target: "_blank", rel: "noreferrer" } : {})}>
            <Pezzi pezzi={p.figli} />
          </a>
        );
      })}
    </>
  );
}

export function TestoMarkdown({ md }: { md: string }) {
  const blocchi: Blocco[] = leggiMarkdown(md);
  return (
    <div className="legale-testo">
      {blocchi.map((b, i) => {
        if (b.tipo === "titolo") {
          const Tag = b.livello <= 2 ? "h2" : b.livello === 3 ? "h3" : "h4";
          return (
            <Tag key={i} id={b.id ?? undefined}>
              <Pezzi pezzi={b.pezzi} />
            </Tag>
          );
        }
        if (b.tipo === "elenco") {
          const Tag = b.numerato ? "ol" : "ul";
          return (
            <Tag key={i}>
              {b.voci.map((v, j) => (
                <li key={j}>
                  <Pezzi pezzi={v} />
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={i}>
            <Pezzi pezzi={b.pezzi} />
          </p>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ riquadri comuni */

export function RiquadroBozza({ testi, gestionale }: { testi: readonly TestoDelSito[]; gestionale?: string | undefined }) {
  const { t } = useLingua();
  const mancano = daApprovare(testi, gestionale);
  if (!mancano.length) return null;
  // (14/12/2026) Informative su Consent Mode e provenienza dagli annunci: decisione del responsabile del 14/12/2026
  // (conferma di quella del 06/11), testo ancora da validare col consulente privacy.
  // È una nota per chi approva: solo nell'anteprima.
  const consulente = ambienteSito().anteprima && mancano.includes("misurazione");
  return (
    <p className="legale-avviso legale-avviso--bozza" role="note">
      <Icona nome="info" />
      <span>
        {t("sito.legale.bozza")}
        {consulente ? (
          <>
            {" "}
            <strong>{t("sito.legale.bozza_consulente")}</strong>
          </>
        ) : null}
      </span>
    </p>
  );
}

/**
 * Misurazione e provenienza dagli annunci, in parole semplici (decisione del responsabile del 14/12/2026, conferma
 * di quella del 06/11): tag di Google con Consent Mode v2 «avanzato» e consenso negato di partenza, nessun cookie
 * senza consenso; gclid e parametri UTM nella memoria della scheda, mandati con la prenotazione. Sta nella cookie
 * policy e nella privacy (anche sotto il testo integrale italiano, perché descrive il funzionamento del sito).
 */
export function SezioneMisurazione({ livello = "h2" }: { livello?: "h2" | "h3" }) {
  const { t } = useLingua();
  const H = livello;
  return (
    <section className="legale-testo legale-misurazione" aria-labelledby="t-misurazione">
      <H id="t-misurazione">{t("sito.legale.misura.titolo")}</H>
      <h3>{t("sito.legale.misura.google_t")}</h3>
      <p>{t("sito.legale.misura.google_1")}</p>
      <p>{t("sito.legale.misura.google_2")}</p>
      <p>{t("sito.legale.misura.google_3")}</p>
      <h3>{t("sito.legale.misura.annunci_t")}</h3>
      <p>{t("sito.legale.misura.annunci_1")}</p>
      <p>{t("sito.legale.misura.annunci_2")}</p>
      <p>{t("sito.legale.misura.annunci_3")}</p>
    </section>
  );
}

function RiquadroDubbio({ tipo }: { tipo: TipoLegale }) {
  const { t } = useLingua();
  return (
    <div className="legale-avviso" role="note">
      <Icona nome="info" />
      <span>
        {t("sito.legale.dubbio")}{" "}
        <a href={percorsoInLingua(PERCORSI_LEGALI[tipo], "it")} hrefLang="it" lang="it">
          {t("sito.legale.leggi_italiano")}
        </a>
      </span>
    </div>
  );
}

function DatiSocieta() {
  const { t } = useLingua();
  return (
    <section className="legale-societa" aria-labelledby="t-societa">
      <h2 id="t-societa">{t("sito.legale.societa")}</h2>
      <dl className="orari">
        <dt>{t("paginaLegale.societa")}</dt>
        <dd>{company.name}</dd>
        <dt>{t("paginaLegale.sede_legale")}</dt>
        <dd>
          <bdi dir="ltr">{company.legalAddress}</bdi>
        </dd>
        <dt>{t("paginaLegale.partita_iva")}</dt>
        <dd>
          <bdi dir="ltr">IT{company.vat}</bdi>
        </dd>
      </dl>
    </section>
  );
}

/** Sezioni «titolo + testo» dai testi del sito: la variante «_senza» se `/config` non dà i valori. */
function Sezioni({ voci }: { voci: { titolo: string; testo: string }[] }) {
  return (
    <div className="legale-testo">
      {voci.map((v) => (
        <Fragment key={v.titolo}>
          <h2>{v.titolo}</h2>
          <p>{v.testo}</p>
        </Fragment>
      ))}
    </div>
  );
}

function useValoriLegali(config: WConfig | null) {
  const { info } = useLingua();
  const v: Valori = valoriAiuto(config, info.locale, company.email);
  const base = {
    societa: company.name,
    indirizzo: company.legalAddress,
    piva: company.vat,
    email: company.email,
  };
  const valori = Object.fromEntries(Object.entries({ ...v, ...base }).filter(([, x]) => x !== undefined)) as Record<string, string | number>;
  return { v, valori };
}

/* ------------------------------------------------------------------ testi del sito per tipo */

function SintesiTermini({ config }: { config: WConfig | null }) {
  const { t } = useLingua();
  const { v, valori } = useValoriLegali(config);
  const k = (n: number, ok: boolean) => `sito.legale.termini.s${n}${ok ? "" : "_senza"}`;
  const voci = [
    { titolo: t("sito.legale.termini.s0_t"), testo: t("sito.legale.termini.s0", valori) },
    { titolo: t("sito.legale.termini.s1_t"), testo: t("sito.legale.termini.s1", valori) },
    { titolo: t("sito.legale.termini.s2_t"), testo: t(k(2, v.giorni !== undefined && v.acconto !== undefined), valori) },
    { titolo: t("sito.legale.termini.s3_t"), testo: t(k(3, v.ore !== undefined && v.penale !== undefined), valori) },
    { titolo: t("sito.legale.termini.s4_t"), testo: t(k(4, v.min !== undefined && v.max !== undefined), valori) },
    { titolo: t("sito.legale.termini.s5_t"), testo: t("sito.legale.termini.s5", valori) },
    { titolo: t("sito.legale.termini.s6_t"), testo: t("sito.legale.termini.s6", valori) },
    { titolo: t("sito.legale.termini.s7_t"), testo: t("sito.legale.termini.s7", valori) },
  ];
  return <Sezioni voci={voci} />;
}

function SintesiPrivacy({ config }: { config: WConfig | null }) {
  const { t } = useLingua();
  const { valori } = useValoriLegali(config);
  // Le sezioni 1-6 sono quelle della demo (9 lingue); la prima, con i dati della società, è del sito (company.ts).
  const voci = [
    { titolo: t("sito.legale.privacy.titolare_t"), testo: t("sito.legale.privacy.titolare", valori) },
    ...["01", "02", "03", "04", "05", "06"].map((n) => ({ titolo: t(`privacy.${n}.00`), testo: t(`privacy.${n}.01.00`) })),
  ].filter((x) => x.titolo && x.testo);
  return <Sezioni voci={voci} />;
}

function TestoAccessibilita() {
  const { t } = useLingua();
  const valori = { email: company.email };
  return (
    <Sezioni
      voci={[0, 1, 2, 3].map((n) => ({
        titolo: t(`sito.legale.accessibilita.s${n}_t`),
        testo: t(`sito.legale.accessibilita.s${n}`, valori),
      }))}
    />
  );
}

/** Cookie e memorie del browser del sito nuovo: l'elenco segue il codice (tracking.tsx, anteprima.ts, prenotazione). */
const RIGHE_COOKIE: { nome: string; tipo: "tecnico" | "misurazione" | "marketing"; chiave: string }[] = [
  { nome: "werent.consent", tipo: "tecnico", chiave: "consenso" },
  { nome: "__Host-anteprima", tipo: "tecnico", chiave: "anteprima" },
  { nome: "__Host-werent_area", tipo: "tecnico", chiave: "area" },
  { nome: "werent-checkin:*", tipo: "tecnico", chiave: "checkin" },
  { nome: "werent.lingua · wr_avviso_lingua · werent.attribution · werent.utm · werent.conversions", tipo: "tecnico", chiave: "sessione" },
  { nome: "werent.lang", tipo: "tecnico", chiave: "lingua" },
  { nome: "Cloudflare Turnstile", tipo: "tecnico", chiave: "turnstile" },
  { nome: "_ga · _ga_*", tipo: "misurazione", chiave: "ga" },
  { nome: "_gcl_au · _gcl_aw", tipo: "marketing", chiave: "ads" },
];

function TestoCookie({ conIntro }: { conIntro: boolean }) {
  const { t } = useLingua();
  const { reopen } = useConsent();
  const valori = { societa: company.name, email: company.email };
  return (
    <div className="legale-testo">
      {conIntro ? <p>{t("sito.cookie.intro", valori)}</p> : null}
      <h2>{t("sito.cookie.tecnici_t")}</h2>
      <p>{t("sito.cookie.tecnici")}</p>
      <h2>{t("sito.cookie.consenso_t")}</h2>
      <p>{t("sito.cookie.consenso")}</p>
      <SezioneMisurazione livello="h2" />
      <h2>{t("sito.cookie.turnstile_t")}</h2>
      <p>{t("sito.cookie.turnstile")}</p>
      <h2>{t("sito.cookie.elenco_t")}</h2>
      <div className="tabella-scorre" tabIndex={0} role="region" aria-label={t("sito.cookie.elenco_t")}>
        <table className="legale-tabella">
          <thead>
            <tr>
              <th scope="col">{t("cookie_colonne.00")}</th>
              <th scope="col">{t("cookie_colonne.01")}</th>
              <th scope="col">{t("cookie_colonne.02")}</th>
              <th scope="col">{t("cookie_colonne.03")}</th>
            </tr>
          </thead>
          <tbody>
            {/* Il cookie dell'anteprima esiste solo là: nell'elenco pubblico non c'è (16/12/2026). */}
            {RIGHE_COOKIE.filter((r) => r.chiave !== "anteprima" || ambienteSito().anteprima).map((r) => (
              <tr key={r.chiave}>
                <th scope="row">
                  <code dir="ltr">{r.nome}</code>
                </th>
                <td>{t(`sito.cookie.tipo_${r.tipo}`)}</td>
                <td>{t(`sito.cookie.r_${r.chiave}`)}</td>
                <td>{t(`sito.cookie.d_${r.chiave}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>{t("sito.cookie.scelta_t")}</h2>
      <p>{t("sito.cookie.scelta")}</p>
      <p>
        <button type="button" className="btn btn--contorno" onClick={reopen}>
          {t("sito.cookie.preferenze")}
        </button>
      </p>
      <p>{t("sito.cookie.contatti", valori)}</p>
    </div>
  );
}

/** Privacy di prima (src/lib/privacy.ts, italiano): riserva se il gestionale non risponde. */
function PrivacyDiPrima() {
  return (
    <div className="legale-testo">
      {privacySections("it").map((s) => (
        <Fragment key={s.heading}>
          <h2>{s.heading}</h2>
          <p>{s.body}</p>
        </Fragment>
      ))}
    </div>
  );
}

/** Termini e condizioni generali di prima (archivio dei documenti del sito di prima): riserva se il gestionale non risponde. */
function DocumentoDiPrima({ slug }: { slug: "termini-e-condizioni" | "condizioni-generali" }) {
  const { t } = useLingua();
  // L'archivio di prima può non rispondere affatto (prova del 14/12/2026: indirizzo non raggiungibile, la libreria
  // riprova da sola): dopo 8 secondi si mostra «testo non disponibile» con il contatto, invece di «Caricamento» infinito.
  const q = useQuery({
    queryKey: ["legal-documents", "published"],
    // Libreria dell'archivio di prima caricata solo se serve (audit del 15/12/2026).
    queryFn: () =>
      Promise.race([
        import("@/lib/legal.tsx").then((m) => m.legalDocumentsQuery.queryFn()),
        new Promise<never>((_, no) => setTimeout(() => no(new Error("tempo_scaduto")), 8_000)),
      ]),
    retry: 0,
    staleTime: 5 * 60_000,
  });
  const doc = q.data?.find((d) => d.slug === slug);
  if (q.isPending) return <p className="nota-piccola">{t("sito.legale.caricamento")}</p>;
  if (!doc) return <NonDisponibile />;
  return (
    <>
      <p className="legale-versione">
        {t("sito.legale.versione", { versione: String(doc.version), data: dataLegale(doc.effective_date, "it-IT") })}
      </p>
      <TestoMarkdown md={doc.content_md} />
    </>
  );
}

function NonDisponibile() {
  const { t } = useLingua();
  return (
    <p className="legale-avviso" role="status">
      <Icona nome="info" />
      <span>{t("sito.legale.non_disponibile", { email: company.email })}</span>
    </p>
  );
}

/** Data in parole nella lingua della pagina (stessa funzione delle recensioni). */
export const dataLegale = dataLunga;

/* ------------------------------------------------------------------ pagina */

export function PaginaLegale({
  tipo,
  config,
  testo,
}: {
  tipo: TipoLegale;
  config: WConfig | null;
  /** Testo integrale italiano dal gestionale (solo nella pagina italiana); null = non ha risposto. */
  testo: WTestoLegale | null;
}) {
  const { t, lingua, info } = useLingua();
  const italiano = lingua === "it";
  let corpo: ReactNode;
  // I testi del sito che questa pagina mostra davvero: il riquadro «Bozza» dipende dalla loro approvazione.
  let testi: TestoDelSito[] = [];
  if (italiano && testo) {
    testi = tipo === "cookie" ? ["cookie"] : [];
    corpo = (
      <>
        <p className="legale-versione">{t("sito.legale.versione", { versione: testo.version, data: dataLegale(testo.effectiveFrom, info.locale) })}</p>
        <TestoMarkdown md={testo.body} />
      </>
    );
  } else if (tipo === "cookie") {
    testi = ["cookie"];
    corpo = <TestoCookie conIntro />;
  } else if (tipo === "accessibilita") {
    testi = ["accessibilita"];
    corpo = <TestoAccessibilita />;
  } else if (italiano && tipo === "privacy") {
    testi = ["privacy_riserva"];
    corpo = <PrivacyDiPrima />;
  } else if (italiano) {
    testi = ["termini_riserva"];
    corpo = <DocumentoDiPrima slug={tipo === "termini" ? "termini-e-condizioni" : "condizioni-generali"} />;
  } else if (tipo === "privacy") {
    testi = ["privacy_sintesi"];
    corpo = <SintesiPrivacy config={config} />;
  } else {
    testi = ["termini_sintesi"];
    corpo = <SintesiTermini config={config} />;
  }
  if (tipo === "privacy" || tipo === "cookie") testi = [...testi, "misurazione"];

  return (
    <main id="contenuto" tabIndex={-1}>
      <section className="testa-pagina testa-pagina--senza-foto" aria-labelledby="t-pagina">
        <div className="contenitore testa-pagina__dentro">
          <p className="legale-occhiello">{t("sito.legale.documenti")}</p>
          <h1 id="t-pagina" className="legale-titolo">
            {t(`sito.legale.${tipo}.titolo`)}
          </h1>
          <p className="testa-pagina__sotto">{t(`sito.legale.${tipo}.descrizione`)}</p>
        </div>
      </section>
      <div className="contenitore legale">
        <RiquadroBozza testi={testi} gestionale={italiano && testo ? testo.status : undefined} />
        {italiano ? null : <RiquadroDubbio tipo={tipo} />}
        {corpo}
        {/* Testo integrale dal gestionale per i cookie: l'elenco dei cookie del sito resta sotto, perché segue il codice. */}
        {italiano && testo && tipo === "cookie" ? <TestoCookie conIntro={false} /> : null}
        {/* Privacy: in tutte le lingue, sotto il testo (integrale o sintesi), come funzionano misurazione e annunci. */}
        {tipo === "privacy" ? <SezioneMisurazione /> : null}
        <DatiSocieta />
      </div>
    </main>
  );
}
