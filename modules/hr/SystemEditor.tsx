import { useState } from "react";
import { roles, organs } from "./types";
import { defaults, displayNumber, smartOptions, recipients } from "./system-options";
import { screens, useHr, type Page } from "./ui";
import { smartAlerts } from "./logic/smart-alerts";
import { names } from "./logic/calendar";
import { reports } from "./Reports";

const toggle = (list: string[], k: string) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
export function SystemEditor({ alerts = false }: { alerts?: boolean }) {
  const { db, hr, save, busy, time } = useHr();
  const [config, edit] = useState(db.system ?? defaults);
  const [viewer, view] = useState<keyof typeof recipients>("hr");
  const preview =
    alerts && hr ? smartAlerts(db, names[viewer === "self" ? "employee" : viewer], time, config) : [];
  if (alerts && !hr) return null;
  const menu: Page[] = [
    "people",
    "shifts",
    "assign",
    "roster",
    "registration",
    "logs",
    "detail",
    "summary",
    "leaves",
    "plan",
    "reports",
    "schedule",
  ];
  return (
    <details className="vk-options">
      <summary>{alerts ? "Nhắc theo ngưỡng và người nhận" : "Hiển thị và nhận thông báo"}</summary>
      <fieldset className="h-stack" disabled={busy || !hr}>
        {alerts ? (
          <>
            {config.notices.map((n, i) => {
              const change = (patch: Partial<typeof n>) =>
                edit({
                  ...config,
                  notices: config.notices.map((v, j) => (j === i ? { ...n, ...patch } : v)),
                });
              return (
                <section key={n.code} className="hr-part">
                  <label className="h-check">
                    <input
                      type="checkbox"
                      checked={n.on}
                      onChange={(e) => change({ on: e.target.checked })}
                    />
                    {smartOptions[n.code]}
                  </label>
                  <div className="hr-fields">
                    {n.code !== "holiday" && (
                      <label>
                        {n.code === "ot"
                          ? "Phần trăm"
                          : n.code === "late"
                            ? "Số giờ trước hạn"
                            : n.code === "week" || n.code === "month"
                              ? "Số giờ"
                              : n.code === "shift"
                                ? "Số công thiếu"
                                : "Số ngày"}
                        <input
                          type="number"
                          min={0}
                          max={n.code === "ot" ? 100 : 9999}
                          step="any"
                          value={n.threshold ?? ""}
                          placeholder={
                            n.code === "absence"
                              ? "Theo quy định nghỉ"
                              : n.code === "shift"
                                ? "Khi thiếu công"
                                : "Chưa cấu hình"
                          }
                          onChange={(e) =>
                            change({
                              threshold: e.target.value ? +e.target.value : null,
                            })
                          }
                        />
                      </label>
                    )}
                    <label>
                      Người nhận
                      <select
                        value={n.recipient}
                        onChange={(e) =>
                          change({
                            recipient: e.target.value as keyof typeof recipients,
                          })
                        }
                      >
                        {Object.entries(recipients).map(([k, title]) => (
                          <option key={k} value={k}>
                            {title}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </section>
              );
            })}
            <label>
              Thử xem chuông của
              <select value={viewer} onChange={(e) => view(e.target.value as keyof typeof recipients)}>
                {Object.entries(recipients).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <small>{preview.length} nhắc · Mỗi việc hiện một lần trong ngày.</small>
            {preview.map((t) => (
              <div key={t.key}>{t.text}</div>
            ))}
          </>
        ) : (
          <>
            <b>Định dạng số · {displayNumber(12345.6789, config)}</b>
            <div className="hr-fields">
              <label>
                Ngăn cách nhóm và thập phân
                <select
                  value={config.decimal}
                  onChange={(e) => edit({ ...config, decimal: e.target.value as "," | "." })}
                >
                  <option value=",">1.234,56</option>
                  <option value=".">1,234.56</option>
                </select>
              </label>
              <label>
                Số lẻ tối đa
                <input
                  type="number"
                  min="0"
                  max="6"
                  value={config.digits}
                  onChange={(e) => edit({ ...config, digits: +e.target.value })}
                />
              </label>
            </div>
            <b>{roles.hr} nhận thông báo đơn theo đơn vị</b>
            <small>Để trống để nhận của mọi đơn vị.</small>
            {(db.units?.length ? db.units : Object.entries(organs).map(([id, name]) => ({ id, name }))).map(
              (u) => (
                <label key={u.id} className="h-check">
                  <input
                    type="checkbox"
                    checked={config.alertUnits.includes(u.id)}
                    onChange={() =>
                      edit({
                        ...config,
                        alertUnits: toggle(config.alertUnits, u.id),
                      })
                    }
                  />
                  {u.name}
                </label>
              ),
            )}
            <b>Mục hiện trong menu</b>
            <div className="hr-fields">
              {menu.map((k) => (
                <label className="h-check" key={k}>
                  <input
                    type="checkbox"
                    checked={!config.hidden.includes(k)}
                    onChange={() => edit({ ...config, hidden: toggle(config.hidden, k) })}
                  />
                  {screens[k]}
                </label>
              ))}
            </div>
            <b>Báo cáo hiển thị</b>
            {reports.map((r) => (
              <label className="h-check" key={r}>
                <input
                  type="checkbox"
                  checked={!config.hiddenReports.includes(r)}
                  onChange={() =>
                    edit({
                      ...config,
                      hiddenReports: toggle(config.hiddenReports, r),
                    })
                  }
                />
                {r}
              </label>
            ))}
          </>
        )}
        <button
          className="h-main"
          type="button"
          onClick={() =>
            save(
              {
                action: "systemOptions",
                config: alerts
                  ? { ...(db.system ?? defaults()), notices: config.notices }
                  : {
                      ...config,
                      notices: db.system?.notices ?? defaults().notices,
                    },
              },
              "Đã cập nhật thiết lập.",
              true,
            )
          }
        >
          Lưu thiết lập
        </button>
      </fieldset>
    </details>
  );
}
