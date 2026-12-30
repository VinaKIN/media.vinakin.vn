import { useEffect, useState, type ReactNode } from "react";
import { History, ChartNoAxesCombined } from "lucide-react";
import { currentViewer, readEvents, usageKey } from "../usage-preview";
import {
  labels,
  operations,
  visibleUsage,
  type Viewer,
} from "../logic/app-usage";
import type { Registry } from "../logic/registry";
import type { Context } from "../Center";
import { levels, type Tier } from "../logic/levels";
type Filter = Tier | "";
type Props = {
  ctx: Context;
  reg: Registry;
  operating: boolean;
  log: (tier: Filter) => ReactNode;
};
export function Activity({ ctx, reg, operating, log }: Props) {
  const [showUsage, show] = useState(!operating);
  const [tier, choose] = useState<Filter>("");
  const linked = currentViewer(reg, ctx.actor);
  const viewer: Viewer | null = linked;
  return (
    <div className="lv-wrap">
      <div className="ab-row">
        <div className="ab-tools">
          {operating && (
            <button aria-pressed={!showUsage} onClick={() => show(false)}>
              <History size={16} />
              Phân quyền
            </button>
          )}
          <button aria-pressed={showUsage} onClick={() => show(true)}>
            <ChartNoAxesCombined size={16} />
            Sử dụng
          </button>
        </div>
        <select
          aria-label="Lọc lịch sử theo cấp"
          value={tier}
          onChange={(e) => choose(e.target.value as Filter)}
        >
          <option value="">Mọi cấp được xem</option>
          {Object.entries(levels).map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
      </div>
      {!showUsage && operating ? (
        log(tier)
      ) : (
        <UsageList tier={tier} viewer={viewer} linked={!!linked} />
      )}
    </div>
  );
}
const time = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Asia/Ho_Chi_Minh",
});
function UsageList({
  tier,
  viewer,
  linked,
}: {
  tier: Filter;
  viewer: Viewer | null;
  linked: boolean;
}) {
  const [events, set] = useState(readEvents);
  const [app, pick] = useState(""),
    [filter, select] = useState(""),
    [limit, more] = useState(20);
  useEffect(() => {
    function refresh(e: Event) {
      if (e instanceof StorageEvent && e.key && e.key !== usageKey) return;
      set(readEvents());
    }
    window.addEventListener("storage", refresh);
    window.addEventListener("vk-app-usage", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("vk-app-usage", refresh);
    };
  }, []);
  const data = visibleUsage(events.entries, viewer);
  const matches = (
    e: (typeof data.totals)[number] | (typeof data.details)[number],
  ) =>
    (!tier || tier === e.tier) &&
    (!app || app === e.app) &&
    (!filter || filter === e.op);
  const totals = data.totals.filter(matches).sort((a, b) => b.count - a.count);
  const rows = data.details.filter(matches);
  const opens = totals
      .filter((e) => e.op === "open")
      .reduce((n, e) => n + e.count, 0),
    total = totals.reduce((n, e) => n + e.count, 0);
  return (
    <article className="ab-pane">
      <header className="ab-row">
        <div>
          <h2>Lịch sử sử dụng</h2>
          <small>
            {viewer?.tier === "operator"
              ? "Cả bốn cấp"
              : viewer?.tier === "board"
                ? "BLĐ · Chỉ số tổng hợp"
                : viewer?.tier === "department"
                  ? "Cá nhân và nhân viên trực tiếp cùng đơn vị"
                  : "Chỉ hoạt động của tôi"}{" "}
            · Trên trình duyệt này
          </small>
        </div>
        {viewer && (
          <div className="ab-tools">
            <select
              aria-label="Lọc theo ứng dụng"
              value={app}
              onChange={(e) => {
                pick(e.target.value);
                more(20);
              }}
            >
              <option value="">Mọi ứng dụng</option>
              {Object.entries(labels).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo thao tác"
              value={filter}
              onChange={(e) => {
                select(e.target.value);
                more(20);
              }}
            >
              <option value="">Mọi thao tác</option>
              {Object.entries(operations).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>
      {!linked && (
        <p className="ab-note">
          Chưa ghép được phiên này với tài khoản mẫu. Vận hành chọn Người dùng →
          Sửa và phân bổ để ghép mã. Lượt chưa xác định được người dùng sẽ không
          ghi.
        </p>
      )}
      {events.warning && (
        <p role="alert">
          Nhật ký có lỗi lưu hoặc đọc dữ liệu. Số liệu có thể chưa đầy đủ.
        </p>
      )}
      {viewer && (
        <>
          <div className="ab-stat">
            <span>
              <b>{opens}</b> lượt mở
            </span>
            <span>
              <b>{total - opens}</b> thao tác
            </span>
          </div>
          {totals.length ? (
            <div className="ab-chart">
              {totals.map((e) => (
                <div key={e.app + ":" + e.tier + ":" + e.op}>
                  <strong>{labels[e.app]}</strong>
                  <span>
                    {levels[e.tier]} · {operations[e.op]}
                  </span>
                  <i>
                    <b
                      style={{ width: (100 * e.count) / totals[0].count + "%" }}
                    />
                  </i>
                  <b>{e.count}</b>
                </div>
              ))}
            </div>
          ) : (
            <p>Chưa có hoạt động phù hợp trong phạm vi được xem.</p>
          )}
          {!!rows.length && (
            <div className="ab-feed">
              <h3>Chi tiết thao tác · {rows.length}</h3>
              {rows.slice(0, limit).map((r, i) => (
                <div key={i}>
                  <time dateTime={r.at}>{time.format(new Date(r.at))}</time>
                  <b>
                    {r.id} · {levels[r.tier]}
                  </b>
                  <span>{labels[r.app]}</span>
                  <span>{operations[r.op]}</span>
                </div>
              ))}
              {rows.length > limit && (
                <button onClick={() => more(limit + 20)}>Xem thêm</button>
              )}
            </div>
          )}
        </>
      )}
      <small>
        Ghi lượt mở trang và thao tác có nhật ký tại CRM Kinh doanh, Thiết lập
        khi xác minh được tài khoản. Không suy đoán người thực hiện từ tên vai
        trò cũ.
      </small>
    </article>
  );
}
