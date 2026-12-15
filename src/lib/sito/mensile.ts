/**
 * Canoni del noleggio mensile (gestionale 1.0.264, API-SITO §3sexies punto 3): solo con `features.monthlyPrices`. Non è un
 * preventivo: il sito mostra i canoni del listino come arrivano, non calcola totali e non prenota.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { CODICI_LINGUA } from "@/i18n/lingue";
import { werentApi } from "@/lib/werent-api.server";
import { guard, wrap } from "@/lib/werent-booking.functions";

export type WCanoni = {
  enabled: boolean;
  categories: {
    categoryId: string;
    code: string;
    name: string;
    exampleModels: string | null;
    isCommercial: boolean;
    kmIncludedPerMonth: number | null;
    extraKmCents: number | null;
    prices: { minDays: number; maxDays: number | null; monthlyPriceCents: number }[];
  }[];
};

export const canoniMensili = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ branchId: z.string().uuid(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), lang: z.enum(CODICI_LINGUA).default("it") }).parse(input),
  )
  .handler(async ({ data }) =>
    wrap(() => {
      guard("mensile", 20, 60_000);
      return werentApi<WCanoni>("GET", `/mensile?branchId=${data.branchId}&startDate=${data.startDate}&lang=${data.lang}`);
    }),
  );
