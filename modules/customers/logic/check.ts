import { z } from "zod";
import { normalizePhone } from "../../../lib/web/contract";
import { fields, fold, labels, maxRows, type Field, type InputRow } from "./template";

const cell = z
  .string()
  .max(4000)
  .refine((s) => !s.includes("\0"))
  .trim()
  .normalize();
const entry = z
  .object({
    line: z.number().int().min(2).max(1048576),
    ...(Object.fromEntries(fields.map((k) => [k, cell])) as Record<Field, typeof cell>),
  })
  .strict();
export const request = z
  .object({
    op: z.enum(["preview", "commit", "report", "reviewFile", "reopen"]),
    rows: z
      .array(entry)
      .min(1)
      .max(maxRows)
      .refine((rows) => new Set(rows.map((r) => r.line)).size === rows.length),
    receipt: z.uuid().optional(),
    previous: z
      .array(
        z
          .object({
            line: z.number().int(),
            status: z.enum(["valid", "duplicate", "possible", "error"]),
            reasons: z.array(z.string().max(500)).max(40),
          })
          .strict(),
      )
      .max(maxRows)
      .optional(),
    ticket: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();

const limits: Record<Field, number> = {
  id: 80,
  name: 160,
  phone: 60,
  email: 254,
  taxId: 20,
  city: 80,
  source: 120,
  group: 100,
  address: 400,
  note: 500,
  contact: 160,
  interest: 200,
  rep: 80,
};
export const statuses = { valid: "Hợp lệ", duplicate: "Trùng", possible: "Nghi trùng", error: "Lỗi" };
export type Status = keyof typeof statuses;
export type Outcome = { line: number; status: Status; reasons: string[] };
export type Review = { ticket: string; results: Outcome[] };
export type Directory = {
  total: number;
  next: string | null;
  create: boolean;
  report: boolean;
  holders: { actor: string; label: string | null }[];
  customers: {
    id: string;
    name: string;
    code: string | null;
    phone: string | null;
    city: string | null;
    segment: string | null;
    contact: string | null;
    interest: string | null;
  }[];
};
type Key = "id" | "phone" | "email" | "taxId" | "name";
export type Hit = { line: number; field: Key };
/** Tên hiển thị của Sale. Hai người trùng tên thì không biết giao cho ai, nên không nhận theo tên. */
const spoken = (name: string) => name.normalize().trim().replace(/\s+/g, " ").toLowerCase();
export function holderNames(staff: { actor: string; label: string | null }[]) {
  const names = new Map<string, string>(),
    shared = new Set<string>();
  for (const { actor, label } of staff) {
    const name = label && spoken(label);
    if (!name) continue;
    if (names.has(name)) shared.add(name);
    names.set(name, actor);
  }
  for (const name of shared) names.delete(name);
  return names;
}
export function prepare(
  rows: InputRow[],
  actor: string,
  team: Set<string>,
  names: ReadonlyMap<string, string> = new Map(),
) {
  return rows.map((r) => {
    const problems: string[] = [];
    for (const key of fields) {
      if (r[key].length > limits[key]) problems.push(labels[key] + " quá " + limits[key] + " ký tự");
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(r[key]))
        problems.push(labels[key] + " chứa ký tự không hợp lệ");
    }
    if (!r.id || !r.name) problems.push("Thiếu mã hoặc tên khách");
    const tel = normalizePhone(r.phone),
      email = r.email.toLowerCase(),
      taxId = r.taxId.replace(/[-\s]/g, "");
    if (r.phone && (!/^\+?[\d ()\-.]+$/.test(r.phone) || !/^(0\d{8,10}|\+[1-9]\d{7,14})$/.test(tel)))
      problems.push("Kiểm tra đầu số điện thoại");
    if (email && !z.email().safeParse(email).success) problems.push("Email sai định dạng");
    if (r.taxId && !/^\d{10}(\d{3})?$/.test(taxId)) problems.push("Mã số thuế cần 10 hoặc 13 chữ số");
    const owner = names.get(spoken(r.rep)) || r.rep.toLowerCase() || actor;
    if (owner !== actor && !team.has(owner)) problems.push("Phụ trách sai hoặc ngoài đội");
    const keys = { id: r.id.replace(/\s+/g, "").toLowerCase(), phone: tel, email, taxId, name: fold(r.name) };
    return { ...r, tel, email, taxId, owner, keys, problems };
  });
}
export function classify(rows: ReturnType<typeof prepare>, hits: Hit[]): Outcome[] {
  const known = new Map<number, Set<Key>>();
  for (const { line, field } of hits) {
    const group = known.get(line) ?? new Set<Key>();
    group.add(field);
    known.set(line, group);
  }
  const index = new Map<string, number[]>();
  const keys = ["id", "phone", "email", "taxId", "name"] as const;
  for (const row of rows)
    for (const key of keys) {
      const value = row.keys[key];
      if (!value) continue;
      const token = key + "=" + value;
      const lines = index.get(token) ?? [];
      lines.push(row.line);
      index.set(token, lines);
    }
  return rows.map((row) => {
    const reasons = [...row.problems];
    let exact = false,
      possible = false;
    for (const k of keys) {
      const current = row.keys[k];
      if (!current) continue;
      const other = index.get(k + "=" + current) ?? [],
        stored = known.get(row.line)?.has(k);
      if (other.length < 2 && !stored) continue;
      if (k === "name") possible = true;
      else exact = true;
      if (other.length > 1) {
        const refs = other
          .slice(0, 5)
          .filter((x) => x !== row.line)
          .slice(0, 4);
        reasons.push(
          labels[k] + " giống dòng " + refs.join(", ") + (other.length - 1 > refs.length ? "…" : ""),
        );
      }
      if (stored) reasons.push(labels[k] + " đã có trong CRM");
    }
    return {
      line: row.line,
      status: row.problems.length ? "error" : exact ? "duplicate" : possible ? "possible" : "valid",
      reasons,
    };
  });
}
