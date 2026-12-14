/**
 * Foglio: riquadro che sale dal basso sul telefono e compare al centro sugli schermi larghi (`.foglio` della demo).
 * Radix Dialog: fuoco intrappolato, Esc e clic fuori chiudono, il fuoco torna al pulsante che l'ha aperto.
 */
import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode, RefObject } from "react";

import { Icona } from "./icona";

export function Foglio({
  aperto,
  onChiudi,
  titolo,
  etichettaChiudi,
  children,
  azioni,
  ritorno,
}: {
  aperto: boolean;
  onChiudi: () => void;
  titolo: string;
  etichettaChiudi: string;
  children: ReactNode;
  azioni?: ReactNode;
  /** Elemento che riceve di nuovo il fuoco alla chiusura (chi ha aperto il foglio è fuori dal Dialog). */
  ritorno?: RefObject<HTMLElement | null>;
}) {
  return (
    <Dialog.Root open={aperto} onOpenChange={(o) => (o ? undefined : onChiudi())}>
      <Dialog.Portal>
        <Dialog.Overlay className="foglio">
          <Dialog.Content
            className="foglio__pannello"
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              if (ritorno?.current) {
                e.preventDefault();
                ritorno.current.focus();
              }
            }}
          >
            <div className="foglio__maniglia" aria-hidden="true" />
            <div className="foglio__testa">
              <Dialog.Title asChild>
                <h2>{titolo}</h2>
              </Dialog.Title>
              <Dialog.Close className="cassetto__chiudi" aria-label={etichettaChiudi}>
                <Icona nome="x" />
              </Dialog.Close>
            </div>
            <div className="foglio__corpo">{children}</div>
            {azioni ? <div className="foglio__azioni">{azioni}</div> : null}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
