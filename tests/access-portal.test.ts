import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WorkspaceLogin } from "../modules/identity/WorkspaceLogin";
import { LoginPreview } from "../modules/identity/LoginPreview";
import {
  codeDigits,
  checkSample,
  maskAddress,
  phoneLink,
} from "../modules/identity/logic/access";

const base = {
  domain: "example.test",
  origin: "https://office.example.test",
  back: "/crm/customers?tab=company",
  inside: false,
  error: "",
};

test("Q06 · chỉ dùng Google trên web, không hiển thị cổng thử, mật khẩu hay mã mẫu", () => {
  const page = renderToStaticMarkup(createElement(WorkspaceLogin, base));
  assert.match(page, /action="\/api\/auth\/start"/);
  assert.match(page, /method="post"/i);
  assert.match(page, /name="ve" value="\/crm\/customers\?tab=company"/);
  assert.match(page, /Đăng nhập bằng Google/);
  assert.match(page, /Mở trên điện thoại/);
  assert.doesNotMatch(
    page,
    /type="password"|one-time-code|Dữ liệu giả định|Xem thư mẫu/,
  );
  const blocked = renderToStaticMarkup(
    createElement(WorkspaceLogin, {
      ...base,
      inside: true,
      error: "Không có quyền.",
    }),
  );
  assert.match(blocked, /role="alert"/);
  assert.match(blocked, /Chép liên kết/);
  assert.doesNotMatch(blocked, /action="\/api\/auth\/start"/);
  const off = renderToStaticMarkup(
    createElement(WorkspaceLogin, {
      ...base,
      domain: undefined,
      origin: undefined,
    }),
  );
  assert.doesNotMatch(off, /<form|Mở trên điện thoại/);
  assert.match(off, /Chưa cấu hình/);
});

test("QR điện thoại chỉ chứa trang vào công khai, không có dữ liệu người dùng hay đường trở về", () => {
  assert.equal(phoneLink(base.origin), "https://office.example.test/dang-nhap");
  for (const src of [
    "http://localhost",
    "https://user@site.test",
    "https://site.test/?token=x",
    "https://site.test#fragment",
    "https://site.test:443/path",
    "javascript:alert(1)",
    "",
    undefined,
  ])
    assert.equal(phoneLink(src), undefined);
});

test("Bản duyệt không gửi biểu mẫu hoặc mở đường xác thực nội bộ", () => {
  const html = renderToStaticMarkup(createElement(LoginPreview));
  assert.match(html, /Tiếp tục/);
  assert.match(html, /Đăng nhập bằng mã QR/);
  assert.match(html, /Dữ liệu giả định/);
  assert.doesNotMatch(html, /api\/auth|action=|type="password"|one-time-code/);
});

test("Chỉ nhận sáu chữ số, che địa chỉ và phân biệt sai mã với hết hạn trong bản mẫu", () => {
  assert.equal(maskAddress("minhan@example.test"), "mi••••@example.test");
  assert.equal(maskAddress("a@example.test"), "a••@example.test");
  assert.equal(codeDigits(" 01 2-3a45 "), "012345");
  const sample = { digits: "012345", expires: 9000 };
  assert.equal(checkSample(sample, "012345", 8999), "ok");
  assert.equal(checkSample(sample, "012345", 9000), "expired");
  assert.equal(checkSample(sample, "012345", 9001), "expired");
  assert.equal(checkSample(sample, "12345", 8800), "incomplete");
  assert.equal(checkSample(sample, "111111", 8800), "wrong");
});
