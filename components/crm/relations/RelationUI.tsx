import { useState } from "react";
import {
  ChevronRight,
  Link2,
  Tags,
  X,
  ArrowUpRight,
  History,
} from "lucide-react";
import { useOptionalSales, useSales } from "../useSales";
import {
  kindFor,
  routes,
  names,
  isRelation,
  type CrmTag,
  type RelationKind,
} from "../../../lib/crm/relations";
import { list, type Row } from "../../../lib/crm/sales-model";
import { isDirect } from "../../../lib/crm/relations-model";
import {VisitShortcuts} from "../../../modules/visits/preview";

export function Trail({ label }: { label: string }) {
  const m = useSales(),
    r = m.db[m.params.view] ?? m.highlight,
    parent = m.db[m.params.via || r?.deal || ""];
  return (
    <div className="rel-trail">
      <a href={m.href("crm-workspace")}>Kinh doanh</a>
      <ChevronRight size={14} />
      {isRelation(parent) && parent !== r && (
        <>
          <a href={m.href(routes[parent.kind], { view: parent.id })}>
            {names[parent.kind]} {parent.id}
          </a>
          <ChevronRight size={14} />
        </>
      )}
      <h1>{label}</h1>
      {isRelation(r) && (
        <>
          <ChevronRight size={14} />
          <b>{r.id}</b>
        </>
      )}
    </div>
  );
}
function Tag({ tag: t, via }: { tag: CrmTag; via: string }) {
  const m = useSales();
  const [slug, query] = t.targetHash.substring(1).split("?");
  const params = Object.fromEntries(new URLSearchParams(query));
  const hint =
    t.action_hint ||
    (t.inheritedFrom ? "Kế thừa từ " + t.inheritedFrom + " · " : "") +
      (t.group === "lineage" ? "Mở " + t.entityId : "Lọc theo " + t.label);
  return (
    <a
      className="rel-tag"
      data-group={t.group}
      data-severity={t.severity}
      onClick={(e) => e.stopPropagation()}
      title={hint}
      href={m.href(slug as (typeof routes)[RelationKind], { ...params, via })}
    >
      {t.label}
      {t.group === "lineage" && <ArrowUpRight size={12} />}
    </a>
  );
}
export function RowTags({ id }: { id: string }) {
  const m = useOptionalSales(),
    r = m?.db[id];
  if (!m || !isRelation(r) || kindFor(m.slug) !== r.kind) return null;
  const tags = m.relations.get(id)?.tags ?? [];
  const subset = [
    tags.find((t) => t.group === "lineage" && t.entityId === r.deal),
    tags.find((t) => t.severity === "warning" || t.severity === "critical"),
    tags.find((t) => t.group === "brand"),
    tags.find((t) => t.group === "segment"),
  ]
    .filter((t): t is CrmTag => !!t)
    .slice(0, 2);
  return subset.length ? (
    <div className="rel-row-tags">
      {subset.map((t) => (
        <Tag key={t.id} tag={t} via={id} />
      ))}
    </div>
  ) : null;
}
const filterTypes = [
  "Nhóm tag",
  "Hãng / Hệ",
  "Kênh B2B2C",
  "Trạng thái duyệt",
  "Cảnh báo SLA",
];
const groupNames = {
  segment: "Phân khúc & nguồn",
  brand: "Hãng / Hệ",
  lineage: "Hồ sơ liên kết",
  sla: "Vận hành & SLA",
};
const isStatus = (t: CrmTag) =>
  t.group === "sla" &&
  [
    "Nháp",
    "Chờ duyệt giá",
    "Đã duyệt",
    "Đồng ý",
    "Đã gửi",
    "Đã xác nhận",
    "Chưa đề nghị",
    "Đề nghị ghi",
    "Đã ghi",
    "Trả lại",
    "Từ chối",
  ].includes(t.label);
