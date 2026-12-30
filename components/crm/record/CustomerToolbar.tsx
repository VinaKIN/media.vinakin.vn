import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftToLine,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  Copy,
  Ellipsis,
  FileCheck2,
  FilePlus2,
  Files,
  History,
  Link2,
  MapPinOff,
  MessageCircleMore,
  PanelTop,
  Pencil,
  Pin,
  Printer,
  Share2,
  ShoppingCart,
  SlidersHorizontal,
  Target,
  Trash2,
  UserRoundCheck,
  UserRoundSearch,
} from "lucide-react";
import { ShareCustomer } from "../../../modules/hub/public";
import { type Row } from "../../../lib/crm/sales-model";
import { figuresOf } from "../../../lib/crm/customer-360";
import { reviewForCustomer } from "../../../lib/crm/customer-review";
import { cash, total, vi } from "../../../lib/crm/sales-calc";
import { CustomerPosition } from "./CustomerPosition";
import { dealerTab, isDealer } from "../../../lib/crm/dealers";
import { useSales } from "../useSales";
import { useLayout } from "../useLayout";
import { Dialog } from "../SalesUI";
import { QuickStats } from "./CustomerOverview";

type Panel =
  | "stats"
  | "review"
  | "summary"
  | "share"
  | "chat"
  | "personal"
  | "orders"
  | "position";
type Props = {
  row: Row;
  facts: string[];
  open: (what: "handoff" | "merge" | "trash") => void;
  classicActions: ReactNode;
  preferences: ReactNode;
};

function Dropdown({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  const id = useId(),
    trigger = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null);
  function place() {
    const el = menu.current,
      btn = trigger.current;
    if (!el || !btn || !el.matches(":popover-open")) return;
    const rect = btn.getBoundingClientRect(),
      w = window.innerWidth,
      h = window.innerHeight;
    if (rect.bottom < 0 || rect.top > h) {
      el.hidePopover();
      return;
    }
    const top = Math.max(10, rect.bottom + 6);
    const above = h - top < 245 && rect.top > h - top;
    el.style.maxHeight =
      Math.max(100, above ? rect.top - 16 : h - top - 12) + "px";
    el.style.top = (above ? rect.top - el.offsetHeight - 6 : top) + "px";
    el.style.left =
      Math.max(8, Math.min(w - 8, rect.right) - el.offsetWidth) + "px";
  }
  useEffect(() => {
    const update = (e: Event) => {
      if (e.target !== menu.current) place();
    };
    window.addEventListener("resize", update);
    document.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", update, true);
    };
  }, []);
  return (
    <>
      <button
        type="button"
        className="vk-ca-trigger"
        ref={trigger}
        popoverTarget={id}
        aria-label={title}
        title={
          title === "Thao tác khác"
            ? "Thao tác hồ sơ · chia sẻ, nhật ký và tùy chỉnh"
            : "Các lựa chọn bán hàng theo vai trò"
        }
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            menu.current?.showPopover();
            menu.current?.querySelector<HTMLElement>("button,a")?.focus();
          }
        }}
      >
        {icon}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        aria-label={title}
        role="group"
        className="vk-ca-pop"
        onToggle={(e) => {
          if (e.currentTarget.matches(":popover-open")) {
            e.currentTarget.scrollTop = 0;
            place();
          }
        }}
        onKeyDown={(e) => {
          const el = e.currentTarget;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            el.hidePopover();
            trigger.current?.focus();
            return;
          }
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
          e.preventDefault();
          const choices = Array.from(
            el.querySelectorAll<HTMLElement>("button:not([disabled]),a[href]"),
          );
          const at = choices.findIndex((n) => n === document.activeElement);
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? choices.length - 1
                : (at + (e.key === "ArrowUp" ? -1 : 1) + choices.length) %
                  choices.length;
          choices[next]?.focus();
        }}
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest("a,button"))
            e.currentTarget.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}

