import assert from "node:assert/strict";
import { test } from "node:test";
import { backSteps } from "../lib/group/back-steps";

// A small stand-in for the browser: a list of entries and a place in it.
function browser(start: { vkSteps?: number; page: string }[] = []) {
  const list = [{ page: "trước Chat" }, ...start] as {
    vkSteps?: number;
    page: string;
  }[];
  if (!start.length) list.push({ page: "Chat" });
  let at = list.length - 1;
  const jobs: (() => void)[] = [];
  const past = {
    get state() {
      return list[at];
    },
    pushState(s: (typeof list)[number]) {
      list.splice(++at, list.length, s);
    },
    go(n = 0) {
      jobs.push(() => {
        at += n;
        steps.moved();
      });
    },
  };
  const steps = backSteps(
    () => past,
    (f) => jobs.push(f),
  );
  const run = () => {
    while (jobs.length) jobs.shift()!();
  };
  return {
    steps,
    run,
    press(n: number) {
      past.go(n);
      run();
    },
    get at() {
      return at;
    },
    get here() {
      return list[at].page;
    },
  };
}
function layer(b: ReturnType<typeof browser>, seen: string[], name: string) {
  let off = () => {};
  // Like React: the closed layer is unmounted right after.
  off = b.steps.add(() => {
    seen.push(name);
    off();
  });
  b.run();
  return () => {
    off();
    b.run();
  };
}

test("Quay lại đóng hộp thoại, rồi thông tin, rồi phòng, rồi mới rời Chat", () => {
  const b = browser(),
    seen: string[] = [];
  layer(b, seen, "phòng");
  layer(b, seen, "thông tin");
  layer(b, seen, "hộp thoại");
  b.press(-1);
  assert.deepEqual(seen, ["hộp thoại"]);
  b.press(-1);
  b.press(-1);
  assert.deepEqual(seen, ["hộp thoại", "thông tin", "phòng"]);
  assert.equal(b.here, "Chat");
  b.press(-1);
  assert.equal(b.here, "trước Chat");
});
test("Mũi tên trên thanh đầu không để dư bước", () => {
  const b = browser(),
    seen: string[] = [],
    leave = layer(b, seen, "phòng");
  leave();
  assert.deepEqual(seen, []);
  assert.equal(b.at, 1);
  // The way forward leads to an entry with nothing open: it is undone.
  b.press(1);
  assert.equal(b.at, 1);
  assert.deepEqual(seen, []);
  b.press(-1);
  assert.equal(b.here, "trước Chat");
});
test("Đổi hộp thoại này sang hộp thoại khác chỉ giữ một bước", () => {
  const b = browser(),
    seen: string[] = [];
  layer(b, seen, "phòng");
  const first = b.steps.add(() => seen.push("một"));
  b.run();
  first();
  b.steps.add(() => seen.push("hai"));
  b.run();
  assert.equal(b.at, 3);
  b.press(-1);
  assert.deepEqual(seen, ["hai"]);
});
test("Mở phòng ngay khi bước cũ còn đang lùi vẫn khớp", () => {
  const b = browser(),
    seen: string[] = [];
  const off = b.steps.add(() => seen.push("cũ"));
  b.run();
  off();
  b.steps.add(() => seen.push("mới"));
  b.steps.add(() => seen.push("trên"));
  b.run();
  assert.equal(b.at, 3);
  assert.deepEqual(seen, []);
});
test("Tải lại trang khi đang ở trong phòng thì về đúng danh sách", () => {
  const b = browser([
    { page: "Chat" },
    { page: "Chat", vkSteps: 1 },
    { page: "Chat", vkSteps: 2 },
  ]);
  const off = b.steps.add(() => {});
  off();
  b.run();
  assert.equal(b.at, 1);
});
