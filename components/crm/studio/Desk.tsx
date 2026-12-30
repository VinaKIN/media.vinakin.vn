import { useSetting } from "../Appearance";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck,
  ChartNoAxesCombined,
  ClipboardList,
  Images,
  MessagesSquare,
  Tags,
  Workflow,
  Wallet,
  Rows3,
  ChevronRight,
  Truck,
} from "lucide-react";
import { ImportWizard } from "../../../shared/record/ImportWizard";
import { useSales } from "../useSales";
import { list, type Row } from "../../../lib/crm/sales-model";
import { linkTo } from "../../../lib/crm/quick-find";
import { norm } from "../../../lib/crm/relations";
import { figures } from "../../../lib/crm/workspace";
import { cash, short, dues, days, vi, sum } from "../../../lib/crm/sales-calc";
import {
  cashBands,
  programs,
  ruleCandidates,
  checkIntake,
  inputRows,
} from "../../../lib/crm/atelier";
import { connectTab } from "../web/names";
import { leadTab } from "../../../lib/crm/after-view";

import { Service } from "./Service";
import { Gallery, Offers, DealerPreview } from "./Shop";
import { FollowUp } from "./FollowUp";
import { Conversation } from "./Conversation";
const pages = [
  {
    slug: "crm-deals",
    key: "follow",
    title: "Theo sát cơ hội",
    icon: ClipboardList,
    body: FollowUp,
  },
  {
    slug: "crm-workspace",
    key: "tasks",
    title: "Việc của tôi",
    icon: ClipboardList,
    body: Tasks,
  },
  {
    slug: "crm-customers",
    key: "inbox",
    title: "Nhận dữ liệu",
    icon: Rows3,
    body: Intake,
  },
  {
    slug: "crm-activities",
    key: "chat",
    title: "Trao đổi",
    icon: MessagesSquare,
    body: Conversation,
  },
  {
    slug: "crm-orders",
    key: "cash",
    title: "Dòng tiền",
    icon: Wallet,
    body: Money,
  },
  {
    slug: "crm-products",
    key: "gallery",
    title: "Bộ sưu tập",
    icon: Images,
    body: Gallery,
  },
  {
    slug: "crm-pricing-policy",
    key: "offers",
    title: "Khuyến mại",
    icon: Tags,
    body: Offers,
  },
  {
    slug: "crm-customers",
    key: "partner",
    title: "Góc đại lý",
    icon: Truck,
    body: DealerPreview,
    admin: true,
  },
  {
    slug: "crm-activities",
    key: "service",
    title: "Lắp đặt & bảo hành",
    icon: CalendarCheck,
    body: Service,
    admin: true,
  },
  {
    slug: "crm-all",
    key: "rules",
    title: "Tự động hóa",
    icon: Workflow,
    body: Rules,
    admin: true,
  },
  {
    slug: "crm-reports",
    key: "forecast",
    title: "Dự thu",
    icon: ChartNoAxesCombined,
    body: Money,
  },
] as const;
export function Desk() {
  const [luxury] = useSetting("vk.crm.style.v1", "luxury", "classic");
  const m = useSales(),
    p = m.params;
  if (p.view || p.op || p.tab || m.invalid) return null;
  const allowed = pages.filter((x) => !("admin" in x) || m.leader);
  const selected = allowed.find((x) => x.key === p.desk && m.slug === x.slug);
  const items = allowed.filter(
    (x) =>
      m.slug === "crm-all" ||
      (m.slug === "crm-workspace" && !["forecast", "follow"].includes(x.key)) ||
      x.slug === m.slug ||
      (m.slug === "crm-deals" && ["tasks", "chat"].includes(x.key)) ||
      (m.slug === "crm-customers" && ["follow", "chat"].includes(x.key)) ||
      (m.slug === "crm-quotes" && ["gallery", "offers"].includes(x.key)) ||
      (m.slug === "crm-ai-center" && x.key === "rules"),
  );
  if (p.desk && !selected)
    return (
      <div className="at at-tools" role="status">
        Mục này không khả dụng trong phạm vi hiện tại.{" "}
        <a href={m.href(m.slug)}>Quay lại</a>
      </div>
    );
  if (!items.length) return null;
  return (
    <div className="at at-desk">
      <details className="vk-desk-links" key={m.slug + String(luxury)} open={luxury || !!selected || m.slug === "crm-all"}><summary>Tiện ích kinh doanh · {items.length}</summary>
      <nav aria-label="Tiện ích kinh doanh" className="at-tools at-nav">
        {selected && (
          <a href={m.href(m.slug)}>
            <ArrowLeft size={15} />
            Quay lại
          </a>
        )}
        {items.map((x) => (
          <a
            key={x.key}
            href={m.href(x.slug, { desk: x.key })}
            aria-current={selected === x ? "page" : undefined}
          >
            <x.icon size={16} />
            {x.title}
          </a>
        ))}
      </nav></details>
      {selected && (
        <section
          className="at-pane"
          key={selected.key + "-" + m.role + "-" + (m.sellerRep || "")}
        >
          <div className="at-heading">
            <h2>{selected.title}</h2>
            <small>{vi(m.today)} · Bản thử cục bộ</small>
          </div>
          <selected.body />
        </section>
      )}
    </div>
  );
}
export function Records({
  rows,
  empty = "Không có hồ sơ phù hợp.",
}: {
  rows: Row[];
  empty?: string;
}) {
  const m = useSales();
  return (
    <div className="at-list">
      {rows.map((row) => (
        <a className="at-row" key={row.id} href={m.href(...linkTo(row))}>
          <span>
            <b>{row.name || row.id}</b>
            <small>
              {row.id} · {row.rep || "Chưa phân công"} · {vi(row.date)}
            </small>
          </span>
          {row.status}
          <ChevronRight size={15} />
        </a>
      ))}
      {!rows.length && <p>{empty}</p>}
    </div>
  );
}
function Tasks() {
  const m = useSales(),
    [q, search] = useState("");
  const f = figures(m.db, m.role, m.today, m.params, m.stock);
  const sources = [
    ["Chờ quyết định", f.approvals],
    ["Việc đến hạn", f.tasks],
    [
      "Cơ hội chưa có lịch",
      ruleCandidates(programs[6], m.db, m.today).filter(f.own),
    ],
  ] as const;
  return (
    <>
      <div className="at-tools">
        <input
          type="search"
          aria-label="Tìm việc"
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder="Tên, mã, phụ trách"
        />
        <a href={m.href("crm-activities", { view: "new" })}>
          Tạo việc <ArrowUpRight size={16} />
        </a>
        <a href={m.href("crm-ai-center")}>Gợi ý từ trợ lý</a>
      </div>
      <div className="at-three">
        {sources.map(([label, records]) => {
          const shown = records.filter((r) =>
            norm(r.name + " " + r.id + " " + r.rep).includes(norm(q)),
          );
          return (
            <article className="at-card" key={label}>
              <h3>
                {label} · {shown.length}
              </h3>
              <Records rows={shown} />
            </article>
          );
        })}
      </div>
    </>
  );
}
function Money() {
  const m = useSales(),
    p = m.params;
  const weeks = p.horizon === "13" ? 13 : 5;
  const items = list(m.db, "order")
    .flatMap((order) => dues(order).map((x) => ({ ...x, order })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const bands = cashBands(m.today, weeks, items),
    max = Math.max(1, ...bands.map((b) => b.amount));
  const picked = bands.find((b) => b.label === p.band),
    shown = items.filter((x) => !picked || picked.contains(x.date));
  const [scenario, change] = useState(0);
  const amount = sum(bands.slice(1, -1), (b) => b.amount);
  return (
    <>
      <div className="at-tools">
        <div className="at-switch">
          {[5, 13].map((n) => (
            <button
              key={n}
              aria-pressed={weeks === n}
              onClick={() => m.set({ horizon: String(n), band: "" })}
            >
              {n} tuần tới
            </button>
          ))}
        </div>
        <button onClick={() => m.set({ band: "" })}>Tất cả kỳ</button>
        <a href={m.href("crm-reports", { tab: "Công nợ" })}>
          Báo cáo công nợ <ArrowUpRight size={15} />
        </a>
      </div>
      <div className="at-split">
        <article className="at-card">
          <h3>Dự thu theo lịch · {short(amount)}</h3>
          <p>Chưa gồm nợ quá hạn và khoản sau kỳ. Bấm một kỳ để đối chiếu.</p>
          {bands.map((b, i) => (
            <button
              key={b.label}
              className="at-bar"
              aria-pressed={picked === b}
              onClick={() => m.set({ band: picked === b ? "" : b.label })}
            >
              <span>
                <span>
                  {b.label}
                  {i > 0 && i <= weeks
                    ? " · " + vi(b.start) + " – " + vi(b.end)
                    : ""}
                </span>
                <em>
                  <i
                    style={{
                      width: (b.amount * 100) / max + "%",
                      background: i === 0 ? "var(--at-red)" : undefined,
                    }}
                  />
                </em>
              </span>
              <b>{short(b.amount)}</b>
            </button>
          ))}
          <div className="at-callout">
            <label>
              Giả định thu {scenario}% nợ quá hạn
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={scenario}
                onChange={(e) => change(Number(e.target.value))}
              />
            </label>
            <b>
              Dự kiến{" "}
              {cash(amount + Math.round((bands[0].amount * scenario) / 100))}
            </b>
            <small>Chỉ tính thử, không ghi thu.</small>
          </div>
        </article>
        <article className="at-card">
          <h3>
            {picked?.label || "Lịch phải thu"} · {shown.length} khoản
          </h3>
          <p>
            {cash(sum(shown, (x) => x.amount))} · Mở đơn để xem lịch và ghi thu
            theo quyền.
          </p>
          <div className="at-list">
            {shown.map(({ order, date, amount }, i) => (
              <a
                key={order.id + date + i}
                className="at-row"
                href={m.href("crm-orders", { view: order.id })}
              >
                <span>
                  <b>{m.db[order.customer || ""]?.name || order.id}</b>
                  <small>
                    {order.id} · {vi(date)}
                    {date < m.today
                      ? " · Trễ " + days(date, m.today) + " ngày"
                      : ""}
                  </small>
                </span>
                <strong>{cash(amount)}</strong>
                <ChevronRight size={15} />
              </a>
            ))}
            {!shown.length && <p>Không có khoản đến hạn.</p>}
          </div>
        </article>
      </div>
    </>
  );
}
function Rules() {
  const m = useSales(),
    p = m.params,
    rule = programs.find((x) => x.id === p.rule) ?? programs[0];
  const [history, record] = useState<string[]>([]),
    [enabled, turn] = useState<string[]>([]);
  const rows = ruleCandidates(rule, m.db, m.today),
    active = enabled.includes(rule.id);
  return (
    <>
      <p>
        26 điều kiện đối chiếu hồ sơ hiện có. Chỉ chạy thử trong màn hình này,
        không tạo việc hay gửi tin thật.
      </p>
      <div className="at-split">
        <div className="at-card at-list">
          {programs.map((x, i) => (
            <button
              key={x.id}
              className="at-row"
              aria-pressed={x === rule}
              onClick={() => m.set({ rule: x.id })}
            >
              <span>
                <b>
                  {i + 1}. {x.label}
                </b>
                <small>
                  {x.next}
                  {enabled.includes(x.id) ? " · Đã bật thử" : ""}
                </small>
              </span>
              <strong>{ruleCandidates(x, m.db, m.today).length}</strong>
            </button>
          ))}
        </div>
        <article className="at-card">
          <h3>{rule.label}</h3>
          <p>
            {rows.length} hồ sơ → {rule.next}
          </p>
          <div className="at-tools">
            <button
              aria-pressed={active}
              onClick={() =>
                turn(
                  active
                    ? enabled.filter((id) => id !== rule.id)
                    : [...enabled, rule.id],
                )
              }
            >
              {active ? "Dừng thử" : "Bật thử"}
            </button>
            <button
              className="at-main"
              disabled={!active || !rows.length}
              onClick={() =>
                record((old) => [
                  ...new Set([
                    ...rows.map(
                      (r) => rule.label + " · " + r.id + " → " + rule.next,
                    ),
                    ...old,
                  ]),
                ])
              }
            >
              Chạy thử {rows.length} hồ sơ
            </button>
          </div>
          <details>
            <summary>Nhật ký mô phỏng · {history.length}</summary>
            <p>Mỗi hồ sơ và quy tắc chỉ ghi một lần trong phiên này.</p>
            <div className="at-list">
              {history.map((x) => (
                <p key={x}>{x}</p>
              ))}
            </div>
          </details>
          <Records rows={rows} />
        </article>
      </div>
    </>
  );
}
function Intake() {
  const m = useSales(),
    [text, edit] = useState(""),
    [issues, filter] = useState(false),
    [transfer, prepare] = useState("");
  const raw = inputRows(text),
    rows = checkIntake(
      raw,
      [
        ...list(m.db, "customer"),
        ...list(m.db, "lead"),
        ...list(m.db, "contact"),
      ].map((r) => r.phone || ""),
    );
  const ok = rows.filter((x) => x.state === "Sẵn sàng");
  return (
    <>
      <div className="at-tools">
        <a href={m.href("crm-customers", { tab: leadTab })}>
          Hộp thư tiềm năng
        </a>
        {m.leader && (
          <a href={m.href("crm-customers", { tab: connectTab })}>
            Kết nối website
          </a>
        )}
        <a href={m.href("crm-all", { op: "action-import" })}>Nhập từ Excel</a>
      </div>
      <div className="at-split">
        <article className="at-card">
          <h3>Kiểm tra trước khi nhập</h3>
          <p>
            Dán ba cột từ Excel, không gồm tiêu đề. Mỗi dòng gồm tên, điện
            thoại, nhu cầu. Dùng dữ liệu giả định.
          </p>
          <textarea
            rows={8}
            maxLength={40000}
            aria-label="Dán danh sách từ Excel"
            value={text}
            onChange={(e) => edit(e.target.value)}
            placeholder="Tên    Điện thoại    Nhu cầu"
          />
          <div className="at-tools">
            <button
              onClick={() =>
                edit(
                  "Minh An\t0900000995\tGERTIO\nNam Hà\t+84 900000995\tROMADIO\nAn Phúc\t\tCMECH",
                )
              }
              disabled={!!text}
            >
              Dùng 3 dòng mẫu
            </button>
            <button onClick={() => edit("")} disabled={!text}>
              Làm trống
            </button>
          </div>
          <p>
            Chỉ so khớp số điện thoại trong phạm vi được xem. Danh sách chưa ghi
            vào CRM.
          </p>
        </article>
        <article className="at-card">
          <h3>
            {ok.length}/{rows.length} dòng sẵn sàng
          </h3>
          <div className="at-tools">
            <button aria-pressed={issues} onClick={() => filter(!issues)}>
              Chỉ dòng cần xử lý
            </button>
            <button
              disabled={!ok.length}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    ok
                      .map((x) => x.name + "\t" + x.phone + "\t" + x.interest)
                      .join("\n"),
                  );
                  m.say(
                    "Đã sao chép. Dán vào mẫu nhập và đối chiếu cột trước khi lưu.",
                  );
                } catch {
                  m.warn("Trình duyệt chưa cho phép sao chép.");
                }
              }}
            >
              Sao chép dòng hợp lệ
            </button>
            <button
              className="at-main"
              disabled={!ok.length || ok.length > 2000}
              onClick={() =>
                prepare(
                  [
                    "Tên\tĐiện thoại\tNhu cầu",
                    ...ok.map((x) => [x.name, x.phone, x.interest].join("\t")),
                  ].join("\n"),
                )
              }
            >
              Chuyển sang nhập tiềm năng
            </button>
            {ok.length > 2000 && (
              <small>Tách thành lô tối đa 2.000 dòng.</small>
            )}
            {transfer && (
              <ImportWizard
                kind="lead"
                initialText={transfer}
                finish={(saved) => {
                  prepare("");
                  if (saved) filter(true);
                }}
              />
            )}
          </div>
          <div className="at-list">
            {rows.map((x, i) =>
              issues && x.state === "Sẵn sàng" ? null : (
                <div className="at-row" key={i}>
                  <span>
                    <b>
                      {i + 1}. {x.name || "Thiếu tên"}
                    </b>
                    <small>
                      {x.phone} · {x.interest}
                    </small>
                  </span>
                  {x.state}
                </div>
              ),
            )}
          </div>
        </article>
      </div>
    </>
  );
}
