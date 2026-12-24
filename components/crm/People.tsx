import { useState } from "react";
import { useSales } from "./useSales";
import {
  Tabs,
  Field,
  NewButton,
  Grid,
  Dialog,
  Facts,
  Timeline,
  options,
  read,
  Missing,
  type Column,
  type KPI,
} from "./SalesUI";
import { Toggle } from "./Products";
import { RecordDialog } from "./record/RecordDialog";
import { Care, QuickEdit } from "./record/ListViews";
import { CustomerListTabs } from "./after/Leads";
import { dealLists } from "./web/Sites";
import { dealerTab, isDealer } from "../../lib/crm/dealers";
import { siteTab } from "../../lib/crm/web-view";
import {
  DealGoods,
  DealPapers,
  DealPeople,
  DealStats,
  dealTabs,
  useMissing,
} from "./record/DealTabs";
import { ActivityForm } from "./activities/ActivityForm";
import { Calendar, calendarTabs } from "./activities/Calendar";
import { CustomerCare } from "./record/CustomerCare";
import { CustomerOverview } from "./record/CustomerOverview";
import {
  clientOf,
  ContactInfo,
  ContactOverview,
  DealOverview,
} from "./record/RecordOverviews";
import {
  CustomerContacts,
  CustomerInfo,
  CustomerSales,
  CustomerSupport,
  customerCounts,
  customerTabs,
} from "./record/CustomerTabs";
import {
  Activities,
  Notes,
  activityTab,
  noteTab,
  recordCounts,
} from "./record/RecordTabs";
import { Handover } from "./SalesChecks";
import { RecordLink } from "./RecordLink";
import {
  buyers,
  industries,
  legalForms,
  payTerms,
  reasons,
  scales,
  isOpenTask,
  steps,
  type Row,
} from "../../lib/crm/sales-model";
import {
  cash,
  short,
  vi,
  sum,
  ensure,
  makeLine,
  total,
  pipeline,
  dealLane,
  resolveCustomer,
  needsActivity,
} from "../../lib/crm/sales-calc";
import { figuresOf } from "../../lib/crm/customer-360";
import { reps } from "../../lib/crm/presentation";
import {
  parseSheet,
  pasteColumns,
  parseCustomer,
  searchKey,
} from "../../lib/crm/customer-demo";
import { type Action } from "../../lib/crm/sales-store";
export function Reason({
  row,
  action,
  title,
  exit,
}: {
  row: Row;
  action: Action;
  title: string;
  exit?: () => void;
}) {
  const m = useSales();
  return (
    <Dialog
      title={title}
      save="Xác nhận"
      onClose={exit}
      onSave={(f) => {
        if (
          m.run(
            {
              id: row.id,
              action,
              reason: read(f, "reason"),
              index: Number(m.params.index),
              step: Number(m.params.step),
              date: read(f, "date"),
            },
            action === "finish"
              ? "Đã hoàn thành. Có thể tạo lịch hẹn tiếp theo từ hồ sơ khách hàng."
              : "Đã cập nhật.",
          )
        ) {
          if (exit) exit();
          else m.set({ op: "", step: "", index: "" }, true);
        }
      }}
    >
      <p>
        {[row.id, row.name, m.db[row.customer!]?.name]
          .filter(
            (x, i, all) => x && !all.slice(0, i).some((y) => y?.includes(x)),
          )
          .join(" · ")}
      </p>
      <div className="sx-fields">
        <Field
          name="reason"
          label={action === "finish" ? "Kết quả" : "Lý do"}
          options={action === "lose" ? reasons : undefined}
          required
        />
        {action === "reschedule" && (
          <Field name="date" type="date" label="Ngày mới" required />
        )}
      </div>
    </Dialog>
  );
}
function PeopleForm({
  kind,
  r,
}: {
  kind: "customer" | "contact" | "deal";
  r?: Row;
}) {
  const m = useSales(),
    p = m.params,
    from = m.db[p.from],
    client = from?.kind === "customer" ? from.id : from?.customer;
  const copied = !r && m.db[p.copy]?.kind === kind ? m.db[p.copy] : undefined;
  const source = r ?? copied;
  const [customer, pick] = useState(source?.customer ?? client ?? "");
  const [duplicate, flag] = useState(""),
    [more, again] = useState(false),
    [rev, bump] = useState(0);
  const [lines, items] = useState(
    source?.lines?.map((l) => ({ ...l, delivered: 0 })) ??
      (p.sku && m.db[p.sku]?.kind === "product"
        ? (p.sizes || "0x0x1").split(",").flatMap((s) => {
            const [w, h, n] = s.split("x").map(Number);
            return w >= 0 &&
              h >= 0 &&
              n > 0 &&
              n <= 1e6 &&
              Number.isSafeInteger(w) &&
              Number.isSafeInteger(h)
              ? [makeLine(m.db[p.sku], n, m.today, w, h)]
              : [];
          })
        : []),
  );
  const [sku, choose] = useState("SP-01"),
    [qty, amount] = useState(1);
  const label = {
    customer: "khách hàng",
    contact: "liên hệ",
    deal: "cơ hội",
  }[kind];
  const id = r?.id ?? m.next(kind);
  const chosen = m.db[customer];
  return (
    <Dialog
      key={rev}
      title={(r ? "Cập nhật " : "Thêm ") + label}
      save={kind === "customer" ? "Lưu khách hàng" : "Lưu"}
      onSave={(f) => {
        const get = (k: string) => read(f, k),
          name = get("name"),
          rep = m.leader ? get("rep") || chosen?.rep || reps[0] : reps[0];
        const common = { kind, name, phone: get("phone"), email: get("email") };
        if (kind === "customer" || kind === "contact") {
          const ok = parseCustomer(common);
          ensure(
            ok.success,
            ok.error?.issues[0]?.message ?? "Kiểm tra thông tin.",
          );
          const dup = m
            .rows(kind)
            .find(
              (x) =>
                x.id !== id &&
                ((common.phone &&
                  x.phone?.replace(/\D/g, "") ===
                    common.phone.replace(/\D/g, "")) ||
                  (common.email &&
                    x.email?.toLowerCase() === common.email.toLowerCase()) ||
                  (kind === "customer" &&
                    searchKey(x.name) === searchKey(name))),
            );
          const token = JSON.stringify(common);
          if (dup && duplicate !== token) {
            flag(token);
            throw Error(
              "Có thể trùng " +
                dup.id +
                ". Kiểm tra trước khi bấm lưu lần nữa.",
            );
          }
        }
        const data: Partial<Row> =
          kind === "customer"
            ? {
                ...common,
                rep,
                city: get("city"),
                group: get("group"),
                source: get("source"),
                address: get("address"),
                credit:
                  get("credit") === "" ? undefined : Number(get("credit")),
                days: Number(get("days")),
                contact: get("contact"),
                taxId: get("taxId"),
                shortName: get("shortName"),
                legal: get("legal"),
                industry: get("industry"),
                scale: get("scale"),
                shipping: get("shipping"),
                terms: get("terms"),
                // Keep a parent the current role cannot see.
                parent:
                  get("parent") ||
                  (r?.parent && !m.db[r.parent] ? r.parent : undefined),
              }
            : kind === "contact"
              ? {
                  ...common,
                  customer,
                  main: f.has("main"),
                  job: get("job"),
                  channel: get("channel"),
                  birthday: get("birthday"),
                }
              : {
                  kind,
                  customer,
                  name,
                  rep: get("pool") ? "" : rep,
                  next: get("next") || undefined,
                  verification: get("verification"),
                  proposal: get("proposal"),
                  feedback: get("feedback"),
                  due: get("due") || undefined,
                  rival: get("rival"),
                  eta: get("eta") || undefined,
                  stockCheck: f.has("stockCheck"),
                  lines,
                  amount: Number(get("amount")),
                };
        data.note = get("note");
        if (kind === "customer" && !r) {
          const parsed = parseCustomer({
            ...data,
            type: data.group,
            notes: data.note,
          });
          ensure(parsed.success, "Kiểm tra hồ sơ.");
          if (
            m.addCustomers([parsed.data], {
              credit: data.credit,
              days: data.days,
              shortName: data.shortName,
              legal: data.legal,
              industry: data.industry,
              scale: data.scale,
              shipping: data.shipping,
              terms: data.terms,
              parent: data.parent,
            })
          ) {
            if (more) {
              bump(rev + 1);
              again(false);
              flag("");
            } else m.close();
          }
          return;
        }
        if (m.run({ id, action: "save", data }, "Đã lưu " + id))
          m.set({ view: id, edit: "", from: "", op: "" }, true);
      }}
      bar={
        !r &&
        kind === "customer" && (
          <button type="submit" onClick={() => again(true)}>
            Lưu và thêm tiếp
          </button>
        )
      }
    >
      <div className="sx-fields" key={rev}>
        {kind !== "customer" && (
          <label>
            Khách hàng *
            <select
              name="customer"
              value={customer}
              onChange={(e) => pick(e.target.value)}
              required
            >
              <option value="">Chọn khách hàng</option>
              {m
                .rows("customer")
                .filter((x) => x.active)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.id}
                  </option>
                ))}
            </select>
          </label>
        )}
        <Field
          name="name"
          label={
            kind === "customer"
              ? "Tên khách hàng / doanh nghiệp"
              : kind === "contact"
                ? "Người liên hệ"
                : kind === "deal"
                  ? "Tên cơ hội"
                  : "Nội dung"
          }
          required
          value={source?.name}
        />
        {kind !== "contact" && (
          <Field
            key={customer}
            name="rep"
            label="Nhân viên phụ trách"
            options={m.leader ? reps : [reps[0]]}
            disabled={!m.leader}
            value={source?.rep || chosen?.rep || reps[0]}
          />
        )}
        {(kind === "customer" || kind === "contact") && (
          <>
            <Field
              name="phone"
              label="Số điện thoại"
              type="tel"
              value={source?.phone}
            />
            <Field
              name="email"
              label="Email"
              type="email"
              value={source?.email}
            />
          </>
        )}
        {kind === "customer" && (
          <>
            {m.leader && r && <Handover row={r} />}
            <Field
              name="group"
              label="Nhóm khách"
              value={source?.group}
              options={buyers}
            />
            <Field
              name="legal"
              label="Loại hình"
              value={source?.legal}
              options={legalForms}
            />
            <Field
              name="shortName"
              label="Tên viết tắt"
              value={source?.shortName}
            />
            <Field name="taxId" label="Mã số thuế" value={source?.taxId} />
            <Field
              name="industry"
              label="Ngành nghề"
              value={source?.industry}
              options={industries}
            />
            <Field
              name="scale"
              label="Quy mô doanh thu"
              value={source?.scale}
              options={scales}
            />
            <Field
              name="parent"
              label="Công ty mẹ"
              value={source?.parent}
              options={options(
                m.rows("customer").filter((x) => x.id !== id && !x.mergedInto),
              )}
            />
            <Field
              name="contact"
              label="Người liên hệ"
              value={source?.contact}
            />
            <Field name="city" label="Tỉnh/thành" value={source?.city} />
            <Field name="source" label="Nguồn" value={source?.source} />
            <Field
              name="address"
              label="Địa chỉ hóa đơn"
              value={source?.address}
            />
            <div className="cx-ship">
              <Field
                name="shipping"
                label="Địa chỉ giao hàng"
                value={source?.shipping}
              />
              <button
                type="button"
                onClick={(e) => {
                  const box = e.currentTarget.form!.elements,
                    at = (k: string) => box.namedItem(k) as HTMLInputElement;
                  at("shipping").value = at("address").value;
                }}
              >
                Chép từ địa chỉ hóa đơn
              </button>
            </div>
            <Field
              name="terms"
              label="Điều khoản thanh toán"
              value={source?.terms}
              options={payTerms}
            />
            <Field
              name="credit"
              type="number"
              label="Hạn mức nợ (đ)"
              value={source?.credit}
            />
            <Field
              name="days"
              type="number"
              label="Số ngày nợ"
              value={source?.days}
            />
          </>
        )}
        {kind === "contact" && (
          <>
            <Field
              name="job"
              label="Vai trò quyết định"
              options={Array.from(
                new Set([
                  "Người quyết định",
                  "Kỹ thuật",
                  "Mua hàng",
                  "Kế toán",
                  source?.job || "Khác",
                ]),
              )}
              value={source?.job}
            />
            <Field
              name="channel"
              label="Kênh ưu tiên"
              value={source?.channel}
              options={["Điện thoại", "Email", "Zalo", "Trực tiếp"]}
            />
            <Field
              name="birthday"
              label="Sinh nhật (ngày/tháng)"
              value={source?.birthday}
            />
            <label>
              <input
                name="main"
                type="checkbox"
                defaultChecked={source?.main}
              />
              Liên hệ chính
            </label>
          </>
        )}
        {kind === "deal" && (
          <>
            <Field
              name="amount"
              type="number"
              label="Giá trị dự kiến (đ)"
              value={source?.amount}
            />
            <Field
              name="next"
              type="date"
              label="Hẹn tiếp theo"
              value={source?.next}
            />
            <Field
              name="verification"
              label="Kết quả kiểm tra"
              value={source?.verification}
            />
            <Field
              name="proposal"
              label="Phương án kỹ thuật"
              value={source?.proposal}
            />
            <Field
              name="eta"
              label="Ngày dự kiến có hàng"
              type="date"
              value={source?.eta}
            />
            <Field
              name="feedback"
              label="Phản hồi của khách"
              value={source?.feedback}
            />
            <Field
              name="due"
              label="Ngày dự kiến chốt"
              type="date"
              value={source?.due}
            />
            <Field name="rival" label="Đối thủ" value={source?.rival} />
            {m.leader && (
              <label>
                <input
                  name="pool"
                  type="checkbox"
                  defaultChecked={!!source && !source.rep}
                />
                Chuyển vào ao cơ hội
              </label>
            )}
          </>
        )}
        <Field
          name="note"
          type="textarea"
          label={kind === "deal" ? "Nhu cầu" : "Ghi chú"}
          value={source?.note}
        />
      </div>
      {kind === "deal" && (
        <>
          {m
            .rows("deal")
            .some(
              (d) =>
                d.customer === customer &&
                d.id !== id &&
                d.status === "Đang mở",
            ) && <p className="gold">Khách hàng đang có cơ hội mở.</p>}
          <div className="sx-line">
            <select
              aria-label="Chọn hàng"
              value={sku}
              onChange={(e) => choose(e.target.value)}
            >
              {m
                .rows("product")
                .filter((x) => x.active)
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.id} · {x.name}
                  </option>
                ))}
            </select>
            <input
              type="number"
              aria-label="Số lượng"
              min={1}
              value={qty}
              onChange={(e) => amount(Number(e.target.value))}
            />
            <button
              type="button"
              disabled={qty <= 0 || qty > 1e6}
              onClick={() =>
                items([...lines, makeLine(m.db[sku], qty, m.today)])
              }
            >
              Thêm dòng
            </button>
          </div>
          {lines.map((l, i) => (
            <div key={i}>
              {l.sku} × {l.qty} · Khả dụng {m.stock(l.sku).available}{" "}
              <button
                type="button"
                onClick={() => items(lines.filter((_, j) => j !== i))}
              >
                Bỏ
              </button>
            </div>
          ))}
          <label>
            <input
              type="checkbox"
              name="stockCheck"
              defaultChecked={source?.stockCheck}
            />
            Đã kiểm tra tồn từng mã
          </label>
        </>
      )}
    </Dialog>
  );
}
function Profile({ r }: { r: Row }) {
  const m = useSales(),
    p = m.params,
    c = r.kind === "customer",
    d = r.kind === "deal",
    a = r.kind === "activity",
    id = c ? r.id : r.customer || "";
  // Merged customer records are read through their link.
  const mine = (x: Row) => resolveCustomer(m.db, x.customer ?? "") === id;
  const quotes = m.rows("quote").filter((q) => (d ? q.deal === r.id : mine(q))),
    orders = m.rows("order").filter((o) => (d ? o.deal === r.id : mine(o)));
  const tabs = c
    ? customerTabs
    : a
      ? ["Tổng quan", noteTab, "Lịch sử"]
      : d
        ? [
            "Tổng quan",
            dealTabs.goods,
            dealTabs.papers,
            activityTab,
            dealTabs.people,
            noteTab,
            "Lịch sử",
          ]
        : r.kind === "contact"
          ? [
              "Tổng quan",
              "Thông tin",
              "Bán hàng",
              activityTab,
              noteTab,
              "Lịch sử",
            ]
          : ["Tổng quan", activityTab, noteTab, "Lịch sử"];
  const missing = useMissing(r),
    person = r.kind === "contact",
    company = person ? clientOf(m, r) : undefined;
  const section = p.section || tabs[0],
    view = (
      slug: Parameters<typeof m.href>[0],
      label: string,
      extra: Record<string, string> = {},
    ) => (
      <a
        className="sx-link"
        href={m.href(slug, { view: "new", from: r.id, ...extra })}
      >
        {label}
      </a>
    );
  const change = (op: string) => m.set({ op });
  if (p.op === "lose")
    return <Reason row={r} action="lose" title="Đóng thua" />;
  if (p.op === "reopen")
    return <Reason row={r} action="reopen" title="Mở lại cơ hội" />;
  if (p.op === "finish" || p.op === "reschedule" || (a && p.op === "cancel"))
    return (
      <Reason
        row={r}
        action={p.op as Action}
        title={
          p.op === "finish"
            ? "Hoàn thành"
            : p.op === "cancel"
              ? "Hủy việc"
              : "Dời lịch"
        }
      />
    );
  if (p.op === "move") {
    const stage = Number(p.step) || (r.step ?? 1) + 1;
    return (
      <Dialog
        title="Chuyển bước"
        save="Chuyển bước"
        onSave={(f) => {
          if (
            m.run({
              action: "move",
              id: r.id,
              step: Number(read(f, "next")),
              reason: read(f, "reason"),
            })
          )
            m.set({ op: "", step: "" }, true);
        }}
      >
        <p>
          {r.name} · {steps[r.step! - 1]}
        </p>
        {missing && <p>Để sang bước kế còn thiếu: {missing}.</p>}
        <Field
          name="next"
          label="Bước chuyển tới"
          options={steps
            .slice(0, 9)
            .map((k, i) => [String(i + 1), i + 1 + ". " + k])}
          value={Math.min(9, stage)}
          required
        />
        <Field name="reason" label="Lý do khi lùi bước hoặc bỏ qua hợp đồng" />
      </Dialog>
    );
  }
  if (p.op === "toggle") return <Toggle row={r} />;
  const nextStatus = r.status === "Đang mở" && !!r.rep;
  const dealerLink = isDealer(r) && (
    <a
      className="sx-link"
      href={m.href("crm-customers", { tab: dealerTab, view: r.id })}
    >
      Hạng đại lý
    </a>
  );
  return (
    <RecordDialog
      row={r}
      title={r.id + " · " + r.name}
      facts={
        c
          ? [
              ["Mã số thuế", r.taxId],
              ["Điện thoại", r.phone],
              ["Email", r.email],
              ["Loại hình", r.legal],
              ["Ngành nghề", r.industry],
              ["Quy mô doanh thu", r.scale],
              ["Phân nhóm", r.group],
              ["Tỉnh/thành", r.city],
              ["Nguồn", r.source],
            ]
          : person
            ? [
                ["Chức danh", r.job],
                ["Điện thoại", r.phone],
                ["Email", r.email],
                ["Kênh ưu tiên", r.channel],
                ["Sinh nhật", r.birthday],
              ]
            : d
              ? [
                  ["Bước", steps[(r.step ?? 1) - 1]],
                  ["Hẹn tiếp theo", vi(r.next)],
                  ["Phản hồi", r.feedback],
                ]
              : undefined
      }
      bar={
        <>
          {c && r.active && (
            <a
              className="customer-button primary"
              href={m.href("crm-orders", { view: "new", from: r.id })}
            >
              Tạo đơn
            </a>
          )}
          {dealerLink}
          {person && r.active && company?.active && (
            <a
              className="customer-button primary"
              href={m.href("crm-quotes", { view: "new", from: r.id })}
            >
              Lập báo giá
            </a>
          )}
          {((!d && !a) || nextStatus || (a && isOpenTask(r))) && (
            <button type="button" onClick={() => m.set({ edit: "1" })}>
              Sửa
            </button>
          )}
          {d && nextStatus && r.step! < 9 && (
            <button type="button" onClick={() => change("move")}>
              Chuyển bước
            </button>
          )}
          {d && nextStatus && (
            <button type="button" onClick={() => change("lose")}>
              Đóng thua
            </button>
          )}
          {d && r.status === "Thua" && (
            <button type="button" onClick={() => change("reopen")}>
              Mở lại
            </button>
          )}
          {a && isOpenTask(r) && (
            <>
              <button type="button" onClick={() => change("finish")}>
                Hoàn thành
              </button>
              <button type="button" onClick={() => change("reschedule")}>
                Dời lịch
              </button>
              <button type="button" onClick={() => change("cancel")}>
                Hủy việc
              </button>
            </>
          )}
          {/* The main contact is replaced first, on the form of another one. */}
          {(c || (person && !(r.main && r.active))) && (
            <button type="button" onClick={() => change("toggle")}>
              {r.active ? "Ngừng theo dõi" : "Mở lại"}
            </button>
          )}
        </>
      }
    >
      <Tabs
        names={tabs}
        param="section"
        counts={
          c
            ? customerCounts(m, r)
            : company
              ? {
                  ...recordCounts(m, r),
                  "Bán hàng": customerCounts(m, company)["Bán hàng"],
                }
              : {
                  ...recordCounts(m, r),
                  [dealTabs.goods]: r.lines?.length ?? 0,
                  [dealTabs.papers]: quotes.length + orders.length,
                }
        }
      />
      {section === "Lịch sử" ? (
        <Timeline id={r.id} />
      ) : section === activityTab ? (
        <Activities row={r} />
      ) : section === noteTab ? (
        <Notes row={r} />
      ) : c && section === "Thông tin" ? (
        <CustomerInfo r={r} />
      ) : c && section === "Liên hệ" ? (
        <CustomerContacts r={r} />
      ) : c && section === "Bán hàng" ? (
        <CustomerSales r={r} />
      ) : c && section === "Hỗ trợ" ? (
        <CustomerSupport r={r} />
      ) : c ? (
        <CustomerOverview r={r} />
      ) : person && section === "Thông tin" ? (
        <ContactInfo r={r} />
      ) : person && section === "Bán hàng" ? (
        company ? (
          <>
            <p>Đơn hàng, báo giá và cơ hội của {company.name}.</p>
            <CustomerSales r={company} />
          </>
        ) : (
          <p>Khách hàng của liên hệ này nằm ngoài phạm vi phụ trách.</p>
        )
      ) : person ? (
        <ContactOverview r={r} />
      ) : section === dealTabs.goods ? (
        <DealGoods row={r} />
      ) : section === dealTabs.papers ? (
        <DealPapers row={r} />
      ) : section === dealTabs.people ? (
        <DealPeople row={r} />
      ) : d ? (
        <DealOverview
          r={r}
          quotes={quotes}
          orders={orders}
          action={
            <>
              {needsActivity(m.db, r, m.today) && (
                <strong className="gold">Chưa có việc sắp tới</strong>
              )}
              {!r.rep ? (
                <button
                  type="button"
                  onClick={() =>
                    m.run({ id: r.id, action: "assign", rep: reps[0] })
                  }
                >
                  Nhận cơ hội
                </button>
              ) : (
                nextStatus && view("crm-quotes", "Lập báo giá")
              )}
            </>
          }
        />
      ) : (
        <>
          <Facts
            items={[
              ["Phụ trách", r.rep || "Chưa giao"],
              ["Khách hàng", <RecordLink key="c" id={id} />],
              ["Tình trạng", r.status || (r.active ? "Theo dõi" : "Ngừng")],
              ["Ghi chú", r.note],
            ]}
          />
          {a && (
            <>
              <Facts
                items={[
                  ["Ngày hẹn", vi(r.date)],
                  [
                    "Giờ",
                    r.allDay
                      ? "Cả ngày"
                      : [r.time, r.end].filter(Boolean).join(" – "),
                  ],
                  ["Loại", r.group],
                  ...(r.group === "Lịch hẹn"
                    ? ([
                        ["Địa điểm", r.location],
                        ["Người tham gia", r.attendees],
                      ] as [string, React.ReactNode][])
                    : r.group === "Cuộc gọi"
                      ? ([
                          [
                            "Thời lượng",
                            r.duration ? r.duration + " phút" : "",
                          ],
                        ] as [string, React.ReactNode][])
                      : r.group === "Đi tuyến"
                        ? ([["Các điểm đến", r.points]] as [
                            string,
                            React.ReactNode,
                          ][])
                        : r.group === "Nhiệm vụ"
                          ? ([["Tiến độ", (r.progress ?? 0) + "%"]] as [
                              string,
                              React.ReactNode,
                            ][])
                          : []),
                  ["Ưu tiên", ["", "Cao", "Vừa", "Thấp"][r.priority ?? 0]],
                  ["Lặp lại", r.repeat],
                  ["Kết quả", r.result],
                  ...((r.status === "Đã hủy"
                    ? [
                        ["Ngày hủy", vi(r.handled)],
                        ["Lý do hủy", r.reason],
                      ]
                    : []) as [string, React.ReactNode][]),
                  ["Cơ hội", r.deal && <RecordLink id={r.deal} />],
                  ["Đơn hàng", r.order && <RecordLink id={r.order} />],
                ]}
              />
              {view("crm-activities", "Đặt lịch theo dõi", {
                type: "Lịch hẹn",
              })}
            </>
          )}
        </>
      )}
    </RecordDialog>
  );
}
function Board({ rows }: { rows: Row[] }) {
  const m = useSales();
  return (
    <div className="sx-board sx">
      {["Khảo sát", "Tư vấn", "Báo giá", "Chốt & triển khai"].map(
        (title, i) => (
          <section
            className="panel sx-stack"
            key={title}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain");
              if (rows.some((r) => r.id === id))
                m.set({ view: id, op: "move", step: String(1 + 2 * i) });
            }}
          >
            <h3>{title}</h3>
            {rows
              .filter((d) => d.status === "Đang mở" && dealLane(d.step!) === i)
              .map((d) => (
                <button
                  key={d.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", d.id)
                  }
                  onClick={() => m.set({ view: d.id })}
                >
                  <b>{d.name}</b>
                  <small>
                    {steps[d.step! - 1]} · {short(total(d))}
                  </small>
                </button>
              ))}
          </section>
        ),
      )}
    </div>
  );
}
function PasteCustomers() {
  const m = useSales();
  const [text, change] = useState("");
  const sheet = parseSheet(text);
  return (
    <Dialog
      title="Dán từ Excel"
      save="Xác nhận nhập"
      onSave={() => {
        ensure(
          !sheet.errors.length && sheet.entries.length,
          sheet.errors.length
            ? "Kiểm tra các dòng lỗi trước khi nhập."
            : "Nhập dữ liệu.",
        );
        if (m.addCustomers(sheet.entries)) m.close();
      }}
    >
      <p>{pasteColumns.join(" · ")}</p>
      <label>
        Dữ liệu Excel
        <textarea
          required
          rows={4}
          value={text}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {sheet.errors.map((message) => (
        <p key={message} className="red">
          {message}
        </p>
      ))}
      {!!sheet.entries.length && (
        <>
          <h3>Xem trước · {sheet.entries.length} khách hàng</h3>
          {sheet.entries.map((row, i) => (
            <p key={i}>
              {[
                row.name,
                row.phone,
                row.contact,
                row.email,
                row.city,
                row.source,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ))}
        </>
      )}
    </Dialog>
  );
}
export function People() {
  const m = useSales(),
    p = m.params,
    c = m.slug === "crm-customers",
    d = m.slug === "crm-deals",
    a = m.slug === "crm-activities",
    kind = c ? "customer" : d ? "deal" : a ? "activity" : "contact",
    title = c ? "khách hàng" : d ? "cơ hội" : a ? "hoạt động" : "liên hệ";
  const r = m.db[p.view],
    figures = (x: Row) => figuresOf(m.db, x, m.today),
    // A merged customer is counted once, under the record that absorbed it.
    rows = m.rows(kind).filter((x) => !x.mergedInto);
  const name = (r: Row) => m.db[r.customer ?? r.target ?? ""]?.name || "—",
    rep = (r: Row) => r.rep || "Chưa giao",
    status = (r: Row) =>
      !isOpenTask(r)
        ? r.status
        : r.date < m.today
          ? "Quá hạn"
          : r.date === m.today
            ? "Hôm nay"
            : "Sắp tới";
  const related: Column = ["Khách hàng", name],
    owner: Column = ["Phụ trách", rep];
  const cols: Column[] = c
    ? [
        ["Khách hàng", (x) => x.name],
        ["Mã", (x) => x.id],
        ["Phân nhóm", (x) => x.group || "—"],
        ["Tỉnh/thành", (x) => x.city || "—"],
        ["Nguồn", (x) => x.source || "—"],
        owner,
        ["Công nợ", (x) => figures(x).debt, (x) => cash(figures(x).debt)],
        [
          "Tình trạng",
          (x) =>
            !x.active ? "Ngừng" : figures(x).count ? "Đã mua" : "Chưa mua",
        ],
        ["Điện thoại", (x) => x.phone || "—"],
        ["Thẻ", (x) => x.tags?.join(", ") || "—"],
        ["Số đơn", (x) => figures(x).count],
        ["Doanh số", (x) => figures(x).sales, (x) => cash(figures(x).sales)],
        [
          "Mua gần nhất",
          (x) => figures(x).last ?? "",
          (x) => vi(figures(x).last),
        ],
        ["Kỳ mua lại", (x) => figures(x).due],
        [
          "Dự kiến mua lại",
          (x) => figures(x).next ?? "",
          (x) => vi(figures(x).next),
        ],
      ]
    : d
      ? [
          ["Cơ hội", (x) => x.name],
          related,
          ["Giá trị", total, (x) => cash(total(x))],
          ["Bước", (x) => steps[(x.step ?? 1) - 1]],
          [
            "Trạng thái",
            (x) => x.status,
            (x) =>
              x.status +
              (needsActivity(m.db, x, m.today)
                ? " · Chưa có việc sắp tới"
                : ""),
          ],
          owner,
          ["Ngày hẹn", (x) => vi(x.next)],
        ]
      : a
        ? [
            ["Nội dung", (x) => x.name],
            ["Ngày", (x) => x.date, (x) => vi(x.date)],
            ["Giờ", (x) => x.time ?? ""],
            ["Hoạt động", (x) => x.group ?? ""],
            related,
            owner,
            ["Trạng thái", status],
          ]
        : [
            ["Liên hệ", (x) => x.name],
            related,
            ["Vai trò", (x) => x.job ?? ""],
            ["Điện thoại", (x) => x.phone || "—"],
            ["Email", (x) => x.email || "—"],
            owner,
            [
              "Người chính",
              (x) => (!x.active ? "Ngừng" : x.main ? "Chính" : "Khác"),
            ],
          ];
  const metric = (
    label: string,
    fn: (x: Row) => boolean,
    info?: string,
  ): KPI => [label, rows.filter(fn).length, fn, info];
  const f = pipeline(rows, m.db.settings);
  const metrics: KPI[] = c
    ? [
        metric(
          "Khách hàng",
          () => true,
          rows.filter((x) => figures(x).due === "Sắp đến kỳ").length +
            " khách sắp đến kỳ mua lại",
        ),
        metric(
          "Đã mua",
          (x) => figures(x).count > 0,
          "Doanh số " + short(sum(rows, (x) => figures(x).sales)),
        ),
        metric(
          "Còn nợ",
          (x) => figures(x).debt > 0,
          short(sum(rows, (x) => figures(x).debt)) +
            ", quá hạn " +
            short(sum(rows, (x) => figures(x).late)),
        ),
        metric(
          "Chưa giao",
          (x) => !x.rep,
          rows.some((x) => !x.rep) ? "Cần giao người phụ trách" : undefined,
        ),
      ]
    : d
      ? [
          metric("Cơ hội mở", (x) => x.status === "Đang mở"),
          ["Giá trị", short(f.potential), (x) => x.status === "Đang mở"],
          ["Dự báo", short(f.forecast), (x) => x.status === "Đang mở"],
          ["Tỷ lệ thắng", f.win, (x) => x.status === "Thắng"],
        ]
      : a
        ? ["Hôm nay", "Quá hạn", "Sắp tới", "Hoàn thành"].map((s) =>
            metric(s, (r) => status(r) === s),
          )
        : [
            metric("Liên hệ", () => true),
            metric("Người chính", (x) => !!x.main),
            metric("Có email", (x) => !!x.email),
            metric("Có điện thoại", (x) => !!x.phone),
          ];
  const pageRows = p.tab === "Ao cơ hội" ? rows.filter((x) => !x.rep) : rows;
  const flow = pageRows.filter(
    (x) => !p.metric || metrics[Number(p.metric)]?.[2](x),
  );
  const assign = (selected: Row[]) =>
    m.set({ op: "assign", ids: selected.map((x) => x.id).join(",") });
  const body =
    !(c || d) || !p.mode
      ? undefined
      : p.mode === "Chăm sóc"
        ? (slice: Row[]) =>
            c ? <CustomerCare rows={slice} /> : <Care rows={slice} />
        : p.mode === "Sửa nhanh"
          ? (slice: Row[]) => <QuickEdit key={p.page} rows={slice} />
          : undefined;
  return (
    <>
      <Grid
        title={"Danh sách " + title}
        body={body}
        whole={
          a && calendarTabs[p.tab]
            ? (all) => <Calendar mode={calendarTabs[p.tab]} rows={all} />
            : undefined
        }
        rows={pageRows}
        cols={cols}
        metrics={metrics}
        arrange={
          c ? [0, 9, 1, 8, 2, 3, 5, 10, 11, 6, 12, 14, 13, 7, 4] : undefined
        }
        filters={
          c
            ? [cols[2], cols[3], cols[4], owner, cols[7], cols[13]]
            : d
              ? [owner, cols[4], cols[3]]
              : a
                ? [owner, cols[3], cols[6]]
                : [owner, related, cols[6]]
        }
        tools={
          <>
            {c && (
              <button onClick={() => m.set({ op: "paste" })}>
                Dán từ Excel
              </button>
            )}
            {d && (
              <button onClick={() => m.set({ op: "stats" })}>
                Thống kê nhanh
              </button>
            )}
            {d && m.role === "director" && (
              <button onClick={() => m.set({ op: "stages" })}>
                Cấu hình bước
              </button>
            )}
            <NewButton label={"Thêm " + title} />
          </>
        }
        bulk={
          (c || d) && m.leader
            ? (selected) => (
                <button onClick={() => assign(selected)}>Giao phụ trách</button>
              )
            : undefined
        }
        before={
          c ? (
            <>
              <CustomerListTabs />
              <Tabs
                names={["Danh sách", "Chăm sóc", "Sửa nhanh"]}
                param="mode"
              />
            </>
          ) : d ? (
            <>
              <Tabs names={dealLists} fresh={[siteTab]} />
              <Tabs
                names={["Xem bảng", "Chăm sóc", "Sửa nhanh"]}
                param="mode"
              />
              {(!p.tab || p.tab === "Bảng cơ hội") && !body && (
                <Board rows={flow} />
              )}
            </>
          ) : a ? (
            <>
              <Tabs
                names={[
                  "Danh sách",
                  ...Object.keys(calendarTabs),
                  "Theo nhân viên",
                ]}
              />
              {p.tab === "Theo nhân viên" && (
                <div className="sx-line sx">
                  {(m.leader ? reps : [reps[0]]).map((n) => (
                    <button key={n} onClick={() => m.set({ f0: n })}>
                      {n} · {flow.filter((x) => x.rep === n).length}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : null
        }
      />
      {d && p.op === "stats" ? (
        <DealStats close={() => m.set({ op: "" })} />
      ) : p.op === "assign" && m.leader ? (
        <Dialog
          title="Phân công"
          onSave={(f) => {
            if (
              m.run(
                (p.ids || "")
                  .split(",")
                  .map((id) => ({ id, action: "assign", rep: read(f, "rep") })),
              )
            )
              m.close();
          }}
        >
          {c &&
            (p.ids || "")
              .split(",")
              .map(
                (id) =>
                  m.db[id]?.kind === "customer" && (
                    <Handover key={id} row={m.db[id]} />
                  ),
              )}
          <Field
            label="Nhân viên phụ trách"
            name="rep"
            options={reps}
            required
          />
        </Dialog>
      ) : p.op === "paste" && c ? (
        <PasteCustomers />
      ) : p.op === "stages" && m.role === "director" ? (
        <Dialog
          title="Quy trình bán hàng"
          onSave={(f) => {
            const series = (k: string) =>
              steps.map((_, i) => Number(read(f, k + i)));
            if (
              m.run({
                id: "settings",
                action: "save",
                data: { odds: series("odds"), deadlines: series("days") },
              })
            )
              m.close();
          }}
        >
          {steps.map((s, i) => (
            <div key={s} className="sx-line">
              <b>
                {i + 1}. {s}
              </b>
              <Field
                name={"odds" + i}
                label="Tỷ lệ (%)"
                type="number"
                max={100}
                value={m.db.settings.odds?.[i]}
              />
              <Field
                name={"days" + i}
                label="Số ngày"
                type="number"
                min={1}
                value={m.db.settings.deadlines?.[i]}
              />
            </div>
          ))}
        </Dialog>
      ) : p.view === "new" || (p.edit && r?.kind === kind) ? (
        kind === "activity" ? (
          <ActivityForm key={p.view} r={r} />
        ) : (
          <PeopleForm kind={kind} r={r} />
        )
      ) : p.view ? (
        r?.kind === kind ? (
          <Profile r={r} />
        ) : (
          <Missing />
        )
      ) : null}
    </>
  );
}
