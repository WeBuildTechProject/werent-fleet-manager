import { describe, expect, it } from "vitest";

import { percorsoPrivato } from "./percorsi-privati";

describe("percorsi privati (noindex e no-store dal Worker)", () => {
  it("area cliente, accesso, check-in e prenotazione in tutte le lingue", () => {
    for (const p of ["/accedi", "/en/accedi", "/area", "/ar/area/prenotazioni", "/area-riservata", "/registrati", "/checkin/WR-1", "/de/gestisci", "/prenotazione/WR-1", "/prenota/auto", "/zh/prenota/dati", "/_serverFn/abc"])
      expect(percorsoPrivato(p), p).toBe(true);
  });
  it("le pagine pubbliche restano indicizzabili, anche la vecchia /prenota", () => {
    for (const p of ["/", "/en", "/furgoni", "/sedi/cag", "/aziende", "/aiuto", "/prenota", "/areale", "/area-clienti"]) expect(percorsoPrivato(p), p).toBe(false);
  });
});
