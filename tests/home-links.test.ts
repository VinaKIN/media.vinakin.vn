import test from "node:test";
import assert from "node:assert/strict";
import { GET } from "../app/[...legacy]/route";

test("Trên Next, các lối tắt HTML trong menu Marketing đều dẫn về ứng dụng tương ứng", async () => {
  for (const id of [
    "home",
    "hr",
    "people",
    "workflow",
    "goal",
    "payroll",
    "settings",
    "business",
    "chat",
  ]) {
    const name = id + ".html";
    const res = await GET(new Request("https://office.example.test/" + name), {
      params: Promise.resolve({ legacy: [name] }),
    });
    assert.equal(res.status, 307, name);
    assert.equal(
      res.headers.get("location"),
      id === "business"
        ? "/crm/workspace"
        : id === "chat"
          ? "/crm/chat"
          : "/" + id,
    );
  }
  const other = await GET(
    new Request("https://office.example.test/other.html"),
    { params: Promise.resolve({ legacy: ["other.html"] }) },
  );
  assert.equal(other.status, 404);
  const css = await GET(new Request("https://office.example.test/assets/crm/journey.css"), {
    params: Promise.resolve({ legacy: ["assets", "crm", "journey.css"] }),
  });
  assert.equal(css.status, 200);
  assert.match(css.headers.get("content-type") ?? "", /^text\/css/);
});

test("Q148 · liên kết Goal tĩnh giữ trang, kỳ và bộ lọc khi chuyển sang Next", async () => {
  const query = "?page=tree&period=2026-12&owner=4";
  const result = await GET(new Request("https://office.example.test/goal.html" + query), {
    params: Promise.resolve({ legacy: ["goal.html"] }),
  });
  assert.equal(result.status, 307);
  assert.equal(result.headers.get("location"), "/goal" + query);
  for (const source of ["studio=goals", "tab=goals"]) {
    const old = await GET(new Request("https://office.example.test/workflow.html" + query + "&" + source), {
      params: Promise.resolve({ legacy: ["workflow.html"] }),
    });
    assert.equal(old.headers.get("location"), "/goal" + query);
  }
});

test("Lối tắt Workflow giữ đúng bàn làm việc và hồ sơ công trình", async () => {
  for (const tab of ["desk", "projects"]) {
    const res = await GET(
      new Request("https://office.example.test/workflow.html?tab=" + tab),
      { params: Promise.resolve({ legacy: ["workflow.html"] }) },
    );
    assert.equal(res.headers.get("location"), "/workflow?tab=" + tab);
  }
});
