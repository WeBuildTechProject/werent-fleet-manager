/**
 * Foto grande in cima alla pagina (`heroHTML` della demo, variante «studio»: auto in studio scuro). Foto create con IA
 * nella demo, finché non ci sono quelle vere (decisione del responsabile del 14/12/2026).
 * `<picture>` con AVIF e WebP, una misura per il telefono e due per lo schermo largo (scripts/immagini.mjs); la foto è
 * l'elemento più grande della pagina: niente lazy, priorità alta e anticipo nell'head (precaricaFotoHero).
 */
import type { ReactNode } from "react";

const BASE = "/img/ai";
const TELEFONO = "(max-width: 699px)";
// Sullo schermo largo la foto occupa fino al 94 % della larghezza (max 1340 px) ingrandita di un terzo.
const MISURE_LARGO = "(min-width: 1024px) min(125vw, 1780px), 130vw";

/**
 * (19/12/2026, misura sul sito vero) Larghezza e altezza delle foto per il telefono (`-tel`): hanno proporzioni diverse
 * dal 16:9 dichiarato sull'`<img>`, e al primo caricamento la foto si spostava (CLS 0,18 sulla pagina di Olbia, oltre
 * lo 0,1 delle regole di Alessio). Messe sulla `<source>`, il browser riserva subito lo spazio giusto. Una prova le
 * confronta con i file in `public/img/ai`.
 */
export const MISURE_TEL: Record<string, readonly [number, number]> = {
  "accedi-tech": [900, 818],
  "aiuto-banco": [900, 818],
  "area-costa": [900, 506],
  "area-dati": [900, 818],
  "area-fatture": [900, 818],
  "area-viaggi": [900, 818],
  "az-lounge": [900, 702],
  "checkin-telefono": [900, 705],
  "contatti-banco": [900, 562],
  "cs-aeroporto": [900, 386],
  "cs-tunnel": [900, 506],
  "furgone-cantiere": [760, 900],
  "gestisci-citta": [900, 818],
  "guida-cancellazione": [900, 562],
  "guida-cauzione": [900, 562],
  "guida-danni": [900, 562],
  "lv-banco": [900, 506],
  "mensile-crossover": [900, 1100],
  "milano-business": [900, 1100],
  "partner-villa": [900, 571],
  "pt-studio": [900, 506],
  "sardegna-costa": [900, 1100],
  "studio-suv": [900, 536],
};
/** Attributi per la `<source>` del telefono; niente se la foto non è in elenco. */
export function misureTel(nome: string): { width?: number; height?: number } {
  const m = MISURE_TEL[nome];
  return m ? { width: m[0], height: m[1] } : {};
}

export function srcsetLargo(nome: string, formato: "avif" | "webp"): string {
  return `${BASE}/${nome}-1280.${formato} 1280w, ${BASE}/${nome}-1920.${formato} 1920w`;
}

/** Link da mettere nell'head della pagina: il browser scarica la foto subito, prima di CSS e JavaScript. */
export function precaricaFotoHero(nome: string) {
  return [
    {
      rel: "preload",
      as: "image",
      type: "image/avif",
      href: `${BASE}/${nome}-tel.avif`,
      media: TELEFONO,
      fetchPriority: "high" as const,
    },
    {
      rel: "preload",
      as: "image",
      type: "image/avif",
      href: `${BASE}/${nome}-1920.avif`,
      imageSrcSet: srcsetLargo(nome, "avif"),
      imageSizes: MISURE_LARGO,
      media: "(min-width: 700px)",
      fetchPriority: "high" as const,
    },
  ];
}

export function Hero({
  foto,
  alt,
  titolo,
  titoloNascosto,
  children,
}: {
  foto: string;
  alt: string;
  titolo: string;
  /** Come nella demo: nella home il riquadro di ricerca è la parte visibile, il titolo resta per i lettori di schermo. */
  titoloNascosto?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="hero4" aria-labelledby="t-hero">
      <div className="hero4__fondi">
        <picture className="hero4__fondo">
          <source media={TELEFONO} type="image/avif" srcSet={`${BASE}/${foto}-tel.avif`} {...misureTel(foto)} />
          <source media={TELEFONO} type="image/webp" srcSet={`${BASE}/${foto}-tel.webp`} {...misureTel(foto)} />
          <source type="image/avif" srcSet={srcsetLargo(foto, "avif")} sizes={MISURE_LARGO} />
          <img
            src={`${BASE}/${foto}-1920.webp`}
            srcSet={srcsetLargo(foto, "webp")}
            sizes={MISURE_LARGO}
            alt={alt}
            width={1920}
            height={1080}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
      </div>
      <div className="contenitore hero4__dentro">
        <h1 className={titoloNascosto ? "sr" : "hero4__titolo"} id="t-hero">
          {titolo}
        </h1>
        {children}
      </div>
    </section>
  );
}
