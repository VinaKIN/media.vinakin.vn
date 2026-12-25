import {
  BookSchema,
  kinds,
  isLeave,
  type Book,
  type Command,
  type Form,
  type Role,
  type Punch,
} from "../types";
import { activeSite, assigned, siteFor, applyProject } from "./projects";
import { planRows, finishBatch, undoBatch } from "./batches";
import type { ImportInput } from "../types";
import {
  available,
  canSign,
  chosen,
  direct,
  duration,
  endMonth,
  mins,
  names,
  period,
  range,
  roleOf,
  totals,
  vietnam,
  weekDay,
} from "./calendar";

export function check(ok: unknown, msg = "Bạn không có quyền thực hiện thao tác này."): asserts ok {
  if (!ok) throw new Error(msg);
}
const overlap = (a: Form, b: Form) =>
  a.from <= b.to && a.to >= b.from && (a.half === "Cả ngày" || b.half === "Cả ngày" || a.half === b.half);
export const sampleLimit = 6000000;
export function levels(f: Form, threshold: number): Role[] {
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
export function evidence(db: Book, v: Punch) {
  const p = db.employees.find((e) => e.id === v.employee && e.active);
  check(p);
  const shift = chosen(db, p, v.day);
  const issues: string[] = [];
  const point = siteFor(db, v.project);
  const planned =
    point && point.site === v.site && activeSite(point, v.day) && assigned(db, p.id, point.id, v.day);
  if ((v.mode === "trip" && v.site !== "CT") || (v.mode === "office" && v.site === "CT"))
    issues.push("Sai nhóm điểm chấm công");
  if (v.project && !planned) issues.push("Điểm chưa phân công hoặc hết hiệu lực");
  if (p.device !== "Đã đăng ký") issues.push("Thiết bị chưa được duyệt");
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
  if (v.distance > (point?.radius ?? db.policy.radius[v.site])) issues.push("Ngoài bán kính GPS");
  if (v.accuracy > db.policy.accuracy) issues.push("GPS yếu");
  if (!v.photo) issues.push("Thiếu ảnh trực tiếp");
  if (v.offline) issues.push("Ghi khi mất mạng");
  if (!db.policy.outside && (v.time < shift.start || v.time > (weekDay(v.day) === 6 ? shift.sat : shift.end)))
    issues.push("Ngoài khung giờ");
  return issues;
}
export type Context = { actor: string; at: string; op: string; rev: number };
export function previewBatch(source: Book, input: ImportInput, ctx: Context) {
  const db = structuredClone(source);
  return planRows(db, input, ctx, (command) => applyCore(db, command, ctx));
}
export function transition(source: Book, c: Command, ctx: Context) {
  const { actor, op } = ctx;
  if (source.log.some((l) => l.op === op && l.actor_id === actor)) return source;
  check(ctx.rev === source.rev, "Dữ liệu đã thay đổi. Mở lại và kiểm tra trước khi lưu.");
  if (c.action === "punch" && source.punches.some((p) => p.id === c.punch.id)) return source;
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
    (db.policyHistory ??= []).push({
      at: ctx.at,
      actor,
      source: c.action,
      before: source.policy,
      after: db.policy,
    });
  }
  db.rev++;
  return BookSchema.parse(db);
}
function applyCore(db: Book, c: Command, { actor, at }: Context) {
  const today = vietnam(at).slice(0, 10),
    role = roleOf(actor);
  const me = db.employees.find((p) => p.id === actor && p.active);
  check(me);
  const hr = role === "hr";
  const people = (id: string) => db.employees.find((p) => p.id === id && p.active);
  const open = (from: string, to = from) => {
    const dates = range(from, to);
    check(dates.length, "Chọn khoảng ngày hợp lệ, tối đa 366 ngày.");
    for (const d of dates) {
      const m = period(d);
      check(!db.periods[m]?.locked, "Kỳ đã khóa. Giữ bản gốc và lập điều chỉnh vào kỳ mở.");
      if (db.periods[m]) delete db.periods[m];
    }
    return dates;
  };
  const modify = () =>
    check(
      !Object.values(db.periods).some((v) => !v.locked),
      "Đang gửi xác nhận kỳ công. Hoàn tất chốt công trước khi thay đổi.",
    );
  switch (c.action) {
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
      check(hr);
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
        if (old) {
          check(row.balance >= old.balance - available(db, old), "Số phép không đủ cho đơn đã gửi.");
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
        } else db.employees.push({ ...row, device: "Chưa đăng ký", joined: today });
      }
      check(new Set(db.employees.map((p) => p.code)).size === db.employees.length, "Trùng mã chấm công.");
      break;
    }
    case "shift": {
      check(hr);
      modify();
      check(!db.shifts.some((s) => s.id === c.shift.id), "Mã ca đã dùng. Tạo mã mới để giữ lịch sử.");
      db.shifts.push(c.shift);
      break;
    }
    case "assign": {
      check(hr || role === "manager");
      check(c.people.length && db.shifts.some((s) => s.id === c.shift), "Chọn người và ca làm việc.");
      const dates = open(c.from, c.to);
      check(c.from >= today, "Chỉ phân ca từ hôm nay. Ngày đã qua cần đơn điều chỉnh.");
      for (const id of c.people) {
        const e = people(id);
        check(e && (hr || direct(e, actor)));
        for (const d of dates) {
          check(
            !db.assign[id + "/" + d] &&
              !db.punches.some((v) => v.employee === id && v.day === d) &&
              !db.forms.some(
                (f) =>
                  f.employee === id && isLeave(f.kind) && f.status === "Đã duyệt" && d >= f.from && d <= f.to,
              ),
            "Đã phân ca, đã ghi công hoặc đã nghỉ. Vui lòng kiểm tra lại lịch.",
          );
          db.assign[id + "/" + d] = c.shift;
        }
      }
      break;
    }
    case "punch": {
      const v = c.punch;
      check(v.employee === actor && v.day <= today);
      if (db.punches.some((p) => p.id === v.id)) return;
      open(v.day);
      const existing = db.punches.filter((p) => p.day === v.day && p.employee === actor);
      check(!existing.some((p) => p.kind === v.kind), "Đã có mốc này. Gửi đơn cập nhật nếu cần sửa.");
      const previous = existing.find((p) => p.kind === "in");
      check(
        (v.kind === "in" && !existing.length) || (v.kind === "out" && previous && previous.time < v.time),
        "Cần giờ Ra sau giờ Vào. Kiểm tra lịch sử hoặc gửi giải trình.",
      );
      const issues = evidence(db, v);
      const site = siteFor(db, v.project);
      if (v.mode === "trip" && (!site || !activeSite(site, v.day) || !assigned(db, actor, v.project, v.day)))
        check(v.explanation?.trim(), "Công tác phát sinh cần lý do để quản lý đối chiếu.");
      db.punches.push({
        ...v,
        created: at,
        issues,
        radius: site?.radius ?? db.policy.radius[v.site],
        pointName: site?.name ?? v.project,
      });
      break;
    }
    case "review": {
      const v = db.punches.find((v) => v.id === c.id),
        p = v && people(v.employee);
      check(v && p && direct(p, actor));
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
      check(f.employee === actor);
      check(Object.hasOwn(kinds, f.kind), "Loại đơn chưa cấu hình.");
      const old = db.forms.find((o) => o.id === f.id);
      check(!db.bin?.some((x) => x.form.id === f.id), "Mã đơn không khả dụng.");
      check(!old || (old.employee === actor && old.status === "Nháp"), "Đơn đã được gửi.");
      db.forms = db.forms.filter((o) => o.id !== f.id);
      delete f.settled;
      delete f.receipt;
      const history = old?.notes ?? [];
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
      f.days = duration(f.from, f.to, f.half, db.policy.holidays);
      check(f.half === "Cả ngày" || f.from === f.to, "Nghỉ nửa ngày chỉ chọn một ngày.");
      const others = db.forms.filter(
        (x) => x.employee === actor && ["Chờ duyệt", "Đã duyệt"].includes(x.status) && overlap(f, x),
      );
      if (isLeave(f.kind)) {
        check(f.days > 0, "Lịch nghỉ không có buổi làm việc.");
        check(
          !others.some((x) => isLeave(x.kind) || ["CONG_TAC", "TU_XA"].includes(x.kind)),
          "Trùng lịch nghỉ hoặc lịch làm việc đã gửi.",
        );
        if (f.kind === "KET_HON" || f.kind === "CON_KET_HON") {
          const max = f.kind === "KET_HON" ? 3 : 1;
          check(f.days <= max, "Vượt số ngày nghỉ kết hôn. Hãy tách phần nghỉ thêm.");
        }
        const jobs = db.jobs?.filter((j) => j.employee === actor && j.day >= f.from && j.day <= f.to) ?? [];
        if (f.days >= 1 && jobs.length) {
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
          check(f.handover !== actor && people(f.handover), "Chọn người khác đang làm việc để bàn giao.");
        if (f.kind === "NGHI_PHEP") check(available(db, me) >= f.days, "Số phép còn lại không đủ.");
      } else
        check(
          !others.some(
            (x) =>
              isLeave(x.kind) ||
              x.kind === f.kind ||
              (["CONG_TAC", "TU_XA"].includes(f.kind) && ["CONG_TAC", "TU_XA"].includes(x.kind)),
          ),
          "Trùng đơn hoặc lịch nghỉ.",
        );
      if (f.kind === "TU_XA") check(db.policy.remote, "Chưa bật làm việc từ xa.");
      if (f.kind === "CONG_TAC")
        check(f.project.trim() && f.advance <= f.amount, "Cần mã điểm và tạm ứng không vượt dự toán.");
      if (["DANG_KY", "DOI_CA"].includes(f.kind))
        check(f.from >= today && db.shifts.some((s) => s.id === f.shift), "Chọn ca từ hôm nay.");
      if (["DI_TRE", "VE_SOM", "DI_MUON_VE_SOM"].includes(f.kind)) {
        const s = chosen(db, me, f.from),
          finish = weekDay(f.from) === 6 ? s.sat : s.end;
        const late = f.start === s.start && f.end < finish;
        const early = f.end === finish && f.start > s.start;
        check(
          f.days > 0 && (f.kind === "DI_TRE" ? late : f.kind === "VE_SOM" ? early : late || early),
          "Đi trễ tính từ đầu ca, về sớm tính đến cuối ca.",
        );
        if (f.kind === "DI_MUON_VE_SOM") f.kind = late ? "DI_TRE" : "VE_SOM";
        check(
          !others.some(
            (x) =>
              ["DI_TRE", "VE_SOM", "DI_MUON_VE_SOM"].includes(x.kind) && x.start < f.end && f.start < x.end,
          ),
          "Trùng khung giờ đã đăng ký.",
        );
      }
      if (["CAP_NHAT_CONG", "LAM_THEM", "DI_TRE", "VE_SOM"].includes(f.kind)) {
        check(
          f.start && f.end && mins(f.start) < mins(f.end) && f.from === f.to,
          "Chọn một ngày và khoảng giờ hợp lệ.",
        );
        if (f.kind === "CAP_NHAT_CONG") check(f.from <= today, "Chưa thể điều chỉnh công tương lai.");
        if (f.kind === "LAM_THEM" && f.days) {
          const s = chosen(db, me, f.from);
          check(
            f.end <= s.start || f.start >= (weekDay(f.from) === 6 ? s.sat : s.end),
            "Giờ làm thêm không được trùng ca.",
          );
        }
      }
      f.status = "Chờ duyệt";
      f.at = at;
      f.stageAt = at;
      f.step = 0;
      f.notes = history;
      f.steps = levels(f, sampleLimit);
      check(f.steps.length, "Chưa có cấp duyệt phù hợp.");
      db.forms.unshift(f);
      break;
    }
    case "approve":
    case "return":
    case "reject":
    case "withdraw":
    case "comment": {
      const f = db.forms.find((f) => f.id === c.id);
      check(f && f.status !== "Nháp");
      const own = f.employee === actor;
      if (c.action === "comment") {
        check(own || hr || role === "director" || f.steps.includes(role));
        check(c.note.trim(), "Nhập nội dung trao đổi.");
      } else {
        check(f.status === "Chờ duyệt", "Đơn đã có kết quả.");
        open(f.from, f.to);
        if (c.action === "withdraw") {
          check(own);
          f.status = "Đã rút";
        } else {
          check(canSign(f, actor, at, db.cover));
          if (actor === names.director && f.steps[f.step] === "manager")
            f.notes.push({
              by: actor,
              at,
              text: "Giám đốc tiếp nhận thay Trưởng bộ phận theo ủy quyền hoặc quá hạn.",
            });
          if (c.action === "return") {
            check(c.note.trim(), "Ghi nội dung cần bổ sung.");
            f.status = "Nháp";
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
              f.status = "Đã duyệt";
              if (f.kind === "DOI_CA" || f.kind === "DANG_KY")
                for (const d of range(f.from, f.to)) {
                  check(
                    !db.punches.some((v) => v.day === d && v.employee === f.employee),
                    "Đã ghi nhận công, không thể đổi ca.",
                  );
                  db.assign[f.employee + "/" + d] = f.shift;
                }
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
          today >= f.to &&
          c.receipt.trim(),
        "Kiểm tra lịch công tác và chứng từ.",
      );
      f.settled = c.amount;
      f.receipt = c.receipt;
      break;
    }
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
      if (c.action === "send") {
        check(hr);
        check(!t && endMonth(m) < today, "Chỉ gửi kỳ đã kết thúc và chưa gửi.");
        const rows = totals(db, m, today);
        check(
          rows.length && !rows.some((r) => r.pending),
          "Cần xử lý hết ngày thiếu công và các mục chờ duyệt.",
        );
        db.periods[m] = {
          sent: at,
          locked: "",
          confirmed: [],
          rows,
          factors: [db.policy.weekday, db.policy.rest, db.policy.holiday],
        };
        break;
      }
      check(t, "Chưa gửi xác nhận.");
      if (c.action === "confirm") {
        check(
          t.rows.some((e) => e.id === actor) && !t.confirmed.includes(actor),
          "Bạn đã xác nhận hoặc không thuộc kỳ.",
        );
        t.confirmed.push(actor);
      } else {
        check(hr);
        check(
          t.rows.every((e) => t.confirmed.includes(e.id)),
          "Cần đủ xác nhận của nhân viên.",
        );
        t.locked = at;
      }
      break;
    }
    case "device": {
      const e = people(c.employee);
      check(e);
      if (c.op === "register") {
        check(actor === e.id && e.device === "Chưa đăng ký");
        e.device = "Chờ duyệt";
      } else {
        check(e.id !== actor && (hr || role === "director"));
        check(
          c.op === "revoke" ? e.device !== "Chưa đăng ký" : e.device === "Chờ duyệt",
          "Thiết bị đã thay đổi.",
        );
        e.device = c.op === "revoke" ? "Chưa đăng ký" : "Đã đăng ký";
      }
      break;
    }
    case "policy":
      check(hr);
      modify();
      for (const date of new Set([...db.policy.holidays, ...c.policy.holidays])) {
        if (db.policy.holidays.includes(date) !== c.policy.holidays.includes(date))
          check(!db.periods[period(date)]?.locked, "Không thay đổi lịch nghỉ của kỳ đã khóa.");
      }
      db.policy = c.policy;
      break;
    case "schedule":
      check(hr || role === "director");
      db.schedules = [c.schedule, ...db.schedules.filter((s) => s.id !== c.schedule.id)];
      break;
  }
}
