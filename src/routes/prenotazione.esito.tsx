import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, CreditCard, Loader2, MessageCircle, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { company } from "@/lib/company";
import { useI18n } from "@/lib/i18n";
import { trackBookingConversion, useConsent } from "@/lib/tracking";
import { eur, safeCheckoutUrl } from "@/lib/werent-ui";
import {
  werentHold,
  werentHoldCancel,
  werentHoldPay,
  type WHoldView,
} from "@/lib/werent-booking.functions";

/**
 * Esito del pagamento della prenotazione nativa: qui torna il cliente dalla pagina di Stripe
 * (/prenotazione/esito?h=<blocco>&t=<codice>&esito=ok|annullato). Finché il pagamento non è confermato non esiste un
 * numero di prenotazione: c'è solo il blocco temporaneo dell'auto, che questa pagina segue chiedendo al gestionale.
 */
export const Route = createFileRoute("/prenotazione/esito")({
  validateSearch: (s: Record<string, unknown>) => ({
    h: typeof s["h"] === "string" ? s["h"].slice(0, 40) : "",
    t: typeof s["t"] === "string" ? s["t"].slice(0, 128) : "",
    ...(s["esito"] === "ok" || s["esito"] === "annullato"
      ? { esito: s["esito"] as "ok" | "annullato" }
      : {}),
  }),
  head: () => ({
    meta: [
      { title: "Esito della prenotazione — We Rent" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: BookingResultPage,
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function BookingResultPage() {
  const { h, t: token, esito } = Route.useSearch();
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const load = useServerFn(werentHold);
  const payFn = useServerFn(werentHoldPay);
  const cancelFn = useServerFn(werentHoldCancel);
  const consent = useConsent();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = UUID.test(h) && token.length >= 10;
  const key = ["werent-hold", h, token];

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const r = await load({ data: { h, t: token } });
      if (!r.ok) throw new Error(r.message);
      return r.data;
    },
    enabled: valid,
    retry: 1,
    // Il pagamento può arrivare qualche secondo dopo il ritorno da Stripe: si ricontrolla finché non c'è un esito.
    // Attesa crescente (3, 5, poi 10 secondi): il gestionale conta le richieste di tutto il sito insieme.
    refetchInterval: (query) => {
      const s = query.state.data?.state;
      if (s === "in_verifica" || (s === "in_attesa_pagamento" && esito === "ok")) {
        const n = query.state.dataUpdateCount;
        // (seconda revisione, 28/11) Dopo una decina di minuti senza esito si rilegge una volta al minuto: una scheda
        // dimenticata aperta non deve chiedere al gestionale ogni 10 secondi per ore.
        return n < 5 ? 3000 : n < 12 ? 5000 : n < 70 ? 10_000 : 60_000;
      }
      // Pagamento non completato: si rilegge quando scade il blocco, così i bottoni non restano dopo la scadenza.
      if (s === "in_attesa_pagamento" && query.state.data) {
        const left = new Date(query.state.data.expiresAt).getTime() - Date.now();
        return left > 0 ? Math.min(left + 1500, 20 * 60_000) : false;
      }
      return false;
    },
  });
  const hold = q.data;

  useEffect(() => {
    if (hold?.state === "confermata" && hold.booking) {
      trackBookingConversion({
        reservationCode: hold.booking.code,
        value: hold.totalCents / 100,
        consent: consent.consent,
      });
    }
  }, [hold, consent]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Qualcosa non ha funzionato", "Something went wrong"));
      // Dopo un errore lo stato può essere cambiato (blocco scaduto): si rilegge.
      void q.refetch();
    } finally {
      setBusy(false);
    }
  };
  const resume = () =>
    run(async () => {
      const direct = hold?.payment?.url;
      if (direct && safeCheckoutUrl(direct)) {
        window.location.href = direct;
        return;
      }
      const r = await payFn({ data: { h, t: token } });
      if (!r.ok) throw new Error(r.message);
      if (!safeCheckoutUrl(r.data.checkout.url)) throw new Error(t("Pagamento non disponibile: contattaci", "Payment not available: please contact us"));
      window.location.href = r.data.checkout.url;
    });
  const giveUp = () =>
    run(async () => {
      const r = await cancelFn({ data: { h, t: token } });
      if (!r.ok) throw new Error(r.message);
      qc.setQueryData<WHoldView>(key, r.data.hold);
    });

  if (!valid)
    return (
      <Shell>
        <Card className="p-6">
          {t(
            "Link non valido. Se hai pagato, troverai la conferma nella tua email; per qualsiasi dubbio contattaci.",
            "Invalid link. If you have paid, you will find the confirmation in your email; for any doubt please contact us.",
          )}
          <Contact />
        </Card>
      </Shell>
    );
  if (q.isLoading)
    return (
      <Shell>
        <Skeleton className="h-64" />
      </Shell>
    );
  if (q.error || !hold)
    return (
      <Shell>
        <Card className="space-y-3 p-6" role="alert">
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="size-5 text-destructive" aria-hidden />
            {t("Non riusciamo a leggere l'esito in questo momento", "We cannot read the outcome right now")}
          </p>
          <p className="text-sm text-muted-foreground">
            {(q.error as Error | null)?.message ??
              t("Riprova tra poco.", "Please try again shortly.")}{" "}
            {t(
              "Se hai pagato, la conferma arriva comunque per email.",
              "If you have paid, the confirmation will still arrive by email.",
            )}
          </p>
          <Button variant="outline" className="rounded-full" onClick={() => void q.refetch()}>
            {t("Riprova", "Try again")}
          </Button>
          <Contact />
        </Card>
      </Shell>
    );

  return (
    <Shell>
      <Card className="space-y-4 p-6" aria-live="polite">
        {hold.state === "confermata" && hold.booking ? (
          <>
            <h1 className="flex items-center gap-2 font-display text-2xl">
              <CheckCircle2 className="size-6 text-primary" aria-hidden />
              {t("Prenotazione confermata", "Booking confirmed")}
            </h1>
            <p>
              {t("Il tuo numero di prenotazione è ", "Your booking number is ")}
              <strong data-testid="booking-code">{hold.booking.code}</strong>.{" "}
              {t(
                "Ti abbiamo inviato un'email con il riepilogo e il link per gestirla.",
                "We have sent you an email with the summary and the link to manage it.",
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("Pagato ora: ", "Paid now: ")}
              <strong>{eur(hold.payNowCents, lang)}</strong>
              {hold.totalCents > hold.payNowCents
                ? t(
                    ` · al ritiro: ${eur(hold.totalCents - hold.payNowCents, lang)}`,
                    ` · at pickup: ${eur(hold.totalCents - hold.payNowCents, lang)}`,
                  )
                : ""}
            </p>
            <Button asChild className="rounded-full">
              {/* Caricamento completo della pagina: così la misurazione riparte con l'indirizzo senza il codice (vedi tracking). */}
              <Link
                to="/prenotazione/$code"
                params={{ code: hold.booking.code }}
                search={{ t: hold.booking.manageToken }}
                reloadDocument
                rel="noreferrer"
              >
                {t("Vedi la prenotazione", "View your booking")}
              </Link>
            </Button>
          </>
        ) : hold.state === "in_verifica" || (hold.state === "in_attesa_pagamento" && esito === "ok") ? (
          <>
            <h1 className="flex items-center gap-2 font-display text-2xl">
              <Loader2 className="size-6 animate-spin" aria-hidden />
              {t("Stiamo verificando il pagamento…", "We are checking your payment…")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t(
                "Di solito bastano pochi secondi. Non chiudere questa pagina: si aggiorna da sola. Non pagare una seconda volta.",
                "It usually takes a few seconds. Keep this page open: it refreshes by itself. Do not pay a second time.",
              )}
            </p>
          </>
        ) : hold.state === "in_attesa_pagamento" ? (
          <>
            <h1 className="flex items-center gap-2 font-display text-2xl">
              <CreditCard className="size-6" aria-hidden />
              {t("Pagamento non completato", "Payment not completed")}
            </h1>
            <p>
              {t(
                `Il veicolo resta riservato per te fino alle ${clock(hold.expiresAt, lang)}. Puoi riprendere il pagamento di ${eur(hold.payNowCents, lang)} oppure rinunciare.`,
                `The vehicle is held for you until ${clock(hold.expiresAt, lang)}. You can resume the payment of ${eur(hold.payNowCents, lang)} or give up.`,
              )}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button className="rounded-full" disabled={busy} onClick={() => void resume()}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
                {t("Riprendi il pagamento", "Resume payment")}
              </Button>
              <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => void giveUp()}>
                {t("Rinuncio", "Give up")}
              </Button>
            </div>
          </>
        ) : hold.state === "rimborsata" ? (
          <>
            <h1 className="flex items-center gap-2 font-display text-2xl">
              <AlertTriangle className="size-6 text-destructive" aria-hidden />
              {t("Prenotazione non confermata: pagamento in rimborso", "Booking not confirmed: payment being refunded")}
            </h1>
            <p>
              {t(
                "Il pagamento è arrivato quando il veicolo non era più riservato. L'importo ti verrà restituito sulla stessa carta; i tempi dipendono dalla banca. Se non lo vedi entro qualche giorno, contattaci. Puoi rifare la prenotazione quando vuoi.",
                "The payment arrived when the vehicle was no longer held. The amount will be returned to the same card; timing depends on your bank. If you do not see it within a few days, please contact us. You can book again whenever you like.",
              )}
            </p>
            <Again />
          </>
        ) : (
          <>
            <h1 className="flex items-center gap-2 font-display text-2xl">
              <XCircle className="size-6 text-destructive" aria-hidden />
              {t("Prenotazione non completata", "Booking not completed")}
            </h1>
            <p>
              {t(
                "Il pagamento non è andato a buon fine oppure il tempo è scaduto: nessun importo è stato trattenuto e il veicolo è di nuovo libero.",
                "The payment did not go through or the time ran out: no amount has been kept and the vehicle is free again.",
              )}
            </p>
            <Again />
          </>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <Contact />
      </Card>
    </Shell>
  );
}

const clock = (iso: string, lang: "it" | "en") =>
  new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "it-IT", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

function Shell({ children }: { children: React.ReactNode }) {
  return <section className="mx-auto max-w-2xl px-4 py-10 sm:px-6">{children}</section>;
}

function Again() {
  const { t } = useI18n();
  return (
    <Button asChild className="rounded-full">
      <Link to="/prenota">{t("Rifai la prenotazione", "Book again")}</Link>
    </Button>
  );
}

function Contact() {
  const { t } = useI18n();
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-4 text-sm text-muted-foreground">
      <MessageCircle className="size-4" aria-hidden />
      {t("Serve aiuto?", "Need help?")}
      <a className="font-semibold underline" href={company.phoneHref}>
        {company.phone}
      </a>
      <a className="font-semibold underline" href={company.whatsapp} target="_blank" rel="noreferrer">
        WhatsApp
      </a>
      <a className="font-semibold underline" href={`mailto:${company.email}`}>
        {company.email}
      </a>
    </p>
  );
}
