/**
 * Sedi dal gestionale (`GET /config`, pacchetto P4): indirizzo, telefono, email, orari, stagione. Il gestionale oggi
 * non dà il numero WhatsApp della sede né il punto d'incontro: il WhatsApp si prende dai dati del sito già pubblicati
 * (src/lib/company.ts, stessa fonte del sito di oggi) finché l'API non lo darà; il punto d'incontro non si mostra
 * (docs/differenze-demo-gestionale.md).
 */
import { useLingua } from "@/i18n/contesto";
import { branches as sediDelSito, company } from "@/lib/company";
import { nomeGiorno } from "@/lib/sito/formati";
import { giornoDellAnno, hrefTelefono, numeroWhatsapp } from "@/lib/sito/prenotazione";
import type { WBranch, WOrario } from "@/lib/werent-booking.functions";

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
  return s.phone || s.mobile || company.phone;
}

export function indirizzoSede(s: WBranch): string {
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
