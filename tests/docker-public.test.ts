import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

// Bài này cũng chạy khi dựng Docker: thiếu thư mục public thì dừng ngay tại đó.
test("Tệp trong public mà giao diện cần đều có mặt khi đóng gói", () => {
  const fonts = [...readFileSync("app/goals/goals.css", "utf8").matchAll(/url\((\/goals\/[^)]+)\)/g)];
  assert.equal(fonts.length, 3);
  for (const [, path] of fonts) assert.ok(existsSync("public" + path), path);
  assert.equal(readdirSync("public/chat").filter((name) => name.endsWith(".gif")).length, 4);
});

test(
  "Docker nhận và chép thư mục public vào bản chạy",
  { skip: !existsSync("Dockerfile") && "Trong Docker không có tệp cấu hình đóng gói" },
  () => {
    const run = readFileSync("Dockerfile", "utf8").split(/^FROM /m).at(-1)!;
    assert.match(run, /^COPY .*public \.\/public\r?$/m);
    assert.match(readFileSync(".dockerignore", "utf8"), /^!public\/\*\*\r?$/m);
  },
);
