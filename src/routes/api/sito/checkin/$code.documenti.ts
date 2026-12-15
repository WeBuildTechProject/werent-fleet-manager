import { createFileRoute } from "@tanstack/react-router";

import { TIPI_DOCUMENTO } from "@/lib/sito/area";
import { errore, leggiFile, risposta, rispostaErrore, stessaOrigine, troppiCaricamenti } from "@/lib/sito/rotte-file.server";
import { werentApi } from "@/lib/werent-api.server";

/**
 * (P11, gestionale 1.0.259 §3quinquies punto 9) Foto di patente o documento di un conducente del check-in online. Il
 * gettone del link di gestione arriva nell'intestazione `x-checkin-t` (non nell'indirizzo, che finirebbe nei registri) e
 * va al gestionale nella query, come vuole il contratto.
 */
export const Route = createFileRoute("/api/sito/checkin/$code/documenti")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (!stessaOrigine(request)) return errore(403, "generico");
        const code = params.code.toUpperCase();
        const t = request.headers.get("x-checkin-t") ?? "";
        const q = new URL(request.url).searchParams;
        const n = Number(q.get("n"));
        const kind = q.get("kind") ?? "";
        if (!/^[A-Z0-9-]{4,40}$/.test(code) || !/^[A-Za-z0-9._~-]{10,64}$/.test(t)) return errore(404, "not_found");
        if (!Number.isInteger(n) || n < 1 || n > 9 || !(TIPI_DOCUMENTO as readonly string[]).includes(kind)) return errore(422, "invalid_data");
        if (troppiCaricamenti()) return errore(429, "too_many_requests");
        const file = await leggiFile(request);
        if (!file.ok) return errore(file.status, file.code);
        try {
          const r = await werentApi<Record<string, unknown>>(
            "POST",
            `/checkin/${encodeURIComponent(code)}/documenti?t=${encodeURIComponent(t)}&n=${n}&kind=${kind}`,
            undefined,
            {},
            { bytes: file.bytes, tipo: file.tipo },
          );
          return risposta(201, { ok: true, data: { id: r["id"], n: r["n"], kind: r["kind"], status: "da_verificare", uploadedAt: r["uploadedAt"] } });
        } catch (e) {
          return rispostaErrore(e);
        }
      },
    },
  },
});
