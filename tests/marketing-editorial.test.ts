import test from "node:test";
import assert from "node:assert/strict";
import { initial } from "../scripts/marketing-v10/operations";
import { applyTask } from "../scripts/marketing-v10/suite";
import { task } from "../scripts/marketing-v10/spec";
import {
  previewContent,
  dayVN,
  traffic,
  previewSeoFile,
} from "../scripts/marketing-v10/editorial";

test("SEO nhận báo cáo theo ngày, đối chiếu tệp và dữ liệu cũ trước khi lưu", () => {
  const m = initial().marketing;
  const rows = previewContent(m, "Marketing", true, (k) =>
    k === "vk_cc_seo"
      ? JSON.stringify({
          snaps: {
            site: [
              {
                date: "2026-12-22",
                type: "daily",
                rows: [{ d: "2026-12-21", c: 1, i: 20 }],
              },
            ],
          },
        })
      : null,
  );
  const entry = rows[0].item;
  assert.ok(entry?.type === "seo");
  assert.equal(entry.date, "2026-12-21");
  m.seoRows = [entry];
  const file = previewSeoFile(
    m,
    [
      ["Date", "Clicks", "Impressions"],
      ["2026-12-21", "1", "20"],
      ["2026-12-22", "2", "30"],
      ["", "2", "0"],
    ],
    "site",
    "2026-12-22",
  );
  assert.deepEqual(
    file.map((r) => !!r.issue),
    [true, false, true],
  );
});

const now = Date.UTC(2026, 11, 30, 18);
const row = {
  id: "abc",
  title: "Hệ cửa mở",
  noi_dung: "Bài mới",
  channels: ["fb:test"],
  status: "published",
  secret: "private",
};
test("Chỉ đọc khi đã đăng nhập đúng vai trò, loại dữ liệu trùng và nhập nháp một lần", () => {
  const db = initial(now),
    m = db.marketing;
  const data: Record<string, string> = {
    vk_cc_posts_v2: JSON.stringify([
      row,
      { ...row, id: "b", title: " HỆ cửa  mở " },
      { ...row, id: "c", title: m.posts[0].title },
      {},
    ]),
    vk_cc_seo: JSON.stringify({
      snaps: {
        site: [
          {
            date: "2026-12-20",
            rows: [{ q: "nhôm", u: "/cua", c: 3, i: 12, p: 2 }],
          },
        ],
      },
    }),
  };
  const read = (key: string) => data[key] ?? null;
  assert.throws(
    () =>
      previewContent(m, "Huy", true, () => {
        throw Error("LEAK");
      }),
    /FORBIDDEN/,
  );
  assert.throws(() => previewContent(m, "Marketing", false, read), /LOGIN/);
  const rows = previewContent(m, "Marketing", true, read);
  assert.equal(rows.length, 5);
  assert.deepEqual(
    rows.map((r) => !!r.issue),
    [false, true, true, true, false],
  );
  assert.ok(!JSON.stringify(rows).includes("private"));
  const items = rows.filter((r) => !r.issue).map((r) => r.item);
  const cmd = task.parse({
    kind: "import-content",
    campaign: m.campaigns[0].id,
    items,
  });
  assert.throws(() => applyTask(db, "Huy", cmd, now), /FORBIDDEN/);
  const before = structuredClone(m);
  assert.throws(
    () =>
      applyTask(
        db,
        "Marketing",
        task.parse({ ...cmd, items: [...items, items[0]] }),
        now,
      ),
    /DUPLICATE/,
  );
  assert.deepEqual(m, before);
  applyTask(db, "Marketing", cmd, now);
  assert.equal(m.posts[0].status, "Bản nháp");
  assert.equal(m.posts[0].due, 0);
  assert.equal(m.posts[0].channel, "Facebook");
  assert.equal(m.seoRows?.length, 1);
  assert.throws(() => applyTask(db, "Giám đốc", cmd, now), /DUPLICATE/);
  assert.equal(m.posts.length, before.posts.length + 1);
  assert.ok(previewContent(m, "Marketing", true, read).every((r) => r.issue));
});
test("Lịch theo ngày Việt Nam, giữ duyệt và chặn trùng phút trong 30 ngày", () => {
  const db = initial(now),
    m = db.marketing,
    campaign = m.campaigns[0].id;
  assert.equal(dayVN(now), "2026-12-31");
  const t = traffic(m.posts);
  for (const title of ["Một", "Hai"]) {
    applyTask(
      db,
      "Marketing",
      task.parse({
        kind: "post",
        title,
        campaign,
        channel: "Facebook",
        body: title,
        format: "Bài viết",
        topic: "Mẫu cửa",
      }),
      now,
    );
    const id = m.posts[0].id;
    const send = (action: string, minutes = 0) =>
      task.parse({ kind: "publish", id, action, minutes, reason: "" });
    assert.throws(() =>
      applyTask(db, "Marketing", send("Lên lịch", 14400), now),
    );
    applyTask(db, "Marketing", send("Trình duyệt"), now);
    applyTask(db, "Giám đốc", send("Duyệt"), now);
    if (title === "Một")
      applyTask(db, "Marketing", send("Lên lịch", 14400), now);
    else
      assert.throws(
        () => applyTask(db, "Marketing", send("Lên lịch", 14400), now),
        /TIME_CLASH/,
      );
  }
  assert.deepEqual(traffic(m.posts), t);
  assert.ok(t.clicks > 0);
});
test("Từ chối tệp ảnh ngoài, SVG và mã ảnh lạ", () => {
  const db = initial(now),
    campaign = db.marketing.campaigns[0].id;
  for (const url of [
    "https://example.test/a.jpg",
    "data:image/svg+xml;base64,AAAA",
    "data:image/png;base64,AAAA",
  ])
    assert.throws(() =>
      task.parse({
        kind: "import-content",
        campaign,
        items: [{ type: "image", name: "Ảnh", url }],
      }),
    );
  assert.throws(
    () =>
      applyTask(
        db,
        "Marketing",
        task.parse({
          kind: "post",
          title: "Ảnh",
          body: "Mẫu",
          format: "Hình ảnh",
          campaign,
          channel: "Website",
          mediaId: "fake",
        }),
        now,
      ),
    /INVALID/,
  );
});
