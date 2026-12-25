import { useState } from "react";
import { useSales } from "../useSales";
import {
  Dialog,
  Facts,
  Field,
  ListField,
  Grid,
  read,
  Tabs,
  Timeline,
  type Column,
  type KPI,
} from "../SalesUI";
import { RecordDialog } from "../record/RecordDialog";
import { Notes, noteTab, recordCounts } from "../record/RecordTabs";
import type { Row } from "../../../lib/crm/sales-model";
import { cash, num, short, sum, total, vi } from "../../../lib/crm/sales-calc";
import { serviceDays } from "../../../lib/crm/sales-after";
import {
  available,
  canCreate,
  canEdit,
  docKinds,
  docLabels,
  docTabs,
  documentsOf,
  isDoc,
  nextSteps,
  orderStages,
  orderTab,
  overdue,
  tabOf,
  waitingFor,
  type DocKind,
  type Step,
} from "../../../lib/crm/after-view";
import { titles } from "../../../lib/group/model";
import { lotTab } from "../../../lib/crm/lots";

// Tabs that swap the whole list: filters of the old list would not fit the new one.
export function ListTabs({
  names,
  current,
  counts,
  within,
}: {
  names: string[];
  current: string;
  counts?: Record<string, number>;
  // The list tab these are parts of; then they switch "mode" inside it.
  within?: string;
}) {
  const m = useSales();
  return (
    <div className="sx-tabs">
      {names.map((name, i) => (
        <button
          key={name}
          type="button"
          aria-pressed={current === name}
          onClick={() =>
            m.set(
              within
                ? { tab: within, mode: i ? name : "" }
                : { tab: i ? name : "" },
              false,
              true,
            )
          }
        >
          {name}
          {counts?.[name] !== undefined && (
            <span className="count">{counts[name]}</span>
          )}
        </button>
      ))}
    </div>
  );
}
export function OrderTabs({ current }: { current: string }) {
  const m = useSales();
  return (
    <ListTabs
      names={[orderTab, ...docTabs.map(([name]) => name)]}
      current={current}
      counts={{
        [orderTab]: m.rows("order").length,
        ...Object.fromEntries(
          docTabs.map(([name, kinds]) => [
            name,
            sum(kinds, (k) => m.rows(k).length),
          ]),
        ),
      }}
    />
  );
}
function NewDocs({ kinds, from = "" }: { kinds: DocKind[]; from?: string }) {
  const m = useSales(),
    order = m.db[from];
  return kinds
    .filter((k) => canCreate(k, m.role))
    .map((k) => (
      <button
        key={k}
        type="button"
        disabled={!!order && !available(m.db, k, order)}
        onClick={() =>
          m.set({ view: "new", op: "new-" + k, from, edit: "", section: "" })
        }
      >
        {docLabels[k]}
      </button>
    ));
}

