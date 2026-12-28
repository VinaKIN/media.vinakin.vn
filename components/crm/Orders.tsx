import { ProjectLabor } from "./FieldAvailability";
import { boardOf } from "../../lib/crm/workspace";
import { useSales } from "./useSales";
import { OrderSupply } from "./web/OrderSupply";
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
import { MoreFacts } from "../../shared/record/RecordFields";
import { Approval, PrintBody } from "./Quotes";
import { DocumentForm } from "./DocumentForm";
import { ImportButton } from "./ImportButton";
import { PrintOrder } from "./PrintOrder";
import { Reason } from "./People";
import { AfterForm } from "./after/AfterForm";
import {
  AfterDetail,
  AfterList,
  docOf,
  OrderDocuments,
  OrderProgress,
  OrderTabs,
  ServiceSettings,
} from "./after/AfterSales";
import { RecordDialog } from "./record/RecordDialog";
import { OrderOverview } from "./record/RecordOverviews";
import {
  Activities,
  Notes,
  activityTab,
  noteTab,
  recordCounts,
} from "./record/RecordTabs";
import { RecordLink, RelatedActivities } from "./RecordLink";
import { Credit } from "./SalesChecks";
import {
  accountant,
  claimed,
  askingRelease,
  creditStatus,
  released,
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
  deliveries,
  dues,
  overpaid,
  returned,
  saleEntries,
  saleValue,
} from "../../lib/crm/sales-calc";
import { type Row } from "../../lib/crm/sales-model";
import {
  canEdit,
  docTabs,
  documentsOf,
  isDoc,
  orderTab,
} from "../../lib/crm/after-view";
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
  // Accounting books receipts and settles what sellers report (Q62).
  const books = m.role === accountant,
    waiting = claimed(r),
    asking = askingRelease(r),
    canCollect = active && debt(r) > (books ? 0 : waiting);
  const stopped = !active && r.status !== "Đã hủy" && stoppedSku(m.db, r.lines);
  if (p.op === "print") return <PrintOrder row={r} />;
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
      (books && p.op === "returnReceipt") ||
      (books && p.op === "holdRelease") ||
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
              : p.op === "returnReceipt"
                ? "Trả lại khoản thu"
                : p.op === "holdRelease"
                  ? "Trả lại đề nghị xuất kho"
                  : "Trả lại"
        }
      />
    );
  if (
    (!transferred && released(r) && p.op === "ship") ||
    (canCollect && (p.op === "receive" || p.op === "plan"))
  ) {
    const action = p.op;
    return (
      <Dialog
        title={
          action === "ship"
            ? "Phiếu giao hàng"
            : action === "receive"
              ? books
                ? "Ghi khoản thu"
                : "Báo đã thu"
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
              reason: read(f, "proof"),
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
            {action === "receive" && !books && (
              <>
                <Field
                  name="proof"
                  label="Chứng từ (mã giao dịch, số phiếu thu)"
                  required
                />
                <p>Công nợ chỉ giảm khi Kế toán xác nhận tiền đã vào.</p>
              </>
            )}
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
    <RecordDialog
      row={r}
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
            <button type="button" onClick={() => m.set({ op: "print" })}>
              In chứng từ
            </button>
          )}
        </>
      }
    >
      <OrderProgress row={r} />
      <Tabs
        names={[
          "Chi tiết",
          "Giao hàng",
          "Thu & hoàn tiền",
          "Doanh số",
          "Sau bán",
          activityTab,
          noteTab,
          "Lịch sử",
        ]}
        param="section"
        counts={{
          ...recordCounts(m, r),
          "Sau bán": documentsOf(m.db, r.id).length,
        }}
      />
      {stopped && (
        <p className="red" role="alert">
          Mã {stopped} đã ngừng bán. Không thể xác nhận đơn này.
        </p>
      )}
      {section === "Chi tiết" ? (
        <OrderOverview r={r}>
          <Approval r={r} />
          <Credit row={r} />
          {m.leader && <ProjectLabor order={r.id} />}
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
              ["Liên hệ đặt hàng", m.db[r.contact ?? ""]?.name],
              ["Điện thoại người nhận", r.phone],
              ["Điều khoản", r.terms],
              ["Hình thức giao", r.delivery],
              ["Cước vận chuyển", r.freight],
              ["Tên trên hóa đơn", r.billing],
              ["Ghi chú nội bộ", r.inside],
              ["Đã thu", cash(paid(r))],
              ["Còn nợ", cash(debt(r))],
              ["Lý do", r.reason],
            ]}
          />
          <MoreFacts
            row={r}
            skip={[
              "customer",
              "quote",
              "deal",
              "warehouse",
              "due",
              "contact",
              "phone",
              "receiver",
              "address",
              "terms",
              "delivery",
              "freight",
              "billing",
              "inside",
              "note",
            ]}
          />
          <OrderSupply row={r} />
        </OrderOverview>
      ) : section === "Lịch sử" ? (
        <Timeline id={r.id} />
      ) : section === activityTab ? (
        <Activities row={r} />
      ) : section === noteTab ? (
        <Notes row={r} />
      ) : !active ? (
        <p>Đơn cần được xác nhận để thực hiện nghiệp vụ này.</p>
      ) : section === "Sau bán" ? (
        <OrderDocuments row={r} />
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
          {!released(r) && (
            <section className="sx-stack sx-box">
              <b>
                Xuất kho · {r.release?.state ?? "Chưa đề nghị"}
                {r.release?.reason ? " · " + r.release.reason : ""}
              </b>
              {asking && <Credit row={r} />}
              {transferred ? null : !asking ? (
                books ? (
                  <p>Kinh doanh đề nghị xuất kho trước, Kế toán duyệt sau.</p>
                ) : (
                  <button type="button" onClick={() => run("askRelease")}>
                    Đề nghị xuất kho
                  </button>
                )
              ) : books ? (
                <>
                  <div className="sx-line">
                    <button
                      type="button"
                      disabled={creditStatus(m.db, r, m.today).pending}
                      onClick={() => run("release")}
                    >
                      Duyệt xuất kho
                    </button>
                    {button("Trả lại", "holdRelease")}
                  </div>
                  <p>Giám đốc đang duyệt thay Kế toán.</p>
                </>
              ) : (
                <p>Chờ Kế toán kiểm công nợ rồi duyệt xuất kho.</p>
              )}
            </section>
          )}
          {!transferred && released(r) && r.status === "Đã xác nhận" && (
            <button type="button" onClick={() => run("dispatch")}>
              Bắt đầu giao
            </button>
          )}
          {!transferred &&
            released(r) &&
            r.status !== "Đã giao" &&
            button("Lập phiếu giao", "ship")}
          {deliveries(r).map((s, i) => (
            <p key={i}>
              <b>{s.code}</b> · {vi(s.date)} · {r.lines?.[s.index].sku} ·{" "}
              {num(s.qty)} {m.db[r.lines?.[s.index].sku ?? ""]?.unit}
            </p>
          ))}
        </>
      ) : section === "Thu & hoàn tiền" ? (
        <>
          <Facts
            items={[
              ["Giá trị đơn gồm VAT", cash(total(r))],
              ["Hàng trả đã duyệt", cash(returned(r))],
              ["Đã thu, đã trừ hoàn tiền", cash(paid(r))],
              ["Còn phải thu", cash(debt(r))],
              ...(waiting
                ? ([["Chờ Kế toán xác nhận", cash(waiting)]] as [
                    string,
                    string,
                  ][])
                : []),
              ["Thu thừa", cash(overpaid(r))],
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
              {button(books ? "Ghi khoản thu" : "Báo đã thu", "receive")}
            </div>
          )}
          {r.claims?.map((s, i) =>
            // A settled report already shows as a receipt below.
            s.state === "Đã xác nhận" ? null : (
              <div key={"c" + i} className="section-title">
                <span>
                  {vi(s.date)} · Báo thu {cash(s.amount)} · {s.proof} ·{" "}
                  <b className={s.state === "Trả lại" ? "red" : "gold"}>
                    {s.state}
                  </b>
                  {s.reason ? " · " + s.reason : ""}
                </span>
                {books && s.state === "Chờ Kế toán" && (
                  <span className="sx-line">
                    <button
                      type="button"
                      onClick={() =>
                        m.run({ id, action: "clearReceipt", index: i })
                      }
                    >
                      Xác nhận tiền đã vào
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        m.set({ op: "returnReceipt", index: String(i) })
                      }
                    >
                      Trả lại
                    </button>
                  </span>
                )}
              </div>
            ),
          )}
          {books && !!waiting && <p>Giám đốc đang xác nhận thay Kế toán.</p>}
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
          {r.refunds?.map((s) => (
            <p key={s.id}>
              {vi(s.date)} · Hoàn {cash(s.amount)} · {s.id}
            </p>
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
              trách. Doanh số sau hàng trả: {cash(saleValue(r))}.
            </p>
          ) : transferred ? (
            <p>Đơn thuộc lịch sử bàn giao.</p>
          ) : r.status !== "Đã giao" ? (
            <p>Đơn giao đủ mới đề nghị ghi doanh số.</p>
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
          {saleEntries(r).length > 1 &&
            saleEntries(r).map((e, i) => (
              <p key={i}>
                {vi(e.date)} · {i ? "Hàng trả" : "Ghi doanh số"} ·{" "}
                {cash(e.amount)}
              </p>
            ))}
          {r.reason && <p>{r.reason}</p>}
        </>
      )}
    </RecordDialog>
  );
}
export function Orders() {
  const m = useSales(),
    p = m.params,
    all = m.rows("order").reverse(),
    r = m.db[p.view];
  const { from, to } = boardOf(m.db, m.role, m.today, p);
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
    [
      "Đơn xác nhận",
      rows.filter(confirmed).length,
      confirmed,
      "Trong " +
        rows.length +
        " đơn · " +
        (p.fromDate || p.toDate ? "Theo kỳ" : "Toàn bộ"),
    ],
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
  const tab = docTabs.find(([name]) => name === p.tab)?.[0],
    creating = p.view === "new" ? docOf(p.op) : undefined;
  const list = tab ? (
    <AfterList tab={tab} />
  ) : (
    <Grid
      own="order"
      title="Đơn hàng bán"
      rows={rows}
      before={
        <>
          <OrderTabs current={orderTab} />
          <select
            aria-label="Phạm vi ngày đặt đơn"
            className="vg-period"
            value={
              p.fromDate || p.toDate
                ? p.fromDate === from && p.toDate === to
                  ? "period"
                  : "custom"
                : "all"
            }
            onChange={(e) =>
              m.set({
                fromDate: e.target.value === "period" ? from : "",
                toDate: e.target.value === "period" ? to : "",
                page: "",
                metric: "",
              })
            }
          >
            <option value="all">Tất cả ngày đặt</option>
            <option value="period">
              Ngày đặt {vi(from)} – {vi(to)}
            </option>
            {(p.fromDate || p.toDate) && (
              <option disabled value="custom">
                {p.fromDate ? vi(p.fromDate) : "Đầu kỳ"} –{" "}
                {p.toDate ? vi(p.toDate) : "Cuối kỳ"}
              </option>
            )}
          </select>
        </>
      }
      metrics={metrics}
      tools={
        <>
          <ImportButton kind="order" />
          <NewButton label="Tạo đơn hàng" />
        </>
      }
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
  );
  return (
    <>
      {list}
      {creating ? (
        <AfterForm key={creating} kind={creating} />
      ) : p.op === "service" && m.leader ? (
        <ServiceSettings />
      ) : isDoc(r?.kind) ? (
        p.edit && canEdit(r, m.role) ? (
          <AfterForm key={r.id} kind={r.kind} row={r} />
        ) : (
          <AfterDetail row={r} />
        )
      ) : p.view === "new" ||
        (p.edit &&
          r?.kind === "order" &&
          ["Nháp", "Trả lại"].includes(r.status)) ? (
        <DocumentForm order r={r?.kind === "order" ? r : undefined} />
      ) : r?.kind === "order" ? (
        <Detail row={r} />
      ) : p.view && !/^[\da-f]{8}-/.test(p.view) ? (
        <Missing />
      ) : null}
    </>
  );
}
