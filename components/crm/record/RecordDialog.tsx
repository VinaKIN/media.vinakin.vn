import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Mail,
  MoreHorizontal,
  Package,
  Phone,
  ShoppingCart,
  Target,
  type LucideIcon,
} from "lucide-react";
import { hueOf, Mark } from "../Mark";
import { useSales } from "../useSales";
import { Dialog, Facts } from "../SalesUI";
import type { Row } from "../../../lib/crm/sales-model";
import { cash, resolveCustomer, total, vi } from "../../../lib/crm/sales-calc";
import { QuickDialog, quickLabels, type QuickKind } from "./QuickActions";
import { Handoff, Merge, Trash } from "./MenuDialogs";
import { CustomerToolbar } from "./CustomerToolbar";
import { useLayout } from "../useLayout";
import { binKinds } from "../../../shared/data/logic/bin";
import { useRecordPin } from "../workspace/usePins";
import { ContextRail, SourceBar } from "../relations/RelationUI";
import { ConvertButton } from "../relations/ConvertOrder";

const quickKinds = ["customer", "contact", "deal", "order", "lead"];
const quickIcons: Record<QuickKind, LucideIcon> = {
  call: Phone,
  task: ClipboardCheck,
  meet: CalendarDays,
  message: Mail,
};
const kindIcons: Partial<Record<Row["kind"], LucideIcon>> = {
  customer: Building2,
  deal: Target,
  quote: FileText,
  order: ShoppingCart,
  product: Package,
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

// The "⋯" menu. It closes on Esc, on a press elsewhere and after an action.
function More({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const shut = () => {
    const node = ref.current!;
    node.open = false;
    node.querySelector("summary")!.focus();
  };
  useEffect(() => {
    const away = (e: Event) => {
      const node = ref.current;
      if (node?.open && !node.contains(e.target as Node)) node.open = false;
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !ref.current?.open) return;
      // Close the menu only, not the drawer around it.
      e.preventDefault();
      e.stopPropagation();
      shut();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc, true);
    };
  }, []);
  return (
    <details
      ref={ref}
      className="sx-more"
      onClick={(e) => {
        if (e.target instanceof Element && e.target.closest(".sx-pop button"))
          shut();
      }}
    >
      <summary aria-label="Thao tác khác">
        <MoreHorizontal size={16} />
      </summary>
      <div className="sx-pop panel">{children}</div>
    </details>
  );
}

