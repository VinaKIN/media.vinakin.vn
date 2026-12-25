import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { customerKey, decodeDirectory } from "../../lib/crm/customer-demo";
import { layoutKey } from "../../lib/crm/layout";
import { loadChanges } from "../../lib/crm/sales-store";
import { salesKey } from "../../lib/crm/sales-model";
import { readPrefs } from "../../lib/group/chat-prefs";
import { readRooms, roomsKey } from "../../lib/group/chat-rooms";

// Starts again from the sample records. The old file is kept under a new name.
export function setAside(file: string, now = new Date()) {
  if (!existsSync(file)) return undefined;
  const old = file.replace(
    /\.json$/,
    "-cu-" + now.toISOString().replace(/\D/g, "").slice(0, 17) + ".json",
  );
  renameSync(file, old);
  return old;
}

// Trial data only. Role and theme are left out: they belong to each device.
const json = (raw: string) => {
  try {
    JSON.parse(raw);
    return true;
  } catch {
    return false;
  }
};
const known: Record<string, (raw: string) => boolean> = {
  [salesKey]: (raw) => !!loadChanges(raw),
  [customerKey]: (raw) => !!decodeDirectory(raw),
  [layoutKey]: json,
  "vk.crm.filters.v1": json,
  "vk.group.demo.v1": json,
  "vk.chat.agenda.v1": json,
  [roomsKey]: (raw) => !!readRooms(raw),
};
const prefs = /^vk\.chat\.prefs\.v1\.[\w-]{1,64}$/;
const hub = /^vk\.chat\.hub\.v1\.[\w.:-]{1,120}$/;
export const maxBytes = 4_000_000;
const maxKeys = 200;

export type Values = Record<string, string | null>;
export type Result =
  | { status: 200; rev: number }
  | { status: 409; value: string | null }
  | { status: 400 };

// One shared copy of the browser data. A write names the value it started
// from, so two devices can never overwrite each other without noticing.
export class TrialStore {
  private values = new Map<string, { value: string | null; rev: number }>();
  // Starts from the clock, so a restart is always newer than what devices hold.
  private rev = Date.now();
  id: string = randomUUID();
  // Told after a value was saved.
  saved?: (key: string, before: string | null, after: string | null) => void;
  constructor(private file?: string) {
    if (!file) return;
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
      throw e;
    }
    // A damaged file stops the start, so it is never silently replaced.
    try {
      const saved = JSON.parse(text) as { id: string; values: Values };
      if (typeof saved.id !== "string") throw Error();
      this.id = saved.id;
      for (const [key, value] of Object.entries(saved.values)) {
        if (!this.allowed(key, value)) throw Error();
        this.values.set(key, { value, rev: ++this.rev });
      }
    } catch {
      throw Error(
        "Tệp dữ liệu thử bị lỗi: " +
          file +
          (existsSync(file + ".bak")
            ? ". Có bản của lần mở trước: " + file + ".bak"
            : ""),
      );
    }
    // Readable, so it is a good copy to go back to.
    copyFileSync(file, file + ".bak");
  }
  private allowed(key: string, value: unknown): value is string | null {
    const check = Object.hasOwn(known, key)
      ? known[key]
      : hub.test(key)
        ? json
        : prefs.test(key)
          ? (raw: string) => !!readPrefs(raw)
          : undefined;
    return (
      !!check && (value === null || (typeof value === "string" && check(value)))
    );
  }
  value(key: string) {
    return this.values.get(key)?.value ?? null;
  }
  since(rev: number) {
    const values: Values = {};
    for (const [key, v] of this.values) if (v.rev > rev) values[key] = v.value;
    return { id: this.id, rev: this.rev, values };
  }
  write(key: unknown, base: unknown, value: unknown): Result {
    if (typeof key !== "string" || !this.allowed(key, value))
      return { status: 400 };
    const now = this.values.get(key);
    if (!now && this.values.size >= maxKeys) return { status: 400 };
    const current = now?.value ?? null;
    if (current !== base) return { status: 409, value: current };
    const next = new Map(this.values).set(key, { value, rev: this.rev + 1 });
    if (this.file) {
      // Saved to disk first: an accepted write survives a restart.
      const part = this.file + ".part";
      writeFileSync(
        part,
        JSON.stringify({
          id: this.id,
          values: Object.fromEntries([...next].map(([k, v]) => [k, v.value])),
        }),
      );
      renameSync(part, this.file);
    }
    this.values = next;
    this.rev++;
    this.saved?.(key, current, value);
    return { status: 200, rev: this.rev };
  }
}
