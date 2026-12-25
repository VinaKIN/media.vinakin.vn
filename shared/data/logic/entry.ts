// What people type or paste into a box, turned into what is stored.
import { wordKey } from "../../../modules/settings/logic/lists";
import { phoneKey } from "./twins";

const dots = (digits: string) =>
  digits.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+$)/g, ".");
// While typing every separator is only decoration.
export const typedMoney = (text: string) =>
  dots(text.replace(/\D/g, "").slice(0, 15));
// A pasted "1.200.000,00 đ" also carries decimals; đồng has none.
export function pastedMoney(text: string) {
  const v = text.replace(/[^\d.,]/g, "").replace(/^[.,]+|[.,]+$/g, "");
  const cut = /^(.*\d)([.,])(\d{1,2})$/.exec(v);
  const marks = v.match(/[.,]/g) ?? [];
  const decimals =
    cut && (marks.length === 1 || marks.at(-1) !== marks[marks.length - 2]);
  return typedMoney(decimals ? cut[1] : v);
}
export const plainMoney = (shown: string) => shown.replace(/\D/g, "");

// Ten-digit numbers read the same everywhere; others stay as they were typed.
export function tidyPhone(text: string) {
  const v = text.trim(),
    key = phoneKey(v);
  return /^0\d{9}$/.test(key) && /^[\d\s.()+-]+$/.test(v)
    ? key.slice(0, 4) + " " + key.slice(4, 7) + " " + key.slice(7)
    : v;
}

export type Choice = string | readonly [value: string, label: string];
export type Indexed = { v: string; text: string; key: string; digits: string };
export const indexChoices = (options: readonly Choice[]): Indexed[] =>
  options.map((o) => {
    const [v, text] = typeof o === "string" ? [o, o] : o;
    return {
      v,
      text,
      key: wordKey(text + " " + v),
      digits: text.replace(/\D/g, ""),
    };
  });
// Every word somewhere in the line, or a run of digits of a phone or tax code.
export function searchChoices(all: Indexed[], typed: string) {
  const words = wordKey(typed).split(" ").filter(Boolean);
  if (!words.length) return all;
  const digits = /^[\d\s.()+-]+$/.test(typed) ? phoneKey(typed) : "";
  return all.filter(
    (o) =>
      words.every((w) => o.key.includes(w)) ||
      (digits.length > 3 && o.digits.includes(digits)),
  );
}

// One line out of street, ward and province, without saying a part twice.
export function fullAddress(
  street = "",
  ward: string | undefined = "",
  city: string | undefined = "",
) {
  const said = wordKey(street);
  return [
    street.trim(),
    ...[ward, city].filter((x) => x && !said.includes(wordKey(x))),
  ]
    .filter(Boolean)
    .join(", ");
}
