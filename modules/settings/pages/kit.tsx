import { type ReactNode } from "react";
import { Dialog, Field, read } from "../../../components/crm/SalesUI";
import { useSales } from "../../../components/crm/useSales";
import { type Row } from "../../../lib/crm/sales-model";
import { type Command } from "../../../lib/crm/sales-store";
import { titles } from "../../../lib/group/model";
import { vi } from "../../../lib/crm/sales-calc";
import type { PageSlug } from "../../../config/group.config";

export type SettingKey =
  | "odds"
  | "deadlines"
  | "goals"
  | "repGoals"
  | "limits"
  | "creditTier"
  | "service"
  | "intake"
  | "tiers"
  | "lists"
  | "company"
  | "docs"
  | "holds"
  | "scoring"
  | "dupes"
  | "idle"
  | "forms"
  | "extras"
  | "prints";
export type Place = [string, PageSlug, Record<string, string>?];
export const settingNames: Record<SettingKey, string> = {
  odds: "Tỷ lệ từng bước",
  deadlines: "Số ngày từng bước",
  goals: "Mục tiêu công ty",
  repGoals: "Mục tiêu nhân viên",
  limits: "Ngưỡng chiết khấu",
  creditTier: "Ngưỡng công nợ",
  service: "Hạn chăm sóc",
  intake: "Nhận và chia khách",
  tiers: "Hạng đại lý",
  lists: "Danh mục",
  company: "Công ty",
  docs: "Báo giá và đơn",
  holds: "Giữ hàng",
  scoring: "Chấm điểm",
  dupes: "Chống trùng",
  idle: "Khách lâu không chăm sóc",
  forms: "Trường hiển thị",
  extras: "Trường tự thêm",
  prints: "Mẫu in",
};

const when = (at: string) =>
  new Date(at).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "short",
  });
