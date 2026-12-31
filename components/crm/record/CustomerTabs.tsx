import { MoreFacts } from "../../../shared/record/RecordFields";
import { type ReactNode } from "react";
import { useSales } from "../useSales";
import { Facts, Tabs } from "../SalesUI";
import { PositionLink } from "./CustomerPosition";
import { steps, type Kind, type Row } from "../../../lib/crm/sales-model";
import {
  cash,
  debt,
  netTotal,
  num,
  paid,
  ratio,
  resolveCustomer,
  short,
  sum,
  total,
  vi,
} from "../../../lib/crm/sales-calc";
import {
  coveredGoods,
  figuresOf,
  goodsOf,
  recordsOf,
} from "../../../lib/crm/customer-360";
import { linkTo } from "../../../lib/crm/quick-find";
import { titles } from "../../../lib/group/model";
import { activityTab, noteTab, recordCounts } from "./RecordTabs";

export const customerTabs = [
  "Tổng quan",
  "Thông tin",
  "Liên hệ",
  activityTab,
  "Bán hàng",
  "Hỗ trợ",
  "Marketing",
  noteTab,
  "Lịch sử",
];
type Model = ReturnType<typeof useSales>;
const papers: Kind[] = ["order", "quote", "deal", "return", "invoice"];
export const customerCounts = (m: Model, r: Row) => ({
  ...recordCounts(m, r),
  "Liên hệ": recordsOf(m.db, r, "contact").length,
  Marketing: recordsOf(m.db, r, "lead").length,
  "Bán hàng": sum(papers, (kind) => recordsOf(m.db, r, kind).length),
  "Hỗ trợ":
    recordsOf(m.db, r, "warranty").length + recordsOf(m.db, r, "care").length,
});

export function CustomerMarketing({ r }: { r: Row }) {
  const m = useSales();
  const leads = recordsOf(m.db, r, "lead");
  return (
    <section className="sx-stack">
      <h3>Nguồn và chiến dịch</h3>
      <Facts
        items={[
          ["Nguồn hồ sơ khách", r.source],
          ["Kênh liên hệ", r.channel],
          ["Sản phẩm quan tâm", r.interest || r.brands?.join(", ")],
          ["Chiến dịch của hồ sơ", r.campaign],
        ]}
      />
      <MiniTable
        title="Nguồn và chiến dịch theo từng nhu cầu"
        head={[
          "Hồ sơ",
          "Nguồn",
          "Chiến dịch",
          "Ngày tiếp nhận",
          "Phụ trách",
          "Trạng thái",
        ]}
        empty="Chưa có khách tiềm năng liên kết với hồ sơ này."
        rows={leads.map((l) => ({
          key: l.id,
          cells: [
            <a
              key={l.id}
              className="cx-go"
              href={m.href("crm-customers", {
                tab: "Tiềm năng",
                view: l.id,
                full: "1",
              })}
            >
              {l.id}
            </a>,
            l.source || l.web?.source || "—",
            l.campaign || l.web?.campaign || "—",
            vi(l.date),
            l.rep || "Chưa giao",
            l.status || "—",
          ],
        }))}
      />
    </section>
  );
}

export function Status({ value }: { value: string }) {
  const tone = /^(Hủy|Từ chối|Thua|Trả lại|Quá hạn)/.test(value)
    ? "red"
    : /^(Đã |Đồng ý|Thắng|Hoàn)/.test(value)
      ? "green"
      : "gold";
  return <span className={"status " + tone}>{value}</span>;
}

