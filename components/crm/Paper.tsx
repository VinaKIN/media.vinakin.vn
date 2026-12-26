import { useSales } from "./useSales";
import {
  cash,
  debt,
  dues,
  num,
  paid,
  quantity,
  total,
  totals,
  vi,
} from "../../lib/crm/sales-calc";
import { type Line, type Row } from "../../lib/crm/sales-model";
import {
  printNames,
  printOf,
  type PrintKind,
  type PrintView,
} from "../../modules/settings/public";

// A sample mark drawn in place, so the page asks nothing from the network.
function SampleLogo() {
  return (
    <svg
      viewBox="0 0 64 40"
      width="64"
      height="40"
      role="img"
      aria-label="Logo mẫu"
      className="pr-logo"
    >
      <path d="M4 6h12l10 22L36 6h12L31 36H21z" fill="#0b2545" />
      <path d="M50 6h10v30H50z" fill="#c9a24b" />
    </svg>
  );
}
export function Letterhead({company:c}:{company?: Row["company"]}) {
  return (
    <div className={"pr-head" + (c?.logo ? " marked" : "")}>
      {c?.logo && <SampleLogo />}
      <b>{c?.name || "VinaKIN Group"}</b>
      {[
        c?.address,
        c?.taxId && "Mã số thuế: " + c.taxId,
        [c?.phone, c?.email].filter(Boolean).join(" · "),
      ]
        .filter(Boolean)
        .map((x) => (
          <span key={x}>{x}</span>
        ))}
    </div>
  );
}
const measured = (l: Line) =>
  l.width ? num(l.width) + " × " + num(l.height ?? 0) + " mm" : "";