// A record drawer (or full page) with quick actions and the "⋯" menu.
export function RecordDialog({
  row,
  title,
  bar,
  facts = [],
  children,
}: {
  row: Row;
  title: string;
  bar?: ReactNode;
  facts?: [string, ReactNode][];
  children: ReactNode;
}) {
  const m = useSales(),
    pin = useRecordPin(row);
  const { layout, change } = useLayout();
  const customerPage =
    row.kind === "customer" && !!m.params.full && !row.mergedInto;
  const modern = customerPage && !layout.classicCustomer;
  const [quick, act] = useState<QuickKind>(),
    [menu, open] = useState<"handoff" | "merge" | "trash">();
  const own = !["product", "category", "policy"].includes(row.kind) || m.leader;
  // Hidden words stay on the records that carry them.
  const words = [...new Set([...m.choices("tag"), ...(row.tags ?? [])])];
  const tags = row.tags ?? [],
    following = !!row.followers?.includes(m.role as "sale");
  const mark = (data: Partial<Row>) =>
    m.run({ id: row.id, action: "mark", data }, "Đã cập nhật.");
  const preferences = (
    <>
      {m.portable &&
        !m.previewProfile &&
        typeof window !== "undefined" &&
        !("vkV5" in window) &&
        !row.mergedInto &&
        ["customer", "contact", "deal", "quote"].includes(row.kind) && (
          <>
            <button
              type="button"
              onClick={() => window.open("mail.html", "_blank", "noopener,noreferrer")}
            >
              Mở Mail nội bộ
            </button>
            {m.role === "director" && (
              <button
                type="button"
                onClick={() =>
                  window.open("marketing-v10.html#email-groups", "_blank", "noopener,noreferrer")
                }
              >
                Nhóm nhận và thẻ Email
              </button>
            )}
          </>
        )}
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
          {words.map((color) => (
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
    </>
  );
  const moreMenu = (
    <More>
      {preferences}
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
      {own && binKinds.includes(row.kind) && !row.mergedInto && (
        <button type="button" onClick={() => open("trash")}>
          Đưa vào Thùng rác
        </button>
      )}
      {(row.kind !== "customer" || m.leader) && (
        <button type="button" onClick={() => window.print()}>
          In hồ sơ
        </button>
      )}
      <button type="button" onClick={() => m.set({ section: "Lịch sử" })}>
        Nhật ký thay đổi
      </button>
    </More>
  );
  const quickRow = quickKinds.includes(row.kind) && !row.mergedInto && (
    <div className="sx-acts">
      {quickLabels.map(([kind, label]) => {
        const Icon = quickIcons[kind];
        return (
          <button
            key={kind}
            type="button"
            className="sx-act"
            aria-label={label}
            onClick={() => act(kind)}
          >
            <span>
              <Icon size={17} aria-hidden="true" />
            </span>
            {label.split("/")[0]}
          </button>
        );
      })}
    </div>
  );
  const marks = !!tags.length && (
    <div className="sx-line">
      {tags.map((t) => (
        <span key={t} className="sx-tag" data-color={t}>
          Thẻ {t.toLowerCase()}
        </span>
      ))}
    </div>
  );
  const full = !!m.params.full,
    KindIcon = kindIcons[row.kind];
  const split = row.kind === "deal" || row.kind === "order";
  const actions = (
    <>
      {row.kind === "deal" &&
        row.rep &&
        ["Đang mở", "Thắng"].includes(row.status) && (
          <ConvertButton row={row} />
        )}
      {bar}
    </>
  );
  const client = m.db[resolveCustomer(m.db, row.customer ?? "")];
  const value = row.lines?.length || row.amount ? total(row) : undefined;
  const clientLink = client && client.id !== row.id && (
    <a
      className="cx-go"
      href={m.href("crm-customers", { view: client.id, full: "1" })}
    >
      {client.name}
    </a>
  );
  const identity = (
    <div className="sx-who">
      <span
        className="sx-face"
        data-hue={hueOf(client?.name ?? row.name)}
        aria-hidden="true"
      >
        {KindIcon ? <KindIcon size={24} /> : initials(row.name)}
      </span>
      <div>
        <b>{row.name}</b>
        <small>
          {[
            row.kind === "contact" ? row.job : row.id,
            row.kind === "contact" && row.main && "Liên hệ chính",
            row.kind === "customer" && row.group,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </div>
    </div>
  );
  return (
    <>
      <Dialog
        side
        title={title}
        bar={
          modern ? (
            <CustomerToolbar
              key={row.id + m.role}
              row={row}
              facts={facts.map(([label]) => label)}
              open={open}
              preferences={preferences}
            />
          ) : full ? (
            <>
              {customerPage && (
                <button
                  type="button"
                  onClick={() => change(() => ({ classicCustomer: false }))}
                >
                  Dùng giao diện mới
                </button>
              )}
              {actions}
              {moreMenu}
            </>
          ) : (
            actions
          )
        }
        tools={
          full ? (
            <>
              {identity}
              {marks}
              {quickRow}
            </>
          ) : (
            <div className="sx-quick">
              {quickRow}
              {moreMenu}
              {marks}
            </div>
          )
        }
        summary={
          <section className="sx-brief">
            <h3>
              <Mark of="Thông tin tóm tắt" />
              Thông tin tóm tắt
            </h3>
            <Facts
              items={[
                ["Mã", row.id],
                [
                  "Trạng thái",
                  row.status || (row.active ? "Theo dõi" : "Ngừng theo dõi"),
                ],
                ...(value === undefined
                  ? []
                  : ([["Giá trị", cash(value)]] as [string, ReactNode][])),
                ["Phụ trách", row.rep],
                ...(clientLink
                  ? ([["Khách hàng", clientLink]] as [string, ReactNode][])
                  : []),
                ...facts.filter(
                  ([label]) =>
                    !modern || !layout.hiddenCustomerFacts?.includes(label),
                ),
                [row.kind === "customer" ? "Ngày tạo" : "Ngày", vi(row.date)],
              ]}
            />
          </section>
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
        <SourceBar row={row} />
        {split ? (
          <div className="rel-split">
            <div className="rel-content">{children}</div>
            <ContextRail row={row} />
          </div>
        ) : (
          <>
            {children}
            <ContextRail row={row} />
          </>
        )}
      </Dialog>
      {quick && (
        <QuickDialog row={row} kind={quick} close={() => act(undefined)} />
      )}
      {menu === "handoff" && (
        <Handoff row={row} close={() => open(undefined)} />
      )}
      {menu === "trash" && <Trash row={row} close={() => open(undefined)} />}
      {menu === "merge" && <Merge row={row} close={() => open(undefined)} />}
    </>
  );
}