const priority = (r: Row) => ["", "Cao", "Vừa", "Thấp"][r.priority ?? 0] ?? "";
export function AfterList({ tab }: { tab: string }) {
  const m = useSales(),
    kinds = docTabs.find(([name]) => name === tab)![1];
  const rows = kinds
    .flatMap((k) => m.rows(k))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const kind = (r: Row) => docLabels[r.kind as DocKind],
    client = (r: Row) => m.db[r.customer ?? ""]?.name ?? "—",
    late = (r: Row) => overdue(r, m.today);
  const count = (label: string, test: (r: Row) => boolean): KPI => [
    label,
    rows.filter(test).length,
    test,
  ];
  const code: Column = ["Mã phiếu", (r) => r.id],
    type: Column = ["Loại", kind],
    order: Column = ["Đơn hàng", (r) => r.order || "—"],
    customer: Column = ["Khách hàng", client],
    state: Column = ["Trạng thái", (r) => r.status],
    owner: Column = ["Phụ trách", (r) => r.rep || "—"],
    date: Column = ["Ngày lập", (r) => r.date, (r) => vi(r.date)];
  let cols: Column[], filters: Column[], metrics: KPI[];
  if (tab === docTabs[0][0]) {
    const settled = (r: Row) =>
      ["Đã duyệt", "Đã nhận hàng", "Hoàn tất"].includes(r.status);
    const money = (label: string, k: DocKind): KPI => {
      const test = (r: Row) => r.kind === k && settled(r);
      return [label, short(sum(rows.filter(test), (r) => r.amount ?? 0)), test];
    };
    cols = [
      code,
      type,
      order,
      customer,
      date,
      ["Giá trị", (r) => r.amount ?? 0, (r) => cash(r.amount ?? 0)],
      state,
      ["Lý do", (r) => r.reason ?? ""],
      owner,
    ];
    filters = [type, state, owner];
    metrics = [
      count("Chờ duyệt", (r) => r.status === "Chờ duyệt"),
      count(
        "Chờ nhận hàng",
        (r) => r.kind === "return" && r.status === "Đã duyệt",
      ),
      money("Đã duyệt trả", "return"),
      money("Đã duyệt hoàn", "refund"),
    ];
  } else if (tab === docTabs[1][0]) {
    const alert: Column = [
      "Cảnh báo",
      (r) => (r.adjust ? "Cần điều chỉnh hóa đơn" : ""),
    ];
    cols = [
      code,
      order,
      ["Phiếu giao", (r) => r.shipment ?? ""],
      ["Đơn vị mua", (r) => r.org ?? ""],
      ["Mã số thuế", (r) => r.taxId ?? ""],
      date,
      state,
      ["Số hóa đơn", (r) => r.invoiceNo ?? "—"],
      alert,
      owner,
    ];
    filters = [state, owner, alert];
    metrics = [
      count("Chờ xử lý", (r) => r.status === "Chờ xử lý"),
      count("Đã tiếp nhận", (r) => r.status === "Đã tiếp nhận"),
      count("Đã ghi số", (r) => r.status === "Đã ghi số hóa đơn"),
      count("Cần điều chỉnh", (r) => !!r.adjust),
    ];
  } else if (tab === docTabs[2][0]) {
    cols = [
      code,
      type,
      ["Nội dung", (r) => r.name],
      customer,
      [
        "Hạn xử lý",
        (r) => (r.kind === "warranty" ? r.eta : r.due) ?? "",
        (r) => vi(r.kind === "warranty" ? r.eta : r.due),
      ],
      state,
      [
        "Tiến độ",
        (r) =>
          r.status === "Hoàn thành"
            ? "Đã xong"
            : late(r)
              ? "Quá hạn"
              : "Trong hạn",
      ],
      ["Ưu tiên", priority],
      owner,
    ];
    filters = [type, state, cols[6], owner];
    metrics = [
      count("Mới", (r) => r.status === "Mới"),
      count("Đang xử lý", (r) =>
        ["Đang xử lý", "Chờ khách"].includes(r.status),
      ),
      count("Quá hạn", late),
      count(
        "Khiếu nại đang mở",
        (r) => r.group === "Khiếu nại" && r.status !== "Hoàn thành",
      ),
    ];
  } else {
    const goods = (r: Row) =>
      r.kind === "purchase"
        ? (r.parts ?? []).map((p) => p.sku + " × " + num(p.qty)).join(", ")
        : (r.items ?? [])
            .map(
              (i) =>
                (m.db[r.order!]?.lines?.[i.index].sku ?? "") +
                " × " +
                num(i.qty),
            )
            .join(", ");
    cols = [
      code,
      type,
      ["Hàng hóa", goods],
      order,
      date,
      state,
      ["Bộ phận nhận", (r) => r.team ?? ""],
      owner,
    ];
    filters = [type, state, owner];
    metrics = [
      count(
        "Chờ xuất kho",
        (r) => r.kind === "stockout" && r.status === "Chờ xử lý",
      ),
      count("Đã chuẩn bị", (r) => r.status === "Đã chuẩn bị"),
      count("Mua chờ duyệt", (r) => r.status === "Chờ duyệt"),
      count(
        "Đang đặt mua",
        (r) =>
          r.kind === "purchase" && ["Đã duyệt", "Đã đặt"].includes(r.status),
      ),
    ];
  }
  return (
    <Grid
      key={tab}
      title={tab}
      rows={rows}
      cols={cols}
      filters={filters}
      metrics={metrics}
      before={<OrderTabs current={tab} />}
      tools={
        <>
          {kinds.includes("care") && m.role === "director" && (
            <button type="button" onClick={() => m.set({ op: "service" })}>
              Hạn chăm sóc
            </button>
          )}
          {kinds.some((k) => canCreate(k, m.role)) && <span>Lập phiếu:</span>}
          <NewDocs kinds={kinds} />
        </>
      }
    />
  );
}
export function ServiceSettings({ close }: { close?: () => void }) {
  const m = useSales(),
    now = m.db.settings.service ?? serviceDays;
  return (
    <Dialog
      title="Hạn chăm sóc mặc định"
      onClose={close}
      onSave={(f) => {
        if (
          m.run({
            id: "settings",
            action: "save",
            data: {
              service: {
                respond: Number(read(f, "respond")),
                resolve: Number(read(f, "resolve")),
              },
            },
          })
        )
          (close ?? m.close)();
      }}
    >
      <p>Áp dụng cho phiếu chăm sóc lập từ bây giờ.</p>
      <div className="sx-fields">
        <Field
          name="respond"
          type="number"
          label="Phản hồi trong (ngày)"
          step={1}
          max={90}
          value={now.respond}
          required
        />
        <Field
          name="resolve"
          type="number"
          label="Xử lý trong (ngày)"
          step={1}
          max={365}
          value={now.resolve}
          required
        />
      </div>
    </Dialog>
  );
}

