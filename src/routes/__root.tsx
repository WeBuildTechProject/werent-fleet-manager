import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useRef, type ReactNode } from "react";

import { JsonLd } from "@/components/json-ld";
import { NastroAnteprima } from "@/components/sito/nastro";
import { PaginaErrore } from "@/components/sito/pagina-errore";
import { Stili } from "@/components/stili";
import { infoLingua, linguaDaPercorso, percorsoSenzaLingua } from "@/i18n/lingue";
import { ambienteSito } from "@/lib/ambiente";
import { ePaginaMultilingua } from "@/lib/sitemap";
import { I18nProvider } from "@/lib/i18n";
import { absoluteUrl, buildAutoRentalJsonLd, buildOrganizationJsonLd } from "@/lib/seo";
import { ConsentProvider, SCRIPT_CONSENSO, vistaPagina } from "@/lib/tracking";

import ogDefaultImage from "../assets/og-default.jpg";
import { reportLovableError } from "../lib/lovable-error-reporting";

const CorniceDiPrima = lazy(() => import("@/components/cornice-di-prima"));

function NotFoundComponent() {
  return <PaginaErrore tipo="404" conLogo />;
}

// Dal router 1.170.42 l'errore arriva con tipo «unknown» (può essere qualsiasi cosa lanciata):
// qui serve solo per il registro e la segnalazione, quindi cambia solo il tipo, non il comportamento.
function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <PaginaErrore
      tipo="errore"
      conLogo
      riprova={() => {
        void router.invalidate();
        reset();
      }}
    />
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "We Rent | Noleggio Auto a Cagliari, Olbia e Milano Linate" },
      {
        name: "description",
        content:
          // (revisione del 14/12/2026) Senza «assistenza 24/7»: orari e servizi li dice il gestionale, non la descrizione.
          "Noleggio auto, van e furgoni a Cagliari, Olbia e Milano Linate. Prenotazione online con disponibilità reale.",
      },
      { name: "author", content: "We Rent S.r.l." },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "We Rent" },
      { property: "og:locale", content: "it_IT" },
      { property: "og:image", content: absoluteUrl(ogDefaultImage) },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: absoluteUrl(ogDefaultImage) },
      { name: "theme-color", content: "#6f8f7d" },
      { name: "apple-mobile-web-app-title", content: "We Rent" },
    ],
    links: [
      // Icone del logo «scritta in due toni» (proposta D), le stesse del gestionale.
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon", sizes: "any" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/**
 * (P0, 14/12/2026) Valori dell'ambiente (indirizzo del sito, anteprima) scritti nella pagina dal server: il browser li
 * legge prima di partire (src/lib/ambiente.ts), così canonical e nastro dell'anteprima sono uguali nei due lati.
 */
function ScriptAmbiente() {
  const nonce = useRouter().options.ssr?.nonce;
  const valori = ambienteSito();
  const json = JSON.stringify(valori).replace(/</g, "\\u003c");
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `window.__WERENT__=${json};${SCRIPT_CONSENSO}` }} />;
}

/**
 * (P3, 14/12/2026) Caratteri serviti dal sito, niente Google Fonts: si anticipa solo il file del testo. (audit del
 * 15/12/2026) Quello della lingua della pagina: cirillico in russo; niente in arabo e cinese, che usano i caratteri del
 * sistema (il file latino, se serve per numeri e nomi, lo chiede il foglio di stile).
 */
function AnticipoCarattere({ lingua }: { lingua: string }) {
  if (lingua === "ar" || lingua === "zh") return null;
  return <link rel="preload" href={`/font/inter-2-${lingua === "ru" ? "cyrillic" : "latin"}.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />;
}

/** (P2, 14/12/2026) Pagine rifatte con le 9 lingue: hanno testata e piè nuovi (src/routes/{-$lang}/route.tsx). */
function eNuovaGrafica(pathname: string): boolean {
  // Le pagine di prima sono solo in italiano: dentro una lingua c'è sempre il guscio nuovo, anche sulla 404 (audit del
  // 15/12/2026: /en/pagina-sbagliata aveva due testate).
  if (linguaDaPercorso(pathname) !== "it") return true;
  const primo = pathname.split("/")[1] ?? "";
  const conPrefissoValido = primo === "" || !/^[a-z]{2}$/.test(primo);
  return conPrefissoValido && ePaginaMultilingua(percorsoSenzaLingua(pathname));
}

function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // <html lang dir> già nell'HTML del server: arabo da destra a sinistra, cinese zh-CN.
  const lingua = infoLingua(linguaDaPercorso(pathname));
  return (
    <html lang={lingua.tag} dir={lingua.dir} suppressHydrationWarning>
      <head>
        <ScriptAmbiente />
        <AnticipoCarattere lingua={lingua.codice} />
        <Stili nuova={eNuovaGrafica(pathname)} />
        <HeadContent />
      </head>
      <body>
        {/* Nelle pagine nuove il nastro lo mette la testata nuova, nella lingua della pagina. */}
        {eNuovaGrafica(pathname) ? null : <NastroAnteprima />}
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // (18/12/2026, A6) Una «page_view» a ogni cambio di pagina fatto senza ricaricare, a navigazione conclusa (titolo già
  // aggiornato). Non al primo caricamento: quella la manda il tag. Conta il percorso: i parametri che cambiano dentro un
  // passo della prenotazione non sono pagine nuove.
  const arrivata = useRouterState({ select: (s) => (s.resolvedLocation ?? s.location).pathname });
  const paginaPrima = useRef<string | null>(null);
  useEffect(() => {
    const prima = paginaPrima.current;
    paginaPrima.current = window.location.href;
    if (prima === null) return;
    const attesa = window.setTimeout(() => vistaPagina(prima), 150);
    return () => window.clearTimeout(attesa);
  }, [arrivata]);
  const isAdminArea = pathname.startsWith("/gestionale") || pathname.startsWith("/auth");
  // Landing page Google Ads dedicate (/noleggio-*): usano il proprio chrome
  // minimo (components/landing/landing-chrome.tsx) invece di header/footer/
  // WhatsApp fab del sito principale, per restare focalizzate sulla
  // conversione (niente distrazioni di navigazione, come da best practice PPC).
  const isLandingPage = pathname.startsWith("/noleggio-");
  // (notte del 15/12/2026) Indirizzo che non esiste: la pagina 404 ha già la sua testata, niente cornice di prima.
  const nonTrovata = useRouterState({ select: (s) => s.matches.some((m) => m.status === "notFound" || (m as { globalNotFound?: boolean }).globalNotFound) });
  const isNewDesign = eNuovaGrafica(pathname) || nonTrovata;
  // I componenti di prima (avviso dei cookie) conoscono solo italiano e inglese: nelle pagine nuove seguono la
  // lingua dell'indirizzo (italiano se it, altrimenti inglese).
  const pageLang = linguaDaPercorso(pathname);
  const legacyLang = isNewDesign ? (pageLang === "it" ? "it" : "en") : undefined;

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider lingua={legacyLang}>
        <ConsentProvider>
          {isAdminArea ? null : <JsonLd data={[buildOrganizationJsonLd(), ...buildAutoRentalJsonLd()]} />}
          {/* Required: nested routes render in <Outlet />. Removing it breaks all child routes. */}
          {isNewDesign ? (
            <Outlet />
          ) : (
            <Suspense fallback={null}>
              <CorniceDiPrima soloContenuto={isAdminArea || isLandingPage} cookie={!isAdminArea}>
                <Outlet />
              </CorniceDiPrima>
            </Suspense>
          )}
        </ConsentProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
