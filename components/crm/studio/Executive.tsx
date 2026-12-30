import { Artwork } from "./Artwork";
import { useState } from "react";
import {
  ArrowUpRight,
  Clock3,
  ClipboardCheck,
  ChevronRight,
  Layers3,
  ArrowRight,
} from "lucide-react";
import { useSales } from "../useSales";
import type { Open } from "../workspace/Boards";
import { sliceValue } from "../../../lib/crm/dashboard";
import { short, vi, sum, cash } from "../../../lib/crm/sales-calc";
import { linkTo } from "../../../lib/crm/quick-find";
import { salesBrands } from "../../../lib/crm/sales-model";
import type { Figures } from "../../../lib/crm/workspace";
import { percent } from "../../../lib/crm/workspace-overview";
import { photo, illustration } from "./photos";
type Props = { f: Figures; open: Open };

export function Period({ f }: { f: Figures }) {
  const m = useSales();
  const change = (key: string, value: string) =>
    m.set({ [key]: value, pick: "", page: "", panel: "", with: "" });
  return (
    <div className="at at-tools at-period">
      <div className="at-switch">
        {["Hôm nay", "Tuần", "Tháng", "Quý", "Năm"].map((label) => (
          <button
            key={label}
            aria-pressed={f.key === label}
            onClick={() => change("period", label)}
          >
            {label}
          </button>
        ))}
      </div>
      <small>
        {vi(f.from)} – {vi(f.to)}
      </small>
      {m.leader && (
        <select
          aria-label="Phạm vi điều hành"
          value={f.mine ? "Của tôi" : ""}
          onChange={(e) => change("scope", e.target.value)}
        >
          <option value="">
            {m.role === "director" ? "Toàn công ty" : "Cả nhóm"}
          </option>
          <option>Của tôi</option>
        </select>
      )}
      <select
        aria-label="Nhãn hàng điều hành"
        value={f.brand}
        onChange={(e) => change("brand", e.target.value)}
      >
        <option value="">Mọi thương hiệu</option>
        {salesBrands.map((b) => (
          <option key={b}>{b}</option>
        ))}
      </select>
    </div>
  );
}
export function Ribbon({ f, open }: Props) {
  const { portable } = useSales();
  const value = (key: string) =>
    sliceValue(f.panels[key], f.panels[key].slices[0]);
  const revenue = value("doanh-so"),
    goal = f.brand ? 0 : f.goal,
    receipts = value("da-thu"),
    left = value("con-phai-thu");
  const late = sum(f.panels["con-phai-thu"].slices[0].entries, (e) =>
    sum(e.points, ([date, n]) => (date < f.input.today ? n : 0)),
  );
  return (
    <div className="at at-ribbon">
      <Artwork src={photo(portable, "c-bietthu")} alt="" />
      <button onClick={() => open("doanh-so")}>
        <span>
          Doanh số đã ghi <ArrowUpRight size={15} />
        </span>
        <strong>{short(revenue)}</strong>
        {goal > 0 ? (
          <>
            <progress max={goal} value={Math.min(goal, Math.max(0, revenue))} />
            <small>
              {percent(revenue, goal)} mục tiêu {short(goal)}
            </small>
          </>
        ) : (
          <small>{f.brand || "Chưa đặt mục tiêu"}</small>
        )}
      </button>
      <button onClick={() => open("da-thu")}>
        <span>Đã thu</span>
        <b>{short(receipts)}</b>
        <small>Tiền về trong kỳ</small>
      </button>
      <button onClick={() => open("con-phai-thu")}>
        <span>Còn phải thu</span>
        <b>{short(left)}</b>
        <small>Đơn đặt trong kỳ</small>
      </button>
      <button onClick={() => open("con-phai-thu")}>
        <span>Trong đó quá hạn</span>
        <b>{short(late)}</b>
        <small>
          {left ? percent(late, left) + " số còn phải thu" : "Không còn dư nợ"}
        </small>
      </button>
    </div>
  );
}