type Cell = [head: string, value: (l: Line, i: number) => string];
// One sheet of A4. The internal note of a record is never read here.
export function Paper({
  row: r,
  kind,
  view = undefined,
}: {
  row: Row;
  kind: PrintKind;
  view?: PrintView;
}) {
  const m = useSales(),
    look = view ?? printOf(m.db.settings, kind),
    on = (column: string) => !look.hide.includes(column),
    client = m.db[r.customer ?? ""],
    issued = (r.kind === "quote" && !!r.sent) || (r.kind === "order" && (r.reservation !== undefined || ["Đã xác nhận","Đã giao"].includes(r.status))),
    config = m.db.settings,
    company = !issued ? config?.company : r.companyVersion ? r.company : config?.originalCompany === undefined ? config?.company : config.originalCompany ?? undefined,
    x = totals(r.lines ?? [], r.discount),
    quote = kind === "quoteShort" || kind === "quoteFull",
    full = kind === "quoteFull",
    slip = kind === "delivery";
  const cells: Cell[] = [
    ["STT", (_, i) => String(i + 1)],
    [
      "Hàng hóa",
      (l) =>
        [
          l.sku,
          m.db[l.sku]?.name,
          on("Màu") && m.db[l.sku]?.color,
          l.gift && "Hàng tặng",
          on("Ghi chú dòng") && l.note,
        ]
          .filter(Boolean)
          .join(" · "),
    ],
    ...(on("Kích thước") && r.lines?.some((l) => l.width)
      ? [
          [
            "Kích thước",
            (l: Line) =>
              measured(l) + (l.width ? " × " + num(l.qty) + " bộ" : ""),
          ] as Cell,
        ]
      : []),
    ...(on("Đơn vị")
      ? [["Đơn vị", (l: Line) => m.db[l.sku]?.unit ?? ""] as Cell]
      : []),
    [slip ? "Đặt" : "Số lượng", (l) => num(quantity(l))],
    ...(slip
      ? ([
          ["Đã giao", (l) => num(l.delivered)],
          ["Giao lần này", (l) => num(quantity(l) - l.delivered)],
        ] as Cell[])
      : ([
          ["Đơn giá", (l) => cash(l.gift ? 0 : l.price)],
          ...(on("Giảm") && kind !== "quoteShort"
            ? [["Giảm", (l: Line) => (l.gift ? "" : l.discount + "%")] as Cell]
            : []),
          ...(on("VAT") ? [["VAT", (l: Line) => l.vat + "%"] as Cell] : []),
          ...(full
            ? [
                [
                  "Bảo hành",
                  (l: Line) =>
                    m.db[l.sku]?.warranty
                      ? m.db[l.sku].warranty + " tháng"
                      : "—",
                ] as Cell,
              ]
            : []),
          ["Thành tiền gồm VAT", (_, i) => cash(x.breakdown[i].amount)],
        ] as Cell[])),
  ];
  const facts: [string, string | undefined][] = quote
    ? [
        ["Người nhận", m.db[r.contact ?? ""]?.name],
        ["Công trình", r.place],
        ["Địa chỉ giao", r.address],
        ["Thời gian giao", r.leadTime],
        ["Giao hàng", [r.delivery, r.freight].filter(Boolean).join(", ")],
        ["Thanh toán", r.terms],
      ]
    : kind === "payment"
      ? []
      : [
          [
            "Người nhận",
            [r.receiver, r.phone].filter(Boolean).join(" · ") || "—",
          ],
          [
            "Địa chỉ giao",
            [r.address || "—", r.delivery].filter(Boolean).join(" · "),
          ],
          ["Công trình", r.place],
          ["Hạn giao", r.deadline && vi(r.deadline)],
          ["Cước", r.freight],
          ["Điều khoản", slip ? undefined : r.terms],
        ];
  const unready =
      kind === "payment" && ["Nháp", "Trả lại", "Đã hủy"].includes(r.status),
    taxId = r.taxId || client?.taxId;
  return (
    <section className="sx-document sx-paper">
      <Letterhead company={company} />
      <small>Mẫu công ty v{issued ? r.companyVersion ?? 1 : config?.companyVersion ?? 1}</small>
      <h3>
        {quote ? "Báo giá" : printNames[kind]} {r.id}
      </h3>
      <p>
        Khách hàng: {(kind === "payment" && r.billing) || client?.name}
        {taxId && !slip ? " · Mã số thuế: " + taxId : ""}
        <br />
        Ngày{" "}
        {vi(quote || kind === "orderConfirm" ? r.issued || r.date : m.today)}
        {quote && r.until ? " · Hiệu lực đến " + vi(r.until) : ""}
        {full && r.rep ? " · Phụ trách " + r.rep : ""}
        {facts.map(
          ([k, v]) =>
            v && (
              <span key={k}>
                <br />
                {k}: {v}
              </span>
            ),
        )}
      </p>
      {look.opening && <p className="pr-text">{look.opening}</p>}
      {unready ? (
        <p>
          Đơn {r.status.toLowerCase()} chưa có khoản phải thu. Xác nhận đơn
          trước khi in đề nghị thanh toán.
        </p>
      ) : kind === "payment" ? (
        <>
          <table>
            <tbody>
              {[
                ["Giá trị đơn gồm VAT", cash(total(r))],
                ...(on("Đã thu") ? [["Đã thanh toán", cash(paid(r))]] : []),
                ["Còn phải thanh toán", cash(debt(r))],
                ...(on("Ngày đến hạn")
                  ? [
                      [
                        "Hạn thanh toán",
                        dues(r)
                          .filter((d) => d.amount > 0)
                          .map((d) => vi(d.date) + ": " + cash(d.amount))
                          .join("; ") ||
                          vi(r.due) ||
                          "—",
                      ],
                    ]
                  : []),
                ["Điều khoản", r.terms || client?.terms || "—"],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Tài khoản nhận:{" "}
            {company?.bank ||
              "Chưa khai báo trong phiên bản này."}
            <br />
            Nội dung chuyển khoản: {r.id}
          </p>
        </>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {cells.map(([head]) => (
                  <th key={head}>{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.lines?.map((l, i) => (
                <tr key={i}>
                  {cells.map(([head, value]) => (
                    <td key={head}>{value(l, i)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!slip && kind !== "payment" && (
        <p className="pr-sum">
          {(kind !== "quoteShort" || !!r.discount) && (
            <>
              {!!r.discount && (
                <>
                  Chiết khấu toàn đơn: {num(r.discount)}%
                  <br />
                </>
              )}
              Trước thuế: {cash(x.net)}
              <br />
              VAT: {cash(x.tax)}
              <br />
            </>
          )}
          <b>Tổng gồm VAT: {cash(x.amount)}</b>
          {!!r.freightFee && (
            <>
              <br />
              Cước vận chuyển: {cash(r.freightFee)}
              {r.freight ? " · " + r.freight : ""} · chưa gồm trong tổng
            </>
          )}
        </p>
      )}
      {full && (
        <>
          <h4>Điều khoản</h4>
          <ul>
            <li>
              Báo giá có hiệu lực{" "}
              {r.until ? "đến " + vi(r.until) : "theo thỏa thuận"}.
            </li>
            <li>Thời hạn bảo hành theo từng mã hàng, tính từ ngày giao.</li>
            {[
              ...new Set(
                (r.lines ?? [])
                  .map((l) => m.db[l.sku]?.terms)
                  .filter((t): t is string => !!t),
              ),
            ].map((t) => (
              <li key={t}>{t}</li>
            ))}
            <li>Thanh toán và giao hàng theo xác nhận đơn hàng.</li>
          </ul>
        </>
      )}
      {r.note && <p>Ghi chú: {r.note}</p>}
      {look.closing && <p className="pr-text">{look.closing}</p>}
      {look.signers.length > 0 && (
        <div className="pr-sign">
          {look.signers.map((k) => (
            <div key={k}>
              <b>{k}</b>
              <small>Ký, ghi rõ họ tên</small>
            </div>
          ))}
        </div>
      )}
      {company?.footer && <p>{company.footer}</p>}
      <div className="sx-print">Dữ liệu giả định</div>
    </section>
  );
}
