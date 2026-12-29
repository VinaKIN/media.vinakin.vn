import { test } from "node:test";
import assert from "node:assert/strict";
import { previewImport } from "../scripts/marketing-v10/bridge";
import { overview } from "../shared/shell/marketing-data";
import { entryTarget, oldDestination } from "../scripts/suite-entry";
import { areas } from "../scripts/marketing-v10/ui/kit";
import { steps } from "../scripts/marketing-v10/ui/steps";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OperationMap } from "../scripts/marketing-v10/ui/OperationMap";
import { canSelectSeat, transition } from "../scripts/marketing-v10/browser";
import {
  clockStart,
  empty,
  initial,
  view,
} from "../scripts/marketing-v10/operations";

test("Bàn Làm Việc chỉ mở từ cửa chính, giữ dấu trang cũ và khu vực thử quyền", () => {
  assert.equal(entryTarget("/", "", "", false), true);
  assert.equal(entryTarget("/index.html", "", "", false), false);
  assert.equal(entryTarget("/", "#post=1", "", false), false);
  assert.equal(entryTarget("/", "", "?code=1", false), false);
  assert.equal(entryTarget("/", "", "", true), false);
  assert.equal(oldDestination("#legacy-seo"), "seo");
  assert.equal(oldDestination("#legacy-unknown"), undefined);
});

test("28 mục có người phụ trách, tác vụ, kết quả và đề xuất riêng", () => {
  const tags = areas.flatMap(([, list]) => list);
  assert.equal(new Set(tags).size, 28);
  assert.deepEqual(Object.keys(steps).sort(), tags.sort());
  for (const tag of tags) {
    const [owner, input, action, output, next, upgrade] = steps[tag];
    assert.ok([owner, input, action, output, upgrade].every(Boolean));
    assert.ok(tags.includes(next));
  }
});
const intake = {
  name: "An",
  brand: "GERTIO",
  phone: "0912345678",
  email: "a@example.test",
  source: "Website",
  interest: "Cửa nhôm kính",
  opt: "Có",
  proof: "đã duyệt",
};
const sample = { id: "NK-00001", intake };
const before = {
  data: {
    leads: [
      sample,
      {
        id: "NK-00002",
        intake: { ...intake, phone: "", email: "A@EXAMPLE.TEST" },
      },
      { id: "NK-00003", intake: {} },
      { id: "CH-1" },
    ],
  },
};
test("V10B chỉ đối chiếu hồ sơ phát sinh, không chuyển quyền gửi hay phân công", () => {
  const original = JSON.stringify(before);
  const report = previewImport(before, []);
  assert.deepEqual(
    report.map((r) => r.status),
    ["Mới", "Trùng liên hệ", "Thiếu dữ liệu"],
  );
  assert.ok(
    report[0].entry &&
      !("opt" in report[0].entry) &&
      !("proof" in report[0].entry),
  );
  assert.equal(previewImport(before, [sample])[0].status, "Trùng liên hệ");
  assert.equal(JSON.stringify(before), original);
  assert.throws(() => previewImport({ data: [] }, []));
});
test("Không chuyển quyền Marketing qua dữ liệu tìm kiếm", () => {
  assert.deepEqual(overview({ state: { leads: [sample] } }, "dealer"), []);
  assert.deepEqual(overview({ state: { leads: [sample] } }, "sale"), []);
  assert.deepEqual(overview({ state: {} }, "director"), []);
  const state = initial(clockStart);
  const sale = overview({ state }, "sale", clockStart);
  assert.ok(sale.length > 0);
  const actual = view(state, "Hoàng Anh", clockStart).data.filter(
    (t) => !t.ref,
  );
  assert.deepEqual(
    sale.map((t) => t.id).sort(),
    actual.map((t) => t.id).sort(),
  );
  for (const item of sale) {
    assert.equal(item.late, actual.find((row) => row.id === item.id)?.late);
    assert.deepEqual(Object.keys(item).sort(), ["brand", "id", "late", "name"]);
  }
  assert.deepEqual(overview({ state }, "manager"), []);
  assert.deepEqual(overview({ state }, "dealer"), []);
  assert.equal(canSelectSeat("Giám đốc", "sale"), false);
  assert.equal(canSelectSeat("Hoàng Anh", "sale"), true);
  assert.equal(canSelectSeat("QLKD", "manager"), false);
  assert.equal(canSelectSeat("Marketing", "unknown"), false);
});
test("Bản in và màn hình chỉ gồm các tag trong phạm vi", () => {
  const html = renderToStaticMarkup(
    createElement(OperationMap, {
      allowed: (tag) => tag === "Email" || tag === "Workflow",
      visit: () => {},
      data: [],
      canImport: false,
      busy: false,
      submit: async () => false,
    }),
  );
  assert.match(html, /2 MỤC THEO VAI TRÒ/);
  assert.equal(html.match(/<article/g)?.length, 3);
  assert.doesNotMatch(html, /Đối chiếu bản V10B|#legacy-|GERTIO|ROMADIO/);
});
test("Chuyển qua lệnh V10 chuẩn, kiểm tra gửi lặp và phiên bản cũ", () => {
  const room = { state: initial(clockStart) };
  const s = room.state;
  const original = s.leads.length;
  const entry = previewImport(before, s.leads)[0]?.entry;
  assert.ok(entry);
  const request = {
    key: crypto.randomUUID(),
    version: s.version,
    cmd: { op: "add", entries: [entry], queue: false, place: empty },
  };
  assert.equal(transition(room, "Marketing", clockStart, request), true);
  assert.equal(transition(room, "Marketing", clockStart, request), false);
  assert.throws(
    () =>
      transition(room, "Marketing", clockStart, {
        ...request,
        key: crypto.randomUUID(),
      }),
    /STALE/,
  );
  assert.equal(s.leads.length, original + 1);
  assert.ok(s.leads[0].stage < 4);
  assert.equal(s.leads[0].intake?.consent, false);
  assert.equal(previewImport(before, s.leads)[0].status, "Trùng liên hệ");
});
