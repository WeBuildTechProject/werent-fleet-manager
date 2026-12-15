/**
 * (audit del 15/12/2026) Ordine di scaricamento della pagina: prima stile, carattere e foto in alto, poi il codice.
 * Il router annuncia una quindicina di file di codice con `modulepreload`, che il browser scarica con la precedenza più
 * alta, prima della foto grande: su un telefono lento la pagina si vedeva più tardi. Le pagine si leggono e si usano
 * anche prima del codice (l'HTML arriva completo dal server), quindi qui quegli annunci diventano a bassa precedenza.
 * Il router non ha un'opzione per dirlo: si completa l'HTML mentre passa, solo fino a `</head>`.
 */
const ANNUNCIO = 'rel="modulepreload"';
const ANNUNCIO_BASSO = 'rel="modulepreload" fetchpriority="low"';

export function codiceDopo(html: string): string {
  return html.replaceAll(ANNUNCIO, ANNUNCIO_BASSO);
}

/** Flusso dell'HTML: fino a `</head>` si tiene da parte e si completa, poi passa com'è. */
export function flussoCodiceDopo(): TransformStream<Uint8Array, Uint8Array> {
  const leggi = new TextDecoder();
  const scrivi = new TextEncoder();
  let testa: string | null = "";
  return new TransformStream({
    transform(pezzo, uscita) {
      const testo = leggi.decode(pezzo, { stream: true });
      if (testa === null) return uscita.enqueue(scrivi.encode(testo));
      testa += testo;
      const fine = testa.indexOf("</head>");
      if (fine < 0) return;
      uscita.enqueue(scrivi.encode(codiceDopo(testa.slice(0, fine)) + testa.slice(fine)));
      testa = null;
    },
    flush(uscita) {
      const resto = (testa === null ? "" : codiceDopo(testa)) + leggi.decode();
      if (resto) uscita.enqueue(scrivi.encode(resto));
    },
  });
}
