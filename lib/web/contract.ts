// Hợp đồng dữ liệu web → CRM. Dùng chung cho máy chủ và trình duyệt: chỉ phụ thuộc Zod.
import { z } from "zod";

export const sources = ["gertio", "romadio"] as const;
export type Source = (typeof sources)[number];
/** Tên miền được phép xuất hiện trong dossier_url của từng nguồn. */
export const sourceHosts: Record<Source, string[]> = {
  gertio: ["gertio.com", "www.gertio.com"],
  romadio: ["romadio.com", "www.romadio.com"],
};
export const purposes = ["contact", "drawing", "dealer_notice", "marketing"] as const;
export type Purpose = (typeof purposes)[number];
export const forms = [
  "contact",
  "sample_box",
  "showroom",
  "documents",
  "drawing_consult",
  "footer",
  "advice",
] as const;

const line = (max: number) => z.string().trim().min(1).max(max);
const code = line(80);
// Năm quá xa thì cơ sở dữ liệu không nhận, nên từ chối ngay ở đây.
const at = z.iso.datetime({ offset: true }).refine((v) => Date.parse(v) >= Date.UTC(2000, 0));
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const phone = z
  .string()
  .trim()
  .max(30)
  .refine((v) => /^\+?[\d\s().-]+$/.test(v) && v.replace(/\D/g, "").length >= 9);

export const consent = z.strictObject({
  purpose: z.enum(purposes),
  granted: z.boolean(),
  at,
  policy_version: code,
  notice_id: code,
});

const fileRef = z.strictObject({
  // Mã tham chiếu, không phải tệp hay URL.
  ref: line(120).refine((v) => !v.includes("://")),
  type: line(40),
  expires_at: at,
});

const lead = z
  .strictObject({
    submission_id: code,
    form: z.enum(forms),
    name: line(160),
    phone,
    email: z.email().max(254).optional(),
    province: line(80).optional(),
    message: z.string().trim().max(4000).optional(),
    party: z
      .enum([
        "homeowner",
        "architect",
        "interior_designer",
        "engineer",
        "contractor",
        "dealer",
        "other",
      ])
      .optional(),
    topic: code.optional(),
    building_type: code.optional(),
    door_interest: code.optional(),
    systems: z.array(z.enum(["R", "M", "L", "F", "B", "D"])).max(6).optional(),
    best_time: z.enum(["any", "morning", "afternoon", "evening"]).optional(),
    visit_date: z.iso.date().optional(),
    visit_slot: z.enum(["morning", "afternoon"]).optional(),
    visitors: z.number().int().min(1).max(100).optional(),
    project_name: line(200).optional(),
    est_area_m2: z.number().positive().max(1e6).optional(),
    file_ref: fileRef.optional(),
    // Chỉ giữ đường dẫn: tham số và neo bị bỏ.
    page: z
      .string()
      .max(500)
      .transform((v) => v.split(/[?#]/)[0])
      .optional(),
    lang: line(10).optional(),
    utm_source: line(100).optional(),
    utm_medium: line(100).optional(),
    utm_campaign: line(100).optional(),
    consent,
  })
  .superRefine((d, ctx) => {
    if (d.form === "showroom")
      for (const key of ["visit_date", "visit_slot", "visitors"] as const)
        if (d[key] === undefined)
          ctx.addIssue({ code: "custom", path: [key], message: "required" });
    if (d.form === "footer" && d.consent.purpose !== "contact")
      ctx.addIssue({
        code: "custom",
        path: ["consent", "purpose"],
        message: "contact_only",
      });
  });

const dealerRequest = z.strictObject({
  request_id: code,
  company_name: line(200),
  contact_name: line(160),
  phone,
  email: z.email().max(254),
  note: z.string().trim().max(2000).optional(),
  sale_email: z.email().max(254).optional(),
  consent,
});

const dossier = z.strictObject({
  dossier_code: code,
  dealer_ref: code,
  // Chuỗi tự do có chủ ý: giá trị lạ phải vào hàng chờ, không bị từ chối.
  stage: code,
  est_value_vnd: money.nullable(),
  updated_at: at,
  revision: z.number().int().positive().max(2147483646),
  dossier_url: z.url({ protocol: /^https$/ }).max(500),
  project_name: line(200).optional(),
  province: line(80).optional(),
  brand: line(80).optional(),
  product_groups: z.array(code).max(20).optional(),
  deliverables: z.array(z.enum(["drawing", "quote", "fabrication"])).max(3).optional(),
  approach: z.enum(["as_submitted", "propose"]).optional(),
  pending_approvals: z.number().int().nonnegative().max(1000).optional(),
});

const consentChange = z
  .strictObject({
    submission_id: code.optional(),
    dealer_ref: code.optional(),
    purpose: z.enum(purposes),
    granted: z.boolean(),
  })
  .refine((d) => !!d.submission_id !== !!d.dealer_ref);

const frame = { schema: z.literal("1"), event_id: z.uuid(), occurred_at: at };
export const eventSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...frame, type: z.literal("lead.submitted"), data: lead }),
  z.strictObject({ ...frame, type: z.literal("dealer.requested"), data: dealerRequest }),
  z.strictObject({ ...frame, type: z.literal("dossier.upserted"), data: dossier }),
  z.strictObject({ ...frame, type: z.literal("consent.changed"), data: consentChange }),
]);
export type WebEvent = z.infer<typeof eventSchema>;
export type Lead = z.infer<typeof lead>;
export type Dossier = z.infer<typeof dossier>;

/** Đưa số Việt Nam về dạng 0xxxxxxxxx. Bản gốc do nơi gọi giữ riêng. */
export function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+") && !digits.startsWith("84")) return "+" + digits;
  // "+84 (0) 900…": bỏ số 0 viết thừa sau mã nước.
  const local = (rest: string) => "0" + rest.replace(/^0+/, "");
  if (digits.startsWith("0084")) return local(digits.slice(4));
  if (digits.startsWith("84") && digits.length >= 11) return local(digits.slice(2));
  return digits;
}

/** Đọc JSON và bỏ những ký tự PostgreSQL không lưu được: NUL và nửa ký tự emoji do web cắt chuỗi. */
export const parseBody = (text: string): unknown =>
  JSON.parse(text, (_, v) =>
    typeof v === "string" ? v.replaceAll("\0", "").replace(/\p{Surrogate}/gu, "\uFFFD") : v,
  );
