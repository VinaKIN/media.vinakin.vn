import { useState } from "react";
import {
  ChevronRight,
  ChevronLeft,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  FileCheck2,
  FileClock,
  FileX2,
  Search,
} from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import { searchApp } from "../../../components/crm/launcher-behavior";
import { documentImpact, type Footprint } from "../logic/documentImpact";

import { documentPeriod } from "../logic/overview";
const states = [
  ["review", "Cần xem lại", FileClock],
  ["fixed", "Giữ mẫu đã phát hành", FileCheck2],
  ["closed", "Đã ngừng hoặc hủy", FileX2],
] as const;

export function CompanyCounts() {
  const m = useSales();
  const impact = documentImpact(
    [...m.rows("quote"), ...m.rows("order")],
    m.db.settings,
  );
  return (
    <div className="panel" aria-label="Tác động của thay đổi thông tin công ty">
      <strong>Nếu đổi thông tin công ty</strong>
      <p>
        {impact.byKind.quote} báo giá và {impact.byKind.order} đơn hàng chưa
        phát hành cần xem lại mẫu in.
      </p>
      <p>
        {impact.count.fixed} chứng từ đã phát hành giữ mẫu cũ ·{" "}
        {impact.count.closed} hồ sơ đã ngừng hoặc hủy.
      </p>
      <a
        href={
          m.portable ? "settings.html#prints/review" : "/settings#prints/review"
        }
        target="_blank"
        rel="noopener"
      >
        Đối chiếu danh sách trong tab mới
      </a>
    </div>
  );
}
export function DocumentImpact({
  bank = false,
  initial = "",
}: {
  bank?: boolean;
  initial?: string;
}) {
  const m = useSales();
  const version = m.db.settings?.companyVersion ?? 1;
  const { rows, count, byKind } = documentImpact(
    [...m.rows("quote"), ...m.rows("order")],
    m.db.settings,
    bank ? "bank" : "company",
  );
  const [state, pick] = useState<Footprint | "all">(
    states.find(([key]) => key === initial)?.[0] ??
      (count.review && !documentPeriod(initial) ? "review" : "all"),
  );
  const [kind, choose] = useState("all"),
    [query, search] = useState(""),
    [ver, select] = useState("all"),
    [month, period] = useState(documentPeriod(initial)),
    [sort, orderBy] = useState<"date" | "id">("date"),
    [desc, direction] = useState(true),
    [start, page] = useState(0);
  const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))]
    .sort()
    .reverse();
  const versions = [...new Set(rows.map((row) => row.version))].sort(
    (a, b) => b - a,
  );
  const term = searchApp(query);
  const filtered = rows
    .filter(
      (r) =>
        (state === "all" || state === r.state) &&
        (!month || r.date.startsWith(month)) &&
        (kind === "all" || r.kind === kind) &&
        (ver === "all" || String(r.version) === ver) &&
        searchApp(r.id + " " + r.status).includes(term),
    )
    .sort(
      (a, b) =>
        (desc ? -1 : 1) *
        a[sort].localeCompare(b[sort], "vi", { numeric: true }),
    );
  const offset = Math.min(
    start,
    Math.max(0, Math.ceil(filtered.length / 20) - 1) * 20,
  );
  function sortHead(key: "date" | "id", label: string) {
    return (
      <th
        aria-sort={sort === key ? (desc ? "descending" : "ascending") : "none"}
      >
        <button
          type="button"
          onClick={() => {
            orderBy(key);
            direction(key === sort ? !desc : key === "date");
            page(0);
          }}
        >
          {label}
          {sort === key &&
            (desc ? <ArrowDown size={15} /> : <ArrowUp size={15} />)}
        </button>
      </th>
    );
  }
  function reset(next: Footprint | "all") {
    pick(next);
    period("");
    choose("all");
    search("");
    select("all");
    page(0);
  }
  return (
    <section
      className="sc-impact"
      aria-label={
        bank ? "Ảnh hưởng tới đề nghị thanh toán" : "Đang được dùng ở"
      }
    >
      <div className="sc-impact-head">
        <h3>{bank ? "Tác động tới đề nghị thanh toán" : "Đang được dùng ở"}</h3>
        <span className="sc-flag">Mẫu công ty v{version}</span>
      </div>
      {bank ? (
        <p>
          Tài khoản chỉ hiện trên đề nghị thanh toán. Có {byKind.order} đơn chưa
          xác nhận sẽ dùng mẫu mới khi xác nhận. Báo giá không in tài khoản.
        </p>
      ) : (
        <p>
          Khi đổi mẫu, cần xem lại {byKind.quote} báo giá và {byKind.order} đơn
          hàng trong phạm vi xem.
        </p>
      )}
      <div className="sc-impact-totals">
        {states.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            aria-pressed={state === key}
            onClick={() => reset(state === key ? "all" : key)}
          >
            <Icon size={20} />
            <span>
              <b>{count[key]}</b>
              {label}
            </span>
          </button>
        ))}
      </div>
      <div className="sc-impact-tools">
        <label>
          <Search size={16} />
          <input
            type="search"
            aria-label="Tìm mã hoặc trạng thái"
            placeholder="Mã hoặc trạng thái"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              page(0);
            }}
          />
        </label>
        {!bank && (
          <select
            aria-label="Loại chứng từ"
            value={kind}
            onChange={(e) => {
              choose(e.target.value);
              page(0);
            }}
          >
            <option value="all">Mọi chứng từ</option>
            <option value="quote">Báo giá</option>
            <option value="order">Đơn hàng</option>
          </select>
        )}
        <select
          aria-label="Phiên bản mẫu"
          value={ver}
          onChange={(e) => {
            select(e.target.value);
            page(0);
          }}
        >
          <option value="all">Mọi phiên bản</option>
          {versions.map((v) => (
            <option key={v} value={v}>
              Mẫu v{v}
            </option>
          ))}
        </select>
        <select
          aria-label="Tháng lập"
          value={month}
          onChange={(e) => {
            period(e.target.value);
            page(0);
          }}
        >
          <option value="">Mọi tháng</option>
          {months.map((k) => (
            <option key={k} value={k}>
              {k.split("-").reverse().join("/")}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => reset("all")}>
          Bỏ lọc
        </button>
      </div>
      <small role="status">
        {filtered.length} / {rows.length} hồ sơ · Mở mã trong tab mới để giữ kết
        quả lọc.
      </small>
      {!!filtered.length && (
        <div className="sc-ledger">
          <table aria-label="Chứng từ và mẫu in">
            <thead>
              <tr>
                {sortHead("id", "Mã chứng từ")}
                {sortHead("date", "Ngày lập")}
                <th>Trạng thái</th>
                <th>Mẫu</th>
                <th>Khi đổi mẫu</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(offset, offset + 20).map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <a
                      className="sc-row"
                      href={
                        (m.portable ? "business.html" : "") +
                        m.href(
                          r.kind === "quote" ? "crm-quotes" : "crm-orders",
                          { view: r.id },
                        )
                      }
                      target="_blank"
                      rel="noopener"
                    >
                      <span>
                        {r.id}
                        <small>
                          {r.kind === "quote" ? "Báo giá" : "Đơn hàng"}
                        </small>
                      </span>
                      <ArrowUpRight size={15} />
                    </a>
                  </th>
                  <td>{r.date.split("-").reverse().join("/")}</td>
                  <td>{r.status}</td>
                  <td>
                    <span className="sc-version">v{r.version}</span>
                  </td>
                  <td>
                    <span className={"sc-pill " + r.state}>
                      {r.state === "review"
                        ? "Xem lại trước khi " +
                          (r.kind === "quote" ? "gửi" : "xác nhận")
                        : r.state === "fixed"
                          ? "Giữ nguyên khi in lại"
                          : "Đã ngừng hoặc hủy"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length > 20 && (
            <div className="sc-pages">
              <button
                type="button"
                disabled={offset === 0}
                aria-label="Trang trước"
                onClick={() => page(offset - 20)}
              >
                <ChevronLeft size={16} />
              </button>
              <span aria-live="polite">
                {offset + 1}–{Math.min(filtered.length, offset + 20)} /{" "}
                {filtered.length}
              </span>
              <button
                type="button"
                aria-label="Trang tiếp"
                disabled={offset + 20 >= filtered.length}
                onClick={() => page(offset + 20)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      )}
      {!filtered.length && (
        <p>
          {rows.length
            ? "Không có chứng từ phù hợp. Bấm Bỏ lọc để xem lại."
            : "Chưa có chứng từ trong phạm vi này."}
        </p>
      )}
    </section>
  );
}
