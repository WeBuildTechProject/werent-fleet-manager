// Gestionale VERO in locale per le prove del sito: il codice dell'API di ..\werent-management-system su un database di prova
// suo (creato e buttato qui), con dati inventati. Niente .env, nessun servizio esterno: Stripe finto in memoria (quello dei
// test del gestionale), email trattenute in memoria, archivio dei file in una cartella temporanea.
//
// Di solito lo lancia scripts/prova-gestionale-vero.mjs. Da solo, dalla cartella del sito:
//   node ../werent-management-system/node_modules/tsx/dist/cli.mjs scripts/gestionale-vero.mts <file dello stato.json>
// Scrive nel file: le due chiavi API (vera e di prova), gli accessi dello staff e le porte. Porta 8097 l'API, 8098 il pannello:
//   GET  /posta?a=<email>              email partite (dopo aver svuotato la coda)
//   POST /paga {"sessione":"cs_…"}     il cliente paga sulla pagina finta di Stripe
//   POST /interruttore {"chiave","valore"}   impostazione del gestionale
//   POST /sql {"q":"select …"}         lettura o preparazione di casi particolari (solo questo database)
//   POST /stripe {"refundState":"pending"}   come risponde lo Stripe finto ai prossimi rimborsi
//   POST /evento {"type","object"}   avviso di Stripe (webhook), già verificato
//   POST /scaduti                      blocchi del sito scaduti, subito
//   POST /giro                         eventi, email e voci in Eccezioni subito, senza aspettare i lavori a tempo
//   POST /fine                         chiude tutto, cancella database e archivio
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const GEST = resolve(process.env["GESTIONALE"] ?? "../werent-management-system");
const USCITA = resolve(process.argv[2] ?? "prove-locali/gestionale-vero.json");
const PORTA = Number(process.env["PORTA_API"] ?? 8097);
const PANNELLO = Number(process.env["PORTA_PANNELLO"] ?? 8098);
const SITO = process.env["SITO_URL"] ?? "http://localhost:3097";
// Solo un database locale con questo nome: si cancella e si ricrea a ogni avvio.
const NOME = "werent_test_sito_vero";
const SERVER = process.env["PG_LOCALE"] ?? "postgres://werent:werent_dev@localhost:5432";
if (!["localhost", "127.0.0.1"].includes(new URL(SERVER).hostname)) throw new Error("Serve un PostgreSQL locale");
const URL_DB = `${SERVER}/${NOME}`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const carica = (p: string): Promise<any> => import(pathToFileURL(resolve(GEST, p)).href);
const dbp = await carica("packages/db/src/index.ts");
const { runMigrations } = await carica("packages/db/src/migrate.ts");
const { parseTariffWorkbook, applyTariffs } = await carica("packages/db/src/import/tariffe.ts");
const { buildApp } = await carica("packages/api/src/app.ts");
const { loadConfig } = await carica("packages/api/src/config.ts");
const { createStorage } = await carica("packages/api/src/services/storage.ts");
const { processEmailQueue } = await carica("packages/api/src/services/notify.ts");
const { FakeStripe } = await carica("packages/api/test/fake-stripe.ts");
const { hashPassword } = await carica("packages/api/src/auth/passwords.ts");
const { encrypt } = await carica("packages/api/src/crypto.ts");
const { newApiKey } = await carica("packages/api/src/routes/public-api.ts");
const { processDomainEvents } = await carica("packages/api/src/hub/events.ts");
const { hubEventHandlers } = await carica("packages/api/src/hub/service.ts");
const { handleStripeEvent } = await carica("packages/api/src/services/payments.ts");
const { expireWebHolds } = await carica("packages/api/src/services/web-bookings.ts");
const { syncExceptions } = await carica("packages/api/src/services/operations.ts");
const { Secret } = await carica("node_modules/otpauth/dist/otpauth.node.mjs");
const { createDb, schema: s, seedBase, seedDemo } = dbp;

