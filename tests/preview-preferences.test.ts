import test from "node:test";
import assert from "node:assert/strict";
import { previewPreferenceKey } from "../shared/ui/preview-preferences";
import { freshLayout, readLayout, writeLayout, layoutKey } from "../lib/crm/layout";

test("Bản CRM thường giữ khóa bố cục và bản nháp cũ", () => {
  for (const key of [layoutKey, "vk.crm.nhap.deal:new"]) {
    assert.equal(previewPreferenceKey(key, undefined), key);
    assert.notEqual(previewPreferenceKey(key, { mount: true }), key);
  }
});

test("Hai tài khoản cùng vai trò có bộ cột, thông báo và nháp riêng trên V5", () => {
  const accounts = ["AD", "AP"].map((profile) => ({ mount: true, profile }));
  const [a, b] = accounts.map((p) => previewPreferenceKey(layoutKey, p));
  assert.notEqual(a, b);
  const noted = [{ id: "a", until: "2026-12-28" }];
  const store = new Map([
    [a, writeLayout(null, "director", { ...freshLayout(), noted })],
  ]);
  assert.deepEqual(readLayout(store.get(a), "director").noted, noted);
  assert.deepEqual(readLayout(store.get(b), "director").noted, []);
  const draft = "vk.crm.nhap.deal:new";
  assert.notEqual(
    previewPreferenceKey(draft, accounts[0]),
    previewPreferenceKey(draft, accounts[1]),
  );
});

test("Khi khóa quyền, tài khoản không trở về bộ cột dùng chung", () => {
  const key = previewPreferenceKey(layoutKey, { mount: false, profile: "AD" });
  assert.notEqual(key, layoutKey);
  assert.notEqual(key, previewPreferenceKey(layoutKey, { mount: true, profile: "AD" }));
});
