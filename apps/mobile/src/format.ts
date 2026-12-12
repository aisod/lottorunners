export const digitsOnly = (raw: string) => raw.replace(/\D/g, "");
export function toNamibiaE164(raw: string): string | null {
  const digits = digitsOnly(raw).replace(/^(264|0)/, "");
  return /^8[156]\d{7}$/.test(digits) ? "+264" + digits : null;
}
export function maskedSuffix(raw: string) {
  const digits = digitsOnly(raw);
  return digits.length >= 4 ? "•••• " + digits.slice(-4) : "Unspecified";
}
