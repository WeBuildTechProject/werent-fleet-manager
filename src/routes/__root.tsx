import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { CookieBanner } from "@/components/cookie-banner";
import { JsonLd } from "@/components/json-ld";
import { NastroAnteprima } from "@/components/sito/nastro";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { WhatsappFab } from "@/components/whatsapp-fab";
import { infoLingua, linguaDaPercorso, percorsoSenzaLingua } from "@/i18n/lingue";
import { ambienteSito } from "@/lib/ambiente";
import { PAGINE_MULTILINGUA } from "@/lib/sitemap";
import { I18nProvider } from "@/lib/i18n";
import { absoluteUrl, buildAutoRentalJsonLd, buildOrganizationJsonLd } from "@/lib/seo";
import { ConsentProvider } from "@/lib/tracking";
import { Toaster } from "@/components/ui/sonner";

import appCss from "../styles.css?url";
import ogDefaultImage from "../assets/og-default.jpg";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Pagina non trovata</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          La pagina che cerchi non esiste o è stata spostata.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Torna alla home
          </Link>
        </div>
      </div>
    </div>
  );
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
    <div className="flex min-h-[70vh] items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Questa pagina non si è caricata
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Si è verificato un errore. Puoi riprovare o tornare alla home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Riprova
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full border border-input bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
          >
            Home
          </a>
        </div>
      </div>
    </div>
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
          "Noleggio auto, veicoli premium, van e furgoni a Cagliari, Olbia e Milano Linate. Tariffe trasparenti, assistenza 24/7.",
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
      { rel: "stylesheet", href: appCss },
      // Icone del logo «scritta in due toni» (proposta D), le stesse del gestionale.
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon", sizes: "any" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800;900&family=Manrope:wght@400;500;600;700;800&display=swap",
      },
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
  const valori = ambienteSito();
  const json = JSON.stringify(valori).replace(/</g, "\\u003c");
  return <script dangerouslySetInnerHTML={{ __html: `window.__WERENT__=${json};` }} />;
}

/** (P2, 14/12/2026) Pagine rifatte con le 9 lingue: hanno testata e piè nuovi (src/routes/{-$lang}/route.tsx). */
const PERCORSI_NUOVI = new Set(PAGINE_MULTILINGUA.map((p) => p.percorso));
function eNuovaGrafica(pathname: string): boolean {
  const primo = pathname.split("/")[1] ?? "";
  const conPrefissoValido = linguaDaPercorso(pathname) !== "it" || primo === "" || !/^[a-z]{2}$/.test(primo);
  return conPrefissoValido && PERCORSI_NUOVI.has(percorsoSenzaLingua(pathname));
}

function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // <html lang dir> già nell'HTML del server: arabo da destra a sinistra, cinese zh-CN.
  const lingua = infoLingua(linguaDaPercorso(pathname));
  return (
    <html lang={lingua.tag} dir={lingua.dir}>
      <head>
        <ScriptAmbiente />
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
  const isAdminArea = pathname.startsWith("/gestionale") || pathname.startsWith("/auth");
  // Landing page Google Ads dedicate (/noleggio-*): usano il proprio chrome
  // minimo (components/landing/landing-chrome.tsx) invece di header/footer/
  // WhatsApp fab del sito principale, per restare focalizzate sulla
  // conversione (niente distrazioni di navigazione, come da best practice PPC).
  const isLandingPage = pathname.startsWith("/noleggio-");
  const isNewDesign = eNuovaGrafica(pathname);
  // I componenti di prima (avviso dei cookie) conoscono solo italiano e inglese: nelle pagine nuove seguono la
  // lingua dell'indirizzo (italiano se it, altrimenti inglese).
  const pageLang = linguaDaPercorso(pathname);
  const legacyLang = isNewDesign ? (pageLang === "it" ? "it" : "en") : undefined;

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider lingua={legacyLang}>
        <ConsentProvider>
          {isAdminArea ? null : <JsonLd data={[buildOrganizationJsonLd(), ...buildAutoRentalJsonLd()]} />}
          {isAdminArea || isLandingPage || isNewDesign ? (
            // Area riservata, o landing page Google Ads: chrome minimo/proprio,
            // niente header/footer/nav del sito principale (vedi rispettivamente
            // AdminShell e components/landing/landing-chrome.tsx).
            <Outlet />
          ) : (
            <div className="flex min-h-screen flex-col">
              <SiteHeader />
              <main className="flex-1">
                {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
                <Outlet />
              </main>
              <SiteFooter />
            </div>
          )}
          {isAdminArea || isLandingPage || isNewDesign ? null : <WhatsappFab />}
          {isAdminArea ? null : <CookieBanner />}
          <Toaster />
        </ConsentProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
