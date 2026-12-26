import { initialLeave } from "../leave-options";
import { columnsFor } from "./columns";
import { effective } from "./rules";
import { readHolidays, holidayHeaders } from "./holiday-import";
import { z } from "zod";
import { matchCode } from "./regulations";
import {
  EmployeeSchema,
  ShiftSchema,
  CompareSchema,
  RequestSchema,
  ScheduleSchema,
  PolicySchema,
  kinds,
  organs,
  roles,
  type Book,
  type ImportInput,
  type Command,
  type ImportRow,
} from "../types";
import { fold, validateRows, columnsList } from "./import";
import { canImport, usable } from "./access";
import { range, roleOf, visible, vietnam, period } from "./calendar";
import { permitted, sourceKeys, heading, type Source } from "./workbook";
import { requireValue as need } from "./projects";

type Meta = { at: string; actor: string; op: string; rev: number };
type Apply = (command: Command) => void;
export type Review = {
  row: ImportRow;
  type: "Thêm" | "Sửa" | "Bỏ qua" | "Lỗi";
  info: string;
};
const collections = [
  "employees",
  "shifts",
  "sites",
  "jobs",
  "teams",
  "segments",
  "comparisons",
  "priorOT",
  "regulations",
  "schedules",
  "forms",
  "assign",
  "policy",
] as const;
// A schema parse can reorder keys without changing a row.
const stable = (value: unknown) =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
const equal = (a: unknown, b: unknown) => stable(a) === stable(b);
const decimal = (s: string) => Number((s || "").replace(",", "."));
function lookup(obj: Record<string, string>, s: string) {
  const k = Object.keys(obj).find((key) => [obj[key], key].some((n) => fold(n) === fold(s ?? "")));
  need(k, "Giá trị ngoài danh mục.");
  return k;
}
export function checkInput(input: ImportInput, db: Book, ctx: Meta) {
  need(input.version === db.rev, "Dữ liệu đã đổi. Kiểm tra lại trước khi ghi.");
  need(
    ["both", "create", "update"].includes(input.mode) && input.rows.length && input.rows.length <= 2000,
    "Mỗi lần nhập từ 1 đến 2.000 dòng.",
  );
  need(usable(db, ctx.actor, vietnam(ctx.at).slice(0, 10)));
  for (const row of input.rows)
    need(
      sourceKeys.includes(row.sheet as Source) &&
        permitted(row.sheet as Source, roleOf(ctx.actor)) &&
        canImport(db, ctx.actor, row.sheet),
      "Không có quyền nhập trang " + (sourceKeys.includes(row.sheet as Source) ? row.sheet : "này") + ".",
    );
}
export function planRows(db: Book, input: ImportInput, ctx: Meta, apply: Apply) {
  checkInput(input, db, ctx);
  const { actor, at } = ctx,
    today = vietnam(at).slice(0, 10),
    seen = new Set<string>(),
    review: Review[] = [];
  const sorted = [...input.rows].sort(
    (a, b) => sourceKeys.indexOf(a.sheet as Source) - sourceKeys.indexOf(b.sheet as Source),
  );
  const add = (row: ImportRow) => {
    const { values: v } = row,
      s = row.sheet as Source;
    const read = (key: string, required = false) => {
      const value = v[key]?.trim() ?? "";
      need(!required || value, "Thiếu " + heading(s, key) + ".");
      return value;
    };
    const code = (key: string) => read(key, true).toUpperCase();
    const matches =
      (s === "CHAM_CONG" || s === "DOI_CHIEU") && v.code
        ? visible(db, actor).filter((p) => matchCode(db, p, v.code.toUpperCase(), read("day")))
        : [];
    need(matches.length < 2, "Mã chấm công ghép với nhiều nhân viên. Kiểm tra lại mã.");
    const byCode = matches[0];
    const id = read("id").toUpperCase(),
      employee = read("employee").toUpperCase() || byCode?.id || "",
      day = read("day"),
      project = read("project").toUpperCase();
    if ((s === "CHAM_CONG" || s === "DOI_CHIEU") && v.code)
      need(employee && employee === byCode?.id, "Mã chấm công và nhân viên không khớp.");
    const unique = (key: string) => {
      need(!seen.has(key), "Trùng mã hoặc dòng trong tệp.");
      seen.add(key);
    };
    const assertOpen = (d: string) =>
      need(
        z.iso.date().safeParse(d).success && !db.periods[period(d)],
        "Kỳ đang xác nhận, đã khóa hoặc ngày không hợp lệ.",
      );
    const ok = (old: unknown, next: unknown, run: () => void, note = "") => {
      if (old !== undefined && equal(old, next)) {
        review.push({ row, type: "Bỏ qua", info: "Đã có, không đổi" });
        return;
      }
      need(
        old === undefined ? input.mode !== "update" : input.mode !== "create",
        old === undefined ? "Chưa có mã để cập nhật." : "Mã đã có.",
      );
      const diff =
        old && next && typeof next === "object"
          ? Object.keys(next)
              .filter(
                (k) => !equal((old as Record<string, unknown>)[k], (next as Record<string, unknown>)[k]),
              )
              .map(
                (k) =>
                  String((old as Record<string, unknown>)[k] ?? "—") +
                  " → " +
                  String((next as Record<string, unknown>)[k] ?? "—"),
              )
              .join(", ")
          : "";
      run();
      review.push({
        row,
        type: old === undefined ? "Thêm" : "Sửa",
        info: [note, diff].filter(Boolean).join(" · ") || id || employee,
      });
    };
    const getPerson = () => {
      const p = visible(db, actor).find((e) => e.id === employee);
      need(p, "Kiểm tra mã nhân viên và phạm vi phụ trách.");
      return p;
    };
    if (s === "NHAN_VIEN") {
      unique("nv:" + code("id"));
      unique("cc:" + code("code"));
      const old = db.employees.find((p) => p.id === id);
      const res = validateRows(
        db,
        [columnsList.map((k) => read(k))],
        Object.fromEntries(columnsList.map((k, i) => [k, i])) as Parameters<typeof validateRows>[2],
        today,
      );
      need(!res.errors.length, res.errors.join(" ").replaceAll("Dòng 2 · ", ""));
      const next = res.records[0];
      ok(old, next, () => apply({ action: "employees", rows: [next] }));
      return;
    }
    if (s === "CA_LAM_VIEC") {
      unique("ca:" + code("id"));
      const shift = ShiftSchema.parse({
        id,
        name: v.name,
        start: v.start,
        lunch: v.lunch,
        resume: v.resume,
        end: v.end,
        sat: v.sat,
        site: lookup(organs, v.site),
      });
      ok(
        db.shifts.find((p) => p.id === id),
        shift,
        () => apply({ action: "shift", shift }),
      );
      return;
    }
    if (s === "CONG_TRINH") {
      unique("ct:" + code("id"));
      const old = db.sites?.find((p) => p.id === id);
      const raw = {
        id,
        name: read("name", true),
        site: lookup(organs, v.site),
        from: v.from,
        to: v.to,
        radius: decimal(read("radius", true)),
        qr: read("qr", true),
        address: v.address || old?.address || "",
        lat: v.lat ? decimal(v.lat) : old?.lat,
        lng: v.lng ? decimal(v.lng) : old?.lng,
        item: v.item || old?.item || "",
        contact: v.contact || old?.contact || "",
        customer: v.customer || old?.customer || "",
        order: v.order || old?.order || "",
      };
      const site = { ...raw, site: raw.site as keyof typeof organs };
      ok(old, site, () => apply({ action: "project", project: site }));
      return;
    }
    if (s === "PHONG_BAN") {
      unique("team:" + code("id"));
      const team = {
        id,
        name: read("name", true),
        org: lookup(organs, v.org) as keyof typeof organs,
        members: read("members", true)
          .toUpperCase()
          .split(/[,; ]+/),
      };
      ok(
        db.teams?.find((t) => t.id === id),
        team,
        () => apply({ action: "team", team }),
      );
      return;
    }
    if (s === "QUY_DINH") {
      unique("policy:" + read("holiday"));
      const flag = (key: "remote" | "outside") => {
        const value = fold(read(key));
        if (!value) return db.policy[key];
        need(value === "co" || value === "khong", "Chọn Có hoặc Không.");
        return value === "co";
      };
      const policy = PolicySchema.parse({
        ...db.policy,
        ...Object.fromEntries(
          ["tolerance", "annual", "standard", "accuracy", "longAbsence", "weekday", "rest"]
            .filter((k) => read(k))
            .map((k) => [k, decimal(read(k))]),
        ),
        holiday: read("holidayRate") ? decimal(read("holidayRate")) : db.policy.holiday,
        radius: {
          VP: read("vpRadius") ? decimal(read("vpRadius")) : db.policy.radius.VP,
          KHO: read("khoRadius") ? decimal(read("khoRadius")) : db.policy.radius.KHO,
          CT: read("ctRadius") ? decimal(read("ctRadius")) : db.policy.radius.CT,
        },
        remote: flag("remote"),
        outside: flag("outside"),
        holidays: [...new Set([...db.policy.holidays, ...(v.holiday ? [v.holiday] : [])])],
      });
      if (v.holiday && !db.policy.holidays.includes(v.holiday)) assertOpen(v.holiday);
      ok(db.policy, policy, () => apply({ action: "policy", policy }));
      return;
    }
    if (s === "LICH_BAO_CAO") {
      unique("report:" + code("id"));
      const schedule = ScheduleSchema.parse({
        id,
        report: v.report,
        frequency: v.frequency,
        time: v.time,
        recipient: lookup(roles, v.recipient),
        active: true,
      });
      ok(
        db.schedules.find((t) => t.id === id),
        schedule,
        () => apply({ action: "schedule", schedule }),
      );
      return;
    }
    if (["COT_CONG", "NGAY_LE", "LOAI_NGHI"].includes(s)) {
      need(roleOf(actor) === "hr", "Cần quyền Nhân sự.");
      const config = effective(db, "", today);
      const base = { action: "regulation" as const, unit: "", from: today, policy: config.policy };
      if (s === "COT_CONG") {
        const sheet = read("sheet", true);
        need(sheet === "summary" || sheet === "detail", "Loại bảng detail hoặc summary.");
        unique(s + sheet + code("id"));
        need(/^X\d+$/.test(id), "Cột tùy chỉnh cần mã X1, X2…");
        const options = structuredClone(config.options),
          cols = options.layouts[sheet] ?? columnsFor(sheet);
        const old = cols.find((c) => c.id === id),
          next = {
            id,
            label: read("label", true),
            formula: read("formula", true),
            visible: old?.visible ?? true,
          };
        options.layouts[sheet] = old ? cols.map((c) => (c.id === id ? next : c)) : [...cols, next];
        ok(old, next, () => apply({ ...base, section: "attendance", options }));
        return;
      }
      const leave = structuredClone(config.leave ?? initialLeave(config.policy.holidays));
      if (s === "NGAY_LE") {
        const from = read("from", true),
          title = read("title"),
          to = read("to", true);
        unique(s + from + title);
        const old = leave.holidays.find((h) => h.from === from && h.title === title);
        const same =
          old &&
          old.name === read("holidayName") &&
          old.to === to &&
          old.substitute === read("substitute") &&
          old.note === read("note");
        if (same) {
          ok(old, old, () => {});
          return;
        }
        need(!old?.confirmed, "Ngày lễ đã xác nhận, cần xử lý trong quy định nghỉ.");
        for (const day of range(from, to)) assertOpen(day);
        if (v.substitute) assertOpen(v.substitute);
        const rest = leave.holidays.filter((h) => h !== old);
        const next = readHolidays(
          [holidayHeaders, [read("holidayName", true), from, to, read("substitute"), title, read("note")]],
          +from.slice(0, 4),
          rest,
          db.employees.map((p) => p.title),
        )[0];
        leave.holidays = [...rest, next];
        ok(old, next, () => apply({ ...base, section: "leave", leave }), "Chờ Nhân sự xác nhận ngày lễ.");
        return;
      }
      const kind = lookup(kinds, read("kind", true));
      unique(s + kind);
      const old = leave.types.find((t) => t.code === kind);
      need(old, "Kiểm tra loại nghỉ.");
      const next = { ...old, name: read("leaveName", true), pay: v.pay ? decimal(v.pay) : old.pay };
      leave.types = leave.types.map((t) => (t.code === kind ? next : t));
      ok(
        old,
        next,
        () => apply({ ...base, section: "leave", leave }),
        "Áp dụng theo phiên bản quy định từ hôm nay.",
      );
      return;
    }
    const p = getPerson();
    if (s === "SO_DU_PHEP") {
      const year = +read("year", true),
        delta = decimal(read("balance", true)),
        note = read("reason", true);
      unique("balance:" + employee + year);
      const old = db.ledger?.find(
        (x) => x.employee === employee && x.year === year && x.origin === "initial",
      );
      need(
        !old || (old.delta === delta && old.note === note),
        "Đã có số đầu kỳ. Điều chỉnh bằng bút toán riêng.",
      );
      ok(old, old ?? { delta, note }, () =>
        apply({ action: "leaveCredit", year, employee, delta, note, initial: true }),
      );
      return;
    }
    if (s === "OT_DAU_KY") {
      const month = read("month", true),
        minutes = Math.round(decimal(read("hours", true)) * 60),
        note = read("reason", true);
      unique(s + employee + month);
      const old = db.priorOT?.find((x) => x.employee === employee && x.month === month);
      need(!old || (old.minutes === minutes && old.note === note), "Không ghi đè giờ đã nhập.");
      ok(old, old ?? { minutes, note }, () => apply({ action: "openingOT", month, employee, minutes, note }));
      return;
    }
    if (s === "MA_CHAM") {
      unique("code:" + code("code"));
      unique("nv:" + employee);
      const next = EmployeeSchema.parse({ ...p, code: code("code") });
      ok(p, next, () => apply({ action: "employees", rows: [next] }));
      return;
    }
    if (s === "THIET_BI") {
      unique("device:" + employee);
      review.push({
        row,
        type: "Bỏ qua",
        info:
          p.device === read("device", true)
            ? "Khớp thiết bị"
            : "Khác trạng thái · Chỉ đối chiếu, cần duyệt riêng",
      });
      return;
    }
    if (s === "PHAN_CA") {
      const from = read("from", true),
        to = v.to || from,
        shift = code("shift"),
        dates = range(from, to);
      assertOpen(from);
      assertOpen(to);
      need(
        dates.length && from >= today && p.joined <= from,
        "Kiểm tra thời gian phân ca từ hôm nay và ngày vào làm.",
      );
      let all = true;
      for (const d of dates) {
        assertOpen(d);
        const key = employee + "/" + d;
        unique("ca:" + key);
        if (db.assign[key] !== shift) all = false;
      }
      ok(all ? shift : undefined, shift, () =>
        apply({ action: "assign", people: [employee], shift, from, to }),
      );
      return;
    }
    if (s === "PHAN_CONG") {
      unique("job:" + code("id"));
      const job = {
        id,
        employee,
        day,
        project,
        item: read("item", true),
        planned: Math.round(decimal(read("planned", true)) * 60),
      };
      ok(
        db.jobs?.find((t) => t.id === id),
        job,
        () => apply({ action: "job", job }),
      );
      return;
    }
    if (s === "PHAN_BO_GIO") {
      need(actor === employee || roleOf(actor) === "hr");
      unique("seg:" + code("id"));
      const previous = db.segments?.find((x) => x.id === id);
      need(!previous || previous.employee === employee, "Mã phân bổ không khả dụng.");
      const segment = {
        id,
        employee,
        day,
        project,
        item: read("item", true),
        activity: read("activity", true),
        start: v.start,
        end: v.end,
        result: v.result || previous?.result || "",
      };
      ok(
        db.segments?.find((t) => t.id === id),
        segment,
        () => apply({ action: "segment", segment }),
      );
      return;
    }
    if (s === "CHAM_CONG" || s === "DOI_CHIEU") {
      need(actor === employee || ["hr", "manager"].includes(roleOf(actor)));
      const key = employee + "/" + day;
      unique("pair:" + key);
      assertOpen(day);
      need(
        day <= today && day >= p.joined && (v.start || v.end) && (!v.start || !v.end || v.end > v.start),
        "Kiểm tra ngày, giờ Vào/Ra.",
      );
      const previous = db.comparisons?.find((t) => t.id === key);
      const x = CompareSchema.parse({
        id: key,
        employee,
        day,
        start: v.start || previous?.start || "",
        end: v.end || previous?.end || "",
        note: v.note || previous?.note || "",
      });
      need(!x.start || !x.end || x.start < x.end, "Giờ ra phải sau giờ vào.");
      ok(
        db.comparisons?.find((t) => t.id === key),
        x,
        () => {
          db.comparisons = [...(db.comparisons ?? []).filter((t) => t.id !== key), x];
        },
        "Chỉ đối chiếu · Giữ mốc gốc",
      );
      return;
    }
    if (s === "NGHI_PHEP" && v.balance) {
      need(
        roleOf(actor) === "hr" && !id && !v.from && !v.to,
        "Phép đầu kỳ cần Nhân sự nhập riêng, không kèm đơn.",
      );
      unique("balance:" + employee);
      const next = EmployeeSchema.parse({ ...p, balance: decimal(v.balance) });
      ok(p, next, () => apply({ action: "employees", rows: [next] }));
      return;
    }
    need(actor === employee, "Chỉ được tạo đơn nháp cho chính mình.");
    unique("form:" + code("id"));
    const existing = db.forms.find((f) => f.id === id);
    need(!existing || (existing.employee === actor && existing.status === "Nháp"), "Mã đơn không khả dụng.");
    const from = read("from", true),
      to = v.to || from,
      dates = range(from, to);
    need(dates.length, "Kiểm tra khoảng ngày.");
    dates.forEach(assertOpen);
    const kind = ["CAP_NHAT_CONG", "DOI_CA", "TU_XA"].includes(s)
      ? s
      : s === "CONG_TAC"
        ? "CONG_TAC"
        : s === "LAM_THEM"
          ? "LAM_THEM"
          : lookup(kinds, v.kind || "NGHI_PHEP");
    if (kind === "CONG_TAC") need(project, "Cần mã công trình.");
    if (s === "TRE_SOM") need(["DI_TRE", "VE_SOM"].includes(kind), "Chọn DI_TRE hoặc VE_SOM.");
    if (kind === "CAP_NHAT_CONG") need(from === to && (v.start || v.end), "Nhập giờ Vào hoặc Ra cần sửa.");
    if (kind === "LAM_THEM")
      need(from === to && v.start && v.end && v.start !== v.end, "Kiểm tra giờ bắt đầu và kết thúc.");
    if (["DI_MUON_VE_SOM", "DI_TRE", "VE_SOM"].includes(kind))
      need(from === to && v.start && v.end && v.start < v.end, "Kiểm tra khoảng giờ.");
    if (kind === "DOI_CA" || kind === "DANG_KY")
      need(
        db.shifts.some((x) => x.id === v.shift),
        "Chưa có mã ca.",
      );
    const f = RequestSchema.parse({
      id,
      employee,
      kind,
      from,
      to,
      reason: read("reason", true),
      peer: kind === "DOI_CA" ? v.peer || undefined : undefined,
      handover: v.handover || undefined,
      tasks: v.tasks || undefined,
      days: 0,
      half: v.half || "Cả ngày",
      amount: decimal(v.amount),
      advance: decimal(v.advance),
      project,
      shift: v.shift || "",
      start: v.start || "",
      end: v.end || "",
      at: existing?.at || at,
      stageAt: existing?.stageAt || at,
      status: "Nháp",
      notes: [],
      steps: [],
      step: 0,
    });
    ok(existing, f, () => apply({ action: "draft", form: f }), "Đơn nháp · Chưa gửi duyệt");
  };
  for (const row of sorted) {
    try {
      add(row);
    } catch (e) {
      const info =
        e instanceof Error && e.name === "Error" && e.message.length < 250
          ? e.message
          : "Kiểm tra mã, ngày, giờ và các trường bắt buộc.";
      review.push({ row, type: "Lỗi", info });
    }
  }
  return review;
}
export function finishBatch(before: Book, db: Book, review: Review[], ctx: Meta) {
  const error = review.find((r) => r.type === "Lỗi");
  need(!error, error?.info);
  if (!review.some((r) => r.type === "Thêm" || r.type === "Sửa")) return before;
  const changed = collections.filter((k) => !equal(before[k], db[k]));
  const undo = JSON.stringify({
    ...Object.fromEntries(changed.map((k) => [k, before[k] ?? null])),
    initialCount: (db.ledger?.length ?? 0) - (before.ledger?.length ?? 0),
  });
  const counts = sourceKeys.flatMap((k) => {
    const items = review.filter((r) => r.row.sheet === k);
    return items.length
      ? [
          k +
            " · +" +
            items.filter((r) => r.type === "Thêm").length +
            " / sửa " +
            items.filter((r) => r.type === "Sửa").length +
            " / bỏ qua " +
            items.filter((r) => r.type === "Bỏ qua").length,
        ]
      : [];
  });
  db.batches = [
    {
      id: ctx.op,
      actor: ctx.actor,
      at: ctx.at,
      rev: before.rev + 1,
      counts,
      undo,
      undone: false,
    },
    ...(before.batches ?? []).map((b) => ({ ...b, undo: "" })),
  ];
  return db;
}
export function undoBatch(db: Book, id: string, ctx: Meta) {
  const batch = db.batches?.find((b) => b.id === id && b.actor === ctx.actor);
  need(
    batch && batch.undo && !batch.undone && batch.rev === db.rev,
    "Chỉ hoàn tác lô mới nhất của bạn khi dữ liệu chưa thay đổi.",
  );
  const age = Date.parse(ctx.at) - Date.parse(batch.at);
  need(age >= 0 && age <= 7 * 86400000, "Đã quá 7 ngày.");
  const data = JSON.parse(batch.undo);
  for (const k of collections)
    if (Object.hasOwn(data, k)) {
      if (data[k] === null) delete db[k];
      else Object.assign(db, { [k]: data[k] });
    }
  if (data.initialCount > 0) {
    const ledger = db.ledger ?? [];
    const opening = ledger
      .filter((x) => x.at === batch.at && x.by === batch.actor && x.origin === "initial")
      .slice(-data.initialCount);
    need(opening.length === data.initialCount, "Không thể hoàn tác số đầu kỳ.");
    db.ledger = ledger.filter((x) => !opening.includes(x));
  }
  batch.undone = true;
  batch.undo = "";
}
