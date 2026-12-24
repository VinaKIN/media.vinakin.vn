import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { entity, salesKey } from "../../lib/crm/sales-model";
import { seedAll } from "../../lib/crm/sales-seed-web";
import { execute, loadChanges } from "../../lib/crm/sales-store";
import { demoNow } from "../../lib/group/demo";
import type { TrialStore } from "./store";

const shape = z.strictObject({
  limits: entity.shape.limits.unwrap(),
  creditTier: entity.shape.creditTier.unwrap(),
});

// The company's own thresholds stay in a file outside git; the source and the
// public pages only carry sample numbers. Once someone changed them inside the
// trial, the file no longer decides.
export function applyPolicy(store: TrialStore, file: string) {
  if (!existsSync(file)) return "sample" as const;
  const wanted = shape.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!wanted.success) throw Error("Tệp chính sách không đúng mẫu: " + file);
  const base = seedAll(demoNow),
    raw = store.since(0).values[salesKey] ?? null,
    saved = loadChanges(raw);
  if (!saved) throw Error("Tệp dữ liệu thử bị lỗi.");
  const now = saved.rows.settings ?? base.settings,
    same = (key: "limits" | "creditTier") =>
      JSON.stringify(now[key]) === JSON.stringify(base.settings[key]);
  if (!same("limits") || !same("creditTier")) return "kept" as const;
  const next = execute(
    base,
    saved,
    "director",
    { id: "settings", action: "save", data: wanted.data },
    demoNow,
  );
  const done = store.write(salesKey, raw, JSON.stringify(next));
  if (done.status !== 200) throw Error("Chưa nạp được chính sách.");
  return "loaded" as const;
}
