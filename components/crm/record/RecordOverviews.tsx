import { MoreFacts } from "../../../shared/record/RecordFields";
import { type ReactNode } from "react";
import { Mark } from "../Mark";
import { useSales } from "../useSales";
import { DealFacts } from "./DealTabs";
import { Journey } from "./Journey";
import { Facts } from "../SalesUI";
import { type Row } from "../../../lib/crm/sales-model";
import {
  cash,
  confirmed,
  num,
  quantity,
  resolveCustomer,
  short,
  total,
  totals,
  vi,
} from "../../../lib/crm/sales-calc";
import { figuresOf, recordsOf } from "../../../lib/crm/customer-360";
import {
  contactFigures,
  dealFigures,
  orderFigures,
  quoteFigures,
} from "../../../lib/crm/record-figures";
import {
  CustomerTiles,
  DebtWarning,
  Feed,
  RecentOrders,
  Rhythm,
  Tile,
  YearSales,
} from "./CustomerOverview";
import { MiniTable, Status } from "./CustomerTabs";

type Model = ReturnType<typeof useSales>;
export const clientOf = (m: Model, r: Row): Row | undefined =>
  m.db[resolveCustomer(m.db, r.customer ?? "")];

const percent = (share: number) => num(Math.round(share * 100)) + "%";

// Orders and debt are kept per company; every other page has to say so.
export function CompanyFigures({ r, full }: { r: Row; full?: boolean }) {
  const m = useSales(),
    client = clientOf(m, r);
  if (!client)
    return <p>Khách hàng của hồ sơ này nằm ngoài phạm vi phụ trách.</p>;
  const f = figuresOf(m.db, client, m.today);
  return (
    <>
      <section>
        <div className="section-title">
          <h3>
            <Mark of="Số liệu của" />
            Số liệu của {client.name}
          </h3>
          <a
            className="cx-go"
            href={m.href("crm-customers", { view: client.id, full: "1" })}
          >
            Mở hồ sơ khách hàng
          </a>
        </div>
        <DebtWarning r={client} />
        <CustomerTiles r={client} />
      </section>
      {full && (
        <>
          <section>
            <h3>
              <Mark of="Nhịp mua" />
              Nhịp mua
            </h3>
            <Rhythm f={f} />
          </section>
          <YearSales f={f} />
          <RecentOrders r={client} />
        </>
      )}
    </>
  );
}

