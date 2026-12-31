import { RecordDialog } from "./record/RecordDialog";
import { QuoteOverview } from "./record/RecordOverviews";
import {
  Activities,
  Notes,
  activityTab,
  noteTab,
  recordCounts,
} from "./record/RecordTabs";
import {
  ApprovalSteps,
  LinkedOrders,
  Versions,
  quoteTabs,
} from "./record/QuoteTabs";
import { useSales } from "./useSales";
import { PrintQuote } from "./PrintOrder";
import {
  Grid,
  Facts,
  Timeline,
  NewButton,
  Missing,
  Tabs,
  type KPI,
} from "./SalesUI";
import { Reason } from "./People";
import { DocumentForm } from "./DocumentForm";
import { ImportButton } from "./ImportButton";
import { titles } from "../../lib/group/model";
import {
  quantity,
  totals,
  vi,
  num,
  cash,
  total,
} from "../../lib/crm/sales-calc";
import { type Row, type Line } from "../../lib/crm/sales-model";
import { latest } from "../../lib/crm/sales-store";
import { activeOrder, stoppedSku } from "../../lib/crm/sales-links";
import { RecordLink, RelatedActivities } from "./RecordLink";
import { MoreFacts } from "../../shared/record/RecordFields";
export function Amounts({
  lines,
  discount,
}: {
  lines: Line[];
  discount?: number;
}) {
  const x = totals(lines, discount);
  return (
    <Facts
      items={[
        ["Tiền hàng", cash(x.catalog)],
        ["Giảm theo chính sách", cash(x.policy)],
        ["Chiết khấu thêm", cash(x.extra) + " · " + num(x.rate) + "%"],
        ["Trước thuế", cash(x.net)],
        ["VAT", cash(x.tax)],
        [
          "Tổng gồm VAT",
          <strong className="amount" key="vat">
            {cash(x.amount)}
          </strong>,
        ],
      ]}
    />
  );
}
export function PrintBody({ r }: { r: Row }) {
  const m = useSales();
  return (
    <section className="sx-document sx-stack">
      <h3>
        {m.db.settings?.company?.name || "VinaKIN Group"} ·{" "}
        {r.kind === "order" ? "Xác nhận đơn hàng" : "Báo giá"} {r.id}
      </h3>
      <p>
        <RecordLink id={r.customer} /> · {vi(r.date)}
        {r.until ? " · Hiệu lực đến " + vi(r.until) : ""}
      </p>
      {r.address && (
        <p>
          {r.receiver} · {r.address}
        </p>
      )}
      {r.lines?.map((l, i) => (
        <div key={i} className="sx-event">
          <b>
            {l.sku} · {m.db[l.sku].name} · {m.db[l.sku].color}
            {l.gift ? " · Hàng tặng" : ""}
          </b>
          <span>
            {l.width ? l.width + " × " + l.height + " mm · " : ""}
            {num(quantity(l))} {m.db[l.sku].unit} × {cash(l.gift ? 0 : l.price)}
            {l.gift ? "" : " · CK " + l.discount + "%"} · VAT {l.vat}%
          </span>
          {l.note && <small>{l.note}</small>}
        </div>
      ))}
      <Amounts lines={r.lines ?? []} discount={r.discount} />
      {!!r.freightFee && (
        <p>
          Cước vận chuyển {cash(r.freightFee)}
          {r.freight ? " · " + r.freight : ""}. Chưa cộng vào tổng.
        </p>
      )}
      <p>{r.note}</p>
      <div className="sx-print">Dữ liệu giả định</div>
    </section>
  );
}
export function Approval({ r }: { r: Row }) {
  const m = useSales(),
    next = r.approval?.[r.approved?.length ?? 0];
  if (m.role !== "director" && r.status === "Nháp" && !r.quote)
    return (
      <button
        type="button"
        className="customer-button primary"
        onClick={() =>
          m.run({ id: r.id, action: "submit" }, "Đã kiểm tra ngưỡng duyệt.")
        }
      >
        Trình duyệt
      </button>
    );
  if (r.status !== "Chờ duyệt" || !next) return null;
  return (
    <section className="sx-stack">
      <b>
        Chờ {titles[next]} · Đã qua {r.approved?.length ?? 0} cấp
      </b>
      {r.creator === next || r.sender === next ? (
        <p className="red">Không được tự duyệt. Cần người khác lập và trình.</p>
      ) : (
        m.role === next && (
          <div className="sx-line">
            <button type="button" onClick={() => m.set({ op: "reject" })}>
              Trả lại
            </button>
            <button
              type="button"
              className="customer-button primary"
              onClick={() =>
                m.run(
                  { id: r.id, action: "approve" },
                  "Đã duyệt cấp " + titles[next],
                )
              }
            >
              Duyệt
            </button>
          </div>
        )
      )}
    </section>
  );
}
export function Quotes() {
  const m = useSales(),
    p = m.params,
    rows = m.rows("quote").reverse(),
    cur = m.db[p.view],
    r = cur?.kind === "quote" ? cur : undefined;
  const state = (x: Row) =>
    !latest(m.db, x)
      ? "Bản cũ"
      : x.until! < m.today && x.status !== "Đồng ý" && x.status !== "Từ chối"
        ? "Hết hiệu lực"
        : x.status;
  const stat = (s: string): KPI => [
    s === "Đã gửi" ? "Đã gửi còn hạn" : s,
    rows.filter((x) => state(x) === s).length,
    (x) => state(x) === s,
  ];
  const versions = rows.filter((x) => x.series === r?.series);
  const deal = r?.deal ? m.db[r.deal] : undefined;
  const linked = r && activeOrder(m.db, r);
  const stopped = r && stoppedSku(m.db, r.lines);
  const closed = !!r?.deal && deal?.status !== "Đang mở";
  const actions = r && (
    <>
      {m.role !== "director" && (
        <>
          {["Nháp", "Trả lại"].includes(r.status) && (
            <button type="button" onClick={() => m.set({ edit: "1" })}>
              Sửa
            </button>
          )}
          <button
            type="button"
            onClick={() => m.set({ view: "new", copy: r.id })}
          >
            Nhân bản
          </button>
          {!linked &&
            !closed &&
            ["Đã gửi", "Đã duyệt", "Đồng ý", "Từ chối"].includes(r.status) && (
              <button
                type="button"
                onClick={() => {
                  if (m.run({ action: "version", id: r.id }))
                    m.set({
                      view: r.series + "~" + (versions.length + 1),
                      edit: "1",
                    });
                }}
              >
                Tạo phiên bản
              </button>
            )}
        </>
      )}
      <button type="button" onClick={() => m.set({ op: "print" })}>
        In báo giá
      </button>
    </>
  );
  return (
    <>
      <Grid
        own="quote"
        title="Danh sách báo giá"
        rows={rows}
        metrics={[
          stat("Nháp"),
          stat("Chờ duyệt"),
          stat("Đã gửi"),
          stat("Đồng ý"),
        ]}
        tools={
          <>
            {m.role !== "director" && (
              <>
                <ImportButton kind="quote" />
                <NewButton label="Lập báo giá" />
              </>
            )}
          </>
        }
        cols={[
          ["Mã báo giá", (x) => x.id],
          ["Khách hàng", (x) => m.db[x.customer!]?.name ?? ""],
          ["Tổng gồm VAT", total, (x) => cash(total(x))],
          ["Trạng thái", state],
          ["Hiệu lực", (x) => x.until ?? "", (x) => vi(x.until)],
          ["Phụ trách", (x) => x.rep],
        ]}
        filters={[
          ["Trạng thái", state],
          ["Nhân viên", (x) => x.rep],
        ]}
      />
      {m.role === "director" && (p.view === "new" || p.edit) ? (
        <p role="alert">Chỉ Sale hoặc QLKD được lập, sửa báo giá.</p>
      ) : p.view === "new" || (p.edit && r) ? (
        <DocumentForm r={r} />
      ) : r && p.op === "reject" ? (
        <Reason row={r} action="reject" title="Trả lại báo giá" />
      ) : r && p.op === "print" ? (
        <PrintQuote row={r} />
      ) : r ? (
        <RecordDialog row={r} title={r.id + " · " + state(r)} bar={actions}>
          <Tabs
            names={[
              "Chi tiết",
              quoteTabs.versions,
              quoteTabs.approval,
              quoteTabs.orders,
              activityTab,
              noteTab,
              "Lịch sử",
            ]}
            param="section"
            counts={{
              ...recordCounts(m, r),
              [quoteTabs.versions]: versions.length,
              [quoteTabs.orders]: m
                .rows("order")
                .filter((o) => versions.some((v) => v.id === o.quote)).length,
            }}
          />
          {p.section === quoteTabs.versions ? (
            <Versions key={r.id} row={r} versions={versions} state={state} />
          ) : p.section === "Lịch sử" ? (
            <Timeline id={r.id} />
          ) : p.section === noteTab ? (
            <Notes row={r} />
          ) : p.section === activityTab ? (
            <Activities row={r} />
          ) : p.section === quoteTabs.approval ? (
            <>
              <ApprovalSteps row={r} />
              <Approval r={r} />
            </>
          ) : p.section === quoteTabs.orders ? (
            <LinkedOrders versions={versions} />
          ) : (
            <QuoteOverview r={r}>
              <Approval r={r} />
              {m.role !== "director" && state(r) === "Đã duyệt" && (
                <button
                  type="button"
                  onClick={() =>
                    m.run(
                      { id: r.id, action: "send" },
                      "Đã đánh dấu gửi. Không gửi ra ngoài.",
                    )
                  }
                >
                  Đánh dấu đã gửi · Không gửi ra ngoài
                </button>
              )}
              {m.role !== "director" && !closed && state(r) === "Đã gửi" && (
                <div className="sx-line">
                  <button
                    type="button"
                    onClick={() => m.run({ id: r.id, action: "agree" })}
                  >
                    Khách đồng ý
                  </button>
                  <button
                    type="button"
                    onClick={() => m.run({ id: r.id, action: "decline" })}
                  >
                    Khách từ chối
                  </button>
                </div>
              )}
              {linked && (
                <p>
                  Đã có đơn <RecordLink id={linked.id} /> · Không thể tạo phiên
                  bản mới.
                </p>
              )}
              {state(r) === "Đồng ý" &&
                !closed &&
                deal?.step === 7 &&
                r.until! >= m.today && (
                  <button
                    type="button"
                    onClick={() =>
                      m.run(
                        { id: deal.id, action: "move", step: 8 },
                        "Đã chuyển cơ hội sang bước 8.",
                      )
                    }
                  >
                    Chuyển bước 8
                  </button>
                )}
              {m.role !== "director" &&
                state(r) === "Đồng ý" &&
                !linked &&
                !closed &&
                r.until! >= m.today &&
                (stopped ? (
                  <p className="red" role="alert">
                    Mã {stopped} đã ngừng bán. Cần thay mã trên phiên bản báo
                    giá mới trước khi lập đơn.
                  </p>
                ) : (
                  <a
                    className="sx-link"
                    href={m.href("crm-orders", { view: "new", from: r.id })}
                  >
                    Tạo đơn hàng
                  </a>
                ))}
              {r.deal && (
                <RecordLink id={r.deal} label={"Về cơ hội " + r.deal} />
              )}
              <RelatedActivities row={r} />
              {r.reason && <p>{r.reason}</p>}
              <PrintBody r={r} />
              <MoreFacts
                row={r}
                skip={["customer", "deal", "until", "address", "note"]}
              />
            </QuoteOverview>
          )}
        </RecordDialog>
      ) : p.view && !/^[\da-f]{8}-/.test(p.view) ? (
        <Missing />
      ) : null}
    </>
  );
}
