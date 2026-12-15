import { createFileRoute } from "@tanstack/react-router";

import { TIPI_DOCUMENTO, sessioneDaRichiesta } from "@/lib/sito/area";
import { errore, leggiFile, risposta, rispostaErrore, stessaOrigine, troppiCaricamenti } from "@/lib/sito/rotte-file.server";
import { werentApi } from "@/lib/werent-api.server";

/**
 * (P8, gestionale 1.0.259 §3quinquies punto 6) Caricamento di patente o documento dall'area cliente: il corpo è il file,
 * `?kind=` il tipo. La sessione arriva dal cookie HttpOnly e va al gestionale in `x-member-token`; il file resta «da
 * verificare» finché lo staff non lo controlla.
 */
export const Route = createFileRoute("/api/sito/area/documenti")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!stessaOrigine(request)) return errore(403, "generico");
        const token = sessioneDaRichiesta(request);
        if (!token) return errore(401, "member_auth");
        const kind = new URL(request.url).searchParams.get("kind") ?? "";
        if (!(TIPI_DOCUMENTO as readonly string[]).includes(kind)) return errore(422, "invalid_data");
        if (troppiCaricamenti()) return errore(429, "too_many_requests");
        const file = await leggiFile(request);
        if (!file.ok) return errore(file.status, file.code);
        try {
          const r = await werentApi<Record<string, unknown>>("POST", `/member/documenti?kind=${kind}`, undefined, { "x-member-token": token }, { bytes: file.bytes, tipo: file.tipo });
          return risposta(201, { ok: true, data: { id: r["id"], kind: r["kind"], status: "da_verificare", uploadedAt: r["uploadedAt"] } });
        } catch (e) {
          return rispostaErrore(e);
        }
      },
    },
  },
});
