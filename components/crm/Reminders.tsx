import { useMemo, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useSales } from "./useSales";
import { useLayout } from "./useLayout";
import { usePinAlerts } from "./workspace/usePins";
import { recordPages, shown } from "./workspace/Watching";
import {
  note,
  reminderGroups,
  reminders,
  sortReminders,
} from "../../lib/crm/reminders";
import { plus, vi } from "../../lib/crm/sales-calc";

const still = () => () => {};
const delays: [string, number][] = [
  ["Ngày mai", 1],
  ["Sau 3 ngày", 3],
  ["Sau 1 tuần", 7],
];
const hide = () => document.getElementById("vk-notifications")?.hidePopover();

// The bell's panel. The number on the bell counts what is not yet seen.
export function Reminders() {
  const m = useSales(),
    { db, role, today } = m,
    { layout, change } = useLayout(),
    { alerts, seen } = usePinAlerts();
  const all = useMemo(() => reminders(db, role, today), [db, role, today]),
    { listed, fresh } = sortReminders(all, layout.noted, today),
    count = fresh.length + alerts.length;
  const bell = useSyncExternalStore(
    still,
    () =>
      document.querySelector<HTMLElement>('[popovertarget="vk-notifications"]'),
    () => null,
  );
  const mark = (ids: string[], until?: string) =>
    change((now) => ({ noted: note(now.noted, ids, all, until) }));
  return (
    <>
      {bell &&
        count > 0 &&
        createPortal(
          <em aria-label={count + " nhắc nhở chưa xem"}>
            {count > 99 ? "99+" : count}
          </em>,
          bell,
        )}
      <div popover="auto" id="vk-notifications" className="panel sx">
        <h2>Nhắc nhở · {count} chưa xem</h2>
        {alerts.map((x) => (
          <div key={x.pin.id} className="sx-remind">
            <b>{x.label}</b>
            <small>
              {x.pin.alert === "above" ? "Cao hơn" : "Thấp hơn"} mức{" "}
              {shown(x, x.pin.level ?? 0)} · lúc báo{" "}
              {shown(x, x.pin.told!.value)} · {vi(x.pin.told!.at)}
            </small>
            <button type="button" onClick={() => seen(x.pin.id)}>
              Đã xem
            </button>
          </div>
        ))}
        {!listed.length && !alerts.length && <p>Không còn nhắc nhở nào.</p>}
        {reminderGroups.map((group) => {
          const items = listed.filter((x) => x.group === group),
            left = items.filter((x) => fresh.includes(x));
          if (!items.length) return null;
          return (
            <details key={group}>
              <summary>
                <span>
                  {group} · {items.length}
                </span>
                {left.length > 0 && <b>{left.length} chưa xem</b>}
              </summary>
              {left.length > 1 && (
                <button
                  type="button"
                  onClick={() => mark(left.map((x) => x.id))}
                >
                  Đánh dấu đã xem cả nhóm
                </button>
              )}
              {items.map((x) => (
                <div key={x.id} className="sx-remind">
                  <a
                    href={m.href(recordPages[x.record.kind] ?? "crm-orders", {
                      view: x.record.id,
                    })}
                    onClick={() => {
                      mark([x.id]);
                      hide();
                    }}
                  >
                    {x.title}
                    <small>{x.info}</small>
                  </a>
                  <div className="sx-line">
                    {left.includes(x) ? (
                      <button type="button" onClick={() => mark([x.id])}>
                        Đã xem
                      </button>
                    ) : (
                      <small>Đã xem</small>
                    )}
                    <select
                      aria-label={"Nhắc lại sau: " + x.title}
                      value=""
                      onChange={(e) =>
                        mark([x.id], plus(today, Number(e.target.value)))
                      }
                    >
                      <option value="">Nhắc lại sau</option>
                      {delays.map(([label, n]) => (
                        <option key={n} value={n}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </details>
          );
        })}
        <a href={m.href("crm-ai-center")} onClick={hide}>
          Xem gợi ý bán hàng
        </a>
      </div>
    </>
  );
}
