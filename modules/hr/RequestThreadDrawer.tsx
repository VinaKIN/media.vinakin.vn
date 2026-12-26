import { PunchInbox } from "./PunchInbox";
import { canVerifyPunch } from "./logic/punch-proof";
import { reviewState } from "./logic/calendar";
import { bulkEligible, decisionFlags } from "./logic/decision";
import { checkOvertime } from "./logic/overtime-account";
import { awaitingPeer } from "./logic/swap";
import { useState } from "react";
import { Plus, ChevronRight, MessageSquare, CalendarDays } from "lucide-react";
import { isLeave, kinds, roles, sla, type Form, type Kind } from "./types";
import {
  workday,
  scheduleOn,
  after,
  mins,
  available,
  canSign,
  scheduledDuration,
  lateApproval,
  stamp,
  waitingFor,
  vietnam,
} from "./logic/calendar";
import { levels, sampleLimit } from "./logic/commands";
import { ruleFor } from "./request-options";
import { roleOf, employed } from "./logic/calendar";
import { approvalPath, mayFileFor, canReviewRecall } from "./logic/request-rules";
import { PrintRequest, projectColumns } from "./Templates";
import { defaultTemplates, formLabels } from "./template-options";
import { download } from "./ImportWizard3Step";
import { durationFor } from "./logic/leave";
import { rulesOn } from "./logic/rules";
import { annualAccount, requestBalance } from "./logic/ledger";
import { leaveReview, noticeFor, leaveType, leavePlan } from "./logic/leave";
import { OvertimeForecast } from "./OvertimeView";
import { benefitLabels } from "./overtime-options";
import { reasons, ReasonSchema } from "./punctuality-options";
import { compFund } from "./logic/overtime-account";
import { durationText } from "./logic/overtime";
import { Panel, Drawer, Grid, Person, Empty, Badge, field, num, useHr, ShiftSelect, money, uid } from "./ui";
export function RequestForm() {
  const { db, me: actor, today, overlay, save, time } = useHr();
  const old = db.forms.find((f) => f.id === overlay?.id && f.employee === actor.id && f.status === "Nháp");
  const [kind, pick] = useState<Kind>(old?.kind ?? overlay?.kind ?? "NGHI_PHEP"),
    [from, setFrom] = useState(old?.from ?? overlay?.day ?? today),
    [to, setTo] = useState(old?.to ?? from),
    [half, part] = useState<Form["half"]>(old?.half ?? overlay?.half ?? "Cả ngày");
  const [fileFor, target] = useState(""),
    [override, setOverride] = useState(old?.dayOverride?.toString() ?? "");
  const candidates = old ? [] : db.employees.filter((p) => mayFileFor(db, actor.id, p, kind, today));
  const me = candidates.find((p) => p.id === fileFor) ?? actor;
  const proxy = actor.id !== me.id;
  const correction = kind === "CAP_NHAT_CONG" && from ? workday(db, me, from, today) : undefined;
  const excel =
    correction && !proxy && (overlay?.tab === 1 || old?.excelId)
      ? db.comparisons?.find(
          (x) => x.employee === actor.id && x.day === from && (!old?.excelId || x.id === old.excelId),
        )
      : undefined;
  const [amount, total] = useState(old?.amount ?? 0);
  const [otStart, setOTStart] = useState(old?.start ?? ""),
    [otEnd, setOTEnd] = useState(old?.end ?? ""),
    [choice, choose] = useState<Form["otChoice"]>(old?.otChoice);
  const { shift, short, overtime } = scheduleOn(db, me, from || today),
    finish = short ? shift.sat : shift.end;
  const [hour, changeHour] = useState(
    old?.kind === "DI_TRE" ? old.end : old?.kind === "VE_SOM" ? old.start : "",
  );
  const late = kind === "DI_TRE",
    early = kind === "VE_SOM",
    flexible = late || early;
  const [peer, setPeer] = useState(old?.peer ?? "");
  const swap = kind === "DOI_CA" && !proxy && !!peer.trim();
  const single = swap || ["DI_TRE", "VE_SOM", "CAP_NHAT_CONG", "DI_MUON_VE_SOM", "LAM_THEM"].includes(kind);
  const leave = isLeave(kind),
    last = single || (leave && half !== "Cả ngày") ? from : to,
    trip = kind === "CONG_TAC";
  const config = rulesOn(db, me, today).requests;
  const fieldRule = ruleFor(config, kind);
  const originalDays = scheduledDuration(db, me, from, last, leave ? half : "Cả ngày");
  const calculated =
    leave && from && last
      ? durationFor(db, me, { from, to: last, half }, today).reduce((sum, x) => sum + x.days, 0)
      : originalDays;
  const adjustable = leave && fieldRule.adjust && kind !== "BU";
  const days = adjustable && override ? +override : calculated;
  const jobs = db.jobs?.filter((j) => j.employee === me.id && j.day >= from && j.day <= last) ?? [];
  const transfer = leave && Math.max(days, originalDays) >= 1 && jobs.length > 0;
  const draft: Form = {
    employee: me.id,
    filedBy: proxy ? actor.id : undefined,
    dayOverride: adjustable && override ? +override : undefined,
    kind,
    from,
    to: last,
    half: leave ? half : "Cả ngày",
    days,
    amount: trip ? amount : 0,
    advance: 0,
    reason: "",
    shift: "",
    start: kind === "LAM_THEM" ? otStart : "",
    end: kind === "LAM_THEM" ? otEnd : "",
    otChoice: kind === "LAM_THEM" && overtime.choose ? choice : undefined,
    project: "",
    id: "",
    status: "Chờ duyệt",
    notes: [],
    steps: [],
    step: 0,
    at: time,
    stageAt: time,
  };
  const steps = approvalPath(
    db,
    me,
    draft,
    levels({ ...draft, days: Math.max(originalDays, days) }, sampleLimit),
    fieldRule,
  );
  const deadline = noticeFor(db, me, draft);
  const rule = leaveType(db, me, from || today, kind);
  const review = leave && rule?.proof !== "yes" ? leaveReview(db, me, draft) : "";
  const account = rule?.deduct && from ? requestBalance(db, me, today, from) : undefined;
  function submit(d: FormData, send: boolean) {
    const form = {
      ...draft,
      id: old?.id ?? uid(),
      excelId: excel?.id,
      reason: field(d, "reason"),
      overrideReason: draft.dayOverride !== undefined ? field(d, "overrideReason") : undefined,
      fields: fieldRule.fields
        .filter((x) => x.visible)
        .map((x, i) => ({ label: x.label, value: field(d, "extra" + i) })),
      reasonGroup: flexible ? ReasonSchema.parse(field(d, "reasonGroup")) : undefined,
      advance: +field(d, "advance"),
      project: field(d, "project"),
      peer: swap ? peer.trim() : undefined,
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
      {candidates.length > 0 && (
        <label>
          Người làm đơn
          <select
            value={me.id}
            onChange={(e) => {
              target(e.target.value);
              setOverride("");
            }}
          >
            <option value={actor.id}>Tôi · {actor.name}</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                Lập hộ · {p.name} ({p.code})
              </option>
            ))}
          </select>
        </label>
      )}
      {proxy && (
        <div className="h-note">
          Người được lập hộ nhận thông báo và có thể phản đối. Bạn không được duyệt đơn này.
        </div>
      )}
      <div className="h-row">
        <b>{me.name}</b>
        <small>Còn {num(available(db, me, today))} ngày phép</small>
      </div>
      <label>
        Loại đơn
        <select
          value={kind}
          name="kind"
          onChange={(e) => {
            pick(e.target.value as Kind);
            setPeer("");
            target("");
            setOverride("");
            part("Cả ngày");
            changeHour("");
          }}
        >
          {Object.entries(kinds)
            .filter(
              ([key]) => key === kind || (key !== "DI_MUON_VE_SOM" && ruleFor(config, key as Kind).enabled),
            )
            .filter(([k]) => {
              const t = leaveType(db, me, from || today, k);
              return k === kind || !t || (t.active && (!t.title || t.title === me.title));
            })
            .map(([key, t]) => (
              <option key={key} value={key}>
                {leaveType(db, me, from || today, key)?.name ?? t}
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
            Nhóm lý do *
            <select name="reasonGroup" defaultValue={old?.reasonGroup ?? "other"} required>
              {Object.entries(reasons).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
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
              min={shift.start < finish ? shift.start : undefined}
              max={shift.start < finish ? finish : undefined}
              onChange={(e) => changeHour(e.target.value)}
            />
            <small>
              Ca {shift.start} – {finish}
              {hour
                ? " · " +
                  Math.max(
                    0,
                    late
                      ? after(mins(shift.start), hour) - mins(shift.start)
                      : after(mins(shift.start), finish) - after(mins(shift.start), hour),
                  ) +
                  " phút"
                : ""}
            </small>
          </label>
        )}
        {correction && (
          <div className="h-note">
            Ca {shift.id} · Mốc hợp lệ {correction.arrive || "—"} – {correction.depart || "—"} ·{" "}
            {num(correction.credit)} công.{" "}
            {excel && (
              <>
                Excel {excel.start || "—"} – {excel.end || "—"} · {excel.id}.{" "}
              </>
            )}
            Kiểm tra giờ đề nghị trước khi gửi. Quản lý duyệt mới cập nhật công.
          </div>
        )}
        {single &&
          !flexible &&
          ["start", "end"].map((k) => (
            <label key={k}>
              {k === "start" ? "Từ giờ" : "Đến giờ"}
              {kind === "LAM_THEM" ? (
                <input
                  type="time"
                  name={k}
                  value={k === "start" ? otStart : otEnd}
                  onChange={(e) => (k === "start" ? setOTStart : setOTEnd)(e.target.value)}
                  required
                />
              ) : (
                <input
                  type="time"
                  key={from + kind + me.id}
                  name={k}
                  defaultValue={
                    k === "start"
                      ? old?.start || excel?.start || correction?.arrive
                      : old?.end || excel?.end || correction?.depart
                  }
                  required
                />
              )}
            </label>
          ))}
        {kind === "DOI_CA" && !proxy && (
          <>
            <p>
              Ca hiện tại · {shift.name} ({shift.start} – {finish})
            </p>
            <label>
              Mã đồng nghiệp đổi cùng ngày
              <input
                value={peer}
                onChange={(e) => setPeer(e.target.value)}
                placeholder="Để trống nếu chỉ đổi ca cá nhân"
              />
            </label>
            {swap && (
              <small>
                Chọn ca hiện tại của đồng nghiệp bên dưới. Đồng nghiệp đồng ý trước, sau đó đủ quản lý trực
                tiếp của hai bên và các cấp duyệt bắt buộc.
              </small>
            )}
          </>
        )}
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
      {kind === "LAM_THEM" && (
        <>
          {overtime.choose && (
            <label>
              Hình thức hưởng
              <select
                value={choice ?? ""}
                onChange={(e) => choose((e.target.value || undefined) as Form["otChoice"])}
              >
                <option value="">Theo khung giờ</option>
                <option value="pay">Hưởng lương</option>
                <option value="comp">Nghỉ bù</option>
              </select>
            </label>
          )}
          <OvertimeForecast db={db} p={me} f={draft} today={today} />
        </>
      )}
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

      {review && <div className="h-warn">{review}</div>}
      {deadline && (
        <div className={deadline.late ? "h-warn" : "h-note"}>
          {kind === "KET_HON" && "Nghỉ kết hôn tối đa 3 ngày hưởng nguyên lương. "}
          Báo trước {deadline.days} ngày làm việc · Hạn {stamp(deadline.due)}.
          {deadline.late && " Đã qua hạn nhắc. Đơn vẫn được tiếp nhận để quản lý kiểm tra."}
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
      {(leave || trip || fieldRule.proof !== "auto") && (
        <details open={rule?.proof === "yes" || fieldRule.proof === "required" || undefined}>
          <summary>Chứng từ minh họa {rule?.proof === "yes" ? "· Bắt buộc" : ""}</summary>
          <label>
            Mã hoặc tên chứng từ mẫu
            <input
              name="proof"
              required={fieldRule.proof === "required"}
              maxLength={120}
              defaultValue={old?.proof}
              placeholder="Chỉ nhập thông tin giả"
            />
          </label>
        </details>
      )}
      <label key={kind + "reason"}>
        {trip ? "Lịch trình và ghi chú khảo sát" : "Lý do"} *
        <textarea
          name="reason"
          defaultValue={old?.reason ?? fieldRule.defaultReason}
          required
          maxLength={360}
          rows={3}
        />
      </label>
      {!!fieldRule.reasons.length && (
        <div className="h-wrap">
          {fieldRule.reasons.map((value, i) => (
            <button
              type="button"
              key={i}
              onClick={(e) => {
                const field = e.currentTarget.form?.elements.namedItem("reason");
                if (field instanceof HTMLTextAreaElement) {
                  field.value = value;
                  field.dispatchEvent(new Event("input", { bubbles: true }));
                  field.focus();
                }
              }}
            >
              {value}
            </button>
          ))}
        </div>
      )}
      {fieldRule.fields
        .filter((x) => x.visible)
        .map((x, i) => (
          <label key={kind + x.label}>
            {x.label}
            {x.required ? " *" : ""}
            <input
              name={"extra" + i}
              maxLength={360}
              required={x.required}
              defaultValue={old?.fields?.find((a) => a.label === x.label)?.value ?? x.initial}
            />
          </label>
        ))}
      {adjustable && (
        <div className="hr-fields">
          <label>
            Số ngày nghỉ · Tự tính {num(calculated)}
            <input
              type="number"
              step="any"
              min="0.001"
              max={Math.max(originalDays, calculated)}
              placeholder="Theo lịch"
              value={override}
              onChange={(e) => setOverride(e.target.value)}
            />
          </label>
          {override && (
            <label>
              Lý do sửa số ngày *
              <input name="overrideReason" required maxLength={300} defaultValue={old?.overrideReason} />
            </label>
          )}
        </div>
      )}
      {kind === "NGHI_KHONG_LUONG" && config.unpaid !== "allow" && available(db, me, today) > 0 && (
        <p className="h-warn">
          Còn phép năm · {config.unpaid === "deny" ? "Không thể gửi đơn này" : "Kiểm tra trước khi gửi"}
        </p>
      )}
      {!fieldRule.enabled && <p className="h-warn">Loại đơn này đã tắt ở đơn vị đang chọn.</p>}
      <div className="h-note">
        {leave && (
          <p>
            Nghỉ {num(days)} ngày làm việc{" "}
            {account &&
              (from.slice(0, 4) !== last.slice(0, 4)
                ? "· Kiểm tra quỹ riêng từng năm"
                : "· Còn " +
                  num(account.remaining - days) +
                  " ngày sau khi gửi · Tính đến " +
                  stamp(account.asOf) +
                  (account.advance ? " · Được ứng tối đa " + account.advance + " ngày" : ""))}
            {kind === "BU" &&
              " · Cần " +
                leavePlan(db, me, draft).reduce((n, x) => n + x.minutes, 0) +
                " phút · Quỹ hiện có " +
                compFund(db, me, today).remaining +
                " phút"}
          </p>
        )}
        {steps.length
          ? "Người duyệt · " +
            steps
              .map((s) => (s.blocked ? "Nhân sự cần điều phối" : s.name + " (" + s.hours + " giờ)"))
              .join(" → ")
          : "Cấp duyệt chưa cấu hình. Bạn có thể lưu nháp và gửi sau."}
        {trip && (
          <p>
            {money(amount)} · Ngưỡng duyệt mẫu {money(sampleLimit)}. Không phát sinh thanh toán.
          </p>
        )}
      </div>
      {!proxy && !!steps.length && (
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
    [assigned, assign] = useState(""),
    [cost, setCost] = useState(0),
    [proof, setProof] = useState("");
  const own = f.employee === me.id,
    w = waitingFor(f, time, db.cover),
    sign = canSign(f, me.id, time, db.cover);
  const admin =
    canReviewRecall(f, me.id) ||
    role === "hr" ||
    role === "director" ||
    (f.flow ? f.flow.some((s) => !s.blocked && s.person === me.id) : f.steps.includes(role));
  if (!own && !admin) return null;
  const trip = f.kind === "CONG_TAC";
  const owner = db.employees.find((p) => p.id === f.employee) ?? me,
    deadline = noticeFor(db, owner, f),
    review = leaveReview(db, owner, f);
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
      {f.kind === "LAM_THEM" && (
        <div className="ho-result">
          <b>{f.otChoice ? benefitLabels[f.otChoice] : "Theo khung giờ làm thêm"}</b>
          {f.otWarnings?.map((m, i) => (
            <p key={i} className="h-warn">
              {m}
            </p>
          ))}
        </div>
      )}
      {f.shift && <p>Ca · {f.shift}</p>}
      {f.exchange && (
        <p>
          Đổi với {f.peer} · {f.exchange.own} → {f.shift} ·{" "}
          {f.exchange.acceptedAt
            ? "Đồng nghiệp đã đồng ý"
            : awaitingPeer(f)
              ? "Chờ đồng nghiệp đồng ý"
              : "Chưa đồng ý"}
        </p>
      )}
      {sign && (
        <section className="ho-result">
          <b>Đối chiếu theo quy tắc</b>
          <p>
            {decisionFlags(db, f, time).join(" · ") || "Hợp lệ"} · Hạn xử lý{" "}
            {new Date(Date.parse(f.stageAt) + (f.flow?.[f.step]?.hours ?? 24) * 3600000).toLocaleString(
              "vi-VN",
              { timeZone: "Asia/Ho_Chi_Minh" },
            )}
          </p>
          {isLeave(f.kind) && (
            <p>Phép còn sau giữ chỗ · {num(requestBalance(db, owner, today, f.from).remaining)} ngày</p>
          )}
          {f.kind === "LAM_THEM" &&
            checkOvertime(db, owner, f, today)
              .checks.filter((x) => x.key === "month" || x.key === "year")
              .map((x, i) => (
                <p key={i}>
                  Lũy kế {x.key === "year" ? "năm" : "tháng"} · {durationText(x.minutes)} /{" "}
                  {x.limit === null ? "Chưa đặt hạn mức" : durationText(x.limit)}
                </p>
              ))}
        </section>
      )}
      {f.reasonGroup && <p>Nhóm lý do · {reasons[f.reasonGroup]}</p>}
      <div className="h-note">{f.reason}</div>
      {f.filedBy && <p>Lập hộ bởi {label(f.filedBy)}</p>}
      {f.dayOverride !== undefined && <p>Đã sửa số ngày · {f.overrideReason}</p>}
      {f.excelId && <p>Đối chiếu từ Excel · {f.excelId}</p>}
      {f.recall?.state === "pending" && (
        <div className="h-warn">
          Đề nghị thu hồi đang chờ {label(f.recall.reviewer)} · {f.recall.reason}. Đơn vẫn còn hiệu lực.
        </div>
      )}
      <PrintRequest f={f} />
      {f.fields?.map((x) => (
        <p key={x.label}>
          {x.label} · {x.value || "—"}
        </p>
      ))}
      {f.warnings?.map((w) => (
        <p key={w} className="h-warn">
          {w}
        </p>
      ))}
      {deadline?.late && <div className="h-warn">Thông báo chưa đủ {deadline.days} ngày làm việc.</div>}
      {review && <div className="h-warn">{review}</div>}
      {f.compUse && <p>Nghỉ bù · {f.compUse.reduce((n, r) => n + r.minutes, 0)} phút theo ca</p>}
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
          <Badge
            key={i}
            text={
              (i < f.step ? "Đã duyệt · " : i === f.step && w ? "Chờ " : "") + (f.flow?.[i]?.name ?? roles[r])
            }
          />
        ))}
      </div>
      {w && (
        <p>
          {lateApproval(f, time) ? "Đã quá " + (f.flow?.[f.step]?.hours ?? 24) + " giờ · " : "Đang chờ "}
          {f.flow?.[f.step]?.blocked
            ? "Nhân sự điều phối"
            : w !== f.steps[f.step]
              ? roles[w] + " · Thay " + roles[f.steps[f.step]]
              : f.flow?.[f.step]?.person
                ? label(f.flow[f.step].person)
                : roles[w]}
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
          placeholder="Nhập phản hồi hoặc lý do trước khi điều phối, phản đối, thu hồi"
        />
      </label>
      {!choice && (
        <div className="h-wrap">
          {role === "hr" &&
            w &&
            f.flow?.[f.step] &&
            (f.flow[f.step].blocked ||
              !db.employees.some(
                (p) => p.id === f.flow![f.step].person && p.active && employed(p, today),
              )) && (
              <>
                <label>
                  Điều phối cho
                  <select value={assigned} onChange={(e) => assign(e.target.value)}>
                    <option value="">Chọn người duyệt</option>
                    {db.employees
                      .filter(
                        (p) =>
                          p.active &&
                          employed(p, today) &&
                          employed(p, f.from) &&
                          ![f.employee, f.filedBy, me.id].includes(p.id) &&
                          roleOf(p.id) !== "employee" &&
                          (f.flow![f.step].required === false || roleOf(p.id) === f.flow![f.step].role),
                      )
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={!assigned || busy || !text.trim()}
                  onClick={() =>
                    save(
                      { action: "assignReviewer", id: f.id, person: assigned, note: text },
                      "Đã chuyển đúng bước duyệt.",
                    )
                  }
                >
                  Điều phối
                </button>
              </>
            )}
          {own && f.filedBy && (w || f.status === "Đã duyệt") && f.recall?.state !== "pending" && (
            <button
              type="button"
              disabled={!text.trim() || busy}
              onClick={() => save({ action: "objectProxy", id: f.id, note: text }, "Đã ghi nhận phản đối.")}
            >
              Phản đối đơn lập hộ
            </button>
          )}
          {!f.exchange &&
            f.status === "Đã duyệt" &&
            f.settled === undefined &&
            f.recall?.state !== "pending" &&
            (own || (role === "hr" && me.id !== f.filedBy)) &&
            ruleFor(rulesOn(db, owner, today).requests, f.kind).reverse && (
              <button
                type="button"
                disabled={!text.trim() || busy}
                onClick={() =>
                  save({ action: "requestRecall", id: f.id, note: text }, "Đã gửi quản lý xác nhận.")
                }
              >
                Đề nghị thu hồi
              </button>
            )}
          {canReviewRecall(f, me.id) && (
            <>
              <button
                type="button"
                disabled={!text.trim() || busy}
                onClick={() =>
                  save({ action: "denyRecall", id: f.id, note: text }, "Giữ nguyên đơn đã duyệt.")
                }
              >
                Giữ hiệu lực
              </button>
              <button
                type="button"
                disabled={!text.trim() || busy}
                onClick={() =>
                  save(
                    { action: "acceptRecall", id: f.id, note: text },
                    "Đã duyệt thu hồi và cập nhật lại công.",
                  )
                }
              >
                Duyệt thu hồi 1 đơn
              </button>
            </>
          )}
        </div>
      )}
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
          {own && (w || awaitingPeer(f)) && (
            <button type="button" onClick={() => decide("withdraw")}>
              Rút đơn
            </button>
          )}
        </div>
      )}
    </Drawer>
  );
}
function SwapInvitations() {
  const { db, me, busy, save } = useHr();
  const invitations = db.forms.filter((f) => f.peer === me.id && awaitingPeer(f));
  if (!invitations.length) return null;
  const display = (key: string) => {
    const item = db.shifts.find((x) => x.id === key);
    return item ? item.name + " · " + item.start + "–" + item.end : key;
  };
  return (
    <Panel title={"Lời mời đổi ca · " + invitations.length}>
      {invitations.map((f) => (
        <form
          className="h-pad"
          key={f.id}
          onSubmit={(e) => {
            e.preventDefault();
            const note = field(new FormData(e.currentTarget), "note");
            const accept = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "yes";
            void save(
              { action: "peerDecision", id: f.id, accept, note },
              accept ? "Đã đồng ý, chờ quản lý duyệt." : "Đã từ chối đổi ca.",
            );
          }}
        >
          <b>
            {stamp(f.from)} · {f.employee} đề nghị đổi ca
          </b>
          <p>
            Bạn giao ca {display(f.shift)} và nhận ca {display(f.exchange!.own)}.
          </p>
          <small>Giữ nguyên lịch hiện tại đến khi đủ các cấp duyệt.</small>
          <label>
            Phản hồi (bắt buộc nếu từ chối)
            <input name="note" />
          </label>
          <div className="h-row">
            <button disabled={busy} type="submit" value="yes" className="h-main">
              Đồng ý đổi ca
            </button>
            <button disabled={busy} type="submit" value="no">
              Từ chối đổi ca
            </button>
          </div>
        </form>
      ))}
    </Panel>
  );
}
export function Requests() {
  const { page, db, role, save, busy, selected, me, time, forms, label, show, filter, filterBy, today } =
    useHr();
  const approval = page === "approval",
    plan = page === "plan",
    reg = page === "registration";
  const [view, setView] = useState("Chờ tôi duyệt"),
    [mark, select] = useState<string[]>([]),
    [attention, setAttention] = useState(""),
    [reviewer, chooseReviewer] = useState("");
  const all = role === "hr" || role === "director";
  const candidates = forms.filter(
    (f) =>
      (!plan || isLeave(f.kind)) &&
      (!reg || ["DOI_CA", "DANG_KY"].includes(f.kind)) &&
      (!filter.status ||
        (page === "requests" && filter.status === "Của tôi"
          ? f.employee === me.id
          : filter.status === sla.QUA_HAN_DUYET
            ? lateApproval(f, time)
            : filter.status === f.status)) &&
      (!reviewer || f.flow?.[f.step]?.person === reviewer),
  );
  const tabs: Record<string, Form[]> = {
    "Chờ tôi duyệt": candidates.filter((f) => canSign(f, me.id, time, db.cover) || canReviewRecall(f, me.id)),
    "Tôi đã xử lý": candidates.filter((f) =>
      f.decisions?.some((x) => x.by === me.id && x.action !== "withdraw"),
    ),
    "Tôi theo dõi": candidates.filter(
      (f) =>
        f.employee === me.id ||
        f.filedBy === me.id ||
        f.notes.some((n) => n.by === me.id) ||
        f.flow?.some((x) => x.person === me.id),
    ),
    ...(all ? { "Tất cả": candidates } : {}),
  };
  const currentView = tabs[view] || view === "Mốc chấm công" ? view : "Chờ tôi duyệt";
  const incoming = approval && currentView === "Chờ tôi duyệt";
  const context = approval ? (tabs[currentView] ?? []) : candidates;
  const flags = new Map(incoming ? context.map((f) => [f.id, decisionFlags(db, f, time)]) : []);
  const list = incoming
    ? context
        .filter((f) => !attention || Boolean(flags.get(f.id)?.length) === (attention === "warn"))
        .sort((a, b) => a.from.localeCompare(b.from))
    : context;
  const eligible = incoming ? list.filter((f) => bulkEligible(db, f, me.id, time)) : [];
  const ids = eligible.filter((f) => mark.includes(f.id)).map((f) => f.id);
  if (page === "leaves")
    return (
      <Panel title="Số dư phép năm và nghỉ bù">
        <p className="h-pad">
          Quỹ nghỉ bù ghi 1 phút cho mỗi phút làm thêm đã được duyệt và xác nhận bằng mốc. Không nhân hệ số
          lương hoặc cộng vào phép năm.
        </p>
        <Grid
          heads={[
            "Nhân viên",
            "Đầu kỳ",
            "Đã cộng",
            "Chuyển sang",
            "Hết hạn",
            "Đã dùng",
            "Đang giữ",
            "Còn lại",
            "Nghỉ bù · phút còn lại",
          ]}
          rows={selected.map((p) => {
            const today = vietnam(time).slice(0, 10);
            const { opening, earned, held, used, carried, expired, remaining, events } = annualAccount(
              db,
              p,
              today,
            );
            const fund = compFund(db, p, today);
            return [
              <Person key={p.id} p={p} />,
              num(opening),
              events.length ? (
                <details key={p.id + "-credit"} className="ho-result">
                  <summary>{num(earned)} ngày</summary>
                  {events.map((r) => (
                    <p key={r.day}>
                      {stamp(r.day)} · +{num(r.amount)} {r.expires && " · Đến " + stamp(r.expires)}
                    </p>
                  ))}
                </details>
              ) : (
                num(earned)
              ),
              num(carried),
              num(expired),
              num(used),
              num(held),
              num(remaining) + " ngày",
              fund.entries.length || fund.held || fund.used ? (
                <details key={p.id + "-ot"} className="ho-result">
                  <summary>{durationText(fund.remaining)} · Xem phát sinh</summary>
                  <p>
                    Đã cộng {fund.earned} · Đã dùng {fund.used} · Đang giữ {fund.held} · Hết hạn{" "}
                    {fund.expired} phút
                  </p>
                  {fund.lots.map((r, i) => (
                    <button
                      key={i}
                      className="h-link"
                      type="button"
                      onClick={() => show({ type: "thread", id: r.request })}
                    >
                      {stamp(r.day)} · Còn {r.minutes} phút {r.expires && " · Đến " + stamp(r.expires)}
                    </button>
                  ))}
                </details>
              ) : (
                "0 phút"
              ),
            ];
          })}
        />
      </Panel>
    );
  const proofs = approval
    ? db.punches.filter(
        (v) =>
          selected.some((p) => p.id === v.employee) &&
          canVerifyPunch(db, me.id, v, today) &&
          reviewState(db, v) === "Chờ duyệt" &&
          (!filter.from || (v.day >= filter.from && v.day <= filter.to)),
      )
    : [];
  return (
    <>
      {(reg || page === "requests") && <SwapInvitations />}
      {approval && (
        <div className="h-wrap h-pad">
          {[...Object.keys(tabs), "Mốc chấm công"].map((x) => (
            <button
              key={x}
              aria-pressed={currentView === x}
              className={currentView === x ? "h-main" : ""}
              onClick={() => {
                select([]);
                setView(x);
                setAttention("");
              }}
            >
              {x} · {tabs[x]?.length ?? proofs.length}
            </button>
          ))}
        </div>
      )}
      {approval && currentView === "Mốc chấm công" ? (
        proofs.length ? (
          <PunchInbox approval list={proofs} />
        ) : (
          <Panel title="Mốc chấm công">
            <Empty>Không có mốc cần duyệt.</Empty>
          </Panel>
        )
      ) : (
        <Panel
          title={
            (approval ? currentView : plan ? "Kế hoạch nghỉ" : reg ? "Đăng ký và đổi ca" : "Danh sách đơn") +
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
          {incoming && (
            <div className="h-pad">
              <p>Gợi ý theo quy tắc · Xem từng đơn cần lưu ý trước khi quyết định.</p>
              <div className="h-wrap">
                <select
                  aria-label="Mức lưu ý"
                  value={attention}
                  onChange={(e) => {
                    setAttention(e.target.value);
                    select([]);
                  }}
                >
                  <option value="">Mọi mức</option>
                  <option value="valid">Hợp lệ</option>
                  <option value="warn">Cần lưu ý</option>
                </select>
                <button
                  disabled={!eligible.length}
                  onClick={() => select(ids.length === eligible.length ? [] : eligible.map((f) => f.id))}
                >
                  {ids.length && ids.length === eligible.length ? "Bỏ chọn" : "Chọn nhóm hợp lệ"} ·{" "}
                  {eligible.length}
                </button>
                <button
                  className="h-main"
                  disabled={!ids.length || busy}
                  onClick={async () => {
                    if (await save({ action: "approveMany", ids }, "Đã duyệt " + ids.length + " đơn."))
                      select([]);
                  }}
                >
                  Duyệt đã chọn · {ids.length}
                </button>
              </div>
            </div>
          )}
          {!reg && (
            <div className="h-pad h-wrap">
              <select
                aria-label="Người đang duyệt"
                value={reviewer}
                onChange={(e) => chooseReviewer(e.target.value)}
              >
                <option value="">Mọi người duyệt</option>
                {[...new Set(forms.map((f) => f.flow?.[f.step]?.person).filter(Boolean))].map((x) => (
                  <option value={x} key={x}>
                    {label(x!)}
                  </option>
                ))}
              </select>
              {page === "requests" && (
                <button onClick={() => show({ type: "bin" })}>Thùng rác của tôi</button>
              )}
              {page === "requests" && (role === "hr" || role === "director") && (
                <button
                  disabled={!list.length || busy}
                  onClick={async () => {
                    const columns = db.templates?.forms ?? defaultTemplates().forms;
                    if (
                      await save(
                        { action: "exportRequests", ids: list.map((f) => f.id) },
                        "Đã tạo tệp danh sách đơn.",
                        true,
                      )
                    )
                      download("Danh-sach-don", [
                        ["Người xuất", me.id, "Số dòng", String(list.length)],
                        projectColumns(columns, formLabels),
                        ...list.map((f) =>
                          projectColumns(columns, [
                            f.id,
                            f.employee,
                            kinds[f.kind],
                            stamp(f.from),
                            stamp(f.to),
                            String(f.days),
                            f.status,
                          ]),
                        ),
                      ]);
                  }}
                >
                  Xuất Excel · {list.length}
                </button>
              )}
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
              <div className="vk-request-line" key={f.id}>
                {eligible.includes(f) && (
                  <input
                    type="checkbox"
                    aria-label={"Chọn đơn " + f.id}
                    checked={ids.includes(f.id)}
                    onChange={(e) =>
                      select(e.target.checked ? [...mark, f.id] : mark.filter((x) => x !== f.id))
                    }
                  />
                )}
                <button
                  className="h-line"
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
                      {incoming && (
                        <small className={flags.get(f.id)?.length ? "h-warn" : ""}>
                          {flags.get(f.id)?.length ? "Cần lưu ý · " + flags.get(f.id)!.join(" · ") : "Hợp lệ"}
                        </small>
                      )}
                    </small>
                  </div>
                  <Badge
                    text={
                      awaitingPeer(f)
                        ? "Chờ đồng nghiệp"
                        : f.recall?.state === "pending"
                          ? "Chờ thu hồi"
                          : lateApproval(f, time)
                            ? sla.QUA_HAN_DUYET
                            : f.status
                    }
                  />
                  <ChevronRight size={16} />
                </button>
              </div>
            ))
          )}
        </Panel>
      )}
    </>
  );
}
