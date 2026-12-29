import { useState } from "react";
import {
  Globe,
  MessageCircle,
  MessagesSquare,
  Music2,
  Mail,
  Building2,
  Code2,
  Phone,
  ChartColumn,
  ReceiptText,
  Plus,
  ArrowRight,
  Plug,
  Search,
} from "lucide-react";
import {
  accountId,
  channels,
  channelKeys,
  brands,
  isAutomatic,
  type Channel,
  type Account,
} from "./logic/control";
import { regions } from "../settings/logic/territories";
import { norm } from "../../lib/crm/relations";
import type { Context } from "./state";
export const icons = {
  facebook: MessagesSquare,
  zalo: MessageCircle,
  web: Globe,
  tiktok: Music2,
  personal: Phone,
  ads: ChartColumn,
  mail: Mail,
  misa: ReceiptText,
  api: Code2,
  gertio: Building2,
  romadio: Building2,
};
const tones = {
  facebook: "#1462cf",
  zalo: "#0074de",
  web: "#008577",
  tiktok: "#19253e",
  personal: "#0d78bd",
  ads: "#9c6400",
  mail: "#9050be",
  misa: "#096685",
  api: "#394bad",
  gertio: "#077660",
  romadio: "#b0412a",
};
const create = (channel: Channel): Account => ({
  key: "",
  channel,
  zone: "Bắc",
  brand: channel === "romadio" ? "ROMADIO" : "GERTIO",
  enabled: false,
});
export function Channels({ ctx }: { ctx: Context }) {
  const {
    book,
    env: { role },
    commit,
  } = ctx;
  const [q, search] = useState(""),
    [filter, select] = useState(0);
  const [draft, set] = useState<Account | null>(null),
    [editing, edit] = useState(false);
  const open = (channel: Channel, item?: Account) => {
    set(item ?? create(channel));
    edit(!!item);
  };
  const available = channelKeys.filter(
    (k) =>
      role === "director" ||
      role === "admin" ||
      (role === "marketing" && k !== "misa") ||
      (role === "finance" && k === "misa"),
  );
  const all = book.accounts.filter((a) => available.includes(a.channel));
  const active = all.filter((a) => a.enabled);
  const visible = available.filter((k) => {
    const attached = all.filter((a) => a.channel === k);
    return (
      norm(
        [channels[k].join(" "), ...attached.map((a) => a.key)].join(" "),
      ).includes(norm(q)) &&
      (!filter ||
        (filter === 1 && attached.some((a) => a.enabled)) ||
        (filter === 2 && !attached.some((a) => a.enabled)) ||
        (filter === 3 && !isAutomatic(k)))
    );
  });
  if (!available.length) return <p>Vai trò này không được quản lý kết nối.</p>;
  if (draft) {
    const accounts = all.filter((a) => a.channel === draft.channel);
    const duplicate =
      !editing && accounts.some((a) => a.key === draft.key.trim());
    return (
      <div className="op-split">
        <article>
          <button onClick={() => set(null)}>← Danh sách kênh</button>
          <h2>{channels[draft.channel][0]}</h2>
          <p>{channels[draft.channel][1]}</p>
          {draft.channel === "personal" && (
            <p>
              Chỉ mở ứng dụng Zalo và ghi nhận kết quả trong hoạt động của
              khách. Không đồng bộ tin nhắn cá nhân.
            </p>
          )}
          {draft.channel === "tiktok" && (
            <p>
              Chưa mở nhận khách. Cần tài liệu biểu mẫu và mẫu sự kiện đã xác
              minh.
            </p>
          )}
          {accounts.map((a) => (
            <button
              className="op-row"
              key={a.key}
              onClick={() => open(a.channel, a)}
            >
              <span>
                {a.key}
                <small>
                  {a.zone} · {a.brand}
                </small>
              </span>
              {a.enabled ? "Đang nhận mẫu" : "Đã lưu"}
              <ArrowRight size={16} />
            </button>
          ))}
          {!accounts.length && (
            <p>
              Chưa có tài khoản.{" "}
              {role === "admin"
                ? "Điền mã định danh ở biểu mẫu."
                : "Liên hệ Quản trị để khai báo."}
            </p>
          )}
          {role === "admin" && editing && (
            <button onClick={() => open(draft.channel)}>
              <Plus size={16} />
              Thêm tài khoản
            </button>
          )}
          {draft.channel === "mail" &&
            (role === "admin" || role === "director") && (
              <a href="#links/mail">Mở cấu hình email →</a>
            )}
        </article>
        {role === "admin" && (
          <article>
            <h2>{editing ? "Cấu hình tài khoản" : "Thêm tài khoản"}</h2>
            <form
              className="op-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  !duplicate &&
                  (await commit({ op: "configure", item: draft }))
                )
                  set(null);
              }}
            >
              <label>
                Kênh
                <select
                  disabled={editing}
                  value={draft.channel}
                  onChange={(e) => {
                    const k = available.find((k) => k === e.target.value);
                    if (k) set(create(k));
                  }}
                >
                  {available.map((k) => (
                    <option key={k} value={k}>
                      {channels[k][0]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Mã tài khoản hoặc tên miền
                <input
                  required
                  disabled={editing}
                  maxLength={48}
                  pattern="[a-zA-Z0-9._\-]+"
                  placeholder="vd. romadio.com"
                  value={draft.key}
                  onChange={(e) => set({ ...draft, key: e.target.value })}
                />
              </label>
              <small>
                Chỉ nhập mã mẫu, không nhập mật khẩu hoặc khóa kết nối.
              </small>
              {duplicate && (
                <p role="alert">Tài khoản đã có. Chọn bên danh sách để sửa.</p>
              )}
              <label>
                Thương hiệu
                <select
                  disabled={["romadio", "gertio"].includes(draft.channel)}
                  value={draft.brand}
                  onChange={(e) =>
                    set({
                      ...draft,
                      brand:
                        brands.find((b) => b === e.target.value) ?? draft.brand,
                    })
                  }
                >
                  {brands.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </label>
              <label>
                Miền tiếp nhận
                <select
                  value={draft.zone}
                  onChange={(e) =>
                    set({
                      ...draft,
                      zone:
                        regions.find((b) => b === e.target.value) ?? draft.zone,
                    })
                  }
                >
                  {regions.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </label>
              {isAutomatic(draft.channel) && (
                <label className="op-check">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) =>
                      set({ ...draft, enabled: e.target.checked })
                    }
                  />
                  Cho phép nhận yêu cầu mẫu
                </label>
              )}
              <button className="op-primary" disabled={duplicate}>
                Lưu cấu hình
              </button>
            </form>
          </article>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="op-hero">
        <div>
          <small>VINAKIN · NGUỒN KHÁCH HÀNG</small>
          <h2>Trung tâm kết nối</h2>
          <p>
            {available.length} kênh · {all.length} tài khoản · {active.length}{" "}
            đang nhận mẫu
          </p>
        </div>
        {role === "admin" ? (
          <button onClick={() => open("web")}>
            <Plus size={17} />
            Thêm kết nối
          </button>
        ) : (
          <a href="#desk/leads">
            Xem tiếp nhận <ArrowRight size={16} />
          </a>
        )}
      </div>
      <div className="op-line">
        <label className="op-search">
          <Search size={18} />
          <input
            aria-label="Tìm kênh"
            placeholder="Tìm kênh, tài khoản…"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {["Tất cả", "Đang nhận mẫu", "Chưa bật", "Chờ tích hợp"].map((f, i) => (
          <button key={f} aria-pressed={filter === i} onClick={() => select(i)}>
            {f}
          </button>
        ))}
      </div>
      <div className="op-cards">
        {visible.map((k) => {
          const Icon = icons[k],
            accounts = all.filter((a) => a.channel === k),
            enabled = accounts.filter((a) => a.enabled);
          return (
            <article key={k}>
              <div className="op-line">
                <i style={{ background: tones[k] }}>
                  <Icon size={22} />
                </i>
                <h3>{channels[k][0]}</h3>
              </div>
              <p>{channels[k][1]}</p>
              <small className={enabled.length ? "op-green" : ""}>
                {enabled.length
                  ? "● Nhận mẫu"
                  : !isAutomatic(k)
                    ? k === "personal"
                      ? "Thủ công"
                      : "Chờ tích hợp"
                    : "Chưa bật"}{" "}
                · {accounts.length} tài khoản
              </small>
              <button className="op-row" onClick={() => open(k)}>
                <Plug size={16} />
                {role === "admin" ? "Quản lý" : "Xem trạng thái"}{" "}
                <ArrowRight size={16} />
              </button>
            </article>
          );
        })}
      </div>
      {!visible.length && <p>Không tìm thấy kênh phù hợp.</p>}
      <div className="op-line">
        {(role === "admin" || role === "director") && (
          <a href="#links/mail">Cấu hình email</a>
        )}
        <a href="#links/status">Nhật ký thử kết nối</a>
      </div>
    </>
  );
}

export function Intake({ ctx }: { ctx: Context }) {
  const { book, env, commit } = ctx;
  const [id, set] = useState("");
  const accounts = book.accounts.filter(
    (a) => a.enabled && isAutomatic(a.channel),
  );
  const a = accounts.find((x) => accountId(x) === id) ?? accounts[0];
  if (!a)
    return (
      <article>
        <h2>Chưa có kênh nhận mẫu</h2>
        <p>Chọn vai trò Quản trị, thêm tài khoản và bật nhận yêu cầu mẫu.</p>
        <a href="#links">Mở Kết nối →</a>
      </article>
    );
  return (
    <article>
      <h2>Thử nhận khách</h2>
      <form
        className="op-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            d = new FormData(form);
          if (
            await commit({
              op: "receive",
              account: a.key,
              channel: a.channel,
              event: String(d.get("event")),
              customer: String(d.get("customer")) || undefined,
              city: String(d.get("city")),
              ward: String(d.get("ward")),
              contact: d.has("contact"),
              consent: d.has("consent"),
              need: d.has("need"),
            })
          )
            form.reset();
        }}
      >
        <label>
          Nguồn
          <select value={accountId(a)} onChange={(e) => set(e.target.value)}>
            {accounts.map((x) => (
              <option key={accountId(x)} value={accountId(x)}>
                {channels[x.channel][0]} · {x.key} · {x.brand} · {x.zone}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mã sự kiện
          <input
            name="event"
            required
            pattern="[a-zA-Z0-9._\-]+"
            maxLength={48}
            placeholder="VD-001"
          />
        </label>
        <label>
          Mã khách cũ nếu đã đối chiếu
          <input name="customer" placeholder="KH-101" />
        </label>
        <label>
          Tỉnh, thành phố
          <select name="city" key={accountId(a)}>
            <option value="">Chưa xác định</option>
            {env.areas
              .filter((r) => !r.ward)
              .map((r) => (
                <option key={r.city}>{r.city}</option>
              ))}
          </select>
        </label>
        <label>
          Xã, phường
          <input name="ward" maxLength={90} />
        </label>
        {(
          [
            ["contact", "Liên hệ hợp lệ"],
            ["consent", "Đồng ý liên hệ"],
            ["need", "Đã rõ nhu cầu"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="op-check">
            <input name={key} type="checkbox" />
            {label}
          </label>
        ))}
        <button className="op-primary">Tiếp nhận mẫu</button>
      </form>
    </article>
  );
}
