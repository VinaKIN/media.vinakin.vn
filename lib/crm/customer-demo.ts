import { z } from "zod";
import { customers, type DemoTable, type TableRow } from "./presentation";

// This browser-only demo never writes to the CRM API or the presentation dataset.
export const customerKey = "vk.crm.demo.customers.v1";
const short = z.string().trim().max(120, "Tối đa 120 ký tự.").default("");
const fields = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nhập tên khách hàng.")
    .max(160, "Tên quá dài."),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine(
      (value) =>
        !value ||
        (/^\+?[\d ().-]+$/.test(value) &&
          /^\d{8,15}$/.test(value.replace(/\D/g, ""))),
      "Nhập số điện thoại từ 8 đến 15 chữ số.",
    )
    .default(""),
  email: z
    .string()
    .trim()
    .max(254)
    .refine(
      (value) => !value || z.email().safeParse(value).success,
      "Kiểm tra lại địa chỉ email.",
    )
    .default(""),
  contact: short,
  role: short,
  city: short,
  address: z.string().trim().max(250).default(""),
  type: short,
  rep: short,
  source: short,
  taxId: z.string().trim().max(30).default(""),
  notes: z.string().trim().max(1000).default(""),
});
export type CustomerInput = z.infer<typeof fields>;
const customer = fields.extend({ code: z.string().regex(/^KH-\d+$/) });
export type LocalCustomer = z.infer<typeof customer>;
const initialCode =
  Math.max(...customers.map((c) => Number(c.code.slice(3)))) + 1;
const directory = z
  .object({
    next: z.number().int().min(initialCode),
    rows: z.array(customer),
  })
  .refine(({ rows, next }) => {
    const ids = rows.map((r) => Number(r.code.slice(3)));
    return (
      new Set(ids).size === ids.length &&
      ids.every((n) => n >= initialCode && n < next)
    );
  });
export type Directory = z.infer<typeof directory>;
export function decodeDirectory(raw: string | null): Directory | undefined {
  if (raw === null) return { next: initialCode, rows: [] };
  try {
    return directory.safeParse(JSON.parse(raw)).data;
  } catch {
    return undefined;
  }
}

export function writeDirectory(
  storage: Pick<Storage, "getItem" | "setItem">,
  before: string | null,
  next: Directory,
) {
  if (storage.getItem(customerKey) !== before) {
    throw new Error("changed");
  }
  storage.setItem(customerKey, JSON.stringify(directory.parse(next)));
}

export function parseCustomer(value: unknown) {
  return fields.safeParse(value);
}

export const pasteColumns = [
  "Tên khách hàng",
  "Điện thoại",
  "Người liên hệ",
  "Email",
  "Tỉnh/thành",
  "Nguồn",
];
export function parseSheet(text: string) {
  const entries: CustomerInput[] = [];
  const errors: string[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const cols = line.split("\t").map((v) => v.trim());
    if (
      i === 0 &&
      cols.length > 1 &&
      cols.every((c, k) => c === pasteColumns[k])
    )
      continue;
    if (entries.length + errors.length >= 100) {
      errors.push("Mỗi lần dán tối đa 100 khách hàng.");
      break;
    }
    if (cols.length > pasteColumns.length || line.includes('"')) {
      errors.push(
        "Dòng " +
          (i + 1) +
          " · Chỉ dán tối đa 6 cột, không có dấu ngoặc kép hoặc ô nhiều dòng.",
      );
      continue;
    }
    const [name, phone, contact, email, city, source] = cols;
    const result = parseCustomer({ name, phone, contact, email, city, source });
    if (result.success) entries.push(result.data);
    else
      errors.push("Dòng " + (i + 1) + " · " + result.error.issues[0].message);
  }
  return { entries, errors };
}

export function searchKey(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replace(/\s+/g, " ")
    .trim();
}
const digits = (value: string) =>
  value.replace(/\D/g, "").replace(/^84(?=\d{9,10}$)/, "0");

export function duplicateCodes(
  data: Directory,
  entries: CustomerInput[],
  editCode?: string,
) {
  const seen = new Map<string, string>();
  const matches = new Set<string>();
  function inspect(
    input: Partial<CustomerInput>,
    code: string,
    check: boolean,
  ) {
    const keys = [
      input.name && "name:" + searchKey(input.name),
      input.phone && "phone:" + digits(input.phone),
      input.email && "email:" + input.email.toLowerCase(),
      input.taxId && "tax:" + input.taxId.replace(/[ -]/g, ""),
    ];
    for (const key of keys) {
      if (!key) continue;
      const previous = seen.get(key);
      if (check && previous) matches.add(previous);
      else seen.set(key, code);
    }
  }
  for (const row of [...customers, ...data.rows]) {
    if (row.code !== editCode) inspect(row, row.code, false);
  }
  entries.forEach((row, i) =>
    inspect(row, "khách thứ " + (i + 1) + " trong lần dán", true),
  );
  return Array.from(matches);
}

export function saveEntries(
  data: Directory,
  entries: CustomerInput[],
  editCode?: string,
): Directory {
  if (!entries.length) throw new Error("empty");
  if (editCode) {
    if (entries.length !== 1 || !data.rows.some((r) => r.code === editCode))
      throw new Error("missing");
    return {
      ...data,
      rows: data.rows.map((r) =>
        r.code === editCode ? { ...entries[0], code: editCode } : r,
      ),
    };
  }
  const added = entries.map((entry, i) => ({
    ...entry,
    code: "KH-" + (data.next + i),
  }));
  return { next: data.next + added.length, rows: [...added, ...data.rows] };
}

export function hasContact(c: LocalCustomer) {
  return Boolean(c.contact || c.email || c.phone);
}

export function directoryTable(
  base: DemoTable,
  data: Directory,
  contacts: boolean,
): DemoTable {
  const extra: TableRow[] = data.rows
    .filter((c) => !contacts || hasContact(c))
    .map((c) => ({
      localCode: c.code,
      cells: contacts
        ? [c.contact || c.name, c.name, c.role || "—", c.rep || "Chưa giao"]
        : [
            c.name,
            c.type || "Chưa phân nhóm",
            c.city || "—",
            c.source || "—",
            c.rep || "Chưa giao",
          ],
      caption: [c.code, c.phone || c.email].filter(Boolean).join(" · "),
      search: [
        c.code,
        c.contact,
        c.email,
        c.phone,
        digits(c.phone),
        c.taxId,
        c.address,
      ].join(" "),
      more: c.notes,
    }));
  return { ...base, rows: [...extra, ...base.rows] };
}