/* ------------------------------------------------ database nuovo, dati di base, dati di prova, tariffari 2027 */
const radice = createDb(`${SERVER}/postgres`, { max: 1 });
await radice.sql.unsafe(`DROP DATABASE IF EXISTS ${NOME} WITH (FORCE)`);
await radice.sql.unsafe(`CREATE DATABASE ${NOME}`);
await runMigrations(URL_DB);
const { db, sql, close } = createDb(URL_DB);
await seedBase(db);
await seedDemo(db);
const libri = [];
for (const n of ["Cagliari", "Olbia", "Milano_Linate"]) libri.push(await parseTariffWorkbook(resolve(GEST, `data/tariffari-2027/WeRent_Tariffario_2027_${n}.xlsx`)));
await applyTariffs(db, libri, null);

const imposta = (key: string, value: unknown) => db.insert(s.appSettings).values({ key, value }).onConflictDoUpdate({ target: s.appSettings.key, set: { value } });
await imposta("web_bookings_enabled", true);
await imposta("public_site_url", SITO);
await imposta("site_test_email_allowlist", "staff.prova@example.com");

/* Quello che in sede fa l'Amministrazione prima di aprire il sito, con valori inventati: protezioni controllate, orari,
   un giorno di chiusura, modelli delle email approvati. */
const colonne = await sql.unsafe("select 1 from information_schema.columns where table_name = 'insurance_packages' and column_name = 'damage_deductible_tier1_cents'");
const chiusura = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
for (const q of [
  "update insurance_packages set to_verify = false, name_en = name_it",
  // (gestionale 1.0.271) Franchigie INVENTATE: senza tutte e quattro le caselle una protezione non si vende sul sito.
  ...(colonne.length ? ["update insurance_packages set damage_deductible_tier1_cents = 111100, damage_deductible_tier2_cents = 222200, theft_deductible_tier1_cents = 133300, theft_deductible_tier2_cents = 244400"] : []),
  "insert into branch_opening_hours (branch_id, weekday, opens_at, closes_at, kind) select b.id, d, '08:00', '20:00', 'ufficio' from branches b, generate_series(1, 7) d where b.code = 'CAG' or (b.code in ('LIN', 'OLB') and d < 7)",
  "update branches set after_hours_available = false where code = 'LIN'",
  "update vehicle_categories set min_driver_age = 23 where code = 'ECONOMY'",
  "update extras set min_charge_days = 3, max_per_rental_cents = 9000 where code = 'SEGGIOLINO_BAMBINI'",
  `insert into branch_special_days (branch_id, day, closed, note) select id, '${chiusura}', true, 'Chiusura di prova' from branches where code = 'CAG'`,
  "update message_template_versions v set status = 'approvata', approved_at = now() from message_templates t where t.id = v.template_id and t.key in ('codice_area_cliente', 'link_gestione_prenotazione')",
  "update message_templates t set current_version_id = v.id from message_template_versions v where v.template_id = t.id and t.key in ('codice_area_cliente', 'link_gestione_prenotazione')",
])
  await sql.unsafe(q);

// (gestionale 1.0.272) Condizioni, privacy e cookie del 16/12/2026 pubblicate adesso, come fanno i due script di deploy/dati.
const testi = await carica("packages/db/src/legal/testi-2026-12-16.ts").catch(() => ({}));
for (const t of Object.values(testi) as { code: string; version: string }[]) {
  const ora = { effectiveFrom: new Date().toISOString().slice(0, 10), publishedAt: new Date() };
  await db.insert(s.legalTexts).values({ ...t, ...ora }).onConflictDoNothing(); // già pubblicata dai dati di base: un testo pubblicato non si cambia
}

/* ------------------------------------------------ chiavi API e staff inventato */
const casuale = (n: number) => randomBytes(n).toString("base64url");
const chiave = async (name: string, sandbox: boolean) => {
  const k = newApiKey(casuale);
  await db.insert(s.apiClients).values({ name, keyPrefix: k.keyPrefix, keyHash: k.keyHash, siteUrl: null, sandbox });
  return k.key as string;
};
const APP_KEY = randomBytes(32).toString("base64");
const password = "Una-Password-Lunga-2027";
const segreto = new Secret({ size: 20 }).base32 as string;
const [u] = await db
  .insert(s.users)
  .values({ email: "admin.prova@example.com", fullName: "Amministrazione Prova", passwordHash: await hashPassword(password), mustChangePassword: false, totpSecretEncrypted: encrypt(segreto, APP_KEY), totpEnabledAt: new Date() })
  .returning();
await db.insert(s.userRoles).values([{ userId: u.id, role: "super_admin" }]);

