import type { DB, Row } from "./sales-model";
import { days, resolveCustomer } from "./sales-calc";
import { searchKey } from "./customer-demo";
import { brandsOf, lockedSku, quickSource, related } from "./relations-model";

export const routes = {
  customer: "crm-customers",
  contact: "crm-contacts",
  deal: "crm-deals",
  quote: "crm-quotes",
  order: "crm-orders",
  activity: "crm-activities",
} as const;
export type RelationKind = keyof typeof routes;
export const isRelation = (r?: Row): r is Row & { kind: RelationKind } =>
  !!r && Object.hasOwn(routes, r.kind);
export const kindFor = (slug: string) =>
  (Object.keys(routes) as RelationKind[]).find((k) => routes[k] === slug);
export const names = {
  customer: "Khách hàng",
  contact: "Liên hệ",
  deal: "Cơ hội",
  quote: "Báo giá",
  order: "Đơn hàng",
  activity: "Hoạt động",
};
export type CrmTag = {
  id: string;
  group: "segment" | "brand" | "lineage" | "sla";
  label: string;
  code: string;
  targetHash: string;
  entityId: string;
  inheritedFrom?: string;
  readOnly: boolean;
  severity?: "info" | "warning" | "critical";
  action_hint?: string;
};
export const norm = (s: string) =>
  searchKey(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
export const alias = (s: string) => norm(s).replace(/-/g, "");
export function findCode(db: DB, code: string) {
  if (Object.hasOwn(db, code)) return db[code];
  return code
    ? Object.values(db).find((x) => alias(x.id) === alias(code))
    : undefined;
}
export const splitTags = (value?: string) =>
  value?.split(",").filter(Boolean) ?? [];
export function matchesTags(tags: CrmTag[], ids: string[]) {
  const groups = new Set(ids.map((s) => s.split(".")[0]));
  return [...groups].every((g) =>
    tags.some((t) => t.group === g && ids.includes(t.id)),
  );
}
const displayBrand: Record<string, string> = {
  ROMADIO: "Romadio",
  CMECH: "Cmech",
  PONZIO: "Ponzio",
  "VINAKIN DOOR": "VinaKIN DOOR",
};
const segments: Record<string, string> = {
  "Nhà thầu": "Thầu nhôm kính",
  "Chủ đầu tư": "Chủ đầu tư / Chủ nhà",
};
const sourceLabels = new Map([
  [quickSource, "Tạo nhanh từ cơ hội"],
  ["Zalo cá nhân", "Zalo cá nhân (Chưa xác thực)"],
]);
// Imported free text can include contact details. Only channel codes belong in shareable links.
const channels = new Set([
  ...sourceLabels.keys(),
  "Zalo",
  "Facebook",
  "Website",
  "Web Gertio",
  "Web Romadio",
  "Giới thiệu",
  "Google",
  "Hội chợ",
  "Hotline",
  "Trực tiếp",
  "Email",
  "Showroom",
  "Đại lý",
  "TikTok",
]);
export type Relations = {
  ids: string[];
  tags: CrmTag[];
  linked_order_ids: string[];
  source_deal_id?: string;
};
export function crmRelationsIndex(db: DB, today: string) {
  const rows = Object.values(db).filter(isRelation),
    links = new Map<string, Set<string>>();
  const result = new Map<string, Relations>();
  function connect(id: string, ref?: string) {
    if (!ref || id === ref || !links.has(ref)) return;
    links.get(id)?.add(ref);
    links.get(ref)?.add(id);
  }
  for (const r of rows) links.set(r.id, new Set());
  const owners = new Map<string, string[]>();
  const brands = new Map<string, Set<string>>();
  const phones = new Map<string, number>();
  for (const r of rows) {
    const customer =
      r.kind === "customer" ? r.id : resolveCustomer(db, r.customer ?? "");
    connect(r.id, customer);
    const ext = related(r);
    for (const ref of [
      r.deal,
      r.quote,
      r.order,
      ext.referenceQuote,
      ext.previousDeal,
      r.kind === "activity" ? r.contact : undefined,
      r.kind === "activity" ? r.target : undefined,
    ])
      connect(r.id, ref);
    if (r.quote) connect(r.id, db[r.quote]?.deal);
    if (r.order) connect(r.id, db[r.order]?.deal);
    if (r.kind === "contact" && r.active) {
      const ids = owners.get(customer) ?? [];
      ids.push(r.id);
      owners.set(customer, ids);
    }
    if (r.kind === "customer" && r.phone && r.active) {
      const phone = digits(r.phone);
      phones.set(phone, (phones.get(phone) ?? 0) + 1);
    }
    const items = ext.brandSnapshot ?? brandsOf(db, r.lines);
    if (items.length) {
      brands.set(r.id, new Set(items));
      const group = brands.get(customer) ?? new Set<string>();
      for (const brand of items) group.add(brand);
      brands.set(customer, group);
    }
  }
  for (const r of rows) {
    const id = r.id,
      ext = related(r),
      customer =
        r.kind === "customer" ? id : resolveCustomer(db, r.customer ?? ""),
      client = db[customer],
      targets = links.get(id)!;
    if (["deal", "order", "quote"].includes(r.kind))
      for (const ref of owners.get(customer) ?? []) connect(id, ref);
    if (r.kind === "deal" && ext.previousDeal)
      for (const ref of targets)
        if (db[ref]?.kind === "order") connect(ref, ext.previousDeal);
    if (!isRelation(client) && r.kind === "deal" && !r.rep) targets.clear();
  }
  for (const r of rows) {
    const id = r.id,
      ext = related(r),
      customer =
        r.kind === "customer" ? id : resolveCustomer(db, r.customer ?? ""),
      client = db[customer],
      ids = [...links.get(id)!],
      tags = new Map<string, CrmTag>();
    const add = (
      group: CrmTag["group"],
      code: string,
      label: string,
      to = routes[r.kind],
      from?: string,
      severity?: CrmTag["severity"],
      hint?: string,
    ) => {
      const key = group + "." + (group === "lineage" ? code : norm(code));
      if (tags.has(key)) return;
      const targetHash =
        "#" +
        to +
        "?" +
        new URLSearchParams(
          group === "lineage" ? { view: code } : { rel: key },
        ).toString();
      tags.set(key, {
        id: key,
        group,
        code,
        label,
        targetHash,
        entityId: group === "lineage" ? code : id,
        readOnly: true,
        inheritedFrom: from !== id ? from : undefined,
        severity,
        action_hint: hint,
      });
    };
    if (client?.kind === "customer") {
      const segment =
        related(client).segment || segments[client.group ?? ""] || client.group;
      if (segment)
        add(
          "segment",
          segment,
          segment,
          r.kind === "customer" ? "crm-deals" : "crm-customers",
          client.id,
        );
      if (client.source) {
        const channel = channels.has(client.source) ? client.source : "Khác";
        add(
          "segment",
          "source-" + channel,
          "Nguồn: " + (sourceLabels.get(channel) ?? channel),
          "crm-customers",
          client.id,
        );
      }
    }
    const systems =
      brands.get(id) ??
      (r.kind === "contact"
        ? brands.get(customer)
        : r.kind === "activity"
          ? brands.get(r.order ?? r.deal ?? "")
          : undefined);
    for (const b of systems ?? [])
      add(
        "brand",
        b,
        displayBrand[b] ?? b,
        "crm-orders",
        r.kind === "contact" ? customer : undefined,
      );
    for (const ref of ids) {
      const other = db[ref];
      if (!isRelation(other)) continue;
      const label =
        ref === ext.previousDeal
          ? "Cơ hội gốc "
          : ref === r.deal && r.kind === "order"
            ? "Từ cơ hội "
            : ref === ext.referenceQuote
              ? "Tham khảo "
              : related(other).previousDeal === id && other.kind === "deal"
                ? "Tiếp nối "
                : "";
      add("lineage", ref, label + ref, routes[other.kind]);
    }
    const alert = (
      label: string,
      severity: CrmTag["severity"] = "info",
      hint = "Lọc hồ sơ cùng trạng thái",
    ) => add("sla", label, label, routes[r.kind], undefined, severity, hint);
    if (r.status)
      alert(
        r.status === "Chờ duyệt" ? "Chờ duyệt giá" : r.status,
        r.status === "Chờ duyệt" ? "warning" : "info",
      );
    if (r.kind === "order") {
      alert(r.recognition || "Chưa đề nghị");
      if (ext.supplementary && r.deal && links.has(r.deal)) {
        const ref =
          ext.previousDeal && links.has(ext.previousDeal)
            ? ext.previousDeal
            : r.deal;
        const key = "lineage.supplementary";
        tags.set(key, {
          id: key,
          group: "lineage",
          code: "supplementary",
          entityId: ref,
          label: "Đơn bổ sung",
          targetHash: "#crm-deals?view=" + encodeURIComponent(ref),
          readOnly: true,
          action_hint: "Mở cơ hội gốc " + ref,
        });
      }
      if (r.status === "Nháp" && days(r.date, today) > 3)
        alert("Nháp quá 3 ngày", "warning", "Xem các đơn nháp quá hạn");
    }
    if (
      r.kind === "customer" &&
      r.phone &&
      (phones.get(digits(r.phone)) ?? 0) > 1
    )
      alert("Chống trùng", "warning", "Đối chiếu khách cùng số điện thoại");
    if (lockedSku(db, r.lines))
      alert("MEDIA_LOCK_OLD", "critical", "Kiểm tra mã hàng đã khóa");
    result.set(id, {
      ids,
      tags: [...tags.values()],
      source_deal_id: r.kind === "order" ? r.deal : undefined,
      linked_order_ids: ids.filter((x) => db[x]?.kind === "order"),
    });
  }
  return result;
}
export const digits = (s: string) =>
  s.replace(/\D/g, "").replace(/^84(?=\d{9,10}$)/, "0");
export function matchCustomers(rows: Row[], text: string, phone = "") {
  const key = searchKey(text),
    num = digits(phone || text);
  return rows.filter(
    (r) =>
      r.active &&
      !r.mergedInto &&
      ((key &&
        (searchKey(r.name).includes(key) ||
          (alias(r.id).includes(alias(text)) && !!alias(text)))) ||
        (num.length >= 3 && digits(r.phone || "").includes(num))),
  );
}
