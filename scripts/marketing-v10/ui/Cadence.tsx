import { useState } from "react";
import {
  CalendarClock,
  Split,
  MousePointerClick,
  MailOpen,
  CalendarDays,
} from "lucide-react";
import { Clock, type Ctx } from "./kit";
import { norm } from "./logic";
import { breakdown, rate, deliveryTime } from "../cadence";
import type { Marketing, Channel } from "../suite";
import "./cadence.css";

type Batch = Marketing["batches"][number];

export function Options({ size, subject }: { size: number; subject: string }) {
  const [ab, toggle] = useState(false);
  const [series, repeat] = useState(false);
  const [alternate, edit] = useState("");
  const [times, count] = useState(3);
  const [minutes, interval] = useState(30);
  const same = norm(alternate) === norm(subject);
  return (
    <fieldset className="cad-options">
      <legend>Thiết lập nâng cao</legend>
      <label className="cad-check">
        <input
          type="checkbox"
          checked={ab}
          onChange={(e) => toggle(e.target.checked)}
        />
        <Split size={16} /> Thử hai tiêu đề A/B
      </label>
      {ab && (
        <>
          <label>
            Tiêu đề B
            <input
              name="alternate"
              value={alternate}
              onChange={(e) => edit(e.target.value)}
              required
              maxLength={150}
              ref={(node) =>
                node?.setCustomValidity(
                  size < 2
                    ? "Cần hai liên hệ đủ điều kiện"
                    : same || !alternate.trim()
                      ? "Nhập tiêu đề B khác tiêu đề A"
                      : "",
                )
              }
              placeholder="Một cách giới thiệu khác"
            />
          </label>
          <small aria-live="polite">
            {size < 2
              ? "Cần ít nhất hai liên hệ đồng ý nhận email."
              : same
                ? "Hai tiêu đề cần khác nhau."
                : "A · " +
                  Math.ceil(size / 2) +
                  " người nhận   /   B · " +
                  Math.floor(size / 2) +
                  " người nhận. Giữ nguyên nhóm ở mỗi kỳ."}
          </small>
        </>
      )}
      <label className="cad-check">
        <input
          type="checkbox"
          checked={series}
          onChange={(e) => repeat(e.target.checked)}
        />
        <CalendarClock size={16} /> Lặp theo lịch
      </label>
      {series && (
        <>
          <div className="vpair">
            <label>
              Khoảng cách
              <select
                name="interval"
                value={minutes}
                onChange={(e) => interval(+e.target.value)}
              >
                <option value="30">30 phút thử</option>
                <option value="1440">Mỗi ngày</option>
                <option value="10080">Mỗi tuần</option>
                <option value="20160">Hai tuần</option>
              </select>
            </label>
            <label>
              Tổng số kỳ
              <input
                type="number"
                required
                name="times"
                min={2}
                max={12}
                value={times || ""}
                onChange={(e) => count(+e.target.value)}
              />
            </label>
          </div>
          <small>
            Tối đa {size * times} lượt thử, gồm kỳ đầu. Chốt nhóm khi lưu và
            kiểm tra lại quyền nhận trước mỗi kỳ. Lịch độc lập với luồng sau
            đăng ký.
          </small>
        </>
      )}
    </fieldset>
  );
}

function Performance({ batch, ctx }: { batch: Batch; ctx: Ctx }) {
  const groups = breakdown(batch);
  return (
    <div className="cad-perf">
      {groups.map((g) => (
        <div className="cad-arm" key={g.variant}>
          <strong>
            {batch.alternate && <span>{g.variant}</span>}
            {g.title}
          </strong>
          <small>
            {g.sent}/{g.planned} lượt gửi thử
          </small>
          <div className="cad-bars">
            {(
              [
                ["Mở", g.open],
                ["Nhấp", g.clicked],
              ] as const
            ).map(([label, n]) => (
              <div key={label}>
                <span>
                  {label} · {n}
                </span>
                <progress
                  aria-label={label + " " + g.variant}
                  max={g.sent || 1}
                  value={n}
                />
                <b>{rate(n, g.sent)}</b>
              </div>
            ))}
          </div>
          <div className="vbar">
            <button
              className="link"
              disabled={!g.unopened}
              aria-label={"Thử mở " + g.variant}
              onClick={() =>
                ctx.act({
                  kind: "response",
                  id: batch.id,
                  lead: g.unopened,
                  action: "open",
                })
              }
            >
              <MailOpen size={15} /> Thử mở
            </button>
            <button
              className="link"
              disabled={!g.unclicked}
              aria-label={"Thử nhấp " + g.variant}
              onClick={() =>
                ctx.act({
                  kind: "response",
                  id: batch.id,
                  lead: g.unclicked,
                  action: "click",
                })
              }
            >
              <MousePointerClick size={15} /> Thử nhấp
            </button>
          </div>
        </div>
      ))}
      <small>
        Mỗi lần bấm mô phỏng một người tiếp theo. Nhấp cũng tính là mở. Tỷ lệ
        tính trên số thư đã chạy thử.
      </small>
    </div>
  );
}

