// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";

import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// Server-side env vars (no VITE_ prefix) for server routes/functions.
// NOT exposed to the client bundle.
const serverEnv = loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), "");
Object.assign(process.env, serverEnv);

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // (18/12/2026) Segno della compilazione per la memoria delle pagine (src/lib/cache-pagine.ts): le pagine in memoria
    // di una pubblicazione citano i suoi file; quella dopo non le deve riusare.
    define: { __WERENT_BUILD__: JSON.stringify(Date.now().toString(36)) },
    // (audit del 15/12/2026) Solo per il codice del browser: il telaio comune a tutte le pagine nuove (React, router,
    // testata, piè, lingue) in due file invece di una trentina di pezzetti, che su un telefono lento arrivavano quasi
    // in fila e ritardavano i prezzi della prenotazione. Cambia solo come si impacchetta, non il comportamento.
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  // A parte, così lo scarica solo chi controlla dati nel browser.
                  { name: "zod", test: /node_modules[\\/]zod[\\/]/, priority: 3 },
                  {
                    name: "base",
                    test: /node_modules[\\/](react|react-dom|scheduler|use-sync-external-store|@tanstack)[\\/]/,
                    minShareCount: 12,
                    priority: 2,
                  },
                  {
                    name: "sito",
                    test: /[\\/]src[\\/](components[\\/]sito[\\/](testata|piede|icona|menu|scelta-lingua|avviso|banner-cookie|nastro|foto|blocchi|hero|pagina-errore|sedi|aiuto)\.|i18n[\\/]|lib[\\/]sito[\\/](prenotazione|aiuto|fuso|formati)\.)/,
                    minShareCount: 12,
                    priority: 1,
                  },
                ],
              },
            },
          },
        },
      },
    },
    // Porta 3000: la 8080 è dell'API del gestionale sul Mac.
    server: { port: 3000 },
    resolve: {
      alias: {
        "entities/lib/decode.js": path.resolve(
          import.meta.dirname,
          "node_modules/entities/lib/decode.js",
        ),
        "entities/lib/encode.js": path.resolve(
          import.meta.dirname,
          "node_modules/entities/lib/encode.js",
        ),
        entities: path.resolve(import.meta.dirname, "node_modules/entities"),
      },
    },
  },
});