// The buttons of one document or lead, with the popup some of them need.
export function StepButtons({ row, skip = [] }: { row: Row; skip?: string[] }) {
  const m = useSales(),
    [asked, ask] = useState<Step>();
  const go = (s: Step, extra: { reason?: string; data?: Partial<Row> } = {}) =>
    m.run(
      {
        id: row.id,
        action: s.action,
        reason: extra.reason,
        data: { ...(s.status ? { status: s.status } : {}), ...extra.data },
      },
      row.id + " · " + s.label,
    );
  return (
    <>
      {nextSteps(row, m.role)
        .filter((s) => !skip.includes(s.action))
        .map((s) => (
          <button
            key={s.action + s.status}
            type="button"
            className={s.primary ? "customer-button primary" : undefined}
            onClick={() => (s.ask ? ask(s) : go(s))}
          >
            {s.label}
          </button>
        ))}
      {asked && (
        <Dialog
          title={asked.label + " · " + row.id}
          save="Xác nhận"
          onClose={() => ask(undefined)}
          onSave={(f) => {
            const score = Number(read(f, "score"));
            if (
              go(asked, {
                reason: read(f, "reason"),
                data:
                  asked.ask === "number"
                    ? {
                        invoiceNo: read(f, "invoiceNo"),
                        invoiceDate: read(f, "invoiceDate"),
                      }
                    : score
                      ? { score }
                      : {},
              })
            )
              ask(undefined);
          }}
        >
          <p>{row.name}</p>
          {asked.ask === "number" ? (
            <div className="sx-fields">
              <Field name="invoiceNo" label="Số hóa đơn" required />
              <Field
                name="invoiceDate"
                type="date"
                label="Ngày hóa đơn"
                value={m.today}
                required
              />
            </div>
          ) : row.kind === "lead" ? (
            <ListField name="reason" list="lose" label="Lý do" required />
          ) : (
            <Field
              name="reason"
              type="textarea"
              label={asked.ask === "result" ? "Kết quả" : "Lý do"}
              required
            />
          )}
          {asked.ask === "result" && row.kind === "care" && (
            <Field
              name="score"
              label="Khách đánh giá"
              options={[
                ["5", "5 · Rất hài lòng"],
                ["4", "4 · Hài lòng"],
                ["3", "3 · Bình thường"],
                ["2", "2 · Chưa hài lòng"],
                ["1", "1 · Không hài lòng"],
              ]}
            />
          )}
        </Dialog>
      )}
    </>
  );
}

