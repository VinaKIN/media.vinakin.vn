import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  Boxes,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileClock,
  GitBranch,
  Layers3,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import type { Context } from "../Center";
import { actors, rules, type Ticket } from "../logic/control";
import { documentImpact, type DocumentUsage } from "../logic/documentImpact";
import { monthlyUsage } from "../logic/overview";
import type { reviewScope } from "../logic/impact";
import { NetworkMap } from "./NetworkMap";

function Volume({ rows }: { rows: DocumentUsage[] }) {
  const [selection, select] = useState<string>();
  const { year, years, periods, totals, scale } = monthlyUsage(rows, selection);
  const [half, setHalf] = useState<number>();
  const recent =
    half ?? (periods.slice(6).some((p) => p.order + p.quote) ? 2 : 1);
  return (
    <article className="sc-volume">
      <div className="sc-heading">
        <h2>Chứng từ theo tháng</h2>
        {year && (
          <select
            value={year}
            aria-label="Năm chứng từ"
            onChange={(e) => {
              select(e.target.value);
              setHalf(undefined);
            }}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        )}
      </div>
      {year ? (
        <>
          <div className="sc-legend">
            <span>
              Báo giá <b>{totals.quote}</b>
            </span>
            <span>
              Đơn hàng <b>{totals.order}</b>
            </span>
          </div>
          <div
            className="sc-half"
            role="group"
            aria-label="Khoảng tháng trên biểu đồ"
          >
            {[1, 2].map((i) => (
              <button
                key={i}
                type="button"
                aria-pressed={recent === i}
                onClick={() => setHalf(i)}
              >
                {i === 1 ? "Tháng 1 – 6" : "Tháng 7 – 12"}
              </button>
            ))}
          </div>
          <div
            data-half={recent}
            className="sc-plot"
            role="group"
            aria-label={"Số chứng từ theo ngày lập năm " + year}
          >
            {[0, 1, 2, 3, 4].map((t) => (
              <div
                aria-hidden="true"
                key={t}
                className="sc-axis"
                style={{ bottom: t * 25 + "%" }}
              >
                <span>{(t * scale) / 4}</span>
              </div>
            ))}
            {periods.map(({ month, key, quote, order }) => {
              const label =
                "Tháng " +
                month +
                " năm " +
                year +
                ", " +
                quote +
                " báo giá, " +
                order +
                " đơn hàng";
              const content = (
                <>
                  <i style={{ height: (100 * quote) / scale + "%" }} />
                  <i style={{ height: (100 * order) / scale + "%" }} />
                  <span>{month}</span>
                  <strong aria-hidden="true">
                    Tháng {month}
                    <br />
                    {quote} báo giá
                    <br />
                    {order} đơn hàng
                  </strong>
                </>
              );
              return order + quote ? (
                <a
                  key={key}
                  className="sc-month"
                  aria-label={label}
                  href={"#prints/" + key}
                >
                  {content}
                </a>
              ) : (
                <div
                  key={key}
                  className="sc-month"
                  role="img"
                  aria-label={label}
                >
                  {content}
                </div>
              );
            })}
          </div>
          <small className="sc-caption">
            Theo ngày lập · Chọn tháng để mở danh sách
          </small>
        </>
      ) : (
        <p>Chưa có báo giá hoặc đơn hàng trong phạm vi xem.</p>
      )}
    </article>
  );
}

