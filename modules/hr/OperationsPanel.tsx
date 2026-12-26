import { useState } from "react";
import { type Book, type Employee } from "./types";
import { useHr, Panel, Grid, Person, Badge, Empty } from "./ui";
import { deviceId, waitingChange, canManageDevice, mayBackup, loadTrial } from "./logic/operations";
import { stamp, vietnam } from "./logic/calendar";
import { download } from "./ImportWizard3Step";
import { actionNames } from "./storage";
import { sheetLabels } from "./template-options";
import { fold } from "./logic/import";
const dateTime = (at?: string) => (at ? stamp(vietnam(at)) + " " + vietnam(at).slice(11) : "Chưa ghi nhận");
const deviceLabels = {
  approve: "Đăng ký",
  revoke: "Thu hồi",
  request: "Yêu cầu đổi",
  replace: "Đã đổi máy",
  deny: "Từ chối đổi",
};
export function ChangeMachine({ p }: { p: Employee }) {
  const { db, today, me, busy, save } = useHr();
  const [note, write] = useState("");
  const pending = waitingChange(db, p.id);
  const own = p.id === me.id;
  const eligible = canManageDevice(db, me.id, p, today);
  const send = async (op: "request" | "replace" | "deny") => {
    if (
      await save(
        { action: "changeDevice", op, employee: p.id, note },
        op === "request"
          ? "Đã gửi yêu cầu. Máy hiện tại vẫn hoạt động."
          : op === "replace"
            ? "Đã đổi máy và thu hồi máy cũ."
            : "Đã từ chối yêu cầu đổi máy.",
      )
    )
      write("");
  };
  if (!own && !pending) return null;
  return (
    <details className="vk-options" open={pending ? true : undefined}>
      <summary>{pending ? "Chờ duyệt đổi máy" : "Yêu cầu đổi máy"}</summary>
      <div className="h-stack">
        <small>Máy hiện tại · {deviceId(db, p)}</small>
        {pending && (
          <>
            <b>
              {pending.next} · {pending.note}
            </b>
            <small>Máy cũ chỉ bị thu hồi khi quản lý trực tiếp duyệt.</small>
          </>
        )}
        {((!pending && own) || (pending && eligible)) && (
          <>
            <label>
              Lý do *
              <input maxLength={240} value={note} onChange={(e) => write(e.target.value)} />
            </label>
            {pending ? (
              <div className="h-wrap">
                <button disabled={busy || !note.trim()} onClick={() => send("deny")}>
                  Từ chối
                </button>
                <button className="h-main" disabled={busy || !note.trim()} onClick={() => send("replace")}>
                  Duyệt và thu hồi máy cũ
                </button>
              </div>
            ) : (
              <button disabled={busy || !note.trim()} onClick={() => send("request")}>
                Gửi quản lý
              </button>
            )}
          </>
        )}
      </div>
    </details>
  );
}
export function DeviceList() {
  const { db, me, selected, role, save, busy } = useHr();
  const [state, filter] = useState(""),
    [confirm, set] = useState("");
  const people = selected.filter(
    (p) => !state || (state === "change" ? waitingChange(db, p.id) : p.device === state),
  );
  return (
    <Panel title="Đăng ký một máy cho mỗi người">
      <select aria-label="Tình trạng thiết bị" value={state} onChange={(e) => filter(e.target.value)}>
        <option value="">Mọi trạng thái</option>
        <option value="change">Chờ đổi máy</option>
        {["Chưa đăng ký", "Chờ duyệt", "Đã đăng ký"].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <Grid
        heads={["Hồ sơ", "Mã thiết bị", "Đăng ký", "Dùng gần nhất", "Trạng thái", "Xử lý"]}
        rows={people.map((p) => {
          const events = db.deviceHistory?.filter((e) => e.employee === p.id) ?? [];
          const current = deviceId(db, p);
          const last = db.punches
            .filter((v) => v.employee === p.id && v.device === current)
            .map((v) => v.created)
            .sort()
            .at(-1);
          return [
            <Person p={p} key={p.id} />,
            current || "—",
            current
              ? dateTime(events.findLast((e) => e.action === "replace" || e.action === "approve")?.at)
              : "—",
            dateTime(last),
            <Badge key={p.id} text={p.device} />,
            <div className="h-stack" key={p.id}>
              {p.device === "Đã đăng ký" && <ChangeMachine p={p} />}
              {p.id === me.id
                ? p.device === "Chưa đăng ký" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        save({
                          action: "device",
                          employee: p.id,
                          op: "register",
                        })
                      }
                    >
                      Đăng ký máy
                    </button>
                  )
                : role !== "manager" &&
                  p.device !== "Chưa đăng ký" && (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (p.device === "Đã đăng ký" && confirm !== p.id) return set(p.id);
                        await save({
                          action: "device",
                          employee: p.id,
                          op: p.device === "Chờ duyệt" ? "approve" : "revoke",
                        });
                        set("");
                      }}
                    >
                      {p.device === "Chờ duyệt"
                        ? "Duyệt máy"
                        : confirm === p.id
                          ? "Xác nhận thu hồi 1 máy"
                          : "Thu hồi máy mẫu"}
                    </button>
                  )}
              {!!events.length && (
                <details>
                  <summary>Lịch sử ({events.length})</summary>
                  {events.map((e, i) => (
                    <p key={i}>
                      {dateTime(e.at)} · {deviceLabels[e.action]} · {e.by} · {e.previous} → {e.next || "—"}{" "}
                      {e.note}
                    </p>
                  ))}
                </details>
              )}
            </div>,
          ];
        })}
      />
      {!people.length && <Empty>Không có thiết bị phù hợp.</Empty>}
    </Panel>
  );
}
export function TrialBackup() {
  const { db, today, me, save, busy } = useHr();
  const [trial, load] = useState<Book>(),
    [err, warn] = useState("");
  if (!mayBackup(db, me.id, today)) return null;
  const backup = async () => {
    if (!(await save({ action: "backup", op: "save" }, "Đã tạo bản sao mẫu."))) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ type: "vinakin-hr-sample", version: 1, data: db })], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "VinaKIN-mau-" + today + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="hr-part h-stack">
      <h4>Sao lưu dữ liệu mẫu</h4>
      <small>
        Không gồm hàng chờ ngoại tuyến. Tệp nạp chỉ mở trong vùng riêng, đóng mục này để bỏ bản thử.
      </small>
      <button disabled={busy} onClick={backup}>
        Tải bản sao
      </button>
      <label>
        Nạp vào vùng thử riêng
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            warn("");
            load(undefined);
            if (!file) return;
            try {
              if (file.size > 12 * 1024 * 1024) throw Error();
              const data = loadTrial(db, me.id, today, await file.text());
              if (
                await save(
                  { action: "backup", op: "trial" },
                  "Đã kiểm tra bản sao. Dữ liệu đang dùng được giữ nguyên.",
                )
              )
                load(data);
            } catch {
              warn(
                "Tệp không đúng phiên bản, quá lớn hoặc thiếu dữ liệu. Dữ liệu đang dùng vẫn được giữ nguyên.",
              );
            }
          }}
        />
      </label>
      {err && (
        <p role="alert" className="h-warn">
          {err}
        </p>
      )}
      {trial && (
        <div className="h-note">
          <b>Vùng thử riêng · Chỉ đọc · v{trial.version}</b>
          <p>
            {trial.employees.length} hồ sơ · {trial.punches.length} mốc · {trial.forms.length} đơn ·{" "}
            {Object.values(trial.periods).filter((m) => m.locked).length} kỳ khóa
          </p>
          <Grid
            heads={["Mã NV", "Tên mẫu", "Ca", "Mốc", "Đơn"]}
            rows={trial.employees.map((p) => [
              p.id,
              p.name,
              p.shift,
              trial.punches.filter((v) => v.employee === p.id).length,
              trial.forms.filter((f) => f.employee === p.id).length,
            ])}
          />
          <button onClick={() => load(undefined)}>Đóng vùng thử</button>
        </div>
      )}
    </section>
  );
}

