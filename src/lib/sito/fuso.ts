/** Ora italiana → istante ISO, nel server e nel browser (le sedi sono in Italia, il visitatore può essere ovunque). */
/** "2026-10-15" + "10:00" ora italiana → istante ISO con fuso (legale o solare). */
export function romeToIso(date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (ms: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Rome",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date(ms))
        .map((p) => [p.type, p.value]),
    );
    const asUtc = Date.UTC(
      +parts["year"]!,
      +parts["month"]! - 1,
      +parts["day"]!,
      +parts["hour"]!,
      +parts["minute"]!,
    );
    return asUtc - ms;
  };
  const instant = guess - offsetAt(guess - offsetAt(guess));
  return new Date(instant).toISOString();
}
