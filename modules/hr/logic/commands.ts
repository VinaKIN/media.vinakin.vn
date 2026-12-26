import { availability } from "./availability";
import { changeAccount } from "./annual";
import { changePlan } from "./vacations";
import { bulkEligible } from "./decision";
import { awaitingPeer, prepareSwap, peerId, verifySwap, finishSwap, touches } from "./swap";
import {
  BookSchema,
  kinds,
  isLeave,
  type Book,
  type DayFacts,
  type Command,
  type Form,
  type Role,
  type Punch,
} from "../types";
import { validateSystem } from "../system-options";
import { checkShift, containsTime, punchWindow } from "./shift-plans";
import { applyRound, assertRegistrationDecision } from "./rounds";
import { applySchedule } from "./roster";
import { changeBin } from "./bin";
import { postQuestion, unresolvedQuestions } from "./period-messages";
import { applyHandoff, lastLink, mayLink, normalizeCode } from "./handoff";
import { checkAccess, updateAccess, usable, grants } from "./access";
import { deviceId, replaceDevice, mayBackup, checkMapping, waitingChange } from "./operations";
import { canVerifyPunch, maySeeProof } from "./punch-proof";
import { activeSite, assigned, siteFor, applyProject } from "./projects";
import { recordRule, scheduleIssues } from "./regulations";
import { ancestors, effective, rulesOn, policyKeys, type Rule } from "./rules";
import { extras } from "../attendance-options";
import { migrateBook, postLeave, reserveCheck } from "./ledger";
import { planRows, finishBatch, undoBatch } from "./batches";
import type { ImportInput } from "../types";
import {
  available,
  canSign,
  chosen,
  dateAt,
  employed,
  scheduleOn,
  workday,
  direct,
  visible,
  scheduledDuration,
  endMonth,
  mins,
  names,
  period,
  range,
  roleOf,
  totals,
  vietnam,
} from "./calendar";
import { overlapOT, overlapsShift } from "./overtime";
import { checkOvertime, reserveComp, compFund } from "./overtime-account";
import { validateRequest } from "./leave";
import { permitWindow } from "./punctuality";
import { checkTemplates } from "../template-options";
import { ruleFor } from "../request-options";
import { approvalPath, checkRequest, mayFileFor, canReviewRecall } from "./request-rules";

export function check(ok: unknown, msg = "Bạn không có quyền thực hiện thao tác này."): asserts ok {
  if (!ok) throw new Error(msg);
}
const overlap = (a: Form, b: Form) =>
  a.from <= b.to && a.to >= b.from && (a.half === "Cả ngày" || b.half === "Cả ngày" || a.half === b.half);
