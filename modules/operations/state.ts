import { useSyncExternalStore, useMemo, useState } from "react";
import { salesKey, live } from "../../lib/crm/sales-model";
import {
  loadChanges,
  mergeDirectory,
  writeChanges,
} from "../../lib/crm/sales-store";
import { customerKey, decodeDirectory } from "../../lib/crm/customer-demo";
import { seedAll } from "../../lib/crm/sales-seed-web";
import { localDay } from "../../lib/crm/sales-calc";
import { demoNow } from "../../lib/group/demo";
import { ledger } from "../settings/logic/control";
import { territoryStart, sellers } from "../settings/logic/territories";
import {
  apply,
  bookSchema,
  initial,
  type Role,
  type Op,
  clients,
} from "./logic/control";
import { routeToCRM } from "./logic/bridge";
import { settle, type Decision } from "./logic/finance";
const key = "vk.ops.trial.1",
  settings = "vk.settings.simulation.1";
function subscribe(fn: () => void) {
  const names = [
    "storage",
    "hashchange",
    "pageshow",
    "vk-operations",
    "vk-sales",
    "vk-customers",
    "vk-settings-change",
  ];
  names.forEach((n) => window.addEventListener(n, fn));
  return () => names.forEach((n) => window.removeEventListener(n, fn));
}
export function useHash() {
  return useSyncExternalStore(
    subscribe,
    () => location.hash.slice(1),
    () => "",
  );
}
function read(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return undefined;
  }
}
function useRaw(k: string) {
  return useSyncExternalStore(
    subscribe,
    () => read(k),
    () => null,
  );
}
const day = localDay(demoNow);
export function useOperations(role: Role, person: number, portable: boolean) {
  const raw = useRaw(key),
    sales = useRaw(salesKey),
    directory = useRaw(customerKey),
    config = useRaw(settings);
  const [notice, say] = useState("");
  const model = useMemo(() => {
    try {
      if (
        raw === undefined ||
        sales === undefined ||
        directory === undefined ||
        config === undefined
      )
        return null;
      const book = raw === null ? initial() : bookSchema.parse(JSON.parse(raw));
      const change = loadChanges(sales),
        dir = decodeDirectory(directory);
      if (!change || !dir) return null;
      const base = mergeDirectory(seedAll(demoNow), dir, day);
      const db = live({ ...base, ...change.rows });
      const areas = (
        (config === null ? null : ledger.parse(JSON.parse(config)))
          ?.territories ?? territoryStart()
      ).areas;
      const who = sellers[person];
      const env = {
        role,
        rep: who.name,
        team: who.team,
        day,
        at: demoNow,
        db,
        areas,
      };
      const customers = clients(book, env);
      return { book, env, base, change, customers, portable };
    } catch {
      return null;
    }
  }, [raw, sales, directory, config, role, person, portable]);
  async function commit(command: Op | Decision) {
    if (!model) return false;
    const save = () => {
      if (
        read(key) !== raw ||
        read(salesKey) !== sales ||
        read(customerKey) !== directory ||
        read(settings) !== config
      )
        throw Error("Thẻ khác vừa cập nhật. Mở lại trước khi lưu.");
      if ("action" in command) {
        const after = settle(model.base, model.change, role, command, demoNow);
        writeChanges(localStorage, sales, after);
        window.dispatchEvent(new Event("vk-sales"));
        say("Đã ghi quyết định vào sổ đơn hàng mẫu.");
      } else {
        const next = apply(
          model.book,
          command,
          { ...model.env, at: new Date().toISOString() },
          model.book.revision,
        );
        if (next === model.book) {
          say("Mục này đã được ghi nhận. Dữ liệu giữ nguyên.");
          return false;
        }
        const routed =
          command.op === "receive"
            ? next.tasks[0]
            : command.op === "review"
              ? next.tasks[command.index]
              : undefined;
        const delta = routed
          ? routeToCRM(model.base, model.change, routed, demoNow)
          : model.change;
        const encoded = JSON.stringify(bookSchema.parse(next));
        if (delta !== model.change) {
          writeChanges(localStorage, sales, delta);
          try {
            localStorage.setItem(key, encoded);
          } catch (error) {
            if (sales === null) localStorage.removeItem(salesKey);
            else if (sales !== undefined) localStorage.setItem(salesKey, sales);
            throw error;
          }
          window.dispatchEvent(new Event("vk-sales"));
        } else localStorage.setItem(key, encoded);
        window.dispatchEvent(new Event("vk-operations"));
        say(command.op === "inspect" ? "" : "Đã lưu trên trình duyệt.");
      }
      return true;
    };
    try {
      return navigator.locks
        ? await navigator.locks.request(salesKey, save)
        : save();
    } catch (error) {
      say(
        error instanceof Error && error.name === "Error"
          ? error.message
          : "Không thể lưu. Kiểm tra thông tin hoặc dung lượng trình duyệt.",
      );
      return false;
    }
  }
  return { ctx: model ? { ...model, commit } : null, notice, say };
}
export type Context = NonNullable<ReturnType<typeof useOperations>["ctx"]>;
