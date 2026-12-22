import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ChatApp from "../components/chat/ChatApp";
import { initialDemo, demoView, applyDemo } from "../lib/group/demo";
import {
  agenda,
  seedAgenda,
  scoped,
  changeWork,
  roomsFor,
  visibleSections,
  late,
  matchingRooms,
  answer,
} from "../lib/group/chat-work";
const seed = initialDemo(),
  tasks = seedAgenda(),
  director = demoView(seed, "director"),
  dealer = demoView(seed, "dealer"),
  sale = demoView(seed, "sale");

test("Chat landing, independent project link, 15 shortcuts and gated live mode", () => {
  for (const portable of [true, false]) {
    const home = renderToStaticMarkup(createElement(ChatApp, { portable }));
    assert.match(home, /Tổng quan hôm nay/);
    assert.match(home, /Hỏi VinaKIN AI/);
    assert.match(home, /class="cw-existing" hidden/);
    const linked = renderToStaticMarkup(
      createElement(ChatApp, { portable, selected: seed.projects[1].id }),
    );
    assert.doesNotMatch(linked, /class="cw-existing" hidden|Tổng quan hôm nay/);
    assert.match(linked, /Penthouse An Phú/);
    const live = renderToStaticMarkup(
      createElement(ChatApp, { portable, live: true }),
    );
    assert.doesNotMatch(live, /cw-shell|Mô phỏng|Villa Hồ Tây|Hỏi VinaKIN AI/);
  }
  assert.equal(new Set(visibleSections(director)).size, 15);
  assert.ok(!visibleSections(dealer).includes("insights"));
  assert.ok(!visibleSections(sale).includes("insights"));
});
test("Chat work is projected by role, never shares internal tasks with dealers", () => {
  assert.ok(agenda.safeParse(tasks).success);
  assert.ok(!agenda.safeParse([...tasks, tasks[0]]).success);
  assert.ok(
    !agenda.safeParse([{ ...tasks[0], due: "2026-99-19T15:00" }]).success,
  );
  assert.ok(
    !agenda.safeParse([{ ...tasks[0], privateCost: "SENTINEL" }]).success,
  );
  assert.ok(
    scoped(dealer, tasks).every(
      (x) => x.author === "dealer" && x.owner === "dealer",
    ),
  );
  assert.equal(scoped({ ...director, projects: [] }, tasks).length, 0);
  assert.equal(changeWork(dealer, tasks, { ...tasks[0], done: true }), null);
  assert.equal(
    changeWork(director, tasks, { ...tasks[0], owner: "dealer" }),
    null,
  );
  assert.equal(
    changeWork(sale, tasks, { ...tasks[0], text: "overwritten" }),
    null,
  );
  const next = changeWork(sale, tasks, { ...tasks[0], done: true });
  assert.ok(next);
  assert.equal(
    scoped(director, next).find((w) => w.id === tasks[0].id)?.done,
    true,
  );
  assert.equal(tasks[0].done, false);
});
test("Due times use the local Vietnam demo clock and completed work leaves the alert list", () => {
  const w = tasks[0];
  assert.equal(late(director, w), true);
  assert.equal(late(director, { ...w, due: "2026-12-18T15:30" }), false);
  assert.equal(late(director, { ...w, done: true }), false);
  assert.equal(
    answer(director, tasks, "viec nao qua han?").text.includes(w.text),
    true,
  );
  assert.equal(
    answer(dealer, tasks, "việc nào quá hạn?").text.includes(w.text),
    false,
  );
});
test("Briefing and published quote queries honor room scope", () => {
  const q = "Dự án tuần này có gì đáng lo?";
  assert.ok(answer(director, tasks, q).text.includes("Showroom Tây Hồ"));
  assert.ok(!answer(dealer, tasks, q).text.includes("Showroom Tây Hồ"));
  assert.equal(answer(director, tasks, "Báo giá Villa Hồ Tây").links.length, 0);
  assert.equal(
    answer(director, tasks, "Báo giá Maison Đà Nẵng").links.length,
    1,
  );
});
test("Answers link to permitted rooms and update after a decision", () => {
  const p = seed.projects[0];
  assert.equal(matchingRooms(director, "ho tay")[0].p.id, p.id);
  assert.equal(matchingRooms(dealer, "@GiamDoc").length, 0);
  assert.equal(answer(director, tasks, "Ai nhắc tôi?").links.length, 1);
  assert.equal(answer(dealer, tasks, "Mẫu cần duyệt").links.length, 0);
  assert.equal(answer(director, tasks, "Mẫu cần duyệt").links[0].project, p.id);
  assert.equal(roomsFor({ ...director, now: p.until })[0].review, false);
  const next = applyDemo(
    seed,
    "director",
    {
      op: "append",
      project: p.id,
      revision: 3,
      action: { op: "review", accept: true, reason: "" },
    },
    "00000000-0000-4000-8000-000000008800",
  );
  assert.equal(
    answer(demoView(next, "director"), tasks, "Mẫu cần duyệt").links.length,
    0,
  );
  assert.equal(
    answer(director, tasks, "thông tin không xác định").source,
    "Trợ lý mô phỏng",
  );
});
