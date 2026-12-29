import { useState } from "react";
import { ArrowRight, CheckCircle2, Clock3 } from "lucide-react";
import type { Context } from "./Forms";
import {
  cash,
  closePeriod,
  dateVN,
  intake,
  locked,
  move,
  pay,
  scores,
  shifts,
  sources,
  steps,
  units,
  type Task,
  type Action,
  type Book,
} from "./logic/model";

type Props = Context & { masked?: boolean; role: string; id: string; portable: boolean };
export const owner = (t: Task) => (t.stage === 0 ? t.tech : t.sales);
export const status = (t: Task) =>
  ["", "Chờ quản lý duyệt hủy", "Chờ giám đốc duyệt hủy", "Đã hủy"][t.cancel] ||
  (t.extra === 1 ? "Chờ duyệt phát sinh" : steps[t.stage]);
export const label = (b: Book, id: string) =>
  b.staff.find((p) => p.id === id)?.name ?? id;
export function Detail(props: Props) {
  const { app, id, b, period, save, role, portable } = props;
  const [tab, setTab] = useState(0);
  const p = b.staff.find((v) => v.id === id);
  const task = b.tasks.find((t) => t.id === id);
  const entry = b.entries.find((e) => e.person === id && e.period === period);
  const panels =
    app === "people"
      ? ["Hồ sơ", "Công việc và KPI"]
      : app === "payroll"
        ? ["Phiếu lương", "Cách tính"]
        : ["Bàn giao", "Lịch sử"];
  const href = (page: string) => (portable ? page + ".html" : "/" + page);
  const switcher = (
    <div className="ts-tabs">
      {panels.map((s, i) => (
        <button key={s} aria-pressed={i === tab} onClick={() => setTab(i)}>
          {s}
        </button>
      ))}
    </div>
  );
  if (app === "people" && p) {
    const jobs = b.tasks.filter((t) => t.tech === id || t.sales === id);
    return (
      <>
        <div className="ts-body">
          <div className="ts-identity">
            <b>{p.name}</b>
            <small>
              {id} · {p.title}
            </small>
          </div>
          {switcher}
          {tab === 0 ? (
            <>
              <div className="ts-pairs">
                {Object.entries({
                  "Bộ phận": units[p.org],
                  "Ca làm việc": shifts[p.shift],
                  "Ngày vào làm": dateVN(p.joined),
                  "Trạng thái": intake[p.phase],
                }).map(([k, v]) => (
                  <div key={k}>
                    {k}
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              <h3>Tiếp nhận nhân viên</h3>
              {intake.map((s, i) => (
                <div className="ts-row" key={s}>
                  {i <= p.phase ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <Clock3 size={18} />
                  )}
                  {s}
                  {i === p.phase && <span className="ts-pill">Hiện tại</span>}
                </div>
              ))}
              <a className="ts-link" href={href("hr")}>
                Mở Chấm công <ArrowRight size={16} />
              </a>
              <small>
                Hồ sơ thử chỉ dùng chung trong ba trang mới. Chấm công giữ sổ
                riêng.
              </small>
            </>
          ) : (
            <>
              <b>
                {scores(b, id, period)} điểm trong kỳ {period}
              </b>
              {jobs.map((t) => (
                <a
                  className="ts-box"
                  key={t.id}
                  href={href("workflow") + "?view=" + t.id}
                >
                  {t.name} · {status(t)}
                </a>
              ))}
              {!jobs.length && <p>Nhân viên chưa có công việc.</p>}
            </>
          )}
        </div>
        {p.phase < 2 && role === "hr" && (
          <div className="ts-actions">
            <button
              className="ts-btn ts-main"
              onClick={() => {
                const next = structuredClone(b);
                next.staff.find((v) => v.id === id)!.phase =
                  p.phase === 0 && b.config.requireHandover ? 1 : 2;
                save(next, "Đã cập nhật tiếp nhận.");
              }}
            >
              {p.phase === 0 ? "Xác minh hồ sơ" : "Hoàn tất bàn giao"}
            </button>
          </div>
        )}
      </>
    );
  }
  if (app === "payroll" && p && entry) {
    const s = pay(b, entry);
    const amount = (v:number) => props.masked ? "••••••" : cash(v);
    return (
      <div className="ts-body">
        <div className="ts-identity">
          <b>{p.name}</b>
          <small>
            {id} · {period} · {locked(b, period) ? "Đã chốt" : "Tạm tính"}
          </small>
        </div>
        {switcher}
        {tab === 0 ? (
          <>
            <div className="ts-pairs">
              {Object.entries({
                "Lương theo công": s.fixed,
                "Hiệu suất": s.bonus,
                "Thưởng doanh số": entry.sales,
                "Tiền sản phẩm": entry.product,
                "Thu nhập khác": entry.other,
                "Khấu trừ khác": -entry.deduct,
                "Tạm ứng": -entry.advance,
              }).map(([k, v]) => (
                <div key={k}>
                  {k}
                  <b>{amount(v || 0)}</b>
                </div>
              ))}
            </div>
            <div className="ts-identity">
              Thực nhận<b>{amount(s.net)}</b>
            </div>
          </>
        ) : (
          <>
            <p>Lương cơ bản · {amount(entry.base)}</p>
            <p>{props.masked ? "Đang che số tiền và hệ số tính lương" : s.formula}</p>
            <p>Công thức áp dụng · {s.source}</p>
            <p>
              {s.points} điểm KPI · Hiệu suất {amount(s.bonus)}
            </p>
            <small>
              Tổng lương theo công, hiệu suất, thưởng và thu nhập khác trừ khấu
              trừ và tạm ứng. Làm tròn từng khoản đến đồng.
            </small>
          </>
        )}
      </div>
    );
  }
  if (app === "workflow" && task)
    return (
      <>
        {switcher}
        <div hidden={tab !== 0}>
          <Handoff {...props} task={task} />
        </div>
        {tab === 1 && (
          <div className="ts-body">
            {task.history.map((line, i) => (
              <p key={i} className="ts-box">
                {line}
              </p>
            ))}
          </div>
        )}
      </>
    );
  return <p className="ts-body">Không có bản ghi trong phạm vi này.</p>;
}
function Handoff({
  b,
  task: t,
  role,
  today,
  save,
  dirty,
}: Props & { task: Task }) {
  const [area, setArea] = useState(t.area ? String(t.area) : "");
  const [note, setNote] = useState("");
  const [error, fail] = useState("");
  const lead = role === "manager",
    director = role === "director";
  const mine = owner(t) === role;
  const canMove = (mine || lead) && t.stage < 3 && !t.cancel;
  const reviewer = t.cancel === 1 ? lead : t.cancel === 2 && director;
  const action = (key: Action, title: string, primary = false) => (
    <button
      className={"ts-btn" + (primary ? " ts-main" : "")}
      onClick={() => {
        const copy = structuredClone(b);
        try {
          move(
            copy,
            t.id,
            key,
            today,
            role,
            note,
            Number(area.replace(",", ".")),
          );
          save(copy, t.id + " · " + title);
        } catch (e) {
          fail(e instanceof Error ? e.message : "Kiểm tra dữ liệu.");
        }
      }}
    >
      {title}
    </button>
  );
  return (
    <>
      <div className="ts-body">
        <div className="ts-identity">
          <small>
            {t.id} · {dateVN(t.due)}
          </small>
          <b>{t.name}</b>
          <span>{status(t)}</span>
        </div>
        <div className="ts-track">
          {steps.map((s, i) => (
            <span key={s} data-on={i <= t.stage}>
              {i + 1}. {s}
            </span>
          ))}
        </div>
        <div className="ts-pairs">
          <div>
            Kỹ thuật<b>{label(b, t.tech)}</b>
          </div>
          <div>
            Kinh doanh<b>{label(b, t.sales)}</b>
          </div>
          <div>
            KPI gốc
            <b>
              {t.points} điểm · {t.earned ? "Đã tính " + t.earned : "Chưa tính"}
            </b>
          </div>
        </div>
        {t.extra > 0 && (
          <p className="ts-box">
            {t.extra === 1 ? "Chờ duyệt" : "Đã cộng 1 điểm"} · {t.reason}
          </p>
        )}
        {t.cancel > 0 && <p>{t.history.slice(-2).join(" · ")}</p>}
        {!t.stage && canMove ? (
          <div className="ts-grid ts-drawing">
            <svg
              viewBox="0 0 200 135"
              role="img"
              aria-label="Sơ đồ minh họa khung kính ba cánh"
            >
              <g stroke="currentColor" fill="none">
                <path d="M18 24H182V114H18Z M23 29H177V109H23Z M74 29V109M126 29V109M18 18V9M182 18V9M18 14H182M10 24V114M5 24H15M5 114H15" />
                <path
                  strokeDasharray="4 4"
                  d="M23 29L74 69L23 109M177 29L126 69L177 109"
                />
              </g>
              <text
                x="100"
                y="129"
                textAnchor="middle"
                fill="currentColor"
                fontSize="10"
              >
                Bản vẽ minh họa
              </text>
            </svg>
            <label>
              Diện tích thực đo (m²)
              <input
                inputMode="decimal"
                placeholder="Ví dụ 12,5"
                value={area}
                onChange={(e) => {
                  dirty();
                  setArea(e.target.value);
                }}
              />
              Người nhận · {label(b, t.sales)}
            </label>
          </div>
        ) : (
          <p>Diện tích · {t.area ? t.area + " m²" : "Chưa đo"}</p>
        )}
        {t.cancel === 0 && !director && (
          <label>
            Ghi chú / lý do
            <textarea
              rows={3}
              maxLength={150}
              value={note}
              onChange={(e) => {
                dirty();
                setNote(e.target.value);
              }}
              placeholder="Bắt buộc khi làm lại, phát sinh hoặc đề nghị hủy"
            />
          </label>
        )}
        {t.cancel === 0 && !mine && !lead && t.stage < 3 && (
          <p>Đang chờ {label(b, owner(t))} bàn giao.</p>
        )}
        {error && (
          <p className="ts-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="ts-actions">
        {reviewer && (
          <>
            {action("decline", "Từ chối hủy")}
            {action("approve", "Duyệt hủy", true)}
          </>
        )}
        {!t.cancel && (
          <>
            {lead && t.stage > 0 && action("back", "Yêu cầu làm lại")}
            {lead && t.extra === 1 && (
              <>
                {action("deny", "Từ chối phát sinh")}
                {action("accept", "Duyệt +1 điểm", true)}
              </>
            )}
            {role === t.tech &&
              !!t.earned &&
              !t.extra &&
              action("extra", "Đề nghị phát sinh")}
            {mine && t.stage < 3 && action("cancel", "Đề nghị hủy")}
            {canMove &&
              action(
                "next",
                [
                  "Bàn giao kinh doanh",
                  "Chuyển gửi báo giá",
                  "Xác nhận hoàn thành",
                ][t.stage],
                true,
              )}
          </>
        )}
      </div>
    </>
  );
}
export function Review({
  b,
  period,
  save,
  role,
  dirty,
  masked,
}: Context & { role: string;masked?: boolean }) {
  const [selected, set] = useState(b.checks[period] ?? []);
  const [error, fail] = useState("");
  const done = locked(b, period);
  const rows = b.entries.filter((e) => e.period === period);
  const totals = rows.reduce(
    (sum, e) =>
      [
        e.days,
        pay(b, e).points,
        e.sales,
        e.product,
        e.other,
        e.deduct,
        e.advance,
      ].map((n, i) => sum[i] + n),
    sources.map(() => 0),
  );
  return (
    <>
      <div className="ts-body">
        <h3>
          Kỳ {period} · {rows.length} nhân viên
        </h3>
        <p>
          Đối chiếu tổng từ các dòng mẫu. KPI lấy từ Workflow. Kế toán xác nhận
          từng nguồn, Giám đốc chốt kỳ.
        </p>
        {sources.map((name, i) => (
          <label className="ts-check ts-box" key={name}>
            <input
              type="checkbox"
              checked={selected.includes(i)}
              disabled={done || role !== "finance" || !rows.length}
              onChange={(e) => {
                dirty();
                set(
                  e.target.checked
                    ? [...selected, i]
                    : selected.filter((n) => n !== i),
                );
              }}
            />
            {name}
            <b>
              {i > 1 ? masked ? "••••••" : cash(totals[i]) : totals[i] + (i ? " điểm" : " công")}
            </b>
          </label>
        ))}
        <p>
          {done ? "Đã chốt kỳ." : selected.length + "/7 nguồn đã kiểm tra."}
        </p>
        {error && (
          <p className="ts-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {!done && (
        <div className="ts-actions">
          {role === "finance" ? (
            <button
              className="ts-btn ts-main"
              disabled={!rows.length}
              onClick={() =>
                save(
                  { ...b, checks: { ...b.checks, [period]: selected } },
                  "Đã lưu đối soát.",
                )
              }
            >
              Lưu đối soát
            </button>
          ) : (
            role === "director" && (
              <button
                className="ts-btn ts-main"
                disabled={selected.length !== 7}
                onClick={() => {
                  const next = structuredClone(b);
                  try {
                    closePeriod(next, period);
                    save(next, "Đã chốt phiếu lương mẫu.");
                  } catch (e) {
                    fail(e instanceof Error ? e.message : "Kiểm tra dữ liệu.");
                  }
                }}
              >
                Chốt và phát hành phiếu mẫu
              </button>
            )
          )}
        </div>
      )}
    </>
  );
}
