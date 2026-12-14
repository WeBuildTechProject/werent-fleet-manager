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
          <source media={TELEFONO} type="image/avif" srcSet={`${BASE}/${foto}-tel.avif`} />
          <source media={TELEFONO} type="image/webp" srcSet={`${BASE}/${foto}-tel.webp`} />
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
