import { useEffect, useMemo } from "react";
import { useSales } from "../useSales";
import { useLayout } from "../useLayout";
import { checkPins, maxPins, type Pin } from "../../../lib/crm/layout";
import { watched } from "../../../lib/crm/workspace";
import type { Row } from "../../../lib/crm/sales-model";
import { recordFigure } from "../../../lib/crm/board-panels";

// The watched items of the current role and the ways to change them.
export function usePins() {
  const m = useSales(),
    { layout, change } = useLayout(),
    { db, role, today, stock } = m;
  const items = useMemo(
    () => watched(layout.pins, db, role, today, stock),
    [layout.pins, db, role, today, stock],
  );
  const has = (id: string) => layout.pins.some((p) => p.id === id);
  const remove = (id: string) =>
    change((now) => ({ pins: now.pins.filter((p) => p.id !== id) }));
  const add = (type: Pin["type"], id: string, base: number) => {
    // Items out of sight only give way when their place is needed.
    const visible = new Set(items.map((x) => x.pin.id));
    if (layout.pins.length >= maxPins && visible.size >= maxPins) {
      m.warn("Đã theo dõi đủ " + maxPins + " mục. Bỏ bớt một mục trước.");
      return;
    }
    change((now) => ({
      pins: [
        ...(now.pins.length >= maxPins
          ? now.pins.filter((p) => visible.has(p.id))
          : now.pins
        ).filter((p) => p.id !== id),
        { type, id, base, at: today },
      ],
    }));
  };
  const edit = (id: string, part: Partial<Pin>) =>
    change((now) => ({
      pins: now.pins.map((p) => (p.id === id ? { ...p, ...part } : p)),
    }));
  return { items, has, add, remove, edit, pins: layout.pins, change };
}

// Runs on every page, so a crossing is noticed wherever the change was made.
export function usePinAlerts() {
  const { today } = useSales(),
    { items, pins, change, edit } = usePins();
  useEffect(() => {
    const value = (p: Pin) =>
      items.find((x) => x.pin.id === p.id)?.value ?? null;
    if (checkPins(pins, value, today))
      change((now) => ({
        pins: checkPins(now.pins, value, today) ?? now.pins,
      }));
  });
  return {
    alerts: items.filter((x) => x.pin.told),
    seen: (id: string) => edit(id, { told: undefined }),
  };
}

export function useRecordPin(row: Row) {
  const m = useSales(),
    { has, add, remove } = usePins(),
    figure = recordFigure(m.db, m.stock, row);
  return figure
    ? {
        on: has(row.id),
        toggle: () =>
          has(row.id) ? remove(row.id) : add("record", row.id, figure.value),
      }
    : null;
}
