import { useState, useRef } from "react";
import { maxFile, readSheets } from "@/shared/data/logic/sheet";
import { Badge, Grid, useHr } from "./ui";
import { stamp, vietnam } from "./logic/calendar";
import { type Employee } from "./types";
import {
  activeLot,
  compareHandoff,
  handoffFile,
  handoffStatus,
  lastLink,
  mayLink,
  mayReceive,
  maySend,
  normalizeCode,
} from "./logic/handoff";
import { download } from "./ImportWizard3Step";

const when = (at: string) => stamp(vietnam(at)) + " " + vietnam(at).slice(11);

export function VerifyStaff({ list }: { list: Employee[] }) {
  const { db, me, save, busy, today } = useHr();
  const [codes, setCodes] = useState<Record<string, string>>({}),
    [checked, select] = useState<string[]>([]),
    [note, setNote] = useState("");
  if (!mayLink(db, me.id, today)) return null;
  const pending = list.filter((p) => !lastLink(db, p.id));
  const entries = list
    .filter((p) => checked.includes(p.id))
    .map((p) => ({ employee: p.id, code: codes[p.id] ?? lastLink(db, p.id)?.code ?? p.id, checked: true }));
  const change = entries.some(
    (e) => lastLink(db, e.employee) && lastLink(db, e.employee)?.code !== normalizeCode(e.code),
  );
  return (
    <details className="vk-options">
      <summary>Đối chiếu mã với Thông tin nhân sự · {pending.length} chưa ghép</summary>
      <div className="h-stack">
        <small>
          Hồ sơ gốc ở Thông tin nhân sự. Đối chiếu mã từng người trước khi đánh dấu. Mã gợi ý lấy từ danh sách
          công mẫu. Chưa tự đồng bộ.
        </small>
        <Grid
          heads={["Nhân viên", "Mã hồ sơ gốc", "Lần xác minh gần nhất", "Xác nhận"]}
          rows={list.map((p) => {
            const link = lastLink(db, p.id);
            return [
              p.id + " · " + p.name,
              <input
                key={p.id}
                aria-label={"Mã hồ sơ " + p.id}
                maxLength={40}
                value={codes[p.id] ?? link?.code ?? p.id}
                onChange={(e) => {
                  setCodes({ ...codes, [p.id]: e.target.value });
                  select(checked.filter((x) => x !== p.id));
                }}
              />,
              link ? link.by + " · " + when(link.at) : "Chưa ghép",
              <label key={p.id} className="h-check">
                <input
                  type="checkbox"
                  checked={checked.includes(p.id)}
                  onChange={(e) =>
                    select(e.target.checked ? [...checked, p.id] : checked.filter((x) => x !== p.id))
                  }
                />
                Đã đối chiếu {p.id}
              </label>,
            ];
          })}
        />
        {change && (
          <label>
            Lý do sửa mã *<input maxLength={90} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        )}
        <div>
          <button
            className="h-main"
            disabled={busy || !entries.length || (change && !note.trim())}
            onClick={async () => {
              if (
                await save(
                  { action: "staffLink", entries, note: change ? note : "" },
                  "Đã lưu mã đã xác minh.",
                  true,
                )
              ) {
                setCodes({});
                select([]);
                setNote("");
              }
            }}
          >
            Xác minh {entries.length} mã
          </button>
        </div>
      </div>
    </details>
  );
}