type Review = ReturnType<typeof reviewScope>;
function Versions({ checks }: { checks: Review[] }) {
  const [issues, filter] = useState(false);
  const list = issues ? checks.filter((item) => item.pending) : checks;
  return (
    <article className="sc-versions">
      <div className="sc-heading">
        <h2>Đối soát phiên bản</h2>
        <button
          type="button"
          aria-pressed={issues}
          onClick={() => filter(!issues)}
        >
          Cần kiểm tra
        </button>
      </div>
      {list.length ? (
        <table aria-label="Phiên bản theo từng mục">
          <thead>
            <tr>
              <th>Mục</th>
              <th>Đã nhận</th>
              <th>Yêu cầu</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {list.map((item) => (
              <tr key={item.scope}>
                <th scope="row">
                  <a href={"#audit/" + encodeURIComponent(item.scope)}>
                    {item.scope}
                    <ChevronRight size={14} />
                  </a>
                </th>
                <td>v{item.received}</td>
                <td>v{item.wanted}</td>
                <td>
                  <span
                    className={"sc-pill " + (item.pending ? "review" : "fixed")}
                  >
                    {item.pending ? "Đối soát" : "Đã khớp"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="sc-ok">
          <CheckCircle2 size={17} />
          Đã khớp tất cả các mục. Bỏ bộ lọc để xem từng phiên bản.
        </p>
      )}
    </article>
  );
}

function Inbox({ items, places }: { items: Ticket[]; places:number }) {
  return (
    <article className="sc-inbox">
      <div className="sc-heading">
        <h2>Phê duyệt của tôi</h2>
        <a href="#audit" aria-label="Mở sổ phê duyệt">
          <ArrowUpRight size={18} />
        </a>
      </div>
      {places>0&&<a className="sc-row" href="#audit"><ClipboardCheck size={17}/><span>Địa điểm<small>{places} đề nghị chờ duyệt</small></span><ChevronRight size={16}/></a>}
      {items.length || places ? (
        items.slice(0, 3).map((t) => (
          <a key={t.id} className="sc-row" href="#audit">
            <ClipboardCheck size={17} />
            <span>
              {rules[t.key].label}
              <small>
                #{t.id} · {actors[t.actor]} · Chờ duyệt
              </small>
            </span>
            <ChevronRight size={16} />
          </a>
        ))
      ) : (
        <div className="sc-empty">
          <CheckCircle2 size={24} />
          <span>
            Không có phiếu chờ duyệt
            <small>Chạy thử quy định để so sánh trước và sau.</small>
          </span>
        </div>
      )}
      <a className="sc-primary" href="#sales/credit">
        Chạy thử quy định <ArrowRight size={16} />
      </a>
    </article>
  );
}

export function Overview({
  ctx,
  book,
  canOperate,
  crm,
  pending,
  checks,
}: Pick<Context, "book"> & {
  ctx?: Context;
  canOperate?: boolean;
  crm: boolean;
  pending: Ticket[];
  checks: Review[];
}) {
  const m = useSales();
  const docs = crm
    ? documentImpact([...m.rows("quote"), ...m.rows("order")], m.db.settings)
    : null;
  const synced = checks.filter((x) => !x.pending).length;
  const places=ctx?.actor==="admin"||ctx?.actor==="director"?book.network?.pending.length??0:0;
  return (
    <>
      <div className="sc-stats">
        {(
          [
            [ClipboardCheck, pending.length+places, "Phiếu chờ duyệt", "audit"],
            docs
              ? ([
                  FileClock,
                  docs.count.review,
                  "Cần xem lại mẫu",
                  "prints/review",
                ] as const)
              : ([
                  Layers3,
                  "v" + book.version,
                  "Quy định mẫu",
                  "sales",
                ] as const),
            [Database, book.catalog.length, "Mã danh mục", "catalog"],
            [
              ShieldCheck,
              synced + "/" + checks.length,
              "Đúng phiên bản",
              "audit/versions",
            ],
          ] as const
        ).map(([Symbol, value, title, target]) => (
          <a key={title} href={"#" + target}>
            <Symbol size={21} />
            <span>
              {title}
              <b>{value}</b>
            </span>
            <ChevronRight size={16} />
          </a>
        ))}
      </div>
      <div className="sc-overgrid">
        {docs ? <Volume rows={docs.rows} /> : <Versions checks={checks} />}
        <NetworkMap ctx={ctx} />
        {docs && <Versions checks={checks} />}
        <Inbox items={pending} places={places} />
        <article className={"sc-shortcuts" + (docs ? " sc-wide" : "")}>
          <h2>Kiểm tra nhanh</h2>
          <div>
            {(
              [
                [Boxes, "Cắt nhôm và hẹn giao", "catalog/operations"],
                [UsersRound, "Kiểm tra quyền", "roles"],
                [BookOpenCheck, "Kiểm tra công nợ", "sales"],
                [Database, "Kiểm duyệt Excel", "data"],
                [GitBranch, "Quy trình đơn hàng", "flow"],
              ] as const
            )
              .filter(
                ([, , target]) => target !== "catalog/operations" || canOperate,
              )
              .map(([Icon, name, target]) => (
                <a href={"#" + target} key={target}>
                  <Icon size={17} />
                  {name}
                </a>
              ))}
          </div>
        </article>
      </div>
    </>
  );
}
