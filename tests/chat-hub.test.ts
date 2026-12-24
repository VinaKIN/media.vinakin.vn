import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ChatApp from "../components/chat/ChatApp";
import { keyboardShown } from "../components/chat/usePhoneKeyboard";
import { demoView, initialDemo, applyDemo } from "../lib/group/demo";
import { timeline } from "../lib/group/model";
import { seedAgenda } from "../lib/group/chat-work";
import {
  tabs,
  commands,
  checks,
  keyFor,
  emptyBook,
  notebook,
  readBook,
  health,
  summary,
  changes,
  flip,
  finance,
  suggestions,
} from "../lib/group/chat-hub";

const seed = initialDemo(),
  director = demoView(seed, "director"),
  dealer = demoView(seed, "dealer");
const villa = seed.projects[0],
  order = seed.projects[2],
  t = timeline(director, villa);
test("Eight demo tabs, ten slash commands and deep link are isolated from authenticated mode", () => {
  assert.equal(new Set(tabs).size, 8);
  assert.equal(new Set(commands.map((c) => c[0])).size, 10);
  for (const portable of [true, false]) {
    const props = { selected: villa.id, showDetails: true, portable };
    const demo = renderToStaticMarkup(createElement(ChatApp, props));
    assert.match(demo, /pane-details/);
    for (const tab of tabs) assert.ok(demo.includes('title="' + tab + '"'));
    assert.match(demo, /Sức khỏe công trình/);
    const gated = renderToStaticMarkup(
      createElement(ChatApp, { ...props, live: true }),
    );
    assert.doesNotMatch(
      gated,
      /ph-panel|Sức khỏe công trình|Champagne|Winboss|ph-footer/,
    );
  }
});
test("Official approval is gated by phase, role, permission, protection and drawing", () => {
  assert.ok(checks(director, villa, t).allowed);
  for (const v of [
    dealer,
    demoView(seed, "sale"),
    demoView(seed, "manager"),
    { ...director, rights: [] },
    { ...director, now: villa.until },
  ])
    assert.equal(checks(v, villa, t).allowed, false);
  const next = demoView(
    applyDemo(
      seed,
      "director",
      {
        op: "publish",
        kind: "Bản vẽ",
        previous: 1,
        brand: villa.brand,
        objectId: randomUUID(),
      },
      randomUUID(),
    ),
    "director",
  );
  assert.equal(checks(next, villa, timeline(next, villa)).allowed, false);
  const done = demoView(
    applyDemo(
      seed,
      "director",
      {
        op: "append",
        project: villa.id,
        revision: t.revision,
        action: { op: "review", accept: true, reason: "" },
      },
      randomUUID(),
    ),
    "director",
  );
  assert.equal(checks(done, villa, timeline(done, villa)).allowed, false);
});
test("Isolated notebook rejects damaged or excess fields and tracks acknowledgements", () => {
  assert.notEqual(keyFor(villa, "dealer"), keyFor(villa, "director"));
  assert.notEqual(keyFor(order, "director"), keyFor(villa, "director"));
  const b = emptyBook();
  assert.equal(readBook("bad"), null);
  assert.equal(readBook(undefined), null);
  assert.deepEqual(readBook(null), b);
  assert.equal(notebook.safeParse({ ...b, cost: "SENTINEL" }).success, false);
  assert.equal(
    notebook.safeParse({
      ...b,
      markers: [{ file: villa.id, variant: "A", x: -9, y: 1, text: "x" }],
    }).success,
    false,
  );
  assert.equal(
    changes(t, { ...b, seen: t.events[1].id }).length,
    t.events.length - 2,
  );
  assert.deepEqual(flip(flip(b, "pins", villa.id), "pins", villa.id), b);
  const suggest = suggestions(t, b);
  const book = {
    ...b,
    needs: [{ ...suggest[0], id: randomUUID(), done: true }],
  };
  assert.equal(suggestions(t, book).length, 0);
  const first = health(director, villa, t, seedAgenda(), b);
  assert.equal(first.score, 82);
  assert.equal(first.open.length, 1);
  assert.equal(first.open[0].owner, "director");
  assert.equal(
    health(dealer, villa, timeline(dealer, villa), seedAgenda(), b).open[0]
      .owner,
    "dealer",
  );
  assert.equal(health(director, villa, t, seedAgenda(), book).score, 92);
});
test("Financial illustrations reconcile issued quotes and filter dealer view before rendering", () => {
  assert.equal(finance(director, t), null);
  const info = finance(director, timeline(director, order));
  assert.ok(info?.payment);
  assert.equal(
    info.payment.rows.reduce((s, r) => s + r.amount, 0),
    info.quote,
  );
  assert.equal(info.payment.received + info.payment.remaining, info.quote);
  assert.equal(finance(dealer, timeline(dealer, order))?.payment, null);
  const digest = summary(
    dealer,
    villa,
    timeline(dealer, villa),
    emptyBook(),
    [],
  );
  assert.ok(!JSON.stringify(digest).includes("@GiamDoc"));
});

test("Bố cục bàn phím chỉ bật trên điện thoại khi đang gõ, tắt khi bàn phím đóng", () => {
  assert.equal(keyboardShown(390, 284, false, true), true);
  // Chạm nút trong ô soạn làm mất tiêu điểm: giữ nguyên để nút không nhảy chỗ.
  assert.equal(keyboardShown(390, 284, true, false), true);
  assert.equal(keyboardShown(390, 0, true, true), false);
  assert.equal(keyboardShown(390, 100, false, true), false);
  assert.equal(keyboardShown(390, 284, false, false), false);
  assert.equal(keyboardShown(1280, 400, false, true), false);
});
