/**
 * Foto del sito (create con IA nella demo finché non ci sono quelle vere; elenco e ritocchi in scripts/immagini.mjs).
 * Sempre AVIF con riserva WebP, larghezza e altezza scritte (niente salti della pagina) e caricamento pigro sotto la
 * piega. Le foto decorative hanno alt vuoto.
 */
import { misureTel, srcsetLargo } from "./hero";

const BASE = "/img/ai";

/** Riquadro 16:9 (tessere, schede prodotto): un file da 800 px. */
export function FotoRiquadro({ nome, alt = "", pigra = true }: { nome: string; alt?: string; pigra?: boolean }) {
  return (
    <picture>
      <source type="image/avif" srcSet={`${BASE}/${nome}-800.avif`} />
      <img
        src={`${BASE}/${nome}-800.webp`}
        alt={alt}
        width={800}
        height={450}
        loading={pigra ? "lazy" : "eager"}
        decoding="async"
      />
    </picture>
  );
}

/** Foto larga di testata: telefono, 1280 e 1920 px. È la più grande della pagina: niente caricamento pigro. */
export function FotoLarga({ nome, alt = "" }: { nome: string; alt?: string }) {
  const tel = "(max-width: 699px)";
  return (
    <picture>
      <source media={tel} type="image/avif" srcSet={`${BASE}/${nome}-tel.avif`} {...misureTel(nome)} />
      <source media={tel} type="image/webp" srcSet={`${BASE}/${nome}-tel.webp`} {...misureTel(nome)} />
      <source type="image/avif" srcSet={srcsetLargo(nome, "avif")} sizes="100vw" />
      <img
        src={`${BASE}/${nome}-1920.webp`}
        srcSet={srcsetLargo(nome, "webp")}
        sizes="100vw"
        alt={alt}
        width={1920}
        height={1080}
        fetchPriority="high"
        decoding="async"
      />
    </picture>
  );
}

/** Anticipo nell'head della foto di testata (stessa idea di precaricaFotoHero). */
export function precaricaFotoLarga(nome: string) {
  return [
    {
      rel: "preload",
      as: "image",
      type: "image/avif",
      href: `${BASE}/${nome}-tel.avif`,
      media: "(max-width: 699px)",
      fetchPriority: "high" as const,
    },
    {
      rel: "preload",
      as: "image",
      type: "image/avif",
      href: `${BASE}/${nome}-1920.avif`,
      imageSrcSet: srcsetLargo(nome, "avif"),
      imageSizes: "100vw",
      media: "(min-width: 700px)",
      fetchPriority: "high" as const,
    },
  ];
}

/** Auto in studio vista di fianco (schede del percorso): 480 e 880 px. */
export function FotoAuto({ nome, alt, pigra = true }: { nome: string; alt: string; pigra?: boolean }) {
  const set = (f: string) => `/img/auto/${nome}-480.${f} 480w, /img/auto/${nome}-880.${f} 880w`;
  const misure = "(min-width: 1100px) 380px, (min-width: 600px) 50vw, 100vw";
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={misure} />
      <img
        src={`/img/auto/${nome}-880.webp`}
        srcSet={set("webp")}
        sizes={misure}
        alt={alt}
        width={880}
        height={496}
        loading={pigra ? "lazy" : "eager"}
        decoding="async"
      />
    </picture>
  );
}
