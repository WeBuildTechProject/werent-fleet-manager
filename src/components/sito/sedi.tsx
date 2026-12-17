/**
 * Sedi dal gestionale (`GET /config`, pacchetto P4): indirizzo, telefono, WhatsApp, email, orari, stagione. Dove il
 * gestionale non manda il telefono o il `whatsapp` della sede valgono i recapiti confermati dal responsabile il 15/12/2026
 * (src/lib/company.ts).
 */
import { useMatches } from "@tanstack/react-router";

import { useLingua } from "@/i18n/contesto";
import { branches as sediDelSito, company } from "@/lib/company";
import { nomeGiorno } from "@/lib/sito/formati";
import { giornoDellAnno, hrefTelefono, numeroWhatsapp } from "@/lib/sito/prenotazione";
import type { WBranch, WConfig, WOrario } from "@/lib/werent-booking.functions";

import { Icona } from "./icona";

/** Indirizzo della pagina della sede: il codice IATA dell'aeroporto (CAG, OLB, LIN) in minuscolo. */
export function slugDellaSede(s: Pick<WBranch, "code">): string {
  return s.code.toLowerCase();
}

/** Foto della sede (create con IA, senza marchi: scripts/immagini.mjs). */
export function fotoSede(code: string): string {
  return code === "OLB" ? "sardegna-costa" : code === "LIN" ? "milano-business" : "cs-aeroporto";
}

export function whatsappSede(s: WBranch): string | null {
  const daApi = s.whatsapp ? numeroWhatsapp(s.whatsapp) : null;
  if (daApi) return daApi;
  return sediDelSito.find((b) => b.code === s.code)?.whatsappNumber ?? null;
}

export function telefonoSede(s: WBranch): string {
  return s.phone || s.mobile || sediDelSito.find((b) => b.code === s.code)?.phone || company.phone;
}

/**
 * Telefono e WhatsApp di tutte le sedi, raggruppati («Cagliari e Olbia», «Milano Linate»): dal gestionale dove ci sono,
 * altrimenti da src/lib/company.ts. Per il riquadro «Serve aiuto?», il piè di pagina e i Contatti.
 */
export function gruppiRecapiti(sedi: readonly WBranch[] | null | undefined): { codici: string[]; nomi: string[]; telefono: string; whatsapp: string | null }[] {
  const out: { codici: string[]; nomi: string[]; telefono: string; whatsapp: string | null }[] = [];
  for (const b of sediDelSito) {
    const s = sedi?.find((x) => x.code === b.code);
    const telefono = s ? telefonoSede(s) : b.phone;
    const whatsapp = s ? whatsappSede(s) : b.whatsappNumber;
    const g = out.find((x) => hrefTelefono(x.telefono) === hrefTelefono(telefono) && x.whatsapp === whatsapp);
    if (g) {
      g.codici.push(b.code);
      g.nomi.push(b.breve);
    } else out.push({ codici: [b.code], nomi: [b.breve], telefono, whatsapp });
  }
  return out;
}

/** Sedi del catalogo già caricato dalla pagina aperta, se c'è: nessuna chiamata in più per piè e riquadro d'aiuto. */
export function useSediPagina(): WBranch[] | null {
  return useMatches({
    select: (m) => {
      for (const x of m) {
        const c = (x.loaderData as { config?: WConfig | null } | undefined)?.config;
        if (c?.branches?.length) return c.branches;
      }
      return null;
    },
  });
}

