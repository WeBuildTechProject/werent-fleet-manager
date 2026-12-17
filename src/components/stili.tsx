import { useState } from "react";

import appCss from "../styles.css?url";
import cssSito from "../styles-sito.css?inline";

const ID = "stili-sito";
/**
 * Il testo del foglio sta solo nel server: nel codice del browser la condizione è falsa e non ci entra. Il browser riprende quello già
 * scritto nella pagina. L'oggetto è uno solo, fuori dal componente: con un oggetto nuovo a ogni giro React riscriveva lo stile (vuoto) al
 * primo cambio di indirizzo, e il passo dopo «Scegli» restava senza grafica (revisione indipendente del 17/12/2026).
 */
const HTML = { __html: import.meta.env.SSR ? cssSito : (document.getElementById(ID)?.textContent ?? "") };

/**
 * (17/12/2026, velocità) Stili della pagina. Le pagine nuove li hanno già scritti dentro (niente file da aspettare prima di
 * disegnare); quelle di prima usano il foglio completo. Chi passa da una pagina nuova a una di prima senza ricaricare prende
 * allora il foglio completo, che contiene anche l'altro e quindi va bene per tutte e due.
 */
export function Stili({ nuova }: { nuova: boolean }) {
  const [dentro] = useState(() => (typeof document === "undefined" ? nuova : document.getElementById(ID) !== null));
  return (
    <>
      {dentro ? <style id={ID} suppressHydrationWarning dangerouslySetInnerHTML={HTML} /> : null}
      {dentro && nuova ? null : <link rel="stylesheet" href={appCss} />}
    </>
  );
}
