import { useState } from "react";
import { useHr } from "./ui";
import { type ArchiveKind } from "./types";
import { stamp, vietnam } from "./logic/calendar";
import { daysLeft, canArchiveShift, binKinds } from "./logic/bin";
import { mayBackup } from "./logic/operations";
export function ArchivePanel() {
  const { db, today, me, label, save, busy } = useHr();
  const [selection, pick] = useState(""),
    [other, type] = useState("");
  if (!mayBackup(db, me.id, today)) return null;
  const options = [
    ...(db.rosters ?? [])
      .filter((x) => x.from >= today)
      .map((x) => ({ kind: "roster" as ArchiveKind, id: x.id, title: x.name })),
    ...db.shifts
      .filter((x) => canArchiveShift(db, x.id))
      .map((x) => ({ kind: "shift" as ArchiveKind, id: x.id, title: x.name })),
    ...db.schedules.map((x) => ({
      kind: "schedule" as ArchiveKind,
      id: x.id,
      title: x.report,
    })),
  ];
  return (
    <section className="hr-part h-stack">
      <h4>Quản lý dữ liệu · Khôi phục trong 30 ngày</h4>
      {(db.archive ?? []).map((x) => {
        const days = daysLeft(x.at, today),
          id = x.record.item.id;
        const dup =
          options.some((y) => y.id === id && y.kind === x.record.kind) ||
          (x.record.kind === "shift" && db.shifts.some((s) => s.id === id)) ||
          (x.record.kind === "roster" && db.rosters?.some((r) => r.id === id));
        return (
          <div key={x.key} className="h-stack">
            <b>
              {binKinds[x.record.kind]} ·{" "}
              {x.record.kind === "schedule" ? x.record.item.report : x.record.item.name} ({id})
            </b>
            <small>
              {label(x.by)} · {stamp(vietnam(x.at))} · Còn {days} ngày
            </small>
            {dup && (
              <label>
                Trùng mã. Giữ bản hiện tại, nhập mã mới để khôi phục
                <input
                  maxLength={60}
                  value={selection === x.key ? other : ""}
                  onChange={(e) => {
                    pick(x.key);
                    type(e.target.value);
                  }}
                />
              </label>
            )}
            <button
              type="button"
              disabled={!days || busy || (dup && (selection !== x.key || !other.trim()))}
              onClick={() =>
                save(
                  {
                    action: "recover",
                    id: x.key,
                    alternate: dup ? other : undefined,
                  },
                  "Đã khôi phục.",
                  true,
                )
              }
            >
              Khôi phục {id}
            </button>
          </div>
        );
      })}
      <details>
        <summary>Chuyển dữ liệu vào thùng rác · {options.length} mục có thể kiểm tra</summary>
        {options.map((x) => {
          const key = x.kind + "/" + x.id;
          return (
            <div className="hs-line" key={key}>
              <div>
                <b>{x.title}</b>
                <small>
                  {binKinds[x.kind]} · {x.id}
                </small>
              </div>
              {selection === key && (
                <button type="button" onClick={() => pick("")}>
                  Hủy
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (selection !== key) return pick(key);
                  if (
                    await save(
                      { action: "archive", kind: x.kind, id: x.id },
                      "Đã chuyển một mục vào thùng rác.",
                      true,
                    )
                  )
                    pick("");
                }}
              >
                {selection === key ? "Xác nhận chuyển 1 mục" : "Chuyển"}
              </button>
            </div>
          );
        })}
      </details>
    </section>
  );
}