export function AfterDetail({ row: r }: { row: Row }) {
  const m = useSales(),
    kind = r.kind as DocKind,
    order = m.db[r.order ?? ""],
    section = m.params.section || "Chi tiết";
  const facts: [string, React.ReactNode][] = [
    ["Loại phiếu", docLabels[kind]],
    ["Trạng thái", r.status],
    ["Ngày lập", vi(r.date)],
    ["Người lập", titles[r.creator ?? "sale"]],
    ["Bộ phận nhận", r.team],
  ];
  const add = (...items: [string, React.ReactNode][]) => facts.push(...items);
  if (kind === "return")
    add(["Giá trị trả gồm VAT", cash(r.amount ?? 0)], ["Lý do", r.reason]);
  if (kind === "refund")
    add(["Số tiền hoàn", cash(r.amount ?? 0)], ["Lý do", r.reason]);
  if (kind === "invoice")
    add(
      ["Phiếu giao", r.shipment],
      ["Đơn vị mua", r.org],
      ["Mã số thuế", r.taxId],
      ["Địa chỉ", r.address],
      ["Email", r.email],
      ["Số hóa đơn", r.invoiceNo],
      ["Ngày hóa đơn", vi(r.invoiceDate)],
    );
  if (kind === "warranty")
    add(
      ["Mô tả lỗi", r.note],
      ["Giao ngày", vi(r.from)],
      [
        "Bảo hành đến",
        vi(r.until) + ((r.until ?? "") >= r.date ? " · Còn hạn" : " · Hết hạn"),
      ],
      ["Hẹn xử lý", vi(r.eta)],
      ["Người xử lý", r.receiver],
      ["Kết quả", r.result],
    );
  if (kind === "care")
    add(
      ["Loại", r.group],
      ["Ưu tiên", priority(r)],
      ["Hạn phản hồi", vi(r.respond)],
      ["Hạn xử lý", vi(r.due)],
      ["Kết quả", r.result],
      ["Khách đánh giá", r.score ? r.score + "/5" : ""],
    );
  if (r.approver) add(["Người duyệt", titles[r.approver]]);
  if (r.handled) add(["Ngày xử lý", vi(r.handled)]);
  if (kind !== "warranty") add(["Ghi chú", r.note]);
  if (!["return", "refund"].includes(kind) && r.reason)
    add(["Lý do", r.reason]);
  return (
    <RecordDialog
      row={r}
      title={r.id + " · " + docLabels[kind]}
      bar={
        <>
          {canEdit(r, m.role) && (
            <button type="button" onClick={() => m.set({ edit: "1" })}>
              Sửa
            </button>
          )}
          <StepButtons row={r} />
          {kind === "purchase" &&
            (m.db[r.target ?? ""] ? (
              <a
                className="sx-link"
                href={m.href("crm-products", { tab: lotTab, view: r.target! })}
              >
                Lô {r.target}
              </a>
            ) : (
              m.leader &&
              r.status === "Đã duyệt" && (
                <a
                  className="sx-link"
                  href={m.href("crm-products", {
                    tab: lotTab,
                    view: "new",
                    from: r.id,
                  })}
                >
                  Tạo lô nhập
                </a>
              )
            ))}
        </>
      }
    >
      <Tabs
        names={["Chi tiết", noteTab, "Lịch sử"]}
        param="section"
        counts={{ [noteTab]: recordCounts(m, r)[noteTab] }}
      />
      {section === noteTab ? (
        <Notes row={r} />
      ) : section === "Lịch sử" ? (
        <Timeline id={r.id} />
      ) : (
        <>
          {waitingFor(r) && <p className="gold">{waitingFor(r)}</p>}
          {r.adjust && (
            <p className="red" role="alert">
              Cần điều chỉnh hóa đơn: đơn có hàng trả sau khi đã ghi số.
            </p>
          )}
          {overdue(r, m.today) && <p className="red">Quá hạn xử lý.</p>}
          <div className="sx-line">
            {order && (
              <a
                className="sx-link"
                href={m.href("crm-orders", {
                  view: order.id,
                  section: "Sau bán",
                })}
              >
                Đơn hàng {order.id}
              </a>
            )}
            {m.db[r.customer ?? ""] && (
              <a
                className="sx-link"
                href={m.href("crm-customers", { view: r.customer! })}
              >
                {m.db[r.customer!].name}
              </a>
            )}
          </div>
          <Facts items={facts} />
          {order &&
            r.items?.map((i) => {
              const line = order.lines![i.index];
              return (
                <div key={i.index} className="sx-event">
                  <b>
                    {line.sku} · {m.db[line.sku]?.name}
                  </b>
                  <small>
                    {num(i.qty)} {m.db[line.sku]?.unit}
                    {kind === "return" &&
                      " · " + i.condition + " · " + cash(i.value)}
                  </small>
                </div>
              );
            })}
          {r.parts?.map((p) => (
            <div key={p.sku} className="sx-event">
              <b>
                {p.sku} · {m.db[p.sku]?.name}
              </b>
              <small>
                Cần {num(p.qty)} {m.db[p.sku]?.unit} · khả dụng{" "}
                {num(m.stock(p.sku).available)}
              </small>
            </div>
          ))}
          {kind === "invoice" && (
            <p>CRM không tạo hóa đơn. Số và ngày hóa đơn do QLKD nhập tay.</p>
          )}
          {kind === "refund" && (
            <p>Chỉ ghi nhận trên CRM, không chuyển tiền thật.</p>
          )}
        </>
      )}
    </RecordDialog>
  );
}

