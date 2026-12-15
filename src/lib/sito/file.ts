/**
 * (gestionale 1.0.259, API-SITO §3quinquies punti 6 e 9) Foto e scansioni di patente e documento: JPEG, PNG o PDF, al
 * massimo 10 MB. Il gestionale riconosce il tipo dal contenuto; il sito fa lo stesso controllo prima di mandare il file,
 * così un file sbagliato non parte nemmeno (nel browser) e non arriva al gestionale (nel server).
 */
export const MAX_FILE = 10 * 1024 * 1024;
export const TIPI_FILE = ["image/jpeg", "image/png", "application/pdf"] as const;
export type TipoFile = (typeof TIPI_FILE)[number];
/** Per l'attributo `accept` del campo file. */
export const ACCEPT_FILE = ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf";

/** Tipo dai primi byte (JPEG FF D8 FF, PNG 89 50 4E 47 0D 0A 1A 0A, PDF «%PDF-»); null = non ammesso. */
export function tipoDaContenuto(b: Uint8Array): TipoFile | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x)) return "image/png";
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return "application/pdf";
  return null;
}

/** Controllo prima dell'invio: dimensione e tipo. */
export function problemaFile(b: Uint8Array): "file_too_large" | "invalid_file_type" | null {
  if (b.length > MAX_FILE) return "file_too_large";
  if (b.length === 0 || !tipoDaContenuto(b)) return "invalid_file_type";
  return null;
}