// Q75 applies when a request is submitted. The saved route is never recalculated on approval.
export const sampleLimit = 5_000_000;
export function levels(f: Pick<Form, "employee" | "days" | "kind" | "amount">, threshold: number): Role[] {
  const route: Role[] = [];
  if (f.employee !== names.manager) route.push("manager");
  if (f.kind === "CONG_TAC" && f.amount >= threshold && f.employee !== names.accountant)
    route.push("accountant");
  if (
    f.employee === names.manager ||
    (isLeave(f.kind) && f.days >= 3) ||
    (f.kind === "CONG_TAC" && f.amount >= threshold)
  )
    route.push("director");
  return route.filter((r) => names[r] !== f.employee);
}
function approvedTrip(db: Book, v: Punch) {
  return (
    !!v.project &&
    v.site === "CT" &&
    db.forms.some(
      (f) =>
        f.employee === v.employee &&
        f.kind === "CONG_TAC" &&
        f.status === "Đã duyệt" &&
        f.from <= v.day &&
        f.to >= v.day &&
        f.project === v.project,
    )
  );
}
export function evidence(db: Book, v: Punch) {
  const p = db.employees.find((e) => e.id === v.employee && e.active);
  check(p);
  const { shift, short, policy, options } = scheduleOn(db, p, v.day);
  const issues: string[] = [];
  const point = siteFor(db, v.project);
  const planned =
    point && point.site === v.site && activeSite(point, v.day) && assigned(db, p.id, point.id, v.day);
  if ((v.mode === "trip" && v.site !== "CT") || (v.mode === "office" && v.site === "CT"))
    issues.push("Sai nhóm điểm chấm công");
  if (v.project && !planned && !approvedTrip(db, v)) issues.push("Điểm chưa phân công hoặc hết hiệu lực");
  if (p.device !== "Đã đăng ký" || (v.device && v.device !== deviceId(db, p)))
    issues.push("Thiết bị chưa được duyệt");
  if (
    v.site !== shift.site &&
    !planned &&
    !db.forms.some(
      (f) =>
        f.employee === p.id &&
        f.from <= v.day &&
        f.to >= v.day &&
        f.status === "Đã duyệt" &&
        ((f.kind === "CONG_TAC" && f.project === v.project && v.site === "CT") || f.kind === "TU_XA"),
    )
  )
    issues.push("Khác nơi phân ca");
  if (v.site === "CT") check(v.project.trim(), "Cần mã công trình hoặc điểm khảo sát.");
  if (v.distance > (point?.radius ?? policy.radius[v.site])) issues.push("Ngoài bán kính GPS");
  if (v.accuracy > policy.accuracy) issues.push("GPS yếu");
  if (!v.photo) issues.push("Thiếu ảnh trực tiếp");
  if (v.offline) issues.push("Ghi khi mất mạng");
  const channel = v.channel ?? "web";
  if (channel === "tablet" ? !options.tablet || options.tabletSite !== v.project : !options[channel])
    issues.push("Kênh chấm chưa được cho phép");
  const issued = options.qrCodes.find((q) => q.site === v.project);
  const qr =
    v.method !== "GPS" &&
    !!point &&
    (issued
      ? !issued.revoked && issued.expires >= v.day && !!v.qrToken && v.qrToken === issued.token
      : !v.qrToken || point.qr === v.qrToken);
  if (v.method !== "GPS" && issued && !qr) issues.push("Mã QR sai điểm, đã thu hồi hoặc hết hạn");
  const applicable = extras.filter((k) => {
    const g = options.methods[k];
    return (
      g &&
      (!(g.people.length + g.units.length) ||
        g.people.includes(p.id) ||
        ancestors(db, p.unit ?? p.org).some((x) => g.units.includes(x)))
    );
  });
  const passes = applicable.map((k) => (k === "qr" ? qr : k === "review" ? false : !!v.proof?.includes(k)));
  if (passes.length && (options.combine === "all" ? !passes.every(Boolean) : !passes.some(Boolean))) {
    const reviewOnly =
      applicable.includes("review") &&
      (options.combine === "any" || applicable.every((k, i) => k === "review" || passes[i]));
    issues.push(reviewOnly ? "Cần quản lý xác nhận" : "Cần xác minh bổ sung");
  }
  if (
    options.remoteMode === "review" &&
    db.forms.some(
      (f) =>
        f.employee === p.id &&
        f.kind === "TU_XA" &&
        f.status === "Đã duyệt" &&
        f.from <= v.day &&
        v.day <= f.to,
    )
  )
    issues.push("Quản lý xác nhận làm từ xa");
  const end = short ? shift.sat : shift.end;
  const flexEnd = mins(end) + (options.flex ? options.flexMinutes : 0);
  const outside =
    shift.start < end
      ? v.time < shift.start || mins(v.time) > flexEnd
      : v.time < shift.start && mins(v.time) > flexEnd;
  const frame = punchWindow(shift, short, v.kind);
  if (frame ? !containsTime(frame, v.time) : !policy.outside && outside) issues.push("Ngoài khung giờ");
  return issues;
}
export type Context = { actor: string; at: string; op: string; rev: number };
export function previewBatch(source: Book, input: ImportInput, ctx: Context) {
  const db = structuredClone(source);
  if (input.rows.some((r) => r.sheet === "QUY_DINH"))
    db.policy = effective(db, "", vietnam(ctx.at).slice(0, 10)).policy;
  return planRows(db, input, ctx, (command) => applyCore(db, command, ctx));
}
export function transition(source: Book, c: Command, ctx: Context) {
  if (!source.version) source = migrateBook(source, vietnam(ctx.at).slice(0, 10));
  const { actor, op } = ctx;
  if (source.log.some((l) => l.op === op && l.actor_id === actor)) return source;
  check(ctx.rev === source.rev, "Dữ liệu đã thay đổi. Mở lại và kiểm tra trước khi lưu.");
  if (c.action === "punch" && source.punches.some((p) => p.id === c.punch.id)) return source;
  const today = vietnam(ctx.at).slice(0, 10);
  checkAccess(source, actor, c, today);
  if (c.action === "upload" && c.input.rows.some((r) => r.sheet === "QUY_DINH"))
    source = { ...source, policy: effective(source, "", today).policy };
  const db = structuredClone(source);
  if (c.action === "upload") {
    const review = planRows(db, c.input, ctx, (command) => applyCore(db, command, ctx));
    if (finishBatch(source, db, review, ctx) === source) return source;
  } else if (c.action === "undoUpload") undoBatch(db, c.id, ctx);
  else applyCore(db, c, ctx);
  if (
    (c.action === "policy" || c.action === "upload" || c.action === "undoUpload") &&
    JSON.stringify(source.policy) !== JSON.stringify(db.policy)
  ) {
    // Keep the original policy for dates before an Excel import or its undo.
    if (!db.periods[period(today)]?.locked) {
      db.regulations ??= { version: 1, initial: source.policy, history: [] };
      const previous = effective(source, "", today);
      for (const section of Object.keys(policyKeys) as Rule[]) {
        const changed = policyKeys[section].filter(
          (k) => JSON.stringify(source.policy[k]) !== JSON.stringify(db.policy[k]),
        );
        if (!changed.length) continue;
        const policy = {
          ...previous.policy,
          ...Object.fromEntries(changed.map((k) => [k, db.policy[k]])),
        };
        recordRule(db, { section, unit: "", from: today, policy }, actor, ctx.at);
      }
    }
    (db.policyHistory ??= []).push({
      at: ctx.at,
      actor,
      source: c.action,
      before: source.policy,
      after: db.policy,
    });
  }
  if (c.action === "employees" || c.action === "upload" || c.action === "undoUpload")
    check(
      !source.employees.some((p) => p.id === names.hr && p.active && (!p.left || p.left > today)) ||
        usable(db, names.hr, today),
      "Không thể gỡ người quản trị cuối cùng.",
    );
  postLeave(source, db, ctx.at);
  db.rev++;
  return BookSchema.parse(db);
}
function applyCore(db: Book, c: Command, { actor, at }: Context) {
  const today = vietnam(at).slice(0, 10),
    role = roleOf(actor);
  const me = db.employees.find((p) => p.id === actor && p.active && (!p.left || p.left > today));
  check(me);
  checkAccess(db, actor, c, today);
  const hr = role === "hr";
  const people = (id: string) => db.employees.find((p) => p.id === id && p.active);
  const open = (from: string, to = from) => {
    const dates = range(from, to);
    check(dates.length, "Chọn khoảng ngày hợp lệ, tối đa 366 ngày.");
    for (const d of dates) {
      const m = period(d);
      check(!db.periods[m]?.locked, "Kỳ đã khóa. Giữ bản gốc và lập điều chỉnh vào kỳ mở.");
      if (db.periods[m]) {
        const old = db.periods[m];
        (db.invalidations ??= []).push({
          month: m,
          sent: old.sent,
          at,
          by: actor,
          action: c.action,
          confirmed: old.confirmed,
        });
        delete db.periods[m];
      }
    }
    return dates;
  };
  const modify = () =>
    check(
      !Object.values(db.periods).some((v) => !v.locked),
      "Đang gửi xác nhận kỳ công. Hoàn tất chốt công trước khi thay đổi.",
    );
  switch (c.action) {
    case "leaveCredit":
    case "openingOT":
    case "closeLeave":
      changeAccount(db, c, actor, at);
      break;
    case "newPlan":
    case "pickPlan":
    case "managePlan":
      changePlan(db, c, actor, at);
      break;
    case "staffLink":
    case "handoff":
    case "revokeHandoff":
    case "receipt":
      applyHandoff(db, c, actor, at);
      break;
    case "archive":
    case "recover":
      check(hr && mayBackup(db, actor, today));
      modify();
      changeBin(db, c, actor, at, today);
      break;
    case "systemOptions":
      check(mayBackup(db, actor, today));
      db.system = validateSystem(c.config);
      break;
    case "changeDevice":
      replaceDevice(db, c, actor, at, today);
      break;
    case "backup":
      check(mayBackup(db, actor, today));
      break;
    case "exportAudit":
      check((hr || role === "director") && grants(db, actor, "Nhật ký", "Xuất"));
      break;
    case "payColumns":
      check(mayBackup(db, actor, today));
      db.payColumns = checkMapping(c.columns);
      break;
    case "accessProfile":
    case "userAccess":
      updateAccess(db, actor, c, today);
      break;
    case "viewProof": {
      const punch = db.punches.find((v) => v.id === c.id);
      check(punch && maySeeProof(db, actor, punch, today) && c.note.trim(), "Cần quyền và lý do mở phiếu.");
      break;
    }
    case "templates":
      check(hr);
      db.templates = checkTemplates(c.templates, Object.keys(kinds));
      break;
    case "siteLink": {
      check(
        mayLink(db, actor, today) && c.checked && db.sites?.some((x) => x.id === c.site),
        "Nhân sự cần xác nhận mã công trình.",
      );
      const [order, customer, deal] = [c.order, c.customer, c.deal].map((x) => x.trim().toUpperCase());
      check(
        [order, customer, deal].every((x) => !x || /^[A-ZĐ0-9_-]{1,90}$/.test(x)),
        "Kiểm tra mã tham chiếu.",
      );
      (db.siteLinks ??= []).push({ site: c.site, order, customer, deal, at, by: actor });
      break;
    }
    case "exportAvailability":
      availability(db, actor, today, c.from, c.to, c.people);
      break;
    case "exportReport":
      check(
        (hr || role === "director") &&
          grants(db, actor, "Đơn từ", "Xuất") &&
          c.label.trim() &&
          c.people.length &&
          c.people.every((id) => visible(db, actor).some((p) => p.id === id)),
        "Kiểm tra quyền và phạm vi xuất báo cáo.",
      );
      break;
    case "exportRequests":
      check(hr || role === "director");
      check(
        c.ids.length &&
          new Set(c.ids).size === c.ids.length &&
          c.ids.every((id) =>
            db.forms.some(
              (f) =>
                f.id === id &&
                visible(db, actor).some((e) => e.id === f.employee) &&
                (f.employee === actor || f.status !== "Nháp"),
            ),
          ),
        "Kiểm tra danh sách đơn được xuất.",
      );
      break;
    case "regulation": {
      check(hr);
      modify();
      recordRule(db, c, actor, at);
      db.policy = effective(db, "", today).policy;
      break;
    }
    case "reminder": {
      const muted = new Set(db.muted?.[actor] ?? []);
      if (c.enabled) muted.delete(c.key);
      else muted.add(c.key);
      (db.muted ??= {})[actor] = [...muted];
      break;
    }
    case "binDraft": {
      const f = db.forms.find((x) => x.id === c.id && x.employee === actor);
      check(
        f && f.status === "Nháp" && !f.notes.length && !f.steps.length,
        "Chỉ được chuyển đơn nháp của bạn chưa qua xét duyệt.",
      );
      db.forms = db.forms.filter((x) => x !== f);
      (db.bin ??= []).unshift({ form: f, at });
      break;
    }
    case "restoreDraft": {
      const item = db.bin?.find((x) => x.form.id === c.id && x.form.employee === actor);
      check(
        item && item.form.status === "Nháp" && !db.forms.some((x) => x.id === c.id),
        "Không thể khôi phục đơn nháp này.",
      );
      db.bin = db.bin?.filter((x) => x !== item);
      db.forms.unshift(item.form);
      break;
    }
    case "cover":
      check(role === "manager");
      if (c.period) {
        check(
          c.period.from >= today && range(c.period.from, c.period.to).length,
          "Kiểm tra thời hạn ủy quyền.",
        );
        check(!c.period.kinds?.some((k) => !Object.hasOwn(kinds, k)), "Kiểm tra loại đơn ủy quyền.");
        db.cover = c.period;
      } else delete db.cover;
      break;
    case "job":
    case "project":
    case "team":
    case "segment":
      applyProject(db, c, actor, today);
      break;
    case "employees": {
      check(mayLink(db, actor, today));
      modify();
      check(
        c.rows.length && new Set(c.rows.map((p) => p.id)).size === c.rows.length,
        "Kiểm tra mã nhân viên bị lặp.",
      );
      for (const row of c.rows) {
        check(
          db.shifts.some((s) => s.id === row.shift),
          "Ca không tồn tại.",
        );
        const old = db.employees.find((p) => p.id === row.id);
        check(
          row.id === normalizeCode(row.id) && row.code === normalizeCode(row.code),
          "Chuẩn hóa mã nhân viên và mã máy trước khi lưu.",
        );
        check(
          (!row.official || row.official >= row.joined) && (!row.left || row.left > row.joined),
          "Kiểm tra ngày vào, ngày chính thức và ngày nghỉ.",
        );
        if (old && lastLink(db, old.id)) {
          const protectedKeys = [
            "name",
            "title",
            "org",
            "unit",
            "position",
            "active",
            "joined",
            "official",
            "left",
            "manager",
            "supervisor",
            "labor",
            "workplace",
          ] as const;
          check(
            protectedKeys.every((k) => old[k] === row[k]),
            "Hồ sơ đã ghép. Chỉnh thông tin gốc tại Thông tin nhân sự.",
          );
        }
        if (old) {
          check(row.balance >= old.balance - available(db, old, today), "Số phép không đủ cho đơn đã gửi.");
          check(
            row.active ||
              (!Object.values(names).includes(row.id) &&
                !db.forms.some((f) => f.employee === row.id && f.status === "Chờ duyệt")),
            "Cần bàn giao nhiệm vụ và đơn chờ trước khi ngừng theo dõi.",
          );
          Object.assign(old, {
            ...row,
            device: row.active ? old.device : "Chưa đăng ký",
            joined: old.joined,
          });
        } else {
          check(
            !Object.entries(db.periods).some(([m, v]) => v.locked && endMonth(m) >= row.joined),
            "Ngày vào thuộc kỳ đã chốt.",
          );
          db.employees.push({ ...row, device: "Chưa đăng ký" });
        }
      }
      check(
        new Set(db.employees.map((p) => normalizeCode(p.code))).size === db.employees.length,
        "Trùng mã chấm công.",
      );
      const byId = new Map(db.employees.map((p) => [p.id, p]));
      const seen = new Set<string>(),
        stack = new Set<string>();
      function visit(id: string) {
        if (seen.has(id)) return;
        const p = byId.get(id);
        check(p, "Không tìm thấy người quản lý.");
        check(!stack.has(id), "Không thể tự quản lý hoặc tạo vòng quản lý.");
        stack.add(id);
        if (p.manager) visit(p.manager);
        if (p.supervisor) visit(p.supervisor);
        stack.delete(id);
        seen.add(id);
      }
      for (const row of c.rows) visit(row.id);
      break;
    }
    case "shift": {
      check(hr);
      modify();
      check(!db.shifts.some((s) => s.id === c.shift.id), "Mã ca đã dùng. Tạo mã mới để giữ lịch sử.");
      db.shifts.push(checkShift(c.shift));
      break;
    }
    case "newRound":
    case "chooseRound":
    case "changeRound":
      applyRound(db, c, actor, at, (c2) => applyCore(db, c2, { actor, at, rev: db.rev, op: "round" }));
      break;
    case "calendar":
    case "roster":
    case "stopRoster":
      applySchedule(db, c, actor, at);
      break;
    case "reviseShift": {
      check(hr && mayBackup(db, actor, today) && grants(db, actor, "Danh mục ca", "Thêm"));
      modify();
      const shift = checkShift(c.shift);
      check(
        db.shifts.some((x) => x.id === shift.id),
        "Không tìm thấy mã ca.",
      );
      check(
        c.from >= today && range(c.from, c.from).length && dateAt(c.from, 0) === c.from,
        "Chọn ngày hiệu lực từ hôm nay.",
      );
      check(
        !db.shiftRevisions?.some((r) => r.shift.id === shift.id && r.from >= c.from),
        "Chọn ngày sau lần cập nhật gần nhất.",
      );
      const affected = (employee: string, d: string) => {
        const p = db.employees.find((x) => x.id === employee);
        return p && d >= c.from && chosen(db, p, d).id === shift.id;
      };
      check(
        !db.punches.some((x) => affected(x.employee, x.day)) &&
          !db.scheduleLocks?.some((x) => x.shift === shift.id && x.day >= c.from),
        "Đã có mốc hoặc đã khóa lịch. Chọn ngày áp dụng khác.",
      );
      check(
        !db.forms.some(
          (f) =>
            f.to >= c.from &&
            ["Chờ duyệt", "Đã duyệt"].includes(f.status) &&
            range(f.from, f.to).some((d) => affected(f.employee, d)),
        ),
        "Có đơn liên quan trong thời gian áp dụng. Chọn ngày khác.",
      );
      (db.shiftRevisions ??= []).push({ version: 1, by: actor, at, from: c.from, shift });
      const days = range(c.from, endMonth(period(c.from)));
      for (const p of db.employees.filter((p) => p.active)) {
        const changed = days.filter((d) => chosen(db, p, d).id === shift.id);
        if (changed.length) scheduleIssues(db, p, changed);
      }
      break;
    }
    case "assign": {
      check(hr || role === "manager");
      check(c.people.length && db.shifts.some((s) => s.id === c.shift), "Chọn người và ca làm việc.");
      const dates = open(c.from, c.to);
      check(c.from >= today, "Chỉ phân ca từ hôm nay. Ngày đã qua cần đơn điều chỉnh.");
      for (const id of c.people) {
        const e = people(id);
        check(e && visible(db, actor).some((p) => p.id === id) && (hr || direct(e, actor)));
        for (const d of dates) {
          check(
            employed(e, d) &&
              !scheduleOn(db, e, d).locked &&
              !["exchange", "registration"].includes(scheduleOn(db, e, d).source) &&
              !db.assign[id + "/" + d] &&
              !db.forms.some(
                (x) => x.exchange && touches(x, id) && x.status === "Chờ duyệt" && x.from === d,
              ) &&
              !db.punches.some((v) => v.employee === id && v.day === d) &&
              !db.forms.some(
                (f) =>
                  f.employee === id && isLeave(f.kind) && f.status === "Đã duyệt" && d >= f.from && d <= f.to,
              ),
            "Đã phân ca, đã ghi công hoặc đã nghỉ. Vui lòng kiểm tra lại lịch.",
          );
          db.assign[id + "/" + d] = c.shift;
        }
        scheduleIssues(db, e, dates);
      }
      break;
    }
    case "punch": {
      const v = c.punch;
      check(v.employee === actor && v.day <= today && employed(me, v.day));
      if (db.punches.some((p) => p.id === v.id)) return;
      open(v.day);
      const existing = db.punches.filter((p) => p.day === v.day && p.employee === actor);
      check(!existing.some((p) => p.kind === v.kind), "Đã có mốc này. Gửi đơn cập nhật nếu cần sửa.");
      const previous = existing.find((p) => p.kind === "in");
      const overnight = previous && v.kind === "out" && v.time < previous.time;
      if (overnight) {
        const shift = chosen(db, me, v.day);
        check(
          shift.end < shift.start ||
            db.forms.some(
              (f) =>
                f.employee === actor &&
                f.kind === "LAM_THEM" &&
                f.from === v.day &&
                f.status === "Đã duyệt" &&
                f.start > f.end,
            ),
          "Chưa có ca hoặc đơn làm thêm qua đêm.",
        );
        check(dateAt(v.day, 1) <= today, "Chưa sang ngày chấm Ra.");
        open(dateAt(v.day, 1));
      }
      check(
        (v.kind === "in" && !existing.length) ||
          (v.kind === "out" && previous && (previous.time < v.time || overnight)),
        "Cần giờ Ra sau giờ Vào. Kiểm tra lịch sử hoặc gửi giải trình.",
      );
      const issues = evidence(db, v);
      const opts = rulesOn(db, me, v.day).options;
      check(!issues.includes("Kênh chấm chưa được cho phép"), "Kênh chấm chưa được cho phép.");
      check(
        v.offline ||
          opts.failure !== "block" ||
          !issues.some((s) => s !== "Quản lý xác nhận làm từ xa" && s !== "Cần quản lý xác nhận"),
        issues.join(" · "),
      );
      const site = siteFor(db, v.project);
      if (
        v.mode === "trip" &&
        !approvedTrip(db, v) &&
        (!site || !activeSite(site, v.day) || !assigned(db, actor, v.project, v.day))
      )
        check(v.explanation?.trim(), "Công tác phát sinh cần lý do để quản lý đối chiếu.");
      db.punches.push({
        ...v,
        created: at,
        source: v.offline ? "offline" : "preview",
        device:
          v.offline &&
          v.device &&
          db.deviceHistory?.some(
            (x) =>
              x.employee === me.id &&
              x.previous === v.device &&
              (x.action === "replace" || x.action === "revoke"),
          )
            ? v.device
            : deviceId(db, me) || "CHUA-DANG-KY",
        nextDay: !!overnight,
        issues,
        radius: site?.radius ?? scheduleOn(db, me, v.day).policy.radius[v.site],
        pointName: site?.name ?? v.project,
      });
      break;
    }
    case "reviewMany": {
      check(
        c.ids.length && new Set(c.ids).size === c.ids.length && c.why.trim(),
        "Chọn mốc và nhập lý do xử lý.",
      );
      for (const id of c.ids)
        applyCore(
          db,
          { action: "review", id, accept: c.accept, why: c.why },
          { actor, at, op: "group", rev: db.rev },
        );
      break;
    }
    case "proofNote": {
      const v = db.punches.find((x) => x.id === c.id);
      check(
        v &&
          v.issues.length &&
          c.text.trim() &&
          !db.reviews.some((r) => r.id === v.id) &&
          !db.periods[period(v.day)]?.locked,
        "Kiểm tra mốc chờ và nội dung.",
      );
      const request = actor !== v.employee;
      check(request ? canVerifyPunch(db, actor, v, today) : maySeeProof(db, actor, v, today));
      const prev = db.proofNotes?.findLast((x) => x.id === v.id);
      check(request ? !prev?.request : prev?.request, "Yêu cầu đã được ghi hoặc chưa đến lượt phản hồi.");
      (db.proofNotes ??= []).push({ id: v.id, by: actor, at, text: c.text.trim(), request });
      break;
    }
    case "review": {
      const v = db.punches.find((v) => v.id === c.id),
        p = v && people(v.employee);
      check(v && p && canVerifyPunch(db, actor, v, today));
      check(
        !c.accept || !db.proofNotes?.findLast((x) => x.id === v.id)?.request,
        "Chưa nhận được nội dung bổ sung.",
      );
      if (v.nextDay) open(dateAt(v.day, 1));
      open(v.day);
      check(
        v.issues.length && !db.reviews.some((x) => x.id === c.id) && c.why.trim(),
        "Mốc đã xử lý hoặc thiếu lý do.",
      );
      db.reviews.push({
        id: v.id,
        by: actor,
        at,
        accept: c.accept,
        why: c.why,
      });
      break;
    }
    case "draft":
    case "request": {
      const f = structuredClone(c.form);
      const owner = people(f.employee);
      check(owner);
      const proxy = owner.id !== actor;
      if (proxy)
        check(
          c.action === "request" && mayFileFor(db, actor, owner, f.kind, today),
          "Bạn không có quyền lập hộ đơn này.",
        );
      check(Object.hasOwn(kinds, f.kind), "Loại đơn chưa cấu hình.");
      const old = db.forms.find((o) => o.id === f.id);
      check(!db.bin?.some((x) => x.form.id === f.id), "Mã đơn không khả dụng.");
      check(!old || (!proxy && old.employee === owner.id && old.status === "Nháp"), "Đơn đã được gửi.");
      db.forms = db.forms.filter((o) => o.id !== f.id);
      if (f.excelId) {
        check(
          !proxy &&
            f.kind === "CAP_NHAT_CONG" &&
            db.comparisons?.some((x) => x.employee === actor && x.id === f.excelId && x.day === f.from),
          "Sai mã đối chiếu Excel.",
        );
      }
      delete f.flow;
      delete f.exchange;
      delete f.decisions;
      if (f.peer) {
        check(f.kind === "DOI_CA" && !proxy, "Đổi ca với đồng nghiệp phải do chính người tham gia gửi.");
        f.peer = peerId(db, f.peer);
      }
      delete f.warnings;
      delete f.requestVersion;
      delete f.filedBy;
      delete f.recall;
      if (proxy) f.filedBy = actor;
      if (f.dayOverride === undefined) delete f.overrideReason;
      delete f.settled;
      delete f.receipt;
      delete f.otWarnings;
      delete f.annualDebit;
      delete f.leavePlan;
      delete f.compUse;
      if (f.kind !== "LAM_THEM") delete f.otChoice;
      if (f.otChoice)
        check(
          rulesOn(db, owner, f.from).overtime.choose || c.action === "draft",
          "Quy định chưa cho tự chọn hình thức hưởng.",
        );
      if (old?.decisions) f.decisions = old.decisions;
      else delete f.decisions;
      if (!f.attachments && old?.attachments) f.attachments = old.attachments;
      const history = old?.notes ?? [];
      if (proxy)
        history.push({
          by: actor,
          at,
          text: "Lập hộ · Người được lập hộ có quyền phản đối.",
        });
      if (c.action === "draft") {
        check(range(f.from, f.to).length, "Kiểm tra khoảng ngày.");
        db.forms.unshift({
          ...f,
          status: "Nháp",
          steps: [],
          step: 0,
          notes: history,
          at,
          stageAt: at,
        });
        break;
      }
      open(f.from, f.to);
      check(f.reason.trim(), "Cần nhập lý do.");
      if (isLeave(f.kind))
        check(
          !db.annualClosures?.some((x) => x.year >= +f.from.slice(0, 4) && x.year <= +f.to.slice(0, 4)),
          "Năm phép đã chốt.",
        );
      f.days = scheduledDuration(db, owner, f.from, f.to, f.half);
      const scheduledDays = f.days;
      check(f.half === "Cả ngày" || f.from === f.to, "Nghỉ nửa ngày chỉ chọn một ngày.");
      const others = db.forms.filter(
        (x) => touches(x, owner.id) && ["Chờ duyệt", "Đã duyệt"].includes(x.status) && overlap(f, x),
      );
      if (isLeave(f.kind)) {
        check(f.days > 0, "Lịch nghỉ không có buổi làm việc.");
        check(
          !others.some((x) => isLeave(x.kind) || ["CONG_TAC", "TU_XA"].includes(x.kind)),
          "Trùng lịch nghỉ hoặc lịch làm việc đã gửi.",
        );
        validateRequest(db, owner, f, today);
        const jobs =
          db.jobs?.filter((j) => j.employee === owner.id && j.day >= f.from && j.day <= f.to) ?? [];
        if (Math.max(scheduledDays, f.days) >= 1 && jobs.length) {
          // Older drafts use the designated project contact when all jobs share one contact.
          const contacts = new Set(jobs.map((j) => siteFor(db, j.project)?.contact));
          if (f.handover === undefined && contacts.size === 1) {
            f.handover = [...contacts][0];
            f.tasks = jobs
              .map((j) => j.project + " · " + j.item)
              .join(", ")
              .slice(0, 500);
          }
          check(
            f.handover && f.tasks?.trim(),
            "Có phân công trong kỳ nghỉ. Hãy chọn người nhận và ghi việc bàn giao.",
          );
        }
        if (f.handover)
          check(f.handover !== owner.id && people(f.handover), "Chọn người khác đang làm việc để bàn giao.");
        if (f.annualDebit) reserveCheck(db, owner, f, today);
        if (f.kind === "BU") reserveComp(db, owner, f, today);
      } else
        check(
          !others.some(
            (x) =>
              isLeave(x.kind) ||
              (x.kind === f.kind && f.kind !== "LAM_THEM") ||
              (["CONG_TAC", "TU_XA"].includes(f.kind) && ["CONG_TAC", "TU_XA"].includes(x.kind)),
          ),
          "Trùng đơn hoặc lịch nghỉ.",
        );
      if (f.kind === "TU_XA")
        check(
          range(f.from, f.to).every((d) => rulesOn(db, owner, d).policy.remote),
          "Chưa bật làm việc từ xa.",
        );
      if (f.kind === "DANG_KY")
        check(
          range(f.from, f.to).every((d) => rulesOn(db, owner, d).options.register),
          "Chưa bật đăng ký ca.",
        );
      if (f.kind === "CONG_TAC")
        check(
          Number.isSafeInteger(f.amount) && f.amount >= 0 && f.project.trim() && f.advance <= f.amount,
          "Cần mã điểm và tạm ứng không vượt dự toán.",
        );
      if (["DANG_KY", "DOI_CA"].includes(f.kind)) {
        check(!others.some((x) => x.exchange && x.status === "Chờ duyệt"), "Đang có đơn đổi ca chờ duyệt.");
        check(f.from >= today && db.shifts.some((s) => s.id === f.shift), "Chọn ca từ hôm nay.");
        check(
          !db.punches.some((v) => v.employee === owner.id && v.day >= f.from && v.day <= f.to),
          "Ngày đã có mốc.",
        );
        if (f.kind === "DANG_KY")
          check(
            !db.scheduleLocks?.some((x) => x.employee === owner.id && x.day >= f.from && x.day <= f.to),
            "Lịch đã khóa. Gửi đơn Đổi ca.",
          );
      }
      if (["DI_TRE", "VE_SOM", "DI_MUON_VE_SOM"].includes(f.kind)) {
        const { shift: s, short } = scheduleOn(db, owner, f.from);
        const { late, early, from, to } = permitWindow(s, short, f.start, f.end);
        check(
          f.from === f.to &&
            f.days > 0 &&
            (f.kind === "DI_TRE" ? late : f.kind === "VE_SOM" ? early : late || early),
          "Đi trễ tính từ đầu ca, về sớm tính đến cuối ca.",
        );
        if (f.kind === "DI_MUON_VE_SOM") f.kind = late ? "DI_TRE" : "VE_SOM";
        check(
          !others.some((x) => {
            if (!["DI_TRE", "VE_SOM", "DI_MUON_VE_SOM"].includes(x.kind)) return false;
            const other = permitWindow(s, short, x.start, x.end);
            return other.from < to && from < other.to;
          }),
          "Trùng khung giờ đã đăng ký.",
        );
      }
      if (f.kind === "CAP_NHAT_CONG") {
        const r = workday(db, owner, f.from, today);
        f.start ||= r.arrive;
        f.end ||= r.depart;
      }
      if (["CAP_NHAT_CONG", "LAM_THEM"].includes(f.kind)) {
        const overnight =
          f.start > f.end &&
          (f.kind === "LAM_THEM" ||
            (f.kind === "CAP_NHAT_CONG" && chosen(db, owner, f.from).start > chosen(db, owner, f.from).end));
        if (overnight && f.to === f.from) {
          f.to = dateAt(f.from, 1);
          open(f.to);
        }
        check(
          f.start &&
            f.end &&
            (overnight ? f.to === dateAt(f.from, 1) : mins(f.start) < mins(f.end) && f.from === f.to),
          "Chọn khoảng giờ hợp lệ.",
        );
        if (f.kind === "CAP_NHAT_CONG") check(f.to <= today, "Chưa thể điều chỉnh công tương lai.");
        if (f.kind === "LAM_THEM") {
          check(!overlapsShift(db, owner, f), "Giờ làm thêm không được trùng giờ làm chính của ca.");
          check(
            !db.forms.some(
              (x) =>
                x.employee === owner.id &&
                x.kind === "LAM_THEM" &&
                ["Chờ duyệt", "Đã duyệt"].includes(x.status) &&
                overlapOT(f, x),
            ),
            "Trùng giờ với đơn làm thêm đã gửi.",
          );
          const forecast = checkOvertime(db, owner, f, today);
          check(!forecast.blocked, forecast.warnings.join(" · "));
          f.otWarnings = forecast.warnings;
          if (!forecast.parts.length)
            f.otWarnings.push("Không có phút đủ điều kiện theo quy định đang áp dụng.");
        }
      }
      f.status = "Chờ duyệt";
      f.at = at;
      f.stageAt = at;
      f.step = 0;
      f.notes = history;
      const settings = checkRequest(db, owner, f, today);
      f.flow = approvalPath(
        db,
        owner,
        f,
        levels({ ...f, days: Math.max(scheduledDays, f.days) }, sampleLimit),
        settings,
      );
      if (f.peer) prepareSwap(db, f, today, settings.hours);
      f.steps = f.flow.map((s) => s.role);
      if (f.flow.some((s) => s.blocked))
        (f.warnings ??= []).push("Chưa có người duyệt hợp lệ. Chuyển Nhân sự điều phối, không bỏ cấp duyệt.");
      check(f.steps.length, "Chưa có cấp duyệt phù hợp.");
      db.forms.unshift(f);
      break;
    }
    case "approveMany": {
      check(c.ids.length && new Set(c.ids).size === c.ids.length, "Chọn các đơn khác nhau.");
      for (const id of c.ids) {
        const f = db.forms.find((x) => x.id === id);
        check(
          f && bulkEligible(db, f, actor, at),
          "Chỉ duyệt cùng lúc các đơn hợp lệ đang chờ bạn. Chưa thay đổi đơn nào.",
        );
        applyCore(
          db,
          { action: "approve", id, note: "Duyệt nhóm hợp lệ" },
          { actor, at, op: id, rev: db.rev },
        );
      }
      break;
    }
    case "peerDecision": {
      const f = db.forms.find((x) => x.id === c.id);
      check(
        f && f.exchange && f.peer === actor && awaitingPeer(f) && f.step === 0,
        "Lời mời không còn hiệu lực hoặc không dành cho bạn.",
      );
      if (c.accept) {
        verifySwap(db, f, today);
        f.exchange.acceptedAt = at;
        f.stageAt = at;
      } else {
        check(c.note.trim(), "Cần lý do từ chối.");
        f.status = "Từ chối";
      }
      f.notes.push({
        by: actor,
        at,
        text: [c.accept ? "Đồng nghiệp đồng ý đổi ca" : "Đồng nghiệp từ chối đổi ca", c.note.trim()]
          .filter(Boolean)
          .join(" · "),
      });
      break;
    }
    case "assignReviewer": {
      check(hr);
      const f = db.forms.find((x) => x.id === c.id);
      check(f && f.status === "Chờ duyệt" && c.note.trim(), "Chọn đơn chờ và nêu lý do điều phối.");
      const step = f.flow?.[f.step];
      check(
        !awaitingPeer(f) && !f.exchange?.managers.includes(step?.person ?? "") && f.peer !== c.person,
        "Cần giữ đúng quản lý trực tiếp của cả hai bên.",
      );
      const former =
        step &&
        usable(db, step.person, today) &&
        grants(db, step.person, "Đơn từ", "Duyệt") &&
        people(step.person);
      check(step && (step.blocked || !former || !employed(former, today)), "Bước này đã có người duyệt.");
      const member =
        usable(db, c.person, today) && grants(db, c.person, "Đơn từ", "Duyệt") && people(c.person);
      check(
        member &&
          employed(member, today) &&
          employed(member, f.from) &&
          member.id !== actor &&
          member.id !== f.employee &&
          member.id !== f.filedBy,
        "Chọn người duyệt hợp lệ, khác người lập, người hưởng và người điều phối.",
      );
      const targetRole = roleOf(member.id);
      check(
        targetRole !== "employee" && (step.required === false || targetRole === step.role),
        "Phải giữ đúng cấp duyệt bắt buộc.",
      );
      open(f.from, f.to);
      step.person = member.id;
      step.role = targetRole;
      step.blocked = false;
      f.steps[f.step] = targetRole;
      f.stageAt = at;
      f.notes.push({
        by: actor,
        at,
        text: "Điều phối cho " + member.name + " · " + c.note.trim(),
      });
      break;
    }
    case "objectProxy":
    case "requestRecall":
    case "acceptRecall":
    case "denyRecall": {
      const f = db.forms.find((x) => x.id === c.id);
      check(f && c.note.trim(), "Cần nhập lý do.");
      const owner = people(f.employee);
      check(owner);
      check(!f.exchange, "Không thu hồi đơn đổi ca hai bên bằng phê duyệt của một quản lý.");
      const object = c.action === "objectProxy";
      if (object) check(f.employee === actor && f.filedBy);
      if (object && f.status === "Chờ duyệt") {
        open(f.from, f.to);
        f.status = "Đã rút";
      } else {
        check(f.status === "Đã duyệt" && f.settled === undefined, "Chỉ xử lý đơn đã duyệt, chưa quyết toán.");
        if (object || c.action === "requestRecall") {
          check(f.employee === actor || (hr && f.filedBy !== actor));
          check(
            f.recall?.state !== "pending" &&
              (object || ruleFor(rulesOn(db, owner, today).requests, f.kind).reverse),
            "Chưa bật thu hồi hoặc đã có yêu cầu.",
          );
          const reviewer = [owner.manager, names.manager, names.director].find(
            (id) =>
              id &&
              id !== actor &&
              id !== owner.id &&
              id !== f.filedBy &&
              (owner.id !== names.manager || id === names.director) &&
              ["manager", "director"].includes(roleOf(id)) &&
              people(id) &&
              employed(people(id)!, today),
          );
          check(reviewer, "Chưa có quản lý đủ điều kiện xác nhận.");
          open(f.from, f.to);
          f.recall = {
            by: actor,
            at,
            reason: c.note.trim(),
            reviewer,
            state: "pending",
          };
        } else {
          check(f.recall && canReviewRecall(f, actor));
          open(f.from, f.to);
          if (c.action === "acceptRecall") {
            if (["DOI_CA", "DANG_KY"].includes(f.kind)) {
              check(
                !db.scheduleLocks?.some((x) => x.employee === owner.id && x.day >= f.from && x.day <= f.to),
                "Lịch đã khóa.",
              );
              check(
                !db.punches.some((x) => x.employee === owner.id && x.day >= f.from && x.day <= f.to),
                "Ca đã có mốc công. Cần đối chiếu trước.",
              );
            }
            f.status = "Đã rút";
            if (f.kind === "LAM_THEM")
              check(!compFund(db, owner, today).shortage, "Đã sử dụng phút nghỉ bù từ đơn này.");
            f.recall.state = "accepted";
          } else f.recall.state = "denied";
        }
      }
      const reason = {
        objectProxy: "Phản đối lập hộ",
        requestRecall: "Đề nghị thu hồi",
        acceptRecall: "Duyệt thu hồi",
        denyRecall: "Giữ hiệu lực đơn",
      }[c.action];
      (f.decisions ??= []).push({
        step: f.step,
        by: actor,
        at,
        action: c.action,
      });
      f.notes.push({ by: actor, at, text: reason + " · " + c.note.trim() });
      break;
    }
    case "approve":
    case "return":
    case "reject":
    case "withdraw":
    case "comment": {
      const f = db.forms.find((f) => f.id === c.id);
      check(f && f.status !== "Nháp");
      assertRegistrationDecision(db, f.id, c.action, at);
      const own = f.employee === actor;
      if (c.action === "comment") {
        check(
          own ||
            hr ||
            role === "director" ||
            (f.flow ? f.flow.some((s) => s.person === actor && !s.blocked) : f.steps.includes(role)),
        );
        check(c.note.trim(), "Nhập nội dung trao đổi.");
      } else {
        check(f.status === "Chờ duyệt", "Đơn đã có kết quả.");
        open(f.from, f.to);
        (f.decisions ??= []).push({
          step: f.step,
          by: actor,
          at,
          action: c.action,
        });
        if (c.action === "withdraw") {
          check(own);
          f.status = "Đã rút";
        } else {
          check(canSign(f, actor, at, db.cover));
          if (role === "manager") check(visible(db, actor).some((e) => touches(f, e.id)));
          if (f.exchange && c.action === "approve") verifySwap(db, f, today);
          if (actor === names.director && f.steps[f.step] === "manager")
            f.notes.push({
              by: actor,
              at,
              text: "Giám đốc tiếp nhận thay Trưởng bộ phận theo ủy quyền hoặc quá hạn.",
            });
          if (c.action === "return") {
            check(c.note.trim(), "Ghi nội dung cần bổ sung.");
            f.status = "Nháp";
            delete f.exchange;
            f.steps = [];
            f.step = 0;
          } else if (c.action === "reject") {
            check(
              !["KET_HON", "CON_KET_HON"].includes(f.kind),
              "Vui lòng yêu cầu bổ sung thông tin hoặc xác nhận.",
            );
            check(c.note.trim(), "Nhập lý do từ chối.");
            f.status = "Từ chối";
          } else {
            f.step++;
            f.stageAt = at;
            if (f.step >= f.steps.length) {
              if (f.kind === "BU") {
                const person = people(f.employee);
                check(
                  person && f.compUse?.length && !compFund(db, person, today).shortage,
                  "Thiếu nguồn phút nghỉ bù. Hãy trả đơn để kiểm tra lại.",
                );
              }
              if (f.kind === "CAP_NHAT_CONG") {
                const person = people(f.employee);
                check(person);
                const old = workday(db, person, f.from, today);
                (db.adjustments ??= []).push({
                  employee: person.id,
                  request: f.id,
                  day: f.from,
                  oldIn: old.arrive,
                  oldOut: old.depart,
                  start: f.start,
                  end: f.end,
                  at,
                });
              }
              f.status = "Đã duyệt";
              if (f.kind === "DOI_CA" || f.kind === "DANG_KY")
                for (const d of range(f.from, f.to)) {
                  check(
                    !db.punches.some((v) => v.day === d && v.employee === f.employee),
                    "Đã ghi nhận công, không thể đổi ca.",
                  );
                  check(d >= today, "Không đổi lịch ngày đã qua.");
                  const lock = db.scheduleLocks?.find((x) => x.employee === f.employee && x.day === d);
                  if (f.kind === "DANG_KY")
                    check(
                      !lock &&
                        !db.assign[f.employee + "/" + d] &&
                        !db.forms.some(
                          (x) =>
                            x !== f &&
                            x.kind === "DOI_CA" &&
                            x.status === "Đã duyệt" &&
                            x.employee === f.employee &&
                            x.from <= d &&
                            x.to >= d,
                        ),
                      "Lịch đã khóa hoặc đã có ca gán riêng.",
                    );
                  if (lock) {
                    lock.shift = f.shift;
                    lock.source = "exchange";
                  }
                }
              if (f.kind === "DOI_CA" || f.kind === "DANG_KY")
                scheduleIssues(db, people(f.employee)!, range(f.from, f.to));
              if (f.exchange) finishSwap(db, f);
            }
          }
        }
      }
      const prefix = {
        return: "Cần bổ sung",
        comment: "",
        approve: "Đồng ý",
        reject: "Từ chối",
        withdraw: "Đã rút đơn",
      }[c.action];
      f.notes.push({
        by: actor,
        at,
        text: [prefix, c.note].filter(Boolean).join(" · "),
      });
      break;
    }
    case "settle": {
      const f = db.forms.find((f) => f.id === c.id);
      check(f && f.employee === actor);
      check(
        f.kind === "CONG_TAC" &&
          f.status === "Đã duyệt" &&
          f.settled === undefined &&
          f.recall?.state !== "pending" &&
          today >= f.to &&
          c.receipt.trim(),
        "Kiểm tra lịch công tác và chứng từ.",
      );
      f.settled = c.amount;
      f.receipt = c.receipt;
      break;
    }
    case "inquiry":
      postQuestion(db, c, actor, at);
      break;
    case "send":
    case "confirm":
    case "lock":
    case "export": {
      const m = c.month,
        t = db.periods[m];
      check(/^\d{4}-(0[1-9]|1[012])$/.test(m), "Chọn kỳ công.");
      if (c.action === "export") {
        check(hr || role === "director");
        check(t?.locked, "Cần kỳ đã khóa.");
        break;
      }
      check(!t?.locked, "Kỳ đã khóa.");
      if (c.action === "send" || c.action === "lock")
        check(
          !db.forms.some((f) => f.recall?.state === "pending" && period(f.from) <= m && period(f.to) >= m),
          "Cần xử lý yêu cầu thu hồi đơn trước khi chốt công.",
        );
      if (c.action === "send") {
        check(hr);
        check(!c.deadline || c.deadline >= today, "Hạn xác nhận phải từ hôm nay.");
        check(!t && endMonth(m) < today, "Chỉ gửi kỳ đã kết thúc và chưa gửi.");
        const days: Record<string, DayFacts> = {};
        const rows = totals(db, m, today, {}, days);
        check(
          rows.length && !rows.some((r) => r.pending),
          "Cần xử lý hết ngày thiếu công và các mục chờ duyệt.",
        );
        db.periods[m] = {
          month: m,
          units: [...new Set(rows.map((r) => r.org))],
          policyVersions: [...new Set(Object.values(days).map((r) => r.policyVersion))],
          status: "sent",
          days,
          sent: at,
          deadline: c.deadline || undefined,
          locked: "",
          confirmed: [],
          rows,
          factors: (["weekday", "rest", "holiday"] as const).map(
            (k) => effective(db, "", endMonth(m)).policy[k],
          ),
        };
        break;
      }
      check(t, "Chưa gửi xác nhận.");
      if (c.action === "confirm") {
        check(
          t.rows.some((e) => e.id === actor) && !t.confirmed.includes(actor),
          "Bạn đã xác nhận hoặc không thuộc kỳ.",
        );
        check(
          !unresolvedQuestions(db, m).some((x) => x.employee === actor),
          "Còn thắc mắc chờ Nhân sự trả lời.",
        );
        t.confirmed.push(actor);
        if (t.rows.every((e) => t.confirmed.includes(e.id))) t.status = "confirmed";
      } else {
        check(hr);
        check(
          t.rows.every((e) => t.confirmed.includes(e.id)),
          "Cần đủ xác nhận của nhân viên.",
        );
        check(!unresolvedQuestions(db, m).length, "Kỳ còn thắc mắc chưa trả lời.");
        t.lockedBy = actor;
        t.locked = at;
        t.status = "locked";
      }
      break;
    }
    case "device": {
      const e = people(c.employee);
      check(e && visible(db, actor).some((p) => p.id === e.id));
      if (c.op === "register") {
        check(actor === e.id && e.device === "Chưa đăng ký");
        e.device = "Chờ duyệt";
      } else {
        check(e.id !== actor && (hr || role === "director"));
        check(
          c.op === "revoke" ? e.device !== "Chưa đăng ký" : e.device === "Chờ duyệt",
          "Thiết bị đã thay đổi.",
        );
        check(!waitingChange(db, e.id), "Cần xử lý yêu cầu đổi máy trước.");
        const previous = deviceId(db, e);
        const next = c.op === "approve" ? "VK-APP-" + e.code + "-" + (db.rev + 1) : "";
        (db.deviceHistory ??= []).push({
          employee: e.id,
          by: actor,
          at,
          action: c.op,
          previous,
          next,
          note: "",
        });
        e.device = c.op === "revoke" ? "Chưa đăng ký" : "Đã đăng ký";
      }
      break;
    }
    case "policy":
      check(hr);
      modify();
      check(
        !db.periods[period(today)]?.locked ||
          JSON.stringify(db.policy.holidays) === JSON.stringify(c.policy.holidays),
        "Nhập lịch lễ từ kỳ chưa khóa.",
      );
      for (const date of new Set([...db.policy.holidays, ...c.policy.holidays])) {
        if (db.policy.holidays.includes(date) !== c.policy.holidays.includes(date))
          check(!db.periods[period(date)]?.locked, "Không thay đổi lịch nghỉ của kỳ đã khóa.");
      }
      db.policy = c.policy;
      break;
    case "schedule":
      check(hr || role === "director");
      check(
        ["hr", "director"].includes(c.schedule.recipient) &&
          (c.schedule.frequency !== "Hằng tuần" || (c.schedule.onDay ?? 1) <= 7),
        "Kiểm tra người nhận và ngày chạy.",
      );
      db.schedules = [c.schedule, ...db.schedules.filter((s) => s.id !== c.schedule.id)];
      break;
  }
}
