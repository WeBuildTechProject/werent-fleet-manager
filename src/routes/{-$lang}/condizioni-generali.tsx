/**
 * Pagina legale «condizioni» con la grafica nuova e le 9 lingue (pacchetto P7): stesso indirizzo di prima (/condizioni-generali), testo
 * integrale italiano dal gestionale, sintesi nelle altre lingue. Logica comune in src/components/sito/legale.tsx.
 */
import { createFileRoute } from "@tanstack/react-router";

import { PaginaLegale } from "@/components/sito/legale";
import { LinguaProvider } from "@/i18n/contesto";
import { caricaLegale, headLegale } from "@/lib/sito/legali";

export const Route = createFileRoute("/{-$lang}/condizioni-generali")({
  loader: ({ params }) => caricaLegale(params.lang, "condizioni"),
  head: ({ loaderData }) => headLegale(loaderData, "/condizioni-generali"),
  component: Pagina,
});

function Pagina() {
  const { lingua, testi, config, testo } = Route.useLoaderData();
  return (
    <LinguaProvider lingua={lingua} testi={testi}>
      <PaginaLegale tipo="condizioni" config={config} testo={testo} />
    </LinguaProvider>
  );
}
