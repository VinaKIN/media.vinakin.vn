import { z } from "zod";
import { draftFields } from "./assistant";
import { normalizeHeader, phoneKey, restrictedHeader } from "./intake";

export type Suggestion = {
  key: string;
  value: string;
  line: number;
  conflict: boolean;
  inferred: boolean;
};
const translations: Record<string, string> = {
  phone: "Điện thoại",
  mobile: "Điện thoại",
  tel: "Điện thoại",
  name: "Họ tên",
  skills: "Kỹ năng chuyên môn",
  address: "Địa chỉ liên hệ",
  experience: "Kinh nghiệm",
  education: "Học vấn",
  position: "Vị trí ứng tuyển",
  dob: "Ngày sinh",
  "ho ten": "Họ tên",
  "dien thoai": "Điện thoại",
};
const privateLabel = (v: string) =>
  restrictedHeader(v) ||
  /nguoi than|nguoi gioi thieu|khan cap|cong ty|co quan|ngan hang|tai khoan|mat khau|passport|bank|salary|password|references?|emergency|national id|so the|ho chieu|api key|token|tax id/.test(
    normalizeHeader(v),
  );

function clean(k: string, v: string) {
  if (
    v.length > 100 ||
    privateLabel(v) ||
    /[<>]|^[-=@]/.test(v) ||
    Array.from(v).some((c) => c.charCodeAt(0) < 32)
  )
    return;
  if (k === "phone") {
    const phone = phoneKey(v);
    return /^0[1-9]\d{8,9}$/.test(phone) ? phone : undefined;
  }
  if (k === "personalEmail")
    return z.email().safeParse(v).success ? v.toLowerCase() : undefined;
  if (k === "birthday" || k === "appliedOn") {
    const m = v.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    const date = m
      ? [m[3], m[2].padStart(2, "0"), m[1].padStart(2, "0")].join("-")
      : v;
    return z.iso.date().safeParse(date).success ? date : undefined;
  }
  if (/@|(?:\d[ .-]?){8,}/.test(v)) return;
  if (k === "name" && !/^[\p{L}\p{M} .'-]{2,90}$/u.test(v)) return;
  return v;
}
// CV chỉ là dữ liệu. Giữ nhiều phương án cho cùng một trường để người nhập tự chọn.
export function reviewDraft(raw: string): Suggestion[] {
  const items: Suggestion[] = [];
  const lines = raw
    .slice(0, 16000)
    .split(/\r?\n/)
    .map((s) => s.trim());
  for (let i = 0; i < lines.length && items.length < 40; i++) {
    const line = lines[i];
    if (!line) continue;
    if (
      /^(nguoi tham chieu|tham chieu|references?|lien he khan cap|emergency contact)\s*:?$/.test(
        normalizeHeader(line),
      )
    )
      break;
    if (privateLabel(line)) {
      if (
        !/[:·\t]\s*\S/.test(line) &&
        lines[i + 1] &&
        !/[:·\t]/.test(lines[i + 1])
      )
        i++;
      continue;
    }
    const match = line.match(/^([^:·\t]{1,60})[:·\t]\s*(.*)$/u);
    const n = i + 1;
    let label = match?.[1] || "",
      value = match?.[2] || "";
    if (match && !value && lines[i + 1] && !/[:·\t]/.test(lines[i + 1]))
      value = lines[++i];
    if (!match) {
      if (z.email().safeParse(line).success) label = "email";
      else if (/^(\+84|0)[0-9 .()-]+$/.test(line)) label = "phone";
      else continue;
      value = line;
    }
    const normalized = normalizeHeader(label);
    const pair = draftFields(
      (Object.hasOwn(translations, normalized)
        ? translations[normalized]
        : label) +
        ": " +
        value,
    )[0];
    if (!pair) continue;
    const [key, v] = pair;
    const valid = clean(key, v);
    if (!valid || items.some((x) => x.key === key && x.value === valid))
      continue;
    items.push({
      key,
      value: valid,
      line: n,
      conflict: false,
      inferred: !match || i + 1 !== n,
    });
  }
  return items.map((x) => ({
    ...x,
    conflict: items.some((y) => y.key === x.key && y.value !== x.value),
  }));
}