export function RecapitiSedi() {
  const { info } = useLingua();
  const sedi = useSediPagina();
  const elenco = new Intl.ListFormat(info.locale, { type: "conjunction" });
  return (
    <ul className="recapiti-sedi">
      {gruppiRecapiti(sedi).map((g) => (
        <li key={g.codici.join("-")}>
          <span>{elenco.format(g.nomi)}</span>{" "}
          <a href={hrefTelefono(g.telefono)}>
            <bdi dir="ltr">{g.telefono}</bdi>
          </a>
          {g.whatsapp ? (
            <>
              {" · "}
              <a href={`https://wa.me/${g.whatsapp}`} target="_blank" rel="noreferrer">
                WhatsApp<span className="sr"> {elenco.format(g.nomi)}</span>
              </a>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Indirizzo con la città una volta sola. (prova da cliente del 16/12/2026, n. 6) Nel gestionale l'indirizzo di alcune sedi ha già
 * CAP e città («Via Ruanda 11, 07026 Olbia (SS)») e la pagina scriveva «…, Olbia (SS), Olbia». La città conta solo se sta al suo
 * posto, dopo una virgola o il CAP: «Via Olbia 3» è una via.
 */
export function indirizzoSede(s: Pick<WBranch, "address" | "city" | "postalCode" | "province">): string {
  const nome = s.city?.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  if (nome && new RegExp(`(?:,|\\b\\d{5})\\s*(?:\\d{5}\\s+)?${nome}\\s*(?:\\([a-z]{2}\\)\\s*)?(?:,|$)`, "i").test(s.address)) return s.address;
  const citta = [s.postalCode, s.city, s.province ? `(${s.province})` : null].filter(Boolean).join(" ");
  return [s.address, citta].filter(Boolean).join(", ");
}

/** Testo «Aperta dal 1 maggio al 30 settembre» se la sede ha una stagione. */
export function Stagione({ sede }: { sede: WBranch }) {
  const { t, info } = useLingua();
  if (!sede.seasonStart || !sede.seasonEnd) return null;
  return (
    <p className="stagione">
      <Icona nome="cal" />
      {t("sito.sedi.stagione", {
        dal: giornoDellAnno(sede.seasonStart, info.locale),
        al: giornoDellAnno(sede.seasonEnd, info.locale),
      })}
    </p>
  );
}

/** Orari settimanali raggruppati per giorno; «Chiuso» nei giorni senza fasce. */
export function Orari({ orari }: { orari: WOrario[] | undefined }) {
  const { t, info } = useLingua();
  if (!orari || orari.length === 0) return null;
  const giorni = [1, 2, 3, 4, 5, 6, 7];
  return (
    <dl className="orari">
      {giorni.map((g) => {
        const fasce = orari.filter((o) => o.weekday === g);
        return (
          <div key={g} style={{ display: "contents" }}>
            <dt>{nomeGiorno(g, info.locale)}</dt>
            <dd>
              {fasce.length
                ? fasce.map((f) => `${f.opensAt.slice(0, 5)}–${f.closesAt.slice(0, 5)}`).join(", ")
                : t("sito.sedi.chiuso")}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function ContattiSede({ sede, conPagina }: { sede: WBranch; conPagina?: boolean }) {
  const { t, percorso } = useLingua();
  const tel = telefonoSede(sede);
  const wa = whatsappSede(sede);
  return (
    <div className="sede-carta__azioni">
      <a className="btn btn--primario btn--piccolo" href={hrefTelefono(tel)}>
        <Icona nome="tel" />
        {t("paginaContatti.chiama")}
      </a>
      {wa ? (
        <a className="btn btn--contorno btn--piccolo" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
          <Icona nome="wa" />
          WhatsApp
        </a>
      ) : null}
      {conPagina ? (
        <a className="btn btn--contorno btn--piccolo" href={percorso(`/sedi/${slugDellaSede(sede)}`)}>
          {t("sito.sedi.vedi_sede")}
          <Icona nome="freccia" />
        </a>
      ) : null}
    </div>
  );
}

export function SedeCarta({ sede, titolo = "h2" }: { sede: WBranch; titolo?: "h2" | "h3" }) {
  const { t } = useLingua();
  const Titolo = titolo;
  return (
    <article className="sede-carta">
      <Titolo>
        <span className="codice-sede">{sede.code}</span>
        {sede.name}
      </Titolo>
      <address>{indirizzoSede(sede)}</address>
      <p style={{ margin: 0 }}>
        <bdi dir="ltr">{telefonoSede(sede)}</bdi>
        {sede.email ? (
          <>
            {" · "}
            <a href={`mailto:${sede.email}`}>{sede.email}</a>
          </>
        ) : null}
      </p>
      <Stagione sede={sede} />
      {sede.meetingPoint ? (
        <p className="sede-carta__incontro">
          <Icona nome="pin" />
          <span>
            <b>{t("sito.sedi.punto_incontro")}</b>
            {sede.meetingPoint}
          </span>
        </p>
      ) : null}
      <ContattiSede sede={sede} conPagina />
    </article>
  );
}

/** Se il gestionale non risponde: i recapiti generali del sito, così la pagina non resta vuota. */
export function SediNonDisponibili() {
  const { t } = useLingua();
  return (
    <div className="avviso-riga" role="status">
      <Icona nome="info" />
      <p>
        {t("sito.sedi.non_disponibili")}{" "}
        <a href={company.phoneHref}>
          <bdi dir="ltr">{company.phone}</bdi>
        </a>{" "}
        · <a href={`mailto:${company.email}`}>{company.email}</a>
      </p>
    </div>
  );
}
