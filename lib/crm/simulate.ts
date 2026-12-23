// Sample messages for the "Kết nối web" screen. They go through the same rules
// as real ones; nothing is sent or received over the network.
import { list, type DB, type Row } from "./sales-model";
import { ensure } from "./sales-calc";
import type { Source } from "../web/contract";
import { stages } from "../web/rules";
import { sourceNames } from "./web-view";

export const samples = [
  "Khách gửi biểu mẫu",
  "Đại lý xin tài khoản",
  "Hồ sơ mới",
  "Hồ sơ đổi giai đoạn",
  "Khách rút đồng ý",
  "Gửi trùng",
  "Đến muộn",
  "Dữ liệu sai",
  "Đại lý chưa gắn",
] as const;
export type Sample = (typeof samples)[number];

export function sampleEvent(
  db: DB,
  source: Source,
  sample: Sample,
  now: string,
): Partial<Row> {
  const events = list(db, "event"),
    n = events.length + 1,
    name = sourceNames[source],
    site = source === "romadio" ? "khu-vuc-dai-ly/ho-so/" : "ho-so/";
  const wrap = (type: string, data: unknown) => ({
    schema: "1",
    event_id: "0b7c1f5e-6c1d-4a53-9d0f-" + n.toString(16).padStart(12, "0"),
    type,
    occurred_at: now,
    data,
  });
  const send = (body: unknown): Partial<Row> => ({
    kind: "event",
    event: {
      source,
      uuid: "",
      type: "",
      occurred: now,
      received: now,
      result: "Đã nhận",
      code: "",
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
  });
  const consent = {
    purpose: "contact",
    granted: true,
    at: now,
    policy_version: "1",
    notice_id: "mau-1",
  };
  const lead = {
    submission_id: "MP-" + n,
    form: source === "gertio" ? "sample_box" : "advice",
    name: "Khách mô phỏng " + n,
    phone: "0900 000 " + (700 + (n % 200)),
    province: ["Hà Nội", "Đà Nẵng", "TP.HCM"][n % 3],
    message: "Cần tư vấn cửa trượt.",
    consent,
  };
  const dossier = (
    code: string,
    dealer: string,
    stage: string,
    revision: number,
  ) =>
    wrap("dossier.upserted", {
      dossier_code: code,
      dealer_ref: dealer,
      stage,
      est_value_vnd: 180_000_000,
      updated_at: now,
      revision,
      dossier_url: "https://" + source + ".com/" + site + code,
    });
  const known = list(db, "dossier").filter(
      (d) => d.dossier!.source === source && d.status === "Đã gắn",
    ),
    last = known.find((d) => !["done", "failed"].includes(d.dossier!.stage));
  const dealer = list(db, "customer")
    .flatMap((c) => c.dealer?.accounts ?? [])
    .find((a) => a.source === source);
  if (sample === "Khách gửi biểu mẫu")
    return send(wrap("lead.submitted", lead));
  if (sample === "Đại lý xin tài khoản")
    return send(
      wrap("dealer.requested", {
        request_id: "MP-YC-" + n,
        company_name: "Đại lý mô phỏng " + n,
        contact_name: "Người đại diện " + n,
        phone: "0900 000 " + (700 + (n % 200)),
        email: "mophong" + n + "@example.test",
        consent,
      }),
    );
  if (sample === "Hồ sơ mới") {
    ensure(dealer, "Chưa có đại lý nào gắn tài khoản " + name + ".");
    return send(dossier("MP-HS-" + n, dealer.ref, "intake", 1));
  }
  if (sample === "Đại lý chưa gắn")
    return send(dossier("MP-HS-" + n, "tai-khoan-la-" + n, "intake", 1));
  if (sample === "Dữ liệu sai")
    return send(wrap("lead.submitted", { ...lead, phone: "không phải số" }));
  if (sample === "Gửi trùng") {
    const old = events
      .filter((e) => e.event!.source === source && e.event!.body)
      .at(-1);
    ensure(old, "Gửi một sự kiện trước đã.");
    return send(old.event!.body);
  }
  if (sample === "Khách rút đồng ý") {
    const person = list(db, "lead")
      .filter((r) => r.active && r.web?.source === source)
      .at(-1);
    ensure(person, "Chưa có khách nào từ " + name + ".");
    return send(
      wrap("consent.changed", {
        submission_id: person.web!.submission,
        purpose: "contact",
        granted: false,
      }),
    );
  }
  ensure(last, "Chưa có hồ sơ nào từ " + name + ".");
  const d = last.dossier!,
    i = stages.findIndex((s) => s.id === d.stage);
  return send(
    sample === "Đến muộn"
      ? dossier(d.code, d.dealer, d.raw, d.revision)
      : dossier(d.code, d.dealer, stages[i + 1].id, d.revision + 1),
  );
}