/* ------------------------------------------------ API */
class StripeLocale extends FakeStripe {
  // L'indirizzo è quello vero di Stripe (il sito accetta solo quello): la prova lo ferma nel browser e non esce dal PC.
  async createCheckout(p: never) {
    const c = await super.createCheckout(p);
    ritorni.set(c.id, p as Record<string, unknown>);
    return { ...c, url: `https://checkout.stripe.com/c/pay/${c.id}` };
  }
}
const ritorni = new Map<string, Record<string, unknown>>();
const stripe = new StripeLocale();
const posta: { a: string; oggetto: string; testo: string; html: string }[] = [];
const mailer = {
  enabled: true,
  from: "noreply@example.com",
  redirectTo: null,
  async send(m: { to: string; subject: string; text: string; html: string }) {
    posta.push({ a: m.to, oggetto: m.subject, testo: m.text, html: m.html });
    return { messageId: `<${posta.length}@prova>` };
  },
};
const archivio = mkdtempSync(resolve(tmpdir(), "werent-sito-vero-"));
const config = loadConfig({ DATABASE_URL: URL_DB, APP_ENCRYPTION_KEY: APP_KEY, COOKIE_SECURE: "false", NODE_ENV: "development", STORAGE_DIR: archivio, PORT: String(PORTA), RATE_LIMIT_PER_MINUTE: "5000" });
const storage = createStorage(archivio);
const app = await buildApp({ db, config, logger: { level: "warn" }, gateway: stripe, mailer, storage });
await app.listen({ port: PORTA, host: "127.0.0.1" });

const giro = async () => {
  await processDomainEvents(db, hubEventHandlers(config.PUBLIC_BASE_URL));
  await syncExceptions(db);
  await processEmailQueue(db, mailer, storage);
};
const chiudi = async () => {
  await app.close();
  await close();
  await radice.sql.unsafe(`DROP DATABASE IF EXISTS ${NOME} WITH (FORCE)`);
  await radice.close();
  rmSync(archivio, { recursive: true, force: true });
};

createServer(async (req, res) => {
  const u = new URL(req.url ?? "/", "http://x");
  let testo = "";
  for await (const c of req) testo += c;
  const b = testo ? JSON.parse(testo) : {};
  const rispondi = (v: unknown, stato = 200) => res.writeHead(stato, { "content-type": "application/json" }).end(JSON.stringify(v));
  try {
    if (u.pathname === "/posta") {
      await processEmailQueue(db, mailer, storage);
      return rispondi(posta.filter((m) => !u.searchParams.get("a") || m.a === u.searchParams.get("a")));
    }
    if (u.pathname === "/paga") {
      stripe.complete(b.sessione);
      return rispondi(ritorni.get(b.sessione));
    }
    if (u.pathname === "/sessione") return rispondi(ritorni.get(u.searchParams.get("id") ?? "") ?? null);
    if (u.pathname === "/stripe") return rispondi(Object.assign(stripe, b) && { ok: true });
    if (u.pathname === "/evento") return rispondi(await handleStripeEvent(db, stripe, { id: `evt_${Date.now()}`, type: b.type, created: Math.floor(Date.now() / 1000), data: { object: b.object } }));
    if (u.pathname === "/scaduti") return rispondi(await expireWebHolds(db, stripe));
    if (u.pathname === "/interruttore") return rispondi({ ok: await imposta(b.chiave, b.valore).then(() => true) });
    if (u.pathname === "/sql") return rispondi(await sql.unsafe(b.q));
    if (u.pathname === "/giro") return rispondi({ ok: await giro().then(() => true) });
    if (u.pathname === "/fine") {
      await chiudi();
      rispondi({ ok: true });
      setTimeout(() => process.exit(0), 200);
      return;
    }
    rispondi({ error: "?" }, 404);
  } catch (e) {
    rispondi({ error: String(e) }, 500);
  }
}).listen(PANNELLO, "127.0.0.1");

const stato = { chiusura, api: `http://127.0.0.1:${PORTA}`, pannello: `http://127.0.0.1:${PANNELLO}`, sito: SITO, chiaveVera: await chiave("Sito di prova (vera)", false), chiaveProva: await chiave("Anteprima di prova", true), staff: { email: u.email, password, segreto } };
writeFileSync(USCITA, JSON.stringify(stato, null, 2));
console.log("gestionale vero pronto", stato.api);