export function Ribbon() {
  const m = useOptionalSales(),
    [group, setGroup] = useState("");
  const kind = m && kindFor(m.slug);
  if (!m || !kind) return null;
  const all = list(m.db, kind);
  const counts = new Map<string, { t: CrmTag; n: number }>();
  for (const x of all)
    for (const t of m.relations.get(x.id)?.tags ?? []) {
      const entry = counts.get(t.id);
      if (entry) entry.n++;
      else counts.set(t.id, { t, n: 1 });
    }
  function options(i: number) {
    return [...counts.values()]
      .filter(({ t }) =>
        i === 0
          ? t.group === group
          : i === 1
            ? t.group === "brand"
            : i === 2
              ? t.group === "segment"
              : i === 3
                ? isStatus(t)
                : t.group === "sla" && !isStatus(t),
      )
      .sort((a, b) =>
        a.t.label.localeCompare(b.t.label, "vi", { numeric: true }),
      );
  }
  const change = (ids: string[]) =>
    m.set({ rel: ids.join(","), page: "", highlight: "" });
  const toggle = (id: string) =>
    change(
      m.activeTags.includes(id)
        ? m.activeTags.filter((x) => x !== id)
        : [...m.activeTags, id],
    );
  return (
    <section className="panel rel-ribbon" aria-label="Bộ lọc liên kết">
      <div className="rel-picks">
        <span>
          <Tags size={16} /> Bộ lọc
        </span>
        <select
          aria-label={filterTypes[0]}
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          <option value="">{filterTypes[0]}</option>
          {Object.entries(groupNames).map(([k, s]) => (
            <option key={k} value={k}>
              {s}
            </option>
          ))}
        </select>
        {(group ? [0] : [1, 2, 3, 4]).map((i) => (
          <select
            key={i}
            value=""
            aria-label={filterTypes[i] + (i ? "" : " đã chọn")}
            onChange={(e) => {
              if (e.target.value) toggle(e.target.value);
            }}
          >
            <option value="">{i ? filterTypes[i] : "Chọn tag"}</option>
            {options(i).map(({ t, n }) => (
              <option key={t.id} value={t.id}>
                {m.activeTags.includes(t.id) ? "✓ " : ""}
                {t.label} ({n})
              </option>
            ))}
          </select>
        ))}
        <small>
          {m.rows(kind).length} / {all.length} hồ sơ
        </small>
      </div>
      {m.activeTags.length > 0 && (
        <div className="rel-chips">
          {m.activeTags.map((x) => (
            <button
              type="button"
              className="rel-tag"
              key={x}
              onClick={() => toggle(x)}
            >
              {counts.get(x)?.t.label ?? "Ngoài phạm vi"} <X size={13} />
            </button>
          ))}
          <button
            className="rel-clear"
            onClick={() => {
              setGroup("");
              change([]);
            }}
          >
            Xóa tất cả
          </button>
          {(["customer", "deal", "quote", "order"] as const)
            .filter((k) => k !== kind)
            .map((k) => (
              <a
                key={k}
                href={m.href(routes[k], { rel: m.activeTags.join(",") })}
              >
                {names[k]} ↗
              </a>
            ))}
        </div>
      )}
      {m.highlight?.kind === kind && (
        <a
          className="rel-focus"
          href={m.href(m.slug, { view: m.highlight.id })}
        >
          Đang đánh dấu {m.highlight.id} · Mở chi tiết →
        </a>
      )}
    </section>
  );
}
const events: Record<string, string> = {
  CUSTOMER_QUICK_CREATED: "Tạo nhanh khách hàng",
  ORDER_CONVERTED_FROM_DEAL: "Sinh đơn từ cơ hội",
  DEAL_STAGE_SYNCED: "Chuyển giai đoạn",
  TAG_LINK_UPDATED: "Cập nhật liên kết",
  submit: "Trình duyệt",
  approve: "Duyệt",
  confirm: "Xác nhận đơn",
  save: "Lưu hồ sơ",
  move: "Chuyển bước",
  mark: "Đánh dấu",
  reject: "Trả lại",
  cancel: "Hủy đơn",
};
export function ContextRail({ row }: { row: Row }) {
  const m = useSales(),
    info = m.relations.get(row.id);
  if (!info || !isRelation(row)) return null;
  const links = info.tags.filter(
      (t) => t.group === "lineage" && t.code !== "supplementary",
    ),
    tags = info.tags.filter((t) => t.group !== "lineage");
  const logs = m.historyFor(row.id).slice(0, 4);
  return (
    <div className="rel-rail">
      <section>
        <h3>
          <Link2 size={16} /> Hồ sơ liên kết
        </h3>
        <VisitShortcuts id={row.id}/>
        {!links.length && <small>Chưa có hồ sơ liên kết.</small>}
        {(Object.keys(routes) as RelationKind[]).map((k) => {
          const group = links.filter((t) => m.db[t.entityId]?.kind === k);
          return (
            group.length > 0 && (
              <details
                key={k}
                open={
                  group.length <= 4 || (k === "order" && row.kind === "deal")
                }
              >
                <summary>
                  {names[k]} · {group.length}
                </summary>
                <div className="rel-chips">
                  {group.map((t) => (
                    <Tag key={t.id} tag={t} via={row.id} />
                  ))}
                </div>
              </details>
            )
          );
        })}
      </section>
      <section>
        <h3>
          <Tags size={16} /> Tag đã gắn
        </h3>
        <div className="rel-chips">
          {tags.map((t) => (
            <Tag key={t.id} tag={t} via={row.id} />
          ))}
        </div>
        {!tags.length && <small>Chưa gắn tag.</small>}
      </section>
      <section>
        <h3>
          <History size={16} /> Hoạt động gần nhất
        </h3>
        {links
          .filter((t) => m.db[t.entityId]?.kind === "activity")
          .sort((a, b) =>
            m.db[b.entityId].date.localeCompare(m.db[a.entityId].date),
          )
          .slice(0, 2)
          .map((t) => (
            <p key={t.id}>
              <Tag tag={t} via={row.id} /> {m.db[t.entityId].status}
            </p>
          ))}
        {logs.map((l, i) => (
          <p key={i}>
            {events[l.action] ?? "Cập nhật hồ sơ"} ·{" "}
            {new Date(l.at).toLocaleTimeString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        ))}
        <button type="button" onClick={() => m.set({ section: "Lịch sử" })}>
          Xem lịch sử
        </button>
      </section>
    </div>
  );
}
export function SourceBar({ row: r }: { row: Row }) {
  const m = useSales(),
    t = m.relations
      .get(r.id)
      ?.tags.find((t) => t.group === "lineage" && t.entityId === r.deal);
  if (r.kind !== "order" || !t) return null;
  return (
    <div className="rel-chips rel-source">
      <Tag tag={t} via={r.id} />
      {m.relations
        .get(r.id)
        ?.tags.filter((t) => t.id === "lineage.supplementary")
        .map((t) => (
          <Tag key={t.id} tag={t} via={r.id} />
        ))}
      {isDirect(r) && (
        <small>
          {r.status === "Nháp"
            ? "Cần trình duyệt riêng trước khi xác nhận."
            : "Duyệt riêng trên đơn"}
        </small>
      )}
    </div>
  );
}
export function OrderLinks({ row }: { row: Row }) {
  const m = useSales(),
    ids = m.relations.get(row.id)?.linked_order_ids ?? [];
  return ids.length ? (
    <div className="rel-chips">
      <b>Đơn liên kết</b>
      {ids.map((id) => (
        <a
          key={id}
          className="rel-tag"
          href={m.href("crm-orders", { view: id, via: row.id })}
        >
          {id} · {m.db[id].status}
        </a>
      ))}
    </div>
  ) : null;
}
