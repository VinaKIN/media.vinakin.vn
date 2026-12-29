import assert from "node:assert/strict";
import test from "node:test";
import {
  chosen,
  previewChoice,
  remember,
  rememberDeputy,
} from "../modules/settings/logic/preview-identity";
import { marketingEntry } from "../shared/shell/marketing-entry";

function session() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

test("Vai trò Phó Giám đốc chỉ dùng trong Vận hành, không kế thừa tài khoản cũ", () => {
  const store = session();
  remember(store, "admin");
  remember(store, "director");
  rememberDeputy(store);
  assert.deepEqual(previewChoice(store), { actor: "deputy" });
  assert.throws(() => chosen(store), /Vận hành/);
  remember(store, "sale");
  assert.equal(chosen(store)?.actor, "sale");
});

test("Đổi phiên sang Đại lý không khôi phục quyền Vận hành", () => {
  const store = session();
  rememberDeputy(store);
  store.setItem("vk.group.position", "dealer");
  assert.throws(() => previewChoice(store));
  assert.throws(() => rememberDeputy(store));
  assert.throws(() => chosen(store));
});

test("Marketing V10 là lối vào mặc định của bản xem thử, không mở ở chế độ đăng nhập thật", () => {
  assert.equal(marketingEntry(true), "marketing-v10.html");
  assert.equal(marketingEntry(false), "/marketing-v10.html");
  assert.equal(marketingEntry(false, false), "/index.html");
});
