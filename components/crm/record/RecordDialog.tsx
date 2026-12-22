import { useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { useSales } from "../useSales";
import { Dialog, Facts } from "../SalesUI";
import type { Row } from "../../../lib/crm/sales-model";
import { cash, resolveCustomer, total, vi } from "../../../lib/crm/sales-calc";
import { QuickDialog, quickLabels, type QuickKind } from "./QuickActions";
import { Handoff, Merge } from "./MenuDialogs";
import { useRecordPin } from "../workspace/usePins";

const colors = ["Đỏ", "Vàng", "Xanh lá", "Xanh dương"];
const quickKinds = ["customer", "contact", "deal", "order", "lead"];

// A record drawer (or full page) with quick actions and the "⋯" menu.
export function RecordDialog({
  row,
  title,
  bar,
  children,
}: {
  row: Row;
  title: string;
  bar?: ReactNode;
  children: ReactNode;
}) {
  const m = useSales(),
    pin = useRecordPin(row);
  const [quick, act] = useState<QuickKind>(),
    [menu, open] = useState<"handoff" | "merge">();
  const own = !["product", "category", "policy"].includes(row.kind) || m.leader;
  const tags = row.tags ?? [],
    following = !!row.followers?.includes(m.role as "sale");
  const mark = (data: Partial<Row>) =>
    m.run({ id: row.id, action: "mark", data }, "Đã cập nhật.");
  const tools = (
    <div className="sx-quick">
      {quickKinds.includes(row.kind) &&
        !row.mergedInto &&
        quickLabels.map(([kind, label]) => (
          <button key={kind} type="button" onClick={() => act(kind)}>
            {label}
          </button>
        ))}
      <details>
        <summary aria-label="Thao tác khác">
          <MoreHorizontal size={16} />
        </summary>
        <div className="sx-pop panel">
          {own && (
            <>
              <button
                type="button"
                aria-pressed={following}
                onClick={() =>
                  mark({
                    followers: following
                      ? row.followers!.filter((r) => r !== m.role)
                      : [...(row.followers ?? []), m.role as "sale"],
                  })
                }
              >
                {following ? "Bỏ theo dõi hồ sơ" : "Theo dõi hồ sơ"}
              </button>
              {colors.map((color) => (
                <label key={color}>
                  <input
                    type="checkbox"
                    checked={tags.includes(color)}
                    onChange={(e) =>
                      mark({
                        tags: e.target.checked
                          ? [...tags, color]
                          : tags.filter((t) => t !== color),
                      })
                    }
                  />
                  Thẻ {color.toLowerCase()}
                </label>
              ))}
            </>
          )}
          {pin && (
            <button type="button" aria-pressed={pin.on} onClick={pin.toggle}>
              {pin.on ? "Bỏ ghim khỏi bàn làm việc" : "Ghim lên bàn làm việc"}
            </button>
          )}
          {m.leader && ["customer", "deal"].includes(row.kind) && (
            <button type="button" onClick={() => open("handoff")}>
              Bàn giao
            </button>
          )}
          {m.leader && row.kind === "customer" && !row.mergedInto && (
            <button type="button" onClick={() => open("merge")}>
              Kiểm tra trùng và gộp
            </button>
          )}
          {["deal", "order"].includes(row.kind) && (
            <button
              type="button"
              onClick={() =>
                m.set({ view: "new", copy: row.id, full: "", section: "" })
              }
            >
              Nhân bản
            </button>
          )}
          <button type="button" onClick={() => window.print()}>
            In hồ sơ
          </button>
          <button type="button" onClick={() => m.set({ section: "Lịch sử" })}>
            Nhật ký thay đổi
          </button>
        </div>
      </details>
      {tags.map((t) => (
        <span key={t} className="sx-tag" data-color={t}>
          {t}
        </span>
      ))}
    </div>
  );
  const client = m.db[resolveCustomer(m.db, row.customer ?? "")];
  const value = row.lines?.length || row.amount ? total(row) : undefined;
  return (
    <>
      <Dialog
        side
        title={title}
        bar={bar}
        tools={tools}
        summary={
          <Facts
            items={[
              ["Mã", row.id],
              ["Tên", row.name],
              [
                "Trạng thái",
                row.status || (row.active ? "Theo dõi" : "Ngừng theo dõi"),
              ],
              ...(value === undefined
                ? []
                : ([["Giá trị", cash(value)]] as [string, ReactNode][])),
              ["Phụ trách", row.rep],
              ...(client && client.id !== row.id
                ? ([["Khách hàng", client.name]] as [string, ReactNode][])
                : []),
              ["Ngày", vi(row.date)],
            ]}
          />
        }
      >
        {row.mergedInto && (
          <p className="gold">
            Đã gộp vào{" "}
            <a href={m.href("crm-customers", { view: row.mergedInto })}>
              {row.mergedInto}
            </a>
          </p>
        )}
        {children}
      </Dialog>
      {quick && (
        <QuickDialog row={row} kind={quick} close={() => act(undefined)} />
      )}
      {menu === "handoff" && (
        <Handoff row={row} close={() => open(undefined)} />
      )}
      {menu === "merge" && <Merge row={row} close={() => open(undefined)} />}
    </>
  );
}
