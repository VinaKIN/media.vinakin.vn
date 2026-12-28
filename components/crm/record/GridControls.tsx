import {
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import { gridDensity, settingsStorage } from "../../../modules/settings/public";
import { useSales } from "../useSales";
import { ArrowLeft, ArrowRight, Columns3 } from "lucide-react";
import type { GridView } from "../../../lib/crm/layout";
import { hiddenColumns, resizeWidth } from "../../../lib/crm/grid-view";
import { useLayout } from "../useLayout";
import { keepInside } from "./SavedFilters";

const watchDensity = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener("vk-settings-change", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("vk-settings-change", notify);
  };
};

export function useGridView(
  id: string,
  base: number[],
  defaults: number[],
  hidden?: string,
) {
  const { layout, change } = useLayout(),
    { role } = useSales();
  const density = useSyncExternalStore(
    watchDensity,
    () => {
      try {
        return gridDensity(localStorage.getItem(settingsStorage), role);
      } catch {
        return "normal";
      }
    },
    () => "normal",
  );
  const stored = layout.grids?.[id];
  const save = (values: GridView) =>
    change((now) => ({
      grids: { ...now.grids, [id]: { ...now.grids?.[id], ...values } },
    }));
  const order = [...new Set([0, ...(stored?.order ?? []), ...base])].filter(
    (i) => base.includes(i),
  );
  const hide =
    hidden !== undefined
      ? hiddenColumns(hidden, base)
      : (stored?.hidden ?? defaults);
  const move = (from: number, to: number) => {
    if (
      !from ||
      !to ||
      !order.includes(from) ||
      !order.includes(to) ||
      from === to
    )
      return;
    const next = order.filter((i) => i !== from);
    next.splice(order.indexOf(to), 0, from);
    save({ order: next });
  };
  return {
    order,
    hide,
    widths: stored?.widths ?? {},
    move,
    save,
    density,
    resize: (i: number, width: number) =>
      change((now) => {
        const v = now.grids?.[id];
        return {
          grids: {
            ...now.grids,
            [id]: { ...v, widths: { ...v?.widths, [i]: resizeWidth(width) } },
          },
        };
      }),
    metricsOff: stored?.metricsOff ?? false,
  };
}

export function ColumnPicker({
  prefs,
  names,
  apply,
  defaults,
}: {
  prefs: ReturnType<typeof useGridView>;
  names: string[];
  defaults: number[];
  apply: (hidden: number[]) => void;
}) {
  const { order, move, hide } = prefs;
  return (
    <details
      className="vg-picker"
      onToggle={keepInside}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>
        <Columns3 size={15} /> Cột
      </summary>
      <div className="sx-pop panel">
        <div className="sx-line">
          <button type="button" onClick={() => apply([])}>
            Đủ cột
          </button>
          <button
            type="button"
            onClick={() => {
              prefs.save({ order: [], widths: {} });
              apply(defaults);
            }}
          >
            Mặc định
          </button>
        </div>
        <small>
          Kéo tiêu đề hoặc dùng mũi tên để đổi vị trí. Giữ Shift khi sắp xếp
          nhiều cột.
        </small>
        {order.map((i, j) => (
          <div key={i} className="vg-control">
            <label>
              <input
                type="checkbox"
                disabled={i === 0}
                checked={!hide.includes(i)}
                onChange={(e) =>
                  apply(
                    e.target.checked
                      ? hide.filter((x) => x !== i)
                      : [...hide, i],
                  )
                }
              />
              {names[i]}
            </label>
            {i > 0 && (
              <>
                <button
                  type="button"
                  aria-label={"Đưa " + names[i] + " sang trái"}
                  disabled={j <= 1}
                  onClick={() => move(i, order[j - 1])}
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  type="button"
                  aria-label={"Đưa " + names[i] + " sang phải"}
                  disabled={j === order.length - 1}
                  onClick={() => move(i, order[j + 1])}
                >
                  <ArrowRight size={14} />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}

export function ResizeHandle({
  label,
  resize,
  value,
}: {
  label: string;
  resize: (width: number) => void;
  value?: number;
}) {
  const [drag, set] = useState<{ start: number; width: number }>();
  const measured = (
    e: PointerEvent<HTMLSpanElement> | KeyboardEvent<HTMLSpanElement>,
  ) => e.currentTarget.closest("th")?.getBoundingClientRect().width ?? 150;
  function finish(e: PointerEvent<HTMLSpanElement>) {
    if (!drag) return;
    const delta = e.clientX - drag.start;
    set(undefined);
    if (Math.abs(delta) > 2) resize(drag.width + delta);
  }
  return (
    <span
      className="vg-handle"
      tabIndex={0}
      role="separator"
      aria-orientation="vertical"
      aria-label={"Độ rộng " + label}
      title="Kéo để thay đổi độ rộng, hoặc dùng phím trái và phải"
      aria-valuemin={100}
      aria-valuemax={460}
      aria-valuenow={value ?? 150}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        set({ start: e.clientX, width: measured(e) });
      }}
      onPointerMove={(e) => {
        if (drag)
          e.currentTarget.style.transform =
            "translateX(" +
            (resizeWidth(drag.width + e.clientX - drag.start) - drag.width) +
            "px)";
      }}
      onLostPointerCapture={(e) => {
        e.currentTarget.style.transform = "";
        set(undefined);
      }}
      onPointerUp={finish}
      onPointerCancel={() => set(undefined)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          resize((value ?? measured(e)) + (e.key === "ArrowRight" ? 16 : -16));
        }
      }}
    />
  );
}
