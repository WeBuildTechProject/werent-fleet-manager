/**
 * Pagina legale «cookie» con la grafica nuova e le 9 lingue (pacchetto P7): stesso indirizzo di prima (/cookie-policy), testo
 * integrale italiano dal gestionale, sintesi nelle altre lingue. Logica comune in src/components/sito/legale.tsx.
 */
import { createFileRoute } from "@tanstack/react-router";

import { PaginaLegale } from "@/components/sito/legale";
import { LinguaProvider } from "@/i18n/contesto";
import { caricaLegale, headLegale } from "@/lib/sito/legali";

export const Route = createFileRoute("/{-$lang}/cookie-policy")({
  loader: ({ params }) => caricaLegale(params.lang, "cookie"),
  head: ({ loaderData }) => headLegale(loaderData, "/cookie-policy"),
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config, testo } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <PaginaLegale tipo="cookie" config={config} testo={testo} />
    </LinguaProvider>
  );
}