// Where the setting is read, who touched it last, and the way back.
export function SettingHead({
  used,
  keys = [],
  can = false,
  reset = true,
}: {
  used: Place[];
  keys?: SettingKey[];
  can?: boolean;
  reset?: boolean;
}) {
  const m = useSales(),
    stamps = m.db.settings?.stamps ?? {},
    base = m.base.settings;
  const [last] = keys
    .flatMap((k) => (stamps[k] ? [stamps[k]] : []))
    .sort((a, b) => b.at.localeCompare(a.at));
  const moved = keys.filter(
    (k) =>
      JSON.stringify(m.db.settings?.[k] ?? null) !==
      JSON.stringify(base?.[k] ?? null),
  );
  return (
    <div className="st-head">
      <p>
        Đang được dùng ở:{" "}
        {used.map(([name, slug, params], i) => (
          <span key={name}>
            {i ? ", " : ""}
            <a href={m.href(slug, params)}>{name}</a>
          </span>
        ))}
        .
      </p>
      {keys.length > 0 && (
        <p className="st-stamp">
          {last
            ? "Sửa gần nhất: " + titles[last.by] + ", " + when(last.at)
            : "Đang dùng mặc định, chưa ai sửa."}
          {can && reset && moved.length > 0 && (
            <button
              type="button"
              onClick={() =>
                m.run(
                  {
                    id: "settings",
                    action: "save",
                    data: Object.fromEntries(
                      moved.map((k) => [k, base?.[k]]),
                    ) as Partial<Row>,
                  },
                  "Đã về mặc định.",
                )
              }
            >
              Về mặc định
            </button>
          )}
        </p>
      )}
    </div>
  );
}
// Rules on money or approval may be set to start later.
export function StartDay() {
  const m = useSales();
  return (
    <Field
      name="startsOn"
      label="Có hiệu lực từ ngày"
      type="date"
      value={m.today}
      hint="Chứng từ đã gửi hoặc đã xác nhận giữ luật cũ."
      required
    />
  );
}
export function useSaveRule(close: () => void) {
  const m = useSales();
  return (data: Partial<Row>, f: FormData, name: string) => {
    const day = read(f, "startsOn");
    if (day && day < m.today) {
      m.warn("Ngày hiệu lực không được trước hôm nay.");
      return;
    }
    const later = day > m.today;
    if (
      m.run(
        {
          id: "settings",
          action: "save",
          data,
          ...(later ? { date: day } : {}),
        },
        later
          ? "Đã đặt lịch " + name + " từ " + vi(day) + "."
          : "Đã lưu " + name + ".",
      )
    )
      close();
  };
}
// Rules waiting for their day; the director may still call one off.
export function Upcoming({ keys, can }: { keys: string[]; can: boolean }) {
  const m = useSales(),
    later = m.db.settings?.later ?? [];
  const mine = later.filter((x) =>
    Object.keys(x.data).some((k) => keys.includes(k)),
  );
  if (!mine.length) return null;
  return (
    <div className="st-list">
      {mine.map((x) => (
        <div key={x.from + Object.keys(x.data).join()}>
          <b>Từ {vi(x.from)}</b>
          <small>
            {titles[x.by]} đặt ·{" "}
            {Object.entries(x.data)
              .map(([k, v]) => settingNames[k as SettingKey] + ": " + brief(v))
              .join(" · ")}
          </small>
          {can && (
            <span>
              <button
                type="button"
                onClick={() =>
                  m.run(
                    {
                      id: "settings",
                      action: "save",
                      data: { later: later.filter((y) => y !== x) },
                    } satisfies Command,
                    "Đã hủy luật chưa tới ngày.",
                  )
                }
              >
                Hủy
              </button>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
const words: Record<string, string> = {
  manager: "QLKD",
  director: "Giám đốc",
  over: "vượt hạn mức",
  late: "quá hạn",
  quoteDays: "hiệu lực",
  quoteWarn: "nhắc trước",
  draftDays: "nháp bị quên",
  quoteNote: "ghi chú báo giá",
  orderNote: "ghi chú đơn",
  days: "số ngày",
  ranks: "thêm theo hạng",
  respond: "phản hồi",
  resolve: "xử lý",
  hot: "Nóng từ",
  warm: "Ấm từ",
  block: "chặn khi trùng",
};
export function brief(v: unknown): string {
  if (v === null || v === undefined || v === "") return "để trống";
  if (typeof v === "boolean") return v ? "có" : "không";
  if (Array.isArray(v))
    return v.every((x) => typeof x !== "object")
      ? v.join(", ")
      : v.length + " mục";
  if (typeof v === "object")
    return Object.entries(v)
      .filter(([k]) => words[k])
      .map(([k, x]) => words[k] + " " + brief(x))
      .join(", ");
  return typeof v === "number" ? v.toLocaleString("vi-VN") : String(v);
}
// Every past value of one setting, newest first.
export function RuleHistory({ keys }: { keys: SettingKey[] }) {
  const m = useSales();
  const steps = (m.delta?.log ?? [])
    .filter((e) => e.id === "settings" && e.action === "save")
    .flatMap((e) => {
      const a = (JSON.parse(e.before) ?? {}) as Record<string, unknown>,
        b = JSON.parse(e.after) as Record<string, unknown>;
      const lines = keys
        .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
        .map((k) => settingNames[k] + ": " + brief(a[k]) + " → " + brief(b[k]));
      return lines.length ? [{ e, lines }] : [];
    })
    .reverse();
  return (
    <details className="sx-lookup">
      <summary>Lịch sử thay đổi · {steps.length}</summary>
      {!steps.length && <p>Chưa có thay đổi nào.</p>}
      {steps.slice(0, 30).map(({ e, lines }, i) => (
        <div key={i} className="sx-event">
          <b>
            {e.role === "finance" ? "Kế toán" : e.role === "warehouse" ? "Kho" : titles[e.role]} · {when(e.at)}
          </b>
          {lines.map((x) => (
            <small key={x}>{x}</small>
          ))}
        </div>
      ))}
    </details>
  );
}
export function FactsList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="st-facts">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v || "Chưa khai báo"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function EditButton({
  can,
  label = "Sửa",
  onClick,
}: {
  can: boolean;
  label?: string;
  onClick: () => void;
}) {
  return can ? (
    <button type="button" className="customer-button primary" onClick={onClick}>
      {label}
    </button>
  ) : (
    <p>Chỉ Giám đốc đổi được mục này.</p>
  );
}
export { Dialog, Field, read };
