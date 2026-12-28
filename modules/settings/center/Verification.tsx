import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import type { Context } from "../Center";
import {
  actors,
  display,
  rules,
  type Rule,
  type Policy,
  type Book,
  type Actor,
  type Ticket,
} from "../logic/control";
import {
  acknowledge,
  creditImpact,
  policyAt,
  replay,
  reviewScope,
  sameResult,
  scopes,
  useOf,
} from "../logic/impact";
import { DocumentImpact } from "./DocumentImpact";

export function Comparison({
  rows,
}: {
  rows: NonNullable<Ticket["comparison"]>;
}) {
  const [only, toggle] = useState(false);
  const diff = rows.filter((x) => x.old !== x.value);
  return (
    <>
      <div className="sc-actions">
        <strong>
          {diff.length} / {rows.length} tình huống thay đổi
        </strong>
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Chỉ xem khác biệt
        </label>
      </div>
      {only && !diff.length ? (
        <p>Không có khác biệt trong bộ thử này.</p>
      ) : (
        <div className="sc-table">
          <table>
            <thead>
              <tr>
                <th>Tình huống mẫu</th>
                <th>Trước</th>
                <th>Sau</th>
              </tr>
            </thead>
            <tbody>
              {(only ? diff : rows).map((x) => (
                <tr key={x.name}>
                  <td>{x.name}</td>
                  <td>{x.old}</td>
                  <td className={x.old !== x.value ? "sc-diff" : ""}>
                    {x.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Orders({
  policy,
  field,
  to,
}: {
  policy: Policy;
  field: "credit" | "days";
  to: number;
}) {
  const m = useSales();
  const result = useMemo(
    () => creditImpact(m.db, m.today, policy, field, to),
    [m.db, m.today, policy, field, to],
  );
  const [all, toggle] = useState(false),
    [limit, more] = useState(8);
  const changed = result.filter((x) => x.old !== x.value);
  const list = all ? result : changed;
  return (
    <section className="sc-impact">
      <h3>Đối chiếu trên đơn mẫu hiện tại</h3>
      <p>
        {changed.length} / {result.length} đơn trong phạm vi xem có kết quả
        khác. Loại đơn đã duyệt xuất, đang giao, đã giao và đã hủy. Giữ nguyên
        dữ liệu và trạng thái duyệt CRM.
      </p>
      {result.length > 0 && (
        <label>
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => {
              toggle(e.target.checked);
              more(8);
            }}
          />{" "}
          Xem cả đơn không đổi và đơn thiếu dữ liệu
        </label>
      )}
      {list.slice(0, limit).map((r) => (
        <a
          key={r.id}
          className="sc-row"
          target="_blank"
          rel="noopener"
          href={
            (m.portable ? "business.html" : "") +
            m.href("crm-orders", { view: r.id })
          }
        >
          <span>
            {r.id}
            <small>{r.status}</small>
          </span>
          <span className="sc-impact-state">
            {r.old === r.value ? r.value : r.old + " → " + r.value}
          </span>
          <ArrowUpRight size={16} />
        </a>
      ))}
      {list.length > limit && (
        <button onClick={() => more(limit + 8)}>Xem thêm</button>
      )}
    </section>
  );
}
export function Source({
  field,
  policy,
  to,
  actor,
}: {
  field: Rule;
  policy: Policy;
  to: number;
  actor: Actor;
}) {
  const link = useOf[field];
  const allowed =
    actor === "director" || actor === "manager" || actor === "sale";
  return (
    <>
      <div className="sc-tip">
        <strong>Đang được dùng ở · {link.area}</strong>
        <p>{link.check}</p>
        {field !== "bank" && (
          <small>
            Thay đổi chỉ áp dụng trong mô phỏng. Hồ sơ gốc và quyền thật giữ
            nguyên.
          </small>
        )}
      </div>
      {field === "bank" && actor === "director" && <DocumentImpact bank />}
      {(field === "credit" || field === "days") && allowed && (
        <Orders field={field} policy={policy} to={to} />
      )}
      {(field === "credit" || field === "days" || field === "bank") &&
        !allowed && (
          <p>Giám đốc có thể mở những đơn liên quan khi duyệt phiếu.</p>
        )}
    </>
  );
}
export function Replay({
  book,
  t,
  actor,
}: {
  book: Book;
  t: Ticket;
  actor: Actor;
}) {
  const rows = replay(book, t);
  const [tested, run] = useState(false);
  const match = rows && sameResult(t.comparison ?? rows, rows);
  return (
    <div className="sc-replay">
      <p>
        {t.comparison ? "Kết quả lúc trình" : "Dựng lại theo phiên bản cũ"} · v
        {t.version}
        {t.status === "Đã duyệt" ? " → v" + (t.version + 1) : ""}
      </p>
      {(t.comparison || rows) && <Comparison rows={t.comparison ?? rows!} />}
      <div className="sc-actions">
        <button type="button" onClick={() => run(true)}>
          <RotateCw size={15} /> Chạy lại phiếu #{t.id}
        </button>
        <a className="sc-row" href={"#" + useOf[t.key].target}>
          Đến {useOf[t.key].area}
          <ChevronRight size={16} />
        </a>
      </div>
      {tested && (
        <p role="status" className={match ? "sc-ok" : "sc-warn"}>
          {match
            ? t.comparison
              ? "Kết quả khớp bộ thử lúc trình."
              : "Đã dựng lại kết quả. Phiếu cũ chưa lưu bộ thử để so sánh."
            : "Kết quả khác hoặc thiếu lịch sử. Cần kiểm tra lại."}
        </p>
      )}
      {tested && match && (
        <>
          <p>
            Đối chiếu lại trên hồ sơ hiện có. Danh sách có thể đã thay đổi từ
            lúc trình.
          </p>
          <Source
            field={t.key}
            actor={actor}
            to={t.to}
            policy={policyAt(book, t.version)}
          />
        </>
      )}
    </div>
  );
}

export function Verification(ctx: Context) {
  const m = useSales();
  const bank = m.db.settings?.company?.bank;
  return (
    <article id="sc-audit-versions" tabIndex={-1}>
      <h2>
        <ShieldCheck size={20} />
        Đối soát phiên bản mô phỏng
      </h2>
      <p>
        Phiên bản chung v{ctx.book.version} · Chỉ cập nhật từng mục sau khi kiểm
        tra các phiếu liên quan.
      </p>
      {scopes.map((scope) => (
        <VerifyItem
          key={
            scope +
            ctx.book.version +
            ctx.book.received[scope] +
            ctx.companyVersion
          }
          {...ctx}
          scope={scope}
          bank={bank}
        />
      ))}
    </article>
  );
}
function VerifyItem({
  book,
  actor,
  scope,
  bank,
  change,
}: Context & { scope: string; bank?: string }) {
  const [checked, run] = useState(false);
  const info = reviewScope(book, scope, bank);
  const allowed = actor === "director" || actor === "admin";
  const last = info.requests[0];
  const visible = info.requests.filter(
    (r) => actor === "director" || actor === r.actor,
  );
  const [error, warn] = useState("");
  function sync() {
    try {
      const next = acknowledge(book, actor, scope, bank, book.version);
      change(
        next,
        "Đã đối soát " +
          scope +
          " v" +
          info.wanted +
          " · " +
          info.tested +
          " tình huống",
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Hãy kiểm tra lại.");
    }
  }
  return (
    <section className="sc-check" id={"sc-audit-" + scope} tabIndex={-1}>
      <div className="sc-row">
        <span>
          {scope}
          <small>
            Đã nhận v{info.received} · Cần v{info.wanted} ·{" "}
            {info.pending ? "Cần đối soát" : "Khớp quy định"}
          </small>
        </span>
        {!info.pending && <CheckCircle2 size={17} />}
        {(allowed || visible.length > 0) && (
          <button
            type="button"
            aria-expanded={checked}
            aria-label={"Kiểm tra lại " + scope}
            onClick={() => run(!checked)}
          >
            {checked ? "Thu gọn" : "Kiểm tra lại"}
          </button>
        )}
      </div>
      {checked && (
        <div className="sc-tip">
          {last && visible.includes(last) && (
            <p>
              #{last.id} · {actors[last.actor]} trình · {rules[last.key].label}{" "}
              · {display(last.key, last.from)} → {display(last.key, last.to)}
            </p>
          )}
          <p
            role="status"
            className={info.problems.length ? "sc-warn" : "sc-ok"}
          >
            {info.problems.length
              ? info.problems.join(" ")
              : last
                ? "Đã kiểm tra " +
                  info.tested +
                  " tình huống trên " +
                  info.requests.length +
                  " phiếu. Giá trị hiện tại khớp lịch sử duyệt."
                : "Đang dùng phiên bản ban đầu."}
          </p>
          {last && (
            <a href={"#" + useOf[last.key].target} className="sc-row">
              Mở nơi sử dụng <ChevronRight size={16} />
            </a>
          )}
          {info.pending && allowed && (
            <button
              type="button"
              className="sc-primary"
              disabled={!!info.problems.length}
              onClick={sync}
            >
              Đồng bộ mẫu
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}
