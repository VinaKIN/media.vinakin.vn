import { useState } from "react";
import {
  Globe2,
  Settings2,
  ShieldCheck,
  Network,
  UserRound,
  Workflow,
  Database,
  SlidersHorizontal,
  LockKeyhole,
  Plug,
  Pin,
  ArrowRight,
} from "lucide-react";
import { cash, debt, sum, vi, dues } from "../../lib/crm/sales-calc";
import { norm } from "../../lib/crm/relations";
import { askingRelease, claimed } from "../../lib/crm/sales-links";
import { isOpenTask } from "../../lib/crm/sales-model";
import { findArea, regions } from "../settings/logic/territories";
import { canSee, channels, titles, type Role } from "./logic/control";
import type { Context } from "./state";
const groups = [
  [
    "Thiết lập chung",
    Network,
    [
      ["Tổ chức", "org"],
      ["Địa bàn", "org/territories"],
      ["Kho hàng", "catalog/warehouse"],
    ],
  ],
  [
    "Cá nhân",
    UserRound,
    [
      ["Hồ sơ công ty", "company"],
      ["Thông báo", "reminders"],
      ["Giao diện", "look"],
    ],
  ],
  [
    "Phân quyền",
    ShieldCheck,
    [
      ["Vai trò", "roles/role"],
      ["Ma trận quyền", "roles/matrix"],
      ["Miền và thương hiệu", "desk/grants"],
    ],
  ],
  [
    "Kênh bán hàng",
    Globe2,
    [
      ["Hộp tiếp nhận", "desk/leads"],
      ["Nguồn khách", "links"],
      ["Khách hàng 360°", "desk/clients"],
    ],
  ],
  [
    "Tùy chỉnh",
    SlidersHorizontal,
    [
      ["Danh mục", "catalog"],
      ["Biểu mẫu", "prints"],
      ["Trợ lý AI", "ai"],
    ],
  ],
  [
    "Quy trình",
    Workflow,
    [
      ["Phê duyệt", "audit"],
      ["Kinh doanh", "sales"],
      ["Kế toán và kho", "desk/finance"],
    ],
  ],
  [
    "Tự động hóa",
    Settings2,
    [
      ["Quy trình tự động", "flow"],
      ["Cảnh báo", "desk/alerts"],
      ["Công trình liên miền", "org/projects"],
    ],
  ],
  [
    "Dữ liệu",
    Database,
    [
      ["Quản trị dữ liệu", "data"],
      ["Thùng rác", "data/trash"],
      ["Khách hàng", "catalog/customers"],
    ],
  ],
  [
    "Kết nối",
    Plug,
    [
      ["Facebook, Zalo OA", "links"],
      ["TikTok, Website", "links"],
      ["Email", "links/mail"],
    ],
  ],
  [
    "Bảo mật",
    LockKeyhole,
    [
      ["Thiết bị", "audit/security"],
      ["Lịch sử cấp quyền", "audit/history"],
      ["Nhật ký vận hành", "desk/log"],
    ],
  ],
] as const;
export function Directory({ ctx, allow }: { ctx: Context; allow: string[] }) {
  const [q, search] = useState("");
  const key = "vk.ops.pins." + ctx.env.role;
  const [pins, pin] = useState<string[]>(() => {
    try {
      const a: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(a)
        ? a.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  });
  const [error, warn] = useState(false);
  const tiles = groups.map(([title, Icon, items], i) => {
    const show = items.filter(
      ([name, path]) =>
        (allow.includes(path) ||
          (!path.startsWith("desk") && path !== "links")) &&
        norm(title + " " + name).includes(norm(q)),
    );
    if (!show.length) return null;
    return (
      <div key={title}>
        <h3
          style={{
            color: ["#2776de", "#008f7a", "#a86600", "#b94d59", "#8362de"][
              i % 5
            ],
          }}
        >
          <Icon size={19} />
          {title}
        </h3>
        {show.map(([name, path]) => (
          <div className="op-line" key={name}>
            <a
              href={
                path === "look" || path === "reminders"
                  ? (ctx.portable ? "business.html#crm-all" : "/crm/all") +
                    "?tab=Thi%E1%BA%BFt+l%E1%BA%ADp&section=" +
                    path
                  : "#" + path
              }
            >
              {name}
            </a>
            <button
              title="Ghim"
              aria-label={"Ghim " + name}
              aria-pressed={pins.includes(name)}
              onClick={() => {
                const next = pins.includes(name)
                  ? pins.filter((x) => x !== name)
                  : [...pins, name];
                try {
                  localStorage.setItem(key, JSON.stringify(next));
                  pin(next);
                } catch {
                  warn(true);
                }
              }}
            >
              <Pin size={13} />
            </button>
          </div>
        ))}
      </div>
    );
  });
  return (
    <article>
      <div className="op-line">
        <h2>Danh mục thiết lập</h2>
        <input
          placeholder="Tìm thiết lập…"
          aria-label="Tìm thiết lập"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="op-line">
        {groups.map(([, , items]) =>
          items.map(([name, path]) =>
            pins.includes(name) &&
            (!path.startsWith("desk") || allow.includes(path)) ? (
              <a
                className="op-pin"
                key={name}
                href={
                  path === "look" || path === "reminders"
                    ? (ctx.portable ? "business.html#crm-all" : "/crm/all") +
                      "?tab=Thi%E1%BA%BFt+l%E1%BA%ADp&section=" +
                      path
                    : "#" + path
                }
              >
                {name}
              </a>
            ) : null,
          ),
        )}
      </div>
      {error && <p role="alert">Không lưu được mục ghim.</p>}
      <div className="op-groups">{tiles}</div>
      {!tiles.some(Boolean) && <p>Không có thiết lập phù hợp.</p>}
    </article>
  );
}

export function Profile({ ctx }: { ctx: Context }) {
  const [q, search] = useState(""),
    [id, set] = useState(""),
    [tab, select] = useState("Tổng quan");
  const current = ctx.customers.find((c) => c.id === id);
  const clients = ctx.customers.filter((c) =>
    norm(c.name + " " + c.id).includes(norm(q)),
  );
  const rows = current?.rows ?? [];
  const tabs = [
    ["Tổng quan", []],
    ["Hành trình", rows],
    ["Công trình", rows.filter((r) => r.kind === "site")],
    [
      "Bán hàng",
      rows.filter((r) => ["order", "quote", "deal"].includes(r.kind)),
    ],
    [
      "Chăm sóc",
      rows.filter((r) => ["activity", "warranty", "care"].includes(r.kind)),
    ],
    ["Tài chính", current?.debts ?? []],
  ] as const;
  const selected = tabs.find((t) => t[0] === tab);
  return (
    <div className="op-split">
      <article>
        <h2>Khách hàng · {clients.length}</h2>
        <input
          aria-label="Tìm hồ sơ"
          placeholder="Tên hoặc mã khách…"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <div className="op-list">
          {clients.map((c) => (
            <button
              key={c.id}
              className="op-row"
              aria-pressed={id === c.id}
              onClick={async () => {
                if (await ctx.commit({ op: "inspect", id: c.id })) {
                  set(c.id);
                  select("Tổng quan");
                }
              }}
            >
              {c.name} · {c.id} <ArrowRight size={15} />
            </button>
          ))}
        </div>
        {!clients.length && <p>Không có hồ sơ trong phạm vi hiện tại.</p>}
      </article>
      <article>
        {current ? (
          <>
            <h2>{current.name}</h2>
            <p>
              {current.id} · {current.city} · {current.rep}
            </p>
            <div className="op-line">
              {tabs
                .filter(([name, rows]) => name !== "Tài chính" || rows.length)
                .map(([name]) => (
                  <button
                    key={name}
                    aria-pressed={name === tab}
                    onClick={() => select(name)}
                  >
                    {name}
                  </button>
                ))}
            </div>
            {tab === "Tổng quan" ? (
              <>
                <h3>Nguồn và thương hiệu</h3>
                <p>
                  {current.source || "Chưa có nguồn"} ·{" "}
                  {current.brands.join(", ") || "Chưa rõ thương hiệu"}
                </p>
                <h3>Yêu cầu từ Marketing</h3>
                {current.tasks.length ? (
                  current.tasks.map((t, i) => (
                    <p key={i}>
                      {channels[t.channel][0]} · {t.brand} · {t.stage}
                    </p>
                  ))
                ) : (
                  <p>Chưa có yêu cầu được chia sẻ.</p>
                )}
                <h3>Bước tiếp theo</h3>
                <p>
                  {rows.find((r) => r.kind === "activity" && isOpenTask(r))
                    ?.name ?? "Kiểm tra lịch chăm sóc tiếp theo."}
                </p>
                {ctx.env.role === "director" && (
                  <a
                    href={
                      (ctx.portable
                        ? "business.html#crm-customers"
                        : "/crm/customers") +
                      "?view=" +
                      encodeURIComponent(current.id) +
                      "&full=1"
                    }
                  >
                    Mở hồ sơ đầy đủ và lịch sử trong CRM →
                  </a>
                )}
              </>
            ) : (
              <>
                {tab === "Tài chính" && (
                  <h3>Còn thu {cash(sum(current.debts, debt))}</h3>
                )}
                {selected?.[1].length ? (
                  [...selected[1]]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((r) => (
                      <div key={r.id} className="op-box">
                        <b>
                          {r.id} · {r.name}
                        </b>
                        <p>
                          {vi(r.date)} · {r.status}
                          {tab === "Tài chính" ? " · " + cash(debt(r)) : ""}
                        </p>
                      </div>
                    ))
                ) : (
                  <p>Chưa có dữ liệu được chia sẻ.</p>
                )}
              </>
            )}
          </>
        ) : (
          <p>
            Chọn một khách để xem hành trình, công trình, giao dịch và việc cần
            làm.
          </p>
        )}
      </article>
    </div>
  );
}

export function Alerts({ ctx }: { ctx: Context }) {
  const { customers, env, book, portable } = ctx;
  const rows = customers.flatMap((c) => c.rows);
  const orders = customers.flatMap((c) => c.debts);
  const tasks = book.tasks.filter(
    (t) =>
      ["director", "marketing", "admin"].includes(env.role) ||
      canSee(book.grants, env, t, env.day, "alerts"),
  );
  const privileged = ["director", "finance"].includes(env.role);
  const items: [string, number, string, string][] = [
    [
      "Chờ bổ sung thông tin",
      tasks.filter((t) => t.stage === "Chờ bổ sung").length,
      "Marketing",
      "#desk/leads",
    ],
    [
      "Chưa phân bổ Sale",
      tasks.filter((t) => t.stage === "Chờ phân bổ").length,
      "QLKD",
      "#desk/leads",
    ],
    [
      "Chờ Sale tiếp nhận",
      tasks.filter((t) => t.stage === "Chờ tiếp nhận").length,
      "Sale",
      "#desk/leads",
    ],
    [
      "Việc chăm sóc quá hạn",
      rows.filter(
        (r) => r.kind === "activity" && isOpenTask(r) && r.date < env.day,
      ).length,
      "Sale",
      "#desk/clients",
    ],
    [
      "Nợ quá hạn",
      orders.filter((o) => dues(o).some((p) => p.date < env.day)).length,
      "Kế toán",
      "#desk/clients",
    ],
    [
      "Khoản thu chưa xác nhận",
      privileged ? orders.filter((o) => claimed(o) > 0).length : 0,
      "Kế toán",
      "#desk/finance",
    ],
    [
      "Chờ kiểm tra xuất",
      privileged ? orders.filter(askingRelease).length : 0,
      "Kế toán",
      "#desk/finance",
    ],
    [
      "Kho chưa phản hồi",
      privileged || env.role === "warehouse"
        ? book.checks.filter((x) => !x.closed).length
        : 0,
      "Kho",
      "#desk/finance",
    ],
    [
      "Chờ duyệt quyền",
      env.role === "director" ? book.requests.length : 0,
      "Giám đốc",
      "#desk/grants",
    ],
  ];
  const active = items.filter(
    ([, n, , path]) =>
      n > 0 && !(path === "#desk/leads" && env.role === "finance"),
  );
  return (
    <article>
      <h2>Việc cần xử lý · {active.length} nhóm</h2>
      {active.map(([name, n, who, path]) => (
        <a href={path} key={name} className="op-row">
          <span>
            {name}
            <small>{who}</small>
          </span>
          <b>{n}</b>
          <ArrowRight size={16} />
        </a>
      ))}
      {!active.length && <p>Chưa có cảnh báo trong phạm vi này.</p>}
      <div className="op-line">
        <a href={portable ? "home.html" : "/home"}>Mở VinaKIN HOME</a>
        <a href={portable ? "chat.html" : "/crm/chat"}>Mở VINAKIN CHAT</a>
      </div>
    </article>
  );
}
export function MapPanel({ ctx }: { ctx: Context }) {
  const [zone, select] = useState("Bắc");
  const areas = ctx.env.areas.filter((a) => a.zone === zone && !a.ward);
  return (
    <article>
      <h2>Khách hàng theo địa bàn</h2>
      <div className="op-line">
        {regions.map((r) => (
          <button key={r} aria-pressed={zone === r} onClick={() => select(r)}>
            Miền {r} ·{" "}
            {
              ctx.customers.filter(
                (c) => findArea(ctx.env.areas, c.city ?? "")?.zone === r,
              ).length
            }
          </button>
        ))}
        <a href="#org/territories">Mở bản đồ phân công →</a>
      </div>
      <div className="op-cards">
        {areas.map((a) => {
          const clients = ctx.customers.filter((c) => c.city === a.city);
          return (
            <section className="op-box" key={a.city}>
              <strong>{a.city}</strong>
              <p>{a.owner || "Thiếu đầu mối"}</p>
              <small>
                {clients.length} khách ·{" "}
                {
                  clients
                    .flatMap((c) => c.rows)
                    .filter((x) => x.kind === "deal" && x.status === "Đang mở")
                    .length
                }{" "}
                cơ hội mở
              </small>
            </section>
          );
        })}
      </div>
    </article>
  );
}
export function History({ ctx }: { ctx: Context }) {
  const [q, search] = useState(""),
    [actor, select] = useState(""),
    [date, pick] = useState("");
  const { role } = ctx.env;
  const records = ctx.book.journal.filter(
    (j) => role === "director" || j.by === role,
  );
  const decisions = ctx.change.log
    .filter((l) =>
      ["release", "holdRelease", "clearReceipt", "returnReceipt"].includes(
        l.action,
      ),
    )
    .map((l) => ({
      action: (
        {
          release: "Duyệt xuất",
          holdRelease: "Trả đề nghị",
          clearReceipt: "Xác nhận thu",
          returnReceipt: "Trả khoản thu",
        } as Record<string, string>
      )[l.action],
      at: l.at,
      target: l.id,
      by: "finance" as Role,
    }));
  const all = [
    ...records,
    ...(["finance", "director"].includes(role) ? decisions : []),
  ]
    .filter(
      (j) =>
        (!actor || j.by === actor) &&
        (!date ||
          new Date(j.at).toLocaleDateString("sv-SE", {
            timeZone: "Asia/Ho_Chi_Minh",
          }) === date) &&
        norm(j.action + " " + j.target).includes(norm(q)),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <article>
      <h2>Nhật ký vận hành · {all.length}</h2>
      <div className="op-line">
        <input
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder="Tìm thao tác, mã…"
          aria-label="Tìm nhật ký"
        />
        <input
          type="date"
          aria-label="Ngày"
          value={date}
          onChange={(e) => pick(e.target.value)}
        />
        <select
          aria-label="Lọc vai trò"
          value={actor}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Tất cả vai trò</option>
          {Object.entries(titles).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <a href="#audit/history">Nhật ký hệ thống →</a>
      </div>
      {!all.length && <p>Chưa có phát sinh phù hợp.</p>}
      {all.map((j, i) => (
        <div key={i} className="op-row">
          <span>
            {j.action} · {j.target}
            <small>{titles[j.by]}</small>
          </span>
          <small>
            {new Date(j.at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}
          </small>
        </div>
      ))}
    </article>
  );
}
