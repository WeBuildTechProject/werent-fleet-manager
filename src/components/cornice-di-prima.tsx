/**
 * Cornice delle pagine di prima (testata, piè, WhatsApp, avviso dei cookie, messaggi a comparsa). (audit del 15/12/2026)
 * Sta in un file a parte che src/routes/__root.tsx carica solo in quelle pagine: le pagine nuove hanno la loro cornice e
 * prima scaricavano anche questa.
 */
import type { ReactNode } from "react";

import { CookieBanner } from "@/components/cookie-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/ui/sonner";
import { WhatsappFab } from "@/components/whatsapp-fab";

export default function CorniceDiPrima({
  soloContenuto,
  cookie,
  children,
}: {
  soloContenuto: boolean;
  cookie: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {soloContenuto ? (
        // Area riservata, o landing page Google Ads: chrome minimo/proprio,
        // niente header/footer/nav del sito principale (vedi rispettivamente
        // AdminShell e components/landing/landing-chrome.tsx).
        children
      ) : (
        <div className="flex min-h-screen flex-col">
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      )}
      {soloContenuto ? null : <WhatsappFab />}
      {cookie ? <CookieBanner /> : null}
      <Toaster />
    </>
  );
}
