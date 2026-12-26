import { useState } from "react";
import {
  ArrowUpRight,
  FileCheck2,
  FileClock,
  FileX2,
  Search,
} from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import { searchApp } from "../../../components/crm/launcher-behavior";
import { documentImpact, type Footprint } from "../logic/documentImpact";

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
      (count.review ? "review" : "all"),
  );
  const [kind, choose] = useState("all"),
    [query, search] = useState(""),
    [ver, select] = useState("all"),
    [limit, more] = useState(10);
  const versions = [...new Set(rows.map((row) => row.version))].sort(
    (a, b) => b - a,
  );
  const filtered = rows.filter(
    (r) =>
      (state === "all" || state === r.state) &&
      (kind === "all" || r.kind === kind) &&
      (ver === "all" || String(r.version) === ver) &&
      searchApp(r.id + " " + r.status).includes(searchApp(query)),
  );
  function reset(next: Footprint | "all") {
    pick(next);
    choose("all");
    search("");
    select("all");
    more(10);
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
          Đổi thông tin công ty sẽ yêu cầu xem lại {byKind.quote} báo giá và{" "}
          {byKind.order} đơn hàng trước khi phát hành. Chỉ tính hồ sơ trong phạm
          vi xem.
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
              more(10);
            }}
          />
        </label>
        {!bank && (
          <select
            aria-label="Loại chứng từ"
            value={kind}
            onChange={(e) => {
              choose(e.target.value);
              more(10);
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
            more(10);
          }}
        >
          <option value="all">Mọi phiên bản</option>
          {versions.map((v) => (
            <option key={v} value={v}>
              Mẫu v{v}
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
      {filtered.slice(0, limit).map((r) => (
        <a
          className="sc-row"
          key={r.id}
          target="_blank"
          rel="noopener"
          href={
            (m.portable ? "business.html" : "") +
            m.href(r.kind === "quote" ? "crm-quotes" : "crm-orders", {
              view: r.id,
            })
          }
        >
          <span>
            {r.id}{" "}
            <small>
              {r.kind === "quote" ? "Báo giá" : "Đơn hàng"} · {r.status}
            </small>
          </span>
          <span className={"sc-impact-state " + r.state}>
            {r.state === "review"
              ? "Xem lại trước khi " + (r.kind === "quote" ? "gửi" : "xác nhận")
              : r.state === "fixed"
                ? "Giữ nguyên khi in lại"
                : "Đã ngừng hoặc hủy"}
            <small>Mẫu v{r.version}</small>
          </span>
          <ArrowUpRight size={16} />
        </a>
      ))}
      {!filtered.length && (
        <p>
          {rows.length
            ? "Không có chứng từ phù hợp. Bấm Bỏ lọc để xem lại."
            : "Chưa có chứng từ trong phạm vi này."}
        </p>
      )}
      {filtered.length > limit && (
        <button type="button" onClick={() => more(limit + 10)}>
          Xem thêm {Math.min(10, filtered.length - limit)} hồ sơ
        </button>
      )}
    </section>
  );
}
