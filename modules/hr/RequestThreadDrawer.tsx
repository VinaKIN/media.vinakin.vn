import { useState } from "react";
import { Plus, ChevronRight, MessageSquare, CalendarDays } from "lucide-react";
import { isLeave, kinds, roles, sla, type Form, type Kind } from "./types";
import {
  noticeBy,
  shortNotice,
  chosen,
  weekDay,
  mins,
  available,
  canSign,
  duration,
  lateApproval,
  stamp,
  waitingFor,
  vietnam,
} from "./logic/calendar";
import { levels, sampleLimit } from "./logic/commands";
import { Panel, Drawer, Grid, Person, Empty, Badge, field, num, useHr, ShiftSelect, money, uid } from "./ui";
export function RequestForm() {
  const { db, me, today, overlay, save, time } = useHr();
  const old = db.forms.find((f) => f.id === overlay?.id && f.employee === me.id && f.status === "Nháp");
  const [kind, pick] = useState<Kind>(old?.kind ?? overlay?.kind ?? "NGHI_PHEP"),
    [from, setFrom] = useState(old?.from ?? overlay?.day ?? today),
    [to, setTo] = useState(old?.to ?? from),
    [half, part] = useState<Form["half"]>(old?.half ?? overlay?.half ?? "Cả ngày");
  const [amount, total] = useState(old?.amount ?? 0);
  const shift = chosen(db, me, from || today),
    finish = weekDay(from) === 6 ? shift.sat : shift.end;
  const [hour, changeHour] = useState(
    old?.kind === "DI_TRE" ? old.end : old?.kind === "VE_SOM" ? old.start : "",
  );
  const late = kind === "DI_TRE",
    early = kind === "VE_SOM",
    flexible = late || early;
  const single = ["DI_TRE", "VE_SOM", "CAP_NHAT_CONG", "DI_MUON_VE_SOM", "LAM_THEM"].includes(kind);
  const leave = isLeave(kind),
    last = single || (leave && half !== "Cả ngày") ? from : to,
    trip = kind === "CONG_TAC";
  const days = duration(from, last, leave ? half : "Cả ngày", db.policy.holidays);
  const jobs = db.jobs?.filter((j) => j.employee === me.id && j.day >= from && j.day <= last) ?? [];
  const transfer = leave && days >= 1 && jobs.length > 0;
  const requiredNotice = ["NGHI_PHEP", "NGHI_KHONG_LUONG", "KET_HON"].includes(kind);
  const draft: Form = {
    employee: me.id,
    kind,
    from,
    to: last,
    half: leave ? half : "Cả ngày",
    days,
    amount: trip ? amount : 0,
    advance: 0,
    reason: "",
    shift: "",
    start: "",
    end: "",
    project: "",
    id: "",
    status: "Chờ duyệt",
    notes: [],
    steps: [],
    step: 0,
    at: time,
    stageAt: time,
  };
  const steps = levels(draft, sampleLimit);
  function submit(d: FormData, send: boolean) {
    const form = {
      ...draft,
      id: old?.id ?? uid(),
      reason: field(d, "reason"),
      advance: +field(d, "advance"),
      project: field(d, "project"),
      shift: field(d, "shift"),
      start: late ? shift.start : early ? hour : field(d, "start"),
      end: early ? finish : late ? hour : field(d, "end"),
      handover: field(d, "handover"),
      tasks: field(d, "tasks"),
      proof: field(d, "proof"),
    };
    void save(
      { action: send ? "request" : "draft", form },
      send
        ? "Đã gửi " + kinds[kind].toLowerCase() + " để xét duyệt."
        : "Đã lưu nháp trong Đơn từ. Chưa gửi duyệt.",
    );
  }
  return (
    <Drawer
      title={old ? "Chỉnh sửa đơn nháp" : "Tạo đơn"}
      submit={steps.length ? "Gửi đơn" : "Lưu nháp"}
      onSubmit={(d) => submit(d, !!steps.length)}
    >
      <div className="h-row">
        <b>{me.name}</b>
        <small>Còn {num(available(db, me))} ngày phép</small>
      </div>
      <label>
        Loại đơn
        <select
          value={kind}
          name="kind"
          onChange={(e) => {
            pick(e.target.value as Kind);
            part("Cả ngày");
            changeHour("");
          }}
        >
          {Object.entries(kinds)
            .filter(([key]) => key !== "DI_MUON_VE_SOM" || key === kind)
            .map(([key, t]) => (
              <option key={key} value={key}>
                {t}
              </option>
            ))}
        </select>
      </label>
      <div className="h-fields">
        <label>
          Từ ngày
          <input
            name="from"
            type="date"
            value={from}
            required
            onChange={(e) => {
              setFrom(e.target.value);
              if (to < e.target.value || to === from) setTo(e.target.value);
            }}
          />
        </label>
        {!single && (!leave || half === "Cả ngày") && (
          <label>
            Đến ngày
            <input
              required
              min={from}
              name="to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        )}
        {leave && (
          <label>
            Thời lượng
            <select name="half" value={half} onChange={(e) => part(e.target.value as Form["half"])}>
              {["Cả ngày", "Sáng", "Chiều"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        {flexible && (
          <label>
            {late ? "Giờ dự kiến đến" : "Giờ dự kiến về"}
            <input
              type="time"
              value={hour}
              name={late ? "end" : "start"}
              required
              min={shift.start}
              max={finish}
              onChange={(e) => changeHour(e.target.value)}
            />
            <small>
              Ca {shift.start} – {finish}
              {hour
                ? " · " +
                  Math.max(0, late ? mins(hour) - mins(shift.start) : mins(finish) - mins(hour)) +
                  " phút"
                : ""}
            </small>
          </label>
        )}
        {single &&
          !flexible &&
          ["start", "end"].map((k) => (
            <label key={k}>
              {k === "start" ? "Từ giờ" : "Đến giờ"}
              <input type="time" name={k} defaultValue={k === "start" ? old?.start : old?.end} required />
            </label>
          ))}
        {["DOI_CA", "DANG_KY"].includes(kind) && (
          <label>
            Ca đề nghị
            <ShiftSelect value={old?.shift} />
          </label>
        )}
        {trip && (
          <>
            <label>
              Dự toán (₫)
              <input
                type="number"
                required
                name="amount"
                min="0"
                value={amount}
                onChange={(e) => total(+e.target.value)}
              />
            </label>
            <label>
              Tạm ứng (₫)
              <input required type="number" min="0" name="advance" defaultValue={old?.advance ?? 0} />
            </label>
          </>
        )}
      </div>
      {trip && (
        <label>
          Mã điểm hoặc công trình
          <input
            name="project"
            list="trip-points"
            defaultValue={old?.project}
            required
            placeholder="CT-028"
          />
          <datalist id="trip-points">
            {db.sites
              ?.filter((s) => s.site === "CT" && s.from <= last && s.to >= from)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {[s.name, s.customer, s.order].filter(Boolean).join(" · ")}
                </option>
              ))}
          </datalist>
        </label>
      )}
      {old?.notes.length ? <div className="h-warn">{old.notes.at(-1)?.text}</div> : null}
      {requiredNotice && from && (
        <div className={shortNotice(draft, db.policy.holidays) ? "h-warn" : "h-note"}>
          {kind === "KET_HON" && "Nghỉ kết hôn 03 ngày hưởng nguyên lương · Không trừ phép năm. "}
          Báo trước 2 ngày làm việc · Hạn {stamp(noticeBy(from, db.policy.holidays))}.
          {shortNotice(draft, db.policy.holidays) &&
            " Đã qua hạn nhắc. Đơn vẫn được tiếp nhận để quản lý kiểm tra."}
        </div>
      )}
      {leave && (
        <details open={transfer} key={String(transfer)}>
          <summary>Bàn giao công việc {transfer ? "· Bắt buộc" : ""}</summary>
          <div className="h-stack">
            <label>
              Người nhận bàn giao
              <select name="handover" required={transfer} defaultValue={old?.handover || ""}>
                <option value="">Chọn nhân viên</option>
                {db.employees
                  .filter((p) => p.active && p.id !== me.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.id}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Nội dung bàn giao
              <textarea
                name="tasks"
                maxLength={500}
                required={transfer}
                defaultValue={
                  old?.tasks ||
                  jobs
                    .map((j) => j.project + " · " + j.item)
                    .join(", ")
                    .slice(0, 500)
                }
              />
            </label>
          </div>
        </details>
      )}
      {(leave || trip) && (
        <details>
          <summary>Chứng từ minh họa</summary>
          <label>
            Mã hoặc tên chứng từ mẫu
            <input
              name="proof"
              maxLength={120}
              defaultValue={old?.proof}
              placeholder="Chỉ nhập thông tin giả"
            />
          </label>
        </details>
      )}
      <label>
        {trip ? "Lịch trình và ghi chú khảo sát" : "Lý do"}
        <textarea name="reason" defaultValue={old?.reason} required maxLength={360} rows={3} />
      </label>
      <div className="h-note">
        {leave && (
          <p>
            Nghỉ {num(days)} ngày làm việc{" "}
            {kind === "NGHI_PHEP" && "· Còn " + num(available(db, me) - days) + " ngày sau khi gửi"}
          </p>
        )}
        {steps.length
          ? "Người duyệt · " + steps.map((r) => roles[r]).join(" → ")
          : "Cấp duyệt chưa cấu hình. Bạn có thể lưu nháp và gửi sau."}
        {trip && (
          <p>
            {money(amount)} · Ngưỡng duyệt mẫu {money(sampleLimit)}. Không phát sinh thanh toán.
          </p>
        )}
      </div>
      {!!steps.length && (
        <button type="button" onClick={(e) => submit(new FormData(e.currentTarget.form!), false)}>
          Lưu nháp
        </button>
      )}
    </Drawer>
  );
}
export function Thread({ f }: { f: Form }) {
  const { me, role, time, label, save, busy, today, portable, go } = useHr();
  const { db } = useHr();
  const [text, write] = useState(""),
    [choice, decide] = useState<"approve" | "reject" | "withdraw" | "return">(),
    [cost, setCost] = useState(0),
    [proof, setProof] = useState("");
  const own = f.employee === me.id,
    w = waitingFor(f, time, db.cover),
    sign = canSign(f, me.id, time, db.cover);
  const admin = role === "hr" || role === "director" || f.steps.includes(role);
  if (!own && !admin) return null;
  const trip = f.kind === "CONG_TAC";
  return (
    <Drawer title={kinds[f.kind]}>
      <div className="h-row">
        <b>{label(f.employee)}</b>
        <Badge text={f.status} action={() => go("requests", { status: f.status, kind: f.kind })} />
      </div>
      <p>
        {stamp(f.from)}
        {f.to !== f.from ? " – " + stamp(f.to) : ""} · {f.half}{" "}
        {isLeave(f.kind) && " · " + num(f.days) + " ngày"}
      </p>
      {f.start && (
        <p>
          {f.start} – {f.end}
        </p>
      )}
      {f.shift && <p>Ca · {f.shift}</p>}
      <div className="h-note">{f.reason}</div>
      {shortNotice(f, db.policy.holidays) && <div className="h-warn">Thông báo chưa đủ 2 ngày làm việc.</div>}
      {f.handover && (
        <p>
          Bàn giao cho {label(f.handover)} · {f.tasks}
        </p>
      )}
      {f.proof && <p>Chứng từ mẫu · {f.proof}</p>}
      {trip && (
        <>
          <h3>{f.project} · Khảo sát</h3>
          <p>
            Dự toán {money(f.amount)} · Tạm ứng {money(f.advance)}
          </p>
          {f.status === "Đã duyệt" && (
            <>
              <p>Lịch công tác đã duyệt hiển thị trong lịch cá nhân. Vẫn cần chấm công riêng.</p>
              <a
                href={
                  portable
                    ? "business.html#crm-activities?tour=all&vt=week"
                    : "/crm/activities?tour=all&vt=week"
                }
              >
                Mở kế hoạch tuần trong CRM ↗
              </a>
            </>
          )}
          {f.settled !== undefined ? (
            <p>
              {f.receipt} · {money(f.settled)} · {f.advance > f.settled ? "Hoàn lại" : "Chi thêm"}{" "}
              {money(Math.abs(f.settled - f.advance))}
            </p>
          ) : (
            own &&
            f.status === "Đã duyệt" &&
            f.to <= today && (
              <>
                <label>
                  Thực chi (₫)
                  <input type="number" min="0" value={cost} onChange={(e) => setCost(+e.target.value)} />
                </label>
                <label>
                  Mã chứng từ mẫu
                  <input value={proof} onChange={(e) => setProof(e.target.value)} />
                </label>
                <button
                  type="button"
                  disabled={busy || !proof.trim()}
                  onClick={() =>
                    void save(
                      {
                        action: "settle",
                        id: f.id,
                        amount: cost,
                        receipt: proof,
                      },
                      "Đã ghi quyết toán mẫu.",
                      true,
                    )
                  }
                >
                  Ghi quyết toán · {money(cost)}
                </button>
              </>
            )
          )}
        </>
      )}
      <div className="h-wrap">
        <Badge text={kinds[f.kind]} action={() => go("requests", { kind: f.kind })} />
        {lateApproval(f, time) && (
          <Badge text={sla.QUA_HAN_DUYET} action={() => go("requests", { status: sla.QUA_HAN_DUYET })} />
        )}
      </div>
      <h3>Luồng phê duyệt</h3>
      <div className="h-wrap">
        {f.steps.map((r, i) => (
          <Badge key={r} text={(i < f.step ? "Đã duyệt · " : i === f.step && w ? "Chờ " : "") + roles[r]} />
        ))}
      </div>
      {w && (
        <p>
          {lateApproval(f, time) ? "Đã quá 24 giờ · " : "Đang chờ "}
          {roles[w]}
          {w !== f.steps[f.step] && " · Thay trưởng bộ phận"}
        </p>
      )}
      <h3>Trao đổi · {f.notes.length}</h3>
      {f.notes.map((n, i) => (
        <div className="h-bubble" key={i}>
          <small>
            {label(n.by)} · {stamp(vietnam(n.at))} {vietnam(n.at).slice(11)}
          </small>
          <p>{n.text}</p>
        </div>
      ))}
      <label>
        Phản hồi
        <textarea
          rows={2}
          maxLength={360}
          value={text}
          onChange={(e) => write(e.target.value)}
          placeholder="Nhập bình luận hoặc lý do từ chối"
        />
      </label>
      {choice ? (
        <div className="h-note">
          <b>
            {choice === "approve"
              ? "Duyệt"
              : choice === "reject"
                ? "Từ chối"
                : choice === "return"
                  ? "Trả lại"
                  : "Rút"}{" "}
            đơn của {label(f.employee)}
            {trip && " · " + money(f.amount)}?
          </b>
          <div className="h-wrap">
            <button type="button" onClick={() => decide(undefined)}>
              Quay lại
            </button>
            <button
              type="button"
              className="h-main"
              disabled={busy}
              onClick={async () => {
                if (
                  await save(
                    { action: choice, id: f.id, note: text },
                    "Đã cập nhật đơn.",
                    choice !== "return",
                  )
                ) {
                  write("");
                  decide(undefined);
                }
              }}
            >
              Xác nhận
            </button>
          </div>
        </div>
      ) : (
        <div className="h-wrap">
          <button
            type="button"
            disabled={!text.trim() || busy}
            onClick={async () => {
              if (await save({ action: "comment", id: f.id, note: text }, "Đã gửi bình luận.", true))
                write("");
            }}
          >
            <MessageSquare size={15} />
            Gửi trao đổi
          </button>
          {sign && (
            <>
              <button type="button" onClick={() => decide("return")}>
                Yêu cầu bổ sung
              </button>
              {!["KET_HON", "CON_KET_HON"].includes(f.kind) && (
                <button type="button" onClick={() => decide("reject")}>
                  Từ chối
                </button>
              )}
              <button type="button" className="h-main" onClick={() => decide("approve")}>
                Duyệt đơn
              </button>
            </>
          )}
          {own && w && (
            <button type="button" onClick={() => decide("withdraw")}>
              Rút đơn
            </button>
          )}
        </div>
      )}
    </Drawer>
  );
}
export function Requests() {
  const { page, db, selected, me, time, forms, label, show, filter, filterBy, manager } = useHr();
  const approval = page === "approval",
    plan = page === "plan",
    reg = page === "registration";
  const list = forms.filter(
    (f) =>
      (!approval || canSign(f, me.id, time, db.cover)) &&
      (!plan || isLeave(f.kind)) &&
      (!reg || ["DOI_CA", "DANG_KY"].includes(f.kind)) &&
      (!filter.status ||
        (filter.status === sla.QUA_HAN_DUYET ? lateApproval(f, time) : filter.status === f.status)),
  );
  if (page === "leaves")
    return (
      <Panel title="Số dư phép năm">
        <Grid
          heads={["Nhân viên", "Đầu kỳ", "Đã dùng", "Đang giữ", "Còn lại"]}
          rows={selected.map((p) => {
            const sum = (s: string) =>
              db.forms
                .filter((f) => f.employee === p.id && f.kind === "NGHI_PHEP" && f.status === s)
                .reduce((n, f) => n + f.days, 0);
            return [
              <Person key={p.id} p={p} />,
              num(p.balance),
              num(sum("Đã duyệt")),
              num(sum("Chờ duyệt")),
              num(available(db, p)) + " ngày",
            ];
          })}
        />
      </Panel>
    );
  const proofs = db.punches.filter(
    (p) =>
      approval &&
      manager &&
      p.employee !== me.id &&
      selected.some((e) => e.id === p.employee) &&
      p.issues.length &&
      !db.reviews.some((r) => r.id === p.id) &&
      (!filter.from || (p.day >= filter.from && p.day <= filter.to)),
  );
  return (
    <>
      {proofs.length > 0 && (
        <Panel title="Mốc chấm công chờ xác minh">
          {proofs.map((v) => (
            <button key={v.id} className="h-line" onClick={() => show({ type: "review", id: v.id })}>
              <div>
                <b>
                  {label(v.employee)} · {stamp(v.day)} {v.time}
                </b>
                <small>{v.issues.join(" · ")}</small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
        </Panel>
      )}
      <Panel
        title={
          (approval
            ? "Đơn chờ tôi duyệt"
            : plan
              ? "Kế hoạch nghỉ"
              : reg
                ? "Đăng ký và đổi ca"
                : "Danh sách đơn") +
          " · " +
          list.length
        }
        action={
          !approval && (
            <button
              className="h-main"
              onClick={() =>
                show(
                  !reg && !filter.kind && !plan
                    ? { type: "groups" }
                    : {
                        type: "form",
                        kind: reg ? "DANG_KY" : (filter.kind as Kind) || undefined,
                      },
                )
              }
            >
              <Plus size={16} />
              Tạo đơn
            </button>
          )
        }
      >
        {!reg && (
          <div className="h-pad h-wrap">
            {page === "requests" && <button onClick={() => show({ type: "bin" })}>Thùng rác của tôi</button>}
            <select
              aria-label="Loại đơn"
              value={filter.kind}
              onChange={(e) => filterBy({ kind: e.target.value })}
            >
              <option value="">Mọi loại đơn</option>
              {Object.entries(kinds)
                .filter(([k]) => !plan || isLeave(k))
                .map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
            </select>
          </div>
        )}
        {!list.length ? (
          <Empty>Không có đơn phù hợp.</Empty>
        ) : (
          list.map((f) => (
            <button
              className="h-line"
              key={f.id}
              onClick={() =>
                show({
                  type: f.status === "Nháp" ? "form" : "thread",
                  id: f.id,
                })
              }
            >
              <CalendarDays size={18} />
              <div>
                <b>
                  {kinds[f.kind]} · {label(f.employee)}
                </b>
                <small>
                  {stamp(f.from)}
                  {f.from !== f.to ? " – " + stamp(f.to) : ""} · {f.half}
                  {f.notes.length ? " · " + f.notes.length + " phản hồi" : ""}
                </small>
              </div>
              <Badge text={lateApproval(f, time) ? sla.QUA_HAN_DUYET : f.status} />
              <ChevronRight size={16} />
            </button>
          ))
        )}
      </Panel>
    </>
  );
}
