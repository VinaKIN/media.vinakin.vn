import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../modules/hr/logic/sample";
import { evidence, transition, previewBatch } from "../modules/hr/logic/commands";
import { anomalies, allocation, difference, projectTotals } from "../modules/hr/logic/projects";
import { workday } from "../modules/hr/logic/calendar";
import {
  templates,
  sourceKeys,
  mapHeaders,
  toRows,
  identify,
  normalizeCell,
  defaults,
  fields,
  expandRoster,
  type Source,
} from "../modules/hr/logic/workbook";
import { BookSchema, type Command, type Book, type ImportRow } from "../modules/hr/types";
import { readSheets, writeXlsx } from "../shared/data/logic/sheet";

const today = "2026-12-24",
  at = today + "T16:00:00+07:00";
const hr = "VNK03",
  tech = "NV000005",
  mgr = "VNK02";
const ctx = (db: Book, actor = hr) => ({ actor, op: "OP" + db.rev, rev: db.rev, at });
const row = (sheet: Source, values: Record<string, string>) => ({ sheet, line: 2, values });
const upload = (b: Book, rows: ImportRow[], actor = hr) =>
  transition(b, { action: "upload", input: { version: b.rev, rows, mode: "both" } }, ctx(b, actor));
const pair = row("CHAM_CONG", { employee: tech, day: today, start: "08:01", end: "17:00" });
test("Nhận lịch ngang và đối chiếu chỉ bằng mã chấm công, không cho ghép sai người", () => {
  const b = sample(today);
  const sheet = expandRoster({
    name: "Lịch",
    rows: [
      ["Mã NV", "25/12/2026", "26/12/2026"],
      ["VNK01", "CA_CT", "CA_KHO"],
    ],
  });
  const db = upload(b, toRows("PHAN_CA", sheet.rows, mapHeaders("PHAN_CA", sheet.rows[0])));
  assert.equal(db.assign["VNK01/2026-12-25"], "CA_CT");
  assert.equal(db.assign["VNK01/2026-12-26"], "CA_KHO");
  const values = { code: "101", day: today, start: "08:15", end: "17:30" };
  assert.equal(upload(b, [row("CHAM_CONG", values)]).comparisons?.[0].employee, "VNK01");
  assert.throws(() => upload(b, [row("CHAM_CONG", { ...values, employee: tech })]), /không khớp/);
});
const fromFile = templates(today)
  .slice(1)
  .filter((s) => s.rows.length > 1)
  .reverse()
  .flatMap((s) => toRows(s.name as Source, s.rows, mapHeaders(s.name as Source, s.rows[0])));
