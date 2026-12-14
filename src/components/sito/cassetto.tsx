/**
 * Cassetto: menu laterale (`disegnaCassetto` della demo), da destra (da sinistra in arabo), a tutto schermo sul
 * telefono. Radix Dialog: fuoco intrappolato dentro, Esc e clic sul velo chiudono, il fuoco torna al pulsante Menu.
 */
import * as Dialog from "@radix-ui/react-dialog";
import type { RefObject } from "react";

import { useLingua } from "@/i18n/contesto";

import { Icona } from "./icona";
import { GRUPPI_CASSETTO, LEGALI, hrefVoce, testoVoce } from "./menu";
import { SceltaLingua } from "./scelta-lingua";

export function Cassetto({
  aperto,
  onChiudi,
  onInArrivo,
  ritorno,
}: {
  aperto: boolean;
  onChiudi: () => void;
  onInArrivo: () => void;
  /** Pulsante che riceve di nuovo il fuoco alla chiusura (il pulsante Menu è fuori dal Dialog di Radix). */
  ritorno?: RefObject<HTMLElement | null>;
}) {
  const { t, percorso } = useLingua();
  return (
    <Dialog.Root open={aperto} onOpenChange={(o) => (o ? undefined : onChiudi())}>
      <Dialog.Portal>
        <Dialog.Overlay className="velo" />
        <Dialog.Content
          className="cassetto"
          id="cassetto"
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            if (ritorno?.current) {
              e.preventDefault();
              ritorno.current.focus();
            }
          }}
        >
          <div className="cassetto__testa">
            <img src="/img/werent-logo-chiaro.svg" alt="WeRent" width="110" height="28" />
            <Dialog.Title className="sr">{t("menu")}</Dialog.Title>
            <Dialog.Close
              className="cassetto__chiudi"
              aria-label={t("disegnaCassetto.chiudi_il_menu")}
            >
              <Icona nome="x" />
            </Dialog.Close>
          </div>
          <nav className="cassetto__nav cas2" aria-label={t("menu")}>
            {GRUPPI_CASSETTO.map((g, i) => (
              <div className="cas2-gr" style={{ ["--i" as string]: i }} key={g.titolo}>
                <h3>{t(g.titolo)}</h3>
                <ul>
                  {g.voci.map((v) => {
                    const dentro = (
                      <>
                        <Icona nome={v.icona} />
                        <span>{testoVoce(v.chiave, t)}</span>
                        <Icona nome="dx" className="cas2-freccia" />
                      </>
                    );
                    return (
                      <li key={v.chiave}>
                        {v.inArrivo ? (
                          <button type="button" className="cas2-v" onClick={onInArrivo}>
                            {dentro}
                          </button>
                        ) : (
                          <a className="cas2-v" href={hrefVoce(v.href, percorso)}>
                            {dentro}
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <div className="cassetto__piede">
            <SceltaLingua dove="cassetto" />
            <nav className="cassetto__legali" aria-label={t("disegnaCassetto.note_legali")}>
              {LEGALI.map((l) => (
                <a key={l.chiave} href={hrefVoce(l.href, percorso)}>
                  {l.chiave === "m_termini" ? t("disegnaCassetto.termini") : t(l.chiave)}
                </a>
              ))}
            </nav>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
