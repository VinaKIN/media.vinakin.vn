import { useState } from "react";
import { Dialog } from "../SalesUI";
import { usePins } from "./usePins";
import { cash, num, vi } from "../../../lib/crm/sales-calc";
import { maxPins } from "../../../lib/crm/layout";
import type { Watched } from "../../../lib/crm/workspace";
import type { ModuleSlug } from "../../../config/business-menu.config";
import type { Kind } from "../../../lib/crm/sales-model";

export const recordPages: Partial<Record<Kind, ModuleSlug>> = {
  customer: "crm-customers",
  contact: "crm-contacts",
  deal: "crm-deals",
  quote: "crm-quotes",
  order: "crm-orders",
  activity: "crm-activities",
  product: "crm-products",
  care: "crm-orders",
  warranty: "crm-orders",
  purchase: "crm-orders",
  lead: "crm-customers",
  dossier: "crm-customers",
  request: "crm-customers",
  notice: "crm-customers",
  event: "crm-customers",
  site: "crm-deals",
  lot: "crm-products",
};
export const shown = (x: Pick<Watched, "unit">, n: number) =>
  x.unit === "money" ? cash(n) : num(n);

export function Watching({ open }: { open: (item: Watched) => void }) {
  const { items, remove, edit } = usePins();
  const [alarm, set] = useState<Watched>();
  return (
    <section className="panel vz-card" aria-label="Đang theo dõi">
      <div>
        <h3>
          Đang theo dõi · {items.length}/{maxPins}
        </h3>
        <small>Giá trị hiện tại và thay đổi từ lúc ghim</small>
      </div>
      {!items.length && (
        <p>
          Chưa ghim mục nào. Bấm một con số trên bàn làm việc rồi chọn “Theo dõi
          chỉ số”, hoặc mở menu ⋯ trong hồ sơ rồi chọn “Ghim lên bàn làm việc”.
        </p>
      )}
      <div className="vz-watch">
        {items.map((x) => {
          const diff = x.value - x.pin.base;
          return (
            <div key={x.pin.id}>
              <button type="button" onClick={() => open(x)}>
                <span>
                  <b>{x.label}</b>
                  <small>{x.info}</small>
                </span>
                <span>
                  <strong>{shown(x, x.value)}</strong>
                  <small>
                    {diff
                      ? (diff > 0 ? "Tăng " : "Giảm ") +
                        shown(x, Math.abs(diff))
                      : "Chưa đổi"}{" "}
                    từ {vi(x.pin.at)}
                  </small>
                </span>
              </button>
              <div className="sx-line">
                <button type="button" onClick={() => set(x)}>
                  {x.pin.alert && x.pin.level !== undefined
                    ? (x.pin.alert === "above"
                        ? "Báo khi trên "
                        : "Báo khi dưới ") + shown(x, x.pin.level)
                    : "Đặt mức cảnh báo"}
                </button>
                <button
                  type="button"
                  aria-label={"Bỏ theo dõi " + x.label}
                  onClick={() => remove(x.pin.id)}
                >
                  Bỏ theo dõi
                </button>
              </div>
              {x.pin.hit && (
                <small className="gold">Đang vượt mức đã đặt</small>
              )}
            </div>
          );
        })}
      </div>
      {alarm && (
        <Dialog
          title={"Mức cảnh báo · " + alarm.label}
          onClose={() => set(undefined)}
          onSave={(f) => {
            const side = String(f.get("alert")),
              level = Number(f.get("level"));
            // A changed level starts over, so it can be reported again.
            edit(alarm.pin.id, {
              alert: side === "above" || side === "below" ? side : undefined,
              level: side ? level : undefined,
              hit: undefined,
              told: undefined,
            });
            set(undefined);
          }}
        >
          <p>Hiện tại: {shown(alarm, alarm.value)}</p>
          <div className="sx-fields">
            <label>
              Báo khi giá trị
              <select name="alert" defaultValue={alarm.pin.alert ?? "above"}>
                <option value="above">Cao hơn mức</option>
                <option value="below">Thấp hơn mức</option>
                <option value="">Không báo</option>
              </select>
            </label>
            <label>
              Mức {alarm.unit === "money" && "(đ)"}
              <input
                name="level"
                type="number"
                step="any"
                required
                defaultValue={alarm.pin.level ?? alarm.value}
              />
            </label>
          </div>
          <small>
            Mỗi lần vượt mức hiện một lần trong Nhắc nhở ở biểu tượng chuông.
          </small>
        </Dialog>
      )}
    </section>
  );
}