// A compact read-only table. Column names starting with "#" hold numbers.
export function MiniTable({
  title,
  head,
  rows,
  empty,
}: {
  title: string;
  head: string[];
  rows: { key: string; cells: ReactNode[] }[];
  empty: ReactNode;
}) {
  if (!rows.length) return <p>{empty}</p>;
  const number = (i: number) => (head[i][0] === "#" ? "sx-number" : undefined);
  return (
    <div className="scroll cx-table">
      <table>
        <caption className="sx-sr">{title}</caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={number(i)}>
                {h.replace("#", "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              {r.cells.map((cell, i) => (
                <td key={i} className={number(i)}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const m = useSales();
  return (
    <button
      type="button"
      aria-label={"Chép " + label}
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => m.say("Đã chép " + label + "."),
          () => m.warn("Trình duyệt chặn chép. Hãy bôi đen và chép tay."),
        )
      }
    >
      Chép
    </button>
  );
}

export function CustomerInfo({ r }: { r: Row }) {
  const m = useSales(),
    f = figuresOf(m.db, r, m.today);
  const parent = m.db[resolveCustomer(m.db, r.parent ?? "")],
    members = m
      .rows("customer")
      .filter((x) => x.parent === r.id && !x.mergedInto);
  const link = (x: Row) => (
    <a key={x.id} href={m.href("crm-customers", { view: x.id })}>
      {x.name} · {x.id}
    </a>
  );
  const copied = (text: string | undefined, label: string) =>
    text && (
      <span className="cx-copy">
        {text}
        <CopyButton text={text} label={label} />
      </span>
    );
  return (
    <div className="cx-info">
      <section>
        <h3>Định danh</h3>
        <Facts
          items={[
            ["Mã khách hàng", r.id],
            ["Tên đầy đủ", r.name],
            ["Tên viết tắt", r.shortName],
            ["Loại hình", r.legal],
            ["Mã số thuế", copied(r.taxId, "mã số thuế")],
            ["Ngành nghề", r.industry],
            ["Quy mô doanh thu", r.scale],
            // A parent outside the visible scope is stated, never named.
            [
              "Công ty mẹ",
              parent ? link(parent) : r.parent && "Ngoài phạm vi phụ trách",
            ],
            [
              "Đơn vị thành viên",
              !!members.length && (
                <span className="cx-links">{members.map(link)}</span>
              ),
            ],
          ]}
        />
      </section>
      <section>
        <h3>Liên lạc và địa chỉ</h3>
        <Facts
          items={[
            ["Điện thoại", copied(r.phone, "số điện thoại")],
            ["Email", copied(r.email, "email")],
            ["Người liên hệ", r.contact],
            ["Tỉnh/thành", r.city],
            ["Địa chỉ hóa đơn", copied(r.address, "địa chỉ hóa đơn")],
            ["Địa chỉ giao hàng", copied(r.shipping, "địa chỉ giao hàng")],
            ["Điểm hẹn mẫu", r.mergedInto ? "—" : <PositionLink row={r} />],
          ]}
        />
      </section>
      <section>
        <h3>Thanh toán</h3>
        <Facts
          items={[
            ["Điều khoản", r.terms],
            ["Số ngày nợ", r.days && num(r.days) + " ngày"],
            ["Hạn mức nợ", !!r.credit && cash(r.credit)],
            ["Đang nợ", cash(f.debt)],
            ["Còn được nợ", !!r.credit && cash(Math.max(0, r.credit - f.debt))],
          ]}
        />
      </section>
      <section>
        <h3>Quản lý</h3>
        <Facts
          items={[
            ["Phân nhóm", r.group],
            ["Nguồn", r.source],
            ["Phụ trách", r.rep || "Chưa giao"],
            ["Ngày tạo", vi(r.date)],
            ["Thẻ", r.tags?.join(", ")],
            [
              "Người theo dõi",
              r.followers?.map((role) => titles[role]).join(", "),
            ],
            ["Ghi chú", r.note],
          ]}
        />
      </section>
      <MoreFacts
        row={r}
        skip={[
          "name",
          "shortName",
          "legal",
          "taxId",
          "industry",
          "scale",
          "parent",
          "phone",
          "email",
          "contact",
          "city",
          "address",
          "shipping",
          "terms",
          "days",
          "credit",
          "group",
          "source",
          "rep",
          "tags",
          "note",
        ]}
      />
      {!!r.places?.length && (
        <section>
          <h3>Địa chỉ giao hàng</h3>
          <Facts
            items={r.places.map((x, i) => [
              (x.name || "Địa chỉ " + (i + 1)) + (x.main ? " · mặc định" : ""),
              [x.address, x.ward, x.city, x.phone].filter(Boolean).join(", "),
            ])}
          />
        </section>
      )}
    </div>
  );
}

export function CustomerContacts({ r }: { r: Row }) {
  const m = useSales();
  return (
    <>
      <div className="sx-line">
        <a
          className="sx-link"
          href={m.href("crm-contacts", { view: "new", from: r.id })}
        >
          Thêm liên hệ
        </a>
      </div>
      <MiniTable
        title="Người liên hệ"
        head={["Họ tên", "Vai trò", "Điện thoại", "Email", "Kênh", "Sinh nhật"]}
        empty="Chưa có người liên hệ. Thêm một người để biết cần gọi cho ai."
        rows={recordsOf(m.db, r, "contact")
          .sort((a, b) => Number(!!b.main) - Number(!!a.main))
          .map((x) => ({
            key: x.id,
            cells: [
              <a key="open" href={m.href("crm-contacts", { view: x.id })}>
                {x.name}
                {x.main && <small>Liên hệ chính</small>}
              </a>,
              x.job || "—",
              x.phone || "—",
              x.email || "—",
              x.channel || "—",
              x.birthday || "—",
            ],
          }))}
      />
    </>
  );
}

export function CustomerSales({ r }: { r: Row }) {
  const m = useSales(),
    rows = (kind: Kind) => recordsOf(m.db, r, kind);
  const orders = rows("order"),
    quotes = rows("quote"),
    deals = rows("deal"),
    returns = rows("return"),
    invoices = rows("invoice"),
    goods = goodsOf(m.db, orders);
  const counts = {
    "Đơn hàng": orders.length,
    "Hàng đã mua": goods.length,
    "Báo giá": quotes.length,
    "Cơ hội": deals.length,
    "Trả hàng": returns.length,
    "Đề nghị hóa đơn": invoices.length,
  };
  const names = Object.keys(counts),
    part = names.includes(m.params.part) ? m.params.part : names[0];
  const open = (
    slug: "crm-orders" | "crm-quotes" | "crm-deals",
    id?: string,
  ) =>
    id && m.db[id] ? (
      <a href={m.href(slug, { view: id })}>{id}</a>
    ) : (
      (id ?? "—")
    );
  const paper = (x: Row) => (
    <a key="id" href={m.href(...linkTo(x))}>
      {x.id}
    </a>
  );
  const add = (
    slug: "crm-orders" | "crm-quotes" | "crm-deals",
    label: string,
  ) => (
    <div className="sx-line">
      <a className="sx-link" href={m.href(slug, { view: "new", from: r.id })}>
        {label}
      </a>
    </div>
  );
  return (
    <>
      <p>{customerCounts(m, r)["Bán hàng"]} hồ sơ bán hàng · {orders.length} đơn, {quotes.length} báo giá, {deals.length} cơ hội, {returns.length} trả hàng, {invoices.length} đề nghị hóa đơn.</p>
      <Tabs names={names} param="part" counts={counts} />
      {part === "Đơn hàng" && (
        <>
          {m.role !== "director" && add("crm-orders", "Tạo đơn")}
          <MiniTable
            title="Đơn hàng"
            head={[
              "Mã",
              "Ngày",
              "#Giá trị",
              "#Đã thu",
              "#Còn nợ",
              "Trạng thái",
            ]}
            empty="Chưa có đơn hàng. Tạo đơn hoặc lập báo giá để bắt đầu."
            rows={orders.map((o) => ({
              key: o.id,
              cells: [
                open("crm-orders", o.id),
                vi(o.date),
                cash(netTotal(o)),
                cash(paid(o)),
                cash(debt(o)),
                <Status key="s" value={o.status} />,
              ],
            }))}
          />
        </>
      )}
      {part === "Hàng đã mua" && (
        <MiniTable
          title="Hàng đã mua"
          head={["Mã", "Tên hàng", "#Số lượng", "ĐVT", "#Doanh số"]}
          empty="Chưa có đơn xác nhận nên chưa có hàng đã mua."
          rows={goods.map((g) => ({
            key: g.sku,
            cells: [
              <a key="p" href={m.href("crm-products", { view: g.sku })}>
                {g.sku}
              </a>,
              [m.db[g.sku]?.name, m.db[g.sku]?.color]
                .filter(Boolean)
                .join(" · "),
              num(g.qty),
              m.db[g.sku]?.unit,
              cash(g.value),
            ],
          }))}
        />
      )}
      {part === "Báo giá" && (
        <>
          {m.role !== "director" && add("crm-quotes", "Lập báo giá")}
          <MiniTable
            title="Báo giá"
            head={["Mã", "Ngày", "#Giá trị", "Hiệu lực", "Trạng thái"]}
            empty="Chưa có báo giá."
            rows={quotes.map((q) => ({
              key: q.id,
              cells: [
                open("crm-quotes", q.id),
                vi(q.date),
                cash(total(q)),
                vi(q.until),
                <Status key="s" value={q.status} />,
              ],
            }))}
          />
        </>
      )}
      {part === "Cơ hội" && (
        <>
          {add("crm-deals", "Tạo cơ hội")}
          <MiniTable
            title="Cơ hội"
            head={["Mã", "Bước", "#Giá trị", "Hẹn tiếp", "Trạng thái"]}
            empty="Chưa có cơ hội."
            rows={deals.map((d) => ({
              key: d.id,
              cells: [
                open("crm-deals", d.id),
                steps[(d.step ?? 1) - 1],
                cash(total(d)),
                vi(d.next),
                <Status key="s" value={d.status} />,
              ],
            }))}
          />
        </>
      )}
      {part === "Trả hàng" && (
        <MiniTable
          title="Trả hàng"
          head={["Mã phiếu", "Đơn", "Ngày", "Lý do", "#Giá trị", "Trạng thái"]}
          empty="Khách chưa trả hàng lần nào."
          rows={returns.map((x) => ({
            key: x.id,
            cells: [
              paper(x),
              open("crm-orders", x.order),
              vi(x.date),
              x.reason,
              cash(x.amount ?? 0),
              <Status key="s" value={x.status} />,
            ],
          }))}
        />
      )}
      {part === "Đề nghị hóa đơn" && (
        <MiniTable
          title="Đề nghị hóa đơn"
          head={["Mã phiếu", "Đơn", "Ngày", "Số hóa đơn", "Trạng thái"]}
          empty="Chưa có đề nghị hóa đơn."
          rows={invoices.map((x) => ({
            key: x.id,
            cells: [
              paper(x),
              open("crm-orders", x.order),
              vi(x.date),
              x.invoiceNo || "—",
              <Status key="s" value={x.status} />,
            ],
          }))}
        />
      )}
    </>
  );
}

export function CustomerSupport({ r }: { r: Row }) {
  const m = useSales(),
    order = (id?: string) =>
      id && m.db[id] ? (
        <a href={m.href("crm-orders", { view: id })}>{id}</a>
      ) : (
        "—"
      );
  const paper = (x: Row) => (
    <a key="id" href={m.href(...linkTo(x))}>
      {x.id}
    </a>
  );
  const covered = coveredGoods(m.db, recordsOf(m.db, r, "order"), m.today);
  // An open ticket past its date is late; a finished one keeps its status.
  const state = (x: Row, due?: string) =>
    due && due < m.today && !["Hoàn thành", "Đã đóng", "Hủy"].includes(x.status)
      ? "Quá hạn · " + x.status
      : x.status;
  return (
    <>
      <h3>Yêu cầu bảo hành</h3>
      <MiniTable
        title="Yêu cầu bảo hành"
        head={["Mã phiếu", "Đơn", "Nội dung", "Hẹn xong", "Trạng thái"]}
        empty="Chưa có yêu cầu bảo hành."
        rows={recordsOf(m.db, r, "warranty").map((x) => ({
          key: x.id,
          cells: [
            paper(x),
            order(x.order),
            x.note,
            vi(x.eta),
            <Status key="s" value={state(x, x.eta)} />,
          ],
        }))}
      />
      <h3>Phiếu chăm sóc</h3>
      <MiniTable
        title="Phiếu chăm sóc"
        head={["Mã phiếu", "Loại", "Ngày", "Hạn xử lý", "Trạng thái", "#Điểm"]}
        empty="Chưa có phiếu chăm sóc."
        rows={recordsOf(m.db, r, "care").map((x) => ({
          key: x.id,
          cells: [
            paper(x),
            x.group,
            vi(x.date),
            vi(x.due),
            <Status key="s" value={state(x, x.due)} />,
            x.score ? x.score + "/5" : "—",
          ],
        }))}
      />
      <h3>Hàng còn bảo hành · {covered.length}</h3>
      <MiniTable
        title="Hàng còn bảo hành"
        head={["Hàng", "#Số lượng", "Đơn", "Ngày giao", "Bảo hành đến"]}
        empty="Không có hàng đã giao nào còn bảo hành."
        rows={covered.map((x, i) => ({
          key: x.order + x.sku + i,
          cells: [
            x.name + " · " + x.sku,
            num(x.qty) + " " + x.unit,
            order(x.order),
            vi(x.from),
            vi(x.until),
          ],
        }))}
      />
    </>
  );
}

export const creditUse = (r: Row, owed: number) =>
  r.credit
    ? ratio(owed, r.credit) + " hạn mức " + short(r.credit)
    : "Chưa đặt hạn mức";
