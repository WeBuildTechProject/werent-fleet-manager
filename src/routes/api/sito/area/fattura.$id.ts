import { createFileRoute } from "@tanstack/react-router";

import { sessioneDaRichiesta } from "@/lib/sito/area";
import { errore, rispostaErrore } from "@/lib/sito/rotte-file.server";
import { werentApiFile } from "@/lib/werent-api.server";

/**
 * (P8, gestionale 1.0.259 §3quinquies punto 7) PDF di una fattura emessa del cliente entrato. Solo dalla pagina del sito
 * (la pagina lo chiede con fetch e lo salva): niente cache, scaricamento come allegato.
 */
export const Route = createFileRoute("/api/sito/area/fattura/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const token = sessioneDaRichiesta(request);
        if (!token) return errore(401, "member_auth");
        if (!/^[0-9a-f-]{36}$/i.test(params.id)) return errore(404, "not_found");
        try {
          const f = await werentApiFile(`/member/invoices/${params.id}/pdf`, { "x-member-token": token });
          if (!f.tipo.startsWith("application/pdf")) return errore(502, "unreachable");
          return new Response(f.bytes, {
            status: 200,
            headers: {
              "content-type": "application/pdf",
              "cache-control": "private, no-store",
              "x-content-type-options": "nosniff",
              "content-disposition": `attachment; filename="${f.nome ?? "fattura.pdf"}"`,
            },
          });
        } catch (e) {
          return rispostaErrore(e);
        }
      },
    },
  },
});
