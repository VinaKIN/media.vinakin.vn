import { useSales } from "./useSales";
import {
  Dialog,
  Grid,
  Field,
  read,
  Facts,
  Timeline,
  NewButton,
  Missing,
  Tabs,
  type KPI,
} from "./SalesUI";
import { Approval, PrintBody, DocumentForm } from "./Quotes";
import { Reason } from "./People";
import { RecordLink, RelatedActivities } from "./RecordLink";
import { Credit } from "./SalesChecks";
import {
  creditStatus,
  historicalOrder,
  stoppedSku,
} from "../../lib/crm/sales-links";
import {
  confirmed,
  quantity,
  vi,
  num,
  cash,
  total,
  short,
  debt,
  paid,
  sum,
  days,
  dues,
} from "../../lib/crm/sales-calc";
import { type Row } from "../../lib/crm/sales-model";
import type { Action } from "../../lib/crm/sales-store";

function Detail({ row: r }: { row: Row }) {
  const m = useSales(),
    p = m.params,
    section = p.section || "Chi tiết";
  const id = r.id,
    active = confirmed(r);
  const deal = r.deal ? m.db[r.deal] : undefined;
  const advance = deal?.status === "Đang mở" && deal.step === 8;
  const transferred = historicalOrder(r, m.role);
  const canCollect = active && debt(r) > 0;
  const stopped = !active && r.status !== "Đã hủy" && stoppedSku(m.db, r.lines);
  if (!transferred && p.op === "approveCredit")
    return (
      <Reason row={r} action="approveCredit" title="Duyệt ngoại lệ công nợ" />
    );
  const run = (action: Action) => m.run({ id, action });
  const button = (name: string, op: string) => (
    <button type="button" onClick={() => m.set({ op })}>
      {name}
    </button>
  );
  if (
    !transferred &&
    (p.op === "cancel" ||
      p.op === "void" ||
      p.op === "return" ||
      p.op === "reject")
  )
    return (
      <Reason
        row={r}
        action={p.op}
        title={
          p.op === "cancel"
            ? "Hủy đơn"
            : p.op === "void"
              ? "Hủy khoản thu"
              : "Trả lại"
        }
      />
    );
  if (
    (!transferred && p.op === "ship") ||
    (canCollect && (p.op === "receive" || p.op === "plan"))
  ) {
    const action = p.op;
    return (
      <Dialog
        title={
          action === "ship"
            ? "Phiếu giao hàng"
            : action === "receive"
              ? "Ghi khoản thu"
              : "Lập lịch thu"
        }
        save="Xác nhận"
        onClose={() => m.set({ op: "" }, true)}
        onSave={(f) => {
          if (
            m.run({
              id,
              action,
              index: Number(read(f, "index")),
              qty: Number(read(f, "qty")),
              date: read(f, "date") || m.today,
            })
          )
            m.set({ op: "" }, true);
        }}
      >
        {action === "ship" ? (
          <Field
            name="index"
            label="Dòng hàng"
            options={r.lines?.flatMap((l, i) =>
              quantity(l) > l.delivered
                ? [
                    [
                      String(i),
                      l.sku + " · Còn " + num(quantity(l) - l.delivered),
                    ],
                  ]
                : [],
            )}
            required
          />
        ) : (
          <>
            <p>Còn phải thu {cash(debt(r))}</p>
            <Field
              name="date"
              label="Ngày thu"
              type="date"
              value={action === "receive" ? m.today : r.due}
              required
            />
          </>
        )}
        <Field
          name="qty"
          type="number"
          label={action === "ship" ? "Số lượng giao" : "Số tiền (đ)"}
          step={action === "ship" ? 0.01 : 1}
          min={action === "ship" ? 0.01 : 1}
          required
        />
      </Dialog>
    );
  }
  return (
    <Dialog
      side
      title={id + " · " + r.status}
      bar={
        <>
          {["Nháp", "Trả lại"].includes(r.status) && (
            <button type="button" onClick={() => m.set({ edit: "1" })}>
              Sửa
            </button>
          )}
          {["Nháp", "Đã duyệt"].includes(r.status) && (
            <button
              type="button"
              className="customer-button primary"
              disabled={!!stopped || creditStatus(m.db, r, m.today).pending}
              onClick={() =>
                m.run({ id, action: "confirm", step: advance ? 9 : undefined })
              }
            >
              {advance ? "Chuyển bước 9 và xác nhận" : "Xác nhận đơn"}
            </button>
          )}
          {!transferred &&
            !paid(r) &&
            !r.recorded &&
            !r.lines?.some((l) => l.delivered) &&
            r.status !== "Đã hủy" &&
            button("Hủy đơn", "cancel")}
          {section === "Chi tiết" && (
            <button type="button" onClick={() => window.print()}>
              In xác nhận
            </button>
          )}
        </>
      }
    >
      <Tabs
        names={[
          "Chi tiết",
          "Giao hàng",
          "Thanh toán",
          "Ghi doanh số",
          "Lịch sử",
        ]}
        param="section"
      />
      {stopped && (
        <p className="red" role="alert">
          Mã {stopped} đã ngừng bán. Không thể xác nhận đơn này.
        </p>
      )}
      {section === "Chi tiết" ? (
        <>
          <Approval r={r} />
          <Credit row={r} />
          {r.deal && <RecordLink id={r.deal} label={"Cơ hội " + r.deal} />}
          {r.quote && <RecordLink id={r.quote} label={"Báo giá " + r.quote} />}
          <PrintBody r={r} />
          <RelatedActivities row={r} />
          <Facts
            items={[
              ["Phụ trách khách", m.db[r.customer!]?.rep],
              ["Người tính doanh số", active ? r.rep : "Chưa xác nhận"],
              ["Kho", r.warehouse],
              ["Hạn thu", vi(r.due)],
              ["Đã thu", cash(paid(r))],
              ["Còn nợ", cash(debt(r))],
              ["Ghi doanh số", r.recognition || "Chưa đề nghị"],
              ["Lý do", r.reason],
            ]}
          />
        </>
      ) : section === "Lịch sử" ? (
        <Timeline id={r.id} />
      ) : !active ? (
        <p>Đơn cần được xác nhận để thực hiện nghiệp vụ này.</p>
      ) : section === "Giao hàng" ? (
        <>
          {r.lines?.map((l, i) => (
            <div key={i} className="sx-event">
              <b>
                {l.sku} · {m.db[l.sku]?.name}
              </b>
              <span>
                Đã giao {num(l.delivered)} / {num(quantity(l))}{" "}
                {m.db[l.sku]?.unit} · Kho {r.warehouse}
              </span>
            </div>
          ))}
          {!transferred && r.status === "Đã xác nhận" && (
            <button type="button" onClick={() => run("dispatch")}>
              Bắt đầu giao
            </button>
          )}
          {!transferred &&
            r.status !== "Đã giao" &&
            button("Lập phiếu giao", "ship")}
          {r.shipments?.map((s, i) => (
            <p key={i}>
              {vi(s.date)} · {r.lines?.[s.index].sku} · {num(s.qty)}
            </p>
          ))}
        </>
      ) : section === "Thanh toán" ? (
        <>
          <Facts
            items={[
              ["Đã thu", cash(paid(r))],
              ["Còn phải thu", cash(debt(r))],
            ]}
          />
          {dues(r).map((s, i) => (
            <p key={i}>
              Hạn {vi(s.date)} · {cash(s.amount)}{" "}
              {s.date < m.today ? " · Quá hạn" : ""}
            </p>
          ))}
          {transferred && (
            <p>
              Doanh số vẫn tính cho {r.rep}. Bạn có thể theo dõi các khoản thu
              của khách.
            </p>
          )}
          {canCollect && (
            <div className="sx-line">
              {button("Lập lịch thu", "plan")}
              {button("Ghi khoản thu", "receive")}
            </div>
          )}
          {r.payments?.map((s, i) => (
            <div key={i} className="section-title">
              <span>
                {vi(s.date)} · {cash(s.amount)}
              </span>
              {s.void ? (
                <p>Đã hủy · {s.void}</p>
              ) : (
                m.leader && (
                  <button
                    type="button"
                    onClick={() => m.set({ op: "void", index: String(i) })}
                  >
                    Hủy khoản thu
                  </button>
                )
              )}
            </div>
          ))}
        </>
      ) : (
        <>
          <h3>
            {r.recognition || "Chưa đề nghị"} · {cash(total(r))} gồm VAT
          </h3>
          {r.recorded ? (
            <p>
              Ngày ghi {vi(r.recorded)} · Đã khóa dòng hàng, giá và người phụ
              trách.
            </p>
          ) : transferred ? (
            <p>Đơn thuộc lịch sử bàn giao.</p>
          ) : r.recognition !== "Đề nghị ghi" ? (
            <button type="button" onClick={() => run("request")}>
              Đề nghị ghi doanh số
            </button>
          ) : m.leader && m.role !== r.creator && m.role !== r.requested ? (
            <div className="sx-line">
              <button type="button" onClick={() => run("record")}>
                Duyệt ghi doanh số
              </button>
              {button("Trả lại", "return")}
            </div>
          ) : (
            <p>Chờ người quản lý khác người lập và người đề nghị duyệt.</p>
          )}
          {r.reason && <p>{r.reason}</p>}
        </>
      )}
    </Dialog>
  );
}
export function Orders() {
  const m = useSales(),
    p = m.params,
    all = m.rows("order").reverse(),
    r = m.db[p.view];
  const rows = all.filter(
    (o) =>
      (!p.fromDate || o.date >= p.fromDate) &&
      (!p.toDate || o.date <= p.toDate),
  );
  const alert = (o: Row) =>
    [
      o.status === "Đã giao" && debt(o) > 0 && "Đã giao chưa thu đủ",
      o.status === "Đã giao" && !o.recorded && "Đã giao chưa ghi",
      o.status === "Nháp" && days(o.date, m.today) > 3 && "Nháp quá 3 ngày",
      dues(o).some(
        (d) => days(m.today, d.date) >= 0 && days(m.today, d.date) <= 3,
      ) && "Hạn thu trong 3 ngày",
      dues(o).some((d) => d.date < m.today) && "Quá hạn",
    ]
      .filter(Boolean)
      .join(" · ");
  const outstanding = rows.filter((x) => debt(x) > 0);
  const metrics: KPI[] = [
    ["Đơn xác nhận", rows.filter(confirmed).length, confirmed],
    [
      "Đang giao",
      rows.filter((o) => confirmed(o) && o.status !== "Đã giao").length,
      (o) => confirmed(o) && o.status !== "Đã giao",
    ],
    ["Còn phải thu", short(sum(outstanding, debt)), (o) => debt(o) > 0],
    [
      "Chờ ghi",
      rows.filter((x) => x.recognition === "Đề nghị ghi").length,
      (x) => x.recognition === "Đề nghị ghi",
    ],
  ];
  return (
    <>
      <Grid
        title="Đơn hàng bán"
        rows={rows}
        metrics={metrics}
        tools={<NewButton label="Tạo đơn hàng" />}
        cols={[
          ["Mã đơn", (o) => o.id],
          ["Khách hàng", (o) => o.name],
          ["Ngày đặt", (o) => o.date, (o) => vi(o.date)],
          ["Giá trị gồm VAT", total, (o) => cash(total(o))],
          ["Đã thu", (o) => paid(o), (o) => cash(paid(o))],
          ["Còn nợ", debt, (o) => cash(debt(o))],
          ["Giao hàng", (o) => o.status],
          ["Doanh số", (o) => o.recognition || "Chưa đề nghị"],
          ["Cảnh báo", alert],
        ]}
        filters={[
          ["Trạng thái", (o) => o.status],
          ["Nhân viên", (o) => o.rep],
          ["Cảnh báo", alert],
        ]}
      />
      {p.view === "new" ||
      (p.edit &&
        r?.kind === "order" &&
        ["Nháp", "Trả lại"].includes(r.status)) ? (
        <DocumentForm order r={r} />
      ) : r?.kind === "order" ? (
        <Detail row={r} />
      ) : p.view && !/^[\da-f]{8}-/.test(p.view) ? (
        <Missing />
      ) : null}
    </>
  );
}