export function HandoffPanel() {
  const { db, month, today, me, busy, save, go } = useHr();
  const [reason, setReason] = useState(""),
    [revoke, setRevoke] = useState(false),
    [error, setError] = useState(""),
    [file, put] = useState<{ id: string; rows: string[][] }>(),
    attempt = useRef(0);
  const hr = maySend(db, me.id, today),
    accounting = mayReceive(db, me.id, today);
  if (!db.periods[month]?.locked || (!hr && !accounting)) return null;
  const lot = activeLot(db, month),
    rows = db.periods[month].rows;
  const missing = rows.filter((r) => !lastLink(db, r.id));
  const history = db.handoffs?.filter((x) => x.month === month);
  async function read(f?: File) {
    const n = ++attempt.current;
    put(undefined);
    setError("");
    if (!f || !lot) return;
    try {
      if (f.size > maxFile || !f.name.toLowerCase().endsWith(".xlsx"))
        throw Error("Chọn đúng tệp .xlsx tối đa 10 MB.");
      const sheets = await readSheets(f.name, await f.arrayBuffer());
      if (sheets.length !== 1 || sheets[0].name !== "VinaKIN") throw Error("Tệp cần một bảng VinaKIN.");
      const data = sheets[0].rows;
      compareHandoff(db, me.id, today, month, lot.id, data);
      if (n === attempt.current) put({ id: lot.id, rows: data });
    } catch (e) {
      if (n === attempt.current) setError(e instanceof Error ? e.message : "Không đọc được tệp.");
    }
  }
  async function send() {
    setError("");
    try {
      const next = await save({ action: "handoff", month }, "Đã lập lô công để tải về.", true);
      if (next) download(activeLot(next, month)!.id, handoffFile(next, month, me.id, today));
    } catch {
      setError("Không tải được tệp. Dùng nút tải lại lô đã lập.");
    }
  }
  return (
    <section className="vk-options h-stack">
      <div className="h-wrap">
        <b>Đối chiếu công với Kế toán</b>
        <Badge text={lot ? handoffStatus(lot) : "Chưa xuất"} />
      </div>
      <small>
        Kỳ {month} · {rows.length} người · Dữ liệu mẫu đã khóa. Trao đổi tệp thủ công, chưa kết nối Bảng
        lương.
      </small>
      {hr &&
        !lot &&
        (missing.length ? (
          <div className="h-wrap">
            <span>
              Thiếu {missing.length} mã đã xác minh · {missing.map((x) => x.id).join(", ")}
            </span>
            <button onClick={() => go("people")}>Đối chiếu mã nhân viên</button>
          </div>
        ) : (
          <div>
            <button className="h-main" disabled={busy} onClick={send}>
              Xuất cho Kế toán · {rows.length} người
            </button>
          </div>
        ))}
      {lot && (
        <div className="h-wrap">
          <strong>{lot.id}</strong>
          <small>
            {lot.by} · {when(lot.at)}
          </small>
          {hr && (
            <button
              disabled={busy}
              onClick={async () => {
                const next = await save({ action: "export", month }, "Tải lại lô " + lot.id, true);
                if (next) download(lot.id, handoffFile(next, month, me.id, today));
              }}
            >
              Tải lại tệp
            </button>
          )}
          {hr && !lot.receipt && (
            <button onClick={() => setRevoke(!revoke)}>{revoke ? "Hủy" : "Thu hồi lô"}</button>
          )}
        </div>
      )}
      {hr && revoke && lot && !lot.receipt && (
        <div className="h-stack">
          <small>
            Thu hồi {rows.length} dòng của lô {lot.id}. Tệp đã tải về vẫn còn, Kế toán sẽ không thể xác nhận
            lô này.
          </small>
          <label>
            Lý do thu hồi *<input maxLength={90} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button
            disabled={busy || !reason.trim()}
            onClick={async () => {
              if (
                await save({ action: "revokeHandoff", id: lot.id, month, reason }, "Đã thu hồi lô.", true)
              ) {
                setRevoke(false);
                setReason("");
              }
            }}
          >
            Xác nhận thu hồi
          </button>
        </div>
      )}
      {accounting && lot && !lot.receipt && (
        <>
          <label>
            Chọn tệp do Nhân sự xuất để đối chiếu
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                void read(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {file?.id === lot.id && (
            <>
              <small>Đã khớp toàn bộ {rows.length} dòng với bản khóa. Chỉ xác nhận đã nhận tệp.</small>
              <Grid heads={file.rows[0]} rows={file.rows.slice(1)} />
              <button
                className="h-main"
                disabled={busy}
                onClick={() =>
                  save(
                    { action: "receipt", id: lot.id, month, rows: file.rows },
                    "Kế toán đã đối chiếu tệp.",
                    true,
                  )
                }
              >
                Xác nhận đã nhận tệp
              </button>
            </>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="h-warn">
          {error}
        </p>
      )}
      {!!history?.length && (
        <details>
          <summary>Lịch sử bàn giao · {history.length} lô</summary>
          <Grid
            heads={["Mã lô", "Xuất bởi", "Thời điểm", "Trạng thái", "Đối chiếu hoặc thu hồi"]}
            rows={history.map((x) => [
              x.id,
              x.by,
              when(x.at),
              handoffStatus(x),
              x.receipt
                ? x.receipt.by + " · " + when(x.receipt.at)
                : x.revoked
                  ? x.revoked.by + " · " + when(x.revoked.at) + " · " + x.revoked.reason
                  : "Chờ Kế toán",
            ])}
          />
        </details>
      )}
    </section>
  );
}
