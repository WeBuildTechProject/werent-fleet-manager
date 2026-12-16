import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { linguaDaPercorso } from "./i18n/lingue";
import { renderErrorPage } from "./lib/error-page";
import { funzioneAmmessa } from "./lib/percorso-sicuro";
import { fetchSito } from "./lib/sito/chiamate";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  // Le rotte /lovable/* (webhook email, preview template) si autenticano da sole.
  if (request && new URL(request.url).pathname.startsWith("/lovable/")) {
    return next();
  }
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(request ? linguaDaPercorso(new URL(request.url).pathname) : "it"), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) =>
    ctx.handlerType === "serverFn" &&
    !new URL(ctx.request.url).pathname.startsWith("/lovable/"),
});

// (revisione del 15/12/2026, B6) Nell'anteprima, con l'accesso scaduto, il cancello rimanda al gestionale anche le
// chiamate della pagina: fetchSito lo riconosce e le pagine possono dire di ricaricare. Sul sito vero non cambia niente.
const chiamateSito = createMiddleware({ type: "function" }).client(async ({ next }) => next({ fetch: fetchSito }));

/**
 * (audit del 15/12/2026) Sessione del gestionale e dell'area clienti di prima, da allegare alle funzioni del server che la
 * chiedono. Fa quello che fa `attachSupabaseAuth` (src/integrations, file generato), ma solo nelle pagine che la usano e
 * caricando la libreria in quel momento: prima i suoi 212 KB arrivavano in ogni pagina pubblica del sito.
 */
const PAGINE_CON_SESSIONE_DI_PRIMA = /^\/(gestionale|auth|area-clienti)(\/|$)/;
const sessioneDiPrima = createMiddleware({ type: "function" }).client(async ({ next }) => {
  if (typeof window === "undefined" || !PAGINE_CON_SESSIONE_DI_PRIMA.test(window.location.pathname)) return next();
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});

// (revisione del 16/12/2026) Chiudere le pagine di prima non basta: le loro funzioni si potevano ancora chiamare direttamente.
// Passano solo quelle del sito nuovo, prima di leggere i dati mandati.
const soloFunzioniDelSito = createMiddleware({ type: "function" }).server(async ({ next, serverFnMeta }) => {
  if (!funzioneAmmessa(serverFnMeta?.filename)) throw new Response("Non trovato", { status: 404 });
  return next();
});

export const startInstance = createStart(() => ({
  functionMiddleware: [soloFunzioniDelSito, sessioneDiPrima, chiamateSito],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
