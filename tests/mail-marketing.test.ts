import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../app/[...legacy]/route";
import { viewUrl } from "../modules/mail/logic/navigation";
import {
  campaignLink,
  inboxLink,
  mailLink,
  originOf,
} from "../modules/mail/links";

test("Email mở hộp thư và quay lại đúng chiến dịch của phiên bản Marketing", () => {
  for (const source of ["marketing", "marketing-v10"] as const) {
    const start = inboxLink(source);
    assert.equal(start, "mail.html?from=" + source);
    const from = originOf(start.slice(start.indexOf("?")));
    assert.equal(campaignLink(true, from), source + ".html#email");
    assert.equal(campaignLink(false, from), "/" + source + ".html#email");
    assert.equal(
      mailLink(true, from, "account"),
      "mail.html?from=" + source + "&category=account",
    );
    assert.equal(
      mailLink(false, from, "account"),
      "/mail/settings?from=" + source + "&category=account",
    );
    assert.equal(mailLink(false, from), "/mail?from=" + source);
    assert.equal(
      viewUrl({ box: "inbox", account: "personal" }, 1, from),
      "?from=" + source + "&account=personal&tab=1",
    );
  }
});
test("Mail độc lập giữ nguyên đường dẫn và không nhận đích chuyển hướng tùy ý", () => {
  assert.equal(mailLink(true, null), "mail.html");
  assert.equal(
    mailLink(false, null, "general"),
    "/mail/settings?category=general",
  );
  for (const input of [
    "",
    "?from=//other.example.com",
    "?from=marketing%2F..",
    "?from=javascript:alert(1)",
    "?from=marketing&from=marketing-v10",
  ]) {
    assert.equal(campaignLink(true, originOf(input)), null);
  }
});

function request(path: string, search = "") {
  return GET(new Request("https://example.com/" + path + search), {
    params: Promise.resolve({ legacy: [path] }),
  });
}

test("Next chỉ chuyển mã Marketing đã biết, bỏ tham số khác", async () => {
  const email = await request(
    "mail.html",
    "?from=marketing-v10&role=admin&to=other",
  );
  assert.equal(email.status, 307);
  assert.equal(email.headers.get("location"), "/mail?from=marketing-v10");
  const invalid = await request("mail.html", "?from=//other.example.com");
  assert.equal(invalid.headers.get("location"), "/mail");
});

test("Hai bản Marketing chỉ mở khi xem thử, không mở rộng sang tệp khác", async () => {
  const mode = process.env.CRM_GROUP_MODE;
  try {
    for (const file of ["marketing.html", "marketing-v10.html"]) {
      process.env.CRM_GROUP_MODE = "authenticated";
      assert.equal((await request(file)).status, 404);
      process.env.CRM_GROUP_MODE = "preview";
      const page = await request(file);
      assert.equal(page.status, 200);
      assert.equal(page.headers.get("cache-control"), "no-store");
      assert.match(await page.text(), /Mở hộp thư nội bộ/);
    }
    assert.equal((await request("marketing-other.html")).status, 404);
  } finally {
    if (mode === undefined) delete process.env.CRM_GROUP_MODE;
    else process.env.CRM_GROUP_MODE = mode;
  }
});