const links = [
  ["CRM Kinh doanh", "Mã nhân viên, điểm được phân công", "Mã khách, mã đơn, công trình"],
  ["VINAKIN CHAT", "Nhắc chấm công, nhắc duyệt mẫu", "Chưa nhận phản hồi"],
  ["Máy chấm công", "Mã nhân viên, mã chấm công", "Dữ liệu giờ đối chiếu"],
  ["Tiền lương", "Công đã khóa, thời lượng làm thêm", "Trạng thái nhận bảng"],
  ["MISA", "Chưa chuyển dữ liệu", "Chưa nhận dữ liệu"],
];
export function ConnectPanel() {
  const { db, busy, hr, save } = useHr();
  const [mapping, set] = useState(db.payColumns ?? sheetLabels);
  return (
    <div className="h-stack">
      {links.map(([title, outgoing, incoming]) => (
        <details key={title} className="vk-options">
          <summary>{title} · Chưa kết nối</summary>
          <p>Gửi dự kiến · {outgoing}</p>
          <p>Nhận dự kiến · {incoming}</p>
          <small>Chưa có lần đồng bộ qua máy chủ.</small>
          {title === "Tiền lương" && (
            <>
              <p>Ghép cột cho tệp bàn giao mẫu. Chưa gửi sang hệ thống lương.</p>
              <div className="hr-fields">
                {sheetLabels.map((column, i) => (
                  <label key={column}>
                    {column}
                    <input
                      value={mapping[i] ?? ""}
                      disabled={!hr}
                      maxLength={90}
                      onChange={(e) => set(mapping.map((a, k) => (i === k ? e.target.value : a)))}
                    />
                  </label>
                ))}
              </div>
              {hr && (
                <button
                  disabled={busy}
                  onClick={() =>
                    save({ action: "payColumns", columns: mapping }, "Đã lưu tên cột bàn giao mẫu.")
                  }
                >
                  Lưu ghép cột
                </button>
              )}
            </>
          )}
        </details>
      ))}
    </div>
  );
}
export function AuditTable() {
  const { db, save, busy } = useHr();
  const [filters, edit] = useState<Record<string, string>>({}),
    [page, move] = useState(0);
  const headings = [
    "Thời điểm",
    "Người",
    "Chức năng",
    "Hành động",
    "Đối tượng",
    "Trước",
    "Sau",
    "Mã đối chiếu",
  ];
  const rows = db.log
    .slice()
    .reverse()
    .map((e) => [
      dateTime(e.created_at),
      e.actor_id,
      e.entity_type,
      actionNames[e.action as keyof typeof actionNames] ?? e.action,
      e.entity_id,
      e.before || "—",
      e.after || "—",
      e.payload_hash,
    ])
    .filter((row) => headings.every((h, i) => !filters[h] || fold(row[i]).includes(fold(filters[h]))));
  const display = rows.slice(page * 20, page * 20 + 20);
  return (
    <Panel title={"Nhật ký chỉ thêm · " + rows.length}>
      <details className="vk-options">
        <summary>Lọc từng cột</summary>
        <div className="hr-fields">
          {headings.map((h) => (
            <label key={h}>
              {h}
              <input
                type="search"
                value={filters[h] ?? ""}
                onChange={(e) => {
                  edit({ ...filters, [h]: e.target.value });
                  move(0);
                }}
              />
            </label>
          ))}
        </div>
      </details>
      <div className="h-wrap">
        <button
          onClick={() => {
            edit({});
            move(0);
          }}
        >
          Bỏ lọc
        </button>
        <button
          disabled={!rows.length || busy}
          onClick={async () => {
            if (await save({ action: "exportAudit" }, "Đã ghi nhật ký xuất."))
              download("VinaKIN-nhat-ky", [headings, ...rows]);
          }}
        >
          Xuất Excel
        </button>
      </div>
      <Grid
        heads={headings}
        rows={display.map((row) =>
          row.map((s, i) =>
            i < 5 ? (
              s
            ) : (
              <details key={i}>
                <summary>{i === 7 ? s.slice(0, 12) : "Chi tiết"}</summary>
                <p
                  style={{
                    maxWidth: 260,
                    whiteSpace: "normal",
                    overflowWrap: "anywhere",
                  }}
                >
                  {s}
                </p>
              </details>
            ),
          ),
        )}
      />
      {!rows.length ? (
        <Empty>Không có thao tác phù hợp.</Empty>
      ) : (
        <div className="h-wrap">
          <button disabled={!page} onClick={() => move(page - 1)}>
            Trước
          </button>
          Trang {page + 1}/{Math.ceil(rows.length / 20)}
          <button disabled={(page + 1) * 20 >= rows.length} onClick={() => move(page + 1)}>
            Sau
          </button>
        </div>
      )}
    </Panel>
  );
}
