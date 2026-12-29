import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accounts,
  inBox,
  searchMail,
  unreadCount,
} from "../modules/mail/logic/inbox";
import {
  defaults,
  move,
  readSettings,
  toggle,
} from "../modules/mail/logic/preferences";
import { sampleMail } from "../modules/mail/sample";
import { apps, boxes, quickOrder, settings } from "../modules/mail/config";
import { existsSync } from "node:fs";

test("Mail • Hộp thư gộp chỉ đếm thư đến, đủ bốn tab", () => {
  assert.equal(unreadCount(sampleMail), 8);
  assert.deepEqual(
    accounts.map((a) => unreadCount(sampleMail, a.id)),
    [4, 4],
  );
  assert.equal(
    unreadCount(
      sampleMail.map((m) => (m.id === "01" ? { ...m, unread: false } : m)),
      "projects",
    ),
    3,
  );
  assert.deepEqual(
    [0, 1, 2, 3].map(
      (tab) =>
        sampleMail.filter(
          (m) => inBox(m, { box: "inbox" }) && m.tab === tab && m.unread,
        ).length,
    ),
    [6, 1, 0, 1],
  );
  for (const person of [...accounts, ...sampleMail])
    assert.match(person.email, /^[a-z.]+@example\.com$/);
  assert.equal(new Set(sampleMail.map((m) => m.id)).size, sampleMail.length);
});
test("Mail • Hộp riêng, thư mục, nhãn và tìm kiếm không dấu", () => {
  const list = sampleMail.filter((m) =>
    inBox(m, { box: "all", account: "personal" }),
  );
  assert.ok(
    list.length &&
      list.every((m) => m.account === "personal" && m.box !== "trash"),
  );
  assert.equal(
    sampleMail.filter((m) =>
      inBox(m, { box: "all", label: "Báo giá", folder: "Đối tác" }),
    ).length,
    2,
  );
  assert.equal(searchMail(sampleMail, "mat dung")[0].id, "01");
  assert.equal(searchMail(sampleMail, "Thư mẫu đã phân loại").length, 0);
  assert.equal(Object.keys(boxes).length, 9);
  assert.equal(settings.length, 9);
  for (const app of apps)
    assert.ok(existsSync(app.file.split("#")[0]), app.file);
});
test("Mail • Ghim, sắp xếp riêng và hủy không đổi bản gốc", () => {
  assert.deepEqual(defaults.pins, ["unified", "inbox"]);
  const draft = {
    ...defaults,
    order: move(defaults.order, 1, 0),
    pins: toggle(defaults.pins, "sent"),
    accounts: move(defaults.accounts, 0, 1),
    visible: toggle(defaults.visible, "people"),
  };
  assert.deepEqual(readSettings(JSON.stringify(draft)), draft);
  assert.deepEqual(defaults.order, quickOrder);
  assert.equal(draft.accounts[0], "projects");
  assert.equal(draft.pins.at(-1), "sent");
  assert.equal(move(defaults.dock, 0, -1), defaults.dock);
});
test("Mail • Cấu hình thiếu, trùng hoặc bị sửa sai bị chặn", () => {
  assert.equal(readSettings(null), defaults);
  for (const changes of [
    { order: [] },
    { accounts: ["projects", "projects"] },
    { pins: ["fake"] },
    { folders: ["x", "X"] },
    { labels: [{ name: "X", color: "url(x)" }] },
    { dock: ["unknown"] },
  ]) {
    assert.throws(() =>
      readSettings(JSON.stringify({ ...defaults, ...changes })),
    );
  }
  assert.throws(() => readSettings("{"));
});
