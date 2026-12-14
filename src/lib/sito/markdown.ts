/**
 * Markdown semplice dei testi legali del gestionale (`GET /testi-legali/:tipo`, P7): titoli `#`…`####`, paragrafi,
 * elenchi puntati e numerati, **grassetto**, *corsivo* e collegamenti `[testo](indirizzo)`. Niente HTML: il testo
 * arriva dal gestionale ma diventa solo elementi React, mai `innerHTML`. Collegamenti solo https, mailto, tel o
 * indirizzi del sito (`/…`): gli altri restano testo.
 * I titoli con il codice di una clausola («### A.10 …», «## A. …») hanno l'ancora delle pagine di prima (`#a10`, `#a`),
 * così i collegamenti già usati (es. /condizioni-generali#a10 dal vecchio percorso) continuano a funzionare.
 */

export type Pezzo =
  | { tipo: "testo"; testo: string }
  | { tipo: "grassetto"; figli: Pezzo[] }
  | { tipo: "corsivo"; figli: Pezzo[] }
  | { tipo: "link"; href: string; figli: Pezzo[] };

export type Blocco =
  | { tipo: "titolo"; livello: 1 | 2 | 3 | 4; id: string | null; pezzi: Pezzo[] }
  | { tipo: "paragrafo"; pezzi: Pezzo[] }
  | { tipo: "elenco"; numerato: boolean; voci: Pezzo[][] };

/** Ancora del titolo di una clausola, come `legalClauseAnchor` delle pagine di prima: «A.10» → «a10», «A.» → «a». */
export function ancoraClausola(titolo: string): string | null {
  const clausola = /^([A-P]\.\d+)(?:\s|$)/.exec(titolo)?.[1];
  if (clausola) return clausola.toLowerCase().replace(".", "");
  const sezione = /^([A-P])\.(?:\s|$)/.exec(titolo)?.[1];
  return sezione ? sezione.toLowerCase() : null;
}

export function hrefSicuro(href: string): string | null {
  const h = href.trim();
  if (/^https:\/\/[^\s]+$/i.test(h)) return h;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(h)) return h;
  if (/^tel:\+?[\d\s-]+$/i.test(h)) return h;
  if (/^\/(?!\/)[^\s]*$/.test(h)) return h;
  return null;
}

/** Testo in linea: grassetto, corsivo e collegamenti (annidati una volta). */
export function pezziInLinea(testo: string): Pezzo[] {
  const out: Pezzo[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)|(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?!\w)/g;
  let ultimo = 0;
  for (const m of testo.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > ultimo) out.push({ tipo: "testo", testo: testo.slice(ultimo, i) });
    if (m[1] !== undefined) out.push({ tipo: "grassetto", figli: pezziInLinea(m[1]) });
    else if (m[2] !== undefined) {
      const href = hrefSicuro(m[3] ?? "");
      out.push(href ? { tipo: "link", href, figli: pezziInLinea(m[2]) } : { tipo: "testo", testo: m[2] });
    } else out.push({ tipo: "corsivo", figli: pezziInLinea(m[4] ?? m[5] ?? "") });
    ultimo = i + m[0].length;
  }
  if (ultimo < testo.length) out.push({ tipo: "testo", testo: testo.slice(ultimo) });
  return out;
}

export function leggiMarkdown(md: string): Blocco[] {
  const blocchi: Blocco[] = [];
  let paragrafo: string[] = [];
  let elenco: { numerato: boolean; voci: string[] } | null = null;
  const chiudi = () => {
    if (paragrafo.length) blocchi.push({ tipo: "paragrafo", pezzi: pezziInLinea(paragrafo.join(" ")) });
    paragrafo = [];
    if (elenco) blocchi.push({ tipo: "elenco", numerato: elenco.numerato, voci: elenco.voci.map(pezziInLinea) });
    elenco = null;
  };
  for (const grezza of md.replace(/\r\n?/g, "\n").split("\n")) {
    const riga = grezza.trim();
    if (!riga) {
      chiudi();
      continue;
    }
    const titolo = /^(#{1,4})\s+(.*)$/.exec(riga);
    if (titolo) {
      chiudi();
      const testo = titolo[2]!.replace(/\s+#+$/, "");
      blocchi.push({
        tipo: "titolo",
        livello: titolo[1]!.length as 1 | 2 | 3 | 4,
        id: ancoraClausola(testo),
        pezzi: pezziInLinea(testo),
      });
      continue;
    }
    const puntato = /^[-*•]\s+(.*)$/.exec(riga);
    const numerato = /^\d{1,3}[.)]\s+(.*)$/.exec(riga);
    if (puntato || numerato) {
      const n = Boolean(numerato);
      if (paragrafo.length || (elenco && elenco.numerato !== n)) chiudi();
      elenco ??= { numerato: n, voci: [] };
      elenco.voci.push((puntato ?? numerato)![1]!);
      continue;
    }
    if (elenco) {
      // Riga che continua l'ultima voce dell'elenco.
      if (/^\s{2,}/.test(grezza) && elenco.voci.length) {
        elenco.voci[elenco.voci.length - 1] += ` ${riga}`;
        continue;
      }
      chiudi();
    }
    paragrafo.push(riga);
  }
  chiudi();
  return blocchi;
}
