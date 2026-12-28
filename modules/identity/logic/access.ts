export function phoneLink(origin?: string) {
  if (!origin) return;
  const url = URL.parse(origin);
  if (url?.protocol !== "https:" || url.origin !== origin) return;
  const entry = origin + "/dang-nhap";
  if (entry.length <= 213) return entry;
}

export const codeDigits = (value: string) =>
  value.replace(/\D/g, "").slice(0, 6);

export function maskAddress(value: string) {
  const [name, host] = value.split("@");
  return (
    name.slice(0, 2) + "•".repeat(Math.max(2, name.length - 2)) + "@" + host
  );
}

export type SampleCode = { digits: string; expires: number };
export function checkSample(sample: SampleCode, input: string, now: number) {
  if (now >= sample.expires) return "expired";
  if (!/^\d{6}$/.test(input)) return "incomplete";
  return input === sample.digits ? "ok" : "wrong";
}
