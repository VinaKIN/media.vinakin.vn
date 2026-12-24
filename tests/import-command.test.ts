// Lệnh nhập khách và đối chiếu: mặc định chỉ chạy thử, không in dữ liệu cá nhân, không ghi khi chưa cấu hình.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { planImport } from "../lib/web/import";
import { explainFailure, operatorConfig } from "../lib/web/operator";
import { customerFile, customerLines } from "./fixtures/privacy-suite";

const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("CRM_")));
function run(script: string, args: string[], more: Record<string, string> = {}) {
  return new Promise<{ code: number | null; out: string; err: string }>((resolve) => {
    const child = spawn(process.execPath, ["--import", "tsx", "scripts/" + script, ...args], {
      env: { ...clean, ...more } as NodeJS.ProcessEnv,
    });
    let out = "",
      err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => resolve({ code, out, err }));
  });
}

test("lệnh nhập khách: chạy thử khi chưa cấu hình, bước ghi đang tắt", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "vk-nhap-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const good = join(dir, "gia.csv"),
    latin = join(dir, "sai-ma.csv");
  writeFileSync(good, customerFile(customerLines()));
  writeFileSync(latin, Buffer.from([0xff, 0xfe, 0x41]));
  const operator = {
    CRM_OPERATOR_TOKEN: "x",
    CRM_OPERATOR_CERT_HASH: "x".repeat(43),
    CRM_ISSUER: "https://idp.example.test",
    CRM_AUDIENCE: "crm",
    CRM_JWKS: "https://idp.example.test/jwks",
    CRM_DATABASE_URL: "postgres://127.0.0.1:1/x",
  };
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = [part({ alg: "RS256", kid: "t" }), part({ sub: "a" }), "AAAA"].join(".");
  const [dry, short, write, closed, bad, usage, none, drive, offline] = await Promise.all([
    run("import-customers.ts", [good, "--expect", "3183"]),
    run("import-customers.ts", [good, "--expect", "3182"]),
    run("import-customers.ts", [good, "--confirm", "0123456789ab"]),
    run("import-customers.ts", [good, "--confirm", "0123456789ab"], operator),
    run("import-customers.ts", [latin]),
    run("import-customers.ts", [good, "--ghi"]),
    run("import-customers.ts", [join(dir, "Nguyen-Van-Gia-0900000001.csv")]),
    run("reconcile-dossiers.ts", ["gertio", good]),
    // Không tới được nơi cấp khóa xác thực: file vẫn đúng, không được đổ cho file.
    run("import-customers.ts", [good], { ...operator, CRM_OPERATOR_TOKEN: unsigned, CRM_JWKS: "https://127.0.0.1:1/jwks" }),
  ]);
  const report = JSON.parse(dry.out);
  assert.deepEqual([dry.code, report.read, report.create, report.confirm], [0, 3183, 3183, null]);
  for (const word of ["Khách giả định", "0900 0", "@example.test"]) assert.ok(!(dry.out + dry.err).includes(word), word);
  assert.deepEqual([short.code, short.err.trim()], [1, "row_count: đọc 3183, chờ 3182"]);
  for (const r of [write, closed]) {
    assert.equal(r.code, 1);
    assert.match(r.err, /Bước ghi đang tắt.*Chưa ghi gì/);
  }
  assert.deepEqual([bad.code, bad.err.trim()], [1, "File không phải CSV UTF-8. Chưa ghi gì."]);
  assert.equal(offline.code, 1);
  assert.ok(offline.err.trim() && !/CSV|127\.0\.0\.1/.test(offline.err), offline.err);
  assert.equal(usage.code, 2);
  assert.deepEqual([none.code, none.err.trim()], [1, "Không đọc được file."]);
  assert.deepEqual([drive.code, drive.err.trim()], [1, "Chưa cấu hình phiên nên không đọc được CRM."]);
});

test("cấu hình phiên thiếu một biến thì coi như chưa cấu hình; câu báo lỗi không lặp dữ liệu", () => {
  assert.equal(operatorConfig({ CRM_OPERATOR_TOKEN: "x" }), null);
  const db = Object.assign(Error('duplicate key "Khách Bí Mật"'), { code: "23505", detail: "(0900000001)" });
  assert.equal(explainFailure(db), "Cơ sở dữ liệu từ chối. Cả lần chạy đã hủy, chưa ghi dòng nào.");
  // Đứt kết nối lúc xác nhận giao dịch: không được nói là chưa ghi.
  for (const error of [Object.assign(Error("x"), { code: "ECONNRESET" }), Object.assign(Error("x"), { code: "57P01" }), Error("Connection terminated")])
    assert.match(explainFailure(error), /Chưa xác nhận được kết quả/);
});

test("mã xác nhận đổi khi đổi tenant, người phụ trách hoặc danh sách khách đã có", () => {
  const file = customerFile(["1,A,,,,,Người A,,,", "2,B,,,,,,contact,2026-03-01T08:00:00+07:00,Phiếu", "3,C,,,,,,contact,2999-01-01,Phiếu"]);
  const known = (tenant: string, actor = "a") => ({
    tenant,
    phones: new Set<string>(),
    holders: new Map([["Người A", { actor, team: "g" }]]),
  });
  const base = planImport(file, new Set(), undefined, known("t1"));
  assert.equal(base.create[1].consent?.at, "2026-03-01T01:00:00.000Z");
  // Thời điểm đồng ý ở tương lai là dữ liệu sai, không được nhận.
  assert.deepEqual([base.create[2].consent, base.consentIncompleteRows], [undefined, [4]]);
  const confirms = [
    base,
    planImport(file, new Set(), undefined, known("t2")),
    planImport(file, new Set(), undefined, known("t1", "b")),
    planImport(file, new Set(["1"]), undefined, known("t1")),
  ].map((p) => p.confirm);
  assert.equal(new Set(confirms).size, 4);
});
