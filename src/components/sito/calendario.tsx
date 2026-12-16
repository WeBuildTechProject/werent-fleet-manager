/**
 * Calendario delle date del noleggio, come nella demo: due mesi affiancati (uno su telefono), si sceglie il ritiro e poi
 * la riconsegna. È un aiuto in più: i campi data del browser restano e funzionano anche senza JavaScript. Scritto qui
 * senza librerie: nomi dei mesi, dei giorni e primo giorno della settimana vengono da `Intl`, nella lingua della pagina.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { useLingua } from "@/i18n/contesto";
import { aggiungiGiorni } from "@/lib/sito/prenotazione";
import { giorniDelMese, meseDi, spostaMese } from "@/lib/sito/mese";

import { Icona } from "./icona";

export function Calendario({
  dal,
  al,
  min,
  parte,
  onDate,
  onChiudi,
}: {
  dal: string;
  al: string;
  min: string;
  /** Da quale data si comincia: il campo toccato. */
  parte: "dal" | "al";
  onDate: (dal: string, al: string) => void;
  onChiudi: () => void;
}) {
  const { t, info } = useLingua();
  const finestra = useRef<HTMLDialogElement>(null);
  const [scelta, setScelta] = useState({ dal, al });
  const [turno, setTurno] = useState(parte);
  const [mese, setMese] = useState(meseDi(parte === "dal" ? dal : al));
  const [fuoco, setFuoco] = useState(parte === "dal" ? dal : al);
  const daTastiera = useRef(true);

  useEffect(() => {
    const d = finestra.current;
    if (d && !d.open) d.showModal();
  }, []);
  // Il giorno con il fuoco segue le frecce, anche quando cambia il mese mostrato.
  useEffect(() => {
    if (!daTastiera.current) return;
    const g = finestra.current?.querySelector<HTMLButtonElement>(`[data-giorno="${fuoco}"]`);
    // Su telefono il secondo mese è nascosto: si gira pagina, e al giro dopo il giorno si vede.
    if (g && !g.offsetParent && mese !== meseDi(fuoco)) return setMese(meseDi(fuoco));
    daTastiera.current = false;
    g?.focus();
  }, [fuoco, mese]);

  // (controllo di qualità del 16/12/2026, n. 11) Riconsegna anche lo stesso giorno del ritiro: il gestionale la accetta;
  // l'ora la controlla la ricerca all'invio.
  const limite = turno === "al" ? scelta.dal : min;
  const scegli = (g: string) => {
    if (turno === "dal") {
      // Il fuoco passa al giorno dopo, la scelta più comune; il giorno del ritiro resta sceglibile per la riconsegna.
      daTastiera.current = true;
      setFuoco(aggiungiGiorni(g, 1));
      if (meseDi(aggiungiGiorni(g, 1)) > spostaMese(mese, 1)) setMese(spostaMese(mese, 1));
      setScelta({ dal: g, al: scelta.al >= g ? scelta.al : aggiungiGiorni(g, 3) });
      setTurno("al");
    } else {
      onDate(scelta.dal, g);
      onChiudi();
    }
  };
  const tasti = (e: KeyboardEvent) => {
    const rtl = document.documentElement.dir === "rtl" ? -1 : 1;
    const passi: Record<string, number> = {
      ArrowRight: rtl,
      ArrowLeft: -rtl,
      ArrowDown: 7,
      ArrowUp: -7,
    };
    const n = passi[e.key];
    if (!n) return;
    e.preventDefault();
    const g = aggiungiGiorni(fuoco, n);
    if (g < limite) return;
    daTastiera.current = true;
    setFuoco(g);
    if (meseDi(g) < mese || meseDi(g) > spostaMese(mese, 1)) setMese(meseDi(g));
  };
  const cambiaMese = (n: number) => {
    const m = spostaMese(mese, n);
    setMese(m);
    // Un giorno raggiungibile con Tab c'è sempre, anche dopo aver girato pagina.
    setFuoco(`${m}-01` < limite ? limite : `${m}-01`);
  };
  const nomeGiorno = new Intl.DateTimeFormat(info.locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
    timeZone: "UTC",
  });

  return (
    <dialog
      ref={finestra}
      className="calendario"
      aria-label={t("apriCal.date_del_noleggio")}
      onClose={onChiudi}
    >
      <div className="calendario__testa">
        <h2>{t("apriCal.scegli_le_date")}</h2>
        <button
          type="button"
          className="calendario__tondo"
          onClick={onChiudi}
          aria-label={t("apriCal.chiudi")}
        >
          <Icona nome="x" />
        </button>
      </div>
      <div className="calendario__scelte">
        {(["dal", "al"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={turno === k}
            onClick={() => {
              setTurno(k);
              // La data già scelta è sempre un giorno attivo: da lì si riparte.
              setFuoco(scelta[k]);
              setMese(meseDi(scelta[k]));
            }}
          >
            <small>{k === "dal" ? t("ritiro") : t("riconsegna")}</small>
            <strong>
              {new Intl.DateTimeFormat(info.locale, {
                day: "numeric",
                month: "short",
                weekday: "short",
                timeZone: "UTC",
              }).format(new Date(`${scelta[k]}T00:00:00Z`))}
            </strong>
          </button>
        ))}
      </div>
      <div className="calendario__mesi" onKeyDown={tasti}>
        <button
          type="button"
          className="calendario__tondo calendario__prima"
          onClick={() => cambiaMese(-1)}
          disabled={mese <= meseDi(min)}
          aria-label={t("disegnaCal.mese_precedente")}
        >
          <Icona nome="sx" />
        </button>
        <button
          type="button"
          className="calendario__tondo calendario__dopo"
          onClick={() => cambiaMese(1)}
          aria-label={t("disegnaCal.mese_successivo")}
        >
          <Icona nome="dx" />
        </button>
        {[mese, spostaMese(mese, 1)].map((m) => {
          const { nome, intestazioni, vuoti, giorni } = giorniDelMese(m, info.locale);
          return (
            <section key={m} className="calendario__mese" aria-label={nome}>
              <h3>{nome}</h3>
              <div className="calendario__griglia">
                {intestazioni.map((g, i) => (
                  <span key={i} className="calendario__sett" aria-hidden="true">
                    {g}
                  </span>
                ))}
                {Array.from({ length: vuoti }, (_, i) => (
                  <span key={`v${i}`} />
                ))}
                {giorni.map((g) => {
                  const estremo = g === scelta.dal || g === scelta.al;
                  return (
                    <button
                      key={g}
                      type="button"
                      data-giorno={g}
                      className={`calendario__g${estremo ? " estremo" : g > scelta.dal && g < scelta.al ? " dentro" : ""}`}
                      aria-pressed={estremo}
                      aria-label={nomeGiorno.format(new Date(`${g}T00:00:00Z`))}
                      tabIndex={g === fuoco ? 0 : -1}
                      disabled={g < limite}
                      onClick={() => scegli(g)}
                    >
                      {Number(g.slice(8)).toLocaleString(info.locale)}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </dialog>
  );
}
