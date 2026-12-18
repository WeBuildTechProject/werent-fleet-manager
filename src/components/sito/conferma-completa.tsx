/**
 * Conferma completa in una pagina (18/12/2026, come il modello approvato: `paginaConferma`). Dopo il pagamento il
 * cliente vede subito, senza un altro clic: il suo noleggio con le righe e il totale, cosa succede adesso (email,
 * check-in online, ritiro), calendario, dove ci incontriamo, cosa portare e i contatti della sede.
 * Tutto dal gestionale (`GET /bookings/:code` con il codice di gestione del blocco): qui non si calcola niente.
 * Se la lettura non riesce la pagina di esito resta quella di sempre, con il link a «La mia prenotazione».
 */
import { useEffect, useState } from "react";

import { FotoAuto } from "@/components/sito/foto";
import { Icona } from "@/components/sito/icona";
import { RighePrezzo, useIstante } from "@/components/sito/percorso";
import { useLingua } from "@/i18n/contesto";
import { company } from "@/lib/company";
import { scaricaCalendario } from "@/lib/sito/calendario";
import { euro } from "@/lib/sito/formati";
import { fotoCategoriaNota, hrefTelefono, nomeModelli } from "@/lib/sito/prenotazione";
import type { WBookingView } from "@/lib/werent-booking.functions";

/** Bottone «Copia» del numero di prenotazione: se il browser non lo permette, non fa niente (il numero resta leggibile). */
export function CopiaCodice({ codice }: { codice: string }) {
  const { t } = useLingua();
  const [fatto, setFatto] = useState(false);
  const [possibile, setPossibile] = useState(false);
  // Senza la funzione del browser (http, browser vecchi, alcune app) il bottone non servirebbe: non si mostra.
  useEffect(
    () => setPossibile(typeof navigator !== "undefined" && Boolean(navigator.clipboard?.writeText)),
    [],
  );
  if (!possibile) return null;
  return (
    <>
      <button
        type="button"
        className="btn btn--contorno-chiaro btn--piccolo"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(codice)
            .then(() => {
              setFatto(true);
              window.setTimeout(() => setFatto(false), 2500);
            })
            .catch(() => undefined);
        }}
      >
        <Icona nome={fatto ? "check" : "doc"} />
        <span>{t(fatto ? "sito.esito.copiato" : "paginaConferma.copia")}</span>
      </button>
      <span role="status" className="sr">
        {fatto ? t("sito.esito.copiato") : ""}
      </span>
    </>
  );
}

