import { createFileRoute } from "@tanstack/react-router";

import { sessioneDaRichiesta, troppe } from "@/lib/sito/area";
import { errore, leggiFile, risposta, rispostaErrore, stessaOrigine } from "@/lib/sito/rotte-file.server";
import { RE_CODICE_SEGNALAZIONE } from "@/lib/sito/segnalazioni";
import { werentApi } from "@/lib/werent-api.server";

/**
 * Foto di una segnalazione (gestionale 1.0.264, API-SITO §3sexies): il corpo è il file, `?code=` il numero RS-…, una foto
 * per chiamata. Di chi è la segnalazione lo controlla il gestionale con la sessione. Le foto non si rileggono dal sito.
 */
export const Route = createFileRoute("/api/sito/area/segnalazioni")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!stessaOrigine(request)) return errore(403, "generico");
        const token = sessioneDaRichiesta(request);
        if (!token) return errore(401, "member_auth");
        const code = new URL(request.url).searchParams.get("code") ?? "";
        if (!RE_CODICE_SEGNALAZIONE.test(code)) return errore(422, "invalid_data");
        // Contate a parte dai documenti: otto foto per segnalazione non devono finire i tentativi della patente.
        if (troppe("segnalazioni-foto", 60)) return errore(429, "too_many_requests");
        const file = await leggiFile(request);
        if (!file.ok) return errore(file.status, file.code);
        try {
          const r = await werentApi<{ report?: { photos?: number } }>(
            "POST",
            `/member/segnalazioni/${encodeURIComponent(code)}/foto`,
            undefined,
            { "x-member-token": token },
            { bytes: file.bytes, tipo: file.tipo },
          );
          return risposta(201, { ok: true, data: { photos: r?.report?.photos ?? 0 } });
        } catch (e) {
          return rispostaErrore(e);
        }
      },
    },
  },
});