function Curve({ f, open }: Props) {
  const panel = f.panels["luy-ke"],
    items = panel.slices;
  const [focus, point] = useState(-1);
  const idx = focus >= 0 && items[focus] ? focus : items.length - 1;
  const data = items.map((s) => sliceValue(panel, s)),
    past = items.map((s) => s.prior ?? 0);
  const goal = f.brand ? 0 : f.goal,
    hi = Math.max(1, goal, ...data, ...past),
    lo = Math.min(0, ...data, ...past);
  const x = (i: number) => 70 + ((i + 1) * 615) / Math.max(1, data.length),
    y = (n: number) => 177 - (151 * (n - lo)) / (hi - lo);
  const path = (ns: number[]) =>
    "M70," + y(0) + ns.map((n, i) => " L" + x(i) + "," + y(n)).join("");
  const hasPrior = items.some((s) => s.prior != null);
  return (
    <article className="at-card at-line">
      <div className="at-heading">
        <h3>Doanh số lũy kế</h3>
        <button onClick={() => open("luy-ke")}>
          Phân tích <ArrowUpRight size={15} />
        </button>
      </div>
      {!items.length ? (
        <p>Chọn ngày kết thúc sau ngày bắt đầu.</p>
      ) : (
        <>
          <div className="at-legend">
            <span>
              Kỳ này <b>{short(data[idx])}</b>
            </span>
            {hasPrior && (
              <span>
                Kỳ trước <b>{short(past[idx])}</b>
              </span>
            )}
            {goal > 0 && <span>Mục tiêu {short(goal)}</span>}
          </div>
          <svg
            viewBox="0 0 720 214"
            role="img"
            aria-label={
              "Lũy kế đến " + vi(items[idx].key) + " đạt " + cash(data[idx])
            }
          >
            <defs>
              <linearGradient id="at-sky" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#2982e3" stopOpacity=".27" />
                <stop offset="1" stopColor="#2982e3" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4].map((i) => {
              const n = Math.round(lo + ((hi - lo) * i) / 4);
              return (
                <g key={i}>
                  <path
                    d={"M70 " + y(n) + "h615"}
                    stroke="currentColor"
                    opacity=".14"
                  />
                  <text
                    x="62"
                    y={y(n) + 4}
                    textAnchor="end"
                    fill="currentColor"
                    fontSize="12"
                  >
                    {short(n)}
                  </text>
                </g>
              );
            })}
            {goal > 0 && (
              <path
                d={"M70 " + y(goal) + "h615"}
                stroke="#c69646"
                strokeDasharray="6 5"
                strokeWidth="2"
              />
            )}
            <path d={path(data) + " L685," + y(0) + " Z"} fill="url(#at-sky)" />
            {hasPrior && (
              <path
                d={path(past)}
                fill="none"
                stroke="#96a8be"
                strokeWidth="2.4"
                strokeDasharray="7 5"
              />
            )}
            <path
              d={path(data)}
              fill="none"
              stroke="var(--at-blue)"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {items.map((s, i) => (
              <g key={s.key}>
                <circle
                  cx={x(i)}
                  cy={y(data[i])}
                  r={idx === i ? 6 : 4}
                  stroke="var(--at-surface)"
                  strokeWidth="2"
                  fill="var(--at-blue)"
                />
                <text
                  textAnchor="middle"
                  x={x(i)}
                  y="202"
                  fill="currentColor"
                  fontSize="13"
                >
                  {vi(s.key).slice(0, 5)}
                </text>
              </g>
            ))}
          </svg>
          <div className="at-points">
            {items.map((s, i) => (
              <button
                key={s.key}
                title={s.label + " · " + cash(data[i])}
                aria-label={s.label + " · " + cash(data[i])}
                onMouseEnter={() => point(i)}
                onFocus={() => point(i)}
                onClick={() => open("luy-ke", s.key)}
              />
            ))}
          </div>
        </>
      )}
    </article>
  );
}
export function Executive({ f, open }: Props) {
  const m = useSales();
  const queue = [
    ...f.approvals.slice(0, 2),
    ...f.tasks,
    ...f.approvals.slice(2),
  ].slice(0, 4);
  return (
    <div className="at at-dashboard">
      <Curve f={f} open={open} />
      <article className="at-card">
        <div className="at-heading">
          <h3>Cần bạn xử lý</h3>
          <a
            href={m.href("crm-workspace", {
              desk: "tasks",
              scope: m.params.scope || "",
            })}
          >
            Xem tất cả <ArrowRight size={14} />
          </a>
        </div>
        {queue.map((row) => {
          const approval = f.approvals.includes(row),
            Icon = approval ? ClipboardCheck : Clock3;
          return (
            <a key={row.id} className="at-row" href={m.href(...linkTo(row))}>
              <i
                data-tone={
                  approval ? "gold" : row.date < m.today ? "red" : "blue"
                }
              >
                <Icon size={18} />
              </i>
              <span>
                <b>{row.name || row.id}</b>
                <small>
                  {approval
                    ? "Chờ quyết định"
                    : row.date < m.today
                      ? "Quá hạn"
                      : "Hôm nay"}{" "}
                  · {vi(row.date)}
                </small>
              </span>
              <ChevronRight size={16} />
            </a>
          );
        })}
        {!queue.length && <p>Đã xử lý hết yêu cầu và việc đến hạn.</p>}
      </article>
      <div className="at-four">
        {["co-hoi", "tuoi-no", "nhan-vien", "ma"].map((key) => {
          const panel = f.panels[key],
            all = panel.slices.map((s) => ({
              ...s,
              value: sliceValue(panel, s),
            })),
            max = Math.max(1, ...all.map((s) => Math.abs(s.value))),
            top = ["ma", "nhan-vien"].includes(key)
              ? all.sort((a, b) => b.value - a.value).slice(0, 4)
              : all;
          return (
            <article className="at-card" key={key}>
              <div className="at-heading">
                <h3>
                  {key === "ma"
                    ? "Hàng bán nổi bật"
                    : key === "nhan-vien"
                      ? "Doanh số theo Sale"
                      : panel.name}
                </h3>
                <button
                  aria-label={"Chi tiết " + panel.name}
                  onClick={() => open(key)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </div>
              <small>
                {panel.everything ? "Không giới hạn kỳ" : "Trong kỳ đã chọn"}
              </small>
              {top.map((s) => (
                <button
                  key={s.key}
                  className="at-bar"
                  onClick={() => open(key, s.key)}
                >
                  {key === "ma" && (
                    <Artwork
                      alt=""
                      src={photo(
                        m.portable,
                        illustration(m.db[s.key]?.name || s.label),
                      )}
                    />
                  )}
                  <span>
                    <span title={s.label}>
                      {key === "ma" && m.db[s.key]?.kind === "product"
                        ? m.db[s.key].name
                        : s.label}
                    </span>
                    <em>
                      <i
                        style={{ width: (Math.abs(s.value) * 100) / max + "%" }}
                      />
                    </em>
                  </span>
                  <b>{short(s.value)}</b>
                </button>
              ))}
              {!top.length && <p>Chưa phát sinh.</p>}
            </article>
          );
        })}
      </div>
      <div className="at-divider">
        <Layers3 size={16} /> Tiến trình và bảng phân tích chi tiết
      </div>
    </div>
  );
}
