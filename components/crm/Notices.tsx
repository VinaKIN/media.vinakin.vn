import { useMemo } from "react";
import { useSales } from "./useSales";
import { useLayout } from "./useLayout";
import { usePinAlerts } from "./workspace/usePins";
import { shown } from "./workspace/Watching";
import { linkTo } from "../../lib/crm/quick-find";
import {
  note,
  noticeGroups,
  notices,
  sortNotices,
} from "../../lib/crm/notices";
import { plus, vi } from "../../lib/crm/sales-calc";

const delays: [string, number][] = [
  ["Ngày mai", 1],
  ["Sau 3 ngày", 3],
  ["Sau 1 tuần", 7],
];

// The number on the bell counts what is not yet seen.
export function useNotices() {
  const { db, role, today, now } = useSales(),
    { layout, change } = useLayout(),
    { alerts, seen } = usePinAlerts();
  const all = useMemo(
      () => notices(db, role, today, now, layout.remind),
      [db, role, today, now, layout.remind],
    ),
    { listed, fresh } = sortNotices(all, layout.noted, today);
  const mark = (ids: string[], until?: string) =>
    change((now) => ({ noted: note(now.noted, ids, all, until) }));
  return {
    alerts,
    seen,
    listed,
    fresh,
    mark,
    count: fresh.length + alerts.length,
  };
}

export function NoticeList({
  alerts,
  seen,
  listed,
  fresh,
  mark,
}: ReturnType<typeof useNotices>) {
  const m = useSales();
  return (
    <div className="sx sx-notices">
      {alerts.map((x) => (
        <div key={x.pin.id} className="sx-remind">
          <b>{x.label}</b>
          <small>
            {x.pin.alert === "above" ? "Cao hơn" : "Thấp hơn"} mức{" "}
            {shown(x, x.pin.level ?? 0)} · lúc báo {shown(x, x.pin.told!.value)}{" "}
            · {vi(x.pin.told!.at)}
          </small>
          <button type="button" onClick={() => seen(x.pin.id)}>
            Đã xem
          </button>
        </div>
      ))}
      {!listed.length && !alerts.length && <p>Không còn thông báo nào.</p>}
      <a
        className="sx-link"
        href={m.href("crm-all", { tab: "Thiết lập", section: "reminders" })}
      >
        Chọn nhóm được nhắc
      </a>
      {noticeGroups.map((group) => {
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
              <button type="button" onClick={() => mark(left.map((x) => x.id))}>
                Đánh dấu đã xem cả nhóm
              </button>
            )}
            {items.map((x) => (
              <div key={x.id} className="sx-remind">
                <a
                  href={m.href(...linkTo(x.record))}
                  onClick={() => mark([x.id])}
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
                      mark([x.id], plus(m.today, Number(e.target.value)))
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
    </div>
  );
}
