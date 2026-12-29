import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

type Feedback = { choice: string; note: string }[];
type Review = {
  stages: { title: string; steps: [string, string, string][] }[];
  readState: (text: string | null) => Feedback;
  backupReview: (state: Feedback, stage: number, item: number, example?: string) => string;
  parseReview: (text: string) => { state: Feedback; example?: string };
  report: (state: Feedback) => string;
  mergeReview: (state: Feedback, input: Feedback) => { added: number[]; next: Feedback; conflicts: number[] };
};

const load = () : Review => createRequire(import.meta.url)("../crm-guide/review.js");

test("Trang CRM công khai có 7 mốc, 38 nội dung và các đường dẫn hoạt động", () => {
  const html = readFileSync("crm-7-moc.html", "utf8");
  assert.match(html, /crm-guide\/review\.js/);
  assert.doesNotMatch(html, /7-moc\/Ban-thu/);
  const { stages } = load();
  assert.equal(stages.length, 7);
  const steps = stages.flatMap(s => s.steps);
  assert.equal(steps.length, 38);
  for (const [label, href] of steps) {
    assert.match(href, /^(business|settings|v5\/permissions|crm-guide\/excel)\.html(?:#|$)/, label);
    assert.ok(existsSync(href.split("#")[0]), label);
  }
  for (const file of ["review.js", "device.html", "touch.html", "excel.html", "sheet.js", "prepare.js"]) {
    const text = readFileSync("crm-guide/" + file, "utf8");
    assert.doesNotMatch(text, /127\.0\.0\.1|localhost|Mo-7-moc|Ban-thu\/|Phan-quyen\.html/);
  }
  const device = readFileSync("crm-guide/device.html", "utf8");
  assert.doesNotMatch(device, /localStorage\.|vinakin\.preview\.v5|\.dispatchEvent\(/);
});

test("Phiếu dùng lại được trên web, giữ vị trí, không tự thay góp ý cũ", () => {
  const ui = load();
  const state = ui.readState(null);
  state[1] = { choice: "revise", note: "Xem lại\nlịch gọi" };
  state[5].choice = "ok";
  const backup = ui.backupReview(state, 1, 0, "dai-ly");
  assert.equal(ui.parseReview(backup).example, "dai-ly");
  assert.deepEqual(ui.parseReview(ui.report(state)).state, state);
  assert.throws(() => ui.parseReview(backup.replace("dai-ly", "ngoai")));
  const local = ui.readState(null);
  local[1].note = "Ghi chú hiện tại";
  const merged = ui.mergeReview(local, state);
  assert.deepEqual(merged.added, [5]);
  assert.deepEqual(merged.conflicts, [1]);
  assert.equal(merged.next[1].note, "Ghi chú hiện tại");
  assert.deepEqual(ui.mergeReview(merged.next, state).added, []);
});