export function CustomerToolbar({
  row,
  facts,
  open,
  preferences,
  classicActions,
}: Props) {
  const m = useSales(),
    { layout, change } = useLayout();
  const [panel, set] = useState<Panel>(),
    close = () => set(undefined);
  const edit = () => m.set({ edit: "1" });
  const from = { view: "new", from: row.id };
  const seller = m.role === "sale" || m.role === "manager";
  const canOrder = seller && row.active;
  const toChat = () => set("chat");
  return (
    <>
      <div className="vk-ca" role="group" aria-label="Thao tác khách hàng">
        {layout.classicCustomer ? (
          classicActions
        ) : (
          <>
            <button
              type="button"
              title="Thống kê nhanh"
              aria-label="Thống kê nhanh"
              onClick={() => set("stats")}
            >
              <ChartNoAxesColumn />
              <span>Thống kê nhanh</span>
            </button>
            <button type="button" onClick={edit}>
              <Pencil />
              Sửa
            </button>
            <div className="vk-ca-split">
              {canOrder ? (
                <a href={m.href("crm-orders", from)}>
                  <ShoppingCart />
                  Sinh đơn hàng
                </a>
              ) : (
                <button type="button" onClick={() => set("orders")}>
                  <ShoppingCart />
                  Sinh đơn hàng
                </button>
              )}
              <Dropdown title="Lựa chọn bán hàng" icon={<ChevronDown />}>
                {canOrder && (
                  <a href={m.href("crm-orders", from)}>
                    <ShoppingCart />
                    Sinh đơn hàng
                  </a>
                )}
                {canOrder && (
                  <a href={m.href("crm-quotes", from)}>
                    <FilePlus2 />
                    Lập báo giá
                  </a>
                )}
                {row.active && (
                  <a href={m.href("crm-deals", from)}>
                    <Target />
                    Tạo cơ hội
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => m.set({ section: "Bán hàng", part: "" })}
                >
                  <Files />
                  Xem giao dịch
                </button>
              </Dropdown>
            </div>
          </>
        )}
        <Dropdown title="Thao tác khác" icon={<Ellipsis />}>
          {m.leader && (
            <button type="button" onClick={() => open("handoff")}>
              <UserRoundCheck />
              Bàn giao công việc
            </button>
          )}
          <button type="button" onClick={() => set("review")}>
            <FileCheck2 />
            Gửi phê duyệt
          </button>
          {m.leader && (
            <button type="button" onClick={() => open("merge")}>
              <UserRoundSearch />
              Kiểm tra trùng và gộp
            </button>
          )}
          <button type="button" onClick={() => set("position")}>
            <MapPinOff />
            Xóa vị trí<small>{row.customerPin || "Chưa ghim"}</small>
          </button>
          <button type="button" onClick={toChat}>
            <MessageCircleMore className="vk-ca-chat" />
            Chia sẻ qua VINAKIN CHAT
          </button>
          <hr />
          <button type="button" onClick={() => set("summary")}>
            <SlidersHorizontal />
            Tùy chỉnh tóm tắt
          </button>
          <button type="button" onClick={() => m.set({ section: "Lịch sử" })}>
            <History />
            Nhật ký
          </button>
          <button type="button" onClick={() => set("personal")}>
            <Pin />
            Ghim, theo dõi và thẻ
          </button>
          {isDealer(row) && (
            <a href={m.href("crm-customers", { tab: dealerTab, view: row.id })}>
              <PanelTop />
              Hạng đại lý
            </a>
          )}
          <hr />
          {m.leader && (
            <button
              type="button"
              onClick={() => {
                requestAnimationFrame(() => window.print());
              }}
            >
              <Printer />
              In
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              m.set({
                view: "new",
                copy: row.id,
                full: "",
                section: "",
                op: "",
                edit: "",
                journeyDeal: "",
              })
            }
          >
            <Copy />
            Nhân bản
          </button>
          <button type="button" onClick={() => set("share")}>
            <Share2 />
            Chia sẻ
          </button>
          <button type="button" onClick={() => m.set({ op: "toggle" })}>
            <UserRoundCheck />
            {row.active ? "Ngừng theo dõi" : "Mở lại"}
          </button>
          <button
            type="button"
            className="vk-ca-danger"
            onClick={() => open("trash")}
          >
            <Trash2 />
            Xóa
          </button>
          <hr />
          <button
            type="button"
            onClick={() =>
              change(() => ({ classicCustomer: !layout.classicCustomer }))
            }
          >
            <ArrowLeftToLine />
            {layout.classicCustomer
              ? "Dùng giao diện mới"
              : "Quay lại giao diện cũ"}
          </button>
        </Dropdown>
      </div>
      {panel === "stats" && (
        <Dialog wide title={"Thống kê nhanh · " + row.name} onClose={close}>
          <QuickStats f={figuresOf(m.db, row, m.today)} close={close} />
        </Dialog>
      )}
      {panel === "orders" && (
        <Dialog title="Sinh đơn hàng" onClose={close}>
          <p>
            {row.active
              ? "Giám đốc xem và duyệt đơn. Sale hoặc QLKD phụ trách lập đơn cho khách."
              : "Khách hàng đang ngừng theo dõi. Cần mở lại hồ sơ trước khi lập đơn."}
          </p>
          <button
            type="button"
            onClick={() => {
              close();
              m.set({ section: "Bán hàng", part: "" });
            }}
          >
            Xem giao dịch của khách
          </button>
        </Dialog>
      )}
      {panel === "review" && <Review row={row} close={close} />}
      {panel === "position" && <CustomerPosition row={row} close={close} />}
      {(panel === "share" || panel === "chat") && (
        <Share row={row} close={close} chat={panel === "chat"} />
      )}
      {panel === "personal" && (
        <Dialog title="Ghim, theo dõi và thẻ" onClose={close}>
          <div className="vk-ca-options">{preferences}</div>
        </Dialog>
      )}
      {panel === "summary" && (
        <Dialog
          title="Tùy chỉnh tóm tắt"
          save="Lưu bố cục"
          onClose={close}
          onSave={(data) => {
            const hiddenCustomerFacts = facts.filter(
              (_, i) => !data.has("show-" + i),
            );
            if (change(() => ({ hiddenCustomerFacts }))) close();
          }}
        >
          <p>
            Chọn thông tin hiện ở cột tóm tắt khách hàng trên trình duyệt này.
            Mã, trạng thái, người phụ trách và ngày tạo luôn hiển thị.
          </p>
          <div className="vk-ca-options">
            {facts.map((label, i) => (
              <label key={label}>
                <input
                  type="checkbox"
                  name={"show-" + i}
                  defaultChecked={!layout.hiddenCustomerFacts?.includes(label)}
                />
                {label}
              </label>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}

function Share({
  row,
  close,
  chat,
}: {
  row: Row;
  close: () => void;
  chat: boolean;
}) {
  const m = useSales();
  const [state, notice] = useState("");
  const route = m.href("crm-customers", { view: row.id, full: "1" });
  const local = location.protocol === "file:";
  const target = local
    ? "business.html" + route
    : new URL(route, location.href).href;
  return (
    <Dialog
      title={(chat ? "Chia sẻ qua VINAKIN CHAT · " : "Chia sẻ · ") + row.id}
      onClose={close}
    >
      {chat && m.portable && (
        <ShareCustomer
          key={row.id + "-" + m.role}
          id={row.id}
          role={m.role}
          close={close}
        />
      )}
      {chat && <p>Bạn cũng có thể sao chép liên kết rồi mở VINAKIN CHAT.</p>}
      <p>Người nhận cần có quyền xem hồ sơ. Liên kết không cấp thêm quyền.</p>
      {local && <p>Liên kết tương đối dùng trong cùng bộ tệp xem thử.</p>}
      <label>
        Liên kết hồ sơ
        <input
          readOnly
          value={target}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(target);
            notice("Đã sao chép liên kết.");
          } catch {
            notice(
              "Trình duyệt chặn sao chép. Chọn liên kết rồi chép thủ công.",
            );
          }
        }}
      >
        {state.startsWith("Đã") ? <Check size={17} /> : <Link2 size={17} />} Sao
        chép liên kết
      </button>
      <p role="status">{state}</p>
      {chat && (
        <a
          href={m.portable ? "chat.html" : "/crm/chat"}
          target="_blank"
          rel="noopener noreferrer"
        >
          Mở VINAKIN CHAT
        </a>
      )}
    </Dialog>
  );
}

function Review({ row, close }: { row: Row; close: () => void }) {
  const m = useSales();
  const [selection, select] = useState<{ id: string; revision: number }>();
  const items = reviewForCustomer(m.db, row, m.today);
  const current = items.find((item) => item.doc.id === selection?.id);
  const seller = m.role === "sale" || m.role === "manager";
  const submit =
    current &&
    current.canSubmit &&
    seller &&
    selection?.revision === m.revision;
  return (
    <Dialog
      title={"Gửi phê duyệt · " + row.id}
      onClose={close}
      save="Xác nhận trình duyệt"
      onSave={
        submit
          ? () => {
              if (
                m.run(
                  { id: current.doc.id, action: "submit" },
                  "Đã kiểm tra ngưỡng duyệt cho " + current.doc.id + ".",
                )
              )
                close();
            }
          : undefined
      }
    >
      {selection ? (
        <>
          {submit ? (
            <>
              <h3>
                {current.doc.kind === "quote" ? "Báo giá" : "Đơn hàng"}{" "}
                {current.doc.id} · {cash(total(current.doc))}
              </h3>
              <p>
                {row.name} · Lập ngày {vi(current.doc.date)}
              </p>
              <p>
                Hệ thống áp dụng ngưỡng chiết khấu hiện tại. Chứng từ trong
                ngưỡng được duyệt ngay, vượt ngưỡng sẽ chuyển đến người duyệt.
              </p>
              {current.credit && (
                <p className="red">
                  Còn ngoại lệ công nợ cần duyệt riêng tại đơn.
                </p>
              )}
            </>
          ) : (
            <p role="alert">
              Dữ liệu đã thay đổi. Hãy kiểm tra lại danh sách trước khi trình.
            </p>
          )}
          <button type="button" onClick={() => select(undefined)}>
            Quay lại danh sách
          </button>
        </>
      ) : (
        <>
          <p>
            {seller
              ? "Chọn bản nháp để kiểm tra trước khi trình. Mở mã chứng từ để xem chi tiết."
              : "Mở chứng từ để xem hoặc duyệt khi đến lượt. Sale và QLKD phụ trách trình bản nháp."}
          </p>
          <div className="vk-ca-options">
            {items.map(({ doc, credit, reason, canSubmit }) => (
              <section className="vk-ca-document" key={doc.id}>
                <a
                  href={m.href(
                    doc.kind === "quote" ? "crm-quotes" : "crm-orders",
                    { view: doc.id, full: "1" },
                  )}
                >
                  {doc.kind === "quote" ? "Báo giá" : "Đơn hàng"} {doc.id} ·{" "}
                  {cash(total(doc))}
                </a>
                <span>
                  {doc.status}
                  {credit ? " · Cần duyệt ngoại lệ công nợ" : ""}
                </span>
                {reason && <small>{reason}</small>}
                {seller && canSubmit && (
                  <button
                    type="button"
                    onClick={() => select({ id: doc.id, revision: m.revision })}
                  >
                    Trình duyệt {doc.id}
                  </button>
                )}
              </section>
            ))}
            {!items.length && <p>Không có báo giá hoặc đơn hàng cần duyệt.</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              close();
              m.set({ section: "Bán hàng", part: "" });
            }}
          >
            Xem giao dịch của khách
          </button>
        </>
      )}
    </Dialog>
  );
}
