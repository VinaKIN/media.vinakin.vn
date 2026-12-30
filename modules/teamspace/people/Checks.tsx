import { useState } from "react";
import { useDesk } from "./Desk";
import { crossCheck } from "../logic/handoff";

export function Checks({
  filter,
  select,
}: {
  filter: string;
  select: (value: string) => void;
}) {
  const { rows, editor, linked, payroll, demo, d, go, open, params, book } =
    useDesk();
  const [show, set] = useState(false);
  if (!editor) return null;
  const id = params.get("person") || "";
  const list = rows.filter((p) => (id ? p.id === id : p.active || p.left));
  const report = crossCheck(list, {
    editor,
    demo,
    attendance: linked,
    payroll,
  });
  const issues = report.filter((p) => p.issue);
  const packets = (d.packets ?? []).filter((p) => !id || p.id === id);
  const counts = ["Chờ gửi", "Chờ đối chiếu", "Bị chặn", "Đã nhận"].map(
    (status) => ({
      status,
      n: packets.filter((x) => x.status === status).length,
    }),
  );
  const current = list[0];
  const work =
    id && current
      ? book.tasks.filter(
          (t) =>
            (t.tech === id || t.sales === id) && t.stage < 3 && t.cancel !== 3,
        ).length
      : undefined;
  return (
    <div className="pc-check">
      <div className="pc-counts">
        {counts.map((c) => (
          <button
            type="button"
            key={c.status}
            aria-pressed={filter === c.status}
            onClick={() => select(filter === c.status ? "" : c.status)}
          >
            <small>{c.status}</small>
            <b>{c.n}</b>
          </button>
        ))}
      </div>
      <div className="pp-bar">
        <div className="pp-grow">
          <b>Kiểm tra giữa các sổ</b>
          <small>
            {demo
              ? "Bộ trình bày tách khỏi Chấm công và Bảng lương."
              : issues.length +
                " / " +
                report.length +
                " hồ sơ cần đối chiếu theo mã hoặc trạng thái."}
          </small>
        </div>
        {demo ? (
          <button
            className="pp-link"
            onClick={() => go({ tab: "sync", sample: "", person: "" })}
          >
            Về sổ ban đầu
          </button>
        ) : (
          <button
            className="ts-btn"
            aria-expanded={show}
            onClick={() => set(!show)}
          >
            {show ? "Ẩn kết quả" : "Xem kết quả đối chiếu"}
          </button>
        )}
      </div>
      {id && current && (
        <div className="pp-bar">
          <button className="pp-link" onClick={() => open(id, 7)}>
            Workflow · {work} việc
          </button>
          <button className="pp-link" onClick={() => open(id, 5)}>
            Bàn giao · {current.debt.length} mục
          </button>
          <button className="pp-link" onClick={() => open(id, 9)}>
            Xem mã liên kết
          </button>
        </div>
      )}
      {!demo && show && (
        <div className="pc-review">
          {!report.length && <p>Chưa có hồ sơ trong phạm vi.</p>}
          {[...issues, ...report.filter((x) => !x.issue)].map((r) => (
            <div key={r.id} className="pp-line">
              <span>
                <b>{r.id}</b>
                <small>
                  Chấm công · {r.attendance} / Bảng lương · {r.payroll}
                </small>
              </span>
              <button className="pp-link" onClick={() => open(r.id, 9)}>
                Kiểm tra {r.id}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
