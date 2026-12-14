import type { Lingua } from "./lingue";
import type { Testi } from "./risolvi";
import { caricaTesti } from "./testi.functions";

/**
 * Per i loader delle rotte: nel browser tiene in memoria i testi già scaricati (cambiare pagina nella stessa lingua
 * non rifà la richiesta); nel server la memoria è in dizionari.server.ts.
 */
const inMemoria = new Map<string, Promise<Testi>>();
export function testiDellaPagina(lingua: Lingua, chiavi: readonly string[]): Promise<Testi> {
  const fai = () => caricaTesti({ data: { lingua, chiavi: [...chiavi] } });
  if (typeof window === "undefined") return fai();
  const k = `${lingua}|${chiavi.join(",")}`;
  let p = inMemoria.get(k);
  if (!p) {
    p = fai().catch((e: unknown) => {
      inMemoria.delete(k);
      throw e;
    });
    inMemoria.set(k, p);
  }
  return p;
}