// Five branches of an order, each on its own.
export function OrderProgress({ row }: { row: Row }) {
  const m = useSales();
  return (
    <ol className="sx-line sx-progress" aria-label="Tiến độ đơn">
      {orderStages(m.db, row).map(([name, state]) => (
        <li
          key={name}
          className={
            "status " +
            (state === "xong" ? "green" : state === "một phần" ? "gold" : "")
          }
        >
          {name}: {state}
        </li>
      ))}
    </ol>
  );
}
export function OrderDocuments({ row }: { row: Row }) {
  const m = useSales(),
    docs = documentsOf(m.db, row.id);
  return (
    <>
      <h3>Tạo từ đơn này</h3>
      <div className="sx-line">
        <NewDocs kinds={[...docKinds]} from={row.id} />
        <button
          type="button"
          onClick={() =>
            m.set({ view: "new", copy: row.id, full: "", section: "" })
          }
        >
          Đơn mua lại
        </button>
      </div>
      <small>Nút mờ là phiếu mà đơn chưa đủ điều kiện hoặc đã lập hết.</small>
      {!docs.length && <p>Đơn chưa có phiếu sau bán.</p>}
      {docs.map((d) => (
        <a
          key={d.id}
          className="sx-event"
          href={m.href("crm-orders", {
            view: d.id,
            tab: tabOf(d.kind as DocKind),
          })}
        >
          <b>
            {d.id} · {docLabels[d.kind as DocKind]}
          </b>
          <small>
            {d.status} · {vi(d.date)}
            {total(d) ? " · " + cash(total(d)) : ""}
            {d.adjust ? " · Cần điều chỉnh hóa đơn" : ""}
          </small>
        </a>
      ))}
    </>
  );
}
export const docOf = (op = ""): DocKind | undefined => {
  const kind = op.startsWith("new-") ? op.slice(4) : "";
  return isDoc(kind) ? kind : undefined;
};
