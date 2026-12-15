import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

import { INTESTAZIONE_NONCE, nonceValido } from "./lib/nonce";
import { routeTree } from "./routeTree.gen";

/** Nonce della pagina in corso (src/lib/nonce.ts). Nel browser lo rimette TanStack leggendolo dalla pagina. */
const noncePagina = createIsomorphicFn()
  .server((): string | undefined => nonceValido(getRequestHeader(INTESTAZIONE_NONCE)))
  .client((): string | undefined => undefined);

export const getRouter = () => {
  const queryClient = new QueryClient();

  const nonce = noncePagina();
  const router = createRouter({
    routeTree,
    ...(nonce ? { ssr: { nonce } } : {}),
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