test("20 màn hình có nguồn nhập, mẫu Excel nhiều trang đảo thứ tự tự ghép đúng", async () => {
  assert.equal(Object.keys(defaults).length, 20);
  const file = await readSheets("Mau.xlsx", writeXlsx(templates(today)).buffer);
  assert.equal(file.length, sourceKeys.length + 1);
  for (const s of file.slice(1)) {
    const k = identify(s, "NHAN_VIEN");
    assert.equal(k, s.name);
    const map = mapHeaders(k, s.rows[0]);
    assert.deepEqual(
      fields(k).map((k) => map[k]),
      fields(k).map((_, i) => i),
      s.name,
    );
  }
  assert.equal(normalizeCell("day", "2/1/2027"), "2027-01-02");
  assert.equal(normalizeCell("start", "0.375"), "09:00");
  const b = sample(today),
    db = upload(b, fromFile);
  assert.equal(db.employees.at(-1)?.code, "00900");
  assert.equal(db.assign["NV900/2026-12-25"], "KS01");
  assert.equal(db.jobs?.at(-1)?.project, "CT900");
  assert.equal(db.teams?.at(-1)?.members[0], "NV900");
  assert.equal(upload(db, fromFile), db);
});
test("Ghi nguyên lô, chặn lặp, quá hạn, xung đột và hoàn tác trái quyền", () => {
  const b = sample(today),
    db = upload(b, [pair]);
  assert.equal(db.rev, 1);
  const rollback: Command = { action: "undoUpload", id: "OP0" };
  assert.throws(() => transition(db, rollback, ctx(db, mgr)));
  assert.throws(() => transition(db, rollback, { ...ctx(db), at: "2027-01-01T16:00:00+07:00" }));
  assert.throws(() => transition(db, rollback, { ...ctx(db), rev: 0 }));
  const original = transition(db, rollback, ctx(db));
  assert.equal(original.comparisons, undefined);
  assert.equal(original.batches?.[0].undone, true);
  assert.throws(() => transition(original, rollback, ctx(original)));
  assert.throws(() => upload(b, [pair, pair]), /Trùng/);
  assert.equal(b.comparisons, undefined);
  assert.throws(() => upload(b, Array(2001).fill(pair)), /2.000/);
  assert.throws(() =>
    upload(b, [...fromFile, row("PHAN_CA", { employee: "NV900", from: "2026-12-26", shift: "SAI" })]),
  );
  assert(!b.employees.some((p) => p.id === "NV900"));
  const input = { version: 0, mode: "both" as const, rows: [pair] };
  assert.throws(() => transition(db, { action: "upload", input }, ctx(db)), /đổi/);
  db.log.push({
    action: "upload",
    actor_id: hr,
    op: "OP0",
    entity_id: "0",
    entity_type: "upload",
    created_at: at,
    payload_hash: "test",
  });
  assert.equal(transition(db, { action: "upload", input }, ctx(b)), db);
});
test("Mốc Excel chỉ đối chiếu, không thêm bằng chứng, không ghi kỳ khóa hoặc ngoài phạm vi", () => {
  const b = sample(today),
    db = upload(b, [pair]);
  assert.deepEqual(b.punches, db.punches);
  assert.deepEqual(b.reviews, db.reviews);
  const d = workday(
    db,
    db.employees.find((e) => e.id === tech)!,
    today,
    today,
  );
  assert.equal(difference(db, d)?.mismatch, true);
  assert(anomalies(db, d, today).includes("Lệch Excel"));
  assert.throws(() => upload(b, [pair], "VNK01"));
  assert.throws(() => upload(b, fromFile, mgr));
  b.periods["2026-12"] = { locked: at, confirmed: [], rows: [], factors: [], sent: at };
  assert.throws(() => upload(b, [pair]), /khóa/);
  assert.throws(() => upload(b, [row("QUY_DINH", { holiday: today })]), /khóa/);
});
test("Nhập đơn chỉ tạo nháp cá nhân, không nhập hộ hay tự phê duyệt", () => {
  const b = sample(today),
    entry = row("CONG_TAC", {
      id: "D900",
      employee: tech,
      from: today,
      project: "CT-028",
      reason: "Đo ô cửa",
      status: "Đã duyệt",
    });
  assert.throws(() => upload(b, [entry]));
  const db = upload(b, [entry], tech);
  assert.equal(db.forms[0].status, "Nháp");
  assert.deepEqual(db.forms[0].steps, []);
  assert.equal(upload(db, [entry], tech), db);
  const check = previewBatch(
    b,
    { rows: [row("THIET_BI", { employee: tech, device: "Chưa đăng ký" })], mode: "both", version: b.rev },
    ctx(b),
  );
  assert.equal(check[0].type, "Bỏ qua");
});
test("Phân bổ theo dự án kiểm tra trùng giờ, ca, phân công và nghỉ trưa, không đổi công", () => {
  const source = sample(today),
    p = source.employees.find((e) => e.id === tech)!;
  const arrival = source.punches.find((v) => v.employee === tech && v.day === today && v.kind === "in")!;
  const paired = transition(
    source,
    { action: "punch", punch: { ...arrival, id: "RA-KT", kind: "out", time: "17:00" } },
    ctx(source, tech),
  );
  const b = transition(
    paired,
    {
      action: "segment",
      segment: {
        id: "LS0",
        employee: tech,
        day: today,
        project: "CT-036",
        item: "Cửa trượt",
        activity: "Đo khung",
        start: "08:30",
        end: "11:30",
        result: "Đã đo",
      },
    },
    ctx(paired, tech),
  );
  const job = b.jobs!.find((j) => j.employee === tech && j.day === today)!;
  const s = {
    id: "LS1",
    employee: tech,
    day: today,
    project: job.project,
    item: job.item,
    activity: "Đo kính",
    start: "13:00",
    end: "15:00",
    result: "Đã đo",
  };
  const cmd: Command = { action: "segment", segment: s };
  const db = transition(b, cmd, ctx(b, tech));
  const d = workday(db, p, today, today);
  assert.equal(d.credit, 1);
  assert.equal(allocation(d, db.segments!).used, 300);
  const summary = projectTotals(db, [d])[0];
  assert.equal(summary.planned, 180);
  assert.equal(summary.delta, 120);
  assert.throws(() => transition(b, cmd, ctx(b, "VNK01")));
  assert.throws(
    () => transition(db, { action: "segment", segment: { ...s, id: "LS2" } }, ctx(db, tech)),
    /Trùng giờ/,
  );
  assert.throws(
    () => transition(b, { action: "segment", segment: { ...s, start: "11:45" } }, ctx(b, tech)),
    /nghỉ trưa/,
  );
  assert.throws(
    () => transition(b, { action: "segment", segment: { ...s, project: "VP-01" } }, ctx(b, tech)),
    /phân công/,
  );
  assert.throws(() => transition(b, { action: "segment", segment: { ...s, end: "18:30" } }, ctx(b, tech)), /Vào/);
  const check = evidence(db, {
    ...db.punches[0],
    employee: tech,
    day: today,
    site: "CT",
    project: job.project,
    distance: 151,
  });
  assert(check.includes("Ngoài bán kính GPS"));
});
test("Dữ liệu bản trước nâng cấp vẫn mở và nhập đối chiếu được", () => {
  const b = sample(today);
  delete b.sites;
  delete b.segments;
  delete b.jobs;
  delete b.teams;
  const next = upload(BookSchema.parse(b), [pair]);
  assert.equal(next.comparisons?.length, 1);
  assert.equal(next.punches.length, b.punches.length);
});
