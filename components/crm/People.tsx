import { useMemo, useState } from "react";
import { useSales } from "./useSales";
import {
  Tabs,
  Field,
  ListField,
  NewButton,
  Grid,
  Dialog,
  Facts,
  Timeline,
  read,
  Missing,
  type Column,
  type KPI,
} from "./SalesUI";
import { Toggle } from "./Products";
import { RecordDialog } from "./record/RecordDialog";
import { Care, QuickEdit } from "./record/ListViews";
import { CustomerListTabs } from "./after/Leads";
import { BulkCustomers } from "./DataGaps";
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
  CustomerMarketing,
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
import { ContactForm, CustomerForm } from "./record/PersonForms";
import { DealForm } from "./relations/NewDeal";
import { MoreFacts } from "../../shared/record/RecordFields";
import { StagesForm } from "../../modules/settings/pages/Rules";
import { Bin } from "../../modules/settings/pages/Data";
import {
  gaps,
  isNeed,
  needs,
  type Need,
} from "../../modules/settings/logic/quality";
import { RecordLink } from "./RecordLink";
import { isOpenTask, steps, type Row } from "../../lib/crm/sales-model";
import {
  cash,
  short,
  vi,
  sum,
  ensure,
  total,
  pipeline,
  dealLane,
  resolveCustomer,
  needsActivity,
} from "../../lib/crm/sales-calc";
import { figuresOf } from "../../lib/crm/customer-360";
import { reps } from "../../lib/crm/presentation";
import { parseSheet, pasteColumns } from "../../lib/crm/customer-demo";
import { type Action } from "../../lib/crm/sales-store";
import { ImportButton } from "./ImportButton";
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
        {action === "lose" ? (
          <ListField name="reason" list="lose" label="Lý do" required />
        ) : (
          <Field
            name="reason"
            label={action === "finish" ? "Kết quả" : "Lý do"}
            required
          />
        )}
        {action === "reschedule" && (
          <Field name="date" type="date" label="Ngày mới" required />
        )}
      </div>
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
          {c && r.active && (m.role === "sale" || m.role === "manager") && (
            <a
              className="customer-button primary"
              href={m.href("crm-orders", { view: "new", from: r.id })}
            >
              Tạo đơn
            </a>
          )}
          {dealerLink}
          {m.role !== "director" && person && r.active && company?.active && (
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
      ) : c && section === "Marketing" ? (
        <CustomerMarketing r={r} />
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
                <strong className="gold">Chưa có việc sắp tới · Ngày hẹn dự kiến chưa tạo lịch chăm sóc</strong>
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
                m.role !== "director" && nextStatus && view("crm-quotes", "Lập báo giá")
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
              <MoreFacts
                row={r}
                skip={[
                  "name",
                  "customer",
                  "rep",
                  "date",
                  "time",
                  "end",
                  "allDay",
                  "group",
                  "status",
                  "location",
                  "attendees",
                  "duration",
                  "points",
                  "progress",
                  "priority",
                  "repeat",
                  "deal",
                  "order",
                  "note",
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
// The records one gap is about, when the address asks for them.
function useNeed() {
  const { db, today, params } = useSales(),
    need = isNeed(params.need) ? params.need : undefined;
  const wanted = useMemo(
    () => need && new Set(gaps(db, today)[need].map((x) => x.id)),
    [need, db, today],
  );
  return { need, wanted };
}
function NeedBar({ need, count }: { need: Need; count: number }) {
  const m = useSales();
  return (
    <div className="sx-line sx" role="status">
      <b>
        {needs[need]} · {count}
      </b>
      <button
        type="button"
        onClick={() => m.set({ need: "", mode: "", page: "" })}
      >
        Bỏ lọc
      </button>
    </div>
  );
}
// Whoever is not in charge reaches the bin from the list, not from Settings.
function BinButton() {
  const m = useSales(),
    [open, show] = useState(false);
  if (!m.bin.length && !open) return null;
  return (
    <>
      <button type="button" onClick={() => show(true)}>
        Thùng rác · {m.bin.length}
      </button>
      {open && (
        <Dialog title="Thùng rác" onClose={() => show(false)}>
          <Bin />
        </Dialog>
      )}
    </>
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
    rep = (r: Row) => m.teamOptions && r.kind === "customer"
      ? m.teamOptions.find(([id]) => id === r.assignedSaleId)?.[1] ?? "Chờ phân công"
      : r.rep || "Chưa giao",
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
  const { need, wanted } = useNeed(),
    candidates = c && m.leader && m.teamOptions && p.tab === "Chờ phân công"
      ? rows.filter((x) => !x.assignedSaleId) : rows,
    pageRows = wanted
      ? candidates.filter((x) => wanted.has(x.id))
      : p.tab === "Ao cơ hội"
        ? candidates.filter((x) => !x.rep)
        : candidates;
  const flow = pageRows.filter(
    (x) => !p.metric || metrics[Number(p.metric)]?.[2](x),
  );
  const bulk = (op: string, selected: Row[]) =>
    m.set({ op, ids: selected.map((x) => x.id).join(",") });
  const assign = (selected: Row[]) => bulk("assign", selected);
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
        own={kind}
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
            {c && <ImportButton kind="customer" />}
            {m.slug === "crm-contacts" && <ImportButton kind="contact" />}
            {d && <ImportButton kind="deal" />}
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
            {(c || m.slug === "crm-contacts") && !m.leader && <BinButton />}
            <NewButton label={"Thêm " + title} />
          </>
        }
        bulk={
          c || (d && m.leader)
            ? (selected) => (
                <>
                  {m.leader && (
                    <button onClick={() => assign(selected)}>
                      Giao phụ trách
                    </button>
                  )}
                  {c && (
                    <>
                      <button onClick={() => bulk("tag", selected)}>
                        Gắn thẻ
                      </button>
                      <button onClick={() => bulk("group", selected)}>
                        Đổi nhóm
                      </button>
                    </>
                  )}
                </>
              )
            : undefined
        }
        before={
          c ? (
            <>
              <CustomerListTabs current={p.tab === "Chờ phân công" ? p.tab : undefined} />
              {m.teamOptions && m.leader && p.tab === "Chờ phân công" && (
                <p>{!m.teamOptions.length ? "Chưa có Sale hợp lệ trong đội. Kiểm tra Thiết lập." :
                  pageRows.length ? "Chọn khách trong bảng rồi bấm Giao phụ trách." :
                  "Đội không còn khách chờ phân công."}</p>
              )}
              {need && <NeedBar need={need} count={pageRows.length} />}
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
          ) : need ? (
            <NeedBar need={need} count={pageRows.length} />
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
            options={c && m.teamOptions ? m.teamOptions : reps}
            required
          />
        </Dialog>
      ) : c && (p.op === "tag" || p.op === "group") ? (
        <BulkCustomers key={p.ids} what={p.op} />
      ) : p.op === "paste" && c ? (
        <PasteCustomers />
      ) : p.op === "stages" && m.role === "director" ? (
        <StagesForm />
      ) : p.view === "new" || (p.edit && r?.kind === kind) ? (
        kind === "activity" ? (
          <ActivityForm key={p.view} r={r} />
        ) : kind === "customer" ? (
          <CustomerForm r={r} />
        ) : kind === "contact" ? (
          <ContactForm r={r} />
        ) : (
          <DealForm r={r} />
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
