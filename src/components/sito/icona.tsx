/**
 * Icone del sito (pacchetto P3): un solo file /icone.svg con i simboli della demo (tenuto in cache dal browser), usati
 * con <use>. Tratto sottile e lineare, come le icone del gestionale. Elenco generato da public/icone.svg.
 */
export const NOMI_ICONE = [
  "pin",
  "auto-l",
  "furgone-l",
  "esci",
  "cal",
  "utente",
  "globo",
  "doc",
  "menu",
  "x",
  "giu",
  "sx",
  "dx",
  "posti",
  "valigia",
  "cambio",
  "strada",
  "infinito",
  "porta",
  "carburante",
  "volume",
  "scudo",
  "carta",
  "patente",
  "check",
  "meno",
  "piu",
  "posta",
  "tel",
  "wa",
  "aereo",
  "palazzo",
  "stretta",
  "lucchetto",
  "info",
  "orologio",
  "filtri",
  "scambio",
  "auto",
  "furgone",
  "aiuto",
  "smartphone",
  "seggiolino",
  "ombrellone",
  "neve",
  "fattura",
  "checkin",
  "soccorso",
  "euro",
  "lente",
  "freccia",
  "mese",
  "stella-piena",
  "stella",
  "chiave",
  "chat",
  "instagram",
  "foto",
  "pausa",
  "play",
  "scarica",
] as const;
export type NomeIcona = (typeof NOMI_ICONE)[number];

/** Le frecce si specchiano da destra a sinistra (arabo). */
const DIREZIONALI = new Set<NomeIcona>(["dx", "sx", "freccia"]);

export function Icona({ nome, className }: { nome: NomeIcona; className?: string }) {
  const classi = ["ic", DIREZIONALI.has(nome) ? "ic--dir" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return (
    <svg className={classi} aria-hidden="true" focusable="false">
      <use href={`/icone.svg#i-${nome}`} />
    </svg>
  );
}
