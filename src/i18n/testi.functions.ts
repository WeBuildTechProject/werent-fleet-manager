/**
 * Funzione del server che dà alla pagina i testi di una lingua: solo le chiavi chieste, già con la riserva
 * (lingua → inglese → italiano). Nel rendering del server gira direttamente; nel browser è una GET sullo stesso sito.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { CODICI_LINGUA, type Lingua } from "./lingue";
import type { Testi } from "./risolvi";
import { testiPer } from "./dizionari.server";

const richiesta = z.object({
  lingua: z.enum(CODICI_LINGUA),
  // Chiavi o prefissi (vedi chiaveChiesta): pochi e corti, sono scritti nel codice delle pagine.
  chiavi: z
    .array(z.string().regex(/^[A-Za-z0-9_.-]{1,80}$/))
    .min(1)
    .max(80),
});

export const caricaTesti = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => richiesta.parse(input))
  .handler(async ({ data }): Promise<Testi> => testiPer(data.lingua as Lingua, data.chiavi));
