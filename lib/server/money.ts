/**
 * Strict integer kobo helpers. All money in Tare Pay backend & database
 * is represented as integer kobo (1 NGN = 100 kobo) to eliminate float drift.
 */
export function koboToNairaString(kobo: number | bigint): string {
  const value = typeof kobo === "bigint" ? Number(kobo) : kobo;
  return (value / 100).toFixed(2);
}

export function formatKoboAsNaira(kobo: number | bigint): string {
  const value = typeof kobo === "bigint" ? Number(kobo) : kobo;
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100);
}

export function nairaToKoboStrict(naira: number): number {
  if (!Number.isFinite(naira) || naira <= 0) {
    throw new Error("Amount in NGN must be a positive finite number.");
  }
  const scaled = Math.round(naira * 100);
  if (Math.abs(scaled / 100 - naira) > 1e-6) {
    throw new Error("Amount cannot have more than 2 decimal places.");
  }
  return scaled;
}

export function maskIdentifier(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 6) return "******";
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}
