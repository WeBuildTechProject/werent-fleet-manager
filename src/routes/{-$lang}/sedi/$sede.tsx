/**
 * Pagina di una sede (pacchetto P4): dati dal gestionale (`GET /config`): indirizzo, telefono, email, WhatsApp (se
 * c'è), orari di apertura, stagione, note fuori orario, navetta; ricerca con la sede già scelta. L'indirizzo usa il
 * codice dell'aeroporto: /sedi/cag, /sedi/olb, /sedi/lin. Sede che il gestionale non conosce: 404.
 */
import { createFileRoute, notFound } from "@tanstack/react-router";

import { AiutoBox, Sezione, TestaPagina } from "@/components/sito/blocchi";
import { precaricaFotoLarga } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { Recensioni } from "@/components/sito/recensioni";
import { Ricerca } from "@/components/sito/ricerca";
import { JsonLd } from "@/components/json-ld";
import { ContattiSede, Orari, Stagione, fotoSede, indirizzoSede, slugDellaSede, telefonoSede } from "@/components/sito/sedi";
import { LinguaProvider, useLingua } from "@/i18n/contesto";
import { CHIAVI_SEDI } from "@/i18n/gruppi";
import { creaTraduttore } from "@/i18n/risolvi";
import { headPagina } from "@/i18n/seo-lingue";
import { datiPagina } from "@/lib/sito/pagina";
import { aggregateRating, caricaRecensioni, type WRecensioni } from "@/lib/sito/recensioni";
import type { WBranch, WConfig } from "@/lib/werent-booking.functions";

export const Route = createFileRoute("/{-$lang}/sedi/$sede")({
  loader: async ({ params }) => {
    const dati = await datiPagina(params.lang, CHIAVI_SEDI);
    // Senza gestionale non si sa se la sede esiste: la pagina si apre con i recapiti generali.
    const sede = dati.config?.branches.find((s) => slugDellaSede(s) === params.sede.toLowerCase()) ?? null;
    if (dati.config && !sede) throw notFound();
    const recensioni = sede ? await caricaRecensioni(sede.id) : null;
    return { ...dati, sede, recensioni };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { t } = creaTraduttore(loaderData.lingua, loaderData.testi);
    const nome = loaderData.sede?.name ?? params.sede.toUpperCase();
    return headPagina({
      percorsoBase: `/sedi/${params.sede.toLowerCase()}`,
      lingua: loaderData.lingua,
      titolo: t("sito.sedi.titolo_sede", { sede: nome }),
      descrizione: t("sito.sedi.descrizione_sede", { sede: nome }),
      altriLink: precaricaFotoLarga(fotoSede(params.sede.toUpperCase())),
    });
  },
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config, sede, recensioni } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <Contenuto config={config} sede={sede} recensioni={recensioni} />
    </LinguaProvider>
  );
}

function Contenuto({ config, sede, recensioni }: { config: WConfig | null; sede: WBranch | null; recensioni: WRecensioni | null }) {
  const { t } = useLingua();
  const { sede: slug } = Route.useParams();
  const codice = sede?.code ?? slug.toUpperCase();
  if (!sede)
    return (
      <main id="contenuto" tabIndex={-1}>
        <TestaPagina foto={fotoSede(codice)} titolo={t("sito.sedi.titolo")} />
        <Sezione id="t-sede" titolo={t("sito.sedi.elenco_t")}>
          <p className="avviso-riga">{t("sito.sedi.non_disponibili")}</p>
        </Sezione>
        <AiutoBox />
      </main>
    );
  // Dati strutturati del voto solo con il riepilogo vero della sede (gestionale); senza, nessun AggregateRating.
  const voto = aggregateRating(recensioni, sede.id);
  const mappa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${sede.name} ${indirizzoSede(sede)}`)}`;
  return (
    <main id="contenuto" tabIndex={-1}>
      <TestaPagina
        foto={fotoSede(sede.code)}
        titolo={sede.name}
        sotto={indirizzoSede(sede)}
        sopra={<span className="bollo">{sede.code}</span>}
      >
        <ContattiSede sede={sede} />
      </TestaPagina>
      <section className="sezione sezione--grigia" aria-label={t("sito.ricerca.etichetta")}>
        <div className="contenitore">
          <Ricerca config={config} iniziale={{ da: sede.code }} schede={false} />
        </div>
      </section>
      <Sezione id="t-info" titolo={t("sito.sedi.info_t")}>
        <div className="griglia-2" style={{ display: "grid", gap: 20 }}>
          <div className="carta">
            <h3>{t("sito.sedi.recapiti")}</h3>
            <ul className="elenco-spunte">
              <li>
                <Icona nome="pin" />
                <span>
                  {indirizzoSede(sede)} ·{" "}
                  <a href={mappa} target="_blank" rel="noreferrer">
                    {t("sito.sedi.apri_mappa")}
                  </a>
                </span>
              </li>
              <li>
                <Icona nome="tel" />
                <bdi dir="ltr">{telefonoSede(sede)}</bdi>
              </li>
              {sede.email ? (
                <li>
                  <Icona nome="posta" />
                  <a href={`mailto:${sede.email}`}>{sede.email}</a>
                </li>
              ) : null}
              {sede.shuttleAvailable ? (
                <li>
                  <Icona nome="auto" />
                  <span>{t("sito.sedi.navetta")}</span>
                </li>
              ) : null}
            </ul>
            {/* (1.0.257) Punto d'incontro e navetta: testi della sede nel gestionale, si vedono solo se scritti. */}
            {sede.meetingPoint ? (
              <div style={{ marginTop: 12 }}>
                <h4 className="sede-sotto">{t("sito.sedi.punto_incontro")}</h4>
                <p>{sede.meetingPoint}</p>
              </div>
            ) : null}
            {sede.shuttleInfo ? (
              <div style={{ marginTop: 12 }}>
                <h4 className="sede-sotto">{t("sito.sedi.navetta_info")}</h4>
                <p>{sede.shuttleInfo}</p>
              </div>
            ) : null}
            {sede.description ? <p style={{ marginTop: 12 }}>{sede.description}</p> : null}
            {sede.afterHoursNotes ? <p style={{ marginTop: 12 }}>{sede.afterHoursNotes}</p> : null}
            <div style={{ marginTop: 12 }}>
              <Stagione sede={sede} />
            </div>
          </div>
          {sede.openingHours?.length ? (
            <div className="carta">
              <h3>{t("sito.sedi.orari")}</h3>
              <Orari orari={sede.openingHours} />
            </div>
          ) : null}
        </div>
      </Sezione>
      <Recensioni dati={recensioni} branchId={sede.id} />
      {voto ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "AutoRental",
            name: `WeRent ${sede.name}`,
            address: { "@type": "PostalAddress", streetAddress: sede.address, addressLocality: sede.city, postalCode: sede.postalCode ?? undefined, addressCountry: "IT" },
            ...(sede.phone ? { telephone: sede.phone } : {}),
            aggregateRating: voto,
          }}
        />
      ) : null}
      <AiutoBox />
    </main>
  );
}
