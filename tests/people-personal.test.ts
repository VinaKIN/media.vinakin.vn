import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyChange,
  presentation,
  scoped,
  type Change,
} from "../modules/teamspace/logic/directory";
const day = "2026-12-30",
  now = day + "T02:00:00Z",
  id = "NS015";
const run = (b: ReturnType<typeof presentation>, c: Change, role = id) =>
  applyChange(b, role, id, c, now, b.rev);
const portrait = {
  key: "f1000000-0000-4000-9000-000000000001",
  digest: "0".repeat(64),
  size: 3100,
  ext: "jpg" as const,
};
test("Ảnh cá nhân tách ảnh nhân sự và không thay được ảnh người khác", () => {
  const b = presentation(day);
  const photo = {
    kind: "photos",
    items: [{ id, slot: "avatar", file: portrait }],
  } as const;
  const c = run(b, { ...photo, items: [...photo.items] });
  assert.equal(
    c.directory!.profiles[id].personal?.images[0].file.key,
    portrait.key,
  );
  assert.throws(() => run(b, { ...photo, items: [...photo.items] }, "NS016"));
  assert.throws(() =>
    run(c, {
      kind: "photos",
      items: [{ id, slot: "official", file: portrait }],
    }),
  );
  assert.throws(() =>
    run(c, {
      kind: "photos",
      items: [{ id: "NS016", slot: "avatar", file: portrait }],
    }),
  );
  assert.throws(() =>
    run(c, {
      kind: "photos",
      items: [{ id, slot: "cover", file: { ...portrait, ext: "pdf" } }],
    }),
  );
  assert.throws(() =>
    run(c, { kind: "photos", items: [{ id, slot: "avatar", file: portrait }] }),
  );
  assert.throws(() =>
    run(
      c,
      { kind: "photos", items: [{ id, slot: "avatar", file: portrait }] },
      "hr",
    ),
  );
  assert.equal(scoped(c, "NS016", day).length, 1);
});
test("Chính chủ đề nghị, nhân sự xác minh, chặn tự duyệt và duyệt lại", () => {
  const b = presentation(day);
  const c = run(b, { kind: "suggestContact", values: { phone: "0900000123" } });
  assert.ok(!c.directory!.profiles[id].details?.phone);
  const review = {
    kind: "reviewContact",
    index: 0,
    approve: true,
    reason: "Đã đối chiếu",
  } as const;
  assert.throws(() => run(c, review));
  const d = run(c, review, "hr");
  assert.equal(d.directory!.profiles[id].details?.phone, "0900000123");
  assert.throws(() => run(d, review, "hr"));
  const invalid = { phone: "0900000124", workEmail: "x@example.test" };
  assert.throws(() => run(d, { kind: "suggestContact", values: invalid }));
  assert.throws(() =>
    applyChange(
      d,
      id,
      id,
      { kind: "suggestContact", values: { phone: "0900000100" } },
      now,
      c.rev,
    ),
  );
});
test("Danh bạ chỉ chia sẻ thông tin công việc khi đồng ý, không công khai dữ liệu hồ sơ", async () => {
  const { publicCards, cardText } =
    await import("../modules/teamspace/logic/personal");
  const b = presentation(day);
  assert.equal(publicCards(scoped(b, "hr", day)).length, 0);
  const c = run(b, {
    kind: "about",
    value: {
      bio: "Lắp đặt",
      skills: "CAD",
      languages: "Việt",
      interests: "Thể thao",
      listed: true,
      birthday: false,
      anniversary: false,
    },
  });
  const f = c.directory!.profiles[id];
  f.details = {
    phone: "0900000123",
    address: "Địa chỉ riêng",
    workEmail: "kt@example.test",
    emailStatus: "Đã cấp",
  };
  const cards = publicCards(scoped(c, "hr", day));
  assert.equal(cards.length, 1);
  assert.doesNotMatch(JSON.stringify(cards), /0900000123|Địa chỉ riêng|1994/);
  assert.doesNotMatch(cardText(cards[0], false, false), /NS015|@|0900000123/);
  assert.match(cardText(cards[0], true, true), /kt@example.test/);
});
