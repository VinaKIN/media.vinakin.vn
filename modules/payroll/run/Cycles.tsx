import { useState } from "react";
import { Copy, ArrowRight, Plus } from "lucide-react";
import { steps, type Cycle, type Book } from "./model";
import { formatMonth } from "./book";
import { type Desk, units } from "./ledger";
import { fold } from "../logic/catalog";
import { Create } from "./Forms";

export function Cycles({ ctx, open }: { ctx: Desk; open: (c: Cycle) => void }) {
  const [q, search] = useState(""),
    [unit, filter] = useState(""),
    [status, choose] = useState(""),
    [kind, type] = useState(""),
    [copy, create] = useState<Cycle | null>();
  const { book: b, role } = ctx,
    finance = role === "finance",
    hr = role === "hr";
  const list = b.periods
    .filter(
      (c) =>
        !c.deleted &&
        (!unit || unit === c.unit) &&
        (!status || steps[c.status] === status) &&
        (!kind || c.kind === kind) &&
        fold(
          c.name + " " + c.month + " " + c.unit + " " + (c.job ?? ""),
        ).includes(fold(q)),
    )
    .sort((a, b) => b.month.localeCompare(a.month) || b.seq - a.seq);
  return (
    <>
      <div className="rk-tools">
        <input
          type="search"
          placeholder="Tên bảng hoặc tháng…"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Đơn vị áp dụng"
          value={unit}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Mọi đơn vị</option>
          {units.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <select
          aria-label="Trạng thái bảng"
          value={status}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          {steps.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Loại bảng"
          value={kind}
          onChange={(e) => type(e.target.value)}
        >
          <option value="">Mọi loại bảng</option>
          <option>Chi tiết</option>
          <option>Tổng hợp</option>
        </select>
        <button
          onClick={() => {
            filter("");
            search("");
            choose("");
            type("");
          }}
        >
          Bỏ lọc
        </button>
        <span>{list.length} bảng</span>
        {finance && (
          <button className="p-primary" onClick={() => create(null)}>
            <Plus />
            Tạo kỳ
          </button>
        )}
      </div>
      <div className="rk-table">
        <table>
          <thead>
            <tr>
              {[
                "Tên bảng",
                "Đơn vị",
                "Kỳ",
                "Vị trí",
                "Hợp đồng",
                "Nhân viên",
                "Trạng thái",
                ...(!hr
                  ? ["Mẫu", "Loại", "Báo cáo", "Đối chiếu MISA", "Chi trả"]
                  : ["Có công"]),
                ...(finance ? ["Thao tác"] : []),
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const applied = b.templates.find((t) => t.id === c.template),
                later = b.periods.some(
                  (x) => !x.deleted && x.status === 5 && x.adjusts === c.id,
                ),
                review = c.reviews?.[0];
              return (
                <tr key={c.id}>
                  <td>
                    <button onClick={() => open(c)}>
                      {c.name} <ArrowRight />
                      <small>{c.adjusts ? "Kỳ điều chỉnh" : c.month}</small>
                    </button>
                  </td>
                  <td>{c.unit}</td>
                  <td>
                    {formatMonth(c.month)} · {c.seq}
                  </td>
                  <td>{c.job || c.layout?.job || applied?.job || "Tất cả"}</td>
                  <td>{c.contract || "Tất cả"}</td>
                  <td>{c.staff.length}</td>
                  <td>{later ? "Đã thay thế" : steps[c.status]}</td>
                  {hr ? (
                    <td>
                      {c.inputs.filter((x) => x.days > 0).length}/
                      {c.inputs.length}
                    </td>
                  ) : (
                    <>
                      <td>{c.layout?.name ?? applied?.name}</td>
                      <td>{c.kind}</td>
                      <td>
                        {!c.report || later
                          ? "Không"
                          : c.status === 5
                            ? "Có"
                            : "Chờ khóa"}
                      </td>
                      <td>
                        {review
                          ? review.notes.length
                            ? "Đã giải trình"
                            : "Đã khớp"
                          : "Chưa đối chiếu"}
                      </td>
                      <td>
                        {c.paid
                          ? "Đã chi mẫu"
                          : c.adjusts
                            ? "Đối chiếu riêng"
                            : "Chưa chi"}
                      </td>
                    </>
                  )}
                  {finance && (
                    <td>
                      <button onClick={() => create(c)}>
                        <Copy />
                        Nhân bản
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length && (
          <p>Không có kỳ phù hợp. Hãy bỏ lọc hoặc tạo kỳ mới.</p>
        )}
      </div>
      {copy !== undefined && (
        <Create
          ctx={ctx}
          copy={copy ?? undefined}
          close={() => create(undefined)}
          created={(b: Book) => open(b.periods[0])}
        />
      )}
    </>
  );
}