function Series({ ctx, rows }: { ctx: Ctx; rows: Batch[] }) {
  const first = rows[0],
    pending = rows.filter(
      (b) => b.status === "Chờ gửi" || b.status === "Tạm dừng",
    );
  const paused = pending[0]?.status === "Tạm dừng";
  const [confirm, ask] = useState(false);
  return (
    <article className="card vstack cad-series">
      <div className="vbar">
        <b>{first.title}</b>
        {first.alternate && <span className="badge">A/B</span>}
        <small>{first.id}</small>
      </div>
      {first.series && (
        <div className="vstack cad-schedule">
          <b>
            <CalendarDays size={16} />{" "}
            {rows.filter((b) => b.status === "Đã chạy thử").length}/
            {rows.length} kỳ đã chạy
          </b>
          {pending.length > 0 && (
            <>
              <div className="vbar">
                <button
                  className="btn"
                  onClick={() =>
                    ctx.act({
                      kind: "schedule",
                      id: first.id,
                      action: paused ? "resume" : "pause",
                    })
                  }
                >
                  {paused ? "Tiếp tục lịch" : "Tạm dừng lịch"}
                </button>
                <button className="link" onClick={() => ask(!confirm)}>
                  {confirm ? "Giữ lịch" : "Dừng các kỳ còn lại"}
                </button>
              </div>
              {confirm && (
                <button
                  className="btn"
                  onClick={() =>
                    ctx.act({ kind: "schedule", id: first.id, action: "stop" })
                  }
                >
                  Xác nhận dừng {pending.length} kỳ
                </button>
              )}
              <small>
                {paused
                  ? "Tiếp tục sẽ bỏ qua kỳ đã quá hạn."
                  : "Nếu trễ nhiều kỳ, chỉ chạy kỳ gần nhất."}
              </small>
            </>
          )}
        </div>
      )}
      {rows.map((b) => (
        <section key={b.id}>
          <div className="vbar">
            <b>
              {b.occurrence && "Kỳ " + b.occurrence + " · "}
              {b.status}
            </b>
            <small>{deliveryTime(b.due)}</small>
          </div>
          <small>
            {b.sent.length}/{b.target.length} lượt thử · {b.blocked} bị chặn
          </small>
          {b.status === "Chờ gửi" && (
            <button
              className="link"
              onClick={() => ctx.act({ kind: "cancel", id: b.id })}
            >
              {b.series ? "Hủy kỳ " + b.occurrence : "Hủy lịch"}
            </button>
          )}
          {b.status === "Đã chạy thử" &&
            b.channel === "Email" &&
            b.sent.length > 0 && <Performance batch={b} ctx={ctx} />}
        </section>
      ))}
    </article>
  );
}

export function DeliveryHistory({
  ctx,
  channel,
  recurring = false,
}: {
  ctx: Ctx;
  channel: Channel;
  recurring?: boolean;
}) {
  const groups = new Map<string, Batch[]>();
  for (const b of ctx.m.batches) {
    if (
      b.campaign !== ctx.cid ||
      b.channel !== channel ||
      (recurring && !b.series)
    )
      continue;
    const id = b.series ?? b.id;
    const rows = groups.get(id) ?? [];
    rows.push(b);
    groups.set(id, rows);
  }
  return (
    <>
      {channel === "Email" && (
        <div className="vbar">
          <strong>
            {recurring ? "Lịch chăm sóc" : "Lịch sử gửi"} · {groups.size}
          </strong>
          <Clock ctx={ctx} />
          <button className="link" onClick={() => ctx.go("Báo cáo")}>
            Xem báo cáo
          </button>
        </div>
      )}
      {recurring && (
        <article className="card vstack">
          <p>
            Chọn mẫu, nhóm nhận và bật Lặp theo lịch ở mục Email. Có thể so sánh
            hai tiêu đề cho cùng một mẫu. Giờ Việt Nam (UTC+7).
          </p>
          <button className="btn primary" onClick={() => ctx.go("Email")}>
            Tạo lịch từ Email
          </button>
        </article>
      )}
      {[...groups].map(([id, rows]) => (
        <Series key={id} ctx={ctx} rows={rows} />
      ))}
    </>
  );
}
