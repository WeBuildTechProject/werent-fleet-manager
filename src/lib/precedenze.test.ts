import { describe, expect, it } from "vitest";

import { flussoCodiceDopo } from "./precedenze";

async function passa(pezzi: Uint8Array[]): Promise<string> {
  const flusso = new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of pezzi) c.enqueue(p);
      c.close();
    },
  });
  return new Response(flusso.pipeThrough(flussoCodiceDopo())).text();
}

describe("annunci del codice a bassa precedenza", () => {
  const pagina =
    '<html><head><link rel="modulepreload" href="/a.js"/><title>Città 车</title></head><body>rel="modulepreload" è 车</body></html>';

  it("cambia solo la testa, comunque sia spezzato il flusso (anche a metà di una lettera)", async () => {
    const byte = new TextEncoder().encode(pagina);
    const atteso = pagina.replace('rel="modulepreload" href', 'rel="modulepreload" fetchpriority="low" href');
    for (const passo of [1, 3, 7, 50, byte.length]) {
      const pezzi = [];
      for (let i = 0; i < byte.length; i += passo) pezzi.push(byte.slice(i, i + passo));
      expect(await passa(pezzi)).toBe(atteso);
    }
  });
  it("una pagina senza </head> passa intera", async () => {
    expect(await passa([new TextEncoder().encode("<p>ciao</p>")])).toBe("<p>ciao</p>");
  });
});
