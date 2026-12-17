import { useState } from "react";

import appCss from "../styles.css?url";
import cssSito from "../styles-sito.css?inline";

const ID = "stili-sito";
// Solo nel server: nel codice del browser la costante è falsa e il testo del foglio non ci entra.
const TESTO = import.meta.env.SSR ? cssSito : "";

/**
 * (17/12/2026, velocità) Stili della pagina. Le pagine nuove li hanno già scritti dentro (niente file da aspettare prima di
 * disegnare); quelle di prima usano il foglio completo. Chi passa da una pagina nuova a una di prima senza ricaricare prende
 * allora il foglio completo, che contiene anche l'altro e quindi va bene per tutte e due.
 */
export function Stili({ nuova }: { nuova: boolean }) {
  const [dentro] = useState(() => (typeof document === "undefined" ? nuova : document.getElementById(ID) !== null));
  return (
    <>
      {dentro ? <style id={ID} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: TESTO }} /> : null}
      {dentro && nuova ? null : <link rel="stylesheet" href={appCss} />}
    </>
  );
}
