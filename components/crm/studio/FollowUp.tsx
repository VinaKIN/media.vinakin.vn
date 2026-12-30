import { useState } from "react";
import {
  ArrowUpRight,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
} from "lucide-react";
import { list } from "../../../lib/crm/sales-model";
import { dealLabels, attention, focusOf } from "../../../lib/crm/journey";
import {
  cash,
  needsActivity,
  vi,
  short,
  sum,
} from "../../../lib/crm/sales-calc";
import { phases, groupStage } from "../../../lib/crm/atelier";
import { norm } from "../../../lib/crm/relations";
import { linkTo } from "../../../lib/crm/quick-find";
import { useSales } from "../useSales";

export function FollowUp() {
  const m = useSales(),
    p = m.params;
  const [query, search] = useState("");
  const deals = list(m.db, "deal").filter(
    (r) =>
      r.status === "Đang mở" &&
      r.active &&
      r.customer &&
      m.db[r.customer]?.kind === "customer",
  );
  const owners = [...new Set(deals.map((d) => d.rep).filter(Boolean))];
  const cards = deals
    .map((r) => {
      const customer = m.db[r.customer!],
        focus = focusOf(m.db, customer, r, m.today);
      const late = !!focus?.late.length || !!focus?.overdueDays;
      const missing = needsActivity(m.db, r, m.today);
      return {
        r,
        customer,
        focus,
        late,
        missing,
        priority: late ? 2 : missing ? 1 : 0,
      };
    })
    .filter(
      ({ r, customer, missing, late }) =>
        norm([r.name, r.id, r.rep, customer.name].join(" ")).includes(
          norm(query),
        ) &&
        (!p.owner || r.rep === owners[Number(p.owner) - 1]) &&
        (!p.urgent || late || missing),
    )
    .sort((a, b) => b.priority - a.priority || a.r.id.localeCompare(b.r.id));
  const rows = cards.filter(
    ({ r }) => !p.phase || p.phase === String(groupStage(r.step ?? 1) + 1),
  );
  const at = Math.max(
      0,
      rows.findIndex((x) => x.r.id === p.focus),
    ),
    selected = rows[at];
  const alerts = selected
    ? attention(m.db, selected.customer, m.today, selected.r)
    : [];
  return (
    <>
      <div className="at-tools">
        <input
          type="search"
          aria-label="Tìm cơ hội đang mở"
          placeholder="Mã, tên, khách hàng"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Lọc người phụ trách"
          value={p.owner || ""}
          onChange={(e) => m.set({ owner: e.target.value, focus: "" })}
        >
          <option value="">Mọi nhân viên</option>
          {owners.map((name, i) => (
            <option key={name} value={String(i + 1)}>
              {name}
            </option>
          ))}
        </select>
        <button
          aria-pressed={!!p.urgent}
          onClick={() => m.set({ urgent: p.urgent ? "" : "1", focus: "" })}
        >
          Trễ hạn hoặc thiếu lịch
        </button>
        <button
          onClick={() => {
            search("");
            m.set({ owner: "", urgent: "", phase: "", focus: "" });
          }}
        >
          Bỏ lọc
        </button>
      </div>
      <div className="at-phases">
        {phases.map((label, i) => {
          const section = cards.filter((x) => groupStage(x.r.step ?? 1) === i);
          const index = String(i + 1);
          return (
            <button
              key={label}
              aria-pressed={p.phase === index}
              onClick={() =>
                m.set({ phase: p.phase === index ? "" : index, focus: "" })
              }
            >
              <span>
                <b>
                  {label} · {section.length}
                </b>
                <small>{short(sum(section, (c) => c.r.amount || 0))}</small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="at-split">
        <article className="at-card">
          <h3>{rows.length} cơ hội đang mở</h3>
          <p>Ưu tiên trễ hạn, sau đó đến hồ sơ thiếu lịch.</p>
          <div className="at-list">
            {rows.map(({ r, customer, late, missing }) => (
              <button
                className="at-row"
                aria-pressed={r === selected?.r}
                key={r.id}
                onClick={() => m.set({ focus: r.id })}
              >
                <span>
                  <b>
                    {customer.name} · {r.id}
                  </b>
                  <small>
                    {r.step}. {dealLabels[(r.step ?? 1) - 1]} ·{" "}
                    {late ? "Trễ hạn" : missing ? "Thiếu lịch" : r.rep}
                  </small>
                </span>
                <strong>{short(r.amount || 0)}</strong>
              </button>
            ))}
          </div>
          {!rows.length && <p>Không có cơ hội phù hợp. Thử bỏ lọc.</p>}
        </article>
        <article className="at-card">
          {selected ? (
            <>
              <div className="at-heading">
                <h3>{selected.r.name}</h3>
                <div className="at-tools">
                  <button
                    aria-label="Cơ hội trước"
                    disabled={!at}
                    onClick={() => m.set({ focus: rows[at - 1].r.id })}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  {at + 1}/{rows.length}
                  <button
                    aria-label="Cơ hội sau"
                    disabled={at + 1 >= rows.length}
                    onClick={() => m.set({ focus: rows[at + 1].r.id })}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
              <a
                href={m.href("crm-customers", {
                  view: selected.customer.id,
                  full: "1",
                })}
              >
                {selected.customer.name} <ArrowUpRight size={16} />
              </a>
              <div className="at-callout">
                <b>
                  {selected.r.step}. {dealLabels[(selected.r.step ?? 1) - 1]} ·{" "}
                  {cash(selected.r.amount || 0)}
                </b>
                <span>Phụ trách · {selected.r.rep || "Chưa phân công"}</span>
                <span>
                  {selected.focus?.deadline
                    ? "Hạn bước " + vi(selected.focus.deadline)
                    : "Chưa đặt hạn bước"}
                </span>
                <span>
                  {selected.focus?.next
                    ? "Việc kế tiếp · " +
                      selected.focus.next.name +
                      " · " +
                      vi(selected.focus.next.date)
                    : "Chưa có lịch tiếp theo"}
                </span>
              </div>
              {alerts.map((a, i) => (
                <a
                  key={a.row.id + i}
                  className="at-row"
                  href={m.href(...linkTo(a.row))}
                >
                  <span>
                    <b>{a.title}</b>
                    <small>{a.label}</small>
                  </span>
                  <ArrowUpRight size={16} />
                </a>
              ))}
              <div className="at-tools">
                <a
                  href={m.href("crm-deals", { view: selected.r.id, full: "1" })}
                >
                  Mở cơ hội <ArrowUpRight size={16} />
                </a>
                <a
                  href={m.href("crm-activities", {
                    desk: "chat",
                    client: selected.customer.id,
                  })}
                >
                  <MessageCircle size={15} />
                  Trao đổi
                </a>
                <a
                  href={m.href("crm-activities", {
                    view: "new",
                    from: selected.r.id,
                  })}
                >
                  <CalendarPlus size={16} />
                  Hẹn tiếp
                </a>
              </div>
            </>
          ) : (
            <p>Chọn một cơ hội để xem bước xử lý.</p>
          )}
        </article>
      </div>
    </>
  );
}