export function ConfermaCompleta({
  b,
  gettone,
  prova,
}: {
  b: WBookingView;
  gettone: string;
  prova: boolean;
}) {
  const { t, info, percorso } = useLingua();
  const quando = useIstante();
  const foto = fotoCategoriaNota(b.category.code);
  const telSede = b.pickup.branch.phone;
  const mappa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.pickup.branch.name} ${b.pickup.branch.address}`)}`;
  return (
    <>
      <article className="riepilogo" aria-labelledby="t-noleggio">
        <div className="riepilogo__auto">
          <div>
            <span id="t-noleggio">{t("paginaConferma.il_tuo_noleggio")}</span>
            <strong>
              {nomeModelli(b.category.exampleModels, t("o_simile")) ?? b.category.name}
            </strong>
            <span>{b.category.name}</span>
          </div>
          {foto ? <FotoAuto nome={foto} alt="" pigra={false} /> : null}
        </div>
        <div className="riepilogo__corpo">
          <div className="viaggio">
            <div>
              <strong>{t("ritiro")}</strong>
              <span>
                {quando(b.pickup.at)} · {b.pickup.branch.name}, {b.pickup.branch.address}
              </span>
            </div>
            <div>
              <strong>{t("riconsegna")}</strong>
              <span>
                {quando(b.return.at)} · {b.return.branch.name}, {b.return.branch.address}
              </span>
            </div>
          </div>
          <RighePrezzo lines={b.lines} protezione={b.protection} franchigia={null} />
          <div className="totale">
            <span>{t("riepilogoHTML.totale")}</span>
            <strong>{euro(b.totalCents, info.locale)}</strong>
          </div>
          <dl className="righe">
            <div>
              <dt>{t("sito.esito.pagato")}</dt>
              <dd>{euro(b.paidCents, info.locale)}</dd>
            </div>
            {b.payAtPickupCents > 0 ? (
              <div>
                <dt>{t("sito.prenota.al_ritiro")}</dt>
                <dd>{euro(b.payAtPickupCents, info.locale)}</dd>
              </div>
            ) : null}
            {b.depositCents != null ? (
              <div>
                <dt>{t("sito.prenota.cauzione")}</dt>
                <dd>{euro(b.depositCents, info.locale)}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </article>

      <section className="blocco" aria-labelledby="t-adesso">
        <h2 id="t-adesso" style={{ margin: 0, fontSize: 21 }}>
          {t("paginaConferma.cosa_succede_adesso")}
        </h2>
        <ol className="passi-numerati">
          <li>
            <h3>{t("paginaConferma.controlla_l_email")}</h3>
            <p>
              {b.customer.email ? (
                <>
                  {t("paginaConferma.abbiamo_mandato_i_dettagli_a")}{" "}
                  <strong>
                    <bdi dir="ltr">{b.customer.email}</bdi>
                  </strong>
                </>
              ) : (
                t("paginaConferma.trovi_il_numero_di_prenotazione")
              )}
            </p>
          </li>
          <li>
            <h3>{t("paginaConferma.fai_il_check_in_online")}</h3>
            <p>{t("paginaConferma.dati_del_conducente_e_foto")}</p>
            {prova ? null : (
              <a
                className="btn btn--primario btn--piccolo"
                style={{ marginTop: 12 }}
                href={`${percorso(`/checkin/${encodeURIComponent(b.code)}`)}?t=${encodeURIComponent(gettone)}`}
              >
                {t("paginaConferma.check_in_online")}
              </a>
            )}
          </li>
          <li>
            <h3>{t("ritiro")}</h3>
            <p>
              {b.pickup.branch.name}, {quando(b.pickup.at)}
            </p>
          </li>
        </ol>
        <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
          <button
            type="button"
            className="btn btn--contorno"
            onClick={() =>
              scaricaCalendario({
                codice: b.code,
                titolo: `WeRent · ${t("ritiro")} ${b.code}`,
                luogo: `${b.pickup.branch.name}, ${b.pickup.branch.address}`,
                dal: b.pickup.at,
                al: b.return.at,
              })
            }
          >
            <Icona nome="cal" />
            {t("paginaConferma.aggiungi_al_calendario")}
          </button>
          <a className="btn btn--contorno" href={mappa} target="_blank" rel="noreferrer">
            <Icona nome="pin" />
            {t("paginaConferma.dove_ci_incontriamo")}
          </a>
        </div>
      </section>

      <section className="blocco" aria-labelledby="t-portare">
        <h2 id="t-portare" style={{ margin: 0, fontSize: 21 }}>
          {t("paginaConferma.cosa_portare")}
        </h2>
        <ul className="elenco-spunte">
          <li>
            <Icona nome="patente" />
            <span>{t("paginaConferma.patente_valida")}</span>
          </li>
          <li>
            <Icona nome="doc" />
            <span>{t("paginaConferma.carta_d_identita_o_passaporto")}</span>
          </li>
          <li>
            <Icona nome="carta" />
            <span>{t("sito.gestisci.carta")}</span>
          </li>
        </ul>
        <div className="testa-pagina__azioni" style={{ marginTop: 0 }}>
          <a
            className="btn btn--contorno"
            href={`${company.whatsapp}?text=${encodeURIComponent(t("sito.gestisci.wa", { codice: b.code }))}`}
            target="_blank"
            rel="noreferrer"
          >
            <Icona nome="wa" />
            WhatsApp
          </a>
          <a
            className="btn btn--contorno"
            href={telSede ? hrefTelefono(telSede) : company.phoneHref}
          >
            <Icona nome="tel" />
            {t("paginaContatti.chiama")}
          </a>
        </div>
      </section>
    </>
  );
}
