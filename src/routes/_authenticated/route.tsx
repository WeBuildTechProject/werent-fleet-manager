import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { PAGINE_DI_PRIMA_CHIUSE } from "@/lib/site-mode";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    if (PAGINE_DI_PRIMA_CHIUSE) throw redirect({ to: "/" });
    // Caricata solo qui: questa parte della rotta sta nel pacchetto di tutte le pagine (audit del 15/12/2026).
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