export function ContactOverview({ r }: { r: Row }) {
  const m = useSales(),
    f = contactFigures(m.db, r, m.today),
    client = clientOf(m, r),
    peers = client
      ? recordsOf(m.db, client, "contact").filter((x) => x.id !== r.id)
      : [];
  return (
    <div className="cx-overview">
      <div className="cx-main">
        <p className="cx-contact">
          {[r.job, r.phone, r.email, r.channel && "Ưu tiên " + r.channel]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <CompanyFigures r={r} full />
        <section>
          <h3>
            <Mark of="Liên lạc với" />
            Liên lạc với {r.name}
          </h3>
          <div className="cx-tiles">
            <Tile label="Cuộc gọi" value={num(f.calls)}>
              Đã ghi với người này
            </Tile>
            <Tile label="Lịch hẹn" value={num(f.meets)}>
              Đã ghi với người này
            </Tile>
            <Tile
              label="Liên lạc gần nhất"
              value={f.last ? vi(f.last.date) : "Chưa có"}
            >
              {f.last
                ? f.idle
                  ? num(f.idle) + " ngày trước"
                  : "Hôm nay"
                : "Chưa ghi lần liên lạc nào"}
            </Tile>
            <Tile
              label="Việc sắp tới"
              value={f.next ? vi(f.next.date) : "Chưa có"}
              tone={f.late ? "red" : undefined}
            >
              {f.next
                ? (f.late ? "Quá hạn · " : "") + f.next.group
                : "Đặt lịch bằng nút Lịch hẹn"}
            </Tile>
          </div>
        </section>
        {!!peers.length && (
          <section>
            <h3>
              <Mark of="Người liên hệ khác của" />
              Người liên hệ khác của {client!.name}
            </h3>
            <MiniTable
              title="Người liên hệ khác"
              head={["Họ tên", "Vai trò", "Điện thoại"]}
              empty=""
              rows={peers.map((x) => ({
                key: x.id,
                cells: [
                  <a key="p" href={m.href("crm-contacts", { view: x.id })}>
                    {x.name}
                  </a>,
                  x.job || "—",
                  x.phone || "—",
                ],
              }))}
            />
          </section>
        )}
      </div>
      <Feed r={r} client={client} />
    </div>
  );
}

export function ContactInfo({ r }: { r: Row }) {
  const m = useSales(),
    client = clientOf(m, r);
  return (
    <div className="cx-info">
      <section>
        <h3>Cá nhân</h3>
        <Facts
          items={[
            ["Mã liên hệ", r.id],
            ["Họ tên", r.name],
            ["Chức danh", r.job],
            ["Sinh nhật", r.birthday],
            ["Liên hệ chính", r.main ? "Có" : "Không"],
          ]}
        />
      </section>
      <section>
        <h3>Liên lạc</h3>
        <Facts
          items={[
            ["Điện thoại", r.phone],
            ["Email", r.email],
            ["Kênh ưu tiên", r.channel],
          ]}
        />
      </section>
      <section>
        <h3>Công ty</h3>
        <Facts
          items={[
            [
              "Khách hàng",
              client && (
                <a href={m.href("crm-customers", { view: client.id })}>
                  {client.name} · {client.id}
                </a>
              ),
            ],
            ["Ngành nghề", client?.industry],
            ["Phân nhóm", client?.group],
            ["Địa chỉ", client?.address],
          ]}
        />
      </section>
      <section>
        <h3>Quản lý</h3>
        <Facts
          items={[
            ["Phụ trách", r.rep || "Chưa giao"],
            ["Tình trạng", r.active ? "Theo dõi" : "Ngừng theo dõi"],
            ["Ngày tạo", vi(r.date)],
            ["Ghi chú", r.note],
          ]}
        />
      </section>
      <MoreFacts
        row={r}
        skip={[
          "name",
          "job",
          "birthday",
          "main",
          "phone",
          "email",
          "channel",
          "customer",
          "rep",
          "note",
        ]}
      />
    </div>
  );
}

function Goods({ r }: { r: Row }) {
  const m = useSales(),
    money = totals(r.lines ?? [], r.discount);
  return (
    <section>
      <h3>
        <Mark of="Hàng hóa quan tâm" />
        Hàng hóa quan tâm
      </h3>
      <MiniTable
        title="Hàng hóa quan tâm"
        head={["Hàng", "#Số lượng", "#Đơn giá", "#Thành tiền"]}
        empty="Chưa có dòng hàng. Bấm Sửa để thêm hàng khách quan tâm."
        rows={(r.lines ?? []).map((l, i) => ({
          key: l.sku + i,
          cells: [
            <a key="p" href={m.href("crm-products", { view: l.sku })}>
              {m.db[l.sku]?.name ?? l.sku} · {l.sku}
            </a>,
            num(quantity(l)) + " " + (m.db[l.sku]?.unit ?? ""),
            cash(l.price),
            cash(money.breakdown[i].amount),
          ],
        }))}
      />
    </section>
  );
}

export function DealOverview({
  r,
  quotes,
  orders,
  action,
}: {
  r: Row;
  quotes: Row[];
  orders: Row[];
  action: ReactNode;
}) {
  const m = useSales(),
    f = dealFigures(m.db, r, m.today);
  const papers = [
    ...quotes.map((x) => ({ x, slug: "crm-quotes" as const, type: "Báo giá" })),
    ...orders.map((x) => ({
      x,
      slug: "crm-orders" as const,
      type: "Đơn hàng",
    })),
  ];
  return (
    <div className="cx-overview">
      <Journey key={r.id} row={r} />
      <div className="cx-main">
        <section>
          <div className="cx-tiles">
            <Tile label="Giá trị" value={short(f.value)}>
              Gồm VAT
            </Tile>
            <Tile
              label="Xác suất thành công"
              value={f.open ? f.odds + "%" : "—"}
            >
              {f.open ? "Dự báo " + short(f.forecast) : "Cơ hội đã đóng"}
            </Tile>
            <Tile
              label="Ở bước này"
              value={f.open ? num(f.waited) + " ngày" : "—"}
              tone={f.slow ? "red" : undefined}
            >
              {!f.open
                ? "Cơ hội đã đóng"
                : f.limit
                  ? (f.slow ? "Quá mức " : "Mức cho phép ") + f.limit + " ngày"
                  : "Từ " + vi(r.entered ?? r.date)}
            </Tile>
            <Tile
              label="Dự kiến chốt"
              value={r.due ? vi(r.due) : "Chưa nhập"}
              tone={f.late ? "red" : undefined}
            >
              {f.late
                ? "Đã quá hẹn"
                : r.next
                  ? "Hẹn " + vi(r.next)
                  : r.rep || "Chưa giao"}
            </Tile>
          </div>
        </section>
        <section>
          <h3>Việc tiếp theo</h3>
          <div className="cx-next">{action}</div>
          <DealFacts row={r} />
        </section>
        <Goods r={r} />
        <section>
          <h3>
            <Mark of="Báo giá và đơn hàng" />
            Báo giá và đơn hàng
          </h3>
          <MiniTable
            title="Báo giá và đơn hàng"
            head={["Mã", "Loại", "Ngày", "#Giá trị", "Trạng thái"]}
            empty="Chưa có báo giá hay đơn hàng từ cơ hội này."
            rows={papers.map(({ x, slug, type }) => ({
              key: x.id,
              cells: [
                <a key="p" href={m.href(slug, { view: x.id })}>
                  {x.id}
                </a>,
                type,
                vi(x.date),
                cash(total(x)),
                <Status key="s" value={x.status} />,
              ],
            }))}
          />
        </section>
        <CompanyFigures r={r} />
        <section>
          <h3>
            <Mark of="Trao đổi với khách" />
            Trao đổi với khách
          </h3>
          <Facts
            items={[
              ["Nhu cầu", r.note],
              ["Kết quả kiểm tra", r.verification],
              ["Phương án", r.proposal],
              ["Phản hồi", r.feedback],
              ["Lý do", r.reason],
            ]}
          />
        </section>
        <MoreFacts
          row={r}
          skip={[
            "name",
            "customer",
            "rep",
            "step",
            "amount",
            "due",
            "next",
            "note",
            "verification",
            "proposal",
            "feedback",
          ]}
        />
      </div>
      <Feed r={r} client={clientOf(m, r)} />
    </div>
  );
}

export function QuoteOverview({
  r,
  children,
}: {
  r: Row;
  children: ReactNode;
}) {
  const m = useSales(),
    f = quoteFigures(m.db, r, m.today),
    closed = ["Đồng ý", "Từ chối"].includes(r.status);
  return (
    <div className="cx-overview">
      <div className="cx-main">
        <div className="cx-tiles">
          <Tile label="Tổng gồm VAT" value={short(f.value)}>
            {f.change === undefined
              ? "Bản đầu tiên"
              : f.change
                ? (f.change > 0 ? "Tăng " : "Giảm ") +
                  short(Math.abs(f.change)) +
                  " so với bản trước"
                : "Bằng bản trước"}
          </Tile>
          <Tile label="Chiết khấu thêm" value={num(f.rate) + "%"}>
            {short(f.cut)}
          </Tile>
          <Tile
            label="Hiệu lực đến"
            value={vi(r.until)}
            tone={
              !closed && f.left !== undefined && f.left < 0 ? "red" : undefined
            }
          >
            {closed
              ? "Khách đã trả lời"
              : f.left === undefined
                ? "Chưa đặt ngày"
                : f.left < 0
                  ? "Quá " + num(-f.left) + " ngày"
                  : "Còn " + num(f.left) + " ngày"}
          </Tile>
          <Tile label="Phiên bản" value={"Bản " + (r.version ?? 1)}>
            {num(f.versions)} bản đã lập
          </Tile>
        </div>
        {children}
        <CompanyFigures r={r} />
      </div>
      <Feed r={r} client={clientOf(m, r)} />
    </div>
  );
}

function Progress({ label, share }: { label: string; share: number }) {
  return (
    <div className="cx-bar">
      <span>
        {label} <b>{percent(share)}</b>
      </span>
      <span
        className="cx-track"
        role="img"
        aria-label={label + " " + percent(share)}
      >
        <i style={{ width: share * 100 + "%" }} />
      </span>
    </div>
  );
}

export function OrderOverview({
  r,
  children,
}: {
  r: Row;
  children: ReactNode;
}) {
  const m = useSales(),
    f = orderFigures(r, m.today),
    active = confirmed(r);
  return (
    <div className="cx-overview">
      <div className="cx-main">
        <div className="cx-tiles">
          <Tile label="Giá trị" value={short(f.value)}>
            {r.returns?.length ? "Gồm VAT, đã trừ hàng trả" : "Gồm VAT"}
          </Tile>
          <Tile label="Đã thu" value={short(f.paid)}>
            {percent(f.paidShare)} giá trị đơn
          </Tile>
          <Tile
            label="Còn nợ"
            value={active ? short(f.debt) : "—"}
            tone={f.late ? "red" : undefined}
          >
            {!active
              ? "Tính khi đơn được xác nhận"
              : f.late
                ? "Quá hạn " + short(f.late)
                : f.debt
                  ? "Hạn " + vi(f.plan[0]?.date)
                  : "Đã thu đủ"}
          </Tile>
          <Tile label="Doanh số" value={r.recognition || "Chưa đề nghị"}>
            {r.recorded ? "Ngày ghi " + vi(r.recorded) : "Chưa ghi vào báo cáo"}
          </Tile>
        </div>
        {active && (
          <div className="cx-bars">
            <Progress label="Đã giao theo giá trị" share={f.sentShare} />
            <Progress label="Đã thu" share={f.paidShare} />
          </div>
        )}
        {children}
        <CompanyFigures r={r} />
      </div>
      <Feed r={r} client={clientOf(m, r)} />
    </div>
  );
}
